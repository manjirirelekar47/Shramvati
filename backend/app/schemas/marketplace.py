"""Public storefront, incoming order and buyer ledger contracts."""

from __future__ import annotations

from datetime import date, datetime, timezone
from typing import Literal

from pydantic import BaseModel, Field, field_validator, model_validator

from app.engines.money import format_inr, to_decimal


PRODUCT_CATEGORIES: tuple[str, ...] = (
    "garments",
    "food_products",
    "handicrafts",
    "bags_packaging",
    "handloom_textiles",
    "personal_care",
    "festive_gifting",
    "other",
)


def _normalize_category(value: str | None) -> str | None:
    if value is None:
        return None
    cleaned = value.strip()
    if not cleaned:
        raise ValueError("category cannot be blank")
    lower = cleaned.lower()
    if lower == "food":
        return "food_products"
    if lower in PRODUCT_CATEGORIES:
        return lower
    return cleaned


ALLOWED_PHOTO_PREFIXES = ("https://", "http://", "/", "data:image/")


def _is_valid_photo_url(url: str) -> bool:
    stripped = url.strip()
    if not stripped:
        return False
    if stripped.startswith("//"):
        return False
    return stripped.startswith(ALLOWED_PHOTO_PREFIXES)


class CatalogItemInput(BaseModel):
    title: str = Field(min_length=1, max_length=160)
    category: str = Field(min_length=1, max_length=80)
    description: str = Field(default="", max_length=800)
    moq: int = Field(gt=0)
    approx_price_min: str | int | float
    approx_price_max: str | int | float
    sample_photos: list[str] = Field(default_factory=list)
    is_active: bool = True

    @field_validator("category")
    @classmethod
    def clean_category(cls, value: str) -> str:
        normalized = _normalize_category(value)
        assert normalized is not None
        return normalized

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
        if any(not _is_valid_photo_url(url) for url in self.sample_photos):
            raise ValueError("Sample photo URLs must use HTTP(S), relative paths, or image data URLs")
        return self


class CatalogItemUpdateInput(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=160)
    category: str | None = Field(default=None, min_length=1, max_length=80)
    description: str | None = Field(default=None, max_length=800)
    moq: int | None = Field(default=None, gt=0)
    approx_price_min: str | int | float | None = None
    approx_price_max: str | int | float | None = None
    sample_photos: list[str] | None = None
    is_active: bool | None = None

    @field_validator("category")
    @classmethod
    def clean_category(cls, value: str | None) -> str | None:
        return _normalize_category(value)

    @field_validator("approx_price_min", "approx_price_max")
    @classmethod
    def money(cls, value: str | int | float | None) -> str | None:
        if value is None:
            return None
        formatted = format_inr(value)
        if to_decimal(formatted) <= 0:
            raise ValueError("Price must be greater than zero")
        return formatted

    @model_validator(mode="after")
    def check_photos_and_range(self) -> CatalogItemUpdateInput:
        if (
            self.approx_price_min is not None
            and self.approx_price_max is not None
            and to_decimal(self.approx_price_min) > to_decimal(self.approx_price_max)
        ):
            raise ValueError("approx_price_min cannot exceed approx_price_max")
        if self.sample_photos is not None:
            if len(self.sample_photos) > 8:
                raise ValueError("Up to 8 sample photo URLs are allowed")
            if any(not _is_valid_photo_url(url) for url in self.sample_photos):
                raise ValueError("Sample photo URLs must use HTTP(S), relative paths, or image data URLs")
        return self


class IncomingOrderInput(BaseModel):
    order_source: Literal[
        "direct_app", "storefront_link", "leader_manual", "ondc", "whatsapp"
    ]
    item: str = Field(min_length=1, max_length=160)
    category: str = Field(default="garments", min_length=1, max_length=80)
    quantity: int = Field(gt=0, le=1000000)

    @field_validator("category")
    @classmethod
    def clean_category(cls, value: str) -> str:
        normalized = _normalize_category(value)
        assert normalized is not None
        return normalized
    target_deadline: str
    reference_photo_url: str | None = None
    delivery_notes: str = Field(default="", max_length=2000)
    delivery_address: str | None = Field(default=None, max_length=500)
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
        if not _is_valid_photo_url(value):
            raise ValueError("reference_photo_url must be a valid HTTP(S) or image URL")
        return value.strip()

    @field_validator("budget")
    @classmethod
    def valid_budget(cls, value: str | int | float | None) -> str | None:
        if value is None or value == "":
            return None
        formatted = format_inr(value)
        if to_decimal(formatted) <= 0:
            raise ValueError("Budget must be greater than zero")
        return formatted


class IncomingOrderRecord(BaseModel):
    id: str
    internal_order_id: str | None = None
    shg_slug: str
    shg_name: str | None = None
    order_source: str
    item: str
    category: str
    quantity: int
    target_deadline: str
    reference_photo_url: str | None = None
    delivery_notes: str
    delivery_address: str | None = None
    buyer_contact: str
    buyer_name: str
    buyer_user_id: str | None = None
    budget: str | None = None
    buyer_actor_role: str
    is_self_shg_order: bool
    conflict_of_interest_note: str | None = None
    precheck_status: str
    precheck_result: dict = Field(default_factory=dict)
    status: str
    advance_pct: int | None = None
    proposed_deadline: str | None = None
    quote_total: str | None = None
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

    @field_validator("screenshot_url")
    @classmethod
    def valid_screenshot_url(cls, value: str | None) -> str | None:
        if value is None or not value.strip():
            return None
        if not _is_valid_photo_url(value):
            raise ValueError("screenshot_url must be a valid HTTP(S) or image URL")
        return value.strip()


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
    advance_pct: int | None = Field(default=None, ge=0, le=100)
    proposed_deadline: str | None = None

    @field_validator("quote_total")
    @classmethod
    def quote_money(cls, value: str | int | float | None) -> str | None:
        if value is None or value == "":
            return None
        formatted = format_inr(value)
        if to_decimal(formatted) <= 0:
            raise ValueError("quote_total must be greater than zero")
        return formatted


class BuyerQuoteResponseInput(BaseModel):
    action: Literal["accept", "decline"]
    reason: str | None = Field(default=None, max_length=500)


class BuyerRegisterInput(BaseModel):
    display_name: str = Field(min_length=1, max_length=120)
    phone: str = Field(min_length=10, max_length=20)
    business_name: str = Field(default="", max_length=160)
    delivery_address: str = Field(default="", max_length=500)
    email: str | None = Field(default=None, max_length=160)
    preferred_language: Literal["en", "mr", "hi", "kn"] = "en"
