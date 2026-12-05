/**
 * ArcadeModel — loads /public/models/arcade.glb, strips ALL baked artwork / textures /
 * animations and reskins it as a stealth black-on-black cabinet.
 *
 * Base 3D geometry: "Pacman Arcade + animation" by Daniel Brück
 * (Sketchfab, CC Attribution) — https://sketchfab.com/daniel_bruck
 * Only the geometry is used; every Pac-Man texture/decal/animation is removed in code.
 *
 * Tweak points (one-liners if the auto-detection is off for your export):
 *   MODEL_TRANSFORM   – extra rotation / target height of the model
 *   SCREEN_TRANSFORM  – manual CRT screen placement (set `override: true`)
 *   MARQUEE_TRANSFORM – manual marquee placement   (set `override: true`)
 * Open the console in dev mode: every mesh + material name and its detected role is logged
 * via console.debug so you can adjust the regexes below.
 */
import * as THREE from 'three';
import { useGLTF } from '@react-three/drei';
import { useMemo } from 'react';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { CabinetStyle } from '../config/experienceConfig';
import {
  buildDeckControls,
  createPalette,
  facetFromBasis,
  makeButtonMaterial,
  type BuiltCabinet,
  type ButtonColor,
  type Facet,
} from './cabinetShared';
import { CabinetView } from './CabinetView';

export const MODEL_URL = `${import.meta.env.BASE_URL}models/arcade.glb`;

/** Extra rotation applied to the model (radians, around Y). Front of the cabinet must end up at +Z. */
export const MODEL_TRANSFORM = { autoOrient: true, rotationY: 0, targetHeight: 3 };

/** Manual CRT screen placement in normalised cabinet space (height = 3, front = +Z). */
export const SCREEN_TRANSFORM = {
  override: false,
  position: [0, 1.88, 0.34] as [number, number, number],
  rotation: [-0.1, 0, 0] as [number, number, number],
  scale: [1.0, 0.62, 1] as [number, number, number], // [width, height, _]
};

/** Manual marquee placement. */
export const MARQUEE_TRANSFORM = {
  override: false,
  position: [0, 2.63, 0.52] as [number, number, number],
  rotation: [0, 0, 0] as [number, number, number],
  scale: [1.2, 0.5, 1] as [number, number, number],
};

/** Fractions used when no screen / marquee mesh can be detected. */
const FALLBACK = {
  screenY: 0.63,
  screenWidthFrac: 0.62,
  screenAspect: 1.6,
  marqueeY: 0.885,
  marqueeWidthFrac: 0.84,
  marqueeHeightFrac: 0.15,
};

const RE = {
  hide: /ghost|pellet|maze|blinky|pinky|inky|clyde|cherry|fruit|sprite|pac[-_ ]?dot|power[-_ ]?pill|^pac[-_ ]?man$/i,
  junk: /floor|ground|shadow|backdrop|environment|skybox/i,
  button: /button|btn|push/i,
  buttonBase: /base|ring|housing|plate|socket|nut|bezel|holder/i,
  joystick: /joy|lever|knob|stick(?!er)/i,
  joyShaft: /shaft|stem|rod|base|plate|boot|holder/i,
  marquee: /marquee|header|topper|lightbox|top[-_ ]?sign/i,
  bezel: /bezel|frame|mask|surround|housing/i,
  screen: /screen|monitor|crt|display|lcd/i,
  glass: /glass/i,
  trim: /trim|t[-_ ]?mold|moulding|molding|edge[-_ ]?strip|neon|\bled\b|stripe|border/i,
  deck: /control|deck|console|coin|door|slot/i,
  generic: /^(sketchfab_model|root|rootnode|scene|gltf_sceneRootNode|object3d|group|node)$|\.(fbx|obj|gltf|glb)$/i,
};

type Kind = 'screen' | 'glass' | 'marquee' | 'button' | 'buttonBase' | 'joystick' | 'trim' | 'bezel' | 'deck' | 'body';

const dev = import.meta.env.DEV;

function isVisibleChain(o: THREE.Object3D | null): boolean {
  while (o) {
    if (!o.visible) return false;
    o = o.parent;
  }
  return true;
}

