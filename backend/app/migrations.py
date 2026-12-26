"""Lightweight idempotent versioned schema migration runner.

Works identically on SQLite (local development) and PostgreSQL (production).
Records applied migrations in `schema_migrations` so restarts never re-apply
or fail on already-migrated databases.
"""
from __future__ import annotations

import logging
from datetime import datetime, timezone

from sqlalchemy import Engine, inspect, text

logger = logging.getLogger("twiggy.migrations")

MIGRATION_VERSION_HISTORY = [
    ("001_initial_schema", "Create core Twiggy Genie tables (users, addresses, tokens, restaurants, dishes, carts, confirmations, orders, chat)"),
    ("002_order_notes_and_image_url", "Ensure orders.notes and order_items.image_url columns exist for existing DB upgrades"),
    ("003_confirmation_uniqueness", "Ensure unique index on orders.confirmation_id for atomic duplicate-order prevention"),
]


def _ensure_migrations_table(conn) -> None:
    conn.execute(
        text(
            """
            CREATE TABLE IF NOT EXISTS schema_migrations (
                version VARCHAR(64) PRIMARY KEY,
                description VARCHAR(255) NOT NULL,
                applied_at VARCHAR(64) NOT NULL
            )
            """
        )
    )


def _applied_versions(conn) -> set[str]:
    rows = conn.execute(text("SELECT version FROM schema_migrations")).fetchall()
    return {r[0] for r in rows}


def _record(conn, version: str, description: str) -> None:
    conn.execute(
        text("INSERT INTO schema_migrations (version, description, applied_at) VALUES (:v, :d, :t)"),
        {"v": version, "d": description, "t": datetime.now(timezone.utc).isoformat()},
    )


def run_migrations(engine: Engine) -> list[str]:
    applied_now: list[str] = []
    with engine.begin() as conn:
        _ensure_migrations_table(conn)
        done = _applied_versions(conn)
        inspector = inspect(conn)

        for version, desc in MIGRATION_VERSION_HISTORY:
            if version in done:
                continue

            if version == "002_order_notes_and_image_url":
                order_cols = {c["name"] for c in inspector.get_columns("orders")} if inspector.has_table("orders") else set()
                if order_cols and "notes" not in order_cols:
                    conn.execute(text("ALTER TABLE orders ADD COLUMN notes VARCHAR(255) NOT NULL DEFAULT ''"))
                oi_cols = {c["name"] for c in inspector.get_columns("order_items")} if inspector.has_table("order_items") else set()
                if oi_cols and "image_url" not in oi_cols:
                    conn.execute(text("ALTER TABLE order_items ADD COLUMN image_url VARCHAR(512) NOT NULL DEFAULT ''"))

            if version == "003_confirmation_uniqueness":
                if inspector.has_table("orders"):
                    conn.execute(
                        text("CREATE UNIQUE INDEX IF NOT EXISTS ix_orders_confirmation_id_unique ON orders (confirmation_id)")
                    )

            _record(conn, version, desc)
            applied_now.append(version)
            logger.info("Applied migration %s", version)

    return applied_now
