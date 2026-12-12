from typing import Any, Dict

from app.models.drought import water_stress_score
from app.models.flood_screen import flood_screen
from app.models.rainfall import groundwater_depth_change, simple_water_balance

DEFAULT_BASE_STATE: Dict[str, Any] = {
    "rainfall_mm": 80.0,
    "baseline_rainfall_mm": 80.0,
    "demand_m3": 120.0,
    "extraction_m3": 25.0,
    "storage_m3": 250.0,
    "inflow_m3": 50.0,
    "losses_m3": 5.0,
    "previous_gw_m_bgl": 10.0,
    "current_gw_m_bgl": 10.2,
    "terrain_score": 0.45,
    "drainage_score": 0.40,
    "exposure_score": 0.50,
    "soil_moisture_deficit": 0.25,
    "shelter_capacity": 100,
}

SCENARIO_PRESETS: Dict[str, Dict[str, Any]] = {
    "S01": {
        "name": "Normal seasonal conditions",
        "rainfall_multiplier": 1.0,
        "demand_multiplier": 1.0,
        "extraction_multiplier": 1.0,
        "storage_change_m3": 0.0,
        "road_closed": False,
        "missing_or_stale": False,
        "sensor_offline": False,
    },
    "S02": {
        "name": "Heavy rainfall pulse",
        "rainfall_multiplier": 2.8,
        "demand_multiplier": 1.0,
        "extraction_multiplier": 0.8,
        "storage_change_m3": 0.0,
        "road_closed": False,
        "missing_or_stale": False,
        "sensor_offline": False,
    },
    "S03": {
        "name": "Three-month rainfall deficit",
        "rainfall_multiplier": 0.25,
        "demand_multiplier": 1.25,
        "extraction_multiplier": 1.4,
        "storage_change_m3": -60.0,
        "road_closed": False,
        "missing_or_stale": False,
        "sensor_offline": False,
    },
    "S04": {
        "name": "Groundwater depth decline",
        "rainfall_multiplier": 0.6,
        "demand_multiplier": 1.1,
        "extraction_multiplier": 1.8,
        "storage_change_m3": -30.0,
        "gw_delta_override_m": 2.5,
        "road_closed": False,
        "missing_or_stale": False,
        "sensor_offline": False,
    },
    "S05": {
        "name": "Combined stress (heavy rain + low storage + GW stress)",
        "rainfall_multiplier": 2.6,
        "demand_multiplier": 1.2,
        "extraction_multiplier": 1.5,
        "storage_change_m3": -180.0,
        "gw_delta_override_m": 1.8,
        "road_closed": False,
        "missing_or_stale": False,
        "sensor_offline": False,
    },
    "S06": {
        "name": "Road closed and shelter capacity reduced",
        "rainfall_multiplier": 2.2,
        "demand_multiplier": 1.1,
        "extraction_multiplier": 1.0,
        "storage_change_m3": 0.0,
        "road_closed": True,
        "shelter_capacity_override": 25,
        "missing_or_stale": False,
        "sensor_offline": False,
    },
    "S07": {
        "name": "Missing or stale data",
        "rainfall_multiplier": 1.0,
        "demand_multiplier": 1.0,
        "extraction_multiplier": 1.0,
        "storage_change_m3": 0.0,
        "road_closed": False,
        "missing_or_stale": True,
        "sensor_offline": False,
    },
    "S08": {
        "name": "Sensor dropout / repeated packet",
        "rainfall_multiplier": 1.0,
        "demand_multiplier": 1.0,
        "extraction_multiplier": 1.0,
        "storage_change_m3": 0.0,
        "road_closed": False,
        "missing_or_stale": False,
        "sensor_offline": True,
    },
    "S09": {
        "name": "Monsoon Burst + Depleted Aquifer",
        "rainfall_multiplier": 3.0,
        "demand_multiplier": 1.25,
        "extraction_multiplier": 1.6,
        "storage_change_m3": -190.0,
        "gw_delta_override_m": 2.2,
        "road_closed": True,
        "shelter_capacity_override": 35,
        "water_quality_untested": True,
        "missing_or_stale": False,
        "sensor_offline": False,
    },
}


