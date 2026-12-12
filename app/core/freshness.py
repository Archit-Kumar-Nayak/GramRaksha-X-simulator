from datetime import datetime, timedelta
from app.schemas import Observation


def assess_freshness(
    observed_at: datetime,
    now: datetime,
    max_age: timedelta,
) -> str:
    """Classify observation freshness against a source-specific max age."""
    age = now - observed_at
    if age.total_seconds() < 0:
        return "suspect"  # future-dated observation
    if age > max_age:
        return "stale"
    return "valid"


def usable_for_decision(obs: Observation) -> bool:
    """Return True only when an observation has a non-null value and valid quality."""
    return obs.value is not None and obs.quality == "valid"
