from __future__ import annotations

import json
import hashlib
from pathlib import Path
from sqlalchemy.orm import Session

from app.config import settings
from app.database import init_db, SessionLocal
from app.guardrails import city_default_coords, normalize_allergens
from app.models import Address, Dish, Restaurant, User
from app.security import hash_password

# Verified, high-quality Unsplash food photography URLs keyed by cuisine/dish category
CUISINE_IMAGES: dict[str, list[str]] = {
    "South Indian": [
        "https://images.unsplash.com/photo-1630383249896-424e482df921?auto=format&fit=crop&w=800&q=80",
        "https://images.unsplash.com/photo-1589301760014-d929f3979dbc?auto=format&fit=crop&w=800&q=80",
        "https://images.unsplash.com/photo-1668236543090-82eba5ee5976?auto=format&fit=crop&w=800&q=80",
    ],
    "Chinese": [
        "https://images.unsplash.com/photo-1585032226651-759b368d7246?auto=format&fit=crop&w=800&q=80",
        "https://images.unsplash.com/photo-1603133872878-684f208fb84b?auto=format&fit=crop&w=800&q=80",
        "https://images.unsplash.com/photo-1552611052-33e04de081de?auto=format&fit=crop&w=800&q=80",
    ],
    "Biryani": [
        "https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?auto=format&fit=crop&w=800&q=80",
        "https://images.unsplash.com/photo-1589302168068-964664d93dc0?auto=format&fit=crop&w=800&q=80",
        "https://images.unsplash.com/photo-1633945274405-b6c8069047b0?auto=format&fit=crop&w=800&q=80",
    ],
    "North Indian": [
        "https://images.unsplash.com/photo-1603894584373-5ac82b2ae398?auto=format&fit=crop&w=800&q=80",
        "https://images.unsplash.com/photo-1565557623262-b51c2513a641?auto=format&fit=crop&w=800&q=80",
        "https://images.unsplash.com/photo-1631452180519-c014fe946bc7?auto=format&fit=crop&w=800&q=80",
    ],
    "Street Food": [
        "https://images.unsplash.com/photo-1601050690597-df0568f70950?auto=format&fit=crop&w=800&q=80",
        "https://images.unsplash.com/photo-1606491956689-2ea866880c84?auto=format&fit=crop&w=800&q=80",
        "https://images.unsplash.com/photo-1567188040759-fb8a883dc6d8?auto=format&fit=crop&w=800&q=80",
    ],
    "Healthy": [
        "https://images.unsplash.com/photo-1512621776951-a57141f2eefd?auto=format&fit=crop&w=800&q=80",
        "https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=800&q=80",
        "https://images.unsplash.com/photo-1540420773420-3366772f4999?auto=format&fit=crop&w=800&q=80",
    ],
    "Desserts": [
        "https://images.unsplash.com/photo-1551024601-bec78aea704b?auto=format&fit=crop&w=800&q=80",
        "https://images.unsplash.com/photo-1563729784474-d77dbb933a9e?auto=format&fit=crop&w=800&q=80",
        "https://images.unsplash.com/photo-1578985545062-69928b1d9587?auto=format&fit=crop&w=800&q=80",
    ],
    "Seafood": [
        "https://images.unsplash.com/photo-1565680018434-b513d5e5fd47?auto=format&fit=crop&w=800&q=80",
        "https://images.unsplash.com/photo-1559737558-2f5a35f4523b?auto=format&fit=crop&w=800&q=80",
        "https://images.unsplash.com/photo-1519708227418-c8fd9a32b7a2?auto=format&fit=crop&w=800&q=80",
    ],
}

