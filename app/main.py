from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware

from app.agents.graph import run_agent_workflow
from app.schemas import ApprovalIn, ScenarioRequest, TelemetryIn
from app.simulation.scenarios import (
    DEFAULT_BASE_STATE,
    SCENARIO_PRESETS,
    run_water_scenario,
)

app = FastAPI(title="GramRaksha X Simulator API", version="0.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

# In-memory stores for the local simulator demo
_LAST_DEVICE_SEQUENCE: Dict[str, int] = {}
_TELEMETRY_LOG: List[Dict[str, Any]] = []
_AUDIT_LOG: List[Dict[str, Any]] = []


@app.get("/health")
def health() -> Dict[str, str]:
    return {"status": "ok", "project": "GramRaksha X"}


@app.get("/api/v1/scenarios/presets")
def get_presets() -> Dict[str, Any]:
    return {"presets": SCENARIO_PRESETS}


@app.post("/api/v1/scenarios/run")
def run_scenario(req: ScenarioRequest) -> Dict[str, Any]:
    preset = SCENARIO_PRESETS.get(req.scenario_id, {})
    params = {**preset, **req.model_dump()}
    result = run_water_scenario(DEFAULT_BASE_STATE, params)
    return {
        "village_id": req.village_id,
        "scenario_id": req.scenario_id,
        "data_mode": req.data_mode,
        "inputs": req.model_dump(),
        "result": result,
    }


@app.post("/api/v1/agents/analyze")
def analyze(
    village_id: str = "VILLAGE_001",
    scenario_id: str = "S01",
    data_mode: str = "synthetic",
    fault_mode: Optional[str] = None,
) -> Dict[str, Any]:
    try:
        preset = dict(SCENARIO_PRESETS.get(scenario_id, {}))
        if fault_mode == "esp32_wifi_drop":
            preset["sensor_offline"] = True
        result = dict(
            run_agent_workflow(
                village_id=village_id,
                scenario_id=scenario_id,
                scenario_params=preset,
                data_mode=data_mode,
            )
        )
        sr = result.get("scenario_result") or {}
        plan = result.get("action_plan") or {}
        prov = sr.get("provenance") or {}

        if fault_mode == "esp32_wifi_drop":
            sr["sensor_health"] = "offline"
            sr["fault_banner"] = "ESP32 Wi-Fi OFFLINE — telemetry paused; last known reading retained with OFFLINE flag."
            plan["confidence"] = "low"
        elif fault_mode == "bad_tank_reading":
            if "storage_end_m3" in prov:
                prov["storage_end_m3"]["quality_flag"] = "suspect"
            sr["fault_banner"] = "Out-of-range tank reading (-999 cm) QUARANTINED; not substituted with 0."
            plan["confidence"] = "low"
        elif fault_mode == "stale_groundwater":
            if "gw_delta_m" in prov:
                prov["gw_delta_m"]["quality_flag"] = "stale"
            sr["fault_banner"] = "Groundwater observation is STALE (>30 days); aquifer-dependent actions downgraded."
            plan["confidence"] = "low"

        # Simple threshold-only baseline for side-by-side comparison
        if sr.get("status") == "insufficient_data":
            rule_out = "Defaults missing inputs to 0 -> Reports normal/low risk (unsafe)."
        else:
            f_score = (sr.get("flood_screen") or {}).get("score", 0)
            d_score = (sr.get("drought_stress") or {}).get("score", 0)
            if f_score >= 0.7:
                rule_out = "If flood >= 0.7: Dispatch tanker & open shelter (ignores closed road & water quality)."
            elif d_score >= 0.7:
                rule_out = "If drought >= 0.7: Increase extraction (ignores aquifer depletion)."
            else:
                rule_out = "No single threshold crossed -> No action."

        result["baseline_comparison"] = {
            "rule_based": rule_out,
            "agentic": f"Cross-hazard plan ({plan.get('status', 'PENDING_HUMAN_REVIEW')}) with {len(sr.get('blocked_actions') or [])} safety-blocked action(s), provenance & human approval.",
        }

        return result
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc))


@app.post("/api/v1/telemetry")
def ingest_telemetry(payload: TelemetryIn) -> Dict[str, Any]:
    # Idempotency / replay check when sequence is provided
    if payload.sequence is not None:
        last_seq = _LAST_DEVICE_SEQUENCE.get(payload.device_id, -1)
        if payload.sequence <= last_seq:
            return {
                "accepted": False,
                "reason": "duplicate_or_stale_sequence",
                "device_id": payload.device_id,
                "sequence": payload.sequence,
            }
        _LAST_DEVICE_SEQUENCE[payload.device_id] = payload.sequence

    record = {
        **payload.model_dump(),
        "received_at": datetime.now(timezone.utc).isoformat(),
        "data_mode": "synthetic",
    }
    _TELEMETRY_LOG.append(record)
    return {
        "accepted": True,
        "device_id": payload.device_id,
        "sequence": payload.sequence,
        "data_mode": "synthetic",
    }


@app.post("/api/v1/actions/{action_id}/approval")
def approve_action(action_id: str, payload: ApprovalIn) -> Dict[str, Any]:
    event = {
        "action_id": action_id,
        "decision": payload.decision,
        "reviewer_id": payload.reviewer_id,
        "comment": payload.comment,
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }
    _AUDIT_LOG.append(event)
    return {
        "action_id": action_id,
        "decision": payload.decision,
        "status": "approved" if payload.decision == "approve" else "rejected",
        "audit_recorded": True,
    }


@app.get("/api/v1/audit")
def get_audit_log() -> Dict[str, Any]:
    return {"events": _AUDIT_LOG[-50:]}
