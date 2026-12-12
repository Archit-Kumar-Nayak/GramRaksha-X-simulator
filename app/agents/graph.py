import uuid
from datetime import datetime, timezone
from typing import Any, Dict, List, TypedDict

from app.simulation.scenarios import DEFAULT_BASE_STATE, run_water_scenario


class GramState(TypedDict, total=False):
    village_id: str
    scenario_id: str
    data_mode: str
    input_snapshot_id: str
    scenario_result: Dict[str, Any]
    flood: Dict[str, Any]
    drought: Dict[str, Any]
    groundwater: Dict[str, Any]
    vulnerability: Dict[str, Any]
    resources: Dict[str, Any]
    action_plan: Dict[str, Any]
    errors: List[str]
    approval_status: str


def _flood_node(state: GramState) -> Dict[str, Any]:
    res = state["scenario_result"]
    if res.get("status") == "insufficient_data":
        return {"status": "insufficient_data", "evidence": ["missing_or_stale_input"]}
    fs = res["flood_screen"]
    return {
        "status": "completed",
        "score": fs["score"],
        "category": fs["category"],
        "evidence": ["rainfall_mm", "terrain_score", "drainage_score"],
        "data_mode": state["data_mode"],
    }


def _drought_node(state: GramState) -> Dict[str, Any]:
    res = state["scenario_result"]
    if res.get("status") == "insufficient_data":
        return {"status": "insufficient_data", "evidence": ["missing_or_stale_input"]}
    ds = res["drought_stress"]
    return {
        "status": "completed",
        "score": ds["score"],
        "category": ds["category"],
        "evidence": ["rainfall_deficit", "soil_moisture_deficit", "supply_gap"],
    }


def _groundwater_node(state: GramState) -> Dict[str, Any]:
    res = state["scenario_result"]
    if res.get("status") == "insufficient_data":
        return {"status": "insufficient_data", "evidence": ["missing_or_stale_input"]}
    delta = res["gw_delta_m"]
    trend = "declining" if delta > 0.5 else "stable"
    return {
        "status": "completed",
        "gw_delta_m": delta,
        "trend": trend,
        "evidence": ["well_observations_m_bgl"],
    }


def _vulnerability_node(state: GramState) -> Dict[str, Any]:
    res = state["scenario_result"]
    if res.get("status") == "insufficient_data":
        return {"status": "insufficient_data", "evidence": ["missing_or_stale_input"]}
    road_closed = res.get("road_closed", False)
    shelter_cap = res.get("shelter_capacity", 100)
    return {
        "status": "completed",
        "road_closed": road_closed,
        "shelter_capacity": shelter_cap,
        "constraint_flag": road_closed or shelter_cap < 50,
        "evidence": ["village_asset_inventory"],
    }


def _resource_node(state: GramState) -> Dict[str, Any]:
    res = state["scenario_result"]
    if res.get("status") == "insufficient_data":
        return {"status": "insufficient_data", "evidence": ["missing_or_stale_input"]}
    gap = res.get("supply_gap_m3", 0.0)
    feasible = not res.get("road_closed", False)
    return {
        "status": "completed",
        "supply_gap_m3": gap,
        "storage_end_m3": res.get("storage_end_m3", 0.0),
        "feasible_route": feasible,
        "evidence": ["water_balance", "road_access"],
    }


def _planner_node(state: GramState) -> Dict[str, Any]:
    res = state["scenario_result"]
    actions: List[str] = []
    blocked: List[str] = []

    if res.get("status") == "insufficient_data":
        actions.append("Request manual field verification; data is missing or stale.")
    else:
        if state["flood"].get("category") in ("moderate_screening", "high_screening"):
            actions.append("Review local drainage clearance and low-lying asset preparedness.")
        if state["drought"].get("category") in ("moderate", "high"):
            actions.append("Prioritize essential household water allocation and conservation.")
        if state["groundwater"].get("trend") == "declining":
            actions.append("Flag declining groundwater table; evaluate recharge options.")
        if state["vulnerability"].get("road_closed"):
            blocked.append("Primary road closed: standard tanker/evacuation route blocked.")
            actions.append("Use alternate route or local storage buffer pending road clearance.")
        if not actions:
            actions.append("Maintain routine monitoring; no elevated risk detected.")

    return {
        "action_id": f"ACT-{uuid.uuid4().hex[:8].upper()}",
        "status": "PENDING_HUMAN_REVIEW",
        "evidence": ["flood", "drought", "groundwater", "vulnerability", "resources"],
        "actions": actions,
        "blocked_constraints": blocked,
        "safety_note": "Advisory only. Requires human approval; no autonomous actuation.",
    }


def run_agent_workflow(
    village_id: str,
    scenario_id: str = "S01",
    scenario_params: Dict[str, Any] | None = None,
    data_mode: str = "synthetic",
) -> GramState:
    """Execute the bounded sequential multi-agent workflow."""
    params = dict(scenario_params or {})
    params["data_mode"] = data_mode
    scenario_result = run_water_scenario(DEFAULT_BASE_STATE, params)

    state: GramState = {
        "village_id": village_id,
        "scenario_id": scenario_id,
        "data_mode": data_mode,
        "input_snapshot_id": f"SNAP-{datetime.now(timezone.utc).strftime('%Y%m%d%H%M%S')}",
        "scenario_result": scenario_result,
        "errors": [],
        "approval_status": "PENDING_HUMAN_REVIEW",
    }

    state["flood"] = _flood_node(state)
    state["drought"] = _drought_node(state)
    state["groundwater"] = _groundwater_node(state)
    state["vulnerability"] = _vulnerability_node(state)
    state["resources"] = _resource_node(state)
    state["action_plan"] = _planner_node(state)
    return state
