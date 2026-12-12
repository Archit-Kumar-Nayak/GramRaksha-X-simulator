from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_health():
    res = client.get("/health")
    assert res.status_code == 200
    assert res.json()["status"] == "ok"


def test_run_scenario_endpoint():
    res = client.post(
        "/api/v1/scenarios/run",
        json={"village_id": "VILLAGE_001", "scenario_id": "S02", "rainfall_multiplier": 2.5},
    )
    assert res.status_code == 200
    body = res.json()
    assert body["result"]["status"] == "completed"
    assert body["result"]["flood_screen"]["score"] > 0.5


def test_agent_analyze_and_approval_flow():
    res = client.post("/api/v1/agents/analyze?village_id=VILLAGE_001&scenario_id=S06")
    assert res.status_code == 200
    body = res.json()
    assert body["approval_status"] == "PENDING_HUMAN_REVIEW"
    action_id = body["action_plan"]["action_id"]

    app_res = client.post(
        f"/api/v1/actions/{action_id}/approval",
        json={"decision": "approve", "reviewer_id": "op_01", "comment": "Verified"},
    )
    assert app_res.status_code == 200
    assert app_res.json()["audit_recorded"] is True


def test_telemetry_idempotency():
    payload = {
        "device_id": "GRX_NODE_TEST",
        "tank_distance_cm": 45.2,
        "soil_adc_raw": 1800,
        "rain_tips": 2,
        "sequence": 1,
    }
    first = client.post("/api/v1/telemetry", json=payload)
    assert first.status_code == 200
    assert first.json()["accepted"] is True

    replay = client.post("/api/v1/telemetry", json=payload)
    assert replay.status_code == 200
    assert replay.json()["accepted"] is False
    assert replay.json()["reason"] == "duplicate_or_stale_sequence"