# Accurate verified dish-level photo mapping covering all 46 base dishes in twiggy_genie_v1
DISH_KEYWORD_IMAGES: list[tuple[str, str]] = [
    ("hyderabadi chicken biryani", "https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?auto=format&fit=crop&w=800&q=80"),
    ("mutton biryani", "https://images.unsplash.com/photo-1633945274405-b6c8069047b0?auto=format&fit=crop&w=800&q=80"),
    ("egg biryani", "https://images.unsplash.com/photo-1589302168068-964664d93dc0?auto=format&fit=crop&w=800&q=80"),
    ("paneer biryani", "https://images.unsplash.com/photo-1589302168068-964664d93dc0?auto=format&fit=crop&w=800&q=80"),
    ("veg dum biryani", "https://images.unsplash.com/photo-1589302168068-964664d93dc0?auto=format&fit=crop&w=800&q=80"),
    ("biryani", "https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?auto=format&fit=crop&w=800&q=80"),
    ("mysore masala dosa", "https://images.unsplash.com/photo-1630383249896-424e482df921?auto=format&fit=crop&w=800&q=80"),
    ("masala dosa", "https://images.unsplash.com/photo-1630383249896-424e482df921?auto=format&fit=crop&w=800&q=80"),
    ("dosa", "https://images.unsplash.com/photo-1630383249896-424e482df921?auto=format&fit=crop&w=800&q=80"),
    ("idli sambar", "https://images.unsplash.com/photo-1589301760014-d929f3979dbc?auto=format&fit=crop&w=800&q=80"),
    ("idli", "https://images.unsplash.com/photo-1589301760014-d929f3979dbc?auto=format&fit=crop&w=800&q=80"),
    ("medu vada", "https://images.unsplash.com/photo-1668236543090-82eba5ee5976?auto=format&fit=crop&w=800&q=80"),
    ("rava upma", "https://images.unsplash.com/photo-1512058564366-18510be2db19?auto=format&fit=crop&w=800&q=80"),
    ("lemon rice", "https://images.unsplash.com/photo-1596797038530-2c107229654b?auto=format&fit=crop&w=800&q=80"),
    ("jeera rice", "https://images.unsplash.com/photo-1536304993881-ff6e9eefa2a6?auto=format&fit=crop&w=800&q=80"),
    ("millet khichdi", "https://images.unsplash.com/photo-1596797038530-2c107229654b?auto=format&fit=crop&w=800&q=80"),
    ("veg hakka noodles", "https://images.unsplash.com/photo-1585032226651-759b368d7246?auto=format&fit=crop&w=800&q=80"),
    ("noodle", "https://images.unsplash.com/photo-1585032226651-759b368d7246?auto=format&fit=crop&w=800&q=80"),
    ("schezwan fried rice", "https://images.unsplash.com/photo-1603133872878-684f208fb84b?auto=format&fit=crop&w=800&q=80"),
    ("egg fried rice", "https://images.unsplash.com/photo-1603133872878-684f208fb84b?auto=format&fit=crop&w=800&q=80"),
    ("fried rice", "https://images.unsplash.com/photo-1603133872878-684f208fb84b?auto=format&fit=crop&w=800&q=80"),
    ("veg manchurian", "https://images.unsplash.com/photo-1525755662778-989d0524087e?auto=format&fit=crop&w=800&q=80"),
    ("kung pao chicken", "https://images.unsplash.com/photo-1552611052-33e04de081de?auto=format&fit=crop&w=800&q=80"),
    ("chilli paneer", "https://images.unsplash.com/photo-1631452180519-c014fe946bc7?auto=format&fit=crop&w=800&q=80"),
    ("kadai paneer", "https://images.unsplash.com/photo-1631452180519-c014fe946bc7?auto=format&fit=crop&w=800&q=80"),
    ("paneer butter masala", "https://images.unsplash.com/photo-1631452180519-c014fe946bc7?auto=format&fit=crop&w=800&q=80"),
    ("paneer tikka salad", "https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=800&q=80"),
    ("paneer", "https://images.unsplash.com/photo-1631452180519-c014fe946bc7?auto=format&fit=crop&w=800&q=80"),
    ("butter chicken", "https://images.unsplash.com/photo-1603894584373-5ac82b2ae398?auto=format&fit=crop&w=800&q=80"),
    ("chettinad chicken", "https://images.unsplash.com/photo-1565557623262-b51c2513a641?auto=format&fit=crop&w=800&q=80"),
    ("chicken kathi roll", "https://images.unsplash.com/photo-1626700051175-6818013e1d4f?auto=format&fit=crop&w=800&q=80"),
    ("grilled chicken bowl", "https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=800&q=80"),
    ("dal makhani", "https://images.unsplash.com/photo-1546833999-b9f581a1996d?auto=format&fit=crop&w=800&q=80"),
    ("rogan josh", "https://images.unsplash.com/photo-1565557623262-b51c2513a641?auto=format&fit=crop&w=800&q=80"),
    ("aloo paratha", "https://images.unsplash.com/photo-1626074353765-517a681e40be?auto=format&fit=crop&w=800&q=80"),
    ("chole bhature", "https://images.unsplash.com/photo-1626132647523-66f5bf380027?auto=format&fit=crop&w=800&q=80"),
    ("veg thali", "https://images.unsplash.com/photo-1585937421612-70a008356fbe?auto=format&fit=crop&w=800&q=80"),
    ("prawn curry", "https://images.unsplash.com/photo-1565680018434-b513d5e5fd47?auto=format&fit=crop&w=800&q=80"),
    ("prawn", "https://images.unsplash.com/photo-1565680018434-b513d5e5fd47?auto=format&fit=crop&w=800&q=80"),
    ("crab masala", "https://images.unsplash.com/photo-1559737558-2f5a35f4523b?auto=format&fit=crop&w=800&q=80"),
    ("fish fry", "https://images.unsplash.com/photo-1519708227418-c8fd9a32b7a2?auto=format&fit=crop&w=800&q=80"),
    ("fish", "https://images.unsplash.com/photo-1519708227418-c8fd9a32b7a2?auto=format&fit=crop&w=800&q=80"),
    ("quinoa salad", "https://images.unsplash.com/photo-1540420773420-3366772f4999?auto=format&fit=crop&w=800&q=80"),
    ("sprouts chaat", "https://images.unsplash.com/photo-1512621776951-a57141f2eefd?auto=format&fit=crop&w=800&q=80"),
    ("salad", "https://images.unsplash.com/photo-1512621776951-a57141f2eefd?auto=format&fit=crop&w=800&q=80"),
    ("pav bhaji", "https://images.unsplash.com/photo-1606491956689-2ea866880c84?auto=format&fit=crop&w=800&q=80"),
    ("vada pav", "https://images.unsplash.com/photo-1567188040759-fb8a883dc6d8?auto=format&fit=crop&w=800&q=80"),
    ("dabeli", "https://images.unsplash.com/photo-1567188040759-fb8a883dc6d8?auto=format&fit=crop&w=800&q=80"),
    ("bhel puri", "https://images.unsplash.com/photo-1601050690597-df0568f70950?auto=format&fit=crop&w=800&q=80"),
    ("pani puri", "https://images.unsplash.com/photo-1601050690597-df0568f70950?auto=format&fit=crop&w=800&q=80"),
    ("chaat", "https://images.unsplash.com/photo-1601050690597-df0568f70950?auto=format&fit=crop&w=800&q=80"),
    ("chocolate brownie", "https://images.unsplash.com/photo-1578985545062-69928b1d9587?auto=format&fit=crop&w=800&q=80"),
    ("brownie", "https://images.unsplash.com/photo-1578985545062-69928b1d9587?auto=format&fit=crop&w=800&q=80"),
    ("gulab jamun", "https://images.unsplash.com/photo-1551024601-bec78aea704b?auto=format&fit=crop&w=800&q=80"),
    ("fruit custard", "https://images.unsplash.com/photo-1488477181946-6428a0291777?auto=format&fit=crop&w=800&q=80"),
    ("rasmalai", "https://images.unsplash.com/photo-1563729784474-d77dbb933a9e?auto=format&fit=crop&w=800&q=80"),
    ("peanut chikki", "https://images.unsplash.com/photo-1548365328-8c6db3220e4c?auto=format&fit=crop&w=800&q=80"),
]


