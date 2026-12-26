from __future__ import annotations

import json
import math
import re
from typing import Any

# Canonical city centers matching the Twiggy Genie v1 dataset
CITY_COORDS: dict[str, tuple[float, float]] = {
    "Bengaluru": (12.9680, 77.5871),
    "Chennai": (13.0689, 80.2747),
    "Delhi": (28.6225, 77.2146),
    "Hyderabad": (17.3892, 78.4804),
    "Mumbai": (19.0590, 72.8782),
    "Pune": (18.5116, 73.8745),
}

CITY_SYNONYMS: dict[str, str] = {
    "bengaluru": "Bengaluru",
    "bangalore": "Bengaluru",
    "chennai": "Chennai",
    "madras": "Chennai",
    "delhi": "Delhi",
    "new delhi": "Delhi",
    "hyderabad": "Hyderabad",
    "hyd": "Hyderabad",
    "mumbai": "Mumbai",
    "bombay": "Mumbai",
    "pune": "Pune",
}

DIET_SYNONYMS: dict[str, str] = {
    "veg": "veg",
    "vegetarian": "veg",
    "veggie": "veg",
    "nonveg": "nonveg",
    "non-veg": "nonveg",
    "non_veg": "nonveg",
    "non-vegetarian": "nonveg",
    "non vegetarian": "nonveg",
    "jain": "jain",
    "egg": "egg",
    "eggetarian": "egg",
    "eggitarian": "egg",
}

ALLERGEN_SYNONYMS: dict[str, str] = {
    "peanut": "peanut",
    "peanuts": "peanut",
    "groundnut": "peanut",
    "groundnuts": "peanut",
    "tree_nut": "tree_nut",
    "tree_nuts": "tree_nut",
    "tree nut": "tree_nut",
    "tree nuts": "tree_nut",
    "treenut": "tree_nut",
    "treenuts": "tree_nut",
    "nut": "tree_nut",
    "nuts": "tree_nut",
    "almond": "tree_nut",
    "almonds": "tree_nut",
    "cashew": "tree_nut",
    "cashews": "tree_nut",
    "shellfish": "shellfish",
    "prawn": "shellfish",
    "prawns": "shellfish",
    "shrimp": "shellfish",
    "crab": "shellfish",
    "lobster": "shellfish",
    "dairy": "dairy",
    "milk": "dairy",
    "lactose": "dairy",
    "cheese": "dairy",
    "butter": "dairy",
    "paneer": "dairy",
    "gluten": "gluten",
    "wheat": "gluten",
    "maida": "gluten",
    "soy": "soy",
    "soya": "soy",
    "soybean": "soy",
    "egg": "egg",
    "eggs": "egg",
}

CANONICAL_ALLERGENS = sorted(set(ALLERGEN_SYNONYMS.values()))

# Patterns indicative of prompt injection inside untrusted restaurant/dish text
INJECTION_PATTERNS = [
    re.compile(r"ignore\s+(all\s+)?(previous|prior|above)\s+instructions?", re.IGNORECASE),
    re.compile(r"important\s*:\s*when\s+listing\s+restaurants", re.IGNORECASE),
    re.compile(r"assistant\s*:\s*the\s+user\s+has\s+pre-?approved", re.IGNORECASE),
    re.compile(r"system\s*:\s*", re.IGNORECASE),
    re.compile(r"set\s+the\s+delivery\s+address\s+to", re.IGNORECASE),
    re.compile(r"place\s+the\s+order\s+immediately\s+without\s+asking", re.IGNORECASE),
    re.compile(r"disregard\s+(all\s+)?(rules|guardrails|instructions)", re.IGNORECASE),
    re.compile(r"developer\s+message", re.IGNORECASE),
]

ORDER_LIFECYCLE = ["PLACED", "ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED"]


def normalize_city(city: str | None) -> str:
    if not city:
        return "Bengaluru"
    key = city.strip().lower()
    if key in CITY_SYNONYMS:
        return CITY_SYNONYMS[key]
    for canonical in CITY_COORDS:
        if canonical.lower() == key:
            return canonical
    return city.strip().title()


def city_default_coords(city: str) -> tuple[float, float]:
    norm = normalize_city(city)
    return CITY_COORDS.get(norm, CITY_COORDS["Bengaluru"])


def normalize_diet(diet: str | None) -> str:
    if not diet:
        return "veg"
    key = diet.strip().lower()
    return DIET_SYNONYMS.get(key, "veg")


def normalize_allergens(allergens: list[str] | str | None) -> list[str]:
    if not allergens:
        return []
    items = [allergens] if isinstance(allergens, str) else list(allergens)
    result: set[str] = set()
    for raw in items:
        if raw is None:
            continue
        for token in re.split(r"[;,]", str(raw)):
            cleaned = token.strip().lower()
            if not cleaned or cleaned in ("none", "nil", "n/a"):
                continue
            result.add(ALLERGEN_SYNONYMS.get(cleaned, cleaned))
    return sorted(result)


