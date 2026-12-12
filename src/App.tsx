import { useEffect, useState } from "react";
import { HardwareScene } from "./components/hardware/HardwareScene";
import {
  fetchAuditLog,
  fetchPresets,
  runAgentAnalysis,
  sendTelemetry,
  submitApproval,
} from "./services/api";

const TOUR_STEPS: { title: string; scenarioId: string; faultMode?: string | null; narration: string }[] = [
  { title: "S01: Normal Seasonal Baseline", scenarioId: "S01", narration: "Baseline village water balance with normal rainfall and healthy storage." },
  { title: "S02: Heavy Rainfall Pulse", scenarioId: "S02", narration: "High rainfall triggers flood exposure screening while keeping provenance visible." },
  { title: "S03: Three-Month Rainfall Deficit", scenarioId: "S03", narration: "Sustained rainfall deficit elevates drought stress and supply gap." },
  { title: "S04: Groundwater Depth Decline", scenarioId: "S04", narration: "Rising depth-to-water (m bgl) flags aquifer depletion." },
  { title: "S05: Combined Stress", scenarioId: "S05", narration: "Heavy rain + low storage + groundwater stress occurring together." },
  { title: "S06: Road Closed & Reduced Shelter", scenarioId: "S06", narration: "Infrastructure constraints block unsafe dispatch routes." },
  { title: "S07: Missing or Stale Data", scenarioId: "S07", narration: "System refuses to guess or substitute 0 when critical data is missing." },
  { title: "S08: Sensor Dropout", scenarioId: "S08", narration: "ESP32 node goes offline; telemetry is flagged rather than faked." },
  { title: "S09: Monsoon Burst + Depleted Aquifer", scenarioId: "S09", narration: "Cross-hazard trade-off: floodwater is explicitly blocked from being marked potable." },
  { title: "Resilience: Bad Tank Reading Quarantined", scenarioId: "S09", faultMode: "bad_tank_reading", narration: "Out-of-range tank reading is quarantined and plan confidence downgrades to LOW." },
];

