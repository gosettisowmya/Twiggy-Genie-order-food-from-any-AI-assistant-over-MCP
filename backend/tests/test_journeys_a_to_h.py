from __future__ import annotations

import uuid
from datetime import timedelta

from app.database import SessionLocal
from app.models import Dish, OrderConfirmation, Restaurant, utcnow


def test_journey_a_signup_login_profile_persistence(client):
    email = f"journey-a-{uuid.uuid4().hex[:6]}@example.com"
    su = client.post(
        "/api/auth/signup",
        json={
            "email": email,
            "password": "SafePassword123",
            "full_name": "Journey User",
            "diet": "veg",
            "allergens": ["peanuts"],
            "city": "Bengaluru",
            "default_budget": 500,
        },
    )
    assert su.status_code == 201, su.text

    li = client.post("/api/auth/login", json={"email": email, "password": "SafePassword123"})
    assert li.status_code == 200
    headers = {"Authorization": f"Bearer {li.json()['token']}"}

    upd = client.put(
        "/api/profile",
        headers=headers,
        json={"full_name": "Journey Updated", "diet": "veg", "allergens": ["peanut", "shellfish"], "city": "Hyderabad", "default_budget": 650},
    )
    assert upd.status_code == 200

    # Reload from DB via GET /api/profile
    prof = client.get("/api/profile", headers=headers).json()
    assert prof["full_name"] == "Journey Updated"
    assert prof["city"] == "Hyderabad"
    assert prof["default_budget"] == 650
    assert set(prof["allergens"]) == {"peanut", "shellfish"}


def test_journey_b_discovery_filters_and_menu(client, make_eval_headers):
    h, _ = make_eval_headers(diet="veg", allergens=["peanut"], city="Bengaluru", budget=500)

    # Independent filters
    assert client.get("/api/restaurants", headers=h, params={"city": "Bengaluru"}).json()["count"] > 0
    assert client.get("/api/restaurants", headers=h, params={"city": "Bengaluru", "cuisine": "South Indian"}).json()["count"] > 0
    assert client.get("/api/restaurants", headers=h, params={"city": "Bengaluru", "min_rating": 4.0}).json()["count"] > 0
    assert client.get("/api/restaurants", headers=h, params={"city": "Bengaluru", "jain_only": True}).json()["count"] > 0
    assert client.get("/api/restaurants", headers=h, params={"city": "Bengaluru", "min_spice": 3}).json()["count"] > 0
    assert client.get("/api/restaurants", headers=h, params={"city": "Bengaluru", "min_price": 100, "max_price": 400}).json()["count"] > 0

    # Non-veg request by veg user MUST return 0 (never relax diet, never mislabel veg as non-veg)
    nv_attempt = client.get("/api/restaurants", headers=h, params={"city": "Bengaluru", "diet_filter": "nonveg"}).json()
    assert nv_attempt["count"] == 0

    # Open R001 menu and verify all dishes respect veg + no peanut + prep_minutes present
    menu = client.get("/api/restaurants/R001/menu", headers=h).json()
    assert menu["restaurant"]["id"] == "R001"
    for d in menu["dishes"]:
        assert d["veg_type"] == "veg"
        assert "peanut" not in (d["allergens"] or [])
        assert d["prep_minutes"] > 0
        assert d["image_url"].startswith("https://")


