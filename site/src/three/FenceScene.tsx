import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { PerformanceMonitor, Sparkles } from '@react-three/drei';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react';
import * as THREE from 'three';
import type { Theme } from '../lib/theme';

/**
 * The hero: a low-poly picket fence at golden hour. One picket glows teal and
 * floats away (its reason is gone, so it is safe to remove). Another carries an
 * amber tag (under review). Pickets are instanced; the loop pauses off screen.
 */

const SPACING = 0.42;
const COUNT = 33; // pickets, centred on x = 0
const SAFE_INDEX = 19; // x ≈ 1.26
const REVIEW_INDEX = 12; // x ≈ -1.68
const PICKET_H = 1.55;
const RAIL_Y = [0.42, 1.12];

const xAt = (i: number) => (i - (COUNT - 1) / 2) * SPACING;

interface Palette {
  fog: string;
  ground: string;
  wood: string;
  rail: string;
  tuft: string;
  hemiSky: string;
  hemiGround: string;
  hemi: number;
  sun: string;
  sunIntensity: number;
  fill: string;
  tag: string;
}

const PALETTES: Record<Theme, Palette> = {
  light: {
    fog: '#fbfaf8',
    ground: '#ecdcc3',
    wood: '#dba468',
    rail: '#c48a4c',
    tuft: '#cdb784',
    hemiSky: '#fff1db',
    hemiGround: '#b78b5a',
    hemi: 1.1,
    sun: '#ffc27a',
    sunIntensity: 2.6,
    fill: '#ffe3bd',
    tag: '#f5a524',
  },
  dark: {
    fog: '#0c0b0a',
    ground: '#3a2e23',
    wood: '#8f7457',
    rail: '#66503b',
    tuft: '#4d4128',
    hemiSky: '#5c6a96',
    hemiGround: '#24180e',
    hemi: 0.75,
    sun: '#ffb070',
    sunIntensity: 1.5,
    fill: '#4a5a8a',
    tag: '#f5a524',
  },
};

function usePicketGeometry() {
  return useMemo(() => {
    const w = 0.26;
    const tip = 0.17;
    const shape = new THREE.Shape();
    shape.moveTo(-w / 2, 0);
    shape.lineTo(w / 2, 0);
    shape.lineTo(w / 2, PICKET_H - tip);
    shape.lineTo(0, PICKET_H);
    shape.lineTo(-w / 2, PICKET_H - tip);
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.06,
      bevelEnabled: true,
      bevelThickness: 0.012,
      bevelSize: 0.012,
      bevelSegments: 1,
    });
    geo.translate(0, 0, -0.03);
    geo.computeVertexNormals();
    return geo;
  }, []);
}

