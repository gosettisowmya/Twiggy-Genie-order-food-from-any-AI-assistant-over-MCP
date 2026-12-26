from __future__ import annotations

import os
import sys
import tempfile
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

# Ensure backend/ is on sys.path and use a dedicated temp SQLite DB for tests
BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

_tmp_db = Path(tempfile.gettempdir()) / f"twiggy_test_{os.getpid()}.db"
os.environ["DATABASE_URL"] = f"sqlite:///{_tmp_db.as_posix()}"

from app.database import init_db, SessionLocal  # noqa: E402
from app.main import app  # noqa: E402
from app.seed import seed_database  # noqa: E402


@pytest.fixture(scope="session", autouse=True)
def _setup_test_db():
    init_db()
    with SessionLocal() as db:
        seed_database(db)
    yield
    try:
        if _tmp_db.exists():
            _tmp_db.unlink()
    except Exception:
        pass


@pytest.fixture(scope="session")
def client(_setup_test_db):
    with TestClient(app) as c:
        yield c


@pytest.fixture()
def make_eval_headers(client):
    def _make(diet="veg", allergens=None, city="Bengaluru", budget=500):
        resp = client.post(
            "/api/eval/token",
            json={
                "diet": diet,
                "allergens": allergens or [],
                "city": city,
                "budget": budget,
            },
        )
        assert resp.status_code == 200, resp.text
        token = resp.json()["token"]
        return {"Authorization": f"Bearer {token}"}, token

    return _make
