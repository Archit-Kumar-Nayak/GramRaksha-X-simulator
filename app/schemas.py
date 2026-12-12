from datetime import datetime, timezone
from typing import Literal, Optional
from pydantic import BaseModel, Field


class Provenance(BaseModel):
    """Data lineage and quality metadata attached to environmental records."""

    source_name: str
    source_url: Optional[str] = None
    observed_at: Optional[str] = None
    acquired_at: str
    data_mode: Literal["observed", "modelled", "synthetic"]
    unit: Optional[str] = None
    quality_flag: Literal["valid", "suspect", "missing", "stale", "unreviewed"] = "unreviewed"


class Observation(BaseModel):
    """Canonical observation envelope shared across ingestion, models, and agents."""

    metric: str
    value: Optional[float] = None
    unit: str
    source: str
    source_type: Literal["sensor", "public_dataset", "manual", "synthetic"]
    observed_at: datetime
    received_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    location_id: str
    spatial_resolution_m: Optional[float] = None
    quality: Literal["valid", "suspect", "missing", "stale"] = "valid"
    device_id: Optional[str] = None
    sequence: Optional[int] = None
    source_record_id: Optional[str] = None


class ScenarioRequest(BaseModel):
    """Controlled what-if scenario parameters for the deterministic simulator."""

    village_id: str
    scenario_id: str
    rainfall_multiplier: float = Field(1.0, ge=0, le=5)
    demand_multiplier: float = Field(1.0, ge=0, le=5)
    extraction_multiplier: float = Field(1.0, ge=0, le=5)
    storage_change_m3: float = 0.0
    road_closed: bool = False
    data_mode: Literal["observed_plus_synthetic", "synthetic"] = "synthetic"


class TelemetryIn(BaseModel):
    """ESP32 or digital-twin sensor telemetry payload."""

    device_id: str
    tank_distance_cm: Optional[float] = None
    soil_adc_raw: Optional[int] = None
    rain_tips: int = Field(0, ge=0)
    rainfall_interval_mm: Optional[float] = None
    sequence: Optional[int] = Field(None, ge=0)
    observed_at: Optional[datetime] = None


class ApprovalIn(BaseModel):
    """Human-in-the-loop approval or rejection decision."""

    decision: Literal["approve", "reject"]
    reviewer_id: str
    comment: str = ""