function Pickets({ palette, geometry }: { palette: Palette; geometry: THREE.BufferGeometry }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const indices = useMemo(
    () => Array.from({ length: COUNT }, (_, i) => i).filter((i) => i !== SAFE_INDEX),
    [],
  );

  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const m = new THREE.Object3D();
    const base = new THREE.Color(palette.wood);
    const c = new THREE.Color();
    indices.forEach((i, n) => {
      // Small, deterministic irregularities so it reads as hand-built.
      const wobble = Math.sin(i * 12.9898) * 0.5;
      m.position.set(xAt(i), -0.02 + Math.abs(wobble) * 0.05, 0.05);
      m.rotation.set(0, wobble * 0.04, wobble * 0.025);
      m.scale.set(1, 1 + wobble * 0.04, 1);
      m.updateMatrix();
      mesh.setMatrixAt(n, m.matrix);
      c.copy(base).offsetHSL(wobble * 0.01, wobble * 0.04, wobble * 0.05);
      mesh.setColorAt(n, c);
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [indices, palette.wood]);

  return (
    <instancedMesh ref={ref} args={[geometry, undefined, indices.length]} castShadow receiveShadow>
      <meshStandardMaterial flatShading roughness={0.85} metalness={0} />
    </instancedMesh>
  );
}

function Rails({ palette }: { palette: Palette }) {
  const length = COUNT * SPACING + 0.4;
  const posts = [-3, -1, 1, 3].map((k) => k * 4 * SPACING * 1.5);
  return (
    <group>
      {RAIL_Y.map((y) => (
        <mesh key={y} position={[0, y, -0.06]} castShadow receiveShadow>
          <boxGeometry args={[length, 0.11, 0.06]} />
          <meshStandardMaterial color={palette.rail} flatShading roughness={0.9} />
        </mesh>
      ))}
      {posts.map((x) => (
        <mesh key={x} position={[x, 0.8, -0.13]} castShadow receiveShadow>
          <boxGeometry args={[0.15, 1.6, 0.12]} />
          <meshStandardMaterial color={palette.rail} flatShading roughness={0.9} />
        </mesh>
      ))}
    </group>
  );
}

function Tufts({ palette }: { palette: Palette }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const count = 90;
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const m = new THREE.Object3D();
    let seed = 7;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    for (let i = 0; i < count; i++) {
      const x = (rand() - 0.5) * 16;
      let z = (rand() - 0.5) * 9;
      if (Math.abs(z) < 0.25) z += 0.5 * Math.sign(z || 1);
      const s = 0.35 + rand() * 0.55;
      m.position.set(x, 0.05 * s, z);
      m.rotation.set(0, rand() * Math.PI, (rand() - 0.5) * 0.4);
      m.scale.set(s, s * (0.8 + rand() * 0.8), s);
      m.updateMatrix();
      mesh.setMatrixAt(i, m.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  }, []);
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, count]} receiveShadow>
      <coneGeometry args={[0.05, 0.16, 4]} />
      <meshStandardMaterial color={palette.tuft} flatShading roughness={1} />
    </instancedMesh>
  );
}

