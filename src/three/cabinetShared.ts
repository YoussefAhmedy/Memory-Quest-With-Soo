import * as THREE from 'three';
import gsap from 'gsap';
import { experienceConfig, type CabinetStyle } from '../config/experienceConfig';
import type { ControlRole } from '../lib/controls';

export type ButtonColor = 'white' | 'green' | 'red' | 'blue' | 'yellow';
export type ButtonLabel = 'A' | 'B' | 'C' | 'D';

export const BUTTON_HEX: Record<ButtonColor, string> = {
  white: '#ffffff',
  green: '#22e05a',
  red: '#ff2d4a',
  blue: '#2d7bff',
  yellow: '#ffc61a',
};

/** A flat rectangular face in cabinet space (used for the CRT screen and the marquee). */
export interface Facet {
  pos: THREE.Vector3;
  quat: THREE.Quaternion;
  w: number;
  h: number;
}

export interface CabinetInfo {
  height: number;
  width: number;
  depth: number;
  screen: Facet;
  marquee: Facet;
}

export interface Palette {
  body: THREE.MeshStandardMaterial;
  bezel: THREE.MeshStandardMaterial;
  deck: THREE.MeshPhysicalMaterial;
  trim: THREE.MeshStandardMaterial;
  glass: THREE.MeshPhysicalMaterial;
  joyShaft: THREE.MeshStandardMaterial;
  joyBall: THREE.MeshPhysicalMaterial;
  buttonBase: THREE.MeshStandardMaterial;
}

export interface BuiltCabinet {
  root: THREE.Object3D;
  info: CabinetInfo;
  palette: Palette;
  /** Meshes that should flash when pressed. */
  buttons: { obj: THREE.Object3D; color: ButtonColor }[];
}

/* ───────────────────────── Procedural PBR & Glow Textures ───────────────────────── */

let cachedGlowTex: THREE.CanvasTexture | null = null;
let cachedShadowTex: THREE.CanvasTexture | null = null;
let cachedBrushedMaps: { roughnessMap: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } | null = null;

/** Smooth Gaussian-like radial glow texture that fades cleanly to 0 before the quad edge. */
export function getRadialGlowTexture(): THREE.CanvasTexture {
  if (cachedGlowTex) return cachedGlowTex;
  const size = 256;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d')!;
  const img = g.createImageData(size, size);
  const half = size / 2;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (x - half) / half;
      const dy = (y - half) / half;
      const r = Math.min(1, Math.hypot(dx, dy));
      // Smooth bell curve that hits exact zero around r = 0.96
      const t = Math.max(0, 1 - r / 0.96);
      const a = Math.pow(t, 2.35);
      const idx = (y * size + x) * 4;
      img.data[idx] = 255;
      img.data[idx + 1] = 255;
      img.data[idx + 2] = 255;
      img.data[idx + 3] = Math.round(a * 255);
    }
  }
  g.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedGlowTex = tex;
  return tex;
}

/** Soft dark contact shadow ring for button bezels and joystick plate. */
function getContactShadowTexture(): THREE.CanvasTexture {
  if (cachedShadowTex) return cachedShadowTex;
  const size = 256;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(size / 2, size / 2, size * 0.18, size / 2, size / 2, size * 0.48);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.9)');
  grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.55)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  cachedShadowTex = tex;
  return tex;
}

/** Subtle brushed dark metal / semi-gloss acrylic micro-grain maps for the control deck. */
function getBrushedMetalMaps() {
  if (cachedBrushedMaps) return cachedBrushedMaps;
  const size = 512;
  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = roughCanvas.height = size;
  const rg = roughCanvas.getContext('2d')!;
  rg.fillStyle = '#484848';
  rg.fillRect(0, 0, size, size);

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = bumpCanvas.height = size;
  const bg = bumpCanvas.getContext('2d')!;
  bg.fillStyle = '#808080';
  bg.fillRect(0, 0, size, size);

  let seed = 4219;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  for (let i = 0; i < 2400; i++) {
    const y = rand() * size;
    const x = rand() * size;
    const len = 30 + rand() * 140;
    const v = Math.round(58 + rand() * 32);
    rg.fillStyle = `rgba(${v},${v},${v},0.22)`;
    rg.fillRect(x, y, len, 1);
    const bv = Math.round(115 + rand() * 30);
    bg.fillStyle = `rgba(${bv},${bv},${bv},0.28)`;
    bg.fillRect(x, y, len, 1);
  }

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(3, 2);

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(3, 2);

  cachedBrushedMaps = { roughnessMap, bumpMap };
  return cachedBrushedMaps;
}

