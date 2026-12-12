from typing import Tuple


def flood_screen(
    rainfall_score: float,
    terrain_score: float,
    drainage_score: float,
    exposure_score: float,
    weights: Tuple[float, float, float, float] = (0.35, 0.25, 0.20, 0.20),
) -> dict:
    """Compute a deterministic weighted flood-exposure screening index (not a hydraulic forecast)."""
    features = [rainfall_score, terrain_score, drainage_score, exposure_score]
    if any(x < 0 or x > 1 for x in features):
        raise ValueError("All normalized inputs must be in [0, 1].")
    if abs(sum(weights) - 1.0) > 1e-6:
        raise ValueError("Weights must sum to 1.")

    score = sum(x * w for x, w in zip(features, weights))
    if score >= 0.70:
        category = "high_screening"
    elif score >= 0.40:
        category = "moderate_screening"
    else:
        category = "lower_screening"

    return {
        "score": round(score, 3),
        "category": category,
        "method": "weighted screening index",
        "warning": "Not a hydraulic inundation forecast.",
    }
