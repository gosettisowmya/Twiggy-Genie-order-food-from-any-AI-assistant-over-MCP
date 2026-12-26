from __future__ import annotations

import json
from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session

from app.agent import run_genie_turn, stream_genie_turn
from app.config import settings
from app.database import get_db
from app.models import ChatMessage, ChatSession, User
from app.schemas import ChatMessageOut, ChatRequest, ChatSessionOut
from app.security import get_current_user

router = APIRouter(tags=["chat"])


def _serialize_message(m: ChatMessage) -> ChatMessageOut:
    return ChatMessageOut(
        id=m.id,
        session_id=m.session_id,
        role=m.role,
        content=m.content,
        tool_trace=json.loads(m.tool_trace_json or "[]"),
        cards=json.loads(m.cards_json or "[]"),
        quick_replies=json.loads(m.quick_replies_json or "[]"),
        meta=json.loads(m.meta_json or "{}"),
        created_at=m.created_at,
    )


@router.get("/api/chat/engine")
def get_chat_engine_info():
    has_gemini = settings.gemini_configured
    return {
        "mode": "gemini" if has_gemini else "local_nlu_fallback",
        "model": settings.gemini_model if has_gemini else "deterministic-mcp-nlu-v1",
        "gemini_configured": has_gemini,
        "warning": (
            None
            if has_gemini
            else "GEMINI_API_KEY is not set on the backend. Using local_nlu_fallback mode with the exact same 8 MCP tools."
        ),
        "mcp_endpoint": "/mcp",
    }


@router.get("/api/chat/sessions", response_model=list[ChatSessionOut])
def list_sessions(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    rows = (
        db.query(ChatSession)
        .filter(ChatSession.user_id == user.id)
        .order_by(ChatSession.updated_at.desc())
        .all()
    )
    return [
        ChatSessionOut(id=r.id, title=r.title, created_at=r.created_at, updated_at=r.updated_at)
        for r in rows
    ]


@router.get("/api/chat/sessions/{session_id}/messages", response_model=list[ChatMessageOut])
def get_session_messages(
    session_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    sess = db.query(ChatSession).filter(ChatSession.id == session_id, ChatSession.user_id == user.id).first()
    if not sess:
        raise HTTPException(status_code=404, detail="Chat session not found.")
    msgs = (
        db.query(ChatMessage)
        .filter(ChatMessage.session_id == sess.id, ChatMessage.user_id == user.id)
        .order_by(ChatMessage.created_at.asc())
        .all()
    )
    return [_serialize_message(m) for m in msgs]


@router.delete("/api/chat/sessions/{session_id}")
def delete_session(
    session_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    sess = db.query(ChatSession).filter(ChatSession.id == session_id, ChatSession.user_id == user.id).first()
    if not sess:
        raise HTTPException(status_code=404, detail="Chat session not found.")
    db.delete(sess)
    db.commit()
    return {"ok": True}


@router.post("/api/chat")
def chat_sync(
    payload: ChatRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return run_genie_turn(db, user, payload.message, session_id=payload.session_id)


@router.post("/api/chat/stream")
async def chat_stream(
    payload: ChatRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return StreamingResponse(
        stream_genie_turn(db, user, payload.message, session_id=payload.session_id),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )
