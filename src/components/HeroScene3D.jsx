import { useRef, useMemo } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import * as THREE from 'three';

function OrbitalParticles({ count = 140, color }) {
  const ref = useRef();
  const positions = useMemo(() => {
    const arr = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const r = 2.1 + Math.random() * 2.2;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      arr[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      arr[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta) * 0.72;
      arr[i * 3 + 2] = r * Math.cos(phi);
    }
    return arr;
  }, [count]);

  useFrame((_, delta) => {
    if (!ref.current) return;
    ref.current.rotation.y += delta * 0.08;
    ref.current.rotation.x += delta * 0.025;
  });

  return (
    <points ref={ref}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <pointsMaterial size={0.045} color={color} transparent opacity={0.72} sizeAttenuation depthWrite={false} />
    </points>
  );
}

function PrismRig({ mode, animate, hovered, burstRef }) {
  const rootRef = useRef();
  const coreRef = useRef();
  const wireRef = useRef();
  const ringARef = useRef();
  const ringBRef = useRef();
  const lightRef = useRef();
  const elapsedRef = useRef(0);

  const accent = mode === 'live' ? '#5ce195' : mode === 'demo' ? '#7ec4f7' : '#4c95cc';
  const rim = mode === 'live' ? '#a6f4c7' : '#b8ddf7';

  useFrame((state, delta) => {
    const d = Math.min(delta, 0.05);
    if (animate) elapsedRef.current += d;
    const t = elapsedRef.current;

    if (burstRef.current > 0.01) {
      burstRef.current = THREE.MathUtils.damp(burstRef.current, 0, 2.2, d);
    }
    const spinBoost = burstRef.current * 4.5;

    if (rootRef.current) {
      const targetY = state.pointer.x * 0.48;
      const targetX = -state.pointer.y * 0.34;
      rootRef.current.rotation.y = THREE.MathUtils.damp(rootRef.current.rotation.y, targetY, 4.5, d);
      rootRef.current.rotation.x = THREE.MathUtils.damp(rootRef.current.rotation.x, targetX, 4.5, d);
      const targetScale = hovered ? 1.07 : 1;
      const s = THREE.MathUtils.damp(rootRef.current.scale.x, targetScale, 5, d);
      rootRef.current.scale.setScalar(s);
    }

    if (coreRef.current && animate) {
      coreRef.current.rotation.y += d * (0.42 + spinBoost);
      coreRef.current.rotation.x += d * 0.18;
      coreRef.current.position.y = Math.sin(t * 1.1) * 0.12;
    }

    if (wireRef.current && animate) {
      wireRef.current.rotation.y -= d * (0.28 + spinBoost * 0.5);
      wireRef.current.rotation.z += d * 0.14;
      wireRef.current.position.y = Math.sin(t * 1.1) * 0.12;
    }

    if (ringARef.current && animate) {
      ringARef.current.rotation.z += d * (0.22 + spinBoost * 0.4);
    }

    if (ringBRef.current && animate) {
      ringBRef.current.rotation.x += d * 0.16;
      ringBRef.current.rotation.z -= d * (0.19 + spinBoost * 0.3);
    }

    if (lightRef.current && animate) {
      lightRef.current.position.x = Math.cos(t * 0.7) * 3.8;
      lightRef.current.position.y = Math.sin(t * 0.55) * 2.4;
    }
  });

  return (
    <>
      <ambientLight intensity={0.42} color="#8fc4ec" />
      <directionalLight position={[4, 5, 6]} intensity={2.1} color="#e2f2ff" />
      <pointLight ref={lightRef} position={[3, 1.5, 3]} intensity={22} distance={16} color={accent} />
      <pointLight position={[-3.5, -2.2, 2.5]} intensity={14} distance={12} color="#1c517a" />

      <group ref={rootRef}>
        <mesh ref={coreRef}>
          <octahedronGeometry args={[1.18, 0]} />
          <meshPhysicalMaterial
            color={accent}
            emissive={accent}
            emissiveIntensity={0.28}
            roughness={0.14}
            metalness={0.32}
            transmission={0.62}
            thickness={0.9}
            ior={1.45}
            clearcoat={1}
            clearcoatRoughness={0.08}
            transparent
            opacity={0.88}
          />
        </mesh>

        <mesh ref={wireRef}>
          <icosahedronGeometry args={[1.66, 1]} />
          <meshBasicMaterial color={rim} wireframe transparent opacity={0.34} />
        </mesh>

        <mesh ref={ringARef} rotation={[Math.PI / 2.3, 0.25, 0]}>
          <torusGeometry args={[2.18, 0.022, 16, 120]} />
          <meshStandardMaterial color={accent} emissive={accent} emissiveIntensity={0.9} roughness={0.2} metalness={0.6} />
        </mesh>

        <mesh ref={ringBRef} rotation={[Math.PI / 3.1, -0.55, 0.4]}>
          <torusGeometry args={[2.56, 0.014, 12, 120]} />
          <meshBasicMaterial color={rim} transparent opacity={0.42} />
        </mesh>

        <mesh position={[-1.45, -0.58, 0.68]} rotation={[0.12, 0.42, -0.1]}>
          <boxGeometry args={[1.38, 0.88, 0.06]} />
          <meshPhysicalMaterial
            color="#0b2238"
            roughness={0.18}
            metalness={0.38}
            clearcoat={1}
            transparent
            opacity={0.78}
          />
        </mesh>

        <mesh position={[1.48, 0.62, -0.64]} rotation={[-0.08, -0.46, 0.14]}>
          <boxGeometry args={[1.28, 0.82, 0.06]} />
          <meshPhysicalMaterial
            color="#1c517a"
            roughness={0.22}
            metalness={0.35}
            clearcoat={1}
            transparent
            opacity={0.72}
          />
        </mesh>

        {animate && <OrbitalParticles count={140} color={rim} />}
      </group>
    </>
  );
}

export default function HeroScene3D({ mode = 'idle', lightsOn = true, hovered = false }) {
  const burstRef = useRef(0);

  return (
    <Canvas
      dpr={[1, 1.75]}
      camera={{ position: [0, 0, 5.9], fov: 42 }}
      gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }}
      style={{ width: '100%', height: '100%', cursor: 'pointer' }}
      onPointerDown={() => {
        burstRef.current = 1;
      }}
      aria-label="Objek 3D interaktif SignTalk AI"
    >
      <PrismRig mode={mode} animate={lightsOn} hovered={hovered} burstRef={burstRef} />
    </Canvas>
  );
}
