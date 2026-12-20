"""Complete SHRAMVATI FastAPI routes: setup, costing, allocation, quality, payouts, approvals, RAG, agents & SSE."""

from __future__ import annotations

import asyncio
import base64
import json
import re
import threading
import uuid
from concurrent.futures import ThreadPoolExecutor
from decimal import Decimal
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, AsyncIterator

from fastapi import (
    APIRouter,
    Depends,
    Header,
    HTTPException,
    Query,
    Request,
    Response,
    status,
)
from fastapi.responses import StreamingResponse
import httpx

from app.agents import resume_agent_workflow, run_agent_workflow
from app.agents.tools import ToolExecutionContext, check_order_risk
from app.core.auth import (
    DEMO_ACCOUNTS,
    DEMO_GROUP_ID,
    RequestContext,
    create_buyer_payment_token,
    create_session_token,
    get_request_context,
    get_stream_request_context,
    normalize_role,
    verify_buyer_payment_token,
)
from app.core.config import get_settings
from app.core.sms import SmsDeliveryError
from app.engines.money import to_decimal
from app.llm.translate import translate_texts
from app.db.database import (
    CrossGroupAccessError,
    DomainValidationError,
    PayoutGateError,
    RolePermissionError,
    ShramvatiDatabase,
    get_db,
)
from app.db import marketplace
from app.schemas.marketplace import (
    BuyerQuoteResponseInput,
    BuyerRegisterInput,
    CatalogItemInput,
    CatalogItemUpdateInput,
    IncomingActionInput,
    IncomingOrderInput,
    IncomingOrderRecord,
    PaymentProofInput,
    RazorpayLinkInput,
)
from app.rag import (
    SEED_DOCUMENTS,
    DocumentInput,
    InMemoryVectorStore,
    answer_question_with_rag,
    build_seeded_rag_store,
    extract_pdf_text,
)
from app.schemas.api import (
    AgentEvent,
    AgentRunRequest,
    AgentRunResponse,
    AllocationApproveInput,
    AllocationApproveResponse,
    AllocationRequestInput,
    AllocationResponse,
    AnnouncementCreateInput,
    AnnouncementSchema,
    ApprovalRequestCreateInput,
    ApprovalRequestRecord,
    AssignmentPatchInput,
    AssignmentSchema,
    AuditEvent,
    AuthSessionInput,
    AuthSessionResponse,
    BuyerMilestoneResponse,
    BuyerPaymentConfirmInput,
    BuyerPaymentLinkResponse,
    CostEstimateRequest,
    CostEstimateResponse,
    CostingSnapshotCreateInput,
    CostingSnapshotResponse,
    CreateGroupInput,
    CreateKeypadMemberInput,
    CreateMemberInput,
    CreateOrderInput,
    CreateProposalInput,
    CreateShgGroupRequest,
    DemoAccountItem,
    DemoAccountsResponse,
    DemoResetResponse,
    DisputeCreateInput,
    DisputeRecord,
    DisputeResolveInput,
    EnterpriseCategoryConfig,
    EvidenceCreateInput,
    EvidenceProofRecord,
    EvidenceResponse,
    GroupCreateWithInvitesResponse,
    GroupInvitesResponse,
    GroupRegisterInput,
    GroupRegisterResponse,
    GroupSchema,
    HealthResponse,
    JoinInviteRequest,
    JoinInviteResponse,
    KeypadMemberSchema,
    MaterialStockItemSchema,
    MaterialStockPatchInput,
    MaterialStockUpsertInput,
    MemberQualityUpdateInput,
    MemberSchema,
    MonitorRunRequest,
    MonitorRunResponse,
    Order,
    OrderMemberQualityResponse,
    OrderPayoutSummary,
    OrderReadiness,
    OrderRiskResponse,
    OtpSendRequest,
    OtpSendResponse,
    OtpVerifyRequest,
    PayoutConfirmCashInput,
    PayoutSettleInput,
    PayoutSettlementActionResponse,
    ProfileMeResponse,
    ProfileMeUpdateInput,
    Proposal,
    ProposalDecisionInput,
    QualityCheckCreateInput,
    QualityCheckItem,
    QualityCheckMutationResponse,
    QualityChecksListResponse,
    RagDocumentSummary,
    RagIngestRequest,
    RagIngestResponse,
    RagQueryRequest,
    RagQueryResponse,
    ReworkRecord,
    ReworkResolveInput,
    RolePayoutOverviewResponse,
    SimpleCostingRequest,
    SimpleCostingResponse,
    SmsApprovalRequest,
    SmsApprovalResponse,
    TranslateRequest,
    TranslateResponse,
    TtsRequest,
    UnitOption,
    UpdateMemberInput,
    VoiceAudioIntakeRequest,
    VoiceIntakeRequest,
    VoiceIntakeResponse,
    WorkLogInput,
    WorkLogResponse,
    WorkOfferRecord,
    WorkOfferRespondInput,
)
from app.voice import (
    classify_voice_intent,
    extract_order_draft_from_voice,
    generate_readback,
    normalize_language,
    process_voice_intake,
    sanitize_transcript_data,
    synthesize_tts_audio,
)

router = APIRouter()
_ORDER_PRECHECK_EXECUTOR = ThreadPoolExecutor(max_workers=1, thread_name_prefix="shramvati-order-precheck")


def _run_order_pricing_allocation_agents(db: ShramvatiDatabase, order_id: str, group_id: str, user_id: str, request_id: str) -> None:
    ctx = RequestContext(user_id=user_id, group_id=group_id, role="leader", is_mock_mode=True)
    results: dict[str, str] = {}
    with db._lock:
        row = db._conn.execute("SELECT buyer_name,item,quantity,target_deadline,precheck_result_json FROM incoming_orders WHERE id=?",(request_id,)).fetchone()
    intake_text = "Incoming buyer request"
    if row:
        intake_text = f"Buyer {row['buyer_name']} requested {row['quantity']} units of {row['item']}, deadline {row['target_deadline']}. Identify missing specifications before quote and allocation review."
    try:
        run_agent_workflow(trigger_event="voice_entry", ctx=ctx, order_id=order_id, language="en", input_payload={"transcript":intake_text}, db=db)
        results["intake_agent"] = "completed; leader review remains required"
    except Exception as exc:
        results["intake_agent"] = f"review_required: {str(exc)[:200]}"
    for name, trigger in (("pricing_agent", "order_created"), ("allocation_agent", "allocation_request")):
        try:
            run_agent_workflow(trigger_event=trigger, ctx=ctx, order_id=order_id, language="en", db=db)
            results[name] = "completed; group review remains required"
        except Exception as exc:
            results[name] = f"review_required: {str(exc)[:200]}"
    with db._lock:
        row = db._conn.execute("SELECT precheck_result_json FROM incoming_orders WHERE id=?",(request_id,)).fetchone()
    if row:
        current = json.loads(row["precheck_result_json"] or "{}")
        current.update(results)
        marketplace.set_precheck_result(db, request_id, current, "complete" if all(v.startswith("completed") for v in results.values()) else "review_required")


@router.get("/storefronts/my-catalog", tags=["storefront"])
def get_my_catalog(ctx: RequestContext = Depends(get_request_context), db: ShramvatiDatabase = Depends(get_db)) -> dict[str, Any]:
    group = next((g for g in marketplace.public_groups(db) if g["id"] == ctx.group_id), None)
    if not group: raise HTTPException(status_code=404, detail="SHG group not found")
    return {**group, "catalog": marketplace.catalog_list(db, ctx.group_id, include_inactive=True)}


@router.get("/storefronts/{slug}", tags=["storefront"])
def get_public_storefront(slug: str, db: ShramvatiDatabase = Depends(get_db)) -> dict[str, Any]:
    group = marketplace.group_for_slug(db, slug)
    if not group:
        raise HTTPException(status_code=404, detail="SHG storefront not found")
    return {**group, "catalog": marketplace.catalog_list(db, group["id"], include_inactive=False)}


@router.post(
    "/storefronts/{slug}/orders",
    response_model=IncomingOrderRecord,
    status_code=201,
    tags=["orders", "storefront"],
)
def create_guest_storefront_order(
    slug: str,
    payload: IncomingOrderInput,
    authorization: str | None = Header(default=None, alias="Authorization"),
    demo_role: str | None = Header(default=None, alias="X-Demo-Role"),
    db: ShramvatiDatabase = Depends(get_db),
) -> IncomingOrderRecord:
    """Public guest-friendly storefront order endpoint (no auth required)."""
    scoped_payload = payload.model_copy(
        update={"shg_slug": slug, "order_source": "storefront_link"}
    )
    # Never block a public storefront guest order due to a stale/expired browser token
    safe_auth = authorization
    safe_demo = demo_role
    if authorization or demo_role:
        try:
            get_request_context(authorization=authorization, demo_role=demo_role)
        except HTTPException:
            safe_auth = None
            safe_demo = None
    return create_incoming_order(
        payload=scoped_payload,
        authorization=safe_auth,
        demo_role=safe_demo,
        db=db,
    )


@router.get("/storefronts", tags=["storefront"])
def list_public_storefronts(db: ShramvatiDatabase = Depends(get_db)) -> list[dict[str, Any]]:
    return marketplace.public_groups(db)


@router.post("/storefronts/catalog", status_code=201, tags=["storefront"])
def add_catalog_item(payload: CatalogItemInput, ctx: RequestContext = Depends(get_request_context), db: ShramvatiDatabase = Depends(get_db)) -> dict[str, Any]:
    if ctx.role != "leader":
        raise HTTPException(status_code=403, detail="Only the SHG leader can manage the public catalog")
    return marketplace.catalog_add(db, ctx.group_id, payload)


@router.patch("/storefronts/catalog/{item_id}", tags=["storefront"])
@router.put("/storefronts/catalog/{item_id}", tags=["storefront"])
def update_catalog_item(item_id: str, payload: CatalogItemUpdateInput, ctx: RequestContext = Depends(get_request_context), db: ShramvatiDatabase = Depends(get_db)) -> dict[str, Any]:
    if ctx.role != "leader":
        raise HTTPException(status_code=403, detail="Only the SHG leader can manage the public catalog")
    try:
        return marketplace.catalog_update(db, ctx.group_id, item_id, payload)
    except LookupError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


@router.delete("/storefronts/catalog/{item_id}", status_code=204, response_class=Response, tags=["storefront"])
def delete_catalog_item(item_id: str, ctx: RequestContext = Depends(get_request_context), db: ShramvatiDatabase = Depends(get_db)) -> Response:
    if ctx.role != "leader":
        raise HTTPException(status_code=403, detail="Only the SHG leader can manage the public catalog")
    try:
        marketplace.catalog_delete(db, ctx.group_id, item_id)
    except LookupError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    return Response(status_code=204)


@router.post("/orders/incoming", response_model=IncomingOrderRecord, status_code=201, tags=["orders", "storefront"])
def create_incoming_order(payload: IncomingOrderInput, authorization: str | None = Header(default=None, alias="Authorization"), demo_role: str | None = Header(default=None, alias="X-Demo-Role"), db: ShramvatiDatabase = Depends(get_db)) -> IncomingOrderRecord:
    ctx = get_request_context(authorization=authorization, demo_role=demo_role) if (authorization or demo_role) else None
    if not ctx and payload.order_source not in {"storefront_link"}:
        raise HTTPException(status_code=401, detail="Only storefront_link requests can be placed as a guest")
    if payload.order_source == "leader_manual" and (not ctx or ctx.role != "leader"):
        raise HTTPException(status_code=403, detail="leader_manual requests require a leader session")
    slug = (payload.shg_slug or "").strip()
    group = marketplace.group_for_slug(db, slug) if slug else None
    if not group and ctx and ctx.role != "buyer":
        group = next((g for g in marketplace.public_groups(db) if g["id"] == ctx.group_id), None)
    if not group:
        raise HTTPException(status_code=404, detail="SHG storefront not found")
    role = "buyer" if not ctx else ("quality_checker" if ctx.role == "checker" else ctx.role)
    try:
        record = marketplace.create_incoming(
            db,
            group,
            payload,
            role,
            ctx.group_id if ctx else None,
            buyer_user_id=ctx.user_id if ctx else None,
        )
        system_ctx = RequestContext(user_id="incoming-order-intake", group_id=group["id"], role="leader", is_mock_mode=True)
        with db._lock:
            draft = db.create_order(
                CreateOrderInput(
                    title=payload.item.strip(),
                    category=payload.category,
                    categoryLabel=payload.category,
                    quantity=payload.quantity,
                    unit="units",
                    dueDate=payload.target_deadline,
                    buyerName=payload.buyer_name.strip(),
                    shgName=group["name"],
                    notes=payload.delivery_notes,
                    totalAmount=payload.budget,
                ),
                ctx=system_ctx,
            )
            conflict_note = record["conflict_of_interest_note"] if record["is_self_shg_order"] else None
            db._conn.execute(
                "UPDATE orders SET order_source=?, buyer_actor_role=?, is_self_shg_order=?, conflict_of_interest_note=?, buyer_contact=? WHERE id=?",
                (payload.order_source, role, int(record["is_self_shg_order"]), conflict_note, payload.buyer_contact, draft.id),
            )
            db._conn.execute(
                "UPDATE incoming_orders SET internal_order_id=? WHERE id=? AND group_id=?",
                (draft.id, record["id"], group["id"]),
            )
            db._conn.commit()
        record["internal_order_id"] = draft.id
        _ORDER_PRECHECK_EXECUTOR.submit(_run_order_pricing_allocation_agents, db, draft.id, group["id"], "incoming-order-intake", record["id"])
        return IncomingOrderRecord.model_validate(record)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


