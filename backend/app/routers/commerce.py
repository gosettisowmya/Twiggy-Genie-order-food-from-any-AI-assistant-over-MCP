from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.commerce import (
    CommerceError,
    add_to_cart_service,
    advance_order_status_service,
    cancel_order_service,
    clear_cart_service,
    compute_cart_view,
    get_menu_service,
    get_order_service,
    list_orders_service,
    place_order_service,
    preview_order_service,
    remove_cart_item_service,
    search_dishes_service,
    search_restaurants_service,
    update_cart_item_service,
)
from app.database import get_db
from app.guardrails import CITY_COORDS
from app.models import Restaurant, User
from app.schemas import (
    CancelOrderRequest,
    CartAddRequest,
    CartOut,
    CartUpdateRequest,
    DishOut,
    OrderOut,
    OrderPreviewOut,
    PlaceOrderRequest,
    RestaurantDetailOut,
    SearchRestaurantsOutput,
)
from app.security import get_current_user

router = APIRouter(tags=["commerce"])


def _raise_http(exc: CommerceError) -> None:
    raise HTTPException(status_code=exc.status_code, detail={"code": exc.code, "message": exc.message})


@router.get("/api/meta/filters")
def get_filter_metadata(db: Session = Depends(get_db)):
    cuisines = sorted({r[0] for r in db.query(Restaurant.cuisine).distinct().all()})
    return {
        "cities": sorted(CITY_COORDS.keys()),
        "cuisines": cuisines,
        "diets": [
            {"value": "veg", "label": "Vegetarian"},
            {"value": "nonveg", "label": "Non-vegetarian"},
            {"value": "jain", "label": "Jain"},
            {"value": "egg", "label": "Eggetarian"},
        ],
        "allergens": ["peanut", "tree_nut", "dairy", "gluten", "soy", "egg", "shellfish"],
    }


@router.get("/api/public/restaurants")
def list_public_restaurants(
    city: str | None = Query(default=None),
    limit: int = Query(default=8, ge=1, le=24),
    db: Session = Depends(get_db),
):
    """Public read-only popular restaurants for the Landing Page (descriptions sanitized)."""
    from app.guardrails import sanitize_untrusted_text

    q = db.query(Restaurant).filter(Restaurant.is_open.is_(True))
    if city:
        q = q.filter(Restaurant.city.ilike(city.strip()))
    rows = q.order_by(Restaurant.rating.desc()).limit(limit).all()
    results = []
    for r in rows:
        safe_desc, _ = sanitize_untrusted_text(r.description)
        results.append(
            {
                "id": r.id,
                "name": r.name,
                "city": r.city,
                "cuisine": r.cuisine,
                "description": safe_desc,
                "rating": r.rating,
                "open_hours": r.open_hours,
                "is_open": r.is_open,
                "price_band": r.price_band,
                "image_url": r.image_url,
            }
        )
    return {"restaurants": results}