/**
 * Generates high-resolution translucent backlit polycarbonate cap textures
 * with internal LED center falloff and optional recessed engraved A/B/C/D letter.
 */
function makeButtonCapTextures(color: ButtonColor, label?: ButtonLabel) {
  const size = 512;
  const cx = size / 2;
  const cy = size / 2;

  const mapC = document.createElement('canvas');
  mapC.width = mapC.height = size;
  const mg = mapC.getContext('2d')!;

  const emC = document.createElement('canvas');
  emC.width = emC.height = size;
  const eg = emC.getContext('2d')!;

  const bumpC = document.createElement('canvas');
  bumpC.width = bumpC.height = size;
  const bg = bumpC.getContext('2d')!;

  // Base diffuse + radial internal LED illumination
  const hex = BUTTON_HEX[color];
  const baseCol = new THREE.Color(hex);
  const brightCol = baseCol.clone().lerp(new THREE.Color('#ffffff'), color === 'white' ? 1 : 0.48);
  const deepCol = baseCol.clone().multiplyScalar(color === 'white' ? 0.72 : 0.42);

  const mGrad = mg.createRadialGradient(cx, cy, size * 0.04, cx, cy, size * 0.49);
  mGrad.addColorStop(0, `#${brightCol.getHexString()}`);
  mGrad.addColorStop(0.55, hex);
  mGrad.addColorStop(1, `#${deepCol.getHexString()}`);
  mg.fillStyle = mGrad;
  mg.fillRect(0, 0, size, size);

  const eGrad = eg.createRadialGradient(cx, cy, size * 0.03, cx, cy, size * 0.49);
  eGrad.addColorStop(0, '#ffffff');
  eGrad.addColorStop(0.45, color === 'white' ? '#f5f5ff' : '#e2e2e2');
  eGrad.addColorStop(0.84, color === 'white' ? '#b8bcd0' : '#888888');
  eGrad.addColorStop(1, color === 'white' ? '#6b6f82' : '#3a3a3a');
  eg.fillStyle = eGrad;
  eg.fillRect(0, 0, size, size);

  // Smooth flat bump base
  bg.fillStyle = '#ffffff';
  bg.fillRect(0, 0, size, size);

  if (label) {
    const font = '900 228px "Arial Black", "Impact", "Segoe UI", sans-serif';

    // Bump map: recessed engraving with soft bevel edge
    bg.save();
    bg.font = font;
    bg.textAlign = 'center';
    bg.textBaseline = 'middle';
    bg.filter = 'blur(3.5px)';
    bg.fillStyle = '#303030';
    bg.fillText(label, cx, cy + 12);
    bg.filter = 'none';
    bg.fillStyle = '#181818';
    bg.fillText(label, cx, cy + 12);
    bg.restore();

    // Emissive map: recessed dark glyph so the engraved letter stays razor-sharp through the glow
    eg.save();
    eg.font = font;
    eg.textAlign = 'center';
    eg.textBaseline = 'middle';
    // Subtle bright edge catch on the lower-right bevel of the engraving
    eg.fillStyle = 'rgba(255, 255, 255, 0.72)';
    eg.fillText(label, cx + 3, cy + 15);
    eg.fillStyle = 'rgba(14, 14, 22, 0.86)';
    eg.fillText(label, cx, cy + 12);
    eg.restore();

    // Albedo map: dark contrasting engraved groove
    mg.save();
    mg.font = font;
    mg.textAlign = 'center';
    mg.textBaseline = 'middle';
    mg.fillStyle = 'rgba(8, 8, 14, 0.76)';
    mg.fillText(label, cx, cy + 12);
    mg.restore();
  }

  const map = new THREE.CanvasTexture(mapC);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;

  const emissiveMap = new THREE.CanvasTexture(emC);
  emissiveMap.anisotropy = 8;

  const bumpMap = new THREE.CanvasTexture(bumpC);
  bumpMap.anisotropy = 8;

  return { map, emissiveMap, bumpMap };
}