@router.get("/orders/incoming", response_model=list[IncomingOrderRecord], tags=["orders"])
def list_incoming_orders(ctx: RequestContext = Depends(get_request_context), db: ShramvatiDatabase = Depends(get_db)) -> list[IncomingOrderRecord]:
    if ctx.role != "leader": raise HTTPException(status_code=403, detail="Leader access required")
    return [IncomingOrderRecord.model_validate(r) for r in marketplace.incoming_list(db, ctx.group_id)]


@router.get("/leader/notifications", tags=["leader", "notifications"])
def get_leader_notifications(ctx: RequestContext = Depends(get_request_context), db: ShramvatiDatabase = Depends(get_db)) -> dict[str, Any]:
    if ctx.role != "leader":
        raise HTTPException(status_code=403, detail="Only the SHG leader can access buyer order notifications")
    return marketplace.list_leader_notifications(db, ctx.group_id)


@router.post("/leader/notifications/read-all", tags=["leader", "notifications"])
def read_all_leader_notifications(ctx: RequestContext = Depends(get_request_context), db: ShramvatiDatabase = Depends(get_db)) -> dict[str, Any]:
    if ctx.role != "leader":
        raise HTTPException(status_code=403, detail="Only the SHG leader can update buyer order notifications")
    updated = marketplace.mark_all_leader_notifications_read(db, ctx.group_id)
    return {"updated": updated}


@router.post("/leader/notifications/{notification_id}/read", tags=["leader", "notifications"])
def read_leader_notification(notification_id: str, ctx: RequestContext = Depends(get_request_context), db: ShramvatiDatabase = Depends(get_db)) -> dict[str, Any]:
    if ctx.role != "leader":
        raise HTTPException(status_code=403, detail="Only the SHG leader can update buyer order notifications")
    ok = marketplace.mark_leader_notification_read(db, ctx.group_id, notification_id)
    if not ok:
        raise HTTPException(status_code=404, detail="Notification not found")
    return {"ok": True, "id": notification_id}


@router.post("/orders/incoming/{request_id}/action", tags=["orders"])
def act_on_incoming_order(request_id: str, payload: IncomingActionInput, ctx: RequestContext = Depends(get_request_context), db: ShramvatiDatabase = Depends(get_db)) -> dict[str, Any]:
    if ctx.role != "leader": raise HTTPException(status_code=403, detail="Leader access required")
    try:
        result = marketplace.update_incoming_action(
            db,
            request_id,
            ctx.group_id,
            payload.action,
            payload.reason,
            payload.quote_total,
            advance_pct=payload.advance_pct,
            proposed_deadline=payload.proposed_deadline,
        )
        incoming = result.get("request") or {}
        order_id = result.get("internal_order_id")
        if payload.action == "accept_quote" and not order_id:
            group = next((g for g in marketplace.public_groups(db) if g["id"] == ctx.group_id), None)
            if not group: raise LookupError("SHG group not found")
            order = db.create_order(CreateOrderInput(title=str(incoming["item"]), category=str(incoming["category"]), quantity=int(incoming["quantity"]), unit="units", dueDate=str(payload.proposed_deadline or incoming["target_deadline"]), buyerName=str(incoming["buyer_name"]), shgName=group["name"], notes=str(incoming["delivery_notes"]), totalAmount=payload.quote_total), ctx=ctx)
            self_order = bool(incoming["is_self_shg_order"])
            conflict_note = str(incoming["conflict_of_interest_note"] or "") if self_order else None
            with db._lock:
                db._conn.execute("UPDATE orders SET order_source=?, buyer_actor_role=?, is_self_shg_order=?, conflict_of_interest_note=?, buyer_contact=?, advance_pct=? WHERE id=?", (incoming.get("order_source", "storefront_link"), incoming["buyer_actor_role"], int(self_order), conflict_note, incoming["buyer_contact"], payload.advance_pct, order.id))
                db._conn.commit()
            marketplace.link_internal_order(db, request_id, ctx.group_id, order.id)
            marketplace.ledger_add(db, order.id, ctx.group_id, order.totalAmount, advance_pct=payload.advance_pct)
            result["internal_order_id"] = order.id
            result["self_shg_quorum_conflict"] = conflict_note
            _ORDER_PRECHECK_EXECUTOR.submit(_run_order_pricing_allocation_agents, db, order.id, ctx.group_id, ctx.user_id, request_id)
        elif payload.action == "accept_quote" and order_id:
            quote_amt = payload.quote_total or incoming.get("budget")
            if quote_amt:
                marketplace.sync_ledger_total(db, str(order_id), ctx.group_id, quote_amt, advance_pct=payload.advance_pct)
        return result
    except LookupError as exc: raise HTTPException(status_code=404, detail=str(exc)) from exc
    except ValueError as exc: raise HTTPException(status_code=422, detail=str(exc)) from exc


@router.get("/buyer/my-orders", tags=["buyer"])
def list_buyer_my_orders(ctx: RequestContext = Depends(get_request_context), db: ShramvatiDatabase = Depends(get_db)) -> list[dict[str, Any]]:
    bp = marketplace.buyer_profile_get(db, str(ctx.user_id))
    contact = bp.get("phone") or bp.get("email")
    return marketplace.buyer_orders_list(db, buyer_user_id=str(ctx.user_id), buyer_contact=contact)


@router.get("/buyer/payments", tags=["buyer"])
def list_buyer_my_payments(ctx: RequestContext = Depends(get_request_context), db: ShramvatiDatabase = Depends(get_db)) -> list[dict[str, Any]]:
    bp = marketplace.buyer_profile_get(db, str(ctx.user_id))
    contact = bp.get("phone") or bp.get("email")
    orders = marketplace.buyer_orders_list(db, buyer_user_id=str(ctx.user_id), buyer_contact=contact)
    return [o for o in orders if o.get("internal_order_id") and o.get("ledger")]


@router.post("/buyer/requests/{request_id}/respond-quote", tags=["buyer"])
def respond_to_shg_quote(request_id: str, payload: BuyerQuoteResponseInput, ctx: RequestContext = Depends(get_request_context), db: ShramvatiDatabase = Depends(get_db)) -> dict[str, Any]:
    try:
        return marketplace.buyer_respond_quote(db, request_id, payload.action, payload.reason)
    except LookupError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc


@router.get("/payments/razorpay-status", tags=["payments"])
def razorpay_status() -> dict[str, Any]:
    settings = get_settings()
    return {
        "configured": bool(settings.razorpay_key_id and settings.razorpay_key_secret),
        "webhook_configured": bool(settings.razorpay_webhook_secret),
    }


@router.get("/buyer/orders/{order_id}/evidence", tags=["buyer"])
def get_buyer_order_evidence(
    order_id: str,
    token: str | None = Query(default=None),
    buyer_token_header: str | None = Header(default=None, alias="X-Buyer-Token"),
    authorization: str | None = Header(default=None, alias="Authorization"),
    demo_role: str | None = Header(default=None, alias="X-Demo-Role"),
    db: ShramvatiDatabase = Depends(get_db),
) -> list[dict[str, Any]]:
    raw_token = (token or buyer_token_header or "").strip()
    if raw_token:
        verify_buyer_payment_token(raw_token, order_id)
    elif authorization or demo_role:
        get_request_context(authorization=authorization, demo_role=demo_role)
    else:
        raise HTTPException(status_code=401, detail="Buyer token or authenticated session required")
    with db._lock:
        try:
            rows = db._conn.execute(
                "SELECT id, order_id, proof_type, caption, file_name, image_data_url, created_at "
                "FROM evidence_proofs WHERE order_id = ? ORDER BY created_at DESC",
                (order_id,),
            ).fetchall()
        except Exception:
            rows = []
    return [
        {
            "id": str(r["id"]),
            "order_id": str(r["order_id"]),
            "stage": str(r["proof_type"]),
            "caption": str(r["caption"] or ""),
            "file_name": str(r["file_name"] or ""),
            "photo_url": str(r["image_data_url"]),
            "created_at": str(r["created_at"]),
        }
        for r in rows
    ]


@router.get("/buyer/receivables", tags=["buyer"])
def buyer_receivables(ctx: RequestContext = Depends(get_request_context), db: ShramvatiDatabase = Depends(get_db)) -> list[dict[str, Any]]:
    if ctx.role != "leader": raise HTTPException(status_code=403, detail="Leader access required")
    return marketplace.ledger_list(db, ctx.group_id)


@router.post("/buyer/orders/{order_id}/payment-proof", tags=["buyer"])
def submit_buyer_payment_proof(order_id: str, payload: PaymentProofInput, token: str | None = Query(default=None), buyer_token_header: str | None = Header(default=None, alias="X-Buyer-Token"), authorization: str | None = Header(default=None, alias="Authorization"), demo_role: str | None = Header(default=None, alias="X-Demo-Role"), db: ShramvatiDatabase = Depends(get_db)) -> dict[str, Any]:
    raw_token = (token or buyer_token_header or "").strip()
    if raw_token:
        verify_buyer_payment_token(raw_token, order_id)
    elif authorization or demo_role:
        get_request_context(authorization=authorization, demo_role=demo_role)
    else:
        raise HTTPException(status_code=401, detail="Buyer payment token or authenticated session required")
    try: return marketplace.confirm_proof(db, order_id, payload)
    except ValueError as exc: raise HTTPException(status_code=404, detail=str(exc)) from exc


@router.post("/buyer/orders/{order_id}/razorpay-link", tags=["buyer", "payments"])
def create_razorpay_payment_link(order_id: str, payload: RazorpayLinkInput, ctx: RequestContext = Depends(get_request_context), db: ShramvatiDatabase = Depends(get_db)) -> dict[str, Any]:
    if ctx.role != "leader": raise HTTPException(status_code=403, detail="Leader access required")
    settings = get_settings()
    if not settings.razorpay_key_id or not settings.razorpay_key_secret:
        raise HTTPException(status_code=503, detail="Razorpay payment link credentials are not configured")
    order = db.get_order(order_id, group_id=ctx.group_id)
    if not order: raise HTTPException(status_code=404, detail="Order not found")
    amount = to_decimal(payload.amount)
    if amount != to_decimal(order.totalAmount): raise HTTPException(status_code=422, detail="Payment link amount must match the exact order total")
    first_minimum = to_decimal(payload.first_min_partial_amount) if payload.first_min_partial_amount else Decimal("0.00")
    if payload.allow_partial and (first_minimum <= 0 or first_minimum > amount):
        raise HTTPException(status_code=422, detail="A valid first minimum partial amount is required")
    if not payload.allow_partial and payload.first_min_partial_amount:
        raise HTTPException(status_code=422, detail="first_min_partial_amount requires allow_partial=true")
    request_body: dict[str, Any] = {"amount": int(amount * 100), "currency":"INR", "accept_partial":payload.allow_partial, "reference_id":order.id, "description":f"Shramvati order {order.code}"}
    if payload.allow_partial: request_body["first_min_partial_amount"] = int(first_minimum * 100)
    customer: dict[str, str] = {}
    if payload.buyer_email: customer["email"] = payload.buyer_email
    if payload.buyer_phone: customer["contact"] = payload.buyer_phone
    if customer: request_body["customer"] = customer
    try:
        response = httpx.post("https://api.razorpay.com/v1/payment_links", json=request_body, auth=(settings.razorpay_key_id, settings.razorpay_key_secret), timeout=15)
        response.raise_for_status()
        link = response.json()
    except (httpx.HTTPError, ValueError) as exc:
        raise HTTPException(status_code=502, detail="Razorpay payment link could not be created") from exc
    link_url = str(link.get("short_url") or "")
    link_id = str(link.get("id") or "")
    if not link_url: raise HTTPException(status_code=502, detail="Razorpay response did not include a payment URL")
    with db._lock:
        db._conn.execute("UPDATE buyer_ledger SET razorpay_link_id=?, razorpay_link_url=?, updated_at=? WHERE order_id=?", (link_id, link_url, datetime.now(timezone.utc).isoformat().replace("+00:00", "Z"), order_id))
        db._conn.commit()
    return {"order_id": order_id, "payment_link_id": link_id, "short_url": link_url, "allow_partial": payload.allow_partial, "first_min_partial_amount": payload.first_min_partial_amount}


