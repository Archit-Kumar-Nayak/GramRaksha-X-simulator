interface SoilSensorProps {
  position?: [number, number, number];
  soilMoisturePct: number;
}

export function SoilSensor({
  position = [-2.2, 0, -1.2],
  soilMoisturePct,
}: SoilSensorProps) {
  const isDry = soilMoisturePct < 35;

  return (
    <group position={position}>
      {/* Soil Patch */}
      <mesh position={[0, 0.04, 0]} receiveShadow>
        <cylinderGeometry args={[0.45, 0.5, 0.08, 16]} />
        <meshStandardMaterial color={isDry ? "#78350f" : "#451a03"} roughness={0.95} />
      </mesh>

      {/* Tapered Probe */}
      <mesh position={[0, 0.35, 0]} castShadow>
        <boxGeometry args={[0.18, 0.6, 0.025]} />
        <meshStandardMaterial color="#0f172a" roughness={0.6} />
      </mesh>

      {/* Copper Capacitive Traces */}
      <mesh position={[-0.04, 0.32, 0.015]}>
        <boxGeometry args={[0.03, 0.45, 0.005]} />
        <meshStandardMaterial color="#d97706" metalness={0.85} roughness={0.25} />
      </mesh>
      <mesh position={[0.04, 0.32, 0.015]}>
        <boxGeometry args={[0.03, 0.45, 0.005]} />
        <meshStandardMaterial color="#d97706" metalness={0.85} roughness={0.25} />
      </mesh>

      {/* Top Electronics Housing */}
      <mesh position={[0, 0.72, 0]} castShadow>
        <boxGeometry args={[0.24, 0.16, 0.08]} />
        <meshStandardMaterial color="#1e293b" roughness={0.5} />
      </mesh>
    </group>
  );
}
