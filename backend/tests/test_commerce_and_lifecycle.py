from __future__ import annotations


def test_commerce_search_eta_and_order_lifecycle(client, make_eval_headers):
    h, _ = make_eval_headers(diet="veg", allergens=["peanut"], city="Bengaluru", budget=500)

    # Search restaurants
    sr = client.get("/api/restaurants", headers=h, params={"city": "Bengaluru", "max_price": 350, "max_eta_minutes": 45})
    assert sr.status_code == 200
    sdata = sr.json()
    assert sdata["count"] > 0
    for rest in sdata["restaurants"]:
        assert rest["is_open"] is True
        assert rest["estimated_eta_minutes"] > 0

    # Menu for R001
    menu = client.get("/api/restaurants/R001/menu", headers=h)
    assert menu.status_code == 200
    mdata = menu.json()
    assert mdata["restaurant"]["id"] == "R001"
    for d in mdata["dishes"]:
        assert d["veg_type"] == "veg"
        assert "peanut" not in (d["allergens"] or [])
        assert d["eta_minutes"] >= d["prep_minutes"]

    # Add D0001 -> preview -> place
    cart = client.post("/api/cart/items", headers=h, json={"dish_id": "D0001", "quantity": 1})
    assert cart.status_code == 200
    assert cart.json()["total"] == cart.json()["subtotal"] + cart.json()["delivery_fee"] + cart.json()["taxes"]

    prev = client.post("/api/orders/preview", headers=h).json()
    order = client.post("/api/orders", headers=h, json={"confirmation_id": prev["confirmation_id"]}).json()
    oid = order["order_id"]
    assert order["status"] == "PLACED"

    # Simulate exact lifecycle
    for expected in ["ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED"]:
        sim = client.post(f"/api/orders/{oid}/simulate", headers=h)
        assert sim.status_code == 200
        assert sim.json()["status"] == expected

    # Cannot cancel delivered order
    canc = client.post(f"/api/orders/{oid}/cancel", headers=h)
    assert canc.status_code == 409


def test_cancel_newly_placed_order(client, make_eval_headers):
    h, _ = make_eval_headers(diet="veg", allergens=[], city="Bengaluru", budget=1000)
    client.post("/api/cart/items", headers=h, json={"dish_id": "D0001", "quantity": 1})
    prev = client.post("/api/orders/preview", headers=h).json()
    oid = client.post("/api/orders", headers=h, json={"confirmation_id": prev["confirmation_id"]}).json()["order_id"]

    canc = client.post(f"/api/orders/{oid}/cancel", headers=h, json={"reason": "Changed mind"})
    assert canc.status_code == 200
    assert canc.json()["status"] == "CANCELLED"
