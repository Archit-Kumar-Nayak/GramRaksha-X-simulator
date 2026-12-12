import { Canvas } from "@react-three/fiber";
import { OrbitControls, Grid } from "@react-three/drei";
import { Esp32Node } from "./Esp32Node";
import { UltrasonicSensor } from "./UltrasonicSensor";
import { RainGauge } from "./RainGauge";
import { SoilSensor } from "./SoilSensor";
import { WaterTank } from "./WaterTank";
import { WiringHarness } from "./WiringHarness";

export interface HardwareSceneProps {
  waterLevelPct: number;
  rainTips: number;
  soilMoisturePct: number;
  sensorOnline: boolean;
  telemetryPulse: number;
}

export function HardwareScene({
  waterLevelPct,
  rainTips,
  soilMoisturePct,
  sensorOnline,
  telemetryPulse,
}: HardwareSceneProps) {
  return (
    <div style={{ width: "100%", height: "100%", minHeight: "420px", position: "relative" }}>
      <div
        style={{
          position: "absolute",
          top: 12,
          left: 12,
          zIndex: 10,
          background: "rgba(15, 23, 42, 0.85)",
          border: "1px solid #334155",
          borderRadius: 6,
          padding: "4px 10px",
          fontSize: 12,
          color: "#38bdf8",
          fontWeight: 600,
        }}
      >
        SIMULATED HARDWARE / DIGITAL TWIN ({sensorOnline ? "ONLINE" : "OFFLINE"})
      </div>

      <Canvas shadows camera={{ position: [4.2, 3.4, 4.8], fov: 45 }}>
        <color attach="background" args={["#020617"]} />
        <ambientLight intensity={0.6} />
        <directionalLight position={[5, 8, 5]} intensity={1.2} castShadow />

        <Grid
          args={[12, 12]}
          cellSize={0.5}
          cellThickness={0.5}
          cellColor="#1e293b"
          sectionSize={2}
          sectionThickness={1}
          sectionColor="#334155"
          fadeDistance={15}
        />

        <WaterTank waterLevelPct={waterLevelPct} online={sensorOnline} />
        <UltrasonicSensor online={sensorOnline} />
        <Esp32Node online={sensorOnline} telemetryPulse={telemetryPulse} />
        <RainGauge rainTips={rainTips} />
        <SoilSensor soilMoisturePct={soilMoisturePct} />
        <WiringHarness />

        <OrbitControls enableDamping dampingFactor={0.08} maxPolarAngle={Math.PI / 2 - 0.05} />
      </Canvas>
    </div>
  );
}