@router.post("/buyer/orders/{order_id}/confirm-proof", tags=["buyer"])
def confirm_buyer_payment_proof(order_id: str, ctx: RequestContext = Depends(get_request_context), db: ShramvatiDatabase = Depends(get_db)) -> dict[str, Any]:
    if ctx.role != "leader": raise HTTPException(status_code=403, detail="Leader confirmation required")
    try:
        result = marketplace.approve_proof(db, order_id, group_id=ctx.group_id, verified_by=ctx.user_id)
        if result["payment_status"] == "fully_paid":
            with db._lock:
                db._write_audit_event(group_id=ctx.group_id,entity_type="order",entity_id=order_id,action="buyer_payment_gate3_unlocked",actor_id=ctx.user_id,actor_role=ctx.role,details={"source":"upi_proof","utr":result.get("utr"),"verified":True})
                db._conn.commit()
        return result
    except LookupError as exc: raise HTTPException(status_code=404, detail=str(exc)) from exc
    except ValueError as exc: raise HTTPException(status_code=409, detail=str(exc)) from exc


@router.post("/webhooks/razorpay", tags=["payments"])
async def razorpay_webhook(request: Request, x_razorpay_signature: str | None = Header(default=None, alias="X-Razorpay-Signature"), x_razorpay_event_id: str | None = Header(default=None, alias="x-razorpay-event-id"), db: ShramvatiDatabase = Depends(get_db)) -> dict[str, Any]:
    raw = await request.body()
    settings = get_settings()
    secret = getattr(settings, "razorpay_webhook_secret", "") or ""
    if not marketplace.verify_razorpay_signature(raw, x_razorpay_signature, secret):
        raise HTTPException(status_code=401, detail="Invalid Razorpay signature")
    if not x_razorpay_event_id: raise HTTPException(status_code=400, detail="x-razorpay-event-id is required")
    try: body = json.loads(raw)
    except json.JSONDecodeError as exc: raise HTTPException(status_code=400, detail="Invalid JSON") from exc
    event_type = str(body.get("event") or "")
    applied = marketplace.apply_razorpay_event(db, x_razorpay_event_id, event_type, body)
    return {"accepted": True, "applied": applied, "duplicate": not applied}

_RAG_STORE_LOCK = threading.RLock()
_RAG_STORES: dict[tuple[int, str], InMemoryVectorStore] = {}

_RAG_EVAL_PATH = Path(__file__).resolve().parents[1] / "rag" / "eval_report.json"
_VOICE_EVAL_PATH = Path(__file__).resolve().parents[2] / "evals" / "report.json"

_DEFAULT_CATEGORIES: list[EnterpriseCategoryConfig] = [
    EnterpriseCategoryConfig(
        id="garments",
        title="Garments",
        description="School uniforms, cotton totes, handloom stoles, and tailored batch orders.",
        image="/images/shg-garments.jpg",
        defaultUnits=[
            UnitOption(id="pieces", label="pieces", abbreviation="pcs"),
            UnitOption(id="sets", label="sets", abbreviation="sets"),
            UnitOption(id="dozens", label="dozens", abbreviation="doz"),
        ],
        suggestedChecks=[
            QualityCheckItem(id="chk-size", label="Size & measurements match order sheet", required=True),
            QualityCheckItem(id="chk-finish", label="Clean seams and pressed finish", required=True),
            QualityCheckItem(id="chk-pack", label="Folded and labelled per bundle", required=False),
        ],
    ),
    EnterpriseCategoryConfig(
        id="food",
        title="Food products",
        description="Pickles, papad, spice blends, millet snacks, and dry packaged staples.",
        image="/images/shg-food.jpg",
        defaultUnits=[
            UnitOption(id="jars", label="jars", abbreviation="jars"),
            UnitOption(id="kg", label="kg", abbreviation="kg"),
            UnitOption(id="packs", label="packs", abbreviation="packs"),
            UnitOption(id="litres", label="litres", abbreviation="L"),
        ],
        suggestedChecks=[
            QualityCheckItem(id="chk-seal", label="Airtight seal and tamper check passed", required=True),
            QualityCheckItem(id="chk-weight", label="Net weight matches label", required=True),
            QualityCheckItem(id="chk-date", label="Batch & best-before date stamped clearly", required=True),
        ],
    ),
    EnterpriseCategoryConfig(
        id="crafts",
        title="Handmade crafts",
        description="Woven baskets, painted pottery, natural-fibre decor, and gift sets.",
        image="/images/shg-crafts.jpg",
        defaultUnits=[
            UnitOption(id="pieces", label="pieces", abbreviation="pcs"),
            UnitOption(id="sets", label="sets", abbreviation="sets"),
        ],
        suggestedChecks=[
            QualityCheckItem(id="chk-surface", label="Surface finish even and crack-free", required=True),
            QualityCheckItem(id="chk-cushion", label="Protective wrapping ready for transit", required=True),
        ],
    ),
]


def _get_rag_store(db: ShramvatiDatabase | None = None, group_id: str = "global") -> InMemoryVectorStore:
    active_db = db or get_db()
    cache_key = (id(active_db), group_id)
    with _RAG_STORE_LOCK:
        store = _RAG_STORES.get(cache_key)
        if store is None:
            store = build_seeded_rag_store()
            for row in active_db.list_rag_documents(group_id=group_id if group_id != "global" else None):
                store.ingest_document(
                    DocumentInput(
                        doc_id=row["docId"],
                        title=row["title"],
                        doc_type=row["docType"],
                        language=row["language"],
                        content=row["content"],
                        metadata=row.get("metadata") or {},
                    )
                )
            _RAG_STORES[cache_key] = store
        return store


def _resolve_language(accept_language: str | None, explicit_lang: str | None = None) -> str:
    candidate = explicit_lang or accept_language or "en"
    prefix = candidate.split(",")[0].split("-")[0].strip().lower()
    return normalize_language(prefix)


def _handle_domain_error(exc: Exception) -> HTTPException:
    if isinstance(exc, (CrossGroupAccessError, RolePermissionError)):
        return HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=str(exc))
    if isinstance(exc, PayoutGateError):
        return HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(exc))
    if isinstance(exc, (DomainValidationError, ValueError)):
        return HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc))
    return HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=str(exc))


# ---------------------------------------------------------------------------
# Health, Demo Reset & Setup / Categories
# ---------------------------------------------------------------------------


@router.get("/health", response_model=HealthResponse, tags=["health"])
def api_health(db: ShramvatiDatabase = Depends(get_db)) -> HealthResponse:
    settings = get_settings()
    return HealthResponse(
        status="ok",
        mockMode=settings.mock_mode,
        dbMode=db.db_mode,
        timestamp=datetime.now(timezone.utc).isoformat().replace("+00:00", "Z"),
    )


@router.post("/demo/reset", response_model=DemoResetResponse, tags=["demo"])
def demo_reset(
    ctx: RequestContext = Depends(get_request_context),
    db: ShramvatiDatabase = Depends(get_db),
) -> DemoResetResponse:
    settings = get_settings()
    if not settings.mock_mode:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Demo reset is only allowed when MOCK_MODE=true.",
        )
    if ctx.role != "leader":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only an SHG group leader can reset demo data.",
        )
    res = db.reset_demo_data(group_id=ctx.group_id)
    with _RAG_STORE_LOCK:
        _RAG_STORES.pop((id(db), ctx.group_id), None)
    return res


@router.get("/demo/accounts", response_model=DemoAccountsResponse, tags=["demo"])
def list_demo_accounts() -> DemoAccountsResponse:
    settings = get_settings()
    accounts = [
        DemoAccountItem(
            memberId=member_id,
            groupId=DEMO_GROUP_ID,
            role=role_name,
            displayName=display_name,
            language="mr" if role_name in {"leader", "member", "checker"} else "en",
            demoOnly=True,
            headerExample={"X-Demo-Role": role_name},
        )
        for role_name, (member_id, display_name) in DEMO_ACCOUNTS.items()
    ]
    return DemoAccountsResponse(
        demoOnly=True,
        mockMode=settings.mock_mode,
        accounts=accounts,
    )


def _issue_auth_session(
    *,
    role: str,
    member_id_override: str | None,
    group_id_override: str | None = None,
    db: ShramvatiDatabase,
) -> AuthSessionResponse:
    role_norm = normalize_role(role)
    resolved_group_id = (group_id_override or DEMO_GROUP_ID).strip() or DEMO_GROUP_ID
    member_id, display_name = DEMO_ACCOUNTS[role_norm]

    if member_id_override and member_id_override.strip():
        requested_id = member_id_override.strip()
        members = db.list_member_schemas(group_id=resolved_group_id)
        member_match = next((m for m in members if m.id == requested_id), None)
        if member_match:
            member_id = member_match.id
            display_name = member_match.name
            role_norm = normalize_role(member_match.role)
        else:
            demo_match = (
                next(
                    ((mid, dname) for mid, dname in DEMO_ACCOUNTS.values() if mid == requested_id),
                    None,
                )
                if resolved_group_id == DEMO_GROUP_ID
                else None
            )
            if not demo_match:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail="Requested member account was not found in this SHG.",
                )
            member_id, display_name = demo_match
    elif resolved_group_id != DEMO_GROUP_ID:
        members = db.list_member_schemas(group_id=resolved_group_id)
        role_match = next((m for m in members if normalize_role(m.role) == role_norm), None)
        if not role_match:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="No active member with that role exists in this SHG group.",
            )
        member_id = role_match.id
        display_name = role_match.name

    token = create_session_token(
        user_id=member_id,
        group_id=resolved_group_id,
        role=role_norm,
        display_name=display_name,
    )
    return AuthSessionResponse(
        accessToken=token,
        tokenType="bearer",
        expiresIn=86400,
        memberId=member_id,
        groupId=resolved_group_id,
        role=role_norm,
        displayName=display_name,
        profileCompleted=db.is_member_profile_completed(
            member_id=member_id, group_id=resolved_group_id
        ),
    )


@router.post("/auth/session", response_model=AuthSessionResponse, tags=["auth"])
def create_auth_session(
    payload: AuthSessionInput,
    db: ShramvatiDatabase = Depends(get_db),
) -> AuthSessionResponse:
    settings = get_settings()
    if not settings.mock_mode:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=(
                "Passwordless demo session login is disabled when MOCK_MODE=false; "
                "authenticate via SMS OTP instead."
            ),
        )
    return _issue_auth_session(
        role=payload.role,
        member_id_override=payload.memberId,
        db=db,
    )


@router.post("/auth/otp/send", response_model=OtpSendResponse, tags=["auth"])
def send_login_otp(
    payload: OtpSendRequest,
    db: ShramvatiDatabase = Depends(get_db),
) -> OtpSendResponse:
    try:
        res = db.create_otp_challenge(
            mobile_number=payload.mobileNumber,
            role=payload.role,
            member_id=payload.memberId,
        )
        return OtpSendResponse(**res)
    except RolePermissionError as exc:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=str(exc),
        ) from exc
    except (DomainValidationError, ValueError) as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(exc),
        ) from exc
    except SmsDeliveryError as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=str(exc),
        ) from exc


@router.post("/auth/otp/verify", response_model=AuthSessionResponse, tags=["auth"])
def verify_login_otp(
    payload: OtpVerifyRequest,
    db: ShramvatiDatabase = Depends(get_db),
) -> AuthSessionResponse:
    try:
        role_val, member_id_val, group_id_val = db.verify_otp_challenge(
            challenge_id=payload.challengeId,
            mobile_number=payload.mobileNumber,
            otp_code=payload.otp,
        )
    except (DomainValidationError, ValueError) as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(exc),
        ) from exc
    return _issue_auth_session(
        role=role_val,
        member_id_override=member_id_val,
        group_id_override=group_id_val,
        db=db,
    )