function nameKey(mesh: THREE.Mesh, matName: string): string {
  const parts = [mesh.name, matName];
  let p = mesh.parent;
  for (let i = 0; i < 2 && p; i++, p = p.parent) if (p.name && !RE.generic.test(p.name)) parts.push(p.name);
  return parts.join(' ');
}

function hslOf(c?: THREE.Color) {
  const hsl = { h: 0, s: 0, l: 0 };
  c?.getHSL(hsl);
  return hsl;
}

function countMeshes(o: THREE.Object3D) {
  let n = 0;
  o.traverse((c) => {
    if ((c as THREE.Mesh).isMesh) n++;
  });
  return n;
}

/** Average the front-facing (normal.z > minNz) vertices of the meshes and measure their extent. */
function analyseFace(meshes: THREE.Mesh[], minNz = 0.7): Facet | null {
  const v = new THREE.Vector3();
  const n = new THREE.Vector3();
  const nm = new THREE.Matrix3();
  const each = (cb: (p: THREE.Vector3, n: THREE.Vector3) => void) => {
    for (const mesh of meshes) {
      const geo = mesh.geometry as THREE.BufferGeometry;
      const pos = geo.attributes.position;
      if (!pos) continue;
      if (!geo.attributes.normal) geo.computeVertexNormals();
      const nor = geo.attributes.normal;
      nm.getNormalMatrix(mesh.matrixWorld);
      for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
        n.fromBufferAttribute(nor, i).applyMatrix3(nm).normalize();
        if (n.z > minNz) cb(v, n);
      }
    }
  };
  const sumN = new THREE.Vector3();
  let count = 0;
  each((_p, nn) => {
    sumN.add(nn);
    count++;
  });
  if (!count) return null;
  const N = sumN.normalize();
  const right = new THREE.Vector3(0, 1, 0).cross(N).normalize();
  const up = N.clone().cross(right).normalize();
  let u0 = Infinity,
    u1 = -Infinity,
    v0 = Infinity,
    v1 = -Infinity,
    nSum = 0;
  each((p) => {
    const u = p.dot(right);
    const w = p.dot(up);
    u0 = Math.min(u0, u);
    u1 = Math.max(u1, u);
    v0 = Math.min(v0, w);
    v1 = Math.max(v1, w);
    nSum += p.dot(N);
  });
  const cu = (u0 + u1) / 2;
  const cv = (v0 + v1) / 2;
  const cn = nSum / count + 0.004;
  const center = right.clone().multiplyScalar(cu).addScaledVector(up, cv).addScaledVector(N, cn);
  return facetFromBasis(center, right, up, N, u1 - u0, v1 - v0);
}

function raycastFront(root: THREE.Object3D, x: number, y: number, depth: number) {
  const rc = new THREE.Raycaster(new THREE.Vector3(x, y, depth * 4), new THREE.Vector3(0, 0, -1));
  const hits = rc.intersectObject(root, true).filter((h) => isVisibleChain(h.object));
  const hit = hits[0];
  if (!hit || !hit.face) return null;
  const nrm = hit.face.normal.clone().transformDirection(hit.object.matrixWorld).normalize();
  return { point: hit.point.clone(), normal: nrm };
}

function facetFromFraction(root: THREE.Object3D, x: number, y: number, w: number, h: number, depth: number): Facet {
  const hit = raycastFront(root, x, y, depth);
  const N = hit && hit.normal.z > 0.3 ? hit.normal : new THREE.Vector3(0, 0, 1);
  const right = new THREE.Vector3(0, 1, 0).cross(N).normalize();
  const up = N.clone().cross(right).normalize();
  const center = hit ? hit.point.clone().addScaledVector(N, 0.004) : new THREE.Vector3(x, y, depth * 0.3);
  center.x = x;
  return facetFromBasis(center, right, up, N, w, h);
}

function facetFromTransform(t: { position: number[]; rotation: number[]; scale: number[] }): Facet {
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(t.rotation[0], t.rotation[1], t.rotation[2]));
  return { pos: new THREE.Vector3(...(t.position as [number, number, number])), quat: q, w: t.scale[0], h: t.scale[1] };
}

