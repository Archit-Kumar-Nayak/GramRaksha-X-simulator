import { useEffect, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";

interface RainGaugeProps {
  position?: [number, number, number];
  rainTips: number;
}

export function RainGauge({ position = [2.2, 0, 1.2], rainTips }: RainGaugeProps) {
  const bucketRef = useRef<THREE.Group>(null);
  const targetTilt = useRef(0.28);

  useEffect(() => {
    // Alternate seesaw tilt on each tip
    targetTilt.current = rainTips % 2 === 0 ? 0.28 : -0.28;
  }, [rainTips]);

  useFrame((_, delta) => {
    if (!bucketRef.current) return;
    bucketRef.current.rotation.z = THREE.MathUtils.lerp(
      bucketRef.current.rotation.z,
      targetTilt.current,
      Math.min(1, delta * 10)
    );
  });

  return (
    <group position={position}>
      {/* Base */}
      <mesh position={[0, 0.05, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.48, 0.52, 0.1, 20]} />
        <meshStandardMaterial color="#334155" roughness={0.6} />
      </mesh>

      {/* Internal Seesaw Bucket */}
      <group ref={bucketRef} position={[0, 0.22, 0]}>
        <mesh castShadow>
          <boxGeometry args={[0.42, 0.04, 0.16]} />
          <meshStandardMaterial color="#e2e8f0" roughness={0.4} />
        </mesh>
        <mesh position={[0, 0.06, 0]} castShadow>
          <boxGeometry args={[0.03, 0.12, 0.16]} />
          <meshStandardMaterial color="#cbd5e1" roughness={0.4} />
        </mesh>
      </group>

      {/* Translucent Outer Housing */}
      <mesh position={[0, 0.42, 0]}>
        <cylinderGeometry args={[0.44, 0.44, 0.65, 20, 1, true]} />
        <meshStandardMaterial
          color="#94a3b8"
          transparent
          opacity={0.22}
          roughness={0.2}
          side={THREE.DoubleSide}
        />
      </mesh>

      {/* Collection Funnel */}
      <mesh position={[0, 0.82, 0]} castShadow>
        <cylinderGeometry args={[0.48, 0.12, 0.22, 20, 1, true]} />
        <meshStandardMaterial
          color="#475569"
          roughness={0.4}
          side={THREE.DoubleSide}
        />
      </mesh>
    </group>
  );
}