@router.post(
    "/auth/register-group",
    response_model=GroupRegisterResponse,
    status_code=status.HTTP_201_CREATED,
    tags=["auth"],
)
def register_group(
    payload: GroupRegisterInput,
    db: ShramvatiDatabase = Depends(get_db),
) -> GroupRegisterResponse:
    try:
        return db.register_group_and_leader(payload)
    except (DomainValidationError, ValueError) as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(exc),
        ) from exc


@router.post("/auth/join-invite", response_model=JoinInviteResponse, tags=["auth"])
def join_group_by_invite(
    payload: JoinInviteRequest,
    db: ShramvatiDatabase = Depends(get_db),
) -> JoinInviteResponse:
    try:
        return db.join_by_invite(
            invite_code=payload.invite_code,
            member_name=payload.member_name,
            phone=payload.phone,
            preferred_language=payload.preferred_language,
            expected_role=payload.expected_role,
        )
    except (DomainValidationError, ValueError) as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(exc),
        ) from exc


@router.post(
    "/auth/buyer/register",
    response_model=AuthSessionResponse,
    status_code=status.HTTP_201_CREATED,
    tags=["auth", "buyer"],
)
def register_or_signin_buyer(
    payload: BuyerRegisterInput,
    db: ShramvatiDatabase = Depends(get_db),
) -> AuthSessionResponse:
    """Create or sign into an independent Buyer account with no SHG invite code required."""
    try:
        profile = marketplace.buyer_register_or_load(
            db,
            display_name=payload.display_name,
            phone=payload.phone,
            business_name=payload.business_name,
            delivery_address=payload.delivery_address,
            email=payload.email,
        )
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(exc),
        ) from exc
    token = create_session_token(
        user_id=profile["user_id"],
        group_id=marketplace.INDEPENDENT_BUYER_GROUP_ID,
        role="buyer",
        display_name=profile["display_name"],
    )
    return AuthSessionResponse(
        accessToken=token,
        tokenType="bearer",
        expiresIn=86400,
        memberId=profile["user_id"],
        groupId=marketplace.INDEPENDENT_BUYER_GROUP_ID,
        role="buyer",
        displayName=profile["display_name"],
        profileCompleted=bool(profile.get("business_name") or profile.get("delivery_address")),
    )


@router.get("/categories", response_model=list[EnterpriseCategoryConfig], tags=["setup"])
def list_categories() -> list[EnterpriseCategoryConfig]:
    return _DEFAULT_CATEGORIES


@router.get("/groups", response_model=list[GroupSchema], tags=["setup"])
def list_groups(
    ctx: RequestContext = Depends(get_request_context),
    db: ShramvatiDatabase = Depends(get_db),
) -> list[GroupSchema]:
    return db.list_groups(group_id=ctx.group_id, user_id=ctx.user_id)


@router.post(
    "/groups",
    response_model=GroupSchema,
    status_code=status.HTTP_201_CREATED,
    tags=["setup"],
)
def create_group(
    payload: CreateGroupInput,
    ctx: RequestContext = Depends(get_request_context),
    db: ShramvatiDatabase = Depends(get_db),
) -> GroupSchema:
    try:
        return db.create_group(payload, ctx=ctx)
    except (CrossGroupAccessError, RolePermissionError, DomainValidationError) as exc:
        raise _handle_domain_error(exc) from exc


@router.post(
    "/groups/create",
    response_model=GroupCreateWithInvitesResponse,
    status_code=status.HTTP_201_CREATED,
    tags=["setup"],
)
def create_group_with_invites(
    payload: CreateShgGroupRequest,
    db: ShramvatiDatabase = Depends(get_db),
) -> GroupCreateWithInvitesResponse:
    try:
        return db.create_group_with_invites(payload)
    except (DomainValidationError, ValueError) as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(exc),
        ) from exc


@router.get("/groups/{group_id}/invites", response_model=GroupInvitesResponse, tags=["setup"])
def get_group_invites(
    group_id: str,
    ctx: RequestContext = Depends(get_request_context),
    db: ShramvatiDatabase = Depends(get_db),
) -> GroupInvitesResponse:
    try:
        return db.get_group_invites(group_id=group_id, ctx=ctx)
    except (CrossGroupAccessError, RolePermissionError, DomainValidationError) as exc:
        raise _handle_domain_error(exc) from exc


@router.post(
    "/groups/{group_id}/invites/rotate",
    response_model=GroupInvitesResponse,
    tags=["setup"],
)
def rotate_group_invites(
    group_id: str,
    ctx: RequestContext = Depends(get_request_context),
    db: ShramvatiDatabase = Depends(get_db),
) -> GroupInvitesResponse:
    try:
        return db.rotate_group_invites(group_id=group_id, ctx=ctx)
    except (CrossGroupAccessError, RolePermissionError, DomainValidationError) as exc:
        raise _handle_domain_error(exc) from exc


@router.post(
    "/groups/{group_id}/keypad-members",
    response_model=KeypadMemberSchema,
    status_code=status.HTTP_201_CREATED,
    tags=["setup"],
)
def add_keypad_member(
    group_id: str,
    payload: CreateKeypadMemberInput,
    ctx: RequestContext = Depends(get_request_context),
    db: ShramvatiDatabase = Depends(get_db),
) -> KeypadMemberSchema:
    try:
        return db.add_keypad_member(
            group_id=group_id,
            member_name=payload.member_name,
            phone=payload.phone,
            preferred_language=payload.preferred_language,
            ctx=ctx,
        )
    except (CrossGroupAccessError, RolePermissionError, DomainValidationError) as exc:
        raise _handle_domain_error(exc) from exc
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(exc),
        ) from exc


@router.get("/profile/me", response_model=ProfileMeResponse, tags=["profile"])
def get_my_profile(
    ctx: RequestContext = Depends(get_request_context),
    db: ShramvatiDatabase = Depends(get_db),
) -> ProfileMeResponse:
    try:
        return db.get_my_profile(ctx=ctx)
    except (CrossGroupAccessError, RolePermissionError, DomainValidationError) as exc:
        raise _handle_domain_error(exc) from exc


@router.put("/profile/me", response_model=ProfileMeResponse, tags=["profile"])
def update_my_profile(
    payload: ProfileMeUpdateInput,
    ctx: RequestContext = Depends(get_request_context),
    db: ShramvatiDatabase = Depends(get_db),
) -> ProfileMeResponse:
    try:
        return db.update_my_profile(payload, ctx=ctx)
    except (CrossGroupAccessError, RolePermissionError, DomainValidationError) as exc:
        raise _handle_domain_error(exc) from exc


@router.get("/members", response_model=list[MemberSchema], tags=["setup"])
def list_members(
    ctx: RequestContext = Depends(get_request_context),
    db: ShramvatiDatabase = Depends(get_db),
) -> list[MemberSchema]:
    return db.list_member_schemas(group_id=ctx.group_id)


@router.post(
    "/members",
    response_model=MemberSchema,
    status_code=status.HTTP_201_CREATED,
    tags=["setup"],
)
def create_member(
    payload: CreateMemberInput,
    ctx: RequestContext = Depends(get_request_context),
    db: ShramvatiDatabase = Depends(get_db),
) -> MemberSchema:
    try:
        return db.create_member(payload, ctx=ctx)
    except (CrossGroupAccessError, RolePermissionError, DomainValidationError, ValueError) as exc:
        raise _handle_domain_error(exc) from exc


@router.patch("/members/{member_id}", response_model=MemberSchema, tags=["setup"])
def update_member(
    member_id: str,
    payload: UpdateMemberInput,
    ctx: RequestContext = Depends(get_request_context),
    db: ShramvatiDatabase = Depends(get_db),
) -> MemberSchema:
    try:
        updated = db.update_member(member_id, payload, ctx=ctx)
    except (CrossGroupAccessError, RolePermissionError, DomainValidationError, ValueError) as exc:
        raise _handle_domain_error(exc) from exc
    if not updated:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Member not found")
    return updated


@router.delete("/members/{member_id}", response_model=MemberSchema, tags=["setup"])
def deactivate_member(
    member_id: str,
    ctx: RequestContext = Depends(get_request_context),
    db: ShramvatiDatabase = Depends(get_db),
) -> MemberSchema:
    try:
        deactivated = db.deactivate_member(member_id, ctx=ctx)
    except (CrossGroupAccessError, RolePermissionError, DomainValidationError) as exc:
        raise _handle_domain_error(exc) from exc
    if not deactivated:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Member not found")
    return deactivated


# ---------------------------------------------------------------------------
# Orders, Readiness & Versioned Fair Costing
# ---------------------------------------------------------------------------


@router.get("/orders", response_model=list[Order], tags=["orders"])
def list_orders(
    ctx: RequestContext = Depends(get_request_context),
    db: ShramvatiDatabase = Depends(get_db),
) -> list[Order]:
    return db.list_orders(group_id=ctx.group_id)


@router.post(
    "/orders",
    response_model=Order,
    status_code=status.HTTP_201_CREATED,
    tags=["orders"],
)
def create_order(
    payload: CreateOrderInput,
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
    ctx: RequestContext = Depends(get_request_context),
    db: ShramvatiDatabase = Depends(get_db),
) -> Order:
    try:
        return db.execute_idempotent(
            idempotency_key,
            group_id=ctx.group_id,
            method="POST",
            path="/orders",
            status_code=status.HTTP_201_CREATED,
            model_cls=Order,
            fn=lambda: db.create_order(payload, ctx=ctx),
        )
    except (CrossGroupAccessError, DomainValidationError) as exc:
        raise _handle_domain_error(exc) from exc


@router.get("/orders/{order_id}/readiness", response_model=OrderReadiness, tags=["orders"])
def get_order_readiness(
    order_id: str,
    ctx: RequestContext = Depends(get_request_context),
    db: ShramvatiDatabase = Depends(get_db),
) -> OrderReadiness:
    try:
        readiness = db.get_order_readiness(order_id, group_id=ctx.group_id)
    except CrossGroupAccessError as exc:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=str(exc)) from exc
    if not readiness:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Order not found")
    return readiness


@router.post(
    "/orders/{order_id}/cost-estimate",
    response_model=CostEstimateResponse,
    status_code=status.HTTP_201_CREATED,
    tags=["costing"],
)
def create_order_cost_estimate(
    order_id: str,
    payload: CostEstimateRequest,
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
    ctx: RequestContext = Depends(get_request_context),
    db: ShramvatiDatabase = Depends(get_db),
) -> CostEstimateResponse:
    try:
        estimate = db.execute_idempotent(
            idempotency_key,
            group_id=ctx.group_id,
            method="POST",
            path=f"/orders/{order_id}/cost-estimate",
            status_code=status.HTTP_201_CREATED,
            model_cls=CostEstimateResponse,
            fn=lambda: db.save_cost_estimate(order_id, payload, ctx=ctx),
        )
    except (CrossGroupAccessError, DomainValidationError, ValueError) as exc:
        raise _handle_domain_error(exc) from exc
    if not estimate:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Order not found")
    return estimate


@router.get(
    "/orders/{order_id}/cost-estimates",
    response_model=list[CostEstimateResponse],
    tags=["costing"],
)
def list_order_cost_estimates(
    order_id: str,
    ctx: RequestContext = Depends(get_request_context),
    db: ShramvatiDatabase = Depends(get_db),
) -> list[CostEstimateResponse]:
    try:
        estimates = db.list_cost_estimates(order_id, group_id=ctx.group_id)
    except CrossGroupAccessError as exc:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=str(exc)) from exc
    if estimates is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Order not found")
    return estimates


@router.get(
    "/costing/snapshots",
    response_model=list[CostingSnapshotResponse],
    tags=["costing"],
)
def list_costing_snapshots(
    orderId: str | None = Query(default=None),
    ctx: RequestContext = Depends(get_request_context),
    db: ShramvatiDatabase = Depends(get_db),
) -> list[CostingSnapshotResponse]:
    return db.list_costing_snapshots(group_id=ctx.group_id, order_id=orderId)


@router.post(
    "/costing/snapshots",
    response_model=CostingSnapshotResponse,
    status_code=status.HTTP_201_CREATED,
    tags=["costing"],
)
def create_costing_snapshot(
    payload: CostingSnapshotCreateInput,
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
    ctx: RequestContext = Depends(get_request_context),
    db: ShramvatiDatabase = Depends(get_db),
) -> CostingSnapshotResponse:
    try:
        snapshot = db.execute_idempotent(
            idempotency_key,
            group_id=ctx.group_id,
            method="POST",
            path="/costing/snapshots",
            status_code=status.HTTP_201_CREATED,
            model_cls=CostingSnapshotResponse,
            fn=lambda: db.save_costing_snapshot(payload, ctx=ctx),
        )
    except (CrossGroupAccessError, RolePermissionError, DomainValidationError, ValueError) as exc:
        raise _handle_domain_error(exc) from exc
    if not snapshot:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Order not found")
    return snapshot


