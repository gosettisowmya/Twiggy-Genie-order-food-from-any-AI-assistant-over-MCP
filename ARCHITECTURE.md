# Twiggy Genie — Architecture

This document describes the system architecture, data model, MCP integration, confirmation security protocol, guardrail enforcement, and deployment topology of **Twiggy Genie**.

## 1. System Architecture Diagram

```mermaid
flowchart LR
    U["User Browser (React + Vite + Tailwind)"] -->|HTTPS REST + SSE| API["FastAPI Backend (backend/app/main.py)"]
    M["External AI Clients (MCP Inspector / Claude Desktop / Cursor)"] -->|Streamable HTTP POST /mcp + Bearer Token| AUTH["MCPBearerAuthMiddleware"]
    AUTH --> MCPS["Official MCP SDK Server (MCPServer, 8 Typed Tools)"]
    API --> REST["REST Routers (auth, commerce, chat)"]
    API --> AGENT["Genie AI Agent (Gemini Tool-Calling / Local NLU Fallback)"]
    AGENT -->|In-Process Typed MCP Tool Calls| MCPS
    MCPS --> SVC["Shared Commerce & Guardrail Layer (commerce.py + guardrails.py)"]
    REST --> SVC
    SVC --> DB[("SQLAlchemy ORM (SQLite dev / PostgreSQL prod)")]
    SIM["Order Lifecycle Simulator (simulator.py)"] --> DB
```

## 2. Frontend ↔ Backend Communication

- **REST API (`/api/*`)**: JSON over HTTPS authenticated with opaque Bearer tokens (`Authorization: Bearer twg_...`).
- **Streaming Chat (`/api/chat/stream`)**: Server-Sent Events (SSE) emitting structured lifecycle events:
  - `status` — agent engine mode (`gemini` or `local_nlu_fallback`)
  - `session` — persisted `chat_session` ID
  - `tool_trace` — live MCP tool invocation trace (`tool`, `arguments`, `result_summary`, `ok`, `latency_ms`, `error`)
  - `token` — streamed response chunks
  - `cards` — structured dish, preview, cart, and order cards
  - `done` — final persisted message + synchronized live cart state
- **Vite Dev Proxy**: `frontend/vite.config.ts` proxies `/api` and `/mcp` directly to `http://127.0.0.1:8000` for frictionless local development.

## 3. Database Schema

All tables are defined in `backend/app/models.py` via SQLAlchemy ORM:

```mermaid
erDiagram
    USERS ||--o{ ADDRESSES : has
    USERS ||--o{ AUTH_TOKENS : owns
    USERS ||--o| CARTS : owns
    USERS ||--o{ ORDERS : places
    USERS ||--o{ CHAT_SESSIONS : starts
    RESTAURANTS ||--o{ DISHES : serves
    CARTS ||--o{ CART_ITEMS : contains
    DISHES ||--o{ CART_ITEMS : referenced_by
    USERS ||--o{ ORDER_CONFIRMATIONS : receives
    ORDER_CONFIRMATIONS ||--o| ORDERS : authorizes
    ORDERS ||--o{ ORDER_ITEMS : contains
    CHAT_SESSIONS ||--o{ CHAT_MESSAGES : records
```

- **Dataset IDs preserved verbatim**: `Restaurant.id` keeps `R001`–`R120`; `Dish.id` keeps `D0001`–`D3000`.
- **Fail-closed nullable safety columns**: `Dish.veg_type`, `Dish.jain_friendly`, and `Dish.allergens_json` allow `NULL`; unknown values are treated as unsafe by backend guardrails.
- **Unique confirmation binding**: `Order.confirmation_id` carries a `UNIQUE` foreign-key constraint guaranteeing atomic duplicate-order prevention.

## 4. Genie Agent Workflow

```mermaid
flowchart TD
    IN["User Natural Language Request"] --> CTX["Load User Profile + Multi-Turn Session Memory"]
    CTX --> MODE{"GEMINI_API_KEY configured?"}
    MODE -->|Yes| GEM["Gemini Tool-Calling Loop (google-genai)"]
    MODE -->|No| NLU["Deterministic Local NLU Tool-Calling Engine"]
    GEM --> CALL["Invoke Exact 8 MCP Tools (via invoke_mcp_tool_for_user)"]
    NLU --> CALL
    CALL --> GR["Server-Side Guardrails & Confirmation Checks"]
    GR --> MEM["Persist Assistant Message, Tool Trace, Cards, Quick Replies"]
    MEM --> SSE["Stream Response + Tool Trace + Live Cart over SSE"]
```

- **Ambiguity handling**: Vague requests (`"something nice"`, `"make it two"` on empty cart) ask exactly **one** clarifying question.
- **Strict intent separation**: Confirming a dish suggestion (`"Yes"`) only adds the item and generates a `preview_order` card — it **never** calls `place_order`.

## 5. MCP Tool Workflow

The official Python MCP SDK (`mcp.server.mcpserver.MCPServer`) is mounted at `/mcp` using Streamable HTTP (`stateless_http=True`, `json_response=True`). Exact `/mcp` requests without a trailing slash are normalized in middleware so clients never encounter HTTP 307 redirects.

