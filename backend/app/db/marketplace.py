"""Persistence helpers for public catalog, incoming requests, buyer profiles, and payment ledger."""

from __future__ import annotations

import hashlib
import hmac
import json
import re
import uuid
from datetime import date, datetime, timezone
from decimal import Decimal
from typing import Any

from app.engines.money import format_inr, round_money, to_decimal

# Deterministic conservative unit material + labour defaults used only for
# preliminary pre-checks before the Leader runs the full Fair-Cost Calculator.
_CATEGORY_ESTIMATES: dict[str, dict[str, Decimal]] = {
    "garments": {
        "material_per_unit": Decimal("95.00"),
        "units_per_member_day": Decimal("8"),
    },
    "food": {
        "material_per_unit": Decimal("55.00"),
        "units_per_member_day": Decimal("14"),
    },
    "food_products": {
        "material_per_unit": Decimal("55.00"),
        "units_per_member_day": Decimal("14"),
    },
    "handicrafts": {
        "material_per_unit": Decimal("120.00"),
        "units_per_member_day": Decimal("5"),
    },
    "bags_packaging": {
        "material_per_unit": Decimal("65.00"),
        "units_per_member_day": Decimal("12"),
    },
    "handloom_textiles": {
        "material_per_unit": Decimal("150.00"),
        "units_per_member_day": Decimal("4"),
    },
    "personal_care": {
        "material_per_unit": Decimal("70.00"),
        "units_per_member_day": Decimal("12"),
    },
    "festive_gifting": {
        "material_per_unit": Decimal("135.00"),
        "units_per_member_day": Decimal("6"),
    },
    "other": {
        "material_per_unit": Decimal("95.00"),
        "units_per_member_day": Decimal("8"),
    },
}
STATUTORY_DAILY_WAGE_FLOOR = Decimal("420.00")


def now() -> str:
    return datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")


