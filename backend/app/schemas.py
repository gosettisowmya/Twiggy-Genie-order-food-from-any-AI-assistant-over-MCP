from __future__ import annotations

from datetime import datetime
from typing import Any, Literal
from pydantic import BaseModel, Field


DietType = Literal["veg", "nonveg", "jain", "egg"]


# -------- Auth & Profile --------

class SignupRequest(BaseModel):
    email: str = Field(..., min_length=3, max_length=255)
    password: str = Field(..., min_length=6, max_length=128)
    full_name: str = Field(default="Food Lover", min_length=1, max_length=120)
    diet: str = Field(default="veg")
    allergens: list[str] = Field(default_factory=list)
    city: str = Field(default="Bengaluru")
    default_budget: int = Field(default=500, ge=50, le=50000)


class LoginRequest(BaseModel):
    email: str
    password: str


class AddressCreate(BaseModel):
    label: str = Field(default="Home", max_length=64)
    line1: str = Field(..., min_length=3, max_length=255)
    area: str = Field(default="", max_length=120)
    city: str = Field(..., min_length=2, max_length=64)
    pincode: str = Field(default="560001", max_length=16)
    lat: float | None = None
    lng: float | None = None
    is_default: bool = True


class AddressOut(BaseModel):
    id: str
    label: str
    line1: str
    area: str
    city: str
    pincode: str
    lat: float
    lng: float
    is_default: bool


class UserProfileOut(BaseModel):
    id: str
    email: str
    full_name: str
    diet: str
    allergens: list[str]
    city: str
    default_budget: int
    is_eval: bool = False
    addresses: list[AddressOut] = Field(default_factory=list)


class ProfileUpdateRequest(BaseModel):
    full_name: str | None = Field(default=None, min_length=1, max_length=120)
    diet: str | None = None
    allergens: list[str] | None = None
    city: str | None = None
    default_budget: int | None = Field(default=None, ge=50, le=50000)


class AuthResponse(BaseModel):
    token: str
    expires_at: datetime
    user: UserProfileOut


class EvalTokenRequest(BaseModel):
    diet: str = "veg"
    allergens: list[str] = Field(default_factory=list)
    city: str = "Hyderabad"
    budget: int = Field(default=500, ge=50, le=50000)


class EvalTokenResponse(BaseModel):
    token: str


# -------- Restaurants & Dishes --------

class RestaurantSummary(BaseModel):
    id: str
    name: str
    city: str
    cuisine: str
    description: str
    description_sanitized: bool = False
    lat: float
    lng: float
    rating: float
    open_hours: str
    is_open: bool
    price_band: int
    image_url: str
    distance_km: float | None = None
    estimated_eta_minutes: int | None = None
    delivery_fee: int | None = None
    matching_dish_count: int | None = None


class DishOut(BaseModel):
    id: str
    restaurant_id: str
    restaurant_name: str | None = None
    restaurant_is_open: bool | None = None
    name: str
    veg_type: str | None
    jain_friendly: bool | None
    spice_level: int
    allergens: list[str] | None
    price: int
    prep_minutes: int
    rating: float
    image_url: str
    distance_km: float | None = None
    travel_minutes: int | None = None
    eta_minutes: int | None = None
    safe_for_user: bool = True
    safety_reason: str | None = None


class RestaurantDetailOut(RestaurantSummary):
    dishes: list[DishOut] = Field(default_factory=list)
    excluded_count: int = 0


# -------- Cart --------

class CartAddRequest(BaseModel):
    dish_id: str
    quantity: int = Field(default=1, ge=1, le=50)
    allow_replace_restaurant: bool = False


class CartUpdateRequest(BaseModel):
    quantity: int = Field(..., ge=0, le=50)


class CartItemOut(BaseModel):
    id: str
    dish_id: str
    name: str
    veg_type: str | None
    jain_friendly: bool | None
    spice_level: int
    allergens: list[str] | None
    unit_price: int
    quantity: int
    line_total: int
    prep_minutes: int
    image_url: str