def run_water_scenario(base: Dict[str, Any], request: Dict[str, Any]) -> Dict[str, Any]:
    """Run a deterministic what-if water-balance, flood, and drought scenario."""
    if request.get("missing_or_stale"):
        return {
            "status": "insufficient_data",
            "reason": "Required rainfall or groundwater observation is missing or stale.",
            "data_mode": request.get("data_mode", "synthetic"),
            "uncertainty": "high",
        }

    rainfall = base["rainfall_mm"] * request.get("rainfall_multiplier", 1.0)
    demand = base["demand_m3"] * request.get("demand_multiplier", 1.0)
    extraction = base["extraction_m3"] * request.get("extraction_multiplier", 1.0)
    storage = max(0.0, base["storage_m3"] + request.get("storage_change_m3", 0.0))

    # Simplified inflow conversion for demonstration only.
    inflow = base["inflow_m3"] * request.get("rainfall_multiplier", 1.0)

    next_storage = simple_water_balance(
        storage_m3=storage,
        inflow_m3=inflow,
        outflow_m3=demand + extraction,
        losses_m3=base.get("losses_m3", 0.0),
    )

    supply_gap_m3 = max(0.0, demand - (storage + inflow))
    rainfall_score = min(1.0, rainfall / 250.0)
    flood = flood_screen(
        rainfall_score=rainfall_score,
        terrain_score=base.get("terrain_score", 0.45),
        drainage_score=base.get("drainage_score", 0.40),
        exposure_score=base.get("exposure_score", 0.50),
    )

    rainfall_deficit = max(0.0, min(1.0, 1.0 - (rainfall / max(1.0, base["baseline_rainfall_mm"]))))
    gw_delta = request.get(
        "gw_delta_override_m",
        groundwater_depth_change(base["previous_gw_m_bgl"], base["current_gw_m_bgl"]),
    )
    gw_stress = max(0.0, min(1.0, gw_delta / 3.0))
    supply_gap_norm = min(1.0, supply_gap_m3 / max(1.0, demand))

    drought = water_stress_score(
        rainfall_deficit=rainfall_deficit,
        soil_moisture_deficit=base.get("soil_moisture_deficit", 0.25),
        groundwater_stress=gw_stress,
        supply_gap=supply_gap_norm,
    )

    blocked_actions = []
    if request.get("water_quality_untested") or flood["score"] >= 0.70:
        blocked_actions.append({
            "action": "Mark floodwater as potable supply",
            "reason": "Water quality untested; potability cannot be inferred from volume or floodwater.",
            "constraint": "WATER_QUALITY_SAFETY",
        })
    if request.get("road_closed"):
        blocked_actions.append({
            "action": "Dispatch tanker via primary village road",
            "reason": "Primary road is marked closed; route requires physical verification.",
            "constraint": "ROAD_ACCESS_CONSTRAINT",
        })

    data_mode = request.get("data_mode", "synthetic")
    observed_ts = "2026-12-12T16:30:00Z"
    provenance = {
        "rainfall_mm": {
            "source": "Synthetic Monsoon Generator (CHIRPS-aligned)",
            "unit": "mm",
            "observed_at": observed_ts,
            "quality_flag": "valid",
            "data_mode": data_mode,
        },
        "storage_end_m3": {
            "source": "Simulated Tank Balance",
            "unit": "m3",
            "observed_at": observed_ts,
            "quality_flag": "valid",
            "data_mode": data_mode,
        },
        "gw_delta_m": {
            "source": "Simulated CGWB Well",
            "unit": "m bgl",
            "observed_at": observed_ts,
            "quality_flag": "valid",
            "data_mode": data_mode,
        },
        "supply_gap_m3": {
            "source": "Deterministic Water Balance",
            "unit": "m3",
            "observed_at": observed_ts,
            "quality_flag": "valid",
            "data_mode": data_mode,
        },
    }

    return {
        "status": "completed",
        "rainfall_mm": round(rainfall, 2),
        "demand_m3": round(demand, 2),
        "extraction_m3": round(extraction, 2),
        "storage_start_m3": round(storage, 2),
        "storage_end_m3": round(next_storage, 2),
        "supply_gap_m3": round(supply_gap_m3, 2),
        "gw_delta_m": round(gw_delta, 2),
        "flood_screen": flood,
        "drought_stress": drought,
        "road_closed": bool(request.get("road_closed", False)),
        "shelter_capacity": request.get("shelter_capacity_override", base.get("shelter_capacity", 100)),
        "sensor_health": "offline" if request.get("sensor_offline") else "online",
        "blocked_actions": blocked_actions,
        "provenance": provenance,
        "data_mode": data_mode,
        "model_note": "Simplified demonstration balance; not a calibrated watershed model.",
    }