def slugify(value: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", value.lower()).strip("-") or "shg"


def _table_columns(db: Any, table: str) -> set[str]:
    if db._is_postgres:
        rows = db._conn.execute(
            "SELECT column_name FROM information_schema.columns WHERE table_name = ?",
            (table,),
        ).fetchall()
        return {str(r.get("column_name", r.get("name", ""))) for r in rows}
    rows = db._conn.execute(f"PRAGMA table_info({table})").fetchall()
    return {str(r["name"]) for r in rows}


def _ensure_column(db: Any, table: str, column: str, definition: str) -> None:
    cols = _table_columns(db, table)
    if column not in cols:
        db._conn.execute(f"ALTER TABLE {table} ADD COLUMN {column} {definition}")


def ensure_marketplace_schema(db: Any) -> None:
    with db._lock:
        schema = """
        CREATE TABLE IF NOT EXISTS shg_catalog (
          id TEXT PRIMARY KEY,
          group_id TEXT NOT NULL,
          title TEXT NOT NULL,
          category TEXT NOT NULL,
          description TEXT NOT NULL DEFAULT '',
          moq INTEGER NOT NULL,
          price_min TEXT NOT NULL,
          price_max TEXT NOT NULL,
          sample_photos_json TEXT NOT NULL DEFAULT '[]',
          is_active INTEGER NOT NULL DEFAULT 1,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS incoming_orders (
          id TEXT PRIMARY KEY,
          group_id TEXT NOT NULL,
          shg_slug TEXT NOT NULL,
          order_source TEXT NOT NULL,
          item TEXT NOT NULL,
          category TEXT NOT NULL,
          quantity INTEGER NOT NULL,
          target_deadline TEXT NOT NULL,
          reference_photo_url TEXT,
          delivery_notes TEXT NOT NULL,
          delivery_address TEXT,
          buyer_contact TEXT NOT NULL,
          buyer_name TEXT NOT NULL,
          buyer_user_id TEXT,
          budget TEXT,
          buyer_actor_role TEXT NOT NULL,
          is_self_shg_order INTEGER NOT NULL DEFAULT 0,
          conflict_of_interest_note TEXT,
          precheck_status TEXT NOT NULL DEFAULT 'queued',
          precheck_result_json TEXT NOT NULL DEFAULT '{}',
          status TEXT NOT NULL DEFAULT 'incoming',
          advance_pct INTEGER,
          proposed_deadline TEXT,
          quote_total TEXT,
          internal_order_id TEXT,
          created_at TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS buyer_ledger (
          order_id TEXT PRIMARY KEY,
          group_id TEXT NOT NULL,
          total_amount TEXT NOT NULL,
          advance_paid TEXT NOT NULL DEFAULT '0.00',
          balance_due TEXT NOT NULL,
          advance_pct INTEGER NOT NULL DEFAULT 0,
          payment_status TEXT NOT NULL DEFAULT 'unpaid',
          utr TEXT,
          proof_url TEXT,
          pending_amount TEXT,
          razorpay_link_id TEXT,
          razorpay_link_url TEXT,
          receipts_json TEXT NOT NULL DEFAULT '[]',
          updated_at TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS buyer_profiles (
          user_id TEXT PRIMARY KEY,
          display_name TEXT NOT NULL DEFAULT 'Buyer',
          business_name TEXT NOT NULL DEFAULT '',
          phone TEXT,
          email TEXT,
          delivery_address TEXT NOT NULL DEFAULT '',
          gst_number TEXT,
          saved_shg_slugs_json TEXT NOT NULL DEFAULT '[]',
          updated_at TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS razorpay_events (
          event_id TEXT PRIMARY KEY,
          event_type TEXT NOT NULL,
          received_at TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS leader_notifications (
          id TEXT PRIMARY KEY,
          group_id TEXT NOT NULL,
          notification_type TEXT NOT NULL DEFAULT 'incoming_buyer_order',
          incoming_order_id TEXT,
          title TEXT NOT NULL,
          message TEXT NOT NULL,
          buyer_name TEXT NOT NULL DEFAULT '',
          item TEXT NOT NULL DEFAULT '',
          quantity INTEGER NOT NULL DEFAULT 0,
          order_source TEXT NOT NULL DEFAULT 'direct_app',
          is_read INTEGER NOT NULL DEFAULT 0,
          created_at TEXT NOT NULL
        );
        """
        for statement in schema.split(";"):
            if statement.strip():
                db._conn.execute(statement)

        # Idempotent column upgrades for older deployments
        _ensure_column(db, "shg_catalog", "description", "TEXT NOT NULL DEFAULT ''")
        _ensure_column(db, "shg_catalog", "is_active", "INTEGER NOT NULL DEFAULT 1")

        _ensure_column(db, "incoming_orders", "internal_order_id", "TEXT")
        _ensure_column(db, "incoming_orders", "delivery_address", "TEXT")
        _ensure_column(db, "incoming_orders", "buyer_user_id", "TEXT")
        _ensure_column(db, "incoming_orders", "advance_pct", "INTEGER")
        _ensure_column(db, "incoming_orders", "proposed_deadline", "TEXT")
        _ensure_column(db, "incoming_orders", "quote_total", "TEXT")

        _ensure_column(db, "buyer_ledger", "pending_amount", "TEXT")
        _ensure_column(db, "buyer_ledger", "razorpay_link_id", "TEXT")
        _ensure_column(db, "buyer_ledger", "razorpay_link_url", "TEXT")
        _ensure_column(db, "buyer_ledger", "advance_pct", "INTEGER NOT NULL DEFAULT 0")
        _ensure_column(db, "buyer_ledger", "receipts_json", "TEXT NOT NULL DEFAULT '[]'")

        _ensure_column(db, "orders", "order_source", "TEXT NOT NULL DEFAULT 'leader_manual'")
        _ensure_column(db, "orders", "advance_pct", "INTEGER")

        db._conn.execute(
            "INSERT INTO buyer_ledger(order_id,group_id,total_amount,balance_due,updated_at) "
            "SELECT id,group_id,total_amount,total_amount,updated_at FROM orders "
            "WHERE id NOT IN (SELECT order_id FROM buyer_ledger)"
        )

        catalog_count = db._conn.execute("SELECT COUNT(*) AS cnt FROM shg_catalog").fetchone()["cnt"]
        if int(catalog_count or 0) == 0:
            seeded_catalog_by_group = (
                (
                    DEMO_GROUP_A_ID,
                    (
                        (
                            "Stitched cotton tote bags",
                            "bags_packaging",
                            "Reusable 220 GSM hand-stitched cotton tote bags with reinforced handles and custom screen-print ready panels.",
                            25,
                            "180.00",
                            "260.00",
                            "/images/shg-garments.jpg",
                        ),
                        (
                            "Small-batch spice jars",
                            "food_products",
                            "Hygienically packed masala and pickle jars prepared by certified SHG food units with tamper-evident lids.",
                            40,
                            "90.00",
                            "135.00",
                            "/images/shg-food.jpg",
                        ),
                        (
                            "Woven gift baskets",
                            "festive_gifting",
                            "Handwoven bamboo and jute festive hampers ideal for corporate gifting and institutional events.",
                            20,
                            "240.00",
                            "380.00",
                            "/images/shg-crafts.jpg",
                        ),
                        (
                            "Tailored cotton kurtas",
                            "garments",
                            "Breathable hand-finished cotton kurtas and uniforms stitched to size charts with double-lock seams.",
                            30,
                            "320.00",
                            "490.00",
                            "/images/shg-garments.jpg",
                        ),
                    ),
                ),
                (
                    "11111111-1111-4111-8111-000000000002",
                    (
                        (
                            "Handloom table runners & napkins",
                            "handloom_textiles",
                            "Powerloom-free handwoven cotton dining sets in natural indigo and ochre shades.",
                            20,
                            "260.00",
                            "410.00",
                            "/images/shg-garments.jpg",
                        ),
                        (
                            "Cold-pressed turmeric & chilli packs",
                            "food_products",
                            "Sun-dried farm-sourced spices stone-ground and sealed in food-grade stand-up pouches.",
                            50,
                            "85.00",
                            "140.00",
                            "/images/shg-food.jpg",
                        ),
                    ),
                ),
                (
                    "11111111-1111-4111-8111-000000000003",
                    (
                        (
                            "Herbal neem & tulsi soap bars",
                            "personal_care",
                            "Small-batch cold-process herbal bath bars wrapped in unbleached kraft sleeves.",
                            40,
                            "55.00",
                            "95.00",
                            "/images/shg-crafts.jpg",
                        ),
                        (
                            "Handcrafted terracotta home decor",
                            "handicrafts",
                            "Kiln-fired clay planters, urli bowls, and desk organizers painted with mineral pigments.",
                            25,
                            "170.00",
                            "290.00",
                            "/images/shg-crafts.jpg",
                        ),
                    ),
                ),
                (
                    "11111111-1111-4111-8111-000000000004",
                    (
                        (
                            "Eco jute conference folders",
                            "bags_packaging",
                            "Sturdy laminated jute folders and drawstring pouches suited for workshops and summits.",
                            30,
                            "140.00",
                            "220.00",
                            "/images/shg-garments.jpg",
                        ),
                        (
                            "Diwali corporate hamper boxes",
                            "festive_gifting",
                            "Curated eco-box containing handcrafted diyas, spice sachets, and cotton table mats.",
                            25,
                            "450.00",
                            "720.00",
                            "/images/shg-crafts.jpg",
                        ),
                    ),
                ),
            )
            ts = now()
            for gid, items in seeded_catalog_by_group:
                exists_grp = db._conn.execute(
                    "SELECT 1 FROM groups WHERE id = ?", (gid,)
                ).fetchone()
                if not exists_grp:
                    continue
                for title, category, desc, moq, minimum, maximum, photo in items:
                    db._conn.execute(
                        "INSERT INTO shg_catalog "
                        "(id, group_id, title, category, description, moq, price_min, price_max, sample_photos_json, is_active, created_at, updated_at) "
                        "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)",
                        (
                            str(uuid.uuid4()),
                            gid,
                            title,
                            category,
                            desc,
                            moq,
                            minimum,
                            maximum,
                            json.dumps([photo]),
                            ts,
                            ts,
                        ),
                    )
        else:
            # Ensure newly added SHGs (Kolhapur & Nashik) also have starter items on existing DBs
            ts = now()
            extra_catalog = (
                (
                    "11111111-1111-4111-8111-000000000003",
                    (
                        (
                            "Herbal neem & tulsi soap bars",
                            "personal_care",
                            "Small-batch cold-process herbal bath bars wrapped in unbleached kraft sleeves.",
                            40,
                            "55.00",
                            "95.00",
                            "/images/shg-crafts.jpg",
                        ),
                        (
                            "Handcrafted terracotta home decor",
                            "handicrafts",
                            "Kiln-fired clay planters, urli bowls, and desk organizers painted with mineral pigments.",
                            25,
                            "170.00",
                            "290.00",
                            "/images/shg-crafts.jpg",
                        ),
                    ),
                ),
                (
                    "11111111-1111-4111-8111-000000000004",
                    (
                        (
                            "Eco jute conference folders",
                            "bags_packaging",
                            "Sturdy laminated jute folders and drawstring pouches suited for workshops and summits.",
                            30,
                            "140.00",
                            "220.00",
                            "/images/shg-garments.jpg",
                        ),
                        (
                            "Diwali corporate hamper boxes",
                            "festive_gifting",
                            "Curated eco-box containing handcrafted diyas, spice sachets, and cotton table mats.",
                            25,
                            "450.00",
                            "720.00",
                            "/images/shg-crafts.jpg",
                        ),
                    ),
                ),
            )
            for gid, items in extra_catalog:
                try:
                    exists_grp = db._conn.execute(
                        "SELECT 1 FROM groups WHERE id = ?", (gid,)
                    ).fetchone()
                    if not exists_grp:
                        continue
                    cat_cnt = int(
                        db._conn.execute(
                            "SELECT COUNT(*) AS cnt FROM shg_catalog WHERE group_id = ?", (gid,)
                        ).fetchone()["cnt"]
                        or 0
                    )
                    if cat_cnt == 0:
                        for title, category, desc, moq, minimum, maximum, photo in items:
                            db._conn.execute(
                                "INSERT INTO shg_catalog "
                                "(id, group_id, title, category, description, moq, price_min, price_max, sample_photos_json, is_active, created_at, updated_at) "
                                "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)",
                                (
                                    str(uuid.uuid4()),
                                    gid,
                                    title,
                                    category,
                                    desc,
                                    moq,
                                    minimum,
                                    maximum,
                                    json.dumps([photo]),
                                    ts,
                                    ts,
                                ),
                            )
                except Exception:
                    pass
        db._conn.commit()
    seed_buyer_demo_data(db)


DEMO_BUYER_USER_ID = "22222222-2222-4222-8222-000000000099"
DEMO_GROUP_A_ID = "11111111-1111-4111-8111-000000000001"
DEMO_GROUP_A_SLUG = "mahila-shakti-bachat-gat"
LEGACY_DEMO_SLUG_ALIASES: dict[str, str] = {
    "demo-enterprise-collective-a": DEMO_GROUP_A_ID,
    "demo-enterprise-collective-b": "11111111-1111-4111-8111-000000000002",
}
DEMO_INCOMING_REQ_1_ID = "40000000-0000-4000-8000-000000000101"
DEMO_INCOMING_REQ_2_ID = "40000000-0000-4000-8000-000000000102"
DEMO_INCOMING_REQ_3_ID = "40000000-0000-4000-8000-000000000103"
DEMO_LEADER_NOTIF_1_ID = "50000000-0000-4000-8000-000000000101"
DEMO_FOOD_ORDER_ID = "10000000-0000-4000-8000-000000000102"
DEMO_CRAFTS_ORDER_ID = "10000000-0000-4000-8000-000000000103"


def seed_buyer_demo_data(db: Any) -> None:
    """Idempotently seed 3 connected demo Buyer orders + profile + leader alert + QC photos."""
    from datetime import timedelta

    with db._lock:
        grp = db._conn.execute(
            "SELECT id, name FROM groups WHERE id = ?", (DEMO_GROUP_A_ID,)
        ).fetchone()
        if not grp:
            return
        grp_keys = set(grp.keys()) if hasattr(grp, "keys") else set()
        if "name" not in grp_keys or not grp["name"]:
            return
        # Idempotently upgrade legacy placeholder names & ensure 4 realistic SHGs exist (only after primary group is seeded)
        try:
            db._conn.execute(
                "UPDATE groups SET name = 'Mahila Shakti Bachat Gat' WHERE id = ? AND name = 'Demo Enterprise Collective A'",
                (DEMO_GROUP_A_ID,),
            )
            db._conn.execute(
                "UPDATE groups SET name = 'Savita Mahila Bachat Gat', village_area = 'Satara, Maharashtra' WHERE id = ? AND name = 'Demo Enterprise Collective B'",
                ("11111111-1111-4111-8111-000000000002",),
            )
            db._conn.execute(
                "UPDATE buyer_profiles SET display_name = 'Ananya Deshmukh', business_name = 'Sahyadri Retail & Gifting' "
                "WHERE user_id = ? AND display_name = 'Buyer (Demo)'",
                (DEMO_BUYER_USER_ID,),
            )
            db._conn.execute(
                "UPDATE incoming_orders SET shg_slug = ? WHERE group_id = ? AND shg_slug = 'demo-enterprise-collective-a'",
                (DEMO_GROUP_A_SLUG, DEMO_GROUP_A_ID),
            )
            extra_groups = (
                (
                    "11111111-1111-4111-8111-000000000003",
                    "Karveer Udyogini Mahila Gat",
                    "mr",
                    "Kolhapur, Maharashtra",
                    "karveer.shg@upi",
                    "2026-11-24T09:00:00Z",
                ),
                (
                    "11111111-1111-4111-8111-000000000004",
                    "Godavari Swayam Sahayata Gat",
                    "mr",
                    "Nashik, Maharashtra",
                    "godavari.shg@upi",
                    "2026-11-26T09:00:00Z",
                ),
            )
            for gid, gname, glang, gvillage, gupi, gcreated in extra_groups:
                exists_grp = db._conn.execute(
                    "SELECT 1 FROM groups WHERE id = ?", (gid,)
                ).fetchone()
                if not exists_grp:
                    db._conn.execute(
                        "INSERT INTO groups (id, name, primary_language, village_area, group_upi_id, created_at) "
                        "VALUES (?, ?, ?, ?, ?, ?)",
                        (gid, gname, glang, gvillage, gupi, gcreated),
                    )
            ts_cat = now()
            for gid, items in (
                (
                    "11111111-1111-4111-8111-000000000003",
                    (
                        (
                            "Herbal neem & tulsi soap bars",
                            "personal_care",
                            "Small-batch cold-process herbal bath bars wrapped in unbleached kraft sleeves.",
                            40,
                            "55.00",
                            "95.00",
                            "/images/shg-crafts.jpg",
                        ),
                        (
                            "Handcrafted terracotta home decor",
                            "handicrafts",
                            "Kiln-fired clay planters, urli bowls, and desk organizers painted with mineral pigments.",
                            25,
                            "170.00",
                            "290.00",
                            "/images/shg-crafts.jpg",
                        ),
                    ),
                ),
                (
                    "11111111-1111-4111-8111-000000000004",
                    (
                        (
                            "Eco jute conference folders",
                            "bags_packaging",
                            "Sturdy laminated jute folders and drawstring pouches suited for workshops and summits.",
                            30,
                            "140.00",
                            "220.00",
                            "/images/shg-garments.jpg",
                        ),
                        (
                            "Diwali corporate hamper boxes",
                            "festive_gifting",
                            "Curated eco-box containing handcrafted diyas, spice sachets, and cotton table mats.",
                            25,
                            "450.00",
                            "720.00",
                            "/images/shg-crafts.jpg",
                        ),
                    ),
                ),
            ):
                cat_cnt = int(
                    db._conn.execute(
                        "SELECT COUNT(*) AS cnt FROM shg_catalog WHERE group_id = ?", (gid,)
                    ).fetchone()["cnt"]
                    or 0
                )
                if cat_cnt == 0:
                    for title, category, desc, moq, minimum, maximum, photo in items:
                        db._conn.execute(
                            "INSERT INTO shg_catalog "
                            "(id, group_id, title, category, description, moq, price_min, price_max, sample_photos_json, is_active, created_at, updated_at) "
                            "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)",
                            (
                                str(uuid.uuid4()),
                                gid,
                                title,
                                category,
                                desc,
                                moq,
                                minimum,
                                maximum,
                                json.dumps([photo]),
                                ts_cat,
                                ts_cat,
                            ),
                        )
            grp = db._conn.execute(
                "SELECT id, name FROM groups WHERE id = ?", (DEMO_GROUP_A_ID,)
            ).fetchone()
        except Exception:
            pass
        group_name = str(grp["name"])
        slug = slugify(group_name)
        ts = now()
        due_incoming = (datetime.now(timezone.utc) + timedelta(days=21)).date().isoformat()

        # 1. Seed Buyer Demo Profile idempotently
        existing_profile = db._conn.execute(
            "SELECT 1 FROM buyer_profiles WHERE user_id = ?", (DEMO_BUYER_USER_ID,)
        ).fetchone()
        if not existing_profile:
            db._conn.execute(
                "INSERT INTO buyer_profiles "
                "(user_id, display_name, business_name, phone, email, delivery_address, gst_number, saved_shg_slugs_json, updated_at) "
                "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
                (
                    DEMO_BUYER_USER_ID,
                    "Ananya Deshmukh",
                    "Sahyadri Retail & Gifting",
                    "9823011299",
                    "ananya@sahyadriretail.example",
                    "MG Road, Shivajinagar, Pune, Maharashtra 411005",
                    "27AABCU9603R1ZM",
                    json.dumps([slug]),
                    ts,
                ),
            )

        # Only seed the 3 connected Buyer demo orders once when incoming_orders is empty
        incoming_count = int(
            (db._conn.execute("SELECT COUNT(*) AS cnt FROM incoming_orders").fetchone()["cnt"]) or 0
        )
        if incoming_count == 0:
            # (a) Incoming request (pending Leader review, deterministic AI pre-check computed)
            pre1_status, pre1_result = compute_incoming_precheck(
                db,
                DEMO_GROUP_A_ID,
                item="Handwoven Jute Conference Kits",
                category="handicrafts",
                quantity=40,
                target_deadline=due_incoming,
                budget="16000.00",
            )
            db._conn.execute(
                """INSERT INTO incoming_orders
                  (id, group_id, shg_slug, order_source, item, category, quantity, target_deadline,
                   reference_photo_url, delivery_notes, delivery_address, buyer_contact, buyer_name,
                   buyer_user_id, budget, buyer_actor_role, is_self_shg_order,
                   conflict_of_interest_note, precheck_status, precheck_result_json, status, created_at)
                  VALUES (?, ?, ?, 'direct_app', ?, 'handicrafts', 40, ?, ?, ?, ?, ?, ?, ?, '16000.00', 'buyer', 0, NULL, ?, ?, 'incoming', ?)""",
                (
                    DEMO_INCOMING_REQ_1_ID,
                    DEMO_GROUP_A_ID,
                    slug,
                    "Handwoven Jute Conference Kits",
                    due_incoming,
                    "/images/shg-crafts.jpg",
                    "Custom printed jute folders with cotton drawstring pouches for annual summit.",
                    "MG Road, Shivajinagar, Pune, Maharashtra 411005",
                    "9823011299",
                    "Sahyadri Eco Retail Co.",
                    DEMO_BUYER_USER_ID,
                    pre1_status,
                    json.dumps(pre1_result),
                    ts,
                ),
            )

            # Leader-only notification for incoming request (a)
            db._conn.execute(
                "INSERT INTO leader_notifications "
                "(id, group_id, notification_type, incoming_order_id, title, message, buyer_name, item, quantity, order_source, is_read, created_at) "
                "VALUES (?, ?, 'incoming_buyer_order', ?, ?, ?, ?, ?, ?, 'direct_app', 0, ?)",
                (
                    DEMO_LEADER_NOTIF_1_ID,
                    DEMO_GROUP_A_ID,
                    DEMO_INCOMING_REQ_1_ID,
                    "New bulk order request",
                    "Sahyadri Eco Retail Co. requested 40 units of Handwoven Jute Conference Kits.",
                    "Sahyadri Eco Retail Co.",
                    "Handwoven Jute Conference Kits",
                    40,
                    ts,
                ),
            )

            # (b) Quoted order (linked to seeded Crafts order ORD-2026-103, 30% advance terms)
            crafts_ord = db._conn.execute(
                "SELECT id, title, quantity, total_amount, due_date FROM orders WHERE id = ?",
                (DEMO_CRAFTS_ORDER_ID,),
            ).fetchone()
            if crafts_ord:
                crafts_total = format_inr(to_decimal(crafts_ord["total_amount"]))
                crafts_due = str(crafts_ord["due_date"])[:10]
                pre2_status, pre2_result = compute_incoming_precheck(
                    db,
                    DEMO_GROUP_A_ID,
                    item=str(crafts_ord["title"]),
                    category="handicrafts",
                    quantity=int(crafts_ord["quantity"]),
                    target_deadline=crafts_due,
                    budget=crafts_total,
                )
                pre2_result.update(
                    {
                        "leader_action": "counter_quote",
                        "leader_reason": "Includes kiln firing, mineral pigments, and 30% advance for raw clay.",
                        "quote_total": crafts_total,
                        "advance_pct": 30,
                        "proposed_deadline": crafts_due,
                    }
                )
                db._conn.execute(
                    """INSERT INTO incoming_orders
                      (id, group_id, shg_slug, order_source, item, category, quantity, target_deadline,
                       reference_photo_url, delivery_notes, delivery_address, buyer_contact, buyer_name,
                       buyer_user_id, budget, buyer_actor_role, is_self_shg_order,
                       conflict_of_interest_note, precheck_status, precheck_result_json, status,
                       advance_pct, proposed_deadline, quote_total, internal_order_id, created_at)
                      VALUES (?, ?, ?, 'direct_app', ?, 'handicrafts', ?, ?, ?, ?, ?, ?, ?, ?, ?, 'buyer', 0, NULL, ?, ?, 'counter_quote_sent', 30, ?, ?, ?, ?)""",
                    (
                        DEMO_INCOMING_REQ_2_ID,
                        DEMO_GROUP_A_ID,
                        slug,
                        str(crafts_ord["title"]),
                        int(crafts_ord["quantity"]),
                        crafts_due,
                        "/images/shg-crafts.jpg",
                        "Protective paper-pulp sleeves for each planter.",
                        "MG Road, Shivajinagar, Pune, Maharashtra 411005",
                        "9823011299",
                        "Sahyadri Eco Retail Co.",
                        DEMO_BUYER_USER_ID,
                        crafts_total,
                        pre2_status,
                        json.dumps(pre2_result),
                        crafts_due,
                        crafts_total,
                        str(crafts_ord["id"]),
                        ts,
                    ),
                )
                db._conn.execute(
                    "UPDATE buyer_ledger SET advance_pct = 30, payment_status = 'unpaid', updated_at = ? "
                    "WHERE order_id = ? AND advance_paid IN ('0', '0.00')",
                    (ts, str(crafts_ord["id"])),
                )

            # (c) Active order with 30% Advance Paid (verified receipt) + QC proof photos + Balance Due
            food_ord = db._conn.execute(
                "SELECT id, title, quantity, total_amount, due_date FROM orders WHERE id = ?",
                (DEMO_FOOD_ORDER_ID,),
            ).fetchone()
            if food_ord:
                food_total_dec = round_money(to_decimal(food_ord["total_amount"]))
                advance_dec = round_money(food_total_dec * Decimal("0.30"))
                balance_dec = round_money(food_total_dec - advance_dec)
                food_due = str(food_ord["due_date"])[:10]
                pre3_status, pre3_result = compute_incoming_precheck(
                    db,
                    DEMO_GROUP_A_ID,
                    item=str(food_ord["title"]),
                    category="food",
                    quantity=int(food_ord["quantity"]),
                    target_deadline=food_due,
                    budget=format_inr(food_total_dec),
                )
                pre3_result.update(
                    {
                        "leader_action": "accept_quote",
                        "quote_total": format_inr(food_total_dec),
                        "advance_pct": 30,
                        "buyer_response": "accept",
                    }
                )
                db._conn.execute(
                    """INSERT INTO incoming_orders
                      (id, group_id, shg_slug, order_source, item, category, quantity, target_deadline,
                       reference_photo_url, delivery_notes, delivery_address, buyer_contact, buyer_name,
                       buyer_user_id, budget, buyer_actor_role, is_self_shg_order,
                       conflict_of_interest_note, precheck_status, precheck_result_json, status,
                       advance_pct, proposed_deadline, quote_total, internal_order_id, created_at)
                      VALUES (?, ?, ?, 'direct_app', ?, 'food', ?, ?, ?, ?, ?, ?, ?, ?, ?, 'buyer', 0, NULL, ?, ?, 'buyer_accepted', 30, ?, ?, ?, ?)""",
                    (
                        DEMO_INCOMING_REQ_3_ID,
                        DEMO_GROUP_A_ID,
                        slug,
                        str(food_ord["title"]),
                        int(food_ord["quantity"]),
                        food_due,
                        "/images/shg-food.jpg",
                        "Tamper-evident shrink neck seals required before dispatch.",
                        "MG Road, Shivajinagar, Pune, Maharashtra 411005",
                        "9823011299",
                        "Sahyadri Eco Retail Co.",
                        DEMO_BUYER_USER_ID,
                        format_inr(food_total_dec),
                        pre3_status,
                        json.dumps(pre3_result),
                        food_due,
                        format_inr(food_total_dec),
                        str(food_ord["id"]),
                        ts,
                    ),
                )
                demo_receipts = [
                    {
                        "receipt_id": "RCPT-DEMO-ADV1",
                        "amount": format_inr(advance_dec),
                        "method": "upi_utr",
                        "reference": "432891024567",
                        "stage": "advance",
                        "verified_by": "leader",
                        "verified_at": ts,
                    }
                ]
                db._conn.execute(
                    "UPDATE buyer_ledger SET total_amount=?, advance_paid=?, balance_due=?, "
                    "advance_pct=30, payment_status='balance_due', utr='432891024567', "
                    "receipts_json=?, updated_at=? WHERE order_id=?",
                    (
                        format_inr(food_total_dec),
                        format_inr(advance_dec),
                        format_inr(balance_dec),
                        json.dumps(demo_receipts),
                        ts,
                        str(food_ord["id"]),
                    ),
                )
                # Seed 2 QC proof photos linked to food order so My Orders & /buyer/[orderId] show real QC gallery
                for ev_id, proof_type, caption, img_url in (
                    (
                        "ev-demo-buyer-001",
                        "batch_completion",
                        "First-5 Pilot Passed: Tamper-evident lid seal and oil fill level verified.",
                        "/images/shg-food.jpg",
                    ),
                    (
                        "ev-demo-buyer-002",
                        "packaging",
                        "Final Batch Inspection: Batch labels and corrugated packing ready for dispatch.",
                        "/images/shg-crafts.jpg",
                    ),
                ):
                    exists_ev = db._conn.execute(
                        "SELECT 1 FROM evidence_proofs WHERE id = ?", (ev_id,)
                    ).fetchone()
                    if not exists_ev:
                        db._conn.execute(
                            "INSERT INTO evidence_proofs "
                            "(id, group_id, order_id, proof_type, caption, file_name, mime_type, original_bytes, compressed_bytes, image_data_url, uploaded_by, created_at) "
                            "VALUES (?, ?, ?, ?, ?, ?, 'image/jpeg', 42000, 42000, ?, 'Quality Checker (Demo)', ?)",
                            (
                                ev_id,
                                DEMO_GROUP_A_ID,
                                str(food_ord["id"]),
                                proof_type,
                                caption,
                                f"{proof_type}.jpg",
                                img_url,
                                ts,
                            ),
                        )

        db._conn.commit()


INDEPENDENT_BUYER_GROUP_ID = "00000000-0000-4000-8000-000000000000"


def _normalize_indian_phone_10(raw: str) -> str:
    digits = re.sub(r"\D+", "", raw or "")
    if len(digits) == 12 and digits.startswith("91"):
        digits = digits[2:]
    if len(digits) == 11 and digits.startswith("0"):
        digits = digits[1:]
    if len(digits) != 10 or digits[0] not in "6789":
        raise ValueError("Enter a valid 10-digit Indian mobile number.")
    return digits


def _normalize_cat_key(raw: str) -> str:
    cleaned = (raw or "").strip()
    lower = cleaned.lower()
    if lower == "food":
        return "food_products"
    return lower if lower in {
        "garments",
        "food_products",
        "handicrafts",
        "bags_packaging",
        "handloom_textiles",
        "personal_care",
        "festive_gifting",
        "other",
    } else cleaned


def public_groups(db: Any) -> list[dict[str, Any]]:
    with db._lock:
        rows = db._conn.execute(
            "SELECT g.id, g.name, g.village_area, g.group_upi_id, "
            "(SELECT COUNT(*) FROM members m WHERE m.group_id = g.id AND m.is_active = 1) AS member_count, "
            "(SELECT COUNT(*) FROM shg_catalog c WHERE c.group_id = g.id AND c.is_active = 1) AS active_items "
            "FROM groups g ORDER BY g.created_at DESC, g.name"
        ).fetchall()
        cat_rows = db._conn.execute(
            "SELECT group_id, category, title FROM shg_catalog WHERE is_active = 1 ORDER BY created_at DESC"
        ).fetchall()

    categories_by_group: dict[str, list[str]] = {}
    titles_by_group: dict[str, list[str]] = {}
    for cr in cat_rows:
        gid = str(cr["group_id"])
        cat_val = _normalize_cat_key(str(cr["category"] or ""))
        title_val = str(cr["title"] or "").strip()
        if cat_val:
            bucket = categories_by_group.setdefault(gid, [])
            if cat_val not in bucket:
                bucket.append(cat_val)
        if title_val:
            tbucket = titles_by_group.setdefault(gid, [])
            if title_val not in tbucket:
                tbucket.append(title_val)

    used_slugs: set[str] = set()
    # Deterministic slug assignment sorted by created_at ASC so primary SHGs keep clean slugs
    result: list[dict[str, Any]] = []
    for r in reversed(rows):
        gid = str(r["id"])
        base_slug = slugify(str(r["name"]))
        slug = base_slug
        if slug in used_slugs:
            slug = f"{base_slug}-{gid[:6]}"
        used_slugs.add(slug)
        result.append(
            {
                "id": gid,
                "name": str(r["name"]),
                "slug": slug,
                "village_area": str(r["village_area"] or ""),
                "group_upi_id": r["group_upi_id"],
                "member_count": int(r["member_count"] or 0),
                "active_items": int(r["active_items"] or 0),
                "categories": categories_by_group.get(gid, []),
                "product_titles": titles_by_group.get(gid, []),
            }
        )
    # Return alphabetically by name for predictable directory ordering
    result.sort(key=lambda item: item["name"].lower())
    return result


def group_for_slug(db: Any, slug: str) -> dict[str, Any] | None:
    groups = public_groups(db)
    match = next((g for g in groups if g["slug"] == slug), None)
    if match:
        return match
    alias_group_id = LEGACY_DEMO_SLUG_ALIASES.get(slug)
    if alias_group_id:
        return next((g for g in groups if g["id"] == alias_group_id), None)
    return None


def _format_catalog_row(r: Any) -> dict[str, Any]:
    keys = set(r.keys()) if hasattr(r, "keys") else set()
    return {
        "id": str(r["id"]),
        "group_id": str(r["group_id"]),
        "title": str(r["title"]),
        "category": str(r["category"]),
        "description": str(r["description"] or "") if "description" in keys else "",
        "moq": int(r["moq"]),
        "approx_price_min": str(r["price_min"]),
        "approx_price_max": str(r["price_max"]),
        "sample_photos": json.loads(r["sample_photos_json"] or "[]"),
        "is_active": bool(r["is_active"]) if "is_active" in keys else True,
        "updated_at": str(r["updated_at"]),
    }


def catalog_list(
    db: Any, group_id: str, *, include_inactive: bool = False
) -> list[dict[str, Any]]:
    with db._lock:
        if include_inactive:
            rows = db._conn.execute(
                "SELECT * FROM shg_catalog WHERE group_id = ? ORDER BY created_at DESC",
                (group_id,),
            ).fetchall()
        else:
            rows = db._conn.execute(
                "SELECT * FROM shg_catalog WHERE group_id = ? AND is_active = 1 ORDER BY created_at DESC",
                (group_id,),
            ).fetchall()
    return [_format_catalog_row(r) for r in rows]


def catalog_add(db: Any, group_id: str, payload: Any) -> dict[str, Any]:
    item_id, timestamp = str(uuid.uuid4()), now()
    description = (getattr(payload, "description", "") or "").strip()
    is_active = bool(getattr(payload, "is_active", True))
    with db._lock:
        db._conn.execute(
            "INSERT INTO shg_catalog "
            "(id, group_id, title, category, description, moq, price_min, price_max, sample_photos_json, is_active, created_at, updated_at) "
            "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
            (
                item_id,
                group_id,
                payload.title.strip(),
                payload.category,
                description,
                payload.moq,
                payload.approx_price_min,
                payload.approx_price_max,
                json.dumps(payload.sample_photos),
                int(is_active),
                timestamp,
                timestamp,
            ),
        )
        db._conn.commit()
    return {
        "id": item_id,
        "group_id": group_id,
        "title": payload.title.strip(),
        "category": payload.category,
        "description": description,
        "moq": payload.moq,
        "approx_price_min": payload.approx_price_min,
        "approx_price_max": payload.approx_price_max,
        "sample_photos": payload.sample_photos,
        "is_active": is_active,
        "updated_at": timestamp,
    }


def catalog_update(db: Any, group_id: str, item_id: str, payload: Any) -> dict[str, Any]:
    with db._lock:
        row = db._conn.execute(
            "SELECT * FROM shg_catalog WHERE id = ? AND group_id = ?",
            (item_id, group_id),
        ).fetchone()
        if row is None:
            raise LookupError("Catalog item not found")
        current = _format_catalog_row(row)
        title = payload.title.strip() if payload.title is not None else current["title"]
        category = payload.category if payload.category is not None else current["category"]
        description = (
            payload.description.strip()
            if payload.description is not None
            else current["description"]
        )
        moq = payload.moq if payload.moq is not None else current["moq"]
        p_min = (
            payload.approx_price_min
            if payload.approx_price_min is not None
            else current["approx_price_min"]
        )
        p_max = (
            payload.approx_price_max
            if payload.approx_price_max is not None
            else current["approx_price_max"]
        )
        if to_decimal(p_min) > to_decimal(p_max):
            raise ValueError("approx_price_min cannot exceed approx_price_max")
        photos = (
            payload.sample_photos
            if payload.sample_photos is not None
            else current["sample_photos"]
        )
        is_active = (
            bool(payload.is_active)
            if payload.is_active is not None
            else current["is_active"]
        )
        timestamp = now()
        db._conn.execute(
            "UPDATE shg_catalog SET title=?, category=?, description=?, moq=?, "
            "price_min=?, price_max=?, sample_photos_json=?, is_active=?, updated_at=? "
            "WHERE id=? AND group_id=?",
            (
                title,
                category,
                description,
                moq,
                p_min,
                p_max,
                json.dumps(photos),
                int(is_active),
                timestamp,
                item_id,
                group_id,
            ),
        )
        db._conn.commit()
    return {
        "id": item_id,
        "group_id": group_id,
        "title": title,
        "category": category,
        "description": description,
        "moq": moq,
        "approx_price_min": p_min,
        "approx_price_max": p_max,
        "sample_photos": photos,
        "is_active": is_active,
        "updated_at": timestamp,
    }


def catalog_delete(db: Any, group_id: str, item_id: str) -> None:
    with db._lock:
        cur = db._conn.execute(
            "DELETE FROM shg_catalog WHERE id = ? AND group_id = ?",
            (item_id, group_id),
        )
        db._conn.commit()
        if getattr(cur, "rowcount", 1) == 0:
            raise LookupError("Catalog item not found")


def compute_incoming_precheck(
    db: Any,
    group_id: str,
    *,
    item: str,
    category: str,
    quantity: int,
    target_deadline: str,
    budget: str | None,
) -> tuple[str, dict[str, Any]]:
    """Deterministic capacity, deadline, and wage-floor pre-check for an incoming request."""
    try:
        due_date = date.fromisoformat(target_deadline[:10])
        days_remaining = max(1, (due_date - datetime.now(timezone.utc).date()).days)
        deadline_ok = True
    except ValueError:
        days_remaining = 7
        deadline_ok = False

    with db._lock:
        members = db._conn.execute(
            "SELECT available_capacity, current_assigned_load, is_available, is_active, role "
            "FROM members WHERE group_id = ? AND is_active = 1",
            (group_id,),
        ).fetchall()

    available_members = [
        m for m in members if bool(m["is_available"]) and str(m["role"]) in {"member", "leader"}
    ]
    total_free_capacity = sum(
        max(0, int(m["available_capacity"] or 0) - int(m["current_assigned_load"] or 0))
        for m in available_members
    )
    active_worker_count = max(1, len(available_members))
    capacity_ok = total_free_capacity >= quantity

    est_cfg = _CATEGORY_ESTIMATES.get(category.lower(), _CATEGORY_ESTIMATES["garments"])
    material_cost = round_money(est_cfg["material_per_unit"] * Decimal(quantity))
    person_days_needed = max(
        Decimal("1"),
        (Decimal(quantity) / est_cfg["units_per_member_day"]).quantize(Decimal("0.1")),
    )
    wage_floor_cost = round_money(person_days_needed * STATUTORY_DAILY_WAGE_FLOOR)
    minimum_fair_total = round_money(material_cost + wage_floor_cost)
    minimum_fair_per_unit = round_money(minimum_fair_total / Decimal(max(1, quantity)))

    budget_decimal = to_decimal(budget) if budget else None
    if budget_decimal is not None and budget_decimal > 0:
        budget_ok: bool | None = budget_decimal >= minimum_fair_total
        shortfall = (
            format_inr(minimum_fair_total - budget_decimal)
            if not budget_ok
            else "0.00"
        )
    else:
        budget_ok = None
        shortfall = None

    if capacity_ok and (budget_ok is not False) and deadline_ok:
        status = "ready"
    else:
        status = "review_required"

    intake_summary = (
        f"Parsed request for {quantity} units of {item} ({category}), "
        f"due in {days_remaining} day(s)."
        if deadline_ok
        else f"Parsed request for {quantity} units of {item}; verify target deadline."
    )
    if budget_ok is True:
        pricing_summary = (
            f"Budget ₹{format_inr(budget_decimal)} covers estimated materials (₹{format_inr(material_cost)}) "
            f"+ wage floor (₹{format_inr(wage_floor_cost)} at ₹{format_inr(STATUTORY_DAILY_WAGE_FLOOR)}/day)."
        )
    elif budget_ok is False:
        pricing_summary = (
            f"Budget ₹{format_inr(budget_decimal)} is ₹{shortfall} below estimated fair floor "
            f"(₹{format_inr(minimum_fair_total)}, ₹{format_inr(minimum_fair_per_unit)}/unit). Consider a counter-quote."
        )
    else:
        pricing_summary = (
            f"No buyer budget given. Estimated minimum fair total is ₹{format_inr(minimum_fair_total)} "
            f"(₹{format_inr(minimum_fair_per_unit)}/unit covering materials + ₹{format_inr(STATUTORY_DAILY_WAGE_FLOOR)}/day wage floor)."
        )

    if capacity_ok:
        allocation_summary = (
            f"SHG has {total_free_capacity} units of free capacity across {active_worker_count} available member(s) "
            f"(sufficient for {quantity} units in {days_remaining} day(s))."
        )
    else:
        gap = quantity - total_free_capacity
        allocation_summary = (
            f"Short by {gap} units: {total_free_capacity} free capacity across {active_worker_count} available member(s). "
            f"Extend deadline or adjust quantity."
        )

    result = {
        "deadline_parseable": deadline_ok,
        "days_remaining": days_remaining,
        "budget_provided": budget_decimal is not None,
        "available_capacity": total_free_capacity,
        "available_members": active_worker_count,
        "capacity_ok": capacity_ok,
        "estimated_material_cost": format_inr(material_cost),
        "estimated_wage_floor_cost": format_inr(wage_floor_cost),
        "estimated_person_days": str(person_days_needed),
        "statutory_daily_wage_floor": format_inr(STATUTORY_DAILY_WAGE_FLOOR),
        "minimum_fair_total": format_inr(minimum_fair_total),
        "minimum_fair_per_unit": format_inr(minimum_fair_per_unit),
        "budget_ok": budget_ok,
        "budget_shortfall": shortfall,
        "intake_agent": intake_summary,
        "pricing_agent": pricing_summary,
        "allocation_agent": allocation_summary,
    }
    return status, result


def _format_incoming_row(r: Any) -> dict[str, Any]:
    keys = set(r.keys()) if hasattr(r, "keys") else set()
    precheck = json.loads(r["precheck_result_json"] or "{}")
    return {
        "id": str(r["id"]),
        "internal_order_id": r["internal_order_id"],
        "shg_slug": str(r["shg_slug"]),
        "shg_name": str(r["shg_name"]) if "shg_name" in keys and r["shg_name"] else None,
        "order_source": str(r["order_source"]),
        "item": str(r["item"]),
        "category": str(r["category"]),
        "quantity": int(r["quantity"]),
        "target_deadline": str(r["target_deadline"]),
        "reference_photo_url": r["reference_photo_url"],
        "delivery_notes": str(r["delivery_notes"] or ""),
        "delivery_address": r["delivery_address"] if "delivery_address" in keys else None,
        "buyer_contact": str(r["buyer_contact"]),
        "buyer_name": str(r["buyer_name"]),
        "buyer_user_id": r["buyer_user_id"] if "buyer_user_id" in keys else None,
        "budget": r["budget"],
        "buyer_actor_role": str(r["buyer_actor_role"]),
        "is_self_shg_order": bool(r["is_self_shg_order"]),
        "conflict_of_interest_note": r["conflict_of_interest_note"],
        "precheck_status": str(r["precheck_status"]),
        "precheck_result": precheck,
        "status": str(r["status"]),
        "advance_pct": int(r["advance_pct"]) if "advance_pct" in keys and r["advance_pct"] is not None else None,
        "proposed_deadline": r["proposed_deadline"] if "proposed_deadline" in keys else None,
        "quote_total": (
            r["quote_total"]
            if "quote_total" in keys and r["quote_total"]
            else precheck.get("quote_total")
        ),
        "created_at": str(r["created_at"]),
    }


def create_incoming(
    db: Any,
    group: dict[str, Any],
    payload: Any,
    role: str,
    caller_group: str | None,
    buyer_user_id: str | None = None,
) -> dict[str, Any]:
    buyer_role = role
    is_self = bool(
        caller_group
        and caller_group == group["id"]
        and buyer_role in {"leader", "member", "quality_checker"}
    )
    conflict = (
        "Self SHG order: Group Quorum must explicitly review this conflict of interest."
        if is_self
        else None
    )
    item_id, timestamp = str(uuid.uuid4()), now()
    budget = format_inr(payload.budget) if payload.budget is not None else None
    precheck_status, precheck_result = compute_incoming_precheck(
        db,
        group["id"],
        item=payload.item.strip(),
        category=payload.category,
        quantity=payload.quantity,
        target_deadline=payload.target_deadline,
        budget=budget,
    )
    delivery_address = (getattr(payload, "delivery_address", None) or "").strip() or None
    with db._lock:
        db._conn.execute(
            """INSERT INTO incoming_orders
              (id, group_id, shg_slug, order_source, item, category, quantity, target_deadline,
               reference_photo_url, delivery_notes, delivery_address, buyer_contact, buyer_name,
               buyer_user_id, budget, buyer_actor_role, is_self_shg_order,
               conflict_of_interest_note, precheck_status, precheck_result_json, created_at)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            (
                item_id,
                group["id"],
                group["slug"],
                payload.order_source,
                payload.item.strip(),
                payload.category,
                payload.quantity,
                payload.target_deadline,
                payload.reference_photo_url,
                payload.delivery_notes,
                delivery_address,
                payload.buyer_contact,
                payload.buyer_name.strip(),
                buyer_user_id,
                budget,
                buyer_role,
                int(is_self),
                conflict,
                precheck_status,
                json.dumps(precheck_result),
                timestamp,
            ),
        )
        # Notify ONLY the SHG Leader when a buyer places a direct or storefront order
        if payload.order_source in {"direct_app", "storefront_link", "ondc", "whatsapp"}:
            notif_id = str(uuid.uuid4())
            cleaned_item = payload.item.strip()
            cleaned_buyer = payload.buyer_name.strip()
            db._conn.execute(
                "INSERT INTO leader_notifications "
                "(id, group_id, notification_type, incoming_order_id, title, message, buyer_name, item, quantity, order_source, is_read, created_at) "
                "VALUES (?, ?, 'incoming_buyer_order', ?, ?, ?, ?, ?, ?, ?, 0, ?)",
                (
                    notif_id,
                    group["id"],
                    item_id,
                    "New bulk order request",
                    f"{cleaned_buyer} requested {payload.quantity} units of {cleaned_item}.",
                    cleaned_buyer,
                    cleaned_item,
                    payload.quantity,
                    payload.order_source,
                    timestamp,
                ),
            )
        db._conn.commit()
    return {
        "id": item_id,
        "shg_slug": group["slug"],
        "shg_name": group.get("name"),
        "order_source": payload.order_source,
        "item": payload.item.strip(),
        "category": payload.category,
        "quantity": payload.quantity,
        "target_deadline": payload.target_deadline,
        "reference_photo_url": payload.reference_photo_url,
        "delivery_notes": payload.delivery_notes,
        "delivery_address": delivery_address,
        "buyer_contact": payload.buyer_contact,
        "buyer_name": payload.buyer_name.strip(),
        "buyer_user_id": buyer_user_id,
        "budget": budget,
        "buyer_actor_role": buyer_role,
        "is_self_shg_order": is_self,
        "conflict_of_interest_note": conflict,
        "precheck_status": precheck_status,
        "precheck_result": precheck_result,
        "status": "incoming",
        "advance_pct": None,
        "proposed_deadline": None,
        "quote_total": None,
        "created_at": timestamp,
    }


def incoming_list(db: Any, group_id: str) -> list[dict[str, Any]]:
    with db._lock:
        rows = db._conn.execute(
            "SELECT i.*, g.name AS shg_name FROM incoming_orders i "
            "LEFT JOIN groups g ON g.id = i.group_id "
            "WHERE i.group_id = ? ORDER BY i.created_at DESC",
            (group_id,),
        ).fetchall()
    return [_format_incoming_row(r) for r in rows]


def set_precheck_result(
    db: Any, request_id: str, result: dict[str, Any], status: str = "complete"
) -> None:
    with db._lock:
        db._conn.execute(
            "UPDATE incoming_orders SET precheck_status=?, precheck_result_json=? WHERE id=?",
            (status, json.dumps(result, default=str), request_id),
        )
        db._conn.commit()


def update_incoming_action(
    db: Any,
    request_id: str,
    group_id: str,
    action: str,
    reason: str | None,
    quote_total: str | None,
    advance_pct: int | None = None,
    proposed_deadline: str | None = None,
) -> dict[str, Any]:
    if action == "decline" and not (reason or "").strip():
        raise ValueError("A reason is required to decline an incoming request")
    if action == "counter_quote" and quote_total is None:
        raise ValueError("A quote total is required for a counter-quote")
    with db._lock:
        row = db._conn.execute(
            "SELECT * FROM incoming_orders WHERE id=? AND group_id=?",
            (request_id, group_id),
        ).fetchone()
        if row is None:
            raise LookupError("Incoming request not found")
        state = {
            "accept_quote": "quote_ready",
            "counter_quote": "counter_quote_sent",
            "decline": "declined",
        }[action]
        result = json.loads(row["precheck_result_json"] or "{}")
        cleaned_reason = (reason or "").strip()
        effective_quote = format_inr(quote_total) if quote_total is not None else None
        effective_adv = advance_pct if advance_pct is not None else row["advance_pct"]
        effective_deadline = proposed_deadline or row["proposed_deadline"]
        result.update(
            {
                "leader_action": action,
                "leader_reason": cleaned_reason,
                "quote_total": effective_quote,
                "advance_pct": effective_adv,
                "proposed_deadline": effective_deadline,
            }
        )
        db._conn.execute(
            "UPDATE incoming_orders SET status=?, precheck_result_json=?, "
            "advance_pct=?, proposed_deadline=?, quote_total=? WHERE id=?",
            (
                state,
                json.dumps(result),
                effective_adv,
                effective_deadline,
                effective_quote,
                request_id,
            ),
        )
        order_id = row["internal_order_id"]
        if order_id and effective_quote and action in {"accept_quote", "counter_quote"}:
            qty = max(1, int(row["quantity"] or 1))
            per_unit = format_inr(to_decimal(effective_quote) / Decimal(qty))
            db._conn.execute(
                "UPDATE orders SET total_amount=?, quoted_rate_per_unit=?, advance_pct=?, updated_at=? "
                "WHERE id=? AND group_id=?",
                (effective_quote, per_unit, effective_adv, now(), order_id, group_id),
            )
            sync_ledger_total(db, str(order_id), group_id, effective_quote, advance_pct=effective_adv)
        db._conn.commit()
    return {
        "id": request_id,
        "status": state,
        "reason": cleaned_reason,
        "quote_total": effective_quote,
        "advance_pct": effective_adv,
        "proposed_deadline": effective_deadline,
        "internal_order_id": order_id,
        "request": dict(row),
    }


def buyer_respond_quote(
    db: Any, request_id: str, action: str, reason: str | None = None
) -> dict[str, Any]:
    with db._lock:
        row = db._conn.execute(
            "SELECT * FROM incoming_orders WHERE id = ?", (request_id,)
        ).fetchone()
        if row is None:
            raise LookupError("Incoming request not found")
        if str(row["status"]) not in {"quote_ready", "counter_quote_sent"}:
            raise ValueError("This request does not have an active quote awaiting response")
        next_status = "buyer_accepted" if action == "accept" else "buyer_declined"
        precheck = json.loads(row["precheck_result_json"] or "{}")
        precheck["buyer_response"] = action
        precheck["buyer_response_reason"] = (reason or "").strip()
        db._conn.execute(
            "UPDATE incoming_orders SET status=?, precheck_result_json=? WHERE id=?",
            (next_status, json.dumps(precheck), request_id),
        )
        if action == "accept" and row["internal_order_id"] and row["quote_total"]:
            sync_ledger_total(
                db,
                str(row["internal_order_id"]),
                str(row["group_id"]),
                row["quote_total"],
                advance_pct=row["advance_pct"],
            )
        db._conn.commit()
    return {
        "id": request_id,
        "status": next_status,
        "internal_order_id": row["internal_order_id"],
        "quote_total": row["quote_total"],
    }


def link_internal_order(db: Any, request_id: str, group_id: str, order_id: str) -> None:
    with db._lock:
        db._conn.execute(
            "UPDATE incoming_orders SET internal_order_id=? WHERE id=? AND group_id=?",
            (order_id, request_id, group_id),
        )
        db._conn.commit()


def ledger_add(
    db: Any, order_id: str, group_id: str, total: Any, advance_pct: int | None = None
) -> None:
    amount = round_money(total)
    adv_pct = int(advance_pct or 0)
    with db._lock:
        db._conn.execute(
            "INSERT INTO buyer_ledger(order_id,group_id,total_amount,balance_due,advance_pct,updated_at) "
            "VALUES(?,?,?,?,?,?) ON CONFLICT(order_id) DO NOTHING",
            (order_id, group_id, format_inr(amount), format_inr(amount), adv_pct, now()),
        )
        db._conn.commit()


def sync_ledger_total(
    db: Any,
    order_id: str,
    group_id: str,
    total: Any,
    *,
    advance_pct: int | None = None,
) -> None:
    """Create or update an unpaid ledger from the approved exact quote."""
    amount = round_money(total)
    adv_pct = int(advance_pct) if advance_pct is not None else 0
    with db._lock:
        row = db._conn.execute(
            "SELECT advance_paid, pending_amount, advance_pct FROM buyer_ledger WHERE order_id=?",
            (order_id,),
        ).fetchone()
        if row is None:
            db._conn.execute(
                "INSERT INTO buyer_ledger(order_id,group_id,total_amount,balance_due,advance_pct,updated_at) "
                "VALUES(?,?,?,?,?,?)",
                (order_id, group_id, format_inr(amount), format_inr(amount), adv_pct, now()),
            )
        elif to_decimal(row["advance_paid"] or "0") <= 0 and not row["pending_amount"]:
            next_adv_pct = adv_pct if advance_pct is not None else int(row["advance_pct"] or 0)
            db._conn.execute(
                "UPDATE buyer_ledger SET total_amount=?, balance_due=?, advance_pct=?, updated_at=? "
                "WHERE order_id=? AND group_id=?",
                (format_inr(amount), format_inr(amount), next_adv_pct, now(), order_id, group_id),
            )


def _format_ledger_row(r: Any) -> dict[str, Any]:
    keys = set(r.keys()) if hasattr(r, "keys") else set()
    receipts = json.loads(r["receipts_json"] or "[]") if "receipts_json" in keys else []
    return {
        "order_id": str(r["order_id"]),
        "order_code": str(r["code"]) if "code" in keys and r["code"] else "",
        "buyer_name": str(r["buyer_name"]) if "buyer_name" in keys else "",
        "buyer_contact": str(r["buyer_contact"] or "") if "buyer_contact" in keys else "",
        "order": str(r["title"]) if "title" in keys else "",
        "quantity": int(r["quantity"]) if "quantity" in keys else 0,
        "shg_name": str(r["shg_name"]) if "shg_name" in keys and r["shg_name"] else "",
        "shg_upi_id": r["group_upi_id"] if "group_upi_id" in keys else None,
        "total_amount": str(r["total_amount"]),
        "advance_paid": str(r["advance_paid"]),
        "balance_pending": str(r["balance_due"]),
        "advance_pct": int(r["advance_pct"] or 0) if "advance_pct" in keys else 0,
        "payment_status": str(r["payment_status"]),
        "pending_confirmation": r["pending_amount"],
        "razorpay_link_url": r["razorpay_link_url"],
        "utr": r["utr"],
        "proof_url": r["proof_url"],
        "receipts": receipts,
        "updated_at": str(r["updated_at"]),
    }


def ledger_list(db: Any, group_id: str) -> list[dict[str, Any]]:
    with db._lock:
        rows = db._conn.execute(
            "SELECT l.*, o.code, o.buyer_name, o.buyer_contact, o.title, o.quantity, o.shg_name, g.group_upi_id "
            "FROM buyer_ledger l "
            "JOIN orders o ON o.id = l.order_id "
            "LEFT JOIN groups g ON g.id = l.group_id "
            "WHERE l.group_id = ? ORDER BY l.updated_at DESC",
            (group_id,),
        ).fetchall()
    return [_format_ledger_row(r) for r in rows]


def confirm_proof(
    db: Any, order_id: str, payload: Any, *, group_id: str | None = None
) -> dict[str, Any]:
    with db._lock:
        if group_id:
            row = db._conn.execute(
                "SELECT * FROM buyer_ledger WHERE order_id=? AND group_id=?",
                (order_id, group_id),
            ).fetchone()
        else:
            row = db._conn.execute(
                "SELECT * FROM buyer_ledger WHERE order_id=?", (order_id,)
            ).fetchone()
        if row is None:
            raise ValueError("Buyer ledger not found")
        total = to_decimal(row["total_amount"])
        advance = round_money(payload.amount)
        if advance > total:
            raise ValueError("Payment exceeds order total")
        already_paid = to_decimal(row["advance_paid"])
        if advance + already_paid > total:
            raise ValueError("Payment exceeds remaining order balance")
        db._conn.execute(
            "UPDATE buyer_ledger SET pending_amount=?, utr=?, proof_url=?, updated_at=? WHERE order_id=?",
            (format_inr(advance), payload.utr, payload.screenshot_url, now(), order_id),
        )
        db._conn.commit()
    return {
        "order_id": order_id,
        "advance_paid": format_inr(already_paid),
        "pending_confirmation": format_inr(advance),
        "balance_pending": format_inr(total - already_paid),
        "payment_status": row["payment_status"],
        "utr": payload.utr,
        "proof_url": payload.screenshot_url,
    }


def _append_receipt(
    existing_json: str | None,
    *,
    amount: str,
    method: str,
    reference: str,
    stage: str,
    verified_by: str,
) -> list[dict[str, Any]]:
    receipts = json.loads(existing_json or "[]")
    receipts.append(
        {
            "receipt_id": f"RCPT-{uuid.uuid4().hex[:8].upper()}",
            "amount": amount,
            "method": method,
            "reference": reference,
            "stage": stage,
            "verified_by": verified_by,
            "verified_at": now(),
        }
    )
    return receipts


def approve_proof(
    db: Any, order_id: str, *, group_id: str | None = None, verified_by: str = "leader"
) -> dict[str, Any]:
    with db._lock:
        if group_id:
            row = db._conn.execute(
                "SELECT * FROM buyer_ledger WHERE order_id=? AND group_id=?",
                (order_id, group_id),
            ).fetchone()
        else:
            row = db._conn.execute(
                "SELECT * FROM buyer_ledger WHERE order_id=?", (order_id,)
            ).fetchone()
        if row is None:
            raise LookupError("Buyer ledger not found")
        if not row["pending_amount"]:
            raise ValueError("No payment proof is awaiting confirmation")
        total = to_decimal(row["total_amount"])
        pending_dec = to_decimal(row["pending_amount"])
        paid = round_money(to_decimal(row["advance_paid"]) + pending_dec)
        state = "fully_paid" if paid >= total else "advance_paid"
        stage = "final_balance" if state == "fully_paid" else "advance"
        keys = set(row.keys()) if hasattr(row, "keys") else set()
        receipts = _append_receipt(
            row["receipts_json"] if "receipts_json" in keys else "[]",
            amount=format_inr(pending_dec),
            method="upi_utr",
            reference=str(row["utr"] or ""),
            stage=stage,
            verified_by=verified_by,
        )
        ts = now()
        db._conn.execute(
            "UPDATE buyer_ledger SET advance_paid=?, balance_due=?, payment_status=?, "
            "pending_amount=NULL, receipts_json=?, updated_at=? WHERE order_id=?",
            (
                format_inr(paid),
                format_inr(max(Decimal("0.00"), total - paid)),
                state,
                json.dumps(receipts),
                ts,
                order_id,
            ),
        )
        if state == "fully_paid":
            db._conn.execute(
                "UPDATE orders SET buyer_paid=1, updated_at=? WHERE id=?", (ts, order_id)
            )
        db._conn.commit()
    return {
        "order_id": order_id,
        "advance_paid": format_inr(paid),
        "balance_pending": format_inr(max(Decimal("0.00"), total - paid)),
        "payment_status": state,
        "utr": row["utr"],
        "proof_url": row["proof_url"],
        "receipts": receipts,
    }


def mark_balance_due(db: Any, order_id: str) -> None:
    with db._lock:
        db._conn.execute(
            "UPDATE buyer_ledger SET payment_status='balance_due', updated_at=? "
            "WHERE order_id=? AND payment_status IN ('unpaid','advance_paid')",
            (now(), order_id),
        )


def verify_razorpay_signature(body: bytes, signature: str | None, secret: str) -> bool:
    if not signature or not secret:
        return False
    expected = hmac.new(secret.encode(), body, hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, signature.strip())


def apply_razorpay_event(
    db: Any, event_id: str, event_type: str, body: dict[str, Any]
) -> bool:
    if event_type not in {"payment_link.partially_paid", "payment_link.paid"}:
        return False
    entity = body.get("payload", {}).get("payment_link", {}).get("entity", {})
    reference = str(entity.get("reference_id") or "")
    amount_paid = Decimal(str(entity.get("amount_paid", 0))) / Decimal(100)
    with db._lock:
        duplicate = db._conn.execute(
            "SELECT 1 FROM razorpay_events WHERE event_id=?", (event_id,)
        ).fetchone()
        if duplicate:
            return False
        row = db._conn.execute(
            "SELECT * FROM buyer_ledger WHERE order_id=?", (reference,)
        ).fetchone()
        db._conn.execute(
            "INSERT INTO razorpay_events VALUES (?, ?, ?)", (event_id, event_type, now())
        )
        if row:
            total = to_decimal(row["total_amount"])
            prev_paid = to_decimal(row["advance_paid"])
            if event_type == "payment_link.paid" and amount_paid <= 0:
                amount_paid = total
            paid = min(total, max(prev_paid, round_money(amount_paid)))
            delta = max(Decimal("0.00"), paid - prev_paid)
            state = "fully_paid" if paid >= total else ("advance_paid" if paid > 0 else "unpaid")
            keys = set(row.keys()) if hasattr(row, "keys") else set()
            receipts = (
                _append_receipt(
                    row["receipts_json"] if "receipts_json" in keys else "[]",
                    amount=format_inr(delta if delta > 0 else paid),
                    method="razorpay_link",
                    reference=str(entity.get("id") or event_id),
                    stage="final_balance" if state == "fully_paid" else "advance",
                    verified_by="razorpay_webhook",
                )
                if delta > 0 or state == "fully_paid"
                else json.loads(row["receipts_json"] or "[]")
                if "receipts_json" in keys
                else []
            )
            ts = now()
            db._conn.execute(
                "UPDATE buyer_ledger SET advance_paid=?, balance_due=?, payment_status=?, "
                "receipts_json=?, updated_at=? WHERE order_id=?",
                (
                    format_inr(paid),
                    format_inr(max(Decimal("0.00"), total - paid)),
                    state,
                    json.dumps(receipts),
                    ts,
                    reference,
                ),
            )
            if state == "fully_paid":
                db._conn.execute(
                    "UPDATE orders SET buyer_paid=1, updated_at=? WHERE id=?",
                    (ts, reference),
                )
                db._write_audit_event(
                    group_id=str(row["group_id"]),
                    entity_type="order",
                    entity_id=reference,
                    action="buyer_payment_gate3_unlocked",
                    actor_id="razorpay-webhook",
                    actor_role="razorpay",
                    details={"event_id": event_id, "source": "razorpay", "verified": True},
                )
        db._conn.commit()
    return bool(row)


# ---------------------------------------------------------------------------
# Buyer Profiles & Buyer Workspace Queries
# ---------------------------------------------------------------------------

def buyer_profile_get(db: Any, user_id: str) -> dict[str, Any]:
    with db._lock:
        row = db._conn.execute(
            "SELECT * FROM buyer_profiles WHERE user_id = ?", (user_id,)
        ).fetchone()
    if row:
        return {
            "user_id": str(row["user_id"]),
            "display_name": str(row["display_name"] or "Buyer"),
            "business_name": str(row["business_name"] or ""),
            "phone": row["phone"],
            "email": row["email"],
            "delivery_address": str(row["delivery_address"] or ""),
            "gst_number": row["gst_number"],
            "saved_shg_slugs": json.loads(row["saved_shg_slugs_json"] or "[]"),
            "updated_at": str(row["updated_at"]),
        }
    return {
        "user_id": user_id,
        "display_name": "Ananya Deshmukh" if user_id.endswith("0099") else "Buyer",
        "business_name": "Sahyadri Retail & Gifting" if user_id.endswith("0099") else "",
        "phone": "9823011299" if user_id.endswith("0099") else None,
        "email": "ananya@sahyadriretail.example" if user_id.endswith("0099") else None,
        "delivery_address": "MG Road, Shivajinagar, Pune, Maharashtra 411005" if user_id.endswith("0099") else "",
        "gst_number": None,
        "saved_shg_slugs": [DEMO_GROUP_A_SLUG] if user_id.endswith("0099") else [],
        "updated_at": now(),
    }


def buyer_profile_upsert(
    db: Any, user_id: str, payload: Any
) -> dict[str, Any]:
    current = buyer_profile_get(db, user_id)
    display_name = (
        payload.display_name.strip()
        if getattr(payload, "display_name", None) and payload.display_name.strip()
        else current["display_name"]
    )
    business_name = (
        payload.business_name.strip()
        if getattr(payload, "business_name", None) is not None
        else current["business_name"]
    )
    phone = (
        payload.phone.strip() or None
        if getattr(payload, "phone", None) is not None
        else current["phone"]
    )
    email = (
        payload.email.strip() or None
        if getattr(payload, "email", None) is not None
        else current["email"]
    )
    delivery_address = (
        payload.delivery_address.strip()
        if getattr(payload, "delivery_address", None) is not None
        else current["delivery_address"]
    )
    gst_number = (
        payload.gst_number.strip().upper() or None
        if getattr(payload, "gst_number", None) is not None
        else current["gst_number"]
    )
    saved_shg_slugs = (
        list(dict.fromkeys(s.strip() for s in payload.saved_shg_slugs if s.strip()))
        if getattr(payload, "saved_shg_slugs", None) is not None
        else current["saved_shg_slugs"]
    )
    ts = now()
    with db._lock:
        db._conn.execute(
            "INSERT INTO buyer_profiles "
            "(user_id, display_name, business_name, phone, email, delivery_address, gst_number, saved_shg_slugs_json, updated_at) "
            "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) "
            "ON CONFLICT(user_id) DO UPDATE SET "
            "display_name=excluded.display_name, business_name=excluded.business_name, "
            "phone=excluded.phone, email=excluded.email, delivery_address=excluded.delivery_address, "
            "gst_number=excluded.gst_number, saved_shg_slugs_json=excluded.saved_shg_slugs_json, "
            "updated_at=excluded.updated_at",
            (
                user_id,
                display_name,
                business_name,
                phone,
                email,
                delivery_address,
                gst_number,
                json.dumps(saved_shg_slugs),
                ts,
            ),
        )
        db._conn.commit()
    return {
        "user_id": user_id,
        "display_name": display_name,
        "business_name": business_name,
        "phone": phone,
        "email": email,
        "delivery_address": delivery_address,
        "gst_number": gst_number,
        "saved_shg_slugs": saved_shg_slugs,
        "updated_at": ts,
    }


def buyer_register_or_load(
    db: Any,
    *,
    display_name: str,
    phone: str,
    business_name: str = "",
    delivery_address: str = "",
    email: str | None = None,
) -> dict[str, Any]:
    """Create or load an independent Buyer account in buyer_profiles without SHG binding."""
    clean_name = display_name.strip()
    if not clean_name:
        raise ValueError("Buyer name is required.")
    phone_10 = _normalize_indian_phone_10(phone)
    clean_business = business_name.strip()
    clean_address = delivery_address.strip()
    clean_email = (email or "").strip() or None
    ts = now()

    with db._lock:
        existing = db._conn.execute(
            "SELECT * FROM buyer_profiles WHERE phone = ? OR phone = ? LIMIT 1",
            (phone_10, f"+91{phone_10}"),
        ).fetchone()
        if existing:
            user_id = str(existing["user_id"])
            next_name = clean_name or str(existing["display_name"] or "Buyer")
            next_business = clean_business if clean_business else str(existing["business_name"] or "")
            next_address = clean_address if clean_address else str(existing["delivery_address"] or "")
            next_email = clean_email if clean_email else existing["email"]
            saved_slugs = json.loads(existing["saved_shg_slugs_json"] or "[]")
            db._conn.execute(
                "UPDATE buyer_profiles SET display_name=?, business_name=?, phone=?, email=?, "
                "delivery_address=?, updated_at=? WHERE user_id=?",
                (next_name, next_business, phone_10, next_email, next_address, ts, user_id),
            )
            db._conn.commit()
            return {
                "user_id": user_id,
                "display_name": next_name,
                "business_name": next_business,
                "phone": phone_10,
                "email": next_email,
                "delivery_address": next_address,
                "gst_number": existing["gst_number"],
                "saved_shg_slugs": saved_slugs,
                "updated_at": ts,
            }

        # Deterministic-free unique buyer UUID so every buyer account is fully independent
        user_id = str(uuid.uuid4())
        db._conn.execute(
            "INSERT INTO buyer_profiles "
            "(user_id, display_name, business_name, phone, email, delivery_address, gst_number, saved_shg_slugs_json, updated_at) "
            "VALUES (?, ?, ?, ?, ?, ?, NULL, '[]', ?)",
            (user_id, clean_name, clean_business, phone_10, clean_email, clean_address, ts),
        )
        db._conn.commit()
    return {
        "user_id": user_id,
        "display_name": clean_name,
        "business_name": clean_business,
        "phone": phone_10,
        "email": clean_email,
        "delivery_address": clean_address,
        "gst_number": None,
        "saved_shg_slugs": [],
        "updated_at": ts,
    }


def buyer_orders_list(
    db: Any, *, buyer_user_id: str | None = None, buyer_contact: str | None = None
) -> list[dict[str, Any]]:
    with db._lock:
        if buyer_user_id:
            rows = db._conn.execute(
                "SELECT i.*, g.name AS shg_name, g.group_upi_id, "
                "o.code AS order_code, o.status AS order_status, o.quality_passed, o.buyer_paid, o.total_amount AS order_total, "
                "l.total_amount AS ledger_total, l.advance_paid, l.balance_due, l.payment_status, "
                "l.pending_amount, l.utr, l.proof_url, l.razorpay_link_url, l.receipts_json, l.advance_pct AS ledger_advance_pct "
                "FROM incoming_orders i "
                "LEFT JOIN groups g ON g.id = i.group_id "
                "LEFT JOIN orders o ON o.id = i.internal_order_id "
                "LEFT JOIN buyer_ledger l ON l.order_id = i.internal_order_id "
                "WHERE i.buyer_user_id = ? OR (i.buyer_contact = ? AND ? IS NOT NULL AND ? != '') "
                "ORDER BY i.created_at DESC",
                (buyer_user_id, buyer_contact or "", buyer_contact, buyer_contact),
            ).fetchall()
        else:
            rows = db._conn.execute(
                "SELECT i.*, g.name AS shg_name, g.group_upi_id, "
                "o.code AS order_code, o.status AS order_status, o.quality_passed, o.buyer_paid, o.total_amount AS order_total, "
                "l.total_amount AS ledger_total, l.advance_paid, l.balance_due, l.payment_status, "
                "l.pending_amount, l.utr, l.proof_url, l.razorpay_link_url, l.receipts_json, l.advance_pct AS ledger_advance_pct "
                "FROM incoming_orders i "
                "LEFT JOIN groups g ON g.id = i.group_id "
                "LEFT JOIN orders o ON o.id = i.internal_order_id "
                "LEFT JOIN buyer_ledger l ON l.order_id = i.internal_order_id "
                "ORDER BY i.created_at DESC"
            ).fetchall()
    items: list[dict[str, Any]] = []
    for r in rows:
        base = _format_incoming_row(r)
        keys = set(r.keys()) if hasattr(r, "keys") else set()
        base.update(
            {
                "order_code": r["order_code"] if "order_code" in keys else None,
                "order_status": r["order_status"] if "order_status" in keys else None,
                "quality_passed": bool(r["quality_passed"]) if "quality_passed" in keys and r["quality_passed"] is not None else False,
                "buyer_paid": bool(r["buyer_paid"]) if "buyer_paid" in keys and r["buyer_paid"] is not None else False,
                "shg_upi_id": r["group_upi_id"] if "group_upi_id" in keys else None,
                "ledger": (
                    {
                        "total_amount": str(r["ledger_total"] or r["order_total"] or "0.00"),
                        "advance_paid": str(r["advance_paid"] or "0.00"),
                        "balance_pending": str(r["balance_due"] or "0.00"),
                        "advance_pct": int(r["ledger_advance_pct"] or r["advance_pct"] or 0),
                        "payment_status": str(r["payment_status"] or "unpaid"),
                        "pending_confirmation": r["pending_amount"],
                        "utr": r["utr"],
                        "proof_url": r["proof_url"],
                        "razorpay_link_url": r["razorpay_link_url"],
                        "receipts": json.loads(r["receipts_json"] or "[]"),
                    }
                    if r["internal_order_id"]
                    else None
                ),
            }
        )
        items.append(base)
    return items


def buyer_stats_for_profile(db: Any, user_id: str, contact: str | None = None) -> dict[str, Any]:
    orders = buyer_orders_list(db, buyer_user_id=user_id, buyer_contact=contact)
    active_count = sum(
        1 for o in orders if o["status"] not in {"declined", "buyer_declined"} and not o.get("buyer_paid")
    )
    total_spent = Decimal("0.00")
    pending_balance = Decimal("0.00")
    for o in orders:
        ledger = o.get("ledger")
        if ledger:
            total_spent += to_decimal(ledger["advance_paid"])
            pending_balance += to_decimal(ledger["balance_pending"])
    return {
        "active_orders": active_count,
        "total_orders": len(orders),
        "total_spent": format_inr(total_spent),
        "pending_balance": format_inr(pending_balance),
    }


# ---------------------------------------------------------------------------
# Leader-Only Order Notifications (never returned to member/checker/buyer)
# ---------------------------------------------------------------------------

def list_leader_notifications(db: Any, group_id: str) -> dict[str, Any]:
    with db._lock:
        rows = db._conn.execute(
            "SELECT * FROM leader_notifications WHERE group_id = ? ORDER BY created_at DESC LIMIT 50",
            (group_id,),
        ).fetchall()
    items = [
        {
            "id": str(r["id"]),
            "group_id": str(r["group_id"]),
            "notification_type": str(r["notification_type"]),
            "incoming_order_id": r["incoming_order_id"],
            "title": str(r["title"]),
            "message": str(r["message"]),
            "buyer_name": str(r["buyer_name"]),
            "item": str(r["item"]),
            "quantity": int(r["quantity"] or 0),
            "order_source": str(r["order_source"]),
            "is_read": bool(r["is_read"]),
            "created_at": str(r["created_at"]),
        }
        for r in rows
    ]
    unread_count = sum(1 for item in items if not item["is_read"])
    return {"unread_count": unread_count, "notifications": items}


def mark_leader_notification_read(db: Any, group_id: str, notification_id: str) -> bool:
    with db._lock:
        cur = db._conn.execute(
            "UPDATE leader_notifications SET is_read = 1 WHERE id = ? AND group_id = ?",
            (notification_id, group_id),
        )
        db._conn.commit()
        return getattr(cur, "rowcount", 1) > 0


def mark_all_leader_notifications_read(db: Any, group_id: str) -> int:
    with db._lock:
        cur = db._conn.execute(
            "UPDATE leader_notifications SET is_read = 1 WHERE group_id = ? AND is_read = 0",
            (group_id,),
        )
        db._conn.commit()
        return int(getattr(cur, "rowcount", 0) or 0)
