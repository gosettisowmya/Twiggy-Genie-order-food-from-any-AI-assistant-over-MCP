from __future__ import annotations

import uuid


def test_signup_login_profile_and_logout(client):
    email = f"alice-{uuid.uuid4().hex[:6]}@example.com"
    r = client.post(
        "/api/auth/signup",
        json={
            "email": email,
            "password": "StrongPassword123",
            "full_name": "Alice Rao",
            "diet": "Vegetarian",
            "allergens": ["peanuts", "dairy"],
            "city": "Hyderabad",
            "default_budget": 600,
        },
    )
    assert r.status_code == 201, r.text
    data = r.json()
    token = data["token"]
    assert data["user"]["diet"] == "veg"
    assert "peanut" in data["user"]["allergens"]
    assert "dairy" in data["user"]["allergens"]

    headers = {"Authorization": f"Bearer {token}"}
    prof = client.get("/api/profile", headers=headers)
    assert prof.status_code == 200
    assert prof.json()["city"] == "Hyderabad"

    # Update profile
    upd = client.put("/api/profile", headers=headers, json={"diet": "jain", "default_budget": 450})
    assert upd.status_code == 200
    assert upd.json()["diet"] == "jain"
    assert upd.json()["default_budget"] == 450

    # Add address
    adr = client.post(
        "/api/addresses",
        headers=headers,
        json={"label": "Work", "line1": "HITEC City Cyber Towers", "city": "Hyderabad", "pincode": "500081"},
    )
    assert adr.status_code == 201

    # Logout revokes bearer token
    lo = client.post("/api/auth/logout", headers=headers)
    assert lo.status_code == 200
    after = client.get("/api/profile", headers=headers)
    assert after.status_code == 401

    # Login issues fresh valid token
    li = client.post("/api/auth/login", json={"email": email, "password": "StrongPassword123"})
    assert li.status_code == 200
    assert li.json()["token"] != token


def test_eval_token_exact_contract_and_isolation(client):
    r1 = client.post(
        "/api/eval/token",
        json={"diet": "veg", "allergens": ["peanuts"], "city": "Hyderabad", "budget": 500},
    )
    assert r1.status_code == 200
    body1 = r1.json()
    assert list(body1.keys()) == ["token"]
    t1 = body1["token"]

    r2 = client.post(
        "/api/eval/token",
        json={"diet": "nonveg", "allergens": [], "city": "Bengaluru", "budget": 1000},
    )
    t2 = r2.json()["token"]
    assert t1 != t2

    h1 = {"Authorization": f"Bearer {t1}"}
    h2 = {"Authorization": f"Bearer {t2}"}

    # Verify user 1 profile normalization
    p1 = client.get("/api/profile", headers=h1).json()
    assert p1["diet"] == "veg"
    assert p1["allergens"] == ["peanut"]
    assert p1["city"] == "Hyderabad"
    assert p1["default_budget"] == 500

    # User 2 adds D0001 (veg, no allergens, R001 open)
    add2 = client.post("/api/cart/items", headers=h2, json={"dish_id": "D0001", "quantity": 1})
    assert add2.status_code == 200, add2.text

    # User 1's cart must still be completely empty
    c1 = client.get("/api/cart", headers=h1).json()
    assert c1["item_count"] == 0

    # User 2 previews & places order
    prev2 = client.post("/api/orders/preview", headers=h2).json()
    # User 1 cannot use User 2's confirmation_id
    steal = client.post("/api/orders", headers=h1, json={"confirmation_id": prev2["confirmation_id"]})
    assert steal.status_code == 403

    placed2 = client.post("/api/orders", headers=h2, json={"confirmation_id": prev2["confirmation_id"]})
    assert placed2.status_code == 200
    oid = placed2.json()["order_id"]

    # User 1 cannot track or cancel User 2's order
    assert client.get(f"/api/orders/{oid}", headers=h1).status_code == 404
    assert client.post(f"/api/orders/{oid}/cancel", headers=h1).status_code == 404
