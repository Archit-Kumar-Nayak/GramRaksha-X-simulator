const API_BASE = import.meta.env.VITE_API_URL ?? "http://127.0.0.1:8000";

export async function fetchPresets() {
  const res = await fetch(`${API_BASE}/api/v1/scenarios/presets`);
  if (!res.ok) throw new Error(`Failed to load presets: ${res.status}`);
  return res.json();
}

export async function runAgentAnalysis(villageId: string, scenarioId: string, faultMode?: string | null) {
  const url = new URL(`${API_BASE}/api/v1/agents/analyze`);
  url.searchParams.set("village_id", villageId);
  url.searchParams.set("scenario_id", scenarioId);
  url.searchParams.set("data_mode", "synthetic");
  if (faultMode) {
    url.searchParams.set("fault_mode", faultMode);
  }

  const res = await fetch(url.toString(), { method: "POST" });
  if (!res.ok) throw new Error(`Analysis failed: ${res.status}`);
  return res.json();
}

export async function sendTelemetry(payload: {
  device_id: string;
  tank_distance_cm: number;
  soil_adc_raw: number;
  rain_tips: number;
  sequence: number;
}) {
  const res = await fetch(`${API_BASE}/api/v1/telemetry`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(`Telemetry failed: ${res.status}`);
  return res.json();
}

export async function submitApproval(
  actionId: string,
  decision: "approve" | "reject",
  reviewerId: string,
  comment: string
) {
  const res = await fetch(`${API_BASE}/api/v1/actions/${actionId}/approval`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ decision, reviewer_id: reviewerId, comment }),
  });
  if (!res.ok) throw new Error(`Approval failed: ${res.status}`);
  return res.json();
}

export async function fetchAuditLog() {
  const res = await fetch(`${API_BASE}/api/v1/audit`);
  if (!res.ok) throw new Error(`Audit fetch failed: ${res.status}`);
  return res.json();
}