@router.post(
    "/costing",
    response_model=SimpleCostingResponse,
    tags=["costing"],
)
def compute_and_save_costing(
    payload: SimpleCostingRequest,
    ctx: RequestContext = Depends(get_request_context),
    db: ShramvatiDatabase = Depends(get_db),
) -> SimpleCostingResponse:
    try:
        return db.save_simple_costing(payload, ctx=ctx)
    except (CrossGroupAccessError, RolePermissionError, DomainValidationError, ValueError) as exc:
        raise _handle_domain_error(exc) from exc


# ---------------------------------------------------------------------------
# Allocation & Assignment Overrides
# ---------------------------------------------------------------------------


@router.post("/orders/{order_id}/allocate", response_model=AllocationResponse, tags=["allocation"])
def allocate_order(
    order_id: str,
    payload: AllocationRequestInput | None = None,
    ctx: RequestContext = Depends(get_request_context),
    db: ShramvatiDatabase = Depends(get_db),
) -> AllocationResponse:
    req = payload or AllocationRequestInput()
    try:
        res = db.allocate_order(order_id, req, ctx=ctx)
    except (CrossGroupAccessError, DomainValidationError, ValueError) as exc:
        raise _handle_domain_error(exc) from exc
    if not res:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Order not found")

    db.record_agent_event(
        group_id=ctx.group_id,
        order_id=order_id,
        agent_name="allocation",
        event_type="allocation_recommended",
        message=res.summary,
        status="waiting_human" if res.proposalId else "completed",
        requires_approval=bool(res.proposalId),
        metadata={
            "task_id": res.taskId,
            "proposal_id": res.proposalId,
            "allocated_quantity": res.allocatedQuantity,
            "shortfall_quantity": res.shortfallQuantity,
        },
    )
    return res


@router.get(
    "/orders/{order_id}/assignments",
    response_model=list[AssignmentSchema],
    tags=["allocation"],
)
def list_order_assignments(
    order_id: str,
    ctx: RequestContext = Depends(get_request_context),
    db: ShramvatiDatabase = Depends(get_db),
) -> list[AssignmentSchema]:
    try:
        assignments = db.list_order_assignments(order_id, group_id=ctx.group_id)
    except CrossGroupAccessError as exc:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=str(exc)) from exc
    if assignments is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Order not found")
    return assignments


@router.patch(
    "/assignments/{assignment_id}",
    response_model=AssignmentSchema,
    tags=["allocation"],
)
def patch_assignment(
    assignment_id: str,
    payload: AssignmentPatchInput,
    ctx: RequestContext = Depends(get_request_context),
    db: ShramvatiDatabase = Depends(get_db),
) -> AssignmentSchema:
    try:
        updated = db.patch_assignment(assignment_id, payload, ctx=ctx)
    except (CrossGroupAccessError, RolePermissionError, DomainValidationError, ValueError) as exc:
        raise _handle_domain_error(exc) from exc
    if not updated:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Assignment not found")
    return updated


@router.post(
    "/allocation/approve",
    response_model=AllocationApproveResponse,
    status_code=status.HTTP_201_CREATED,
    tags=["allocation"],
)
def approve_allocation_plan(
    payload: AllocationApproveInput,
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
    ctx: RequestContext = Depends(get_request_context),
    db: ShramvatiDatabase = Depends(get_db),
) -> AllocationApproveResponse:
    try:
        approved = db.execute_idempotent(
            idempotency_key,
            group_id=ctx.group_id,
            method="POST",
            path="/allocation/approve",
            status_code=status.HTTP_201_CREATED,
            model_cls=AllocationApproveResponse,
            fn=lambda: db.approve_allocation(payload, ctx=ctx),
        )
    except (CrossGroupAccessError, RolePermissionError, DomainValidationError, ValueError) as exc:
        raise _handle_domain_error(exc) from exc
    if not approved:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Order not found")
    return approved


# ---------------------------------------------------------------------------
# Quality Inspection, Defects & Rework
# ---------------------------------------------------------------------------


@router.post(
    "/orders/{order_id}/quality-checks",
    response_model=QualityCheckMutationResponse,
    status_code=status.HTTP_201_CREATED,
    tags=["quality"],
)
def create_quality_check(
    order_id: str,
    payload: QualityCheckCreateInput,
    ctx: RequestContext = Depends(get_request_context),
    db: ShramvatiDatabase = Depends(get_db),
) -> QualityCheckMutationResponse:
    try:
        created = db.record_quality_check(order_id, payload, ctx=ctx)
    except (CrossGroupAccessError, RolePermissionError, DomainValidationError, ValueError) as exc:
        raise _handle_domain_error(exc) from exc
    if not created:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Order not found")
    return created


@router.get(
    "/orders/{order_id}/quality-checks",
    response_model=QualityChecksListResponse,
    tags=["quality"],
)
def list_quality_checks(
    order_id: str,
    ctx: RequestContext = Depends(get_request_context),
    db: ShramvatiDatabase = Depends(get_db),
) -> QualityChecksListResponse:
    try:
        records = db.list_quality_checks(order_id, group_id=ctx.group_id)
    except CrossGroupAccessError as exc:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=str(exc)) from exc
    if not records:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Order not found")
    return records


@router.post(
    "/orders/{order_id}/rework/{rework_id}/resolve",
    response_model=QualityChecksListResponse,
    tags=["quality"],
)
def resolve_order_rework(
    order_id: str,
    rework_id: str,
    payload: ReworkResolveInput,
    ctx: RequestContext = Depends(get_request_context),
    db: ShramvatiDatabase = Depends(get_db),
) -> QualityChecksListResponse:
    try:
        resolved = db.resolve_rework(order_id, rework_id, payload, ctx=ctx)
    except (CrossGroupAccessError, RolePermissionError, DomainValidationError, ValueError) as exc:
        raise _handle_domain_error(exc) from exc
    if not resolved:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Order or rework record not found",
        )
    return resolved


@router.get(
    "/quality/{order_id}",
    response_model=OrderMemberQualityResponse,
    response_model_exclude_none=True,
    tags=["quality"],
)
def get_member_wise_quality(
    order_id: str,
    stage: str | None = Query(default=None),
    ctx: RequestContext = Depends(get_request_context),
    db: ShramvatiDatabase = Depends(get_db),
) -> OrderMemberQualityResponse:
    try:
        result = db.get_order_member_quality(
            order_id,
            group_id=ctx.group_id,
            stage=stage or "before_dispatch",
            exact_stage=stage is not None,
            caller_role=ctx.role,
        )
    except CrossGroupAccessError as exc:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=str(exc)) from exc
    if not result:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Order not found")
    return result


@router.put(
    "/quality/{order_id}/member/{member_id}",
    response_model=OrderMemberQualityResponse,
    response_model_exclude_none=True,
    tags=["quality"],
)
def update_member_wise_quality(
    order_id: str,
    member_id: str,
    payload: MemberQualityUpdateInput,
    ctx: RequestContext = Depends(get_request_context),
    db: ShramvatiDatabase = Depends(get_db),
) -> OrderMemberQualityResponse:
    try:
        updated = db.upsert_member_quality_inspection(
            order_id, member_id, payload, ctx=ctx
        )
    except (CrossGroupAccessError, RolePermissionError, DomainValidationError, ValueError) as exc:
        raise _handle_domain_error(exc) from exc
    if not updated:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Order not found")
    return updated


# ---------------------------------------------------------------------------
# Proposals, Decisions, Approvals (SMS Quorum) & Work Logs
# ---------------------------------------------------------------------------


@router.get("/proposals", response_model=list[Proposal], tags=["approvals"])
def list_proposals(
    ctx: RequestContext = Depends(get_request_context),
    db: ShramvatiDatabase = Depends(get_db),
) -> list[Proposal]:
    return db.list_proposals(group_id=ctx.group_id)


@router.post(
    "/proposals",
    response_model=Proposal,
    status_code=status.HTTP_201_CREATED,
    tags=["approvals"],
)
def create_proposal(
    payload: CreateProposalInput,
    ctx: RequestContext = Depends(get_request_context),
    db: ShramvatiDatabase = Depends(get_db),
) -> Proposal:
    try:
        created = db.create_proposal(payload, ctx=ctx)
    except (CrossGroupAccessError, RolePermissionError, DomainValidationError, ValueError) as exc:
        raise _handle_domain_error(exc) from exc
    if not created:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Order not found")
    return created


@router.post("/proposals/{proposal_id}/decision", response_model=Proposal, tags=["approvals"])
def decide_proposal(
    proposal_id: str,
    payload: ProposalDecisionInput,
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
    ctx: RequestContext = Depends(get_request_context),
    db: ShramvatiDatabase = Depends(get_db),
) -> Proposal:
    try:
        proposal = db.execute_idempotent(
            idempotency_key,
            group_id=ctx.group_id,
            method="POST",
            path=f"/proposals/{proposal_id}/decision",
            status_code=status.HTTP_200_OK,
            model_cls=Proposal,
            fn=lambda: db.decide_proposal(proposal_id, payload, ctx=ctx),
        )
    except (CrossGroupAccessError, RolePermissionError, DomainValidationError) as exc:
        raise _handle_domain_error(exc) from exc
    if not proposal:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Proposal not found")

    if proposal.status in {"approved", "rejected"}:
        paused_thread = db.find_paused_thread_for_proposal(
            group_id=ctx.group_id, proposal_id=proposal_id
        )
        if paused_thread:
            try:
                resume_agent_workflow(
                    thread_id=paused_thread,
                    decision=proposal.status,
                    ctx=ctx,
                    channel=payload.channel,
                    comment=payload.effective_comment,
                    already_decided=True,
                    db=db,
                )
            except Exception:
                # Persistent SQLite checkpoints handle restarts; guard against non-workflow proposals
                pass

    return proposal


@router.post(
    "/approvals/requests",
    response_model=ApprovalRequestRecord,
    status_code=status.HTTP_201_CREATED,
    tags=["approvals"],
)
def create_approval_request(
    payload: ApprovalRequestCreateInput,
    ctx: RequestContext = Depends(get_request_context),
    db: ShramvatiDatabase = Depends(get_db),
) -> ApprovalRequestRecord:
    try:
        created = db.create_approval_request(payload, ctx=ctx)
    except (CrossGroupAccessError, DomainValidationError, ValueError) as exc:
        raise _handle_domain_error(exc) from exc
    if not created:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Order not found")
    return created


@router.post("/approvals/sms", response_model=SmsApprovalResponse, tags=["approvals"])
def sms_approval(
    payload: SmsApprovalRequest,
    ctx: RequestContext = Depends(get_request_context),
    db: ShramvatiDatabase = Depends(get_db),
) -> SmsApprovalResponse:
    try:
        res = db.record_sms_approval(payload, ctx=ctx)
    except (CrossGroupAccessError, RolePermissionError, DomainValidationError, ValueError) as exc:
        raise _handle_domain_error(exc) from exc
    if not res:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Proposal or approval request not found",
        )
    if res.proposalId and res.quorumStatus in {"approved", "rejected"}:
        paused_thread = db.find_paused_thread_for_proposal(
            group_id=ctx.group_id, proposal_id=res.proposalId
        )
        if paused_thread:
            try:
                resume_agent_workflow(
                    thread_id=paused_thread,
                    decision=res.quorumStatus,
                    ctx=ctx,
                    channel="sms",
                    already_decided=True,
                    db=db,
                )
            except Exception:
                pass
    return res


@router.post(
    "/work-logs",
    response_model=WorkLogResponse,
    status_code=status.HTTP_201_CREATED,
    tags=["work-logs"],
)
def create_work_log(
    payload: WorkLogInput,
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
    ctx: RequestContext = Depends(get_request_context),
    db: ShramvatiDatabase = Depends(get_db),
) -> WorkLogResponse:
    try:
        recorded = db.record_work_log(
            payload, ctx=ctx, idempotency_key=idempotency_key
        )
    except (CrossGroupAccessError, RolePermissionError, DomainValidationError) as exc:
        raise _handle_domain_error(exc) from exc
    if not recorded:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Order not found")
    return recorded


# ---------------------------------------------------------------------------
# Payouts, Localized Explanations & Disputes
# ---------------------------------------------------------------------------


