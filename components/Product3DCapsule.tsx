"use client";

import { Canvas, useFrame } from "@react-three/fiber";
import { Sparkles } from "@react-three/drei";
import { useRef } from "react";
import * as THREE from "three";

function Capsule({ color, hovered }: { color: string; hovered: boolean }) {
  const ref = useRef<THREE.Mesh>(null);
  useFrame((_, delta) => {
    if (!ref.current) return;
    const target = hovered ? 1.2 : 0.3;
    ref.current.rotation.y += target * delta;
  });
  return (
    <mesh ref={ref} rotation={[Math.PI / 8, 0, 0]}>
      <capsuleGeometry args={[0.4, 1.2, 8, 16]} />
      <meshStandardMaterial color={color} metalness={0.8} roughness={0.3} />
    </mesh>
  );
}

export default function Product3DCapsule({ color, hovered }: { color: string; hovered: boolean }) {
  return (
    <Canvas
      aria-hidden
      camera={{ position: [0, 0, 3], fov: 50 }}
      style={{ pointerEvents: "none" }}
      dpr={[1, 1.5]}
      gl={{ antialias: true, powerPreference: "low-power" }}
    >
      <ambientLight intensity={0.4} />
      <pointLight position={[2, 2, 2]} color="#c4521a" intensity={2} />
      <Capsule color={color} hovered={hovered} />
      {hovered && <Sparkles count={8} scale={2} size={2} speed={0.5} color="#ffffff" />}
    </Canvas>
  );
}