@router.get("/api/restaurants", response_model=SearchRestaurantsOutput)
def search_restaurants(
    query: str | None = Query(default=None),
    city: str | None = Query(default=None),
    cuisine: str | None = Query(default=None),
    veg_only: bool | None = Query(default=None),
    jain_only: bool | None = Query(default=None),
    diet_filter: str | None = Query(default=None),
    exclude_allergens: str | None = Query(default=None),
    min_rating: float | None = Query(default=None, ge=0, le=5),
    min_price: int | None = Query(default=None, ge=0),
    max_price: int | None = Query(default=None, ge=1),
    max_eta_minutes: int | None = Query(default=None, ge=1),
    min_spice: int | None = Query(default=None, ge=0, le=5),
    max_spice: int | None = Query(default=None, ge=0, le=5),
    include_closed: bool = Query(default=False),
    limit: int = Query(default=20, ge=1, le=120),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    result = search_restaurants_service(
        db,
        user,
        query=query,
        city=city,
        cuisine=cuisine,
        veg_only=veg_only,
        jain_only=jain_only,
        diet_filter=diet_filter,
        exclude_allergens=exclude_allergens,
        min_rating=min_rating,
        min_price=min_price,
        max_price=max_price,
        max_eta_minutes=max_eta_minutes,
        min_spice=min_spice,
        max_spice=max_spice,
        include_closed=include_closed,
        limit=limit,
    )
    return SearchRestaurantsOutput(**result)


@router.get("/api/restaurants/{restaurant_id}", response_model=RestaurantDetailOut)
def get_restaurant_detail(
    restaurant_id: str,
    include_unsafe: bool = Query(default=False),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    try:
        menu = get_menu_service(db, user, restaurant_id, include_unsafe=include_unsafe)
    except CommerceError as exc:
        _raise_http(exc)
    rest = menu["restaurant"]
    return RestaurantDetailOut(
        **rest.model_dump(),
        dishes=menu["dishes"],
        excluded_count=menu["excluded_unsafe_count"],
    )


@router.get("/api/restaurants/{restaurant_id}/menu")
def get_restaurant_menu(
    restaurant_id: str,
    query: str | None = Query(default=None),
    max_price: int | None = Query(default=None, ge=1),
    min_spice: int | None = Query(default=None, ge=0, le=5),
    max_spice: int | None = Query(default=None, ge=0, le=5),
    max_eta_minutes: int | None = Query(default=None, ge=1),
    veg_only: bool | None = Query(default=None),
    include_unsafe: bool = Query(default=False),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    try:
        return get_menu_service(
            db,
            user,
            restaurant_id,
            query=query,
            max_price=max_price,
            min_spice=min_spice,
            max_spice=max_spice,
            max_eta_minutes=max_eta_minutes,
            veg_only=veg_only,
            include_unsafe=include_unsafe,
        )
    except CommerceError as exc:
        _raise_http(exc)


@router.get("/api/dishes", response_model=list[DishOut])
def filter_dishes(
    query: str | None = Query(default=None),
    city: str | None = Query(default=None),
    cuisine: str | None = Query(default=None),
    max_price: int | None = Query(default=None, ge=1),
    min_spice: int | None = Query(default=None, ge=0, le=5),
    max_spice: int | None = Query(default=None, ge=0, le=5),
    max_eta_minutes: int | None = Query(default=None, ge=1),
    veg_only: bool | None = Query(default=None),
    limit: int = Query(default=20, ge=1, le=50),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return search_dishes_service(
        db,
        user,
        query=query,
        city=city,
        cuisine=cuisine,
        max_price=max_price,
        min_spice=min_spice,
        max_spice=max_spice,
        max_eta_minutes=max_eta_minutes,
        veg_only=veg_only,
        limit=limit,
    )


@router.get("/api/cart", response_model=CartOut)
def view_cart(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return compute_cart_view(db, user)


@router.post("/api/cart/items", response_model=CartOut)
def add_cart_item(
    payload: CartAddRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    try:
        _, cart_out, _ = add_to_cart_service(
            db,
            user,
            payload.dish_id,
            payload.quantity,
            allow_replace_restaurant=payload.allow_replace_restaurant,
        )
        return cart_out
    except CommerceError as exc:
        _raise_http(exc)


@router.patch("/api/cart/items/{dish_id}", response_model=CartOut)
def update_cart_item(
    dish_id: str,
    payload: CartUpdateRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    try:
        return update_cart_item_service(db, user, dish_id, payload.quantity)
    except CommerceError as exc:
        _raise_http(exc)


@router.delete("/api/cart/items/{dish_id}", response_model=CartOut)
def remove_cart_item(
    dish_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    try:
        return remove_cart_item_service(db, user, dish_id)
    except CommerceError as exc:
        _raise_http(exc)


@router.delete("/api/cart", response_model=CartOut)
def clear_cart(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return clear_cart_service(db, user)


@router.post("/api/orders/preview", response_model=OrderPreviewOut)
def preview_order(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    try:
        return preview_order_service(db, user)
    except CommerceError as exc:
        _raise_http(exc)


@router.post("/api/orders", response_model=OrderOut)
def place_order(
    payload: PlaceOrderRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    try:
        return place_order_service(
            db,
            user,
            payload.confirmation_id,
            confirm_high_value=payload.confirm_high_value,
            notes=payload.notes,
        )
    except CommerceError as exc:
        _raise_http(exc)


@router.get("/api/orders", response_model=list[OrderOut])
def list_orders(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return list_orders_service(db, user)


@router.get("/api/orders/{order_id}", response_model=OrderOut)
def track_order(order_id: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    try:
        return get_order_service(db, user, order_id)
    except CommerceError as exc:
        _raise_http(exc)


@router.post("/api/orders/{order_id}/cancel", response_model=OrderOut)
def cancel_order(
    order_id: str,
    payload: CancelOrderRequest | None = None,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    reason = payload.reason if payload else "Cancelled by user"
    try:
        return cancel_order_service(db, user, order_id, reason=reason)
    except CommerceError as exc:
        _raise_http(exc)


@router.post("/api/orders/{order_id}/simulate", response_model=OrderOut)
def simulate_order_advance(
    order_id: str,
    target_status: str | None = Query(default=None),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    try:
        return advance_order_status_service(db, user, order_id, target_status=target_status)
    except CommerceError as exc:
        _raise_http(exc)