@router.get(
    "/payouts",
    response_model=RolePayoutOverviewResponse,
    response_model_exclude_none=True,
    tags=["payouts"],
)
def list_role_payouts(
    lang: str | None = Query(default=None),
    accept_language: str | None = Header(default=None, alias="Accept-Language"),
    ctx: RequestContext = Depends(get_request_context),
    db: ShramvatiDatabase = Depends(get_db),
) -> RolePayoutOverviewResponse:
    resolved_lang = _resolve_language(accept_language, lang)
    try:
        return db.list_role_payout_summaries(ctx=ctx, language=resolved_lang)
    except (CrossGroupAccessError, RolePermissionError, DomainValidationError) as exc:
        raise _handle_domain_error(exc) from exc


@router.post(
    "/payouts/{order_id}/settle",
    response_model=PayoutSettlementActionResponse,
    response_model_exclude_none=True,
    tags=["payouts"],
)
def settle_order_payout(
    order_id: str,
    payload: PayoutSettleInput,
    lang: str | None = Query(default=None),
    accept_language: str | None = Header(default=None, alias="Accept-Language"),
    ctx: RequestContext = Depends(get_request_context),
    db: ShramvatiDatabase = Depends(get_db),
) -> PayoutSettlementActionResponse:
    resolved_lang = _resolve_language(accept_language, lang)
    try:
        res = db.settle_payout_recipient(
            order_id, payload, ctx=ctx, language=resolved_lang
        )
    except (
        CrossGroupAccessError,
        RolePermissionError,
        DomainValidationError,
        ValueError,
    ) as exc:
        raise _handle_domain_error(exc) from exc
    if not res:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Order not found"
        )
    return res


@router.post(
    "/payouts/{order_id}/confirm-cash",
    response_model=PayoutSettlementActionResponse,
    response_model_exclude_none=True,
    tags=["payouts"],
)
def confirm_order_cash_receipt(
    order_id: str,
    payload: PayoutConfirmCashInput | None = None,
    lang: str | None = Query(default=None),
    accept_language: str | None = Header(default=None, alias="Accept-Language"),
    ctx: RequestContext = Depends(get_request_context),
    db: ShramvatiDatabase = Depends(get_db),
) -> PayoutSettlementActionResponse:
    resolved_lang = _resolve_language(accept_language, lang)
    req = payload or PayoutConfirmCashInput()
    try:
        res = db.confirm_cash_receipt(
            order_id, req, ctx=ctx, language=resolved_lang
        )
    except (
        CrossGroupAccessError,
        RolePermissionError,
        DomainValidationError,
        ValueError,
    ) as exc:
        raise _handle_domain_error(exc) from exc
    if not res:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Order not found"
        )
    return res


@router.get(
    "/orders/{order_id}/payouts",
    response_model=OrderPayoutSummary,
    response_model_exclude_none=True,
    tags=["payouts"],
)
def get_order_payouts(
    order_id: str,
    lang: str | None = Query(default=None),
    accept_language: str | None = Header(default=None, alias="Accept-Language"),
    ctx: RequestContext = Depends(get_request_context),
    db: ShramvatiDatabase = Depends(get_db),
) -> OrderPayoutSummary:
    resolved_lang = _resolve_language(accept_language, lang)
    try:
        summary = db.get_payout_summary(
            order_id,
            group_id=ctx.group_id,
            language=resolved_lang,
            caller_role=ctx.role,
            caller_user_id=ctx.user_id,
        )
    except CrossGroupAccessError as exc:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=str(exc)) from exc
    if not summary:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Order not found")
    return summary


@router.post(
    "/orders/{order_id}/payouts/approve",
    response_model=OrderPayoutSummary,
    tags=["payouts"],
)
def approve_order_payouts(
    order_id: str,
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
    ctx: RequestContext = Depends(get_request_context),
    db: ShramvatiDatabase = Depends(get_db),
) -> OrderPayoutSummary:
    try:
        summary = db.execute_idempotent(
            idempotency_key,
            group_id=ctx.group_id,
            method="POST",
            path=f"/orders/{order_id}/payouts/approve",
            status_code=status.HTTP_200_OK,
            model_cls=OrderPayoutSummary,
            fn=lambda: db.approve_payout(order_id, ctx=ctx),
        )
    except (CrossGroupAccessError, RolePermissionError, PayoutGateError, DomainValidationError) as exc:
        raise _handle_domain_error(exc) from exc
    if not summary:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Order not found")
    return summary


@router.post(
    "/orders/{order_id}/disputes",
    response_model=DisputeRecord,
    status_code=status.HTTP_201_CREATED,
    tags=["payouts"],
)
def create_dispute(
    order_id: str,
    payload: DisputeCreateInput,
    ctx: RequestContext = Depends(get_request_context),
    db: ShramvatiDatabase = Depends(get_db),
) -> DisputeRecord:
    try:
        created = db.create_dispute(order_id, payload, ctx=ctx)
    except (CrossGroupAccessError, RolePermissionError, DomainValidationError) as exc:
        raise _handle_domain_error(exc) from exc
    if not created:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Order not found")
    return created


@router.get(
    "/orders/{order_id}/disputes",
    response_model=list[DisputeRecord],
    tags=["payouts"],
)
def list_disputes(
    order_id: str,
    ctx: RequestContext = Depends(get_request_context),
    db: ShramvatiDatabase = Depends(get_db),
) -> list[DisputeRecord]:
    try:
        disputes = db.list_disputes(order_id, group_id=ctx.group_id)
    except CrossGroupAccessError as exc:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=str(exc)) from exc
    if disputes is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Order not found")
    return disputes


@router.post(
    "/orders/{order_id}/disputes/{dispute_id}/resolve",
    response_model=DisputeRecord,
    tags=["payouts"],
)
def resolve_dispute(
    order_id: str,
    dispute_id: str,
    payload: DisputeResolveInput,
    ctx: RequestContext = Depends(get_request_context),
    db: ShramvatiDatabase = Depends(get_db),
) -> DisputeRecord:
    try:
        resolved = db.resolve_dispute(order_id, dispute_id, payload, ctx=ctx)
    except (
        CrossGroupAccessError,
        RolePermissionError,
        DomainValidationError,
        ValueError,
    ) as exc:
        raise _handle_domain_error(exc) from exc
    if not resolved:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Order or dispute not found"
        )
    return resolved


# ---------------------------------------------------------------------------
# Agents, Monitor Risk & Live SSE Stream
# ---------------------------------------------------------------------------


@router.post("/agents/run", response_model=AgentRunResponse, tags=["agents"])
def trigger_agent_run(
    payload: AgentRunRequest,
    accept_language: str | None = Header(default=None, alias="Accept-Language"),
    ctx: RequestContext = Depends(get_request_context),
    db: ShramvatiDatabase = Depends(get_db),
) -> AgentRunResponse:
    lang = payload.language or _resolve_language(accept_language)
    try:
        state = run_agent_workflow(
            trigger_event=payload.triggerEvent,
            ctx=ctx,
            order_id=payload.orderId,
            language=lang,
            input_payload=payload.inputPayload,
            db=db,
        )
    except (CrossGroupAccessError, ValueError) as exc:
        raise _handle_domain_error(exc) from exc

    proposal_obj: Proposal | None = None
    prop_id = state.get("proposal_id")
    if prop_id:
        for p in db.list_proposals(group_id=ctx.group_id):
            if p.id == prop_id:
                proposal_obj = p
                break

    events = [AgentEvent.model_validate(e) for e in state.get("emitted_events", [])]
    return AgentRunResponse(
        runId=str(state["run_id"]),
        threadId=str(state["thread_id"]),
        specialist=str(state["specialist"]),
        supervisorPlan=str(state.get("supervisor_plan") or ""),
        status=str(state.get("status") or "completed"),
        criticPassed=bool(state.get("critic_passed", False)),
        usedFallback=bool(state.get("used_fallback", False)),
        requiresHumanApproval=bool(state.get("requires_human_approval", False)),
        proposalId=str(prop_id) if prop_id else None,
        proposal=proposal_obj,
        finalOutput=dict(state.get("final_output") or {}),
        events=events,
    )


@router.get("/agents/events", response_model=list[AgentEvent], tags=["agents"])
def list_agent_events(
    orderId: str | None = Query(default=None),
    order_id: str | None = Query(default=None),
    ctx: RequestContext = Depends(get_request_context),
    db: ShramvatiDatabase = Depends(get_db),
) -> list[AgentEvent]:
    target_order = orderId or order_id
    try:
        return db.list_timeline_events(group_id=ctx.group_id, order_id=target_order)
    except CrossGroupAccessError as exc:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=str(exc)) from exc


@router.get("/agents/stream", tags=["agents"])
async def stream_agent_events(
    request: Request,
    orderId: str | None = Query(default=None),
    order_id: str | None = Query(default=None),
    once: bool = Query(default=False),
    maxEvents: int | None = Query(default=None, ge=1),
    lastEventId: str | None = Query(default=None),
    last_event_id_header: str | None = Header(default=None, alias="Last-Event-ID"),
    ctx: RequestContext = Depends(get_stream_request_context),
    db: ShramvatiDatabase = Depends(get_db),
) -> StreamingResponse:
    target_order = orderId or order_id
    resume_after_id = (last_event_id_header or lastEventId or "").strip() or None
    try:
        initial_events = db.list_timeline_events(
            group_id=ctx.group_id, order_id=target_order
        )
    except CrossGroupAccessError as exc:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=str(exc)) from exc

    if resume_after_id:
        for idx, evt in enumerate(initial_events):
            if evt.id == resume_after_id:
                initial_events = initial_events[idx + 1 :]
                break

    seen_ids: set[str] = {evt.id for evt in initial_events}
    if resume_after_id:
        seen_ids.add(resume_after_id)

    async def event_generator() -> AsyncIterator[str]:
        loop = asyncio.get_running_loop()
        queue = db.subscribe_agent_events(
            loop=loop, group_id=ctx.group_id, order_id=target_order
        )
        emitted = 0
        try:
            for evt in initial_events:
                payload = json.dumps(evt.model_dump())
                yield f"id: {evt.id}\ndata: {payload}\n\n"
                emitted += 1
                if maxEvents is not None and emitted >= maxEvents:
                    return

            if once:
                return

            while True:
                if await request.is_disconnected():
                    return
                try:
                    live_evt = await asyncio.wait_for(queue.get(), timeout=15.0)
                    if live_evt.id in seen_ids:
                        continue
                    seen_ids.add(live_evt.id)
                    payload = json.dumps(live_evt.model_dump())
                    yield f"id: {live_evt.id}\ndata: {payload}\n\n"
                    emitted += 1
                    if maxEvents is not None and emitted >= maxEvents:
                        return
                except asyncio.TimeoutError:
                    yield ": keep-alive\n\n"
        finally:
            db.unsubscribe_agent_events(queue)

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "X-Accel-Buffering": "no",
        },
    )


@router.get("/orders/{order_id}/risk", response_model=OrderRiskResponse, tags=["monitor"])
def get_order_risk(
    order_id: str,
    ctx: RequestContext = Depends(get_request_context),
    db: ShramvatiDatabase = Depends(get_db),
) -> OrderRiskResponse:
    tool_ctx = ToolExecutionContext(
        group_id=ctx.group_id, user_id=ctx.user_id, role=ctx.role
    )
    try:
        risk_bundle = check_order_risk(context=tool_ctx, order_id=order_id, db=db)
    except CrossGroupAccessError as exc:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=str(exc)) from exc
    highest = risk_bundle.get("highest_risk")
    if not highest:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Order not found")
    return OrderRiskResponse(
        orderId=str(highest["order_id"]),
        riskLevel=str(highest["risk_level"]),
        riskScore=int(highest["risk_score"]),
        completionPct=float(highest["completion_pct"]),
        reworkRatePct=float(highest["rework_rate_pct"]),
        daysRemaining=int(highest["days_remaining"]),
        stalledAssignmentCount=int(highest["stalled_assignment_count"]),
        buyerPaymentOverdue=bool(highest["buyer_payment_overdue"]),
        alerts=list(highest.get("alerts") or []),
        rescueOptions=list(highest.get("rescue_options") or []),
    )


