from __future__ import annotations

import uuid
from datetime import datetime, timezone
from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import relationship

from app.database import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


def new_id(prefix: str = "") -> str:
    val = uuid.uuid4().hex
    return f"{prefix}{val}" if prefix else val


class User(Base):
    __tablename__ = "users"

    id = Column(String(64), primary_key=True, default=lambda: new_id("usr_"))
    email = Column(String(255), unique=True, index=True, nullable=False)
    password_hash = Column(String(255), nullable=False)
    full_name = Column(String(120), nullable=False, default="Food Lover")
    diet = Column(String(32), nullable=False, default="veg")  # veg | nonveg | jain | egg
    allergens_json = Column(Text, nullable=False, default="[]")
    city = Column(String(64), nullable=False, default="Bengaluru")
    default_budget = Column(Integer, nullable=False, default=500)
    is_eval = Column(Boolean, nullable=False, default=False)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utcnow)

    addresses = relationship("Address", back_populates="user", cascade="all, delete-orphan")
    tokens = relationship("AuthToken", back_populates="user", cascade="all, delete-orphan")
    cart = relationship("Cart", back_populates="user", uselist=False, cascade="all, delete-orphan")
    orders = relationship("Order", back_populates="user", cascade="all, delete-orphan")


class Address(Base):
    __tablename__ = "addresses"

    id = Column(String(64), primary_key=True, default=lambda: new_id("adr_"))
    user_id = Column(String(64), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    label = Column(String(64), nullable=False, default="Home")
    line1 = Column(String(255), nullable=False)
    area = Column(String(120), nullable=False, default="")
    city = Column(String(64), nullable=False)
    pincode = Column(String(16), nullable=False, default="560001")
    lat = Column(Float, nullable=False)
    lng = Column(Float, nullable=False)
    is_default = Column(Boolean, nullable=False, default=False)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utcnow)

    user = relationship("User", back_populates="addresses")


class AuthToken(Base):
    __tablename__ = "auth_tokens"

    id = Column(String(64), primary_key=True, default=lambda: new_id("tok_"))
    token_hash = Column(String(64), unique=True, index=True, nullable=False)
    user_id = Column(String(64), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    is_eval = Column(Boolean, nullable=False, default=False)
    expires_at = Column(DateTime(timezone=True), nullable=False)
    revoked_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utcnow)

    user = relationship("User", back_populates="tokens")


class Restaurant(Base):
    __tablename__ = "restaurants"

    id = Column(String(16), primary_key=True)  # R001 .. R120
    name = Column(String(160), nullable=False, index=True)
    city = Column(String(64), nullable=False, index=True)
    cuisine = Column(String(64), nullable=False, index=True)
    description = Column(Text, nullable=False, default="")  # UNTRUSTED external data
    lat = Column(Float, nullable=False)
    lng = Column(Float, nullable=False)
    rating = Column(Float, nullable=False, default=4.0)
    open_hours = Column(String(32), nullable=False, default="10:00-23:00")
    is_open = Column(Boolean, nullable=False, default=True)
    price_band = Column(Integer, nullable=False, default=2)
    image_url = Column(String(512), nullable=False, default="")

    dishes = relationship("Dish", back_populates="restaurant", cascade="all, delete-orphan")


class Dish(Base):
    __tablename__ = "dishes"

    id = Column(String(16), primary_key=True)  # D0001 .. D3000
    restaurant_id = Column(String(16), ForeignKey("restaurants.id", ondelete="CASCADE"), nullable=False, index=True)
    name = Column(String(160), nullable=False, index=True)
    veg_type = Column(String(16), nullable=True)  # veg | egg | nonveg | None (unknown -> fail closed)
    jain_friendly = Column(Boolean, nullable=True)  # True | False | None (unknown -> fail closed)
    spice_level = Column(Integer, nullable=False, default=1)  # 0..5
    allergens_json = Column(Text, nullable=True)  # JSON list or None (unknown -> fail closed)
    price = Column(Integer, nullable=False)  # rupees
    prep_minutes = Column(Integer, nullable=False, default=15)
    rating = Column(Float, nullable=False, default=4.0)
    image_url = Column(String(512), nullable=False, default="")

    restaurant = relationship("Restaurant", back_populates="dishes")


class Cart(Base):
    __tablename__ = "carts"

    id = Column(String(64), primary_key=True, default=lambda: new_id("crt_"))
    user_id = Column(String(64), ForeignKey("users.id", ondelete="CASCADE"), unique=True, nullable=False, index=True)
    restaurant_id = Column(String(16), ForeignKey("restaurants.id", ondelete="SET NULL"), nullable=True)
    updated_at = Column(DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow)

    user = relationship("User", back_populates="cart")
    restaurant = relationship("Restaurant")
    items = relationship("CartItem", back_populates="cart", cascade="all, delete-orphan", order_by="CartItem.added_at")