def _pick_image(seed_key: str, cuisine: str, dish_name: str = "") -> str:
    if dish_name:
        lower = dish_name.lower()
        for kw, url in DISH_KEYWORD_IMAGES:
            if kw in lower:
                return url
    pool = CUISINE_IMAGES.get(cuisine, CUISINE_IMAGES["North Indian"])
    idx = int(hashlib.md5(seed_key.encode("utf-8")).hexdigest(), 16) % len(pool)
    return pool[idx]


def seed_database(db: Session, dataset_dir: Path | None = None) -> dict[str, int]:
    ds_dir = dataset_dir or settings.resolved_dataset_dir
    rest_file = ds_dir / "restaurants.json"
    dish_file = ds_dir / "dishes.json"

    if not rest_file.exists() or not dish_file.exists():
        raise FileNotFoundError(
            f"Dataset files not found in {ds_dir}. Expected restaurants.json and dishes.json."
        )

    existing_r = db.query(Restaurant).count()
    existing_d = db.query(Dish).count()
    restaurants_data = json.loads(rest_file.read_text(encoding="utf-8"))
    dishes_data = json.loads(dish_file.read_text(encoding="utf-8"))

    rest_cuisine_map: dict[str, str] = {}
    inserted_r = 0
    if existing_r < len(restaurants_data):
        existing_ids = {row[0] for row in db.query(Restaurant.id).all()}
        for item in restaurants_data:
            rid = item["id"]
            cuisine = item.get("cuisine", "North Indian")
            rest_cuisine_map[rid] = cuisine
            if rid in existing_ids:
                continue
            db.add(
                Restaurant(
                    id=rid,
                    name=item["name"],
                    city=item["city"],
                    cuisine=cuisine,
                    description=item.get("description", ""),
                    lat=float(item["lat"]),
                    lng=float(item["lng"]),
                    rating=float(item.get("rating", 4.0)),
                    open_hours=item.get("open_hours", "10:00-23:00"),
                    is_open=bool(item.get("is_open", True)),
                    price_band=int(item.get("price_band", 2)),
                    image_url=_pick_image(rid, cuisine),
                )
            )
            inserted_r += 1
        db.flush()
    else:
        for row in db.query(Restaurant.id, Restaurant.cuisine).all():
            rest_cuisine_map[row[0]] = row[1]

    inserted_d = 0
    if existing_d < len(dishes_data):
        existing_dish_ids = {row[0] for row in db.query(Dish.id).all()}
        batch = []
        for item in dishes_data:
            did = item["id"]
            if did in existing_dish_ids:
                continue
            raw_allergens = item.get("allergens")
            allergens_json = None if raw_allergens is None else json.dumps(normalize_allergens(raw_allergens))
            cuisine = rest_cuisine_map.get(item["restaurant_id"], "North Indian")
            batch.append(
                Dish(
                    id=did,
                    restaurant_id=item["restaurant_id"],
                    name=item["name"],
                    veg_type=item.get("veg_type"),
                    jain_friendly=item.get("jain_friendly"),
                    spice_level=int(item.get("spice_level", 1)),
                    allergens_json=allergens_json,
                    price=int(item["price"]),
                    prep_minutes=int(item.get("prep_minutes", 15)),
                    rating=float(item.get("rating", 4.0)),
                    image_url=_pick_image(did, cuisine, item["name"]),
                )
            )
            inserted_d += 1
        if batch:
            db.bulk_save_objects(batch)

    # Idempotently refresh dish image URLs to ensure accurate photos across all 3,000 dishes
    all_dishes = db.query(Dish).all()
    for d in all_dishes:
        cuisine = rest_cuisine_map.get(d.restaurant_id, "North Indian")
        expected_url = _pick_image(d.id, cuisine, d.name)
        if d.image_url != expected_url:
            d.image_url = expected_url

    # Ensure one friendly demo account exists for quick testing (documented in README)
    demo_email = "demo@twiggygenie.app"
    if not db.query(User).filter(User.email == demo_email).first():
        lat, lng = city_default_coords("Bengaluru")
        demo_user = User(
            email=demo_email,
            password_hash=hash_password("TwiggyDemo123!"),
            full_name="Aarav Sharma",
            diet="veg",
            allergens_json=json.dumps(["peanut"]),
            city="Bengaluru",
            default_budget=500,
            is_eval=False,
        )
        db.add(demo_user)
        db.flush()
        db.add(
            Address(
                user_id=demo_user.id,
                label="Home",
                line1="42 Indiranagar 100 Feet Road",
                area="Indiranagar",
                city="Bengaluru",
                pincode="560038",
                lat=lat,
                lng=lng,
                is_default=True,
            )
        )

    db.commit()
    return {
        "restaurants_total": db.query(Restaurant).count(),
        "dishes_total": db.query(Dish).count(),
        "restaurants_inserted": inserted_r,
        "dishes_inserted": inserted_d,
    }


if __name__ == "__main__":
    init_db()
    with SessionLocal() as session:
        result = seed_database(session)
        print("Seed complete:", result)