export function buildFromGLTF(source: THREE.Object3D, style: CabinetStyle): BuiltCabinet {
  const palette = createPalette(style);
  const extras = new THREE.Group(); // procedural add-ons, already in normalised cabinet space
  const model = cloneSkinned(source); // never mutate the cached GLTF
  const wrapper = new THREE.Group();
  wrapper.add(model);

  // Baked animations are intentionally never played (no useAnimations / AnimationMixer).

  /* 1 ─ collect, hide Pac-Man sprite meshes & junk */
  const all: THREE.Mesh[] = [];
  model.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) all.push(o as THREE.Mesh);
  });
  const total = all.length;
  model.traverse((o) => {
    if (o === model) return;
    if (RE.hide.test(o.name) || RE.junk.test(o.name)) {
      if (countMeshes(o) <= Math.max(2, total * 0.3)) o.visible = false;
    }
  });
  for (const m of all) {
    const mats = Array.isArray(m.material) ? m.material : [m.material];
    if (mats.some((x) => RE.hide.test(x?.name ?? ''))) m.visible = false;
  }
  wrapper.updateMatrixWorld(true);
  const meshes = all.filter((m) => isVisibleChain(m));

  /* 2 ─ auto-orient so the screen faces +Z */
  const screenByName = (m: THREE.Mesh) => {
    const mats = Array.isArray(m.material) ? m.material : [m.material];
    const key = nameKey(m, mats.map((x) => x?.name ?? '').join(' '));
    return RE.screen.test(key) && !RE.bezel.test(key) && !RE.marquee.test(key);
  };
  let rotY = MODEL_TRANSFORM.rotationY;
  if (MODEL_TRANSFORM.autoOrient) {
    const sm = meshes.filter(screenByName).sort((a, b) => volume(b) - volume(a))[0];
    if (sm) {
      const dirs: [THREE.Vector3, number][] = [
        [new THREE.Vector3(0, 0, 1), 0],
        [new THREE.Vector3(0, 0, -1), Math.PI],
        [new THREE.Vector3(1, 0, 0), -Math.PI / 2],
        [new THREE.Vector3(-1, 0, 0), Math.PI / 2],
      ];
      const counts = dirs.map(() => 0);
      const geo = sm.geometry as THREE.BufferGeometry;
      if (!geo.attributes.normal) geo.computeVertexNormals();
      const nm = new THREE.Matrix3().getNormalMatrix(sm.matrixWorld);
      const n = new THREE.Vector3();
      for (let i = 0; i < geo.attributes.normal.count; i++) {
        n.fromBufferAttribute(geo.attributes.normal, i).applyMatrix3(nm).normalize();
        dirs.forEach(([d], k) => {
          if (n.dot(d) > 0.9) counts[k]++;
        });
      }
      const zAxis = counts[0] + counts[1];
      const xAxis = counts[2] + counts[3];
      const [iPos, iNeg] = zAxis >= xAxis ? [0, 1] : [2, 3];
      let pick = iPos;
      if (counts[iPos] >= counts[iNeg] * 3) pick = iPos;
      else if (counts[iNeg] >= counts[iPos] * 3) pick = iNeg;
      else {
        // ambiguous (box-like CRT): the player side is where the controls are, else away from cabinet centre.
        const ref = new THREE.Vector3();
        const deckMeshes = meshes.filter((m) => RE.button.test(m.name) || RE.joystick.test(m.name) || RE.deck.test(m.name));
        if (deckMeshes.length) {
          const b = new THREE.Box3();
          deckMeshes.forEach((m) => b.union(new THREE.Box3().setFromObject(m)));
          b.getCenter(ref);
        } else {
          const b = new THREE.Box3();
          meshes.forEach((m) => b.union(new THREE.Box3().setFromObject(m)));
          b.getCenter(ref);
          ref.multiplyScalar(-1); // so that "toward ref" below means "away from the centre"
          ref.add(new THREE.Box3().setFromObject(sm).getCenter(new THREE.Vector3()).multiplyScalar(2));
        }
        const sc = new THREE.Box3().setFromObject(sm).getCenter(new THREE.Vector3());
        const delta = ref.sub(sc);
        pick = delta.dot(dirs[iPos][0]) >= 0 ? iPos : iNeg;
      }
      rotY += dirs[pick][1];
      if (dev) console.debug('[arcade] auto-orient: screen mesh', sm.name, 'rotation', rotY.toFixed(2));
    }
  }
  wrapper.rotation.y = rotY;
  wrapper.updateMatrixWorld(true);

  /* 3 ─ normalise: height → targetHeight, centred on X/Z, base on y = 0 */
  const bounds = new THREE.Box3();
  meshes.forEach((m) => bounds.union(new THREE.Box3().setFromObject(m)));
  const size0 = bounds.getSize(new THREE.Vector3());
  const s = MODEL_TRANSFORM.targetHeight / (size0.y || 1);
  const c0 = bounds.getCenter(new THREE.Vector3());
  wrapper.scale.setScalar(s);
  wrapper.position.set(-c0.x * s, -bounds.min.y * s, -c0.z * s);
  wrapper.updateMatrixWorld(true);
  const box = new THREE.Box3();
  meshes.forEach((m) => box.union(new THREE.Box3().setFromObject(m)));
  const size = box.getSize(new THREE.Vector3());
  const H = size.y;

  /* 4 ─ classify + reskin */
  const buttonCaps: { mesh: THREE.Mesh; index: number; hue: number; sat: number; light: number; vol: number; x: number }[] = [];
  const screens: THREE.Mesh[] = [];
  const marquees: THREE.Mesh[] = [];
  const glassMeshes: THREE.Mesh[] = [];

  const tmpBox = new THREE.Box3();
  const dims = new THREE.Vector3();
  const ctr = new THREE.Vector3();

  const kindOf = (m: THREE.Mesh, orig: THREE.Material | undefined): Kind => {
    const key = nameKey(m, orig?.name ?? '');
    const col = (orig as THREE.MeshStandardMaterial | undefined)?.color;
    const hsl = hslOf(col);
    tmpBox.setFromObject(m);
    tmpBox.getSize(dims);
    tmpBox.getCenter(ctr);
    const maxDim = Math.max(dims.x, dims.y, dims.z);
    const yFrac = ctr.y / H;
    if (RE.button.test(key)) return RE.buttonBase.test(key) ? 'buttonBase' : 'button';
    if (RE.joystick.test(key)) return 'joystick';
    if (RE.marquee.test(key)) return 'marquee';
    if (RE.bezel.test(key) && RE.screen.test(key)) return 'bezel';
    if (RE.screen.test(key)) return 'screen';
    if (RE.glass.test(key)) return 'glass';
    if (RE.trim.test(key)) return 'trim';
    if (RE.bezel.test(key)) return 'bezel';
    if (RE.deck.test(key)) return 'deck';
    // geometric / colour heuristics for unnamed parts
    const saturated = hsl.s > 0.45 && hsl.l > 0.18;
    if (maxDim < 0.09 * H && saturated && yFrac > 0.22 && yFrac < 0.6) return 'button';
    const blueish = hsl.h > 0.55 && hsl.h < 0.72 && hsl.s > 0.5 && hsl.l > 0.15;
    if (blueish && maxDim > 0.12 * H) return 'trim';
    if (yFrac > 0.28 && yFrac < 0.45 && ctr.z > 0.05 * H) return 'deck';
    return 'body';
  };

  const palFor = (k: Kind, m: THREE.Mesh, orig: THREE.Material | undefined): THREE.Material => {
    switch (k) {
      case 'screen':
      case 'glass':
        return palette.glass;
      case 'marquee':
      case 'body':
        return palette.body;
      case 'trim':
        return palette.trim;
      case 'bezel':
        return palette.bezel;
      case 'deck':
        return palette.deck;
      case 'buttonBase':
        return palette.buttonBase;
      case 'joystick': {
        const key = nameKey(m, orig?.name ?? '');
        return RE.joyShaft.test(key) ? palette.joyShaft : palette.joyBall;
      }
      default:
        return palette.body;
    }
  };

  const joystickMeshes: THREE.Mesh[] = [];
  const deckMeshes: THREE.Mesh[] = [];

  for (const mesh of meshes) {
    const origMats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    const kinds = origMats.map((o) => kindOf(mesh, o));
    if (dev) {
      console.debug(
        `[arcade] mesh "${mesh.name}" parent "${mesh.parent?.name}" materials [${origMats.map((o) => o?.name).join(', ')}] → ${kinds.join(', ')}`,
      );
    }
    // Strip every texture from the originals (map / emissiveMap …) — they're replaced below anyway.
    origMats.forEach((o) => {
      const sm = o as THREE.MeshStandardMaterial;
      if (sm) {
        sm.map = null;
        sm.emissiveMap = null;
      }
    });

    const next = origMats.map((o, i) => {
      const k = kinds[i];
      if (k === 'button') {
        const hsl = hslOf((o as THREE.MeshStandardMaterial | undefined)?.color);
        tmpBox.setFromObject(mesh);
        tmpBox.getSize(dims);
        tmpBox.getCenter(ctr);
        buttonCaps.push({ mesh, index: i, hue: hsl.h, sat: hsl.s, light: hsl.l, vol: dims.x * dims.y * dims.z, x: ctr.x });
        return palette.buttonBase; // replaced right after colour assignment
      }
      return palFor(k, mesh, o);
    });
    mesh.material = Array.isArray(mesh.material) ? next : next[0];
    mesh.frustumCulled = true;

    if (kinds.includes('screen')) screens.push(mesh);
    if (kinds.includes('glass')) glassMeshes.push(mesh);
    if (kinds.includes('marquee')) marquees.push(mesh);
    if (kinds.includes('joystick')) joystickMeshes.push(mesh);
    if (kinds.includes('deck') || kinds.includes('bezel') || kinds.includes('buttonBase')) deckMeshes.push(mesh);
  }

  // Glass covers: if a real screen exists they're hidden, otherwise the biggest becomes the screen.
  if (!screens.length && glassMeshes.length) screens.push(glassMeshes.sort((a, b) => volume(b) - volume(a))[0]);
  glassMeshes.forEach((g) => {
    if (!screens.includes(g)) g.visible = false;
  });

  /* 5 ─ buttons: colours by original hue if they look meaningful, otherwise by size/position */
  const buttons: BuiltCabinet['buttons'] = [];
  if (buttonCaps.length) {
    const hueName = (h: number): ButtonColor => (h < 0.04 || h > 0.93 ? 'red' : h < 0.2 ? 'yellow' : h < 0.45 ? 'green' : 'blue');
    const byHue = buttonCaps.map((b) => (b.sat < 0.25 && b.light > 0.7 ? 'white' : hueName(b.hue)) as ButtonColor);
    const distinct = new Set(byHue).size;
    let colors: ButtonColor[];
    if (distinct >= 3) colors = byHue;
    else {
      const order: ButtonColor[] = ['green', 'red', 'blue', 'yellow'];
      colors = new Array<ButtonColor>(buttonCaps.length);
      const bySize = buttonCaps.map((_, i) => i).sort((a, b) => buttonCaps[b].vol - buttonCaps[a].vol);
      colors[bySize[0]] = 'white';
      const rest = bySize.slice(1).sort((a, b) => buttonCaps[a].x - buttonCaps[b].x);
      rest.forEach((idx, k) => (colors[idx] = order[k % order.length]));
    }
    const labels: Record<ButtonColor, 'A' | 'B' | 'C' | 'D' | undefined> = {
      white: undefined,
      green: 'A',
      red: 'B',
      blue: 'C',
      yellow: 'D',
    };
    const mats = new Map<ButtonColor, THREE.MeshPhysicalMaterial>();
    buttonCaps.forEach((b, i) => {
      const color = colors[i];
      if (!mats.has(color)) mats.set(color, makeButtonMaterial(color, labels[color]));
      if (Array.isArray(b.mesh.material)) b.mesh.material[b.index] = mats.get(color)!;
      else b.mesh.material = mats.get(color)!;
      b.mesh.userData.role = color;
      buttons.push({ obj: b.mesh, color });
    });
  }
  joystickMeshes.forEach((m) => (m.userData.role = 'joystick'));
  deckMeshes.forEach((m) => (m.userData.role ??= 'deck'));

  /* 6 ─ screen facet */
  let screenFacet: Facet | null = null;
  if (SCREEN_TRANSFORM.override) screenFacet = facetFromTransform(SCREEN_TRANSFORM);
  else if (screens.length) {
    const biggest = [...screens].sort((a, b) => volume(b) - volume(a));
    screenFacet = analyseFace([biggest[0]]);
    const ok = screenFacet && screenFacet.w > 0.25 * size.x && screenFacet.w < 0.98 * size.x && screenFacet.h > 0.07 * H && screenFacet.h < 0.5 * H;
    if (!ok) {
      if (dev) console.debug('[arcade] screen detection rejected, using fractions', screenFacet?.w, screenFacet?.h);
      screenFacet = null;
    }
  }
  if (!screenFacet) {
    const w = size.x * FALLBACK.screenWidthFrac;
    screenFacet = facetFromFraction(wrapper, 0, H * FALLBACK.screenY, w, w / FALLBACK.screenAspect, size.z);
  }
  screens.forEach((m) => (m.userData.role = 'screen'));

  /* 7 ─ marquee facet */
  let marqueeFacet: Facet | null = null;
  if (MARQUEE_TRANSFORM.override) marqueeFacet = facetFromTransform(MARQUEE_TRANSFORM);
  else if (marquees.length) {
    marqueeFacet = analyseFace(marquees);
    const ok = marqueeFacet && marqueeFacet.w > 0.4 * size.x && marqueeFacet.h > 0.04 * H && marqueeFacet.h < 0.3 * H && marqueeFacet.pos.y > 0.7 * H;
    if (!ok) marqueeFacet = null;
  }
  if (!marqueeFacet) {
    marqueeFacet = facetFromFraction(
      wrapper,
      0,
      H * FALLBACK.marqueeY,
      size.x * FALLBACK.marqueeWidthFrac,
      H * FALLBACK.marqueeHeightFrac,
      size.z,
    );
  }

  /* 8 ─ no buttons in the model? mount procedural controls on the deck so the story stays clickable */
  if (!buttons.length) {
    const hit = raycastFront(wrapper, 0, H * 0.5, size.z);
    const top = new THREE.Raycaster(new THREE.Vector3(0, H * 0.6, size.z * 0.3), new THREE.Vector3(0, -1, 0)).intersectObject(wrapper, true)[0];
    const p = top?.point ?? hit?.point;
    if (p) {
      const { group, buttons: pb } = buildDeckControls(palette);
      const nrm = top?.face ? top.face.normal.clone().transformDirection(top.object.matrixWorld) : new THREE.Vector3(0, 1, 0);
      group.position.copy(p);
      group.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), nrm);
      group.scale.setScalar(size.x / 1.3);
      extras.add(group);
      buttons.push(...pb);
    }
  }

  const root = new THREE.Group();
  root.add(wrapper, extras);

  return {
    root,
    info: { height: H, width: size.x, depth: size.z, screen: screenFacet, marquee: marqueeFacet },
    palette,
    buttons,
  };
}

function volume(m: THREE.Mesh) {
  const b = new THREE.Box3().setFromObject(m);
  const s = b.getSize(new THREE.Vector3());
  return s.x * s.y * s.z;
}

/** Loads the GLB (suspends), cleans it and renders the interactive cabinet. */
export function ArcadeModel({ style, onInfo }: { style: CabinetStyle; onInfo: (i: BuiltCabinet['info']) => void }) {
  const gltf = useGLTF(MODEL_URL);
  const built = useMemo(() => buildFromGLTF(gltf.scene, style), [gltf]); // eslint-disable-line react-hooks/exhaustive-deps
  return <CabinetView built={built} onInfo={onInfo} />;
}
