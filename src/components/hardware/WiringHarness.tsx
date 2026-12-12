import { useMemo } from "react";
import * as THREE from "three";

interface WireProps {
  points: [number, number, number][];
  color: string;
}

function Wire({ points, color }: WireProps) {
  const geometry = useMemo(() => {
    const curve = new THREE.CatmullRomCurve3(
      points.map((p) => new THREE.Vector3(...p))
    );
    return new THREE.TubeGeometry(curve, 24, 0.014, 8, false);
  }, [points]);

  return (
    <mesh geometry={geometry}>
      <meshStandardMaterial color={color} roughness={0.5} />
    </mesh>
  );
}

export function WiringHarness() {
  return (
    <group>
      {/* JSN-SR04T Breakout -> ESP32 (GPIO 5 / 18) */}
      <Wire
        color="#38bdf8"
        points={[
          [-0.65, 2.45, 0.35],
          [-1.3, 1.6, 0.9],
          [-1.9, 0.45, 1.25],
          [-2.2, 0.28, 1.4],
        ]}
      />

      {/* Tipping-Bucket Rain Gauge -> ESP32 (GPIO 27) */}
      <Wire
        color="#fbbf24"
        points={[
          [2.2, 0.08, 1.2],
          [0.9, 0.04, 1.55],
          [-0.8, 0.04, 1.55],
          [-2.0, 0.28, 1.45],
        ]}
      />

      {/* Capacitive Soil Sensor -> ESP32 (GPIO 34) */}
      <Wire
        color="#4ade80"
        points={[
          [-2.2, 0.72, -1.2],
          [-2.35, 0.25, -0.5],
          [-2.35, 0.15, 0.5],
          [-2.25, 0.28, 1.35],
        ]}
      />
    </group>
  );
}