@router.post("/monitor/run", response_model=MonitorRunResponse, tags=["monitor"])
def trigger_monitor_scan(
    payload: MonitorRunRequest | None = None,
    ctx: RequestContext = Depends(get_request_context),
    db: ShramvatiDatabase = Depends(get_db),
) -> MonitorRunResponse:
    req = payload or MonitorRunRequest()
    try:
        state = run_agent_workflow(
            trigger_event="monitor_scan",
            ctx=ctx,
            order_id=req.orderId,
            language=req.language,
            input_payload={
                "days_remaining_override": req.daysRemainingOverride,
                "stalled_assignment_count_override": req.stalledAssignmentCountOverride,
                "buyer_payment_overdue_override": req.buyerPaymentOverdueOverride,
            },
            db=db,
        )
    except (CrossGroupAccessError, ValueError) as exc:
        raise _handle_domain_error(exc) from exc

    final_out = dict(state.get("final_output") or {})
    prop_id = state.get("proposal_id")
    proposal_obj: Proposal | None = None
    if prop_id:
        for p in db.list_proposals(group_id=ctx.group_id):
            if p.id == prop_id:
                proposal_obj = p
                break

    scanned_count = 0
    for tc in state.get("tool_results") or []:
        if tc.get("tool_name") == "check_order_risk":
            scanned_count = int((tc.get("result") or {}).get("scanned_count", 0))

    return MonitorRunResponse(
        runId=str(state["run_id"]),
        scannedCount=scanned_count,
        highestRiskLevel=str(final_out.get("highest_risk_level") or "low"),
        riskScore=int(final_out.get("risk_score", 0)),
        requiresHumanApproval=bool(state.get("requires_human_approval", False)),
        proposalId=str(prop_id) if prop_id else None,
        proposal=proposal_obj,
        alerts=list(final_out.get("alerts") or []),
        rescueActions=list(final_out.get("rescue_actions") or []),
    )


# ---------------------------------------------------------------------------
# Voice, RAG, Audit & Evidence
# ---------------------------------------------------------------------------


@router.post("/voice/intake", response_model=VoiceIntakeResponse, tags=["voice"])
def voice_intake(
    payload: VoiceIntakeRequest,
    ctx: RequestContext = Depends(get_request_context),
) -> VoiceIntakeResponse:
    del ctx
    cleaned, injection_detected = sanitize_transcript_data(payload.transcript)
    lang = normalize_language(payload.locale.split("-")[0])
    parsed = process_voice_intake(transcript=payload.transcript, language=lang)
    readback = generate_readback(parsed, language=lang)
    intent = classify_voice_intent(cleaned, parsed.quantity_done)
    order_draft = (
        extract_order_draft_from_voice(cleaned, parsed)
        if intent == "create_order"
        else {}
    )
    return VoiceIntakeResponse(
        transcript=cleaned,
        locale=lang,
        intent=intent,
        extracted={
            "rawLength": len(cleaned),
            "taskName": parsed.task_name,
            "quantityDone": parsed.quantity_done,
            "unit": parsed.unit,
            "needsClarification": parsed.needs_clarification,
            "injectionDetected": injection_detected,
            "readback": readback,
            "source": parsed.source,
            "sourceType": parsed.source_type,
            **order_draft,
        },
    )


@router.post("/voice/intake-audio", response_model=VoiceIntakeResponse, tags=["voice"])
async def voice_intake_audio(
    request: Request,
    ctx: RequestContext = Depends(get_request_context),
) -> VoiceIntakeResponse:
    del ctx
    content_type = (request.headers.get("content-type") or "").lower()
    audio_bytes: bytes = b""
    mime_type = "audio/webm"
    raw_locale = "hi-IN"

    if "application/json" in content_type:
        body_json = await request.json()
        parsed_req = VoiceAudioIntakeRequest.model_validate(body_json)
        b64_payload = parsed_req.audioBase64.strip()
        if "," in b64_payload and b64_payload.lower().startswith("data:"):
            header, b64_payload = b64_payload.split(",", 1)
            header_mime = header[5:].split(";")[0].strip()
            if header_mime:
                mime_type = header_mime
        if parsed_req.mimeType.strip():
            mime_type = parsed_req.mimeType.strip()
        raw_locale = parsed_req.locale
        try:
            audio_bytes = base64.b64decode(b64_payload, validate=True)
        except Exception as exc:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid base64 audio payload.",
            ) from exc
    else:
        form = await request.form()
        upload = form.get("file") or form.get("audio")
        if upload is None or not hasattr(upload, "read"):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Audio file field 'file' is required.",
            )
        audio_bytes = await upload.read()
        mime_type = str(
            form.get("mimeType")
            or getattr(upload, "content_type", None)
            or "audio/webm"
        ).strip()
        raw_locale = str(form.get("locale") or "hi-IN").strip()

    if not audio_bytes:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Recorded audio file cannot be empty.",
        )
    if len(audio_bytes) > 8 * 1024 * 1024:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail="Audio recording exceeds 8 MB upload limit.",
        )

    lang = normalize_language(raw_locale.split("-")[0])
    parsed = process_voice_intake(
        audio_bytes=audio_bytes,
        mime_type=mime_type,
        language=lang,
    )
    cleaned, injection_detected = sanitize_transcript_data(parsed.transcript)
    readback = generate_readback(parsed, language=lang)
    intent = classify_voice_intent(cleaned, parsed.quantity_done)
    order_draft = (
        extract_order_draft_from_voice(cleaned, parsed)
        if intent == "create_order"
        else {}
    )
    return VoiceIntakeResponse(
        transcript=cleaned,
        locale=lang,
        intent=intent,
        extracted={
            "rawLength": len(cleaned),
            "audioBytes": len(audio_bytes),
            "mimeType": mime_type,
            "taskName": parsed.task_name,
            "quantityDone": parsed.quantity_done,
            "unit": parsed.unit,
            "needsClarification": parsed.needs_clarification,
            "injectionDetected": injection_detected,
            "readback": readback,
            "source": parsed.source,
            "sourceType": parsed.source_type,
            **order_draft,
        },
    )


@router.post("/tts", tags=["voice"])
async def synthesize_tts(payload: TtsRequest) -> Response:
    """Synthesize natural neural TTS audio via Gemini TTS (v1beta Kore) with edge-tts & cache fallback."""
    target_lang = payload.language or payload.lang
    try:
        result = await synthesize_tts_audio(payload.text, target_lang)
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(exc),
        ) from exc
    except ImportError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="edge-tts package is not installed.",
        ) from exc
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Neural TTS synthesis failed: {exc}",
        ) from exc

    return Response(
        content=result.audio_bytes,
        media_type=result.media_type,
        headers={
            "Cache-Control": "no-store",
            "X-TTS-Provider": result.provider,
        },
    )


@router.post("/rag/query", response_model=RagQueryResponse, tags=["knowledge"])
def rag_query(
    payload: RagQueryRequest,
    ctx: RequestContext = Depends(get_request_context),
    db: ShramvatiDatabase = Depends(get_db),
) -> RagQueryResponse:
    store = _get_rag_store(db=db, group_id=ctx.group_id)
    with _RAG_STORE_LOCK:
        result = answer_question_with_rag(
            payload.query,
            store=store,
            top_k=payload.topK,
            doc_type=payload.docType,
            language=payload.language,
        )
    citations = [c.to_dict() for c in result.citations]
    matches = [
        {
            "source": c["title"],
            "docId": c["doc_id"],
            "section": c["section"],
            "score": round(float(c["score"]), 4),
            "snippet": c["excerpt"],
        }
        for c in citations
    ]
    return RagQueryResponse(
        query=payload.query,
        found=result.found,
        answer=result.answer,
        citations=citations,
        matches=matches,
    )


@router.get("/rag/documents", response_model=list[RagDocumentSummary], tags=["knowledge"])
def list_rag_documents_route(
    ctx: RequestContext = Depends(get_request_context),
    db: ShramvatiDatabase = Depends(get_db),
) -> list[RagDocumentSummary]:
    uploaded = db.list_rag_documents(group_id=ctx.group_id)
    seen = {row["docId"] for row in uploaded}
    out: list[RagDocumentSummary] = [
        RagDocumentSummary(
            docId=row["docId"],
            title=row["title"],
            docType=row["docType"],
            language=row["language"],
            source="uploaded",
            createdAt=row["createdAt"],
        )
        for row in uploaded
    ]
    for seed in SEED_DOCUMENTS:
        if seed.doc_id not in seen:
            out.append(
                RagDocumentSummary(
                    docId=seed.doc_id,
                    title=seed.title,
                    docType=seed.doc_type,
                    language=seed.language,
                    source="seeded",
                )
            )
    return out


@router.post("/translate", response_model=TranslateResponse, tags=["knowledge"])
def translate_ui_texts(payload: TranslateRequest) -> TranslateResponse:
    """Translate user-entered order/buyer/checklist strings with cache and safe fallback."""
    translated = translate_texts(
        payload.texts,
        target_locale=payload.target_locale,
    )
    return TranslateResponse(translations=translated)


@router.post(
    "/rag/ingest",
    response_model=RagIngestResponse,
    status_code=status.HTTP_201_CREATED,
    tags=["knowledge"],
)
def rag_ingest(
    payload: RagIngestRequest,
    ctx: RequestContext = Depends(get_request_context),
    db: ShramvatiDatabase = Depends(get_db),
) -> RagIngestResponse:
    if ctx.role != "leader":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only an SHG leader may ingest new reference documents.",
        )
    doc_id = payload.docId or f"doc_{uuid.uuid4().hex[:10]}"
    store = _get_rag_store(db=db, group_id=ctx.group_id)
    db.save_rag_document(
        doc_id=doc_id,
        group_id=ctx.group_id,
        title=payload.title,
        doc_type=payload.docType,
        language=payload.language,
        content=payload.content,
        metadata=payload.metadata,
    )
    doc = DocumentInput(
        doc_id=doc_id,
        title=payload.title,
        doc_type=payload.docType,
        language=payload.language,
        content=payload.content,
        metadata=payload.metadata,
    )
    with _RAG_STORE_LOCK:
        chunks = store.ingest_document(doc)
        total_docs = store.document_count
    return RagIngestResponse(
        docId=doc_id,
        title=payload.title,
        docType=payload.docType,
        chunksCreated=len(chunks),
        totalDocuments=total_docs,
    )


@router.post(
    "/rag/ingest-pdf",
    response_model=RagIngestResponse,
    status_code=status.HTTP_201_CREATED,
    tags=["knowledge"],
)
async def rag_ingest_pdf(
    request: Request,
    ctx: RequestContext = Depends(get_request_context),
    db: ShramvatiDatabase = Depends(get_db),
) -> RagIngestResponse:
    if ctx.role != "leader":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only an SHG leader may upload PDF policy documents.",
        )

    content_type = (request.headers.get("content-type") or "").lower()
    raw_bytes: bytes = b""
    title = ""
    doc_type = "buyer_spec"
    language = "en"
    filename = "policy.pdf"

    if "application/json" in content_type:
        body = await request.json()
        title = str(body.get("title") or "").strip()
        doc_type = str(body.get("docType") or "buyer_spec").strip()
        language = normalize_language(str(body.get("language") or "en").split("-")[0])
        filename = str(body.get("fileName") or "policy.pdf").strip()
        raw_b64 = str(body.get("pdfBase64") or "").strip()
        if "," in raw_b64 and raw_b64.lower().startswith("data:"):
            raw_b64 = raw_b64.split(",", 1)[1]
        try:
            raw_bytes = base64.b64decode(raw_b64, validate=True)
        except Exception as exc:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid base64 document payload.",
            ) from exc
    else:
        form = await request.form()
        upload = form.get("file")
        if upload is None or not hasattr(upload, "read"):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Document file field 'file' is required.",
            )
        raw_bytes = await upload.read()
        filename = str(getattr(upload, "filename", None) or "policy.pdf").strip()
        title = str(form.get("title") or "").strip()
        doc_type = str(form.get("docType") or "buyer_spec").strip()
        language = normalize_language(str(form.get("language") or "en").split("-")[0])

    if not raw_bytes:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Uploaded document is empty.")
    if len(raw_bytes) > 5 * 1024 * 1024:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail="Uploaded document exceeds 5 MB limit.",
        )

    valid_types = {"buyer_spec", "group_rules", "wage_notification", "faq", "general"}
    if doc_type not in valid_types:
        doc_type = "general"

    try:
        extracted_text = extract_pdf_text(raw_bytes, filename=filename)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc

    resolved_title = title or Path(filename).stem.replace("_", " ").replace("-", " ").strip() or "SHG Policy Document"
    doc_id = f"doc_{uuid.uuid4().hex[:10]}"
    meta = {"sourceFile": filename, "format": "pdf" if filename.lower().endswith(".pdf") else "text"}

    store = _get_rag_store(db=db, group_id=ctx.group_id)
    db.save_rag_document(
        doc_id=doc_id,
        group_id=ctx.group_id,
        title=resolved_title,
        doc_type=doc_type,
        language=language,
        content=extracted_text,
        metadata=meta,
    )
    doc = DocumentInput(
        doc_id=doc_id,
        title=resolved_title,
        doc_type=doc_type,
        language=language,
        content=extracted_text,
        metadata=meta,
    )
    with _RAG_STORE_LOCK:
        chunks = store.ingest_document(doc)
        total_docs = store.document_count

    return RagIngestResponse(
        docId=doc_id,
        title=resolved_title,
        docType=doc_type,
        chunksCreated=len(chunks),
        totalDocuments=total_docs,
    )


