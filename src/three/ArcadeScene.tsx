import { Component, Suspense, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Environment, Lightformer } from '@react-three/drei';
import gsap from 'gsap';
import { STEPS, useStore, type StepId } from '../store';
import { ArcadeModel, MODEL_URL } from './ArcadeModel';
import { CabinetView } from './CabinetView';
import { buildFallbackCabinet } from './FallbackCabinet';
import type { CabinetInfo } from './cabinetShared';

/* ───────────────────────── model availability + error boundary ───────────────────────── */

function useModelStatus(): 'checking' | 'ok' | 'missing' {
  const [status, setStatus] = useState<'checking' | 'ok' | 'missing'>('checking');
  useEffect(() => {
    let alive = true;
    fetch(MODEL_URL, { method: 'HEAD' })
      .then((r) => {
        const type = r.headers.get('content-type') ?? '';
        // Vite/SPA servers answer missing files with index.html (200) → treat as missing.
        if (alive) setStatus(r.ok && !type.includes('text/html') ? 'ok' : 'missing');
      })
      .catch(() => alive && setStatus('missing'));
    return () => {
      alive = false;
    };
  }, []);
  return status;
}

class ModelBoundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(err: unknown) {
    if (import.meta.env.DEV) console.warn('[arcade] could not load model, using procedural fallback.', err);
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

function FallbackCabinet({ onInfo }: { onInfo: (i: CabinetInfo) => void }) {
  const built = useMemo(() => buildFallbackCabinet(useStore.getState().style), []);
  return <CabinetView built={built} onInfo={onInfo} />;
}

/* ───────────────────────── volumetric multi-color GLSL cloud aura ───────────────────────── */

const CLOUD_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const CLOUD_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uIntensity;
  varying vec2 vUv;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
    for (int i = 0; i < 3; i++) {
      v += a * noise(p);
      p = rot * p * 2.03;
      a *= 0.5;
    }
    return v;
  }

  float lobeField(vec2 p, vec2 center, vec2 radii, float turb) {
    vec2 q = (p - center) / radii;
    float d2 = dot(q, q);
    return exp(-d2 * (1.42 - 0.35 * turb));
  }

  void main() {
    // Map plane UVs [0..1] into world-space offsets around (0, 1.72, -0.92)
    vec2 pos = vec2((vUv.x - 0.5) * 8.4, (vUv.y - 0.5) * 6.8);

    float t = uTime * 0.16;
    float n1 = fbm(pos * 0.72 + vec2(t * 0.4, -t * 0.25));
    float n2 = fbm(pos * 1.25 - vec2(t * 0.32, t * 0.38) + n1 * 0.6);
    vec2 warp = vec2(n1 - 0.5, n2 - 0.5) * 0.42;
    vec2 p = pos + warp;

    // Vibrant multi-color palette
    vec3 cPink   = vec3(1.0, 0.02, 0.50);  // #ff007f hot magenta / neon pink
    vec3 cViolet = vec3(0.55, 0.22, 0.90); // #8c38e6 electric violet / purple
    vec3 cCyan   = vec3(0.0, 0.62, 1.0);   // #009eff electric sky-blue / cyan

    // Animated drifting positions for lush overlapping organic lobes on BOTH sides
    vec2 drift1 = vec2(sin(t * 1.1) * 0.08, cos(t * 0.9) * 0.07);
    vec2 drift2 = vec2(cos(t * 0.85) * 0.09, sin(t * 1.2) * 0.06);

    vec3 accum = vec3(0.0);

    // Left lobes: magenta + cyan-blue + violet weaving organically
    accum += cPink   * lobeField(p, vec2(-1.02, -0.05) + drift1, vec2(1.08, 1.05), n1) * 0.92;
    accum += cCyan   * lobeField(p, vec2(-0.84,  0.68) - drift2, vec2(0.95, 0.90), n2) * 0.76;
    accum += cViolet * lobeField(p, vec2(-1.08, -0.66) + drift2, vec2(0.95, 0.85), n1) * 0.72;

    // Right lobes: electric blue + magenta + violet weaving organically
    accum += cCyan   * lobeField(p, vec2( 1.02, -0.04) - drift1, vec2(1.08, 1.05), n2) * 0.92;
    accum += cPink   * lobeField(p, vec2( 0.86,  0.66) + drift2, vec2(0.95, 0.90), n1) * 0.82;
    accum += cViolet * lobeField(p, vec2( 1.08, -0.64) - drift2, vec2(0.95, 0.85), n2) * 0.72;

    // Upper marquee crown & central backlit core
    accum += mix(cViolet, cPink, 0.45) * lobeField(p, vec2(0.0, 1.06) + drift1 * 0.6, vec2(1.38, 0.82), n1) * 0.86;
    accum += mix(cViolet, cCyan, 0.35) * lobeField(p, vec2(0.0, 0.14), vec2(1.22, 1.12), n2) * 0.56;

    // Softly modulate cloud texture & feather cleanly to pure #000000 near outer edges
    float cloudTex = 0.78 + 0.34 * n2;
    float edgeMask = smoothstep(0.5, 0.33, abs(vUv.x - 0.5)) * smoothstep(0.5, 0.33, abs(vUv.y - 0.5));
    float floorFade = smoothstep(-2.1, -0.82, pos.y);
    float outerRadial = smoothstep(2.45, 0.65, length(vec2(pos.x * 0.86, pos.y * 0.88)));

    vec3 col = accum * cloudTex * edgeMask * floorFade * outerRadial * uIntensity;
    // Soft highlight compression so overlapping lobes stay lush & saturated without blowing out white
    col = col / (1.0 + col * 0.22);

    float alpha = clamp(max(col.r, max(col.g, col.b)), 0.0, 1.0);
    gl_FragColor = vec4(col, alpha);
  }
