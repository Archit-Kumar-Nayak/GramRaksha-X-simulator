from typing import Tuple


def water_stress_score(
    rainfall_deficit: float,
    soil_moisture_deficit: float,
    groundwater_stress: float,
    supply_gap: float,
    weights: Tuple[float, float, float, float] = (0.30, 0.25, 0.25, 0.20),
) -> dict:
    """Compute a prototype composite drought/water-stress screening index."""
    vals = [rainfall_deficit, soil_moisture_deficit, groundwater_stress, supply_gap]
    if any(v < 0 or v > 1 for v in vals):
        raise ValueError("Stress indicators must be normalized to [0, 1].")
    if abs(sum(weights) - 1.0) > 1e-6:
        raise ValueError("Weights must sum to 1.")

    score = sum(v * w for v, w in zip(vals, weights))
    if score >= 0.70:
        category = "high"
    elif score >= 0.40:
        category = "moderate"
    else:
        category = "lower"

    return {
        "score": round(score, 3),
        "category": category,
        "method": "prototype composite stress index",
        "validated": False,
    }