/* ───────────────────────── Palette ───────────────────────── */

export function createPalette(style: CabinetStyle): Palette {
  const { roughnessMap, bumpMap } = getBrushedMetalMaps();
  const palette: Palette = {
    body: new THREE.MeshStandardMaterial({ color: '#08080c', roughness: 0.72, metalness: 0.24 }),
    bezel: new THREE.MeshStandardMaterial({ color: '#0f0f15', roughness: 0.45, metalness: 0.42 }),
    deck: new THREE.MeshPhysicalMaterial({
      color: '#111119',
      roughness: 0.26,
      metalness: 0.54,
      clearcoat: 0.36,
      clearcoatRoughness: 0.26,
      roughnessMap,
      bumpMap,
      bumpScale: 0.0018,
    }),
    trim: new THREE.MeshStandardMaterial({ color: '#050507', roughness: 0.2, metalness: 0.6 }),
    glass: new THREE.MeshPhysicalMaterial({
      color: '#030306',
      roughness: 0.05,
      metalness: 0,
      clearcoat: 1,
      clearcoatRoughness: 0.04,
    }),
    joyShaft: new THREE.MeshStandardMaterial({ color: '#cfd4e2', roughness: 0.16, metalness: 0.92 }),
    joyBall: new THREE.MeshPhysicalMaterial({
      color: experienceConfig.joystickBall === 'white' ? '#f2eff8' : '#0b0b0f',
      roughness: 0.11,
      metalness: 0.08,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
    }),
    buttonBase: new THREE.MeshStandardMaterial({ color: '#0b0b11', roughness: 0.24, metalness: 0.8 }),
  };
  applyTheme(palette, style);
  return palette;
}

/** Switch between stealth black-on-black and cobalt neon T-molding. */
export function applyTheme(p: Palette, style: CabinetStyle) {
  if (style === 'black-neon-trim') {
    p.trim.color.set('#1a4cff');
    p.trim.emissive.set('#1a4cff');
    p.trim.emissiveIntensity = 0.95;
    p.trim.roughness = 0.35;
    p.trim.metalness = 0.2;
  } else {
    p.trim.color.set('#050507');
    p.trim.emissive.set('#000000');
    p.trim.emissiveIntensity = 0;
    p.trim.roughness = 0.2;
    p.trim.metalness = 0.6;
  }
  p.trim.needsUpdate = true;
}

export function makeButtonMaterial(color: ButtonColor, label?: ButtonLabel): THREE.MeshPhysicalMaterial {
  const hex = BUTTON_HEX[color];
  const { map, emissiveMap, bumpMap } = makeButtonCapTextures(color, label);
  return new THREE.MeshPhysicalMaterial({
    color: hex,
    map,
    emissive: hex,
    emissiveMap,
    emissiveIntensity: color === 'white' ? 1.7 : 1.25,
    bumpMap,
    bumpScale: label ? 0.012 : 0.002,
    roughness: 0.14,
    metalness: 0.02,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
    reflectivity: 0.9,
  });
}

/** Tactile button press: downward plunger travel + brief emissive & point-light pulse. */
export function flashButton(obj: THREE.Object3D) {
  const plunger = obj.userData.plunger as THREE.Object3D | undefined;
  const light = obj.userData.light as THREE.PointLight | undefined;

  if (plunger) {
    gsap.killTweensOf(plunger.position);
    gsap.fromTo(
      plunger.position,
      { y: -0.013 },
      { y: 0, duration: 0.28, ease: 'back.out(2.6)' },
    );
  } else {
    const s0 = obj.scale.clone();
    gsap.fromTo(obj.scale, { x: s0.x * 0.92, y: s0.y * 0.85, z: s0.z * 0.92 }, { x: s0.x, y: s0.y, z: s0.z, duration: 0.28, ease: 'back.out(3)' });
  }

  if (light) {
    const baseLight = (light.userData.baseIntensity ??= light.intensity) as number;
    gsap.fromTo(light, { intensity: baseLight * 2.1 }, { intensity: baseLight, duration: 0.42, ease: 'power2.out' });
  }

  obj.traverse((o) => {
    const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
    if (m && 'emissiveIntensity' in m && m.emissive && m.emissive.getHex() !== 0) {
      const base = (m.userData.baseEmissive ??= m.emissiveIntensity) as number;
      gsap.fromTo(m, { emissiveIntensity: base * 1.95 }, { emissiveIntensity: base, duration: 0.45, ease: 'power2.out' });
    }
  });
}

