from datetime import datetime, timedelta, timezone

from app.core.freshness import assess_freshness, usable_for_decision
from app.schemas import Observation
from app.simulation.scenarios import (
    DEFAULT_BASE_STATE,
    SCENARIO_PRESETS,
    run_water_scenario,
)


def test_freshness_classification():
    now = datetime(2026, 12, 12, 12, 0, tzinfo=timezone.utc)
    max_age = timedelta(hours=1)

    assert assess_freshness(now - timedelta(minutes=10), now, max_age) == "valid"
    assert assess_freshness(now - timedelta(hours=2), now, max_age) == "stale"
    assert assess_freshness(now + timedelta(minutes=5), now, max_age) == "suspect"


def test_usable_for_decision():
    now = datetime(2026, 12, 12, 12, 0, tzinfo=timezone.utc)
    valid_obs = Observation(
        metric="tank_level",
        value=1.5,
        unit="m",
        source="ESP32_01",
        source_type="sensor",
        observed_at=now,
        location_id="VILLAGE_001",
        quality="valid",
    )
    stale_obs = valid_obs.model_copy(update={"quality": "stale"})
    null_obs = valid_obs.model_copy(update={"value": None})

    assert usable_for_decision(valid_obs) is True
    assert usable_for_decision(stale_obs) is False
    assert usable_for_decision(null_obs) is False


def test_all_eight_scenarios_s01_to_s08():
    results = {
        sid: run_water_scenario(DEFAULT_BASE_STATE, preset)
        for sid, preset in SCENARIO_PRESETS.items()
    }

    assert results["S01"]["status"] == "completed"
    assert results["S02"]["flood_screen"]["score"] > results["S01"]["flood_screen"]["score"]
    assert results["S03"]["drought_stress"]["score"] > results["S01"]["drought_stress"]["score"]
    assert results["S04"]["gw_delta_m"] > 0
    assert results["S05"]["flood_screen"]["score"] > results["S01"]["flood_screen"]["score"]
    assert results["S06"]["road_closed"] is True
    assert results["S06"]["shelter_capacity"] == 25
    assert results["S07"]["status"] == "insufficient_data"
    assert results["S08"]["sensor_health"] == "offline"