export default function App() {
  const [villageId] = useState("VILLAGE_001");
  const [scenarioId, setScenarioId] = useState("S01");
  const [presets, setPresets] = useState<Record<string, { name: string }>>({});
  const [analysis, setAnalysis] = useState<any>(null);
  const [auditEvents, setAuditEvents] = useState<any[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [approvalStatus, setApprovalStatus] = useState<string>("");
  const [approvalReason, setApprovalReason] = useState<string>("");
  const [faultMode, setFaultMode] = useState<string | null>(null);
  const [tourActive, setTourActive] = useState(false);
  const [tourPaused, setTourPaused] = useState(false);
  const [tourIndex, setTourIndex] = useState(0);
  const [themeMode, setThemeMode] = useState<"light" | "dark" | "system">("dark");
  const [systemDark, setSystemDark] = useState<boolean>(() =>
    typeof window !== "undefined" && window.matchMedia ? window.matchMedia("(prefers-color-scheme: dark)").matches : true
  );

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = (e: MediaQueryListEvent) => setSystemDark(e.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  const isDark = themeMode === "dark" || (themeMode === "system" && systemDark);
  const theme = {
    pageBg: isDark ? "#020617" : "#f8fafc",
    pageText: isDark ? "#f1f5f9" : "#0f172a",
    cardBg: isDark ? "#0f172a" : "#ffffff",
    cardBorder: isDark ? "#1e293b" : "#cbd5e1",
    mutedText: isDark ? "#94a3b8" : "#475569",
    subBg: isDark ? "#1e293b" : "#f1f5f9",
  };

  // 3D Digital Twin state
  const [waterLevelPct, setWaterLevelPct] = useState(62);
  const [rainTips, setRainTips] = useState(0);
  const [selectedProv, setSelectedProv] = useState<{ label: string; info: Record<string, string> } | null>(null);
  const [soilMoisturePct, setSoilMoisturePct] = useState(48);
  const [sensorOnline, setSensorOnline] = useState(true);
  const [telemetryPulse, setTelemetryPulse] = useState(0);
  const [seq, setSeq] = useState(1);

  useEffect(() => {
    if (!tourActive || tourPaused) return;
    const step = TOUR_STEPS[tourIndex];
    if (!step) {
      setTourActive(false);
      return;
    }
    const activeFault = step.faultMode ?? null;
    setFaultMode(activeFault);
    setSensorOnline(step.scenarioId !== "S08" && activeFault !== "esp32_wifi_drop");
    handleRunScenario(step.scenarioId, activeFault);

    const timer = setTimeout(() => {
      if (tourIndex + 1 < TOUR_STEPS.length) {
        setTourIndex((i) => i + 1);
      } else {
        setTourActive(false);
      }
    }, 4500);
    return () => clearTimeout(timer);
  }, [tourActive, tourPaused, tourIndex]);

  useEffect(() => {
    fetchPresets()
      .then((d) => setPresets(d.presets ?? {}))
      .catch(() => setError("Backend not reachable on http://127.0.0.1:8000"));
    fetchAuditLog()
      .then((d) => setAuditEvents(d.events ?? []))
      .catch(() => {});
  }, []);

  async function handleRunScenario(sid: string, activeFault: string | null = faultMode) {
    setScenarioId(sid);
    setBusy(true);
    setError("");
    setApprovalStatus("");
    try {
      const res = await runAgentAnalysis(villageId, sid, activeFault);
      setAnalysis(res);

      const sr = res.scenario_result;
      if (sr?.status === "completed") {
        const pct = Math.max(10, Math.min(95, Math.round((sr.storage_end_m3 / 300) * 100)));
        setWaterLevelPct(pct);
        setRainTips((t) => t + (sr.rainfall_mm > 120 ? 3 : 1));
        setSoilMoisturePct(sr.drought_stress?.score > 0.5 ? 24 : 58);
        setSensorOnline(sr.sensor_health !== "offline");
        setTelemetryPulse((p) => p + 1);
      } else {
        setSensorOnline(false);
      }
    } catch (e: any) {
      setError(e.message ?? "Failed to run scenario");
    } finally {
      setBusy(false);
    }
  }

  async function handleSendTelemetry() {
    const nextSeq = seq + 1;
    setSeq(nextSeq);
    setTelemetryPulse((p) => p + 1);
    try {
      await sendTelemetry({
        device_id: "GRX_NODE_01",
        tank_distance_cm: Math.round((100 - waterLevelPct) * 1.5),
        soil_adc_raw: soilMoisturePct < 35 ? 2800 : 1650,
        rain_tips: rainTips,
        sequence: nextSeq,
      });
    } catch (e: any) {
      setError(e.message ?? "Telemetry error");
    }
  }

  async function handleApproval(decision: "approve" | "reject") {
    const actionId = analysis?.action_plan?.action_id;
    if (!actionId) return;
    try {
      const reason = approvalReason.trim() || `Reviewed ${scenarioId}`;
      const res = await submitApproval(actionId, decision, "operator_01", reason);
      setApprovalStatus(res.status.toUpperCase());
      setApprovalReason("");
      const audit = await fetchAuditLog();
      setAuditEvents(audit.events ?? []);
    } catch (e: any) {
      setError(e.message ?? "Approval failed");
    }
  }

  const sr = analysis?.scenario_result;
  const plan = analysis?.action_plan;

  return (
    <div style={{ minHeight: "100vh", background: theme.pageBg, color: theme.pageText, padding: 20 }}>
      <header style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12, marginBottom: 16 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 22 }}>GramRaksha X — Unified Simulator &amp; 3D Digital Twin</h1>
          <p style={{ margin: "4px 0 0 0", color: theme.mutedText, fontSize: 13 }}>
            Deterministic Hydrology + Bounded Multi-Agent Workflow + Procedural 3D Hardware Node
          </p>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <select
            aria-label="Color theme"
            value={themeMode}
            onChange={(e) => setThemeMode(e.target.value as "light" | "dark" | "system")}
            style={{
              padding: "5px 8px",
              borderRadius: 6,
              border: `1px solid ${theme.cardBorder}`,
              background: theme.cardBg,
              color: theme.pageText,
              fontSize: 12,
              cursor: "pointer",
            }}
          >
            <option value="system">Theme: System</option>
            <option value="dark">Theme: Dark</option>
            <option value="light">Theme: Light</option>
          </select>
          <button
            onClick={() => {
              if (tourActive) {
                setTourActive(false);
              } else {
                setTourIndex(0);
                setTourPaused(false);
                setTourActive(true);
              }
            }}
            style={{
              padding: "6px 12px",
              borderRadius: 6,
              border: "1px solid #a855f7",
              background: tourActive ? "#581c87" : "#3b0764",
              color: "#f3e8ff",
              cursor: "pointer",
              fontSize: 12,
              fontWeight: 600,
            }}
          >
            {tourActive ? "Stop Website Tour" : "Start Website Tour"}
          </button>
          <span style={{ background: "#1e293b", border: "1px solid #38bdf8", color: "#38bdf8", padding: "4px 10px", borderRadius: 6, fontSize: 12, fontWeight: 600 }}>
            DATA MODE: SYNTHETIC / SIMULATED
          </span>
        </div>
      </header>

      {tourActive && (
        <div style={{ background: "#2e1065", border: "1px solid #a855f7", color: "#f3e8ff", padding: 12, borderRadius: 8, marginBottom: 14, display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
          <div>
            <div style={{ fontSize: 12, color: "#d8b4fe", fontWeight: 600 }}>
              GUIDED TOUR — STEP {tourIndex + 1} OF {TOUR_STEPS.length}: {TOUR_STEPS[tourIndex]?.title}
            </div>
            <div style={{ fontSize: 13, marginTop: 2 }}>{TOUR_STEPS[tourIndex]?.narration}</div>
          </div>
          <div style={{ display: "flex", gap: 6 }}>
            <button
              onClick={() => setTourIndex((i) => Math.max(0, i - 1))}
              disabled={tourIndex === 0}
              style={{ padding: "4px 10px", borderRadius: 5, border: "1px solid #7e22ce", background: "#1e1b4b", color: "#e9d5ff", cursor: tourIndex === 0 ? "not-allowed" : "pointer", fontSize: 12 }}
            >
              Prev
            </button>
            <button
              onClick={() => setTourPaused((p) => !p)}
              style={{ padding: "4px 10px", borderRadius: 5, border: "1px solid #7e22ce", background: "#1e1b4b", color: "#e9d5ff", cursor: "pointer", fontSize: 12 }}
            >
              {tourPaused ? "Resume" : "Pause"}
            </button>
            <button
              onClick={() => {
                if (tourIndex + 1 < TOUR_STEPS.length) setTourIndex((i) => i + 1);
                else setTourActive(false);
              }}
              style={{ padding: "4px 10px", borderRadius: 5, border: "1px solid #7e22ce", background: "#1e1b4b", color: "#e9d5ff", cursor: "pointer", fontSize: 12 }}
            >
              {tourIndex + 1 < TOUR_STEPS.length ? "Next" : "Finish"}
            </button>
          </div>
        </div>
      )}

      {/* Scenario & Hardware Controls */}
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 16 }}>
        {Object.entries(presets).map(([id, info]) => (
          <button
            key={id}
            disabled={busy}
            onClick={() => handleRunScenario(id)}
            style={{
              padding: "6px 12px",
              borderRadius: 6,
              border: scenarioId === id ? "1px solid #38bdf8" : "1px solid #334155",
              background: scenarioId === id ? "#0f172a" : "#1e293b",
              color: "#f1f5f9",
              cursor: "pointer",
              fontSize: 12,
            }}
          >
            {id}: {info.name}
          </button>
        ))}
        <button
          onClick={handleSendTelemetry}
          style={{ padding: "6px 12px", borderRadius: 6, border: "1px solid #22d3ee", background: "#083344", color: "#cffafe", cursor: "pointer", fontSize: 12 }}
        >
          Send Telemetry Packet (#{seq})
        </button>
        <button
          onClick={() => setSensorOnline((o) => !o)}
          style={{ padding: "6px 12px", borderRadius: 6, border: "1px solid #f59e0b", background: "#451a03", color: "#fef3c7", cursor: "pointer", fontSize: 12 }}
        >
          {sensorOnline ? "Drop Sensor" : "Reconnect Sensor"}
        </button>
        <button
          onClick={() => {
            setFaultMode("esp32_wifi_drop");
            setSensorOnline(false);
            handleRunScenario(scenarioId, "esp32_wifi_drop");
          }}
          style={{ padding: "6px 10px", borderRadius: 6, border: "1px solid #ef4444", background: faultMode === "esp32_wifi_drop" ? "#991b1b" : "#1e293b", color: "#fecaca", cursor: "pointer", fontSize: 12 }}
        >
          Drop ESP32 Wi-Fi
        </button>
        <button
          onClick={() => {
            setFaultMode("bad_tank_reading");
            handleRunScenario(scenarioId, "bad_tank_reading");
          }}
          style={{ padding: "6px 10px", borderRadius: 6, border: "1px solid #ef4444", background: faultMode === "bad_tank_reading" ? "#991b1b" : "#1e293b", color: "#fecaca", cursor: "pointer", fontSize: 12 }}
        >
          Inject Bad Tank Reading
        </button>
        <button
          onClick={() => {
            setFaultMode("stale_groundwater");
            handleRunScenario(scenarioId, "stale_groundwater");
          }}
          style={{ padding: "6px 10px", borderRadius: 6, border: "1px solid #ef4444", background: faultMode === "stale_groundwater" ? "#991b1b" : "#1e293b", color: "#fecaca", cursor: "pointer", fontSize: 12 }}
        >
          Make Groundwater Stale
        </button>
        {faultMode && (
          <button
            onClick={() => {
              setFaultMode(null);
              setSensorOnline(true);
              handleRunScenario(scenarioId, null);
            }}
            style={{ padding: "6px 10px", borderRadius: 6, border: "1px solid #22c55e", background: "#14532d", color: "#dcfce7", cursor: "pointer", fontSize: 12 }}
          >
            Reset Faults
          </button>
        )}
      </div>

      {sr?.fault_banner && (
        <div style={{ background: "#451a03", border: "1px solid #f59e0b", color: "#fde68a", padding: 10, borderRadius: 6, marginBottom: 12, fontSize: 13 }}>
          <strong>FAULT INJECTED:</strong> {sr.fault_banner}
          {plan?.confidence ? <span style={{ marginLeft: 8, padding: "2px 6px", background: "#78350f", borderRadius: 4, fontSize: 11 }}>CONFIDENCE: {String(plan.confidence).toUpperCase()}</span> : null}
        </div>
      )}

      {error && (
        <div style={{ background: "#450a0a", border: "1px solid #ef4444", color: "#fecaca", padding: 10, borderRadius: 6, marginBottom: 16, fontSize: 13 }}>
          {error}
        </div>
      )}

      {/* Main Grid: 3D Twin + Analytics/Approval */}
      <div style={{ display: "grid", gridTemplateColumns: "1.2fr 1fr", gap: 16 }}>
        <div style={{ height: 520, border: "1px solid #1e293b", borderRadius: 10, overflow: "hidden" }}>
          <HardwareScene
            waterLevelPct={waterLevelPct}
            rainTips={rainTips}
            soilMoisturePct={soilMoisturePct}
            sensorOnline={sensorOnline}
            telemetryPulse={telemetryPulse}
          />
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          {/* Risk & Water Balance Summary */}
          <div style={{ background: "#0f172a", border: "1px solid #1e293b", borderRadius: 8, padding: 14 }}>
            <h3 style={{ margin: "0 0 8px 0", fontSize: 15 }}>Deterministic Risk &amp; Water Balance ({scenarioId})</h3>
            {!sr ? (
              <p style={{ margin: 0, color: "#94a3b8", fontSize: 13 }}>Select a scenario above to run the simulator.</p>
            ) : sr.status === "insufficient_data" ? (
              <p style={{ margin: 0, color: "#fbbf24", fontSize: 13 }}>INSUFFICIENT DATA: {sr.reason}</p>
            ) : (
              <>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, fontSize: 13 }}>
                  <div>Flood Screening: <strong>{sr.flood_screen.score}</strong> ({sr.flood_screen.category})</div>
                  <div>Drought Stress: <strong>{sr.drought_stress.score}</strong> ({sr.drought_stress.category})</div>
                  <div
                    onClick={() => sr.provenance?.storage_end_m3 && setSelectedProv({ label: "Storage End", info: sr.provenance.storage_end_m3 })}
                    style={{ cursor: sr.provenance?.storage_end_m3 ? "pointer" : "default", textDecoration: sr.provenance?.storage_end_m3 ? "underline dotted #64748b" : "none" }}
                    title="Click for provenance"
                  >
                    Storage End: <strong>{sr.storage_end_m3} m³</strong>
                  </div>
                  <div
                    onClick={() => sr.provenance?.supply_gap_m3 && setSelectedProv({ label: "Supply Gap", info: sr.provenance.supply_gap_m3 })}
                    style={{ cursor: sr.provenance?.supply_gap_m3 ? "pointer" : "default", textDecoration: sr.provenance?.supply_gap_m3 ? "underline dotted #64748b" : "none" }}
                    title="Click for provenance"
                  >
                    Supply Gap: <strong>{sr.supply_gap_m3} m³</strong>
                  </div>
                  <div
                    onClick={() => sr.provenance?.gw_delta_m && setSelectedProv({ label: "GW Delta", info: sr.provenance.gw_delta_m })}
                    style={{ cursor: sr.provenance?.gw_delta_m ? "pointer" : "default", textDecoration: sr.provenance?.gw_delta_m ? "underline dotted #64748b" : "none" }}
                    title="Click for provenance"
                  >
                    GW Delta: <strong>{sr.gw_delta_m} m</strong>
                  </div>
                  <div>Road Closed: <strong>{sr.road_closed ? "YES" : "NO"}</strong></div>
                </div>
                {selectedProv && (
                  <div style={{ marginTop: 10, padding: 10, background: "#1e293b", borderRadius: 6, fontSize: 12, border: "1px solid #334155" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 4 }}>
                      <strong>Provenance: {selectedProv.label}</strong>
                      <button onClick={() => setSelectedProv(null)} style={{ background: "transparent", border: "none", color: "#94a3b8", cursor: "pointer" }}>✕</button>
                    </div>
                    <div>Source: {selectedProv.info.source}</div>
                    <div>Unit: {selectedProv.info.unit} | Mode: <span style={{ color: "#fbbf24" }}>{selectedProv.info.data_mode?.toUpperCase()}</span></div>
                    <div>Observed: {selectedProv.info.observed_at} | Quality: {selectedProv.info.quality_flag}</div>
                  </div>
                )}
                {sr.blocked_actions?.length > 0 && (
                  <div style={{ marginTop: 10, padding: 8, background: "#450a0a", border: "1px solid #ef4444", borderRadius: 6, fontSize: 12, color: "#fecaca" }}>
                    <strong>Safety-Blocked Actions:</strong>
                    <ul style={{ margin: "4px 0 0 16px", padding: 0 }}>
                      {sr.blocked_actions.map((b: { action: string; reason: string }, idx: number) => (
                        <li key={idx}><strong>{b.action}:</strong> {b.reason}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </>
            )}
          </div>

          {/* Action Plan & Human Approval */}
          <div style={{ background: "#0f172a", border: "1px solid #1e293b", borderRadius: 8, padding: 14 }}>
            <h3 style={{ margin: "0 0 8px 0", fontSize: 15 }}>
              Agent Action Plan {plan ? `(${approvalStatus || plan.status})` : ""}
            </h3>
            {plan ? (
              <>
                <ul style={{ margin: "0 0 10px 0", paddingLeft: 18, fontSize: 13 }}>
                  {plan.actions.map((a: string, i: number) => (
                    <li key={i}>{a}</li>
                  ))}
                </ul>
                {plan.blocked_constraints?.length > 0 && (
                  <p style={{ margin: "0 0 10px 0", color: "#f87171", fontSize: 12 }}>
                    Blocked: {plan.blocked_constraints.join("; ")}
                  </p>
                )}
                <input
                  type="text"
                  value={approvalReason}
                  onChange={(e) => setApprovalReason(e.target.value)}
                  placeholder="Optional reason / reviewer note..."
                  style={{ width: "100%", boxSizing: "border-box", padding: "6px 8px", borderRadius: 6, border: "1px solid #334155", background: "#020617", color: "#f8fafc", fontSize: 12, marginBottom: 8 }}
                />
                <div style={{ display: "flex", gap: 8 }}>
                  <button
                    onClick={() => handleApproval("approve")}
                    style={{ padding: "6px 12px", borderRadius: 6, border: "none", background: "#16a34a", color: "#fff", cursor: "pointer", fontSize: 12 }}
                  >
                    Approve Plan
                  </button>
                  <button
                    onClick={() => handleApproval("reject")}
                    style={{ padding: "6px 12px", borderRadius: 6, border: "none", background: "#dc2626", color: "#fff", cursor: "pointer", fontSize: 12 }}
                  >
                    Reject Plan
                  </button>
                </div>
              </>
            ) : (
              <p style={{ margin: 0, color: "#94a3b8", fontSize: 13 }}>No plan generated yet.</p>
            )}
          </div>

          {/* Audit Log */}
          <div style={{ background: "#0f172a", border: "1px solid #1e293b", borderRadius: 8, padding: 14, flex: 1, overflowY: "auto", maxHeight: 160 }}>
            <h3 style={{ margin: "0 0 8px 0", fontSize: 15 }}>Immutable Audit Log ({auditEvents.length})</h3>
            {auditEvents.length === 0 ? (
              <p style={{ margin: 0, color: "#94a3b8", fontSize: 12 }}>No approvals recorded yet.</p>
            ) : (
              auditEvents.slice(-5).reverse().map((ev, i) => (
                <div key={i} style={{ fontSize: 12, borderBottom: "1px solid #1e293b", padding: "4px 0" }}>
                  <strong>{ev.action_id}</strong> — {ev.decision.toUpperCase()} by {ev.reviewer_id}
                  {ev.comment ? <span style={{ color: "#94a3b8" }}> ({ev.comment})</span> : null}
                  {ev.timestamp ? <span style={{ color: "#64748b", fontSize: 11, marginLeft: 6 }}>{ev.timestamp}</span> : null}
                </div>
              ))
            )}
          </div>

          {/* Rule-Based Baseline vs. Agentic Comparison */}
          {analysis?.baseline_comparison && (
            <div style={{ background: "#0f172a", border: "1px solid #1e293b", borderRadius: 8, padding: 14 }}>
              <h3 style={{ margin: "0 0 8px 0", fontSize: 15 }}>Rule-Based Baseline vs. Agentic Workflow</h3>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, fontSize: 12 }}>
                <div style={{ background: "#1e293b", padding: 8, borderRadius: 6 }}>
                  <strong style={{ color: "#f87171" }}>Simple Rule-Based</strong>
                  <p style={{ margin: "4px 0 0 0", color: "#cbd5e1" }}>{analysis.baseline_comparison.rule_based}</p>
                </div>
                <div style={{ background: "#1e293b", padding: 8, borderRadius: 6, border: "1px solid #0ea5e9" }}>
                  <strong style={{ color: "#38bdf8" }}>GramRaksha Agentic</strong>
                  <p style={{ margin: "4px 0 0 0", color: "#cbd5e1" }}>{analysis.baseline_comparison.agentic}</p>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