`;

function VolumetricCloudAura() {
  const step = useStore((s) => s.step);
  const meshRef = useRef<THREE.Mesh>(null);
  const matRef = useRef<THREE.ShaderMaterial>(null);
  const uniforms = useMemo(() => ({ uTime: { value: 0 }, uIntensity: { value: 0.7 } }), []);

  useFrame(({ clock }, rawDelta) => {
    if (!matRef.current) return;
    const dt = Math.min(rawDelta, 0.05);
    matRef.current.uniforms.uTime.value = clock.elapsedTime;
    const targetIntensity = step === 0 ? 0.5 : step === 1 ? 1.26 : 1.12;
    matRef.current.uniforms.uIntensity.value = THREE.MathUtils.lerp(
      matRef.current.uniforms.uIntensity.value,
      targetIntensity,
      1 - Math.exp(-3.2 * dt),
    );
    if (meshRef.current) {
      const targetScale = step === 1 ? 1.16 : 1.0;
      const nextS = THREE.MathUtils.lerp(meshRef.current.scale.x, targetScale, 1 - Math.exp(-3.5 * dt));
      meshRef.current.scale.set(nextS, nextS, 1);
      meshRef.current.position.y = THREE.MathUtils.lerp(meshRef.current.position.y, step === 1 ? 1.88 : 1.72, 1 - Math.exp(-3.5 * dt));
    }
  });

  return (
    <mesh ref={meshRef} position={[0, 1.72, -0.92]} renderOrder={1}>
      <planeGeometry args={[8.4, 6.8]} />
      <shaderMaterial
        ref={matRef}
        vertexShader={CLOUD_VERT}
        fragmentShader={CLOUD_FRAG}
        uniforms={uniforms}
        transparent
        blending={THREE.AdditiveBlending}
        depthWrite={false}
        toneMapped={false}
      />
    </mesh>
  );
}

function Lights() {
  return (
    <>
      <ambientLight intensity={0.14} color="#8e8aff" />
      {/* Left hot-pink cabinet edge rim + soft front-left sheen */}
      <pointLight position={[-2.1, 2.05, -0.45]} color="#ff1e8e" intensity={18} distance={6.5} decay={2} />
      <pointLight position={[-1.85, 1.65, 1.4]} color="#ff3aa0" intensity={6.5} distance={5.5} decay={2} />
      {/* Right electric-cyan cabinet edge rim + soft front-right sheen */}
      <pointLight position={[2.1, 2.05, -0.45]} color="#00a2ff" intensity={18} distance={6.5} decay={2} />
      <pointLight position={[1.85, 1.65, 1.4]} color="#1eb4ff" intensity={6.5} distance={5.5} decay={2} />
      {/* Soft top-down key highlight across the control deck & joystick */}
      <spotLight position={[0, 3.25, 2.3]} angle={0.48} penumbra={1} color="#f5e8ff" intensity={7} distance={8} decay={2} target-position={[0, 1.15, 0.52]} />
      <Environment resolution={128} frames={1} environmentIntensity={0.62}>
        <Lightformer form="rect" intensity={2.8} color="#ff1e8e" position={[-4.5, 1.9, 0.7]} rotation-y={Math.PI / 2} scale={[4, 7, 1]} />
        <Lightformer form="rect" intensity={2.8} color="#00a2ff" position={[4.5, 1.9, 0.7]} rotation-y={-Math.PI / 2} scale={[4, 7, 1]} />
        <Lightformer form="rect" intensity={1.15} color="#ffffff" position={[0, 5, 2.2]} rotation-x={Math.PI / 2} scale={[6, 3, 1]} />
      </Environment>
    </>
  );
}

/* ───────────────────────── 3D PRESS / START curved arc meshes ───────────────────────── */

function createPedestalFadeTexture(): THREE.CanvasTexture {
  const W = 256;
  const H = 256;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d')!;

  // Vertical fade: transparent at top (control deck lip) -> solid #000000 at bottom
  const vGrad = g.createLinearGradient(0, 0, 0, H);
  vGrad.addColorStop(0.0, 'rgba(0, 0, 0, 0)');
  vGrad.addColorStop(0.32, 'rgba(0, 0, 0, 0.92)');
  vGrad.addColorStop(0.55, 'rgba(0, 0, 0, 1)');
  vGrad.addColorStop(1.0, 'rgba(0, 0, 0, 1)');
  g.fillStyle = vGrad;
  g.fillRect(0, 0, W, H);

  // Horizontal feather mask so the pedestal fade NEVER creates a hard side edge over the aura
  g.globalCompositeOperation = 'destination-in';
  const hGrad = g.createLinearGradient(0, 0, W, 0);
  hGrad.addColorStop(0.0, 'rgba(0, 0, 0, 0)');
  hGrad.addColorStop(0.16, 'rgba(0, 0, 0, 1)');
  hGrad.addColorStop(0.84, 'rgba(0, 0, 0, 1)');
  hGrad.addColorStop(1.0, 'rgba(0, 0, 0, 0)');
  g.fillStyle = hGrad;
  g.fillRect(0, 0, W, H);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Fades out the lower cabinet pedestal below the control deck ONLY during the zoomed-out
 * PRESS START state so the cabinet matches the sleek compact bartop silhouette.
 */
function PedestalFade() {
  const step = useStore((s) => s.step);
  const matRef = useRef<THREE.MeshBasicMaterial>(null);
  const meshRef = useRef<THREE.Mesh>(null);
  const tex = useMemo(() => createPedestalFadeTexture(), []);
  useEffect(() => () => tex.dispose(), [tex]);

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const target = step === 1 ? 1 : 0;
    if (matRef.current && meshRef.current) {
      matRef.current.opacity = THREE.MathUtils.lerp(matRef.current.opacity, target, 1 - Math.exp(-5.0 * dt));
      meshRef.current.visible = matRef.current.opacity > 0.01;
    }
  });

  return (
    <mesh ref={meshRef} position={[0, 0.44, 0.72]} renderOrder={3} visible={false}>
      <planeGeometry args={[1.46, 1.16]} />
      <meshBasicMaterial ref={matRef} map={tex} transparent opacity={0} depthTest={false} depthWrite={false} toneMapped={false} />
    </mesh>
  );
}

function drawTrackedText(
  c: CanvasRenderingContext2D,
  word: string,
  anchorX: number,
  y: number,
  align: 'left' | 'right',
  tracking: number,
) {
  const chars = [...word];
  const widths = chars.map((ch) => c.measureText(ch).width);
  const totalW = widths.reduce((a, b) => a + b, 0) + tracking * Math.max(0, chars.length - 1);
  let cursor = align === 'left' ? anchorX : anchorX - totalW;
  c.textAlign = 'left';
  for (let i = 0; i < chars.length; i++) {
    c.fillText(chars[i], cursor, y);
    cursor += widths[i] + tracking;
  }
}

function createWordTexture(word: string, side: 'left' | 'right'): THREE.CanvasTexture {
  const W = 1024;
  const H = 400;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;

  const draw = () => {
    const c = canvas.getContext('2d')!;
    c.clearRect(0, 0, W, H);
    const family = '"Black Han Sans", "Archivo Black", sans-serif';
    const xStretch = 1.14; // Wide, ultra-chunky blocky geometric proportions
    const tracking = 14;
    // Left word ("PRESS") is right-aligned near W - 22; right word ("START") is left-aligned near 22.
    const align: 'left' | 'right' = side === 'left' ? 'right' : 'left';
    let fontSize = 375;
    c.font = `400 ${fontSize}px ${family}`;
    const measureTracked = () =>
      [...word].reduce((sum, ch) => sum + c.measureText(ch).width, 0) + tracking * (word.length - 1);

    const maxW = (W * 0.90) / xStretch;
    const measured = measureTracked();
    if (measured > maxW) fontSize = Math.floor((fontSize * maxW) / measured);
    c.font = `400 ${fontSize}px ${family}`;
    c.textBaseline = 'middle';

    const anchorX = (side === 'left' ? W - 22 : 22) / xStretch;
    const y = H * 0.52;

    c.save();
    c.scale(xStretch, 1);

    // Soft rose-pink / white outer glow layers
    c.save();
    c.shadowColor = 'rgba(210, 95, 175, 0.24)';
    c.shadowBlur = 38;
    c.fillStyle = 'rgba(243, 209, 228, 0.65)';
    drawTrackedText(c, word, anchorX, y, align, tracking);
    c.restore();

    c.save();
    c.shadowColor = 'rgba(243, 185, 220, 0.45)';
    c.shadowBlur = 20;
    c.fillStyle = '#F3D1E4';
    drawTrackedText(c, word, anchorX, y, align, tracking);
    c.restore();

    // Soft pale blush-pink base fill (#F3D1E4)
    c.fillStyle = '#F3D1E4';
    drawTrackedText(c, word, anchorX, y, align, tracking);

    c.restore();

    // Inner-edge aura color bleed:
    // Left PRESS inner S gets magenta/violet-pink tint; Right START inner S gets cool electric-blue/periwinkle tint.
    c.save();
    c.globalCompositeOperation = 'source-atop';
    if (side === 'left') {
      const bleed = c.createLinearGradient(W * 0.72, 0, W, 0);
      bleed.addColorStop(0, 'rgba(255, 85, 200, 0)');
      bleed.addColorStop(0.55, 'rgba(240, 105, 210, 0.20)');
      bleed.addColorStop(1, 'rgba(235, 80, 200, 0.42)');
      c.fillStyle = bleed;
    } else {
      const bleed = c.createLinearGradient(0, 0, W * 0.28, 0);
      bleed.addColorStop(0, 'rgba(110, 175, 255, 0.44)');
      bleed.addColorStop(0.45, 'rgba(145, 165, 255, 0.22)');
      bleed.addColorStop(1, 'rgba(110, 175, 255, 0)');
      c.fillStyle = bleed;
    }
    c.fillRect(0, 0, W, H);
    c.restore();

    tex.needsUpdate = true;
  };

  draw();
  if (document.fonts) {
    void (async () => {
      try {
        await document.fonts.load('400 220px "Black Han Sans"');
        await document.fonts.ready;
      } catch {
        // Fallback already drawn
      }
      draw();
    })();
  }
  return tex;
}

/**
 * Builds a flanking 3D plane angled at 40° toward the viewer (using THREE.MathUtils.degToRad):
 * - Spans ~86% of viewport width (~7.6%–40.7% on left, ~59.3%–92.4% on right)
 * - Outer P/T reach ~36.5% viewport height; inner S/S taper to ~19% (~52% of outer height)
 * - Top edge slopes steeply inward while bottom edge stays flatter (vanishing point ~56%–58% Y)
 */
function createCurvedWordGeometry(side: 'left' | 'right'): THREE.BufferGeometry {
  const segX = 24;
  const segY = 2;
  const baseH = 1.56;
  const planeW = 3.18;
  const yawRad = THREE.MathUtils.degToRad(40);
  const cosA = Math.cos(yawRad);
  const sinA = Math.sin(yawRad);

  const geo = new THREE.PlaneGeometry(1, baseH, segX, segY);
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  const sign = side === 'left' ? -1 : 1;

  for (let i = 0; i < pos.count; i++) {
    const u = uv.getX(i);
    // t = 0 at the inner edge (S), t = 1 at the outer edge (P / T)
    const t = side === 'left' ? 1 - u : u;

    // 40° inward angle with subtle concave arc
    const x = sign * (0.96 + planeW * cosA * t);
    const z = -0.18 + planeW * sinA * t + 0.12 * t * (1 - t);

    // Taper smoothly from ~19% viewport height at inner S to ~36.5% at outer P/T
    const yScale = 0.88 + 0.44 * Math.pow(t, 0.92);
    // Raise outer midpoint relative to inner S so top slopes steeply inward while bottom stays flatter
    const yCenterOffset = 0.20 * t;
    const y = pos.getY(i) * yScale + yCenterOffset;

    pos.setXYZ(i, x, y, z);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

function PressStartMeshes() {
  const step = useStore((s) => s.step);
  const { size } = useThree();
  const groupRef = useRef<THREE.Group>(null);
  const leftMeshRef = useRef<THREE.Mesh>(null);
  const rightMeshRef = useRef<THREE.Mesh>(null);
  const leftMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const rightMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const prevStepRef = useRef(step);

  const animRef = useRef({ opacity: 0, xShift: -0.62, zShift: -0.35, scale: 0.72 });

  const leftTex = useMemo(() => createWordTexture('PRESS', 'left'), []);
  const rightTex = useMemo(() => createWordTexture('START', 'right'), []);
  const leftGeo = useMemo(() => createCurvedWordGeometry('left'), []);
  const rightGeo = useMemo(() => createCurvedWordGeometry('right'), []);

  useEffect(() => {
    return () => {
      leftTex.dispose();
      rightTex.dispose();
      leftGeo.dispose();
      rightGeo.dispose();
    };
  }, [leftTex, rightTex, leftGeo, rightGeo]);

  const aspect = size.width / Math.max(1, size.height);
  const portrait = aspect < 0.95;
  const xSpanScale = aspect >= 1.35 ? Math.min(1.24, Math.max(0.84, aspect / 1.78)) : portrait ? 0.69 : Math.max(0.68, aspect / 1.48);
  const ySpanScale = aspect >= 1.35 ? 1.0 : portrait ? 0.82 : xSpanScale;

  useEffect(() => {
    const prev = prevStepRef.current;
    prevStepRef.current = step;
    const a = animRef.current;
    gsap.killTweensOf(a);

    if (step === 1) {
      // Wait for the 360° cabinet spin to land, then suddenly pop PRESS & START outward from behind the cabinet!
      if (prev !== 1) {
        a.opacity = 0;
        a.xShift = -0.62;
        a.zShift = -0.35;
        a.scale = 0.72;
      }
      const popDelay = prev === 0 ? 2.08 : 0.16;
      gsap.to(a, {
        opacity: 1,
        duration: 0.22,
        delay: popDelay,
        ease: 'power2.out',
      });
      gsap.to(a, {
        xShift: 0,
        zShift: 0,
        scale: 1,
        duration: 0.48,
        delay: popDelay,
        ease: 'back.out(1.85)',
      });
    } else if (prev === 1 && step >= 2) {
      // Exit on click/start: sweep PRESS outward left & START outward right past the camera
      gsap.to(a, {
        opacity: 0,
        xShift: 2.35,
        zShift: 1.6,
        scale: 1.08,
        duration: 0.78,
        ease: 'power3.inOut',
      });
    } else {
      gsap.to(a, {
        opacity: 0,
        duration: 0.28,
        ease: 'power2.out',
      });
    }
    return () => {
      gsap.killTweensOf(a);
    };
  }, [step]);

  useFrame(() => {
    const a = animRef.current;
    if (groupRef.current) {
      groupRef.current.visible = a.opacity > 0.004;
      groupRef.current.scale.set(xSpanScale * a.scale, ySpanScale * a.scale, 1);
    }
    if (leftMeshRef.current) {
      leftMeshRef.current.position.set(-a.xShift, 0, a.zShift);
    }
    if (rightMeshRef.current) {
      rightMeshRef.current.position.set(a.xShift, 0, a.zShift);
    }
    if (leftMatRef.current) leftMatRef.current.opacity = a.opacity;
    if (rightMatRef.current) rightMatRef.current.opacity = a.opacity;
  });

  return (
    <group ref={groupRef} position={[0, 1.48, 0]} visible={false}>
      <mesh ref={leftMeshRef} geometry={leftGeo} renderOrder={2}>
        <meshBasicMaterial
          ref={leftMatRef}
          map={leftTex}
          transparent
          opacity={0}
          depthTest
          depthWrite={false}
          toneMapped={false}
          side={THREE.DoubleSide}
        />
      </mesh>
      <mesh ref={rightMeshRef} geometry={rightGeo} renderOrder={2}>
        <meshBasicMaterial
          ref={rightMatRef}
          map={rightTex}
          transparent
          opacity={0}
          depthTest
          depthWrite={false}
          toneMapped={false}
          side={THREE.DoubleSide}
        />
      </mesh>
    </group>
  );
}

/* ───────────────────────── front-on camera choreography ───────────────────────── */

interface Pose {
  px: number;
  py: number;
  pz: number;
  tx: number;
  ty: number;
  tz: number;
  par: number; // parallax amplitude
}

function computePose(step: StepId, info: CabinetInfo, aspect: number, fovDeg: number): Pose {
  const t = Math.tan(THREE.MathUtils.degToRad(fovDeg) / 2);
  const portrait = aspect < 0.95;
  const sc = info.screen;
  const normal = new THREE.Vector3(0, 0, 1).applyQuaternion(sc.quat);
  const fit = (w: number, h: number, m = 1) => Math.max((h * m) / (2 * t), (w * m) / (2 * t * aspect));
  const cover = (w: number, h: number) => Math.min(h / (2 * t), w / (2 * t * aspect));
  const out = (pos: THREE.Vector3, target: THREE.Vector3, par: number): Pose => ({
    px: pos.x,
    py: pos.y,
    pz: pos.z,
    tx: target.x,
    ty: target.y,
    tz: target.z,
    par,
  });

  if (step === 'intro') {
    // Tightly frame the live 3D CRT monitor with a subtle natural backward perspective tilt
    const d = portrait ? fit(sc.w * 0.88, sc.h * 0.95) : cover(sc.w, sc.h) * 0.84;
    const tiltDir = new THREE.Vector3(-0.075, -0.055, 1).normalize();
    return out(sc.pos.clone().addScaledVector(tiltDir, d), sc.pos.clone(), 0.02);
  }

  if (step === 'reveal') {
    const H = info.height;
    const d = fit(portrait ? 5.2 : info.width * 1.45, H * 1.8);
    return out(new THREE.Vector3(0, H * 0.58, d + info.depth * 0.35), new THREE.Vector3(0, H * 0.54, 0), portrait ? 0.08 : 0.16);
  }

  if (step === 'finale') {
    // Dramatic tight close-up zoom onto the CRT screen for the Private PC portal
    const d = fit(sc.w, sc.h, portrait ? 1.08 : 1.12);
    return out(sc.pos.clone().addScaledVector(normal, d), sc.pos.clone(), 0.025);
  }

  // Active arcade chapters (audio, photos, message):
  // Dead-center straight-on (x = 0, zero yaw), zoomed closer so the CRT screen is large and
  // effortlessly readable while keeping the full control deck + front lip framed near the bottom.
  const yLow = info.height * 0.292; // ~0.876 (just below deck front lip + bottom HUD dots)
  const yHigh = info.height * 0.835; // ~2.505 (top marquee crops cleanly near top edge)
  const spanH = yHigh - yLow;
  const spanW = portrait ? info.width * 0.98 : info.width * 1.12;
  const zFront = info.depth * 0.54;
  const d = fit(spanW, spanH, 1.0);
  const midY = (yLow + yHigh) * 0.5;
  return out(
    new THREE.Vector3(0, midY + 0.03, zFront + d),
    new THREE.Vector3(0, midY - 0.02, 0.22),
    0.025,
  );
}

function CameraRig({ info }: { info: CabinetInfo | null }) {
  const { camera, size } = useThree();
  const step = useStore((s) => s.step);
  // Start directly at the tilted 3D CRT opening behind the LOADING overlay
  const pose = useRef<Pose>({ px: -0.06, py: 1.83, pz: 1.15, tx: 0, ty: 1.875, tz: 0.326, par: 0.02 });
  const prevStep = useRef<number | null>(null);
  const look = useMemo(() => new THREE.Vector3(), []);

  useEffect(() => {
    if (!info) return;
    const persp = camera as THREE.PerspectiveCamera;
    const target = computePose(STEPS[step], info, size.width / size.height, persp.fov);
    if (prevStep.current === null) {
      Object.assign(pose.current, target);
    } else if (prevStep.current !== step) {
      const isZoomTransition =
        (prevStep.current === 0 && step === 1) ||
        (prevStep.current === 1 && step === 0) ||
        (prevStep.current === 1 && step === 2) ||
        (prevStep.current === 2 && step === 1) ||
        STEPS[step] === 'finale' ||
        STEPS[prevStep.current] === 'finale';
      gsap.to(pose.current, {
        ...target,
        duration: isZoomTransition ? (prevStep.current <= 1 && step <= 1 ? 2.3 : 1.45) : 0.85,
        ease: 'power3.inOut',
        overwrite: true,
      });
    } else {
      gsap.to(pose.current, { ...target, duration: 0.45, ease: 'power2.out', overwrite: true });
    }
    prevStep.current = step;
    const poseTarget = pose.current;
    return () => {
      gsap.killTweensOf(poseTarget);
    };
  }, [step, info, size.width, size.height, camera]);

  useFrame((state) => {
    const p = pose.current;
    const k = p.par;
    camera.position.set(p.px + state.pointer.x * k, p.py + state.pointer.y * k * 0.5, p.pz);
    look.set(p.tx, p.ty, p.tz);
    camera.lookAt(look);
  });
  return null;
}

/* ───────────────────────── shader & texture pre-warming ───────────────────────── */

function ScenePrewarmer({ info }: { info: CabinetInfo | null }) {
  const { gl, scene, camera } = useThree();
  const doneRef = useRef(false);

  useEffect(() => {
    if (!info || doneRef.current) return;
    doneRef.current = true;

    const hidden: THREE.Object3D[] = [];
    scene.traverse((obj) => {
      if (!obj.visible) {
        hidden.push(obj);
        obj.visible = true;
      }
      const mat = (obj as THREE.Mesh).material;
      const mats = Array.isArray(mat) ? mat : [mat];
      for (const m of mats) {
        if (!m) continue;
        const std = m as THREE.MeshStandardMaterial;
        if (std.map) gl.initTexture(std.map);
        if (std.emissiveMap) gl.initTexture(std.emissiveMap);
        if (std.roughnessMap) gl.initTexture(std.roughnessMap);
        if (std.bumpMap) gl.initTexture(std.bumpMap);
      }
    });

    gl.compile(scene, camera);

    for (const obj of hidden) obj.visible = false;
    useStore.getState().setSceneReady(true);
  }, [info, gl, scene, camera]);

  return null;
}

/* ───────────────────────── scene ───────────────────────── */

export function ArcadeScene() {
  const [info, setInfo] = useState<CabinetInfo | null>(null);
  const status = useModelStatus();
  const onInfo = useCallback((i: CabinetInfo) => setInfo(i), []);
  const fallback = <FallbackCabinet onInfo={onInfo} />;
  const maxDpr = typeof window !== 'undefined' && window.innerWidth < 768 ? 1.5 : 2;

  return (
    <div className="absolute inset-0 bg-black">
      <Canvas
        dpr={[1, maxDpr]}
        camera={{ fov: 35, near: 0.05, far: 60, position: [0, 1.6, 7] }}
        gl={{ antialias: true, powerPreference: 'high-performance' }}
      >
        <color attach="background" args={['#000000']} />
        <Lights />
        <VolumetricCloudAura />
        <PressStartMeshes />
        <PedestalFade />
        {status === 'ok' && (
          <ModelBoundary fallback={fallback}>
            <Suspense fallback={null}>
              <ArcadeModel style={useStore.getState().style} onInfo={onInfo} />
            </Suspense>
          </ModelBoundary>
        )}
        {status === 'missing' && fallback}
        <CameraRig info={info} />
        <ScenePrewarmer info={info} />
      </Canvas>
    </div>
  );
}
