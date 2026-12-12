def rainfall_anomaly(observed_mm: float, baseline_mean_mm: float) -> float:
    """Compute percentage rainfall anomaly relative to a positive historical baseline."""
    if baseline_mean_mm <= 0:
        raise ValueError("Baseline mean must be positive.")
    return 100.0 * (observed_mm - baseline_mean_mm) / baseline_mean_mm


def groundwater_depth_change(previous_m_bgl: float, current_m_bgl: float) -> float:
    """Compute depth-to-water change (m bgl); positive means water table became deeper."""
    return current_m_bgl - previous_m_bgl


def simple_water_balance(
    storage_m3: float,
    inflow_m3: float,
    outflow_m3: float,
    losses_m3: float = 0.0,
) -> float:
    """Compute next-step storage clamped at zero; all inputs must be non-negative."""
    values = [storage_m3, inflow_m3, outflow_m3, losses_m3]
    if any(v < 0 for v in values):
        raise ValueError("Water balance inputs cannot be negative.")
    next_storage = storage_m3 + inflow_m3 - outflow_m3 - losses_m3
    return max(0.0, next_storage)


def zscore_anomaly(value: float, mean: float, std: float) -> float:
    """Compute standardized z-score anomaly for a positive standard deviation."""
    if std <= 0:
        raise ValueError("Standard deviation must be positive.")
    return (value - mean) / std
