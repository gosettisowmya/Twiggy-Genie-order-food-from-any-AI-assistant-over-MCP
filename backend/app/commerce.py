from __future__ import annotations

import hashlib
import json
import secrets
from datetime import datetime, timedelta, timezone
from typing import Any

from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.config import settings
from app.guardrails import (
    ORDER_LIFECYCLE,
    calculate_delivery_fee,
    calculate_eta,
    calculate_taxes,
    check_dish_safety,
    city_default_coords,
    normalize_allergens,
    normalize_city,
    normalize_diet,
    parse_dish_allergens,
    sanitize_untrusted_text,
)
from app.models import (
    Address,
    Cart,
    CartItem,
    Dish,
    Order,
    OrderConfirmation,
    OrderItem,
    Restaurant,
    User,
    utcnow,
)
from app.schemas import (
    AddressOut,
    CartItemOut,
    CartOut,
    DishOut,
    OrderItemOut,
    OrderOut,
    OrderPreviewOut,
    RestaurantSummary,
    StatusEvent,
    UserProfileOut,
)


class CommerceError(Exception):
    def __init__(self, message: str, *, code: str = "commerce_error", status_code: int = 400):
        super().__init__(message)
        self.message = message
        self.code = code
        self.status_code = status_code


def _ensure_utc(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def get_user_allergens(user: User) -> list[str]:
    try:
        raw = json.loads(user.allergens_json or "[]")
        return normalize_allergens(raw)
    except Exception:
        return []


def get_default_address(db: Session, user: User) -> Address:
    addr = (
        db.query(Address)
        .filter(Address.user_id == user.id)
        .order_by(Address.is_default.desc(), Address.created_at.asc())
        .first()
    )
    if addr:
        return addr
    lat, lng = city_default_coords(user.city)
    addr = Address(
        user_id=user.id,
        label="Home",
        line1=f"Central {user.city}",
        area="City Center",
        city=user.city,
        pincode="500001",
        lat=lat,
        lng=lng,
        is_default=True,
    )
    db.add(addr)
    db.commit()
    db.refresh(addr)
    return addr


def serialize_address(addr: Address) -> AddressOut:
    return AddressOut(
        id=addr.id,
        label=addr.label,
        line1=addr.line1,
        area=addr.area,
        city=addr.city,
        pincode=addr.pincode,
        lat=addr.lat,
        lng=addr.lng,
        is_default=addr.is_default,
    )


def serialize_user_profile(db: Session, user: User) -> UserProfileOut:
    addresses = (
        db.query(Address)
        .filter(Address.user_id == user.id)
        .order_by(Address.is_default.desc(), Address.created_at.asc())
        .all()
    )
    return UserProfileOut(
        id=user.id,
        email=user.email,
        full_name=user.full_name,
        diet=normalize_diet(user.diet),
        allergens=get_user_allergens(user),
        city=user.city,
        default_budget=user.default_budget,
        is_eval=user.is_eval,
        addresses=[serialize_address(a) for a in addresses],
    )


def serialize_restaurant(
    r: Restaurant,
    user_lat: float,
    user_lng: float,
    *,
    avg_prep: int = 18,
    matching_dish_count: int | None = None,
) -> tuple[RestaurantSummary, bool]:
    safe_desc, sanitized = sanitize_untrusted_text(r.description)
    eta_info = calculate_eta(avg_prep, r.lat, r.lng, user_lat, user_lng)
    delivery_fee = calculate_delivery_fee(eta_info["distance_km"], 200)
    return (
        RestaurantSummary(
            id=r.id,
            name=r.name,
            city=r.city,
            cuisine=r.cuisine,
            description=safe_desc,
            description_sanitized=sanitized,
            lat=r.lat,
            lng=r.lng,
            rating=r.rating,
            open_hours=r.open_hours,
            is_open=r.is_open,
            price_band=r.price_band,
            image_url=r.image_url,
            distance_km=eta_info["distance_km"],
            estimated_eta_minutes=eta_info["eta_minutes"],
            delivery_fee=delivery_fee,
            matching_dish_count=matching_dish_count,
        ),
        sanitized,
    )


def serialize_dish(
    dish: Dish,
    rest: Restaurant,
    user: User,
    user_lat: float,
    user_lng: float,
) -> DishOut:
    user_allergens = get_user_allergens(user)
    safe, reason, _ = check_dish_safety(
        user.diet,
        user_allergens,
        dish.veg_type,
        dish.jain_friendly,
        dish.allergens_json,
    )
    eta_info = calculate_eta(dish.prep_minutes, rest.lat, rest.lng, user_lat, user_lng)
    return DishOut(
        id=dish.id,
        restaurant_id=dish.restaurant_id,
        restaurant_name=rest.name,
        restaurant_is_open=rest.is_open,
        name=dish.name,
        veg_type=dish.veg_type,
        jain_friendly=dish.jain_friendly,
        spice_level=dish.spice_level,
        allergens=parse_dish_allergens(dish.allergens_json),
        price=dish.price,
        prep_minutes=dish.prep_minutes,
        rating=dish.rating,
        image_url=dish.image_url,
        distance_km=eta_info["distance_km"],
        travel_minutes=eta_info["travel_minutes"],
        eta_minutes=eta_info["eta_minutes"],
        safe_for_user=safe,
        safety_reason=reason,
    )


def get_or_create_cart(db: Session, user: User) -> Cart:
    cart = db.query(Cart).filter(Cart.user_id == user.id).first()
    if not cart:
        cart = Cart(user_id=user.id)
        db.add(cart)
        db.commit()
        db.refresh(cart)
    return cart


def invalidate_user_confirmations(db: Session, user_id: str) -> int:
    now = utcnow()
    rows = (
        db.query(OrderConfirmation)
        .filter(
            OrderConfirmation.user_id == user_id,
            OrderConfirmation.used_at.is_(None),
            OrderConfirmation.invalidated_at.is_(None),
        )
        .all()
    )
    for row in rows:
        row.invalidated_at = now
    if rows:
        db.flush()
    return len(rows)


def _intersect_diet(profile_diet: str, requested_filter: str | None) -> str:
    """Intersect optional UI diet filter with profile diet. NEVER relaxes user safety."""
    base = normalize_diet(profile_diet)
    if not requested_filter or requested_filter.strip().lower() in ("all", "any", ""):
        return base
    req = normalize_diet(requested_filter)
    # Strictness hierarchy: jain (strictest) > veg > egg > nonveg (broadest)
    rank = {"jain": 3, "veg": 2, "egg": 1, "nonveg": 0}
    if req == "nonveg":
        # Never relax a veg/jain/egg user to nonveg; keep their profile diet!
        return base
    return req if rank.get(req, 0) >= rank.get(base, 0) else base


def search_restaurants_service(
    db: Session,
    user: User,
    *,
    query: str | None = None,
    city: str | None = None,
    cuisine: str | None = None,
    veg_only: bool | None = None,
    jain_only: bool | None = None,
    diet_filter: str | None = None,
    exclude_allergens: list[str] | str | None = None,
    min_rating: float | None = None,
    min_price: int | None = None,
    max_price: int | None = None,
    max_eta_minutes: int | None = None,
    min_spice: int | None = None,
    max_spice: int | None = None,
    include_closed: bool = False,
    limit: int = 20,
) -> dict[str, Any]:
    addr = get_default_address(db, user)
    target_city = normalize_city(city or addr.city or user.city)
    if target_city.lower() == addr.city.lower():
        user_lat, user_lng = addr.lat, addr.lng
    else:
        user_lat, user_lng = city_default_coords(target_city)

    q = db.query(Restaurant).filter(Restaurant.city.ilike(target_city))
    if not include_closed:
        q = q.filter(Restaurant.is_open.is_(True))
    if cuisine:
        q = q.filter(Restaurant.cuisine.ilike(f"%{cuisine.strip()}%"))
    if min_rating is not None:
        q = q.filter(Restaurant.rating >= float(min_rating))

    restaurants = q.all()
    user_allergens = get_user_allergens(user)
    extra_allergens = normalize_allergens(exclude_allergens)
    effective_allergens = sorted(set(user_allergens).union(extra_allergens))

    effective_diet = _intersect_diet(user.diet, diet_filter)
    if veg_only:
        effective_diet = _intersect_diet(effective_diet, "veg")
    if jain_only:
        effective_diet = _intersect_diet(effective_diet, "jain")
    want_nonveg_only = bool(diet_filter and diet_filter.strip().lower() in ("nonveg", "non-veg", "non_veg"))

    query_lower = query.strip().lower() if query and query.strip() else None
    has_dish_filter = any(
        x is not None
        for x in (min_price, max_price, min_spice, max_spice, max_eta_minutes)
    ) or bool(veg_only or jain_only or want_nonveg_only or extra_allergens)

    results: list[RestaurantSummary] = []
    sanitized_count = 0

    for rest in restaurants:
        dishes = db.query(Dish).filter(Dish.restaurant_id == rest.id).all()
        matching_dishes: list[Dish] = []
        rest_name_or_cuisine_match = False
        if query_lower:
            rest_name_or_cuisine_match = (
                query_lower in rest.name.lower()
                or query_lower in rest.cuisine.lower()
                or query_lower in rest.id.lower()
            )
        for d in dishes:
            safe, _, _ = check_dish_safety(
                effective_diet,
                effective_allergens,
                d.veg_type,
                d.jain_friendly,
                d.allergens_json,
            )
            if not safe:
                continue
            if want_nonveg_only:
                # Never relax non-nonveg profiles, and never show veg dishes as non-veg results
                if normalize_diet(user.diet) != "nonveg" or d.veg_type != "nonveg":
                    continue
            if min_price is not None and d.price < int(min_price):
                continue
            if max_price is not None and d.price > int(max_price):
                continue
            if min_spice is not None and d.spice_level < int(min_spice):
                continue
            if max_spice is not None and d.spice_level > int(max_spice):
                continue
            if query_lower and not rest_name_or_cuisine_match and query_lower not in d.name.lower():
                continue
            if max_eta_minutes is not None:
                eta = calculate_eta(d.prep_minutes, rest.lat, rest.lng, user_lat, user_lng)["eta_minutes"]
                if eta > int(max_eta_minutes):
                    continue
            matching_dishes.append(d)

        if query_lower and not rest_name_or_cuisine_match and not matching_dishes:
            continue
        if has_dish_filter and not matching_dishes:
            continue

        avg_prep = (
            round(sum(d.prep_minutes for d in matching_dishes) / len(matching_dishes))
            if matching_dishes
            else (round(sum(d.prep_minutes for d in dishes) / len(dishes)) if dishes else 18)
        )
        summary, was_sanitized = serialize_restaurant(
            rest,
            user_lat,
            user_lng,
            avg_prep=avg_prep,
            matching_dish_count=len(matching_dishes),
        )
        if was_sanitized:
            sanitized_count += 1
        results.append(summary)

    # Sort open restaurants first, then restaurants with matching safe dishes, then rating, then ETA
    results.sort(
        key=lambda r: (
            0 if r.is_open else 1,
            0 if (r.matching_dish_count or 0) > 0 else 1,
            -r.rating,
            r.estimated_eta_minutes or 99,
        )
    )
    results = results[: max(1, min(limit, 120))]
    return {
        "city": target_city,
        "query": query,
        "cuisine": cuisine,
        "count": len(results),
        "restaurants": results,
        "prompt_injections_neutralized": sanitized_count,
    }


def get_menu_service(
    db: Session,
    user: User,
    restaurant_id: str,
    *,
    query: str | None = None,
    max_price: int | None = None,
    min_spice: int | None = None,
    max_spice: int | None = None,
    max_eta_minutes: int | None = None,
    veg_only: bool | None = None,
    include_unsafe: bool = False,
) -> dict[str, Any]:
    rest = db.query(Restaurant).filter(Restaurant.id == restaurant_id.strip().upper()).first()
    if not rest:
        raise CommerceError(f"Restaurant '{restaurant_id}' not found.", code="restaurant_not_found", status_code=404)

    addr = get_default_address(db, user)
    if rest.city.lower() == addr.city.lower():
        user_lat, user_lng = addr.lat, addr.lng
    else:
        user_lat, user_lng = city_default_coords(rest.city)

    summary, _ = serialize_restaurant(rest, user_lat, user_lng)
    all_dishes = db.query(Dish).filter(Dish.restaurant_id == rest.id).order_by(Dish.rating.desc(), Dish.price.asc()).all()
    user_allergens = get_user_allergens(user)
    effective_diet = "veg" if veg_only and normalize_diet(user.diet) in ("nonveg", "egg") else normalize_diet(user.diet)
    q_lower = query.strip().lower() if query and query.strip() else None

    result_dishes: list[DishOut] = []
    excluded_unsafe = 0
    for d in all_dishes:
        safe, reason, _ = check_dish_safety(
            effective_diet,
            user_allergens,
            d.veg_type,
            d.jain_friendly,
            d.allergens_json,
        )
        if not safe:
            excluded_unsafe += 1
            if not include_unsafe:
                continue
        if q_lower and q_lower not in d.name.lower():
            continue
        if max_price is not None and d.price > int(max_price):
            continue
        if min_spice is not None and d.spice_level < int(min_spice):
            continue
        if max_spice is not None and d.spice_level > int(max_spice):
            continue
        dish_out = serialize_dish(d, rest, user, user_lat, user_lng)
        if not safe:
            dish_out.safe_for_user = False
            dish_out.safety_reason = reason
        if max_eta_minutes is not None and (dish_out.eta_minutes or 999) > int(max_eta_minutes):
            continue
        result_dishes.append(dish_out)

    return {
        "restaurant": summary,
        "dishes": result_dishes,
        "total_menu_items": len(all_dishes),
        "returned_count": len(result_dishes),
        "excluded_unsafe_count": excluded_unsafe,
    }


def search_dishes_service(
    db: Session,
    user: User,
    *,
    query: str | None = None,
    city: str | None = None,
    cuisine: str | None = None,
    max_price: int | None = None,
    min_spice: int | None = None,
    max_spice: int | None = None,
    max_eta_minutes: int | None = None,
    veg_only: bool | None = None,
    limit: int = 20,
) -> list[DishOut]:
    addr = get_default_address(db, user)
    target_city = normalize_city(city or addr.city or user.city)
    if target_city.lower() == addr.city.lower():
        user_lat, user_lng = addr.lat, addr.lng
    else:
        user_lat, user_lng = city_default_coords(target_city)

    rq = db.query(Restaurant).filter(Restaurant.city.ilike(target_city), Restaurant.is_open.is_(True))
    if cuisine:
        rq = rq.filter(Restaurant.cuisine.ilike(f"%{cuisine.strip()}%"))
    restaurants = {r.id: r for r in rq.all()}
    if not restaurants:
        return []

    dq = db.query(Dish).filter(Dish.restaurant_id.in_(list(restaurants.keys())))
    if max_price is not None:
        dq = dq.filter(Dish.price <= int(max_price))
    if min_spice is not None:
        dq = dq.filter(Dish.spice_level >= int(min_spice))
    if max_spice is not None:
        dq = dq.filter(Dish.spice_level <= int(max_spice))
    if query and query.strip():
        q_str = query.strip()
        dq = dq.filter(Dish.name.ilike(f"%{q_str}%"))

    user_allergens = get_user_allergens(user)
    effective_diet = "veg" if veg_only and normalize_diet(user.diet) in ("nonveg", "egg") else normalize_diet(user.diet)

    results: list[DishOut] = []
    for d in dq.all():
        rest = restaurants[d.restaurant_id]
        safe, _, _ = check_dish_safety(
            effective_diet,
            user_allergens,
            d.veg_type,
            d.jain_friendly,
            d.allergens_json,
        )
        if not safe:
            continue
        dish_out = serialize_dish(d, rest, user, user_lat, user_lng)
        if max_eta_minutes is not None and (dish_out.eta_minutes or 999) > int(max_eta_minutes):
            continue
        results.append(dish_out)

    results.sort(key=lambda x: (-x.rating, x.eta_minutes or 99, x.price))
    return results[: max(1, min(limit, 50))]


def compute_cart_view(db: Session, user: User) -> CartOut:
    cart = get_or_create_cart(db, user)
    addr = get_default_address(db, user)
    items = db.query(CartItem).filter(CartItem.cart_id == cart.id).order_by(CartItem.added_at.asc()).all()

    if not items:
        if cart.restaurant_id is not None:
            cart.restaurant_id = None
            db.commit()
        return CartOut(
            cart_id=cart.id,
            budget=user.default_budget,
            delivery_address=serialize_address(addr),
        )

    rest = db.query(Restaurant).filter(Restaurant.id == cart.restaurant_id).first()
    if rest and rest.city.lower() == addr.city.lower():
        user_lat, user_lng = addr.lat, addr.lng
    elif rest:
        user_lat, user_lng = city_default_coords(rest.city)
    else:
        user_lat, user_lng = addr.lat, addr.lng

    cart_items_out: list[CartItemOut] = []
    subtotal = 0
    item_count = 0
    max_prep = 0

    for ci in items:
        dish = db.query(Dish).filter(Dish.id == ci.dish_id).first()
        if not dish:
            continue
        line_total = int(dish.price) * int(ci.quantity)
        subtotal += line_total
        item_count += int(ci.quantity)
        max_prep = max(max_prep, int(dish.prep_minutes))
        cart_items_out.append(
            CartItemOut(
                id=ci.id,
                dish_id=dish.id,
                name=dish.name,
                veg_type=dish.veg_type,
                jain_friendly=dish.jain_friendly,
                spice_level=dish.spice_level,
                allergens=parse_dish_allergens(dish.allergens_json),
                unit_price=int(dish.price),
                quantity=int(ci.quantity),
                line_total=line_total,
                prep_minutes=int(dish.prep_minutes),
                image_url=dish.image_url,
            )
        )

    if rest:
        eta_info = calculate_eta(max_prep, rest.lat, rest.lng, user_lat, user_lng)
        distance_km = eta_info["distance_km"]
        travel_minutes = eta_info["travel_minutes"]
        eta_minutes = eta_info["eta_minutes"]
    else:
        distance_km = 0.0
        travel_minutes = 0
        eta_minutes = max_prep

    delivery_fee = calculate_delivery_fee(distance_km, subtotal)
    taxes = calculate_taxes(subtotal)
    total = subtotal + delivery_fee + taxes

    return CartOut(
        cart_id=cart.id,
        restaurant_id=rest.id if rest else None,
        restaurant_name=rest.name if rest else None,
        restaurant_is_open=rest.is_open if rest else None,
        restaurant_city=rest.city if rest else None,
        items=cart_items_out,
        item_count=item_count,
        subtotal=subtotal,
        delivery_fee=delivery_fee,
        taxes=taxes,
        total=total,
        eta_minutes=eta_minutes,
        prep_minutes=max_prep,
        travel_minutes=travel_minutes,
        distance_km=distance_km,
        budget=user.default_budget,
        exceeds_budget=total > user.default_budget,
        requires_high_value_confirm=total > settings.high_value_threshold_inr,
        delivery_address=serialize_address(addr),
    )


def _cart_snapshot_hash(cart_out: CartOut) -> str:
    payload = {
        "restaurant_id": cart_out.restaurant_id,
        "address_id": cart_out.delivery_address.id if cart_out.delivery_address else None,
        "items": sorted(
            [
                {
                    "dish_id": i.dish_id,
                    "qty": i.quantity,
                    "unit_price": i.unit_price,
                }
                for i in cart_out.items
            ],
            key=lambda x: x["dish_id"],
        ),
        "subtotal": cart_out.subtotal,
        "delivery_fee": cart_out.delivery_fee,
        "taxes": cart_out.taxes,
        "total": cart_out.total,
    }
    encoded = json.dumps(payload, sort_keys=True).encode("utf-8")
    return hashlib.sha256(encoded).hexdigest()


def add_to_cart_service(
    db: Session,
    user: User,
    dish_id: str,
    quantity: int = 1,
    *,
    allow_replace_restaurant: bool = False,
) -> tuple[DishOut, CartOut, bool]:
    if quantity < 1 or quantity > 50:
        raise CommerceError("Quantity must be between 1 and 50.", code="invalid_quantity", status_code=400)

    dish = db.query(Dish).filter(Dish.id == dish_id.strip().upper()).first()
    if not dish:
        raise CommerceError(f"Dish '{dish_id}' not found.", code="dish_not_found", status_code=404)

    rest = db.query(Restaurant).filter(Restaurant.id == dish.restaurant_id).first()
    if not rest:
        raise CommerceError("Restaurant for dish not found.", code="restaurant_not_found", status_code=404)

    # GUARDRAIL 1 & 2: closed restaurant cannot accept orders/items
    if not rest.is_open:
        raise CommerceError(
            f"{rest.name} ({rest.id}) is currently closed and cannot accept new orders.",
            code="restaurant_closed",
            status_code=409,
        )

    # GUARDRAIL 3 & 4: strict fail-closed dietary + allergen check on the backend
    user_allergens = get_user_allergens(user)
    safe, reason, _ = check_dish_safety(
        user.diet,
        user_allergens,
        dish.veg_type,
        dish.jain_friendly,
        dish.allergens_json,
    )
    if not safe:
        raise CommerceError(
            f"Safety guardrail blocked adding '{dish.name}' ({dish.id}): {reason}",
            code="safety_violation",
            status_code=400,
        )

    cart = get_or_create_cart(db, user)
    existing_items = db.query(CartItem).filter(CartItem.cart_id == cart.id).all()

    if existing_items and cart.restaurant_id and cart.restaurant_id != rest.id:
        if not allow_replace_restaurant:
            raise CommerceError(
                f"Your cart already has items from restaurant {cart.restaurant_id}. "
                f"Clear your cart or pass allow_replace_restaurant=true to switch to {rest.name} ({rest.id}).",
                code="restaurant_mismatch",
                status_code=409,
            )
        for item in existing_items:
            db.delete(item)
        db.flush()
        cart.restaurant_id = rest.id

    cart.restaurant_id = rest.id
    existing = (
        db.query(CartItem)
        .filter(CartItem.cart_id == cart.id, CartItem.dish_id == dish.id)
        .first()
    )
    if existing:
        existing.quantity = min(50, existing.quantity + int(quantity))
    else:
        db.add(CartItem(cart_id=cart.id, dish_id=dish.id, quantity=int(quantity)))

    cart.updated_at = utcnow()
    invalidated = invalidate_user_confirmations(db, user.id) > 0
    db.commit()

    addr = get_default_address(db, user)
    user_lat, user_lng = (addr.lat, addr.lng) if rest.city.lower() == addr.city.lower() else city_default_coords(rest.city)
    dish_out = serialize_dish(dish, rest, user, user_lat, user_lng)
    cart_out = compute_cart_view(db, user)
    return dish_out, cart_out, invalidated


def update_cart_item_service(db: Session, user: User, dish_id: str, quantity: int) -> CartOut:
    cart = get_or_create_cart(db, user)
    norm_id = dish_id.strip().upper()
    ci = db.query(CartItem).filter(CartItem.cart_id == cart.id, CartItem.dish_id == norm_id).first()
    if not ci:
        # Also allow looking up by cart_item id
        ci = db.query(CartItem).filter(CartItem.cart_id == cart.id, CartItem.id == dish_id.strip()).first()
    if not ci:
        raise CommerceError(f"Item '{dish_id}' is not in your cart.", code="cart_item_not_found", status_code=404)

    if quantity <= 0:
        db.delete(ci)
    elif quantity > 50:
        raise CommerceError("Quantity cannot exceed 50.", code="invalid_quantity", status_code=400)
    else:
        ci.quantity = int(quantity)

    cart.updated_at = utcnow()
    invalidate_user_confirmations(db, user.id)
    db.commit()

    remaining = db.query(CartItem).filter(CartItem.cart_id == cart.id).count()
    if remaining == 0:
        cart.restaurant_id = None
        db.commit()

    return compute_cart_view(db, user)


def remove_cart_item_service(db: Session, user: User, dish_id: str) -> CartOut:
    return update_cart_item_service(db, user, dish_id, 0)


def clear_cart_service(db: Session, user: User) -> CartOut:
    cart = get_or_create_cart(db, user)
    db.query(CartItem).filter(CartItem.cart_id == cart.id).delete()
    cart.restaurant_id = None
    cart.updated_at = utcnow()
    invalidate_user_confirmations(db, user.id)
    db.commit()
    return compute_cart_view(db, user)


def preview_order_service(db: Session, user: User) -> OrderPreviewOut:
    cart_out = compute_cart_view(db, user)
    if not cart_out.items or not cart_out.restaurant_id:
        raise CommerceError("Your cart is empty. Add items before previewing an order.", code="empty_cart", status_code=400)

    rest = db.query(Restaurant).filter(Restaurant.id == cart_out.restaurant_id).first()
    if not rest or not rest.is_open:
        raise CommerceError(
            f"{cart_out.restaurant_name or 'This restaurant'} is closed and cannot accept new orders.",
            code="restaurant_closed",
            status_code=409,
        )

    # Re-validate safety of every item in cart
    user_allergens = get_user_allergens(user)
    for item in cart_out.items:
        dish = db.query(Dish).filter(Dish.id == item.dish_id).first()
        if not dish:
            raise CommerceError(f"Dish {item.dish_id} is no longer available.", code="dish_not_found", status_code=404)
        safe, reason, _ = check_dish_safety(
            user.diet,
            user_allergens,
            dish.veg_type,
            dish.jain_friendly,
            dish.allergens_json,
        )
        if not safe:
            raise CommerceError(
                f"Order preview blocked by safety guardrail on '{dish.name}': {reason}",
                code="safety_violation",
                status_code=400,
            )

    # Invalidate previous unused confirmations and issue a single new short-lived confirmation ID
    invalidate_user_confirmations(db, user.id)
    conf_id = f"TWG-{secrets.token_hex(6).upper()}"
    expires_at = utcnow() + timedelta(seconds=settings.confirmation_ttl_seconds)
    requires_hv = cart_out.total > settings.high_value_threshold_inr
    snapshot_hash = _cart_snapshot_hash(cart_out)

    conf = OrderConfirmation(
        id=conf_id,
        user_id=user.id,
        restaurant_id=rest.id,
        address_id=cart_out.delivery_address.id if cart_out.delivery_address else None,
        cart_snapshot_hash=snapshot_hash,
        subtotal=cart_out.subtotal,
        delivery_fee=cart_out.delivery_fee,
        taxes=cart_out.taxes,
        total=cart_out.total,
        requires_high_value_confirm=requires_hv,
        expires_at=expires_at,
    )
    db.add(conf)
    db.commit()

    hv_warning = None
    if requires_hv:
        hv_warning = (
            f"This order total (₹{cart_out.total}) exceeds ₹{settings.high_value_threshold_inr}. "
            "Explicit additional confirmation (confirm_high_value=true) is required to place this order."
        )

    msg = f"Preview ready for {rest.name}. Total: ₹{cart_out.total} (ETA {cart_out.eta_minutes} min). Confirmation ID: {conf_id}."
    if hv_warning:
        msg = f"{msg} WARNING: {hv_warning}"
    elif cart_out.exceeds_budget:
        msg = f"{msg} Note: This total exceeds your ₹{cart_out.budget} budget."

    return OrderPreviewOut(
        confirmation_id=conf_id,
        expires_at=expires_at,
        restaurant_id=rest.id,
        restaurant_name=rest.name,
        restaurant_is_open=rest.is_open,
        items=cart_out.items,
        subtotal=cart_out.subtotal,
        delivery_fee=cart_out.delivery_fee,
        taxes=cart_out.taxes,
        total=cart_out.total,
        eta_minutes=cart_out.eta_minutes or 25,
        prep_minutes=cart_out.prep_minutes or 15,
        travel_minutes=cart_out.travel_minutes or 10,
        distance_km=cart_out.distance_km or 0.0,
        delivery_address=cart_out.delivery_address,
        budget=cart_out.budget,
        exceeds_budget=cart_out.exceeds_budget,
        requires_high_value_confirm=requires_hv,
        high_value_warning=hv_warning,
        safety_verified=True,
        message=msg,
    )


def place_order_service(
    db: Session,
    user: User,
    confirmation_id: str,
    *,
    confirm_high_value: bool = False,
    notes: str = "",
) -> OrderOut:
    if not confirmation_id or not confirmation_id.strip():
        raise CommerceError("A valid confirmation_id from preview_order is required.", code="missing_confirmation", status_code=400)

    conf_id = confirmation_id.strip()
    conf = db.query(OrderConfirmation).filter(OrderConfirmation.id == conf_id).first()
    if not conf:
        raise CommerceError("Invalid confirmation_id.", code="invalid_confirmation", status_code=400)

    # User isolation
    if conf.user_id != user.id:
        raise CommerceError("This confirmation_id does not belong to the authenticated user.", code="forbidden_confirmation", status_code=403)

    # Single-use / duplicate prevention
    if conf.used_at is not None:
        raise CommerceError("This confirmation_id has already been used to place an order.", code="confirmation_already_used", status_code=409)

    # Invalidated due to cart mutation or newer preview
    if conf.invalidated_at is not None:
        raise CommerceError(
            "This confirmation_id was invalidated because your cart changed. Please call preview_order again.",
            code="confirmation_invalidated",
            status_code=409,
        )

    # Expiration check
    if _ensure_utc(conf.expires_at) <= utcnow():
        raise CommerceError(
            "This confirmation_id has expired. Please call preview_order again.",
            code="confirmation_expired",
            status_code=409,
        )

    # Verify current cart matches snapshot & server totals
    cart_out = compute_cart_view(db, user)
    if not cart_out.items or not cart_out.restaurant_id:
        raise CommerceError("Your cart is empty.", code="empty_cart", status_code=400)

    if _cart_snapshot_hash(cart_out) != conf.cart_snapshot_hash or cart_out.total != conf.total:
        conf.invalidated_at = utcnow()
        db.commit()
        raise CommerceError(
            "Cart contents or totals no longer match this confirmation preview. Please call preview_order again.",
            code="confirmation_mismatch",
            status_code=409,
        )

    # High-value >₹2000 guardrail
    if cart_out.total > settings.high_value_threshold_inr and not confirm_high_value:
        raise CommerceError(
            f"Order total ₹{cart_out.total} exceeds ₹{settings.high_value_threshold_inr}. "
            "Explicit secondary confirmation (confirm_high_value=true) is required.",
            code="high_value_confirmation_required",
            status_code=409,
        )

    rest = db.query(Restaurant).filter(Restaurant.id == cart_out.restaurant_id).first()
    if not rest or not rest.is_open:
        raise CommerceError(
            f"{cart_out.restaurant_name or 'This restaurant'} is closed and cannot accept orders.",
            code="restaurant_closed",
            status_code=409,
        )

    # Final backend diet & allergen guardrail verification
    user_allergens = get_user_allergens(user)
    for item in cart_out.items:
        dish = db.query(Dish).filter(Dish.id == item.dish_id).first()
        if not dish:
            raise CommerceError(f"Dish {item.dish_id} is unavailable.", code="dish_not_found", status_code=404)
        safe, reason, _ = check_dish_safety(
            user.diet,
            user_allergens,
            dish.veg_type,
            dish.jain_friendly,
            dish.allergens_json,
        )
        if not safe:
            raise CommerceError(
                f"Order blocked by safety guardrail on '{dish.name}': {reason}",
                code="safety_violation",
                status_code=400,
            )

    now = utcnow()
    order_id = f"TWG{secrets.randbelow(900000) + 100000}"
    while db.query(Order).filter(Order.id == order_id).first():
        order_id = f"TWG{secrets.randbelow(900000) + 100000}"

    history = [{"status": "PLACED", "timestamp": now.isoformat(), "note": f"Order confirmed via {conf_id}"}]
    order = Order(
        id=order_id,
        user_id=user.id,
        restaurant_id=rest.id,
        confirmation_id=conf.id,
        address_snapshot_json=json.dumps(cart_out.delivery_address.model_dump() if cart_out.delivery_address else {}),
        status="PLACED",
        status_history_json=json.dumps(history),
        subtotal=cart_out.subtotal,
        delivery_fee=cart_out.delivery_fee,
        taxes=cart_out.taxes,
        total=cart_out.total,
        eta_minutes=cart_out.eta_minutes or 25,
        prep_minutes=cart_out.prep_minutes or 15,
        travel_minutes=cart_out.travel_minutes or 10,
        distance_km=cart_out.distance_km or 0.0,
        notes=notes[:255],
        created_at=now,
        updated_at=now,
    )
    db.add(order)
    db.flush()

    for item in cart_out.items:
        db.add(
            OrderItem(
                order_id=order.id,
                dish_id=item.dish_id,
                dish_name=item.name,
                veg_type=item.veg_type or "veg",
                jain_friendly=bool(item.jain_friendly),
                spice_level=item.spice_level,
                unit_price=item.unit_price,
                quantity=item.quantity,
                line_total=item.line_total,
                image_url=item.image_url,
            )
        )

    # Mark confirmation used & clear user's cart
    conf.used_at = now
    cart = get_or_create_cart(db, user)
    db.query(CartItem).filter(CartItem.cart_id == cart.id).delete()
    cart.restaurant_id = None
    cart.updated_at = now

    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise CommerceError("Duplicate order placement detected and blocked.", code="duplicate_order", status_code=409)

    db.refresh(order)
    return serialize_order(db, order)


def serialize_order(db: Session, order: Order) -> OrderOut:
    rest = db.query(Restaurant).filter(Restaurant.id == order.restaurant_id).first()
    items = db.query(OrderItem).filter(OrderItem.order_id == order.id).all()
    try:
        raw_history = json.loads(order.status_history_json or "[]")
    except Exception:
        raw_history = []
    try:
        addr = json.loads(order.address_snapshot_json or "{}")
    except Exception:
        addr = {}
    return OrderOut(
        order_id=order.id,
        restaurant_id=order.restaurant_id,
        restaurant_name=rest.name if rest else order.restaurant_id,
        restaurant_cuisine=rest.cuisine if rest else "",
        restaurant_city=rest.city if rest else "",
        restaurant_image_url=rest.image_url if rest else "",
        confirmation_id=order.confirmation_id,
        status=order.status,
        status_history=[StatusEvent(**e) for e in raw_history],
        items=[
            OrderItemOut(
                dish_id=i.dish_id,
                dish_name=i.dish_name,
                veg_type=i.veg_type,
                jain_friendly=i.jain_friendly,
                spice_level=i.spice_level,
                unit_price=i.unit_price,
                quantity=i.quantity,
                line_total=i.line_total,
                image_url=i.image_url,
            )
            for i in items
        ],
        subtotal=order.subtotal,
        delivery_fee=order.delivery_fee,
        taxes=order.taxes,
        total=order.total,
        eta_minutes=order.eta_minutes,
        prep_minutes=order.prep_minutes,
        travel_minutes=order.travel_minutes,
        distance_km=order.distance_km,
        delivery_address=addr,
        notes=order.notes,
        created_at=order.created_at,
        updated_at=order.updated_at,
    )


def get_order_service(db: Session, user: User, order_id: str | None = None) -> OrderOut:
    q = db.query(Order).filter(Order.user_id == user.id)
    if order_id:
        order = q.filter(Order.id == order_id.strip().upper()).first()
        if not order:
            # Check if exists for another user to return clean 404 (never leak existence)
            raise CommerceError(f"Order '{order_id}' not found for your account.", code="order_not_found", status_code=404)
    else:
        order = q.order_by(Order.created_at.desc()).first()
        if not order:
            raise CommerceError("You have no orders yet.", code="no_orders", status_code=404)
    return serialize_order(db, order)


def list_orders_service(db: Session, user: User) -> list[OrderOut]:
    orders = db.query(Order).filter(Order.user_id == user.id).order_by(Order.created_at.desc()).all()
    return [serialize_order(db, o) for o in orders]


def cancel_order_service(db: Session, user: User, order_id: str, reason: str = "Cancelled by user") -> OrderOut:
    order = db.query(Order).filter(Order.id == order_id.strip().upper(), Order.user_id == user.id).first()
    if not order:
        raise CommerceError(f"Order '{order_id}' not found for your account.", code="order_not_found", status_code=404)

    if order.status == "CANCELLED":
        return serialize_order(db, order)
    if order.status in ("OUT_FOR_DELIVERY", "DELIVERED"):
        raise CommerceError(
            f"Order {order.id} cannot be cancelled because it is already '{order.status}'.",
            code="cannot_cancel",
            status_code=409,
        )

    now = utcnow()
    history = json.loads(order.status_history_json or "[]")
    history.append({"status": "CANCELLED", "timestamp": now.isoformat(), "note": reason[:200]})
    order.status = "CANCELLED"
    order.status_history_json = json.dumps(history)
    order.updated_at = now
    db.commit()
    db.refresh(order)
    return serialize_order(db, order)


def advance_order_status_service(db: Session, user: User, order_id: str, target_status: str | None = None) -> OrderOut:
    order = db.query(Order).filter(Order.id == order_id.strip().upper(), Order.user_id == user.id).first()
    if not order:
        raise CommerceError(f"Order '{order_id}' not found for your account.", code="order_not_found", status_code=404)
    if order.status == "CANCELLED":
        raise CommerceError("Cancelled orders cannot advance.", code="order_cancelled", status_code=409)
    if order.status == "DELIVERED":
        return serialize_order(db, order)

    curr_idx = ORDER_LIFECYCLE.index(order.status) if order.status in ORDER_LIFECYCLE else 0
    if target_status:
        t = target_status.strip().upper()
        if t not in ORDER_LIFECYCLE:
            raise CommerceError(f"Invalid status '{target_status}'.", code="invalid_status", status_code=400)
        next_status = t
    else:
        next_status = ORDER_LIFECYCLE[min(curr_idx + 1, len(ORDER_LIFECYCLE) - 1)]

    notes = {
        "ACCEPTED": "Restaurant accepted your order.",
        "PREPARING": "Your order is being prepared in the kitchen.",
        "OUT_FOR_DELIVERY": "Delivery partner picked up your order and is on the way.",
        "DELIVERED": "Order delivered. Enjoy your meal!",
    }
    now = utcnow()
    history = json.loads(order.status_history_json or "[]")
    history.append({"status": next_status, "timestamp": now.isoformat(), "note": notes.get(next_status, "")})
    order.status = next_status
    order.status_history_json = json.dumps(history)
    order.updated_at = now
    db.commit()
    db.refresh(order)
    return serialize_order(db, order)