@router.get("/audit-events", response_model=list[AuditEvent], tags=["audit"])
def list_audit_events(
    ctx: RequestContext = Depends(get_request_context),
    db: ShramvatiDatabase = Depends(get_db),
) -> list[AuditEvent]:
    return db.list_audit_events(group_id=ctx.group_id)


@router.get("/evidence", response_model=EvidenceResponse, tags=["evidence"])
def get_evidence(
    ctx: RequestContext = Depends(get_request_context),
    db: ShramvatiDatabase = Depends(get_db),
) -> EvidenceResponse:
    rag_eval: dict[str, Any] = {}
    if _RAG_EVAL_PATH.exists():
        try:
            rag_eval = json.loads(_RAG_EVAL_PATH.read_text(encoding="utf-8"))
        except Exception:
            rag_eval = {"error": "Unable to parse RAG eval report"}

    voice_eval: dict[str, Any] = {}
    if _VOICE_EVAL_PATH.exists():
        try:
            voice_eval = json.loads(_VOICE_EVAL_PATH.read_text(encoding="utf-8"))
        except Exception:
            voice_eval = {"error": "Unable to parse voice eval report"}

    recent_runs = db.list_agent_runs(group_id=ctx.group_id)[:10]
    proofs = db.list_evidence_proofs(group_id=ctx.group_id)
    return EvidenceResponse(
        generatedAt=datetime.now(timezone.utc).isoformat().replace("+00:00", "Z"),
        ragEval=rag_eval.get("summary", rag_eval),
        voiceLlmEval=voice_eval.get("summary", voice_eval),
        recentAgentRuns=recent_runs,
        testSuites=[
            {"name": "backend/tests/test_engines.py", "scope": "Deterministic money, costing, wage floor, allocation, payout, readiness"},
            {"name": "backend/tests/test_approvals.py", "scope": "SMS YES / NO / 1 / 2 parser, majority quorum, silence is never consent"},
            {"name": "backend/tests/test_negative_paths.py", "scope": "Cross-group isolation, capacity limits, rework exclusion, payout gates"},
            {"name": "backend/tests/test_rag.py", "scope": "Hybrid vector+lexical retrieval, 15-pair evaluation & checklist grounding"},
            {"name": "backend/tests/test_voice_and_evals.py", "scope": "Multilingual mr/hi/en voice intake & prompt-injection defense"},
            {"name": "backend/tests/test_agents.py", "scope": "LangGraph Supervisor, 6 specialists, allow-list tools, Critic & fallback"},
            {"name": "backend/tests/test_api.py", "scope": "End-to-end REST API, idempotency, SSE stream & RBAC isolation"},
        ],
        proofs=proofs,
    )


@router.post(
    "/evidence",
    response_model=EvidenceProofRecord,
    status_code=status.HTTP_201_CREATED,
    tags=["evidence"],
)
def upload_evidence_proof(
    payload: EvidenceCreateInput,
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
    ctx: RequestContext = Depends(get_request_context),
    db: ShramvatiDatabase = Depends(get_db),
) -> EvidenceProofRecord:
    try:
        recorded = db.record_evidence_proof(
            payload, ctx=ctx, idempotency_key=idempotency_key
        )
    except (CrossGroupAccessError, RolePermissionError, DomainValidationError, ValueError) as exc:
        raise _handle_domain_error(exc) from exc
    if not recorded:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Order not found")
    return recorded


# ---------------------------------------------------------------------------
# Buyer Milestone Portal & Raw Material Stock
# ---------------------------------------------------------------------------


@router.get(
    "/orders/{order_id}/buyer-link",
    response_model=BuyerPaymentLinkResponse,
    tags=["buyer"],
)
def get_buyer_payment_link(
    order_id: str,
    ctx: RequestContext = Depends(get_request_context),
    db: ShramvatiDatabase = Depends(get_db),
) -> BuyerPaymentLinkResponse:
    try:
        order = db.get_order(order_id, group_id=ctx.group_id)
    except CrossGroupAccessError as exc:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=str(exc)) from exc
    if not order:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Order not found")
    signed_token = create_buyer_payment_token(order_id=order.id, group_id=order.groupId)
    return BuyerPaymentLinkResponse(
        orderId=order.id,
        token=signed_token,
        path=f"/buyer/{order.id}?token={signed_token}",
    )


@router.get(
    "/buyer/orders/{order_id}",
    response_model=BuyerMilestoneResponse,
    tags=["buyer"],
)
def get_buyer_order_milestone(
    order_id: str,
    token: str | None = Query(default=None),
    buyer_token_header: str | None = Header(default=None, alias="X-Buyer-Token"),
    authorization: str | None = Header(default=None, alias="Authorization"),
    demo_role: str | None = Header(default=None, alias="X-Demo-Role"),
    db: ShramvatiDatabase = Depends(get_db),
) -> BuyerMilestoneResponse:
    settings = get_settings()
    raw_token = (token or buyer_token_header or "").strip()
    token_claims: dict[str, object] | None = None
    ctx: RequestContext | None = None

    if raw_token:
        token_claims = verify_buyer_payment_token(raw_token, order_id)
    else:
        ctx = get_request_context(authorization=authorization, demo_role=demo_role)

    milestone = db.get_buyer_milestone_view(order_id)
    if not milestone:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Order not found")
    if token_claims and str(token_claims.get("group_id") or "") != milestone.order.groupId:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Buyer payment token group mismatch.",
        )
    if ctx and ctx.group_id != milestone.order.groupId:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Order belongs to another SHG group.",
        )
    return milestone


@router.post(
    "/buyer/orders/{order_id}/confirm-payment",
    response_model=BuyerMilestoneResponse,
    tags=["buyer"],
)
def confirm_buyer_order_payment(
    order_id: str,
    payload: BuyerPaymentConfirmInput,
    token: str | None = Query(default=None),
    buyer_token_header: str | None = Header(default=None, alias="X-Buyer-Token"),
    authorization: str | None = Header(default=None, alias="Authorization"),
    demo_role: str | None = Header(default=None, alias="X-Demo-Role"),
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
    db: ShramvatiDatabase = Depends(get_db),
) -> BuyerMilestoneResponse:
    settings = get_settings()
    raw_token = (token or buyer_token_header or payload.paymentToken or "").strip()
    token_claims: dict[str, object] | None = None
    ctx: RequestContext | None = None

    if raw_token:
        token_claims = verify_buyer_payment_token(raw_token, order_id)
    else:
        ctx = get_request_context(authorization=authorization, demo_role=demo_role)
        if ctx.role != "leader":
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Only an SHG leader or signed buyer link may confirm buyer payment.",
            )

    existing = db.get_buyer_milestone_view(order_id)
    if not existing:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Order not found")
    if token_claims and str(token_claims.get("group_id") or "") != existing.order.groupId:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Buyer payment token group mismatch.",
        )
    if ctx and ctx.group_id != existing.order.groupId:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Order belongs to another SHG group.",
        )

    actor_role = "buyer" if token_claims else (ctx.role if ctx else "buyer")
    try:
        milestone = db.execute_idempotent(
            idempotency_key,
            group_id=existing.order.groupId,
            method="POST",
            path=f"/buyer/orders/{order_id}/confirm-payment",
            status_code=status.HTTP_200_OK,
            model_cls=BuyerMilestoneResponse,
            fn=lambda: db.confirm_buyer_payment(order_id, payload, actor_role=actor_role),
        )
    except (CrossGroupAccessError, DomainValidationError) as exc:
        raise _handle_domain_error(exc) from exc
    if not milestone:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Order not found")
    return milestone


@router.get(
    "/orders/{order_id}/materials",
    response_model=list[MaterialStockItemSchema],
    tags=["materials"],
)
def list_order_materials(
    order_id: str,
    ctx: RequestContext = Depends(get_request_context),
    db: ShramvatiDatabase = Depends(get_db),
) -> list[MaterialStockItemSchema]:
    try:
        items = db.list_material_stock(order_id, group_id=ctx.group_id)
    except CrossGroupAccessError as exc:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=str(exc)) from exc
    if items is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Order not found")
    return items


@router.post(
    "/orders/{order_id}/materials",
    response_model=MaterialStockItemSchema,
    status_code=status.HTTP_201_CREATED,
    tags=["materials"],
)
def add_order_material(
    order_id: str,
    payload: MaterialStockUpsertInput,
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
    ctx: RequestContext = Depends(get_request_context),
    db: ShramvatiDatabase = Depends(get_db),
) -> MaterialStockItemSchema:
    try:
        item = db.execute_idempotent(
            idempotency_key,
            group_id=ctx.group_id,
            method="POST",
            path=f"/orders/{order_id}/materials",
            status_code=status.HTTP_201_CREATED,
            model_cls=MaterialStockItemSchema,
            fn=lambda: db.upsert_material_stock(order_id, payload, ctx=ctx),
        )
    except (CrossGroupAccessError, DomainValidationError) as exc:
        raise _handle_domain_error(exc) from exc
    if not item:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Order not found")
    return item


@router.patch(
    "/materials/{material_id}",
    response_model=MaterialStockItemSchema,
    tags=["materials"],
)
def update_order_material(
    material_id: str,
    payload: MaterialStockPatchInput,
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
    ctx: RequestContext = Depends(get_request_context),
    db: ShramvatiDatabase = Depends(get_db),
) -> MaterialStockItemSchema:
    try:
        item = db.execute_idempotent(
            idempotency_key,
            group_id=ctx.group_id,
            method="PATCH",
            path=f"/materials/{material_id}",
            status_code=status.HTTP_200_OK,
            model_cls=MaterialStockItemSchema,
            fn=lambda: db.patch_material_stock(material_id, payload, ctx=ctx),
        )
    except (CrossGroupAccessError, DomainValidationError) as exc:
        raise _handle_domain_error(exc) from exc
    if not item:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Material lot not found")
    return item


@router.get(
    "/announcements",
    response_model=list[AnnouncementSchema],
    tags=["announcements"],
)
def list_announcements(
    ctx: RequestContext = Depends(get_request_context),
    db: ShramvatiDatabase = Depends(get_db),
) -> list[AnnouncementSchema]:
    return db.list_announcements(group_id=ctx.group_id)


@router.post(
    "/announcements",
    response_model=AnnouncementSchema,
    status_code=status.HTTP_201_CREATED,
    tags=["announcements"],
)
def create_announcement(
    payload: AnnouncementCreateInput,
    ctx: RequestContext = Depends(get_request_context),
    db: ShramvatiDatabase = Depends(get_db),
) -> AnnouncementSchema:
    try:
        return db.create_announcement(payload, ctx=ctx)
    except (CrossGroupAccessError, RolePermissionError, DomainValidationError) as exc:
        raise _handle_domain_error(exc) from exc


@router.get(
    "/work-offers",
    response_model=list[WorkOfferRecord],
    tags=["work-offers"],
)
def list_work_offers(
    order_id: str | None = Query(default=None),
    ctx: RequestContext = Depends(get_request_context),
    db: ShramvatiDatabase = Depends(get_db),
) -> list[WorkOfferRecord]:
    return db.list_work_offers(group_id=ctx.group_id, order_id=order_id, ctx=ctx)


@router.post(
    "/work-offers/{order_id}/respond",
    response_model=WorkOfferRecord,
    tags=["work-offers"],
)
def respond_to_work_offer(
    order_id: str,
    payload: WorkOfferRespondInput,
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
    ctx: RequestContext = Depends(get_request_context),
    db: ShramvatiDatabase = Depends(get_db),
) -> WorkOfferRecord:
    try:
        rec = db.execute_idempotent(
            idempotency_key,
            group_id=ctx.group_id,
            method="POST",
            path=f"/work-offers/{order_id}/respond",
            status_code=status.HTTP_200_OK,
            model_cls=WorkOfferRecord,
            fn=lambda: db.respond_to_work_offer(
                order_id,
                payload,
                ctx=ctx,
                idempotency_key=idempotency_key,
            ),
        )
    except (CrossGroupAccessError, RolePermissionError, DomainValidationError) as exc:
        raise _handle_domain_error(exc) from exc
    if not rec:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Order not found")
    return rec
