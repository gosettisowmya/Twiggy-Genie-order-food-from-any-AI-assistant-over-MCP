from __future__ import annotations

import asyncio
import json
import logging

from app.config import settings
from app.database import SessionLocal
from app.guardrails import ORDER_LIFECYCLE
from app.models import Order, utcnow

logger = logging.getLogger("twiggy.simulator")

STAGE_NOTES = {
    "ACCEPTED": "Restaurant accepted your order.",
    "PREPARING": "Your order is being prepared in the kitchen.",
    "OUT_FOR_DELIVERY": "Delivery partner picked up your order and is on the way.",
    "DELIVERED": "Order delivered! Enjoy your meal.",
}


def advance_active_orders_once() -> int:
    """Advances every non-terminal active order by one stage."""
    db = SessionLocal()
    updated = 0
    try:
        active = db.query(Order).filter(Order.status.in_(ORDER_LIFECYCLE[:-1])).all()
        now = utcnow()
        for order in active:
            idx = ORDER_LIFECYCLE.index(order.status)
            next_status = ORDER_LIFECYCLE[idx + 1]
            history = json.loads(order.status_history_json or "[]")
            history.append(
                {"status": next_status, "timestamp": now.isoformat(), "note": STAGE_NOTES.get(next_status, "")}
            )
            order.status = next_status
            order.status_history_json = json.dumps(history)
            order.updated_at = now
            updated += 1
        if updated:
            db.commit()
    except Exception:
        db.rollback()
        logger.exception("Error advancing simulated orders")
    finally:
        db.close()
    return updated


async def simulator_loop() -> None:
    interval = settings.simulator_auto_advance_seconds
    if interval <= 0:
        return
    logger.info("Order simulator enabled (interval=%ss)", interval)
    while True:
        await asyncio.sleep(interval)
        advance_active_orders_once()
