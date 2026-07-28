import { useMemo, useRef } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import * as THREE from "three";
import type { ReactorState } from "../types.js";

const CYAN = new THREE.Color("#19d2ff");
const AMBER = new THREE.Color("#ffb02e");

interface StateProps {
  state: ReactorState;
}

function speedFor(state: ReactorState): number {
  switch (state) {
    case "thinking":
      return 3.2;
    case "acting":
      return 4.5;
    case "listening":
      return 1.4;
    case "speaking":
      return 2.2;
    default:
      return 0.6;
  }
}

/** Glowing central core that pulses / ripples by state. */
function Core({ state }: StateProps) {
  const mat = useRef<THREE.MeshStandardMaterial>(null);
  const inner = useRef<THREE.Mesh>(null);

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    let intensity = 1.4 + Math.sin(t * 2) * 0.25;
    let scale = 1;
    if (state === "thinking") intensity = 2.2 + Math.sin(t * 9) * 0.6;
    else if (state === "acting") {
      intensity = 2.6 + Math.abs(Math.sin(t * 16)) * 1.0;
      scale = 1 + Math.abs(Math.sin(t * 16)) * 0.06;
    } else if (state === "listening") {
      const r = Math.sin(t * 6);
      intensity = 1.8 + r * 0.5;
      scale = 1 + Math.max(0, r) * 0.12;
    } else if (state === "speaking") {
      intensity = 2.0 + Math.abs(Math.sin(t * 13)) * 1.1;
      scale = 1 + Math.abs(Math.sin(t * 13)) * 0.08;
    }
    if (mat.current) mat.current.emissiveIntensity = intensity;
    if (inner.current) inner.current.scale.setScalar(scale);
  });

  const color = state === "listening" ? AMBER : CYAN;

  return (
    <group>
      <mesh ref={inner}>
        <sphereGeometry args={[0.62, 48, 48]} />
        <meshStandardMaterial
          ref={mat}
          color={color}
          emissive={color}
          emissiveIntensity={1.6}
          roughness={0.2}
          metalness={0.1}
          toneMapped={false}
        />
      </mesh>
      {/* Halo */}
      <mesh>
        <sphereGeometry args={[0.78, 32, 32]} />
        <meshBasicMaterial
          color={color}
          transparent
          opacity={0.16}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>
      <pointLight color={color} intensity={6} distance={9} />
    </group>
  );
}

/** A set of triangulated arc segments forming a ring. */
function SegmentRing({
  radius,
  segments,
  width,
  color,
  speed,
  z = 0,
  opacity = 1,
}: {
  radius: number;
  segments: number;
  width: number;
  color: THREE.Color;
  speed: number;
  z?: number;
  opacity?: number;
}) {
  const group = useRef<THREE.Group>(null);
  useFrame((_, delta) => {
    if (group.current) group.current.rotation.z += delta * speed * 0.25;
  });
  const arcs = useMemo(() => {
    const out: { rot: number; len: number }[] = [];
    const gap = (Math.PI * 2) / segments;
    for (let i = 0; i < segments; i++) {
      // Alternate long/short ticks for a technical look.
      const len = i % 3 === 0 ? gap * 0.62 : gap * 0.34;
      out.push({ rot: i * gap, len });
    }
    return out;
  }, [segments]);

  return (
    <group ref={group} position={[0, 0, z]}>
      {arcs.map((a, i) => (
        <mesh key={i} rotation={[0, 0, a.rot]}>
          <ringGeometry args={[radius, radius + width, 1, 1, 0, a.len]} />
          <meshBasicMaterial
            color={color}
            transparent
            opacity={opacity}
            side={THREE.DoubleSide}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
            toneMapped={false}
          />
        </mesh>
      ))}
    </group>
  );
}

/** Continuous thin ring. */
function ThinRing({
  radius,
  color,
  opacity = 0.5,
}: {
  radius: number;
  color: THREE.Color;
  opacity?: number;
}) {
  return (
    <mesh>
      <ringGeometry args={[radius, radius + 0.006, 128]} />
      <meshBasicMaterial
        color={color}
        transparent
        opacity={opacity}
        side={THREE.DoubleSide}
        blending={THREE.AdditiveBlending}
        depthWrite={false}
        toneMapped={false}
      />
    </mesh>
  );
}

/** Rotating reticle ticks that respond to state speed. */
function Reticles({ state }: StateProps) {
  const ref = useRef<THREE.Group>(null);
  const speed = speedFor(state);
  useFrame((_, delta) => {
    if (ref.current) ref.current.rotation.z -= delta * speed * 0.5;
  });
  const ticks = useMemo(() => {
    const out: number[] = [];
    for (let i = 0; i < 60; i++) out.push((i / 60) * Math.PI * 2);
    return out;
  }, []);
  return (
    <group ref={ref}>
      {ticks.map((rot, i) => (
        <mesh key={i} rotation={[0, 0, rot]} position={[0, 0, 0.01]}>
          <ringGeometry
            args={[1.96, 1.96 + (i % 5 === 0 ? 0.05 : 0.025), 1, 1, 0, 0.012]}
          />
          <meshBasicMaterial
            color={CYAN}
            transparent
            opacity={i % 5 === 0 ? 0.9 : 0.4}
            side={THREE.DoubleSide}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
            toneMapped={false}
          />
        </mesh>
      ))}
    </group>
  );
}

function ReactorScene({ state }: StateProps) {
  const speed = speedFor(state);
  return (
    <>
      <ambientLight intensity={0.25} />
      <Core state={state} />
      <ThinRing radius={0.92} color={CYAN} opacity={0.55} />
      <SegmentRing
        radius={1.05}
        segments={8}
        width={0.14}
        color={CYAN}
        speed={speed}
      />
      <SegmentRing
        radius={1.32}
        segments={16}
        width={0.05}
        color={AMBER}
        speed={-speed * 0.7}
        opacity={0.8}
      />
      <ThinRing radius={1.5} color={CYAN} opacity={0.3} />
      <SegmentRing
        radius={1.62}
        segments={24}
        width={0.09}
        color={CYAN}
        speed={speed * 0.45}
        opacity={0.7}
      />
      <Reticles state={state} />
      <ThinRing radius={2.04} color={AMBER} opacity={0.25} />
    </>
  );
}

export default function Reactor({ state }: StateProps) {
  return (
    <Canvas
      camera={{ position: [0, 0, 5.2], fov: 45 }}
      dpr={[1, 2]}
      gl={{ antialias: true, alpha: true }}
      style={{ width: "100%", height: "100%" }}
    >
      <ReactorScene state={state} />
    </Canvas>
  );
}
