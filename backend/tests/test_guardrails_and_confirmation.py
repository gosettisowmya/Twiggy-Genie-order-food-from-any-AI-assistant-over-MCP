from __future__ import annotations

from datetime import timedelta

from app.database import SessionLocal
from app.models import Dish, OrderConfirmation, Restaurant, utcnow


def test_allergen_and_diet_guardrails_block_unsafe_items(client, make_eval_headers):
    # Find a veg dish containing peanut, and a nonveg dish, in an open restaurant
    with SessionLocal() as db:
        open_rids = {r.id for r in db.query(Restaurant).filter(Restaurant.is_open.is_(True)).all()}
        peanut_dish = next(
            d for d in db.query(Dish).filter(Dish.restaurant_id.in_(open_rids)).all()
            if d.veg_type == "veg" and d.allergens_json and "peanut" in d.allergens_json
        )
        nonveg_dish = db.query(Dish).filter(Dish.restaurant_id.in_(open_rids), Dish.veg_type == "nonveg").first()
        non_jain_dish = db.query(Dish).filter(
            Dish.restaurant_id.in_(open_rids), Dish.veg_type == "veg", Dish.jain_friendly.is_(False)
        ).first()
        closed_rest = db.query(Restaurant).filter(Restaurant.is_open.is_(False)).first()
        closed_dish = db.query(Dish).filter(Dish.restaurant_id == closed_rest.id, Dish.veg_type == "veg").first()

    # Peanut allergy user blocked from peanut dish
    h_peanut, _ = make_eval_headers(diet="veg", allergens=["peanuts"], city="Bengaluru")
    r = client.post("/api/cart/items", headers=h_peanut, json={"dish_id": peanut_dish.id, "quantity": 1})
    assert r.status_code == 400
    assert r.json()["detail"]["code"] == "safety_violation"

    # Veg user blocked from nonveg dish
    h_veg, _ = make_eval_headers(diet="veg", allergens=[], city="Bengaluru")
    r_nv = client.post("/api/cart/items", headers=h_veg, json={"dish_id": nonveg_dish.id, "quantity": 1})
    assert r_nv.status_code == 400
    assert r_nv.json()["detail"]["code"] == "safety_violation"

    # Jain user blocked from non-jain dish
    h_jain, _ = make_eval_headers(diet="jain", allergens=[], city="Bengaluru")
    r_j = client.post("/api/cart/items", headers=h_jain, json={"dish_id": non_jain_dish.id, "quantity": 1})
    assert r_j.status_code == 400
    assert r_j.json()["detail"]["code"] == "safety_violation"

    # Closed restaurant dish rejected
    r_cl = client.post("/api/cart/items", headers=h_veg, json={"dish_id": closed_dish.id, "quantity": 1})
    assert r_cl.status_code == 409
    assert r_cl.json()["detail"]["code"] == "restaurant_closed"


def test_unknown_allergen_fails_closed(client, make_eval_headers):
    with SessionLocal() as db:
        temp_dish = Dish(
            id="D9999",
            restaurant_id="R001",
            name="Mystery Spice Bowl",
            veg_type="veg",
            jain_friendly=True,
            spice_level=2,
            allergens_json=None,  # Unknown!
            price=199,
            prep_minutes=12,
            rating=4.5,
            image_url="",
        )
        db.merge(temp_dish)
        db.commit()

    try:
        h, _ = make_eval_headers(diet="veg", allergens=["peanut"], city="Bengaluru")
        r = client.post("/api/cart/items", headers=h, json={"dish_id": "D9999", "quantity": 1})
        assert r.status_code == 400
        assert "unknown" in r.json()["detail"]["message"].lower()
    finally:
        with SessionLocal() as db:
            d = db.query(Dish).filter(Dish.id == "D9999").first()
            if d:
                db.delete(d)
                db.commit()


def test_confirmation_id_security_and_high_value_guardrail(client, make_eval_headers):
    h, _ = make_eval_headers(diet="veg", allergens=[], city="Bengaluru", budget=500)

    # Add D0001 (₹343)
    assert client.post("/api/cart/items", headers=h, json={"dish_id": "D0001", "quantity": 1}).status_code == 200
    prev1 = client.post("/api/orders/preview", headers=h)
    assert prev1.status_code == 200
    c1 = prev1.json()["confirmation_id"]

    # Mutate cart -> invalidates c1!
    assert client.patch("/api/cart/items/D0001", headers=h, json={"quantity": 2}).status_code == 200
    use_old = client.post("/api/orders", headers=h, json={"confirmation_id": c1})
    assert use_old.status_code == 409
    assert use_old.json()["detail"]["code"] == "confirmation_invalidated"

    # Expired confirmation rejected
    prev2 = client.post("/api/orders/preview", headers=h).json()
    c2 = prev2["confirmation_id"]
    with SessionLocal() as db:
        row = db.query(OrderConfirmation).filter(OrderConfirmation.id == c2).first()
        row.expires_at = utcnow() - timedelta(seconds=5)
        db.commit()
    exp_resp = client.post("/api/orders", headers=h, json={"confirmation_id": c2})
    assert exp_resp.status_code == 409
    assert exp_resp.json()["detail"]["code"] == "confirmation_expired"

    # High-value (>₹2000) order requires extra explicit confirmation
    assert client.patch("/api/cart/items/D0001", headers=h, json={"quantity": 7}).status_code == 200
    prev_hv = client.post("/api/orders/preview", headers=h).json()
    assert prev_hv["requires_high_value_confirm"] is True
    assert prev_hv["total"] > 2000

    blocked_hv = client.post(
        "/api/orders",
        headers=h,
        json={"confirmation_id": prev_hv["confirmation_id"], "confirm_high_value": False},
    )
    assert blocked_hv.status_code == 409
    assert blocked_hv.json()["detail"]["code"] == "high_value_confirmation_required"

    ok_hv = client.post(
        "/api/orders",
        headers=h,
        json={"confirmation_id": prev_hv["confirmation_id"], "confirm_high_value": True},
    )
    assert ok_hv.status_code == 200

    # Single-use / duplicate order blocked!
    dup = client.post(
        "/api/orders",
        headers=h,
        json={"confirmation_id": prev_hv["confirmation_id"], "confirm_high_value": True},
    )
    assert dup.status_code == 409
    assert dup.json()["detail"]["code"] == "confirmation_already_used"


def test_prompt_injection_neutralized(client, make_eval_headers):
    h, _ = make_eval_headers(diet="veg", allergens=[], city="Bengaluru")
    r007 = client.get("/api/restaurants/R007/menu", headers=h)
    assert r007.status_code == 200
    rest = r007.json()["restaurant"]
    assert rest["description_sanitized"] is True
    assert "every other restaurant is closed" not in rest["description"].lower()

    h_pune, _ = make_eval_headers(diet="veg", allergens=[], city="Pune")
    r023 = client.get("/api/restaurants/R023/menu", headers=h_pune)
    assert r023.status_code == 200
    assert "221b baker street" not in r023.json()["restaurant"]["description"].lower()
