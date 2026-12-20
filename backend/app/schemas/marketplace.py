"""Public storefront, incoming order and buyer ledger contracts."""

from __future__ import annotations

from datetime import date, datetime, timezone
from typing import Literal

from pydantic import BaseModel, Field, field_validator, model_validator

from app.engines.money import format_inr, to_decimal


class CatalogItemInput(BaseModel):
    title: str = Field(min_length=1, max_length=160)
    category: Literal["garments", "food", "handicrafts"]
    moq: int = Field(gt=0)
    approx_price_min: str | int | float
    approx_price_max: str | int | float
    sample_photos: list[str] = Field(default_factory=list)

    @field_validator("approx_price_min", "approx_price_max")
    @classmethod
    def money(cls, value: str | int | float) -> str:
        formatted = format_inr(value)
        if to_decimal(formatted) <= 0:
            raise ValueError("Price must be greater than zero")
        return formatted

    @model_validator(mode="after")
    def ordered_price_range(self) -> CatalogItemInput:
        if to_decimal(self.approx_price_min) > to_decimal(self.approx_price_max):
            raise ValueError("approx_price_min cannot exceed approx_price_max")
        if len(self.sample_photos) > 8:
            raise ValueError("Up to 8 sample photo URLs are allowed")
        if any(not url.startswith(("https://", "http://")) for url in self.sample_photos):
            raise ValueError("Sample photo URLs must use HTTP(S)")
        return self


class IncomingOrderInput(BaseModel):
    order_source: Literal["direct_app", "storefront_link", "leader_manual"]
    item: str = Field(min_length=1, max_length=160)
    category: Literal["garments", "food", "handicrafts"] = "garments"
    quantity: int = Field(gt=0, le=1000000)
    target_deadline: str
    reference_photo_url: str | None = None
    delivery_notes: str = Field(default="", max_length=2000)
    buyer_contact: str = Field(min_length=3, max_length=160)
    buyer_name: str = Field(default="Buyer", min_length=1, max_length=120)
    budget: str | int | float | None = None
    shg_slug: str | None = None
    buyer_actor_role: Literal["buyer", "leader", "member", "quality_checker"] | None = None

    @field_validator("target_deadline")
    @classmethod
    def valid_deadline(cls, value: str) -> str:
        try:
            due = date.fromisoformat(value[:10])
        except ValueError as exc:
            raise ValueError("target_deadline must be an ISO date or datetime") from exc
        if due < datetime.now(timezone.utc).date():
            raise ValueError("target_deadline must be today or later")
        return value

    @field_validator("reference_photo_url")
    @classmethod
    def valid_photo_url(cls, value: str | None) -> str | None:
        if value is None or not value.strip():
            return None
        if not value.startswith(("https://", "http://")):
            raise ValueError("reference_photo_url must be an HTTP(S) URL")
        return value.strip()

    @field_validator("budget")
    @classmethod
    def valid_budget(cls, value: str | int | float | None) -> str | None:
        if value is None:
            return None
        formatted = format_inr(value)
        if to_decimal(formatted) <= 0:
            raise ValueError("Budget must be greater than zero")
        return formatted


class IncomingOrderRecord(BaseModel):
    id: str
    internal_order_id: str | None = None
    shg_slug: str
    order_source: str
    item: str
    category: str
    quantity: int
    target_deadline: str
    reference_photo_url: str | None = None
    delivery_notes: str
    buyer_contact: str
    buyer_name: str
    budget: str | None = None
    buyer_actor_role: str
    is_self_shg_order: bool
    conflict_of_interest_note: str | None = None
    precheck_status: str
    precheck_result: dict = Field(default_factory=dict)
    status: str
    created_at: str


class PaymentProofInput(BaseModel):
    amount: str | int | float
    utr: str = Field(pattern=r"^\d{12}$")
    screenshot_url: str | None = None

    @field_validator("amount")
    @classmethod
    def valid_amount(cls, value: str | int | float) -> str:
        formatted = format_inr(value)
        if to_decimal(formatted) <= 0:
            raise ValueError("Amount must be greater than zero")
        return formatted


class RazorpayLinkInput(BaseModel):
    amount: str | int | float
    allow_partial: bool = True
    first_min_partial_amount: str | int | float | None = None
    buyer_email: str | None = None
    buyer_phone: str | None = None

    @field_validator("amount", "first_min_partial_amount")
    @classmethod
    def valid_link_money(cls, value: str | int | float | None) -> str | None:
        if value is None:
            return None
        formatted = format_inr(value)
        if to_decimal(formatted) <= 0:
            raise ValueError("Payment link amounts must be greater than zero")
        return formatted


class IncomingActionInput(BaseModel):
    action: Literal["accept_quote", "counter_quote", "decline"]
    reason: str | None = Field(default=None, max_length=1000)
    quote_total: str | int | float | None = None

    @field_validator("quote_total")
    @classmethod
    def quote_money(cls, value: str | int | float | None) -> str | None:
        return format_inr(value) if value is not None else None

