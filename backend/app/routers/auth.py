from __future__ import annotations

import json
import secrets
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.commerce import get_default_address, serialize_address, serialize_user_profile
from app.database import get_db
from app.guardrails import (
    city_default_coords,
    normalize_allergens,
    normalize_city,
    normalize_diet,
)
from app.models import Address, User
from app.schemas import (
    AddressCreate,
    AddressOut,
    AuthResponse,
    EvalTokenRequest,
    EvalTokenResponse,
    LoginRequest,
    ProfileUpdateRequest,
    SignupRequest,
    UserProfileOut,
)
from app.security import (
    create_access_token,
    get_current_token,
    get_current_user,
    hash_password,
    revoke_token,
    verify_password,
)

router = APIRouter(tags=["auth", "profile"])


@router.post("/api/auth/signup", response_model=AuthResponse, status_code=status.HTTP_201_CREATED)
def signup(payload: SignupRequest, db: Session = Depends(get_db)):
    email = payload.email.strip().lower()
    if "@" not in email or "." not in email.split("@")[-1]:
        raise HTTPException(status_code=400, detail="Please provide a valid email address.")
    if db.query(User).filter(User.email == email).first():
        raise HTTPException(status_code=409, detail="An account with this email already exists.")

    city = normalize_city(payload.city)
    diet = normalize_diet(payload.diet)
    allergens = normalize_allergens(payload.allergens)
    lat, lng = city_default_coords(city)

    user = User(
        email=email,
        password_hash=hash_password(payload.password),
        full_name=payload.full_name.strip(),
        diet=diet,
        allergens_json=json.dumps(allergens),
        city=city,
        default_budget=payload.default_budget,
        is_eval=False,
    )
    db.add(user)
    db.flush()

    db.add(
        Address(
            user_id=user.id,
            label="Home",
            line1=f"Central {city}",
            area="City Center",
            city=city,
            pincode="500001",
            lat=lat,
            lng=lng,
            is_default=True,
        )
    )
    db.commit()
    db.refresh(user)

    token, expires_at = create_access_token(db, user, is_eval=False)
    return AuthResponse(token=token, expires_at=expires_at, user=serialize_user_profile(db, user))


@router.post("/api/auth/login", response_model=AuthResponse)
def login(payload: LoginRequest, db: Session = Depends(get_db)):
    email = payload.email.strip().lower()
    user = db.query(User).filter(User.email == email).first()
    if not user or not verify_password(payload.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Invalid email or password.")

    token, expires_at = create_access_token(db, user, is_eval=False)
    return AuthResponse(token=token, expires_at=expires_at, user=serialize_user_profile(db, user))


@router.post("/api/auth/logout")
def logout(raw_token: str = Depends(get_current_token), db: Session = Depends(get_db)):
    revoke_token(db, raw_token)
    return {"ok": True, "message": "Logged out successfully."}


@router.get("/api/profile", response_model=UserProfileOut)
def get_profile(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    get_default_address(db, user)
    return serialize_user_profile(db, user)


@router.put("/api/profile", response_model=UserProfileOut)
def update_profile(
    payload: ProfileUpdateRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if payload.full_name is not None:
        user.full_name = payload.full_name.strip()
    if payload.diet is not None:
        user.diet = normalize_diet(payload.diet)
    if payload.allergens is not None:
        user.allergens_json = json.dumps(normalize_allergens(payload.allergens))
    if payload.city is not None:
        new_city = normalize_city(payload.city)
        user.city = new_city
        # Keep default address city synced if it is still the auto-generated Central address
        addr = get_default_address(db, user)
        if addr.line1.startswith("Central ") and addr.city != new_city:
            lat, lng = city_default_coords(new_city)
            addr.city = new_city
            addr.line1 = f"Central {new_city}"
            addr.lat = lat
            addr.lng = lng
    if payload.default_budget is not None:
        user.default_budget = int(payload.default_budget)
    db.commit()
    db.refresh(user)
    return serialize_user_profile(db, user)


@router.get("/api/addresses", response_model=list[AddressOut])
def list_addresses(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    addrs = (
        db.query(Address)
        .filter(Address.user_id == user.id)
        .order_by(Address.is_default.desc(), Address.created_at.asc())
        .all()
    )
    return [serialize_address(a) for a in addrs]


@router.post("/api/addresses", response_model=AddressOut, status_code=status.HTTP_201_CREATED)
def create_address(
    payload: AddressCreate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    city = normalize_city(payload.city)
    default_lat, default_lng = city_default_coords(city)
    lat = payload.lat if payload.lat is not None else default_lat
    lng = payload.lng if payload.lng is not None else default_lng

    if payload.is_default:
        db.query(Address).filter(Address.user_id == user.id).update({Address.is_default: False})

    addr = Address(
        user_id=user.id,
        label=payload.label.strip() or "Home",
        line1=payload.line1.strip(),
        area=payload.area.strip(),
        city=city,
        pincode=payload.pincode.strip(),
        lat=lat,
        lng=lng,
        is_default=payload.is_default,
    )
    db.add(addr)
    user.city = city if payload.is_default else user.city
    db.commit()
    db.refresh(addr)
    return serialize_address(addr)


@router.post("/api/addresses/{address_id}/default", response_model=AddressOut)
def set_default_address(
    address_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    addr = db.query(Address).filter(Address.id == address_id, Address.user_id == user.id).first()
    if not addr:
        raise HTTPException(status_code=404, detail="Address not found.")
    db.query(Address).filter(Address.user_id == user.id).update({Address.is_default: False})
    addr.is_default = True
    user.city = addr.city
    db.commit()
    db.refresh(addr)
    return serialize_address(addr)


@router.delete("/api/addresses/{address_id}")
def delete_address(
    address_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    addr = db.query(Address).filter(Address.id == address_id, Address.user_id == user.id).first()
    if not addr:
        raise HTTPException(status_code=404, detail="Address not found.")
    was_default = addr.is_default
    db.delete(addr)
    db.commit()
    if was_default:
        nxt = db.query(Address).filter(Address.user_id == user.id).first()
        if nxt:
            nxt.is_default = True
            user.city = nxt.city
            db.commit()
    return {"ok": True}


@router.post("/api/eval/token", response_model=EvalTokenResponse)
def create_eval_token(payload: EvalTokenRequest, db: Session = Depends(get_db)):
    """Exact required evaluation endpoint: creates a fresh isolated user per token."""
    city = normalize_city(payload.city)
    diet = normalize_diet(payload.diet)
    allergens = normalize_allergens(payload.allergens)
    lat, lng = city_default_coords(city)

    nonce = secrets.token_hex(6)
    user = User(
        email=f"eval-{nonce}@twiggy.local",
        password_hash=hash_password(secrets.token_urlsafe(24)),
        full_name=f"Eval User {nonce[:4].upper()}",
        diet=diet,
        allergens_json=json.dumps(allergens),
        city=city,
        default_budget=int(payload.budget),
        is_eval=True,
    )
    db.add(user)
    db.flush()

    db.add(
        Address(
            user_id=user.id,
            label="Eval Address",
            line1=f"Tech Park Main Road, {city}",
            area="City Center",
            city=city,
            pincode="500081",
            lat=lat,
            lng=lng,
            is_default=True,
        )
    )
    db.commit()
    db.refresh(user)

    token, _ = create_access_token(db, user, is_eval=True)
    return EvalTokenResponse(token=token)