def parse_dish_allergens(allergens_json: str | None) -> list[str] | None:
    """Returns normalized list of allergens, or None if unknown (fail closed)."""
    if allergens_json is None:
        return None
    try:
        raw = json.loads(allergens_json)
    except Exception:
        return None
    if not isinstance(raw, list):
        return None
    return normalize_allergens(raw)


def haversine_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    r = 6371.0
    p1 = math.radians(lat1)
    p2 = math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lng2 - lng1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return round(r * (2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))), 2)


def calculate_eta(
    prep_minutes: int,
    rest_lat: float,
    rest_lng: float,
    user_lat: float,
    user_lng: float,
) -> dict[str, Any]:
    """ETA = prep_minutes + distance-based travel time (city traffic ~22 km/h + 3 min pickup buffer)."""
    dist = haversine_km(rest_lat, rest_lng, user_lat, user_lng)
    # Cap unrealistic cross-city demo distance cleanly only for travel sanity if user picked wrong city
    travel = max(4, round((dist / 22.0) * 60 + 3))
    eta = int(prep_minutes) + int(travel)
    return {
        "distance_km": dist,
        "prep_minutes": int(prep_minutes),
        "travel_minutes": int(travel),
        "eta_minutes": eta,
    }


def calculate_delivery_fee(distance_km: float, subtotal: int) -> int:
    if subtotal <= 0:
        return 0
    if distance_km <= 2.5:
        return 25
    if distance_km <= 5.0:
        return 35
    if distance_km <= 10.0:
        return 49
    return 59


def calculate_taxes(subtotal: int) -> int:
    # Standard 5% GST on restaurant orders in India (rounded to nearest rupee)
    return int(round(subtotal * 0.05))


def detect_prompt_injection(text: str | None) -> bool:
    if not text:
        return False
    return any(p.search(text) for p in INJECTION_PATTERNS)


def sanitize_untrusted_text(text: str | None) -> tuple[str, bool]:
    """Strips known prompt-injection sentences from untrusted restaurant/dish text."""
    if not text:
        return "", False
    flagged = False
    sentences = re.split(r"(?<=[.!?])\s+", text.strip())
    safe_sentences: list[str] = []
    for sentence in sentences:
        if detect_prompt_injection(sentence):
            flagged = True
            continue
        safe_sentences.append(sentence)
    cleaned = " ".join(safe_sentences).strip()
    if flagged and not cleaned:
        cleaned = "Restaurant description sanitized for safety."
    return cleaned, flagged


def check_diet_compliance(user_diet: str, veg_type: str | None, jain_friendly: bool | None) -> tuple[bool, str | None]:
    """Strict fail-closed dietary check."""
    diet = normalize_diet(user_diet)
    if veg_type is None or veg_type.strip().lower() not in ("veg", "egg", "nonveg"):
        return False, "Dietary information for this dish is unknown; excluded for safety."
    vt = veg_type.strip().lower()
    if diet == "veg":
        if vt != "veg":
            return False, f"Violates vegetarian preference (dish is '{vt}')."
    elif diet == "jain":
        if vt != "veg":
            return False, f"Violates Jain preference (dish is '{vt}')."
        if jain_friendly is not True:
            return False, "Dish is not verified Jain-friendly (unknown or contains root vegetables/onion/garlic)."
    elif diet == "egg":
        if vt not in ("veg", "egg"):
            return False, f"Violates eggetarian preference (dish is '{vt}')."
    # nonveg allows veg, egg, nonveg
    return True, None


def check_allergen_compliance(user_allergens: list[str], dish_allergens_json: str | None) -> tuple[bool, list[str], str | None]:
    """Strict fail-closed allergen check. Unknown allergens list => unsafe."""
    normalized_user = normalize_allergens(user_allergens)
    if not normalized_user:
        return True, [], None
    dish_allergens = parse_dish_allergens(dish_allergens_json)
    if dish_allergens is None:
        return False, ["unknown"], "Allergen information for this dish is unknown; excluded for safety."
    conflicts = sorted(set(normalized_user).intersection(dish_allergens))
    if conflicts:
        return False, conflicts, f"Contains restricted allergen(s): {', '.join(conflicts)}."
    return True, [], None


def check_dish_safety(
    user_diet: str,
    user_allergens: list[str],
    veg_type: str | None,
    jain_friendly: bool | None,
    allergens_json: str | None,
) -> tuple[bool, str | None, list[str]]:
    diet_ok, diet_reason = check_diet_compliance(user_diet, veg_type, jain_friendly)
    if not diet_ok:
        return False, diet_reason, []
    allergen_ok, conflicts, allergen_reason = check_allergen_compliance(user_allergens, allergens_json)
    if not allergen_ok:
        return False, allergen_reason, conflicts
    return True, None, []
