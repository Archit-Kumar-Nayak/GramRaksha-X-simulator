import { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";

interface WaterTankProps {
  position?: [number, number, number];
  waterLevelPct: number;
  online: boolean;
}

export function WaterTank({
  position = [0, 0, 0],
  waterLevelPct,
  online,
}: WaterTankProps) {
  const waterRef = useRef<THREE.Mesh>(null);
  const pulseRef = useRef<THREE.Mesh>(null);

  const clampedPct = Math.max(0.05, Math.min(0.95, waterLevelPct / 100));
  const tankHeight = 2.2;

  useFrame(({ clock }, delta) => {
    if (waterRef.current) {
      const targetScaleY = clampedPct;
      waterRef.current.scale.y = THREE.MathUtils.lerp(
        waterRef.current.scale.y,
        targetScaleY,
        Math.min(1, delta * 4)
      );
      waterRef.current.position.y = (waterRef.current.scale.y * tankHeight) / 2 + 0.05;
    }

    if (pulseRef.current && online) {
      const t = (clock.getElapsedTime() * 1.4) % 1;
      pulseRef.current.position.y = 2.25 - t * (tankHeight * (1 - clampedPct));
      const mat = pulseRef.current.material as THREE.MeshBasicMaterial;
      mat.opacity = 1 - t;
    }
  });

  return (
    <group position={position}>
      {/* Tank Base */}
      <mesh position={[0, 0.04, 0]} receiveShadow>
        <cylinderGeometry args={[0.92, 0.95, 0.08, 24]} />
        <meshStandardMaterial color="#1e293b" roughness={0.7} />
      </mesh>

      {/* Animated Water Volume */}
      <mesh ref={waterRef} position={[0, 1.1, 0]}>
        <cylinderGeometry args={[0.84, 0.84, tankHeight, 24]} />
        <meshStandardMaterial
          color="#0284c7"
          transparent
          opacity={0.72}
          roughness={0.15}
          metalness={0.1}
        />
      </mesh>

      {/* Translucent Tank Shell */}
      <mesh position={[0, tankHeight / 2 + 0.05, 0]}>
        <cylinderGeometry args={[0.88, 0.88, tankHeight, 24, 1, true]} />
        <meshStandardMaterial
          color="#cbd5e1"
          transparent
          opacity={0.2}
          roughness={0.2}
          side={THREE.DoubleSide}
        />
      </mesh>

      {/* Structural Ribs */}
      {[0.6, 1.2, 1.8].map((y) => (
        <mesh key={y} position={[0, y, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.89, 0.025, 8, 24]} />
          <meshStandardMaterial color="#475569" roughness={0.5} />
        </mesh>
      ))}

      {/* Ultrasonic Pulse Ring */}
      {online && (
        <mesh ref={pulseRef} position={[0, 2.0, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.08, 0.14, 20]} />
          <meshBasicMaterial color="#22d3ee" transparent opacity={0.8} side={THREE.DoubleSide} />
        </mesh>
      )}
    </group>
  );
}