export function roleOf(obj: THREE.Object3D | null): { role: ControlRole; target: THREE.Object3D } | null {
  let o: THREE.Object3D | null = obj;
  while (o) {
    if (o.userData.role) return { role: o.userData.role as ControlRole, target: o };
    o = o.parent;
  }
  return null;
}

/* ───────────────────────── Hardware Geometry Helpers ───────────────────────── */

/** Recessed dark metallic bezel collar around each arcade button. */
function makeBezelGeometry(r: number): THREE.LatheGeometry {
  const pts = [
    new THREE.Vector2(r * 0.96, 0.002),
    new THREE.Vector2(r * 0.98, 0.015),
    new THREE.Vector2(r * 1.04, 0.018),
    new THREE.Vector2(r * 1.18, 0.017),
    new THREE.Vector2(r * 1.25, 0.008),
    new THREE.Vector2(r * 1.27, 0.0),
  ];
  return new THREE.LatheGeometry(pts, 48);
}

/** Smooth domed translucent polycarbonate plunger cap with planar top UV projection. */
function makeCapGeometry(r: number): THREE.LatheGeometry {
  const capR = r * 0.95;
  const pts: THREE.Vector2[] = [];
  // Skirt up to rounded shoulder
  pts.push(new THREE.Vector2(capR, 0.005));
  pts.push(new THREE.Vector2(capR, 0.029));
  // Smooth rounded shoulder + gently convex top dome
  const shoulderSteps = 8;
  for (let i = 1; i <= shoulderSteps; i++) {
    const a = (i / shoulderSteps) * (Math.PI / 2);
    const rx = capR * (0.78 + 0.22 * Math.cos(a));
    const ry = 0.029 + 0.011 * Math.sin(a);
    pts.push(new THREE.Vector2(rx, ry));
  }
  const domeSteps = 8;
  for (let i = 1; i <= domeSteps; i++) {
    const t = i / domeSteps;
    const rx = capR * 0.78 * (1 - t);
    const ry = 0.04 + 0.006 * Math.sin((t * Math.PI) / 2);
    pts.push(new THREE.Vector2(rx, ry));
  }
  const geo = new THREE.LatheGeometry(pts, 48);
  geo.computeVertexNormals();

  // Planar top projection so engraved A/B/C/D textures map upright without polar distortion
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    uv.setXY(i, 0.5 + x / (2 * capR), 0.5 - z / (2 * capR));
  }
  uv.needsUpdate = true;
  return geo;
}

/**
 * Joystick + five backlit arcade buttons in "deck space":
 * x -> right, y -> up (deck normal), z -> toward the player.
 */
