interface UltrasonicSensorProps {
  position?: [number, number, number];
  online: boolean;
}

export function UltrasonicSensor({
  position = [0, 2.35, 0],
  online,
}: UltrasonicSensorProps) {
  return (
    <group position={position}>
      {/* Threaded Collar */}
      <mesh position={[0, 0.08, 0]} castShadow>
        <cylinderGeometry args={[0.14, 0.14, 0.14, 16]} />
        <meshStandardMaterial color="#334155" roughness={0.5} metalness={0.3} />
      </mesh>

      {/* Waterproof Transducer Head */}
      <mesh position={[0, -0.02, 0]} castShadow>
        <cylinderGeometry args={[0.12, 0.12, 0.08, 16]} />
        <meshStandardMaterial
          color={online ? "#94a3b8" : "#475569"}
          metalness={0.8}
          roughness={0.25}
        />
      </mesh>

      {/* Breakout Board */}
      <mesh position={[-0.65, 0.1, 0.35]} castShadow>
        <boxGeometry args={[0.38, 0.03, 0.24]} />
        <meshStandardMaterial color="#1d4ed8" roughness={0.5} />
      </mesh>

      {/* Cable connecting transducer to breakout */}
      <mesh position={[-0.32, 0.12, 0.17]} rotation={[0, -0.5, 0]}>
        <cylinderGeometry args={[0.015, 0.015, 0.72, 8]} />
        <meshStandardMaterial color="#0f172a" roughness={0.8} />
      </mesh>
    </group>
  );
}
