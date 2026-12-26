from __future__ import annotations

from app.config import Settings
from app.database import engine
from sqlalchemy import text


def test_postgres_url_normalization():
    s1 = Settings(database_url="postgres://user:pass@host:5432/mydb")
    assert s1.sqlalchemy_database_url == "postgresql+psycopg://user:pass@host:5432/mydb"
    assert s1.database_backend == "postgresql"

    s2 = Settings(database_url="postgresql://user:pass@host:5432/mydb")
    assert s2.sqlalchemy_database_url == "postgresql+psycopg://user:pass@host:5432/mydb"
    assert s2.database_backend == "postgresql"


def test_schema_migrations_recorded():
    with engine.connect() as conn:
        rows = conn.execute(text("SELECT version FROM schema_migrations ORDER BY version")).fetchall()
        versions = {r[0] for r in rows}
    assert "001_initial_schema" in versions
    assert "002_order_notes_and_image_url" in versions
    assert "003_confirmation_uniqueness" in versions


def test_health_and_engine_report_honest_gemini_status(client):
    h = client.get("/api/health").json()
    assert h["status"] == "ok"
    assert "database_backend" in h
    assert "gemini_configured" in h
    if not h["gemini_configured"]:
        assert h["agent_mode"] == "local_nlu_fallback"
        assert h["warning"]

    e = client.get("/api/chat/engine").json()
    assert "mode" in e
    assert "gemini_configured" in e
    if not e["gemini_configured"]:
        assert e["warning"]


def test_all_9_genie_intelligence_conversations(client, make_eval_headers):
    h, _ = make_eval_headers(diet="veg", allergens=["peanut"], city="Bengaluru", budget=800)

    # 9 (before any orders): honestly reports empty order history
    r_empty = client.post("/api/chat", headers=h, json={"message": "Suggest something from my previous orders."})
    assert r_empty.status_code == 200
    assert "haven't placed any orders" in r_empty.json()["message"]["content"].lower()
    sid = r_empty.json()["session_id"]

    # 1: Find spicy vegetarian food under 300
    r1 = client.post("/api/chat", headers=h, json={"session_id": sid, "message": "Find spicy vegetarian food under ₹300."})
    assert r1.status_code == 200
    assert any(c["type"] == "dish" for c in r1.json()["message"]["cards"])

    # 7: Can I get this without peanuts?
    r7 = client.post("/api/chat", headers=h, json={"session_id": sid, "message": "Can I get this without peanuts?"})
    assert r7.status_code == 200
    assert "no peanut" in r7.json()["message"]["content"].lower() or "peanut-free" in r7.json()["message"]["content"].lower()

    # Add suggested dish -> 2: Make it two
    client.post("/api/chat", headers=h, json={"session_id": sid, "message": "Yes"})
    r2 = client.post("/api/chat", headers=h, json={"session_id": sid, "message": "Make it two."})
    assert r2.status_code == 200
    assert r2.json()["cart"]["item_count"] == 2

    # 3: Replace paneer with noodles (either finds safe veg noodles or honestly states none safe)
    r3 = client.post("/api/chat", headers=h, json={"session_id": sid, "message": "Replace paneer with noodles."})
    assert r3.status_code == 200
    assert any(w in r3.json()["message"]["content"].lower() for w in ("replaced", "noodles", "couldn't find"))

    # 4: Something less spicy
    r4 = client.post("/api/chat", headers=h, json={"session_id": sid, "message": "Something less spicy."})
    assert r4.status_code == 200
    assert any(w in r4.json()["message"]["content"].lower() for w in ("milder", "spice", "couldn't find"))

    # 6: Show my cart
    r6 = client.post("/api/chat", headers=h, json={"session_id": sid, "message": "Show my cart."})
    assert r6.status_code == 200
    assert any(t["tool"] == "view_cart" for t in r6.json()["message"]["tool_trace"])

    # Place a real order so 8 & 9 have DB history
    client.post("/api/chat", headers=h, json={"session_id": sid, "message": "Preview order"})
    r_place = client.post("/api/chat", headers=h, json={"session_id": sid, "message": "Yes, place the order"})
    assert r_place.status_code == 200
    assert any(t["tool"] == "place_order" and t["ok"] for t in r_place.json()["message"]["tool_trace"])

    # 8: Track my last order
    r8 = client.post("/api/chat", headers=h, json={"session_id": sid, "message": "Track my last order."})
    assert r8.status_code == 200
    assert "PLACED" in r8.json()["message"]["content"]

    # 9: Suggest something from my previous orders (now backed by real DB order!)
    r9 = client.post("/api/chat", headers=h, json={"session_id": sid, "message": "Suggest something from my previous orders."})
    assert r9.status_code == 200
    assert any(c["type"] == "dish" for c in r9.json()["message"]["cards"])

    # 5: Remove the previous item (add one first, then remove)
    client.post("/api/cart/items", headers=h, json={"dish_id": "D0001", "quantity": 1})
    r5 = client.post("/api/chat", headers=h, json={"session_id": sid, "message": "Remove the previous item."})
    assert r5.status_code == 200
    assert r5.json()["cart"]["item_count"] == 0
