import { useEffect, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";

interface Esp32NodeProps {
  position?: [number, number, number];
  online: boolean;
  telemetryPulse: number;
}

export function Esp32Node({
  position = [-2.2, 0.25, 1.4],
  online,
  telemetryPulse,
}: Esp32NodeProps) {
  const pinsRef = useRef<THREE.InstancedMesh>(null);
  const txLedRef = useRef<THREE.MeshStandardMaterial>(null);
  const pulseTimer = useRef(0);

  // Trigger brief TX LED flash whenever telemetryPulse increments
  useEffect(() => {
    if (online && telemetryPulse > 0) {
      pulseTimer.current = 0.35;
    }
  }, [telemetryPulse, online]);

  // Populate 30 instanced header pins (2 rows x 15)
  useEffect(() => {
    if (!pinsRef.current) return;
    const dummy = new THREE.Object3D();
    let idx = 0;
    for (let row = 0; row < 2; row++) {
      for (let col = 0; col < 15; col++) {
        dummy.position.set(
          -0.56 + col * 0.08,
          -0.06,
          row === 0 ? -0.22 : 0.22
        );
        dummy.updateMatrix();
        pinsRef.current.setMatrixAt(idx++, dummy.matrix);
      }
    }
    pinsRef.current.instanceMatrix.needsUpdate = true;
  }, []);

  useFrame((_, delta) => {
    if (!txLedRef.current) return;
    if (pulseTimer.current > 0) {
      pulseTimer.current = Math.max(0, pulseTimer.current - delta);
      txLedRef.current.emissiveIntensity = 3.0;
    } else {
      txLedRef.current.emissiveIntensity = online ? 0.2 : 0.0;
    }
  });

  return (
    <group position={position}>
      {/* Main PCB */}
      <mesh castShadow receiveShadow>
        <boxGeometry args={[1.35, 0.04, 0.62]} />
        <meshStandardMaterial color="#0f172a" roughness={0.6} metalness={0.1} />
      </mesh>

      {/* Metal RF Shield (ESP-WROOM-32) */}
      <mesh position={[0.25, 0.055, 0]} castShadow>
        <boxGeometry args={[0.48, 0.07, 0.42]} />
        <meshStandardMaterial color="#cbd5e1" metalness={0.85} roughness={0.25} />
      </mesh>

      {/* PCB Antenna trace area */}
      <mesh position={[0.56, 0.025, 0]}>
        <boxGeometry args={[0.16, 0.015, 0.42]} />
        <meshStandardMaterial color="#1e293b" roughness={0.5} />
      </mesh>

      {/* Micro-USB Port */}
      <mesh position={[-0.64, 0.045, 0]} castShadow>
        <boxGeometry args={[0.14, 0.05, 0.2]} />
        <meshStandardMaterial color="#94a3b8" metalness={0.9} roughness={0.2} />
      </mesh>

      {/* Power LED (Red when online, dim when offline) */}
      <mesh position={[-0.42, 0.03, 0.14]}>
        <boxGeometry args={[0.04, 0.02, 0.03]} />
        <meshStandardMaterial
          color={online ? "#ef4444" : "#334155"}
          emissive={online ? "#ef4444" : "#000000"}
          emissiveIntensity={online ? 1.8 : 0}
        />
      </mesh>

      {/* Telemetry TX LED (Cyan flash on packet) */}
      <mesh position={[-0.42, 0.03, -0.14]}>
        <boxGeometry args={[0.04, 0.02, 0.03]} />
        <meshStandardMaterial
          ref={txLedRef}
          color={online ? "#06b6d4" : "#334155"}
          emissive={online ? "#22d3ee" : "#000000"}
          emissiveIntensity={0.2}
        />
      </mesh>

      {/* Instanced Header Pins */}
      <instancedMesh ref={pinsRef} args={[undefined, undefined, 30]}>
        <cylinderGeometry args={[0.012, 0.012, 0.12, 6]} />
        <meshStandardMaterial color="#fbbf24" metalness={0.9} roughness={0.2} />
      </instancedMesh>
    </group>
  );
}