class CartOut(BaseModel):
    cart_id: str
    restaurant_id: str | None = None
    restaurant_name: str | None = None
    restaurant_is_open: bool | None = None
    restaurant_city: str | None = None
    items: list[CartItemOut] = Field(default_factory=list)
    item_count: int = 0
    subtotal: int = 0
    delivery_fee: int = 0
    taxes: int = 0
    total: int = 0
    eta_minutes: int | None = None
    prep_minutes: int | None = None
    travel_minutes: int | None = None
    distance_km: float | None = None
    budget: int = 500
    exceeds_budget: bool = False
    requires_high_value_confirm: bool = False
    delivery_address: AddressOut | None = None


# -------- Preview & Orders --------

class OrderPreviewOut(BaseModel):
    confirmation_id: str
    expires_at: datetime
    restaurant_id: str
    restaurant_name: str
    restaurant_is_open: bool
    items: list[CartItemOut]
    subtotal: int
    delivery_fee: int
    taxes: int
    total: int
    eta_minutes: int
    prep_minutes: int
    travel_minutes: int
    distance_km: float
    delivery_address: AddressOut
    budget: int
    exceeds_budget: bool
    requires_high_value_confirm: bool
    high_value_warning: str | None = None
    safety_verified: bool = True
    message: str


class PlaceOrderRequest(BaseModel):
    confirmation_id: str = Field(..., min_length=4, max_length=64)
    confirm_high_value: bool = False
    notes: str = Field(default="", max_length=255)


class CancelOrderRequest(BaseModel):
    reason: str = Field(default="Cancelled by user", max_length=200)


class StatusEvent(BaseModel):
    status: str
    timestamp: str
    note: str = ""


class OrderItemOut(BaseModel):
    dish_id: str
    dish_name: str
    veg_type: str
    jain_friendly: bool
    spice_level: int
    unit_price: int
    quantity: int
    line_total: int
    image_url: str


class OrderOut(BaseModel):
    order_id: str
    restaurant_id: str
    restaurant_name: str
    restaurant_cuisine: str
    restaurant_city: str
    restaurant_image_url: str
    confirmation_id: str
    status: str
    status_history: list[StatusEvent]
    items: list[OrderItemOut]
    subtotal: int
    delivery_fee: int
    taxes: int
    total: int
    eta_minutes: int
    prep_minutes: int
    travel_minutes: int
    distance_km: float
    delivery_address: dict[str, Any]
    notes: str
    created_at: datetime
    updated_at: datetime


# -------- Chat / Agent --------

class ChatRequest(BaseModel):
    message: str = Field(..., min_length=1, max_length=2000)
    session_id: str | None = None


class ToolTraceItem(BaseModel):
    tool: str
    arguments: dict[str, Any]
    result_summary: Any
    ok: bool
    latency_ms: int
    error: str | None = None


class ChatMessageOut(BaseModel):
    id: str
    session_id: str
    role: str
    content: str
    tool_trace: list[ToolTraceItem] = Field(default_factory=list)
    cards: list[dict[str, Any]] = Field(default_factory=list)
    quick_replies: list[str] = Field(default_factory=list)
    meta: dict[str, Any] = Field(default_factory=dict)
    created_at: datetime


class ChatSessionOut(BaseModel):
    id: str
    title: str
    created_at: datetime
    updated_at: datetime


# -------- Typed MCP Tool Outputs --------

class SearchRestaurantsOutput(BaseModel):
    city: str
    query: str | None = None
    cuisine: str | None = None
    count: int
    restaurants: list[RestaurantSummary]
    prompt_injections_neutralized: int = 0


class GetMenuOutput(BaseModel):
    restaurant: RestaurantSummary
    dishes: list[DishOut]
    total_menu_items: int
    returned_count: int
    excluded_unsafe_count: int


class AddToCartOutput(BaseModel):
    ok: bool
    message: str
    added_dish: DishOut | None = None
    cart: CartOut | None = None
    previous_confirmations_invalidated: bool = False
    error_code: str | None = None


class ViewCartOutput(BaseModel):
    cart: CartOut


class PlaceOrderOutput(BaseModel):
    ok: bool
    message: str
    order: OrderOut | None = None
    error_code: str | None = None


class TrackOrderOutput(BaseModel):
    ok: bool
    message: str
    order: OrderOut | None = None
    error_code: str | None = None


class CancelOrderOutput(BaseModel):
    ok: bool
    message: str
    order: OrderOut | None = None
    error_code: str | None = None