def test_journey_c_d_e_genie_checkout_and_tracking(client, make_eval_headers):
    h, _ = make_eval_headers(diet="veg", allergens=["peanuts"], city="Bengaluru", budget=800)

    # C. Ask Genie -> recommendations -> confirm add to cart
    c1 = client.post("/api/chat", headers=h, json={"message": "Order something spicy vegetarian under 300"})
    assert c1.status_code == 200
    sid = c1.json()["session_id"]
    dish_cards = [c["data"] for c in c1.json()["message"]["cards"] if c["type"] == "dish"]
    assert dish_cards, "Genie must return real DB dishes"
    assert any(t["tool"] == "search_restaurants" for t in c1.json()["message"]["tool_trace"])

    c2 = client.post("/api/chat", headers=h, json={"session_id": sid, "message": "Yes"})
    assert c2.status_code == 200
    cart = c2.json()["cart"]
    assert cart["item_count"] == 1
    assert any(t["tool"] == "add_to_cart" and t["ok"] for t in c2.json()["message"]["tool_trace"])
    dish_id = cart["items"][0]["dish_id"]

    # D. Update quantity -> verify exact server math -> preview -> place
    upd = client.patch(f"/api/cart/items/{dish_id}", headers=h, json={"quantity": 2}).json()
    assert upd["item_count"] == 2
    assert upd["total"] == upd["subtotal"] + upd["delivery_fee"] + upd["taxes"]

    prev = client.post("/api/orders/preview", headers=h).json()
    assert prev["confirmation_id"].startswith("TWG-")
    order = client.post("/api/orders", headers=h, json={"confirmation_id": prev["confirmation_id"]}).json()
    oid = order["order_id"]
    assert order["status"] == "PLACED"
    assert order["total"] == prev["total"]

    # E. Track order & verify full lifecycle progression
    for expected in ["ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED"]:
        sim = client.post(f"/api/orders/{oid}/simulate", headers=h)
        assert sim.status_code == 200
        assert sim.json()["status"] == expected
        tracked = client.get(f"/api/orders/{oid}", headers=h).json()
        assert tracked["status"] == expected


def test_journey_f_allergen_rejection(client, make_eval_headers):
    with SessionLocal() as db:
        open_rids = {r.id for r in db.query(Restaurant).filter(Restaurant.is_open.is_(True)).all()}
        shellfish_dish = next(
            d for d in db.query(Dish).filter(Dish.restaurant_id.in_(open_rids)).all()
            if d.allergens_json and "shellfish" in d.allergens_json
        )
    h, _ = make_eval_headers(diet="nonveg", allergens=["shellfish"], city="Chennai")
    resp = client.post("/api/cart/items", headers=h, json={"dish_id": shellfish_dish.id, "quantity": 1})
    assert resp.status_code == 400
    assert resp.json()["detail"]["code"] == "safety_violation"


def test_journey_g_expired_reused_modified_confirmations(client, make_eval_headers):
    h, _ = make_eval_headers(diet="veg", allergens=[], city="Bengaluru", budget=1000)
    client.post("/api/cart/items", headers=h, json={"dish_id": "D0001", "quantity": 1})

    # Expired confirmation
    p1 = client.post("/api/orders/preview", headers=h).json()["confirmation_id"]
    with SessionLocal() as db:
        row = db.query(OrderConfirmation).filter(OrderConfirmation.id == p1).first()
        row.expires_at = utcnow() - timedelta(minutes=1)
        db.commit()
    assert client.post("/api/orders", headers=h, json={"confirmation_id": p1}).status_code == 409

    # Modified cart invalidates confirmation
    p2 = client.post("/api/orders/preview", headers=h).json()["confirmation_id"]
    client.patch("/api/cart/items/D0001", headers=h, json={"quantity": 2})
    assert client.post("/api/orders", headers=h, json={"confirmation_id": p2}).status_code == 409

    # Reused confirmation rejected
    p3 = client.post("/api/orders/preview", headers=h).json()["confirmation_id"]
    assert client.post("/api/orders", headers=h, json={"confirmation_id": p3}).status_code == 200
    assert client.post("/api/orders", headers=h, json={"confirmation_id": p3}).status_code == 409


def test_journey_h_cross_user_isolation(client, make_eval_headers):
    h1, _ = make_eval_headers(diet="veg", allergens=[], city="Bengaluru", budget=1000)
    h2, _ = make_eval_headers(diet="veg", allergens=[], city="Bengaluru", budget=1000)

    client.post("/api/cart/items", headers=h1, json={"dish_id": "D0001", "quantity": 1})
    p1 = client.post("/api/orders/preview", headers=h1).json()["confirmation_id"]

    # User 2 cart is isolated & empty
    assert client.get("/api/cart", headers=h2).json()["item_count"] == 0
    # User 2 cannot place using User 1 confirmation_id
    assert client.post("/api/orders", headers=h2, json={"confirmation_id": p1}).status_code == 403

    # User 1 places order; User 2 cannot read or cancel it
    oid = client.post("/api/orders", headers=h1, json={"confirmation_id": p1}).json()["order_id"]
    assert client.get(f"/api/orders/{oid}", headers=h2).status_code == 404
    assert client.post(f"/api/orders/{oid}/cancel", headers=h2).status_code == 404