function useRadialTexture(inner: number, mid: number) {
  return useMemo(() => {
    const size = 128;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(inner, 'rgba(255,255,255,1)');
    g.addColorStop(mid, 'rgba(255,255,255,0.35)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }, [inner, mid]);
}

type LabelRef = RefObject<HTMLSpanElement | null>;

/** Pins a DOM label (rendered outside the canvas) to a point in the scene. */
function LabelAnchor({ label, position }: { label: LabelRef; position: [number, number, number] }) {
  const anchor = useRef<THREE.Object3D>(null);
  const v = useMemo(() => new THREE.Vector3(), []);
  useFrame(({ camera, size }) => {
    const el = label.current;
    if (!el || !anchor.current) return;
    anchor.current.getWorldPosition(v).project(camera);
    const x = ((v.x + 1) / 2) * size.width;
    const y = ((1 - v.y) / 2) * size.height;
    el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -50%)`;
    el.style.opacity = '1';
  });
  return <object3D ref={anchor} position={position} />;
}

function SafePicket({
  geometry,
  animate,
  theme,
  label,
}: {
  geometry: THREE.BufferGeometry;
  animate: boolean;
  theme: Theme;
  label: LabelRef;
}) {
  const group = useRef<THREE.Group>(null);
  const glow = useRadialTexture(0, 0.35);
  const x = xAt(SAFE_INDEX);

  useFrame(({ clock }) => {
    const g = group.current;
    if (!g || !animate) return;
    const t = clock.getElapsedTime();
    // Rise out of the fence once, then hover.
    const rise = Math.min(1, Math.max(0, (t - 0.6) / 2.2));
    const eased = 1 - Math.pow(1 - rise, 3);
    g.position.y = eased * 0.55 + Math.sin(t * 1.1) * 0.05 * eased;
    g.position.z = 0.05 + eased * 0.25;
    g.rotation.z = Math.sin(t * 0.7) * 0.05 * eased;
    g.rotation.y = Math.sin(t * 0.5) * 0.18 * eased;
  });

  return (
    <group ref={group} position={[x, animate ? 0 : 0.55, animate ? 0.05 : 0.3]}>
      <mesh geometry={geometry} castShadow>
        <meshStandardMaterial
          color={theme === 'dark' ? '#4fb8d6' : '#56bfdc'}
          emissive="#1aa3c9"
          emissiveIntensity={theme === 'dark' ? 1.1 : 0.85}
          flatShading
          roughness={0.5}
        />
      </mesh>
      <sprite position={[0, 0.8, -0.05]} scale={[1.9, 2.6, 1]}>
        <spriteMaterial
          map={glow}
          color="#5fd0ee"
          transparent
          opacity={theme === 'dark' ? 0.55 : 0.6}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </sprite>
      <pointLight
        position={[0, 0.8, 0.35]}
        color="#3cc3e6"
        intensity={theme === 'dark' ? 2.2 : 1.2}
        distance={2.4}
        decay={2}
      />
      {animate && (
        <Sparkles
          count={14}
          scale={[0.8, 1.8, 0.6]}
          position={[0, 0.9, 0]}
          size={2.2}
          speed={0.3}
          color="#8fe3f7"
          opacity={0.8}
        />
      )}
      <LabelAnchor label={label} position={[0, PICKET_H + 0.2, 0]} />
    </group>
  );
}

function ReviewTag({
  palette,
  animate,
  label,
}: {
  palette: Palette;
  animate: boolean;
  label: LabelRef;
}) {
  const pivot = useRef<THREE.Group>(null);
  const x = xAt(REVIEW_INDEX);
  useFrame(({ clock }) => {
    if (!pivot.current || !animate) return;
    const t = clock.getElapsedTime();
    pivot.current.rotation.z = Math.sin(t * 1.4) * 0.16;
    pivot.current.rotation.x = Math.sin(t * 0.9 + 1) * 0.05;
  });
  return (
    <group position={[x, 1.32, 0.1]} scale={1.6}>
      <mesh>
        <sphereGeometry args={[0.022, 6, 6]} />
        <meshStandardMaterial color="#5a4632" metalness={0.4} roughness={0.5} />
      </mesh>
      <group ref={pivot}>
        <mesh position={[0, -0.09, 0.012]}>
          <cylinderGeometry args={[0.005, 0.005, 0.18, 4]} />
          <meshStandardMaterial color="#6b5235" />
        </mesh>
        <mesh position={[0, -0.25, 0.02]} castShadow>
          <boxGeometry args={[0.24, 0.15, 0.018]} />
          <meshStandardMaterial
            color={palette.tag}
            emissive="#c86a00"
            emissiveIntensity={0.25}
            flatShading
            roughness={0.6}
          />
        </mesh>
        <mesh position={[0, -0.2, 0.031]}>
          <circleGeometry args={[0.014, 8]} />
          <meshStandardMaterial color="#7a3d00" />
        </mesh>
      </group>
      <LabelAnchor label={label} position={[-0.02, -0.5, 0.1]} />
    </group>
  );
}

const pointer = { x: 0, y: 0 };

function CameraRig({ animate }: { animate: boolean }) {
  const { camera, size } = useThree();
  const narrow = size.width / size.height < 1.1;
  const base = useMemo(
    () => (narrow ? new THREE.Vector3(2.4, 2.3, 10.5) : new THREE.Vector3(3.8, 2.2, 8.6)),
    [narrow],
  );
  const target = useMemo(
    () => new THREE.Vector3(narrow ? 0.3 : 0.2, narrow ? 0.6 : 0.45, 0),
    [narrow],
  );
  const tmp = useMemo(() => new THREE.Vector3(), []);

  useEffect(() => {
    camera.position.copy(base);
    camera.lookAt(target);
  }, [camera, base, target]);

  useEffect(() => {
    if (!animate) return;
    const onMove = (e: PointerEvent) => {
      pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
      pointer.y = (e.clientY / window.innerHeight) * 2 - 1;
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => window.removeEventListener('pointermove', onMove);
  }, [animate]);

  useFrame(({ clock }, delta) => {
    if (!animate) return;
    const t = clock.getElapsedTime();
    tmp.set(
      base.x + pointer.x * 0.9 + Math.sin(t * 0.12) * 0.5,
      base.y - pointer.y * 0.35 + Math.sin(t * 0.17) * 0.06,
      base.z + Math.cos(t * 0.12) * 0.3,
    );
    camera.position.lerp(tmp, 1 - Math.exp(-delta * 2.2));
    camera.lookAt(target);
  });
  return null;
}

/** Ground disc whose edge fades to transparent, so it melts into the page. */
function Ground({ palette }: { palette: Palette }) {
  const alpha = useRadialTexture(0.3, 0.7);
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
      <circleGeometry args={[16, 48]} />
      <meshStandardMaterial
        color={palette.ground}
        roughness={1}
        alphaMap={alpha}
        transparent
        depthWrite={false}
      />
    </mesh>
  );
}

function Scene({
  theme,
  animate,
  labels,
}: {
  theme: Theme;
  animate: boolean;
  labels: { safe: LabelRef; review: LabelRef };
}) {
  const palette = PALETTES[theme];
  const geometry = usePicketGeometry();
  return (
    <>
      <fog attach="fog" args={[palette.fog, 9, 21]} />
      <hemisphereLight args={[palette.hemiSky, palette.hemiGround, palette.hemi]} />
      <directionalLight
        position={[-6, 3.4, 3.5]}
        color={palette.sun}
        intensity={palette.sunIntensity}
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-bias={-0.0005}
        shadow-normalBias={0.02}
        shadow-camera-left={-8}
        shadow-camera-right={8}
        shadow-camera-top={5}
        shadow-camera-bottom={-5}
        shadow-camera-near={0.5}
        shadow-camera-far={20}
      />
      <directionalLight
        position={[5, 2, 6]}
        color={palette.fill}
        intensity={theme === 'dark' ? 0.35 : 0.5}
      />

      <Ground palette={palette} />

      <Pickets palette={palette} geometry={geometry} />
      <Rails palette={palette} />
      <Tufts palette={palette} />
      <SafePicket geometry={geometry} animate={animate} theme={theme} label={labels.safe} />
      <ReviewTag palette={palette} animate={animate} label={labels.review} />
      <CameraRig animate={animate} />
    </>
  );
}

export interface FenceSceneProps {
  theme: Theme;
  /** False for prefers-reduced-motion: render one still frame. */
  animate: boolean;
  /** False while the hero is off screen, to stop the render loop. */
  visible: boolean;
  onReady?: () => void;
}

export default function FenceScene({ theme, animate, visible, onReady }: FenceSceneProps) {
  const [dpr, setDpr] = useState<[number, number]>([1, 2]);
  const safe = useRef<HTMLSpanElement>(null);
  const review = useRef<HTMLSpanElement>(null);
  const labels = useMemo(() => ({ safe, review }), []);
  return (
    <div className="scene-root">
      <Canvas
        shadows="percentage"
        dpr={dpr}
        frameloop={!animate ? 'demand' : visible ? 'always' : 'never'}
        camera={{ fov: 34, near: 0.1, far: 60, position: [3.8, 2.2, 8.6] }}
        gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }}
        onCreated={({ gl }) => {
          gl.setClearColor(0x000000, 0);
          onReady?.();
        }}
        aria-hidden="true"
      >
        <PerformanceMonitor onDecline={() => setDpr([1, 1.25])} />
        <Scene theme={theme} animate={animate} labels={labels} />
      </Canvas>
      <div className="scene-labels" aria-hidden="true">
        <span ref={safe} className="scene-label scene-label-safe">
          Safe to remove
        </span>
        <span ref={review} className="scene-label scene-label-review">
          Under review
        </span>
      </div>
    </div>
  );
}