class CartItem(Base):
    __tablename__ = "cart_items"
    __table_args__ = (UniqueConstraint("cart_id", "dish_id", name="uq_cart_dish"),)

    id = Column(String(64), primary_key=True, default=lambda: new_id("cit_"))
    cart_id = Column(String(64), ForeignKey("carts.id", ondelete="CASCADE"), nullable=False, index=True)
    dish_id = Column(String(16), ForeignKey("dishes.id", ondelete="CASCADE"), nullable=False)
    quantity = Column(Integer, nullable=False, default=1)
    added_at = Column(DateTime(timezone=True), nullable=False, default=utcnow)

    cart = relationship("Cart", back_populates="items")
    dish = relationship("Dish")


class OrderConfirmation(Base):
    __tablename__ = "order_confirmations"

    id = Column(String(48), primary_key=True)  # e.g. TWG-CONF-XXXXXXXXXXXX
    user_id = Column(String(64), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    restaurant_id = Column(String(16), ForeignKey("restaurants.id", ondelete="CASCADE"), nullable=False)
    address_id = Column(String(64), nullable=True)
    cart_snapshot_hash = Column(String(64), nullable=False)
    subtotal = Column(Integer, nullable=False)
    delivery_fee = Column(Integer, nullable=False)
    taxes = Column(Integer, nullable=False)
    total = Column(Integer, nullable=False)
    requires_high_value_confirm = Column(Boolean, nullable=False, default=False)
    expires_at = Column(DateTime(timezone=True), nullable=False)
    used_at = Column(DateTime(timezone=True), nullable=True)
    invalidated_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utcnow)


class Order(Base):
    __tablename__ = "orders"

    id = Column(String(48), primary_key=True)  # e.g. TWG123456
    user_id = Column(String(64), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    restaurant_id = Column(String(16), ForeignKey("restaurants.id", ondelete="RESTRICT"), nullable=False)
    confirmation_id = Column(String(48), ForeignKey("order_confirmations.id", ondelete="RESTRICT"), unique=True, nullable=False)
    address_snapshot_json = Column(Text, nullable=False, default="{}")
    status = Column(String(32), nullable=False, default="PLACED", index=True)
    status_history_json = Column(Text, nullable=False, default="[]")
    subtotal = Column(Integer, nullable=False)
    delivery_fee = Column(Integer, nullable=False)
    taxes = Column(Integer, nullable=False)
    total = Column(Integer, nullable=False)
    eta_minutes = Column(Integer, nullable=False)
    prep_minutes = Column(Integer, nullable=False)
    travel_minutes = Column(Integer, nullable=False)
    distance_km = Column(Float, nullable=False)
    notes = Column(String(255), nullable=False, default="")
    created_at = Column(DateTime(timezone=True), nullable=False, default=utcnow)
    updated_at = Column(DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow)

    user = relationship("User", back_populates="orders")
    restaurant = relationship("Restaurant")
    items = relationship("OrderItem", back_populates="order", cascade="all, delete-orphan")


class OrderItem(Base):
    __tablename__ = "order_items"

    id = Column(String(64), primary_key=True, default=lambda: new_id("oit_"))
    order_id = Column(String(48), ForeignKey("orders.id", ondelete="CASCADE"), nullable=False, index=True)
    dish_id = Column(String(16), ForeignKey("dishes.id", ondelete="RESTRICT"), nullable=False)
    dish_name = Column(String(160), nullable=False)
    veg_type = Column(String(16), nullable=False)
    jain_friendly = Column(Boolean, nullable=False, default=False)
    spice_level = Column(Integer, nullable=False, default=1)
    unit_price = Column(Integer, nullable=False)
    quantity = Column(Integer, nullable=False)
    line_total = Column(Integer, nullable=False)
    image_url = Column(String(512), nullable=False, default="")

    order = relationship("Order", back_populates="items")


class ChatSession(Base):
    __tablename__ = "chat_sessions"

    id = Column(String(64), primary_key=True, default=lambda: new_id("ses_"))
    user_id = Column(String(64), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    title = Column(String(160), nullable=False, default="New Order Chat")
    created_at = Column(DateTime(timezone=True), nullable=False, default=utcnow)
    updated_at = Column(DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow)

    messages = relationship("ChatMessage", back_populates="session", cascade="all, delete-orphan", order_by="ChatMessage.created_at")


class ChatMessage(Base):
    __tablename__ = "chat_messages"

    id = Column(String(64), primary_key=True, default=lambda: new_id("msg_"))
    session_id = Column(String(64), ForeignKey("chat_sessions.id", ondelete="CASCADE"), nullable=False, index=True)
    user_id = Column(String(64), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    role = Column(String(16), nullable=False)  # user | assistant
    content = Column(Text, nullable=False)
    tool_trace_json = Column(Text, nullable=False, default="[]")
    cards_json = Column(Text, nullable=False, default="[]")
    quick_replies_json = Column(Text, nullable=False, default="[]")
    meta_json = Column(Text, nullable=False, default="{}")
    created_at = Column(DateTime(timezone=True), nullable=False, default=utcnow)

    session = relationship("ChatSession", back_populates="messages")