export function buildDeckControls(palette: Palette): { group: THREE.Group; buttons: BuiltCabinet['buttons'] } {
  const group = new THREE.Group();
  const buttons: BuiltCabinet['buttons'] = [];
  const glowTex = getRadialGlowTexture();
  const shadowTex = getContactShadowTexture();

  const makeButton = (color: ButtonColor, x: number, z: number, r: number, label?: ButtonLabel) => {
    const g = new THREE.Group();
    g.position.set(x, 0, z);

    // Grounded contact shadow under bezel
    const shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(r * 3.3, r * 3.3),
      new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, opacity: 0.9, depthWrite: false }),
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.0008;

    // Localized colored light pool spilling onto the dark brushed deck
    const poolSize = color === 'white' ? r * 3.4 : r * 4.4;
    const pool = new THREE.Mesh(
      new THREE.PlaneGeometry(poolSize, poolSize),
      new THREE.MeshBasicMaterial({
        map: glowTex,
        color: BUTTON_HEX[color],
        transparent: true,
        opacity: color === 'white' ? 0.58 : 0.46,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      }),
    );
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(0, 0.0016, r * 0.16);

    // Dark recessed metallic bezel
    const bezel = new THREE.Mesh(makeBezelGeometry(r), palette.buttonBase);

    // Movable plunger (cap + subtle optical bloom halo)
    const plunger = new THREE.Group();
    const cap = new THREE.Mesh(makeCapGeometry(r), makeButtonMaterial(color, label));
    const halo = new THREE.Mesh(
      new THREE.PlaneGeometry(r * 2.85, r * 2.85),
      new THREE.MeshBasicMaterial({
        map: glowTex,
        color: BUTTON_HEX[color],
        transparent: true,
        opacity: color === 'white' ? 0.34 : 0.22,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      }),
    );
    halo.rotation.x = -Math.PI / 2;
    halo.position.y = 0.048;
    plunger.add(cap, halo);

    // Tightly attenuated localized light casting real colored specular onto the deck
    const light = new THREE.PointLight(
      BUTTON_HEX[color],
      color === 'white' ? 0.52 : 0.28,
      color === 'white' ? 0.85 : 0.58,
      2,
    );
    light.position.set(0, 0.095, 0.015);
    light.userData.baseIntensity = light.intensity;

    g.add(shadow, pool, bezel, plunger, light);
    g.userData.role = color;
    g.userData.plunger = plunger;
    g.userData.light = light;
    group.add(g);
    buttons.push({ obj: g, color });
  };

  makeButton('white', -0.11, 0.01, 0.082);
  makeButton('green', 0.19, 0.036, 0.044, 'A');
  makeButton('red', 0.30, -0.014, 0.044, 'B');
  makeButton('blue', 0.41, -0.014, 0.044, 'C');
  makeButton('yellow', 0.52, -0.014, 0.044, 'D');

  // Joystick with grounded shadow, stepped dust washer, metallic shaft, and glossy ball-top
  const stick = new THREE.Group();
  stick.position.set(-0.46, 0, 0.02);

  const stickShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(0.23, 0.23),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, opacity: 0.92, depthWrite: false }),
  );
  stickShadow.rotation.x = -Math.PI / 2;
  stickShadow.position.y = 0.0008;

  const washerOuter = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.078, 0.01, 36), palette.buttonBase);
  washerOuter.position.y = 0.005;
  const washerInner = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.042, 0.014, 28), palette.bezel);
  washerInner.position.y = 0.009;
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.012, 0.145, 20), palette.joyShaft);
  shaft.position.y = 0.082;
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.047, 36, 28), palette.joyBall);
  ball.position.y = 0.168;

  stick.add(stickShadow, washerOuter, washerInner, shaft, ball);
  stick.userData.role = 'joystick';
  group.add(stick);

  return { group, buttons };
}

/* ───────────────────────── Marquee texture ───────────────────────── */

/**
 * Pitch-black marquee with ONLY the project name in crisp pixel type
 * (white core + soft neon-pink glow). Redraws once webfonts are ready.
 */
export function createMarqueeTexture(text: string, aspect: number): THREE.CanvasTexture {
  const H = 256;
  const W = Math.round(H * aspect);
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;

  const draw = () => {
    const c = canvas.getContext('2d')!;
    c.fillStyle = '#030306';
    c.fillRect(0, 0, W, H);
    const label = text.toUpperCase();
    let size = 120;
    const family = '"Press Start 2P", "Silkscreen", monospace';
    c.font = `${size}px ${family}`;
    const maxW = W * 0.82;
    const measured = c.measureText(label).width;
    if (measured > maxW) size = Math.floor((size * maxW) / measured);
    size = Math.min(size, H * 0.4);
    c.font = `${size}px ${family}`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.shadowColor = '#ff1e8e';
    c.shadowBlur = 28;
    c.fillStyle = '#ff7fc4';
    c.fillText(label, W / 2, H / 2 + 4);
    c.shadowBlur = 8;
    c.fillStyle = '#ffffff';
    c.fillText(label, W / 2, H / 2 + 4);
    tex.needsUpdate = true;
  };
  draw();
  if (document.fonts) {
    void document.fonts.load('40px "Press Start 2P"').then(draw).catch(() => undefined);
    void document.fonts.ready.then(draw);
  }
  return tex;
}

export function facetFromBasis(center: THREE.Vector3, right: THREE.Vector3, up: THREE.Vector3, normal: THREE.Vector3, w: number, h: number): Facet {
  const m = new THREE.Matrix4().makeBasis(right, up, normal);
  return { pos: center.clone(), quat: new THREE.Quaternion().setFromRotationMatrix(m), w, h };
}