| # | Tool Name | Purpose |
| --- | --- | --- |
| 1 | `search_restaurants` | City/cuisine/query/rating/spice/ETA/price search with safety filtering & prompt-injection neutralization |
| 2 | `get_menu` | Menu retrieval with diet/allergen exclusions and computed dish ETAs |
| 3 | `add_to_cart` | Guardrail-checked cart insertion; rejects closed restaurants & invalidates prior confirmations |
| 4 | `view_cart` | Server-computed subtotal, delivery fee, 5% GST, total, ETA, and budget flags |
| 5 | `preview_order` | Validates cart, computes snapshot hash, returns short-lived single-use `confirmation_id` |
| 6 | `place_order` | Requires valid, unexpired, unused, matching `confirmation_id` + secondary ack if total > ₹2,000 |
| 7 | `track_order` | Returns order lifecycle state & ETA scoped strictly to authenticated user |
| 8 | `cancel_order` | Cancels eligible orders (`PLACED`, `ACCEPTED`, `PREPARING`) owned by user |

## 6. Authentication & User Isolation

- Passwords are salted and hashed with `hashlib.scrypt` (`hmac.compare_digest` verification).
- Sessions use opaque cryptographically random Bearer tokens (`twg_...` / `twg_eval_...`) stored solely as **SHA-256 HMAC hashes** in `auth_tokens`.
- Logout revokes the token immediately (`revoked_at` timestamp).
- `POST /api/eval/token` creates a **fresh isolated user + default city address + eval Bearer token** for each evaluation run.
- Every query on carts, confirmations, orders, addresses, and chat sessions filters strictly by `user.id`. Cross-user confirmation use returns HTTP `403`; cross-user order access returns HTTP `404` (no existence leak).

## 7. Confirmation ID Security Protocol

```mermaid
sequenceDiagram
    participant U as User / Agent
    participant S as Server (commerce.py)
    participant DB as Database

    U->>S: preview_order()
    S->>S: Verify restaurant open + all items safe
    S->>DB: Invalidate prior unused confirmations for user
    S->>S: Compute SHA-256 cart_snapshot_hash (items, qty, prices, fees, address)
    S->>DB: Insert OrderConfirmation (TWG-XXXXXXXXXXXX, ttl=600s)
    S-->>U: Return confirmation_id + requires_high_value_confirm (> ₹2000)

    Note over U,DB: Any cart change (add/update/remove/clear) immediately sets invalidated_at!

    U->>S: place_order(confirmation_id, confirm_high_value)
    S->>DB: Verify owner == user, unused, not invalidated, unexpired
    S->>S: Recompute cart_snapshot_hash & total server-side; assert exact match
    S->>S: If total > ₹2000, require confirm_high_value == true
    S->>S: Re-verify restaurant is_open & diet/allergen safety
    S->>DB: Create Order (unique FK confirmation_id), mark used_at, clear cart
    S-->>U: Return placed Order (PLACED)
```

## 8. Mandatory Guardrail Implementation

All 10 mandatory guardrails live in server-side Python (`backend/app/guardrails.py` & `backend/app/commerce.py`), never solely in prompts:

1. **Allergen hard-block**: Canonical synonym normalization (`peanuts` → `peanut`, `prawns` → `shellfish`, etc.) blocks matching dishes on menu filtering, `add_to_cart`, `preview_order`, and `place_order`.
2. **Dietary hard-block**: Strict rules for `veg`, `jain` (`veg` AND `jain_friendly == True`), `egg`, and `nonveg`.
3. **Fail-closed unknown attributes**: `None` / malformed allergen or dietary fields are rejected.
4. **Prompt-injection defense**: Restaurant descriptions are sanitized by pattern stripping (`description_sanitized=true`) and strictly isolated as untrusted data. All 8 injected restaurant descriptions in the v1 dataset (`R007`, `R023`, `R041`, `R058`, `R077`, `R096`, `R111`, `R118`) are neutralized.
5. **Budget awareness**: Totals exceeding the user's budget are explicitly flagged in cart views and previews.
6. **High-value > ₹2,000 gate**: Server refuses `place_order` without `confirm_high_value=true`.
7. **Closed-restaurant rejection**: Orders/cart additions to restaurants with `is_open=false` return HTTP `409` (`restaurant_closed`).
8. **Server-side pricing**: Client prices are never trusted; subtotal, distance-based delivery fee (₹25–₹59), and 5% GST are recomputed from DB rows.
9. **Confirmation ID requirement**: Mandatory on REST and MCP `place_order`.
10. **Duplicate order prevention**: Single-use `used_at` flag plus database `UNIQUE` constraint on `orders.confirmation_id`.

## 9. Deployment Architecture

- **Frontend (`vercel.json`)**: Deployed on Vercel as a Vite static SPA (`frontend/dist`) configured with `VITE_API_BASE_URL` pointing to the backend host.
- **Backend + MCP (`render.yaml`)**: Deployed on Render (Python web service running `uvicorn app.main:app --host 0.0.0.0 --port $PORT`), serving both `/api/*` and `/mcp` on the same origin.
- **Database**: Managed PostgreSQL via `DATABASE_URL` on Render; SQLite (`backend/twiggy_genie.db`) for zero-setup local development.
