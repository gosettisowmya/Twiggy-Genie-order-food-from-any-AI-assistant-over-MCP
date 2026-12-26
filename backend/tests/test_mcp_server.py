from __future__ import annotations

import json

EXPECTED_TOOLS = {
    "search_restaurants",
    "get_menu",
    "add_to_cart",
    "view_cart",
    "preview_order",
    "place_order",
    "track_order",
    "cancel_order",
}


def _mcp_rpc(client, headers, method: str, params: dict | None = None, req_id: int = 1):
    payload = {"jsonrpc": "2.0", "id": req_id, "method": method}
    if params is not None:
        payload["params"] = params
    req_headers = {
        **headers,
        "Content-Type": "application/json",
        "Accept": "application/json, text/event-stream",
    }
    resp = client.post("/mcp", headers=req_headers, json=payload, follow_redirects=False)
    return resp


def test_mcp_requires_bearer_auth(client):
    r_no_auth = client.post(
        "/mcp/",
        headers={"Content-Type": "application/json", "Accept": "application/json, text/event-stream"},
        json={"jsonrpc": "2.0", "id": 1, "method": "tools/list"},
    )
    assert r_no_auth.status_code == 401

    r_bad = client.post(
        "/mcp/",
        headers={
            "Authorization": "Bearer totally-invalid-token",
            "Content-Type": "application/json",
            "Accept": "application/json, text/event-stream",
        },
        json={"jsonrpc": "2.0", "id": 1, "method": "tools/list"},
    )
    assert r_bad.status_code == 401


def test_mcp_tools_list_and_full_order_flow(client, make_eval_headers):
    headers, _ = make_eval_headers(diet="veg", allergens=["peanut"], city="Bengaluru", budget=500)

    init_r = _mcp_rpc(
        client,
        headers,
        "initialize",
        {
            "protocolVersion": "2025-03-26",
            "capabilities": {},
            "clientInfo": {"name": "pytest-mcp-client", "version": "1.0.0"},
        },
    )
    assert init_r.status_code == 200, init_r.text

    list_r = _mcp_rpc(client, headers, "tools/list", {}, req_id=2)
    assert list_r.status_code == 200, list_r.text
    tools = list_r.json()["result"]["tools"]
    tool_names = {t["name"] for t in tools}
    assert tool_names == EXPECTED_TOOLS

    # Call get_menu on R001
    gm = _mcp_rpc(client, headers, "tools/call", {"name": "get_menu", "arguments": {"restaurant_id": "R001"}}, req_id=3)
    assert gm.status_code == 200, gm.text
    gm_data = json.loads(gm.json()["result"]["content"][0]["text"])
    assert gm_data["restaurant"]["id"] == "R001"
    assert gm_data["returned_count"] > 0

    # Call add_to_cart with D0001
    ac = _mcp_rpc(client, headers, "tools/call", {"name": "add_to_cart", "arguments": {"dish_id": "D0001", "quantity": 1}}, req_id=4)
    assert ac.status_code == 200, ac.text
    ac_data = json.loads(ac.json()["result"]["content"][0]["text"])
    assert ac_data["ok"] is True

    # Call view_cart
    vc = _mcp_rpc(client, headers, "tools/call", {"name": "view_cart", "arguments": {}}, req_id=5)
    assert vc.status_code == 200
    vc_data = json.loads(vc.json()["result"]["content"][0]["text"])
    assert vc_data["cart"]["item_count"] == 1

    # Call preview_order
    po = _mcp_rpc(client, headers, "tools/call", {"name": "preview_order", "arguments": {}}, req_id=6)
    assert po.status_code == 200
    po_data = json.loads(po.json()["result"]["content"][0]["text"])
    conf_id = po_data["confirmation_id"]
    assert conf_id.startswith("TWG-")

    # Call place_order with confirmation_id
    pl = _mcp_rpc(client, headers, "tools/call", {"name": "place_order", "arguments": {"confirmation_id": conf_id}}, req_id=7)
    assert pl.status_code == 200
    pl_data = json.loads(pl.json()["result"]["content"][0]["text"])
    assert pl_data["ok"] is True
    oid = pl_data["order"]["order_id"]

    # Call track_order
    tr = _mcp_rpc(client, headers, "tools/call", {"name": "track_order", "arguments": {"order_id": oid}}, req_id=8)
    assert tr.status_code == 200
    tr_data = json.loads(tr.json()["result"]["content"][0]["text"])
    assert tr_data["order"]["status"] == "PLACED"

    # Call cancel_order
    cn = _mcp_rpc(client, headers, "tools/call", {"name": "cancel_order", "arguments": {"order_id": oid, "reason": "MCP test"}}, req_id=9)
    assert cn.status_code == 200
    cn_data = json.loads(cn.json()["result"]["content"][0]["text"])
    assert cn_data["order"]["status"] == "CANCELLED"
