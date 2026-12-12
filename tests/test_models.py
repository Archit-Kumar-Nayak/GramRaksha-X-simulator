import pytest

from app.models.drought import water_stress_score
from app.models.flood_screen import flood_screen
from app.models.rainfall import (
    groundwater_depth_change,
    rainfall_anomaly,
    simple_water_balance,
    zscore_anomaly,
)
from app.schemas import Observation, ScenarioRequest


def test_rainfall_anomaly():
    assert rainfall_anomaly(80, 100) == -20.0
    with pytest.raises(ValueError):
        rainfall_anomaly(50, 0)


def test_groundwater_depth_direction():
    # Depth below ground rises from 10m to 12m: water table became deeper.
    assert groundwater_depth_change(10, 12) == 2


def test_water_balance():
    assert simple_water_balance(100, 30, 20, 5) == 105


def test_negative_balance_clamps_zero():
    assert simple_water_balance(10, 0, 20, 0) == 0


def test_water_balance_rejects_negative_inputs():
    with pytest.raises(ValueError):
        simple_water_balance(-1, 10, 5, 0)


def test_zscore_anomaly():
    assert zscore_anomaly(12, 10, 2) == 1.0
    with pytest.raises(ValueError):
        zscore_anomaly(12, 10, 0)


def test_flood_weights_must_sum_to_one():
    with pytest.raises(ValueError):
        flood_screen(0.5, 0.5, 0.5, 0.5, weights=(0.2, 0.2, 0.2, 0.2))


def test_flood_screen_categories():
    assert flood_screen(0.8, 0.8, 0.8, 0.8)["category"] == "high_screening"
    assert flood_screen(0.5, 0.5, 0.5, 0.5)["category"] == "moderate_screening"
    assert flood_screen(0.1, 0.1, 0.1, 0.1)["category"] == "lower_screening"


def test_water_stress_score():
    res = water_stress_score(0.8, 0.7, 0.6, 0.5)
    assert res["category"] == "moderate"
    assert res["validated"] is False


def test_schema_defaults():
    req = ScenarioRequest(village_id="VILLAGE_001", scenario_id="S01")
    assert req.rainfall_multiplier == 1.0
    assert req.data_mode == "synthetic"
