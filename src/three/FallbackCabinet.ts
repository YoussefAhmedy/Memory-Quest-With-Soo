import * as THREE from 'three';
import type { CabinetStyle } from '../config/experienceConfig';
import { buildDeckControls, createPalette, facetFromBasis, type BuiltCabinet } from './cabinetShared';

/**
 * Minimal procedural black arcade cabinet used when /models/arcade.glb is missing.
 * Same scale/orientation conventions as the normalised GLB: height 3, front = +Z, base at y = 0.
 */
const W = 1.3;

// Side silhouette as (z, y) pairs, front of the cabinet is +z.
const SILHOUETTE: [number, number][] = [
  [-0.6, 0],
  [0.5, 0],
  [0.5, 0.98],
  [0.68, 1.02],
  [0.68, 1.16],
  [0.42, 1.32],
  [0.36, 1.5],
  [0.28, 2.25],
  [0.52, 2.32],
  [0.52, 2.95],
  [-0.5, 3.0],
  [-0.6, 2.9],
];

export function buildFallbackCabinet(style: CabinetStyle): BuiltCabinet {
  const palette = createPalette(style);
  const root = new THREE.Group();

  /* Body: silhouette extruded across the cabinet width. */
  const shape = new THREE.Shape();
  SILHOUETTE.forEach(([z, y], i) => (i === 0 ? shape.moveTo(z, y) : shape.lineTo(z, y)));
  shape.closePath();
  const bodyGeo = new THREE.ExtrudeGeometry(shape, { depth: W, bevelEnabled: false });
  bodyGeo.translate(0, 0, -W / 2);
  bodyGeo.rotateY(-Math.PI / 2);
  const body = new THREE.Mesh(bodyGeo, palette.body);
  root.add(body);

  /* Control deck slab (slopes up toward the back). */
  const a = Math.atan2(0.16, 0.26);
  const deckLen = Math.hypot(0.26, 0.16);
  const deckGroup = new THREE.Group();
  const normal = new THREE.Vector3(0, Math.cos(a), Math.sin(a));
  deckGroup.position.set(0, 1.24, 0.55).addScaledVector(normal, 0.03);
  deckGroup.rotation.x = a;
  const slab = new THREE.Mesh(new THREE.BoxGeometry(W + 0.02, 0.03, deckLen + 0.02), palette.deck);
  slab.position.y = -0.015;
  deckGroup.add(slab);
  const { group: controls, buttons } = buildDeckControls(palette);
  deckGroup.add(controls);
  root.add(deckGroup);

  /* Screen: tilted face on the front slope. */
  const tilt = Math.atan2(0.08, 0.75);
  const screenW = 1.0;
  const screenH = 0.62;
  const screenCenter = new THREE.Vector3(0, 1.875, 0.322);
  // Face normal leans up a few degrees; "up" runs along the sloped face (up & slightly back).
  const screenN = new THREE.Vector3(0, Math.sin(tilt), Math.cos(tilt));
  const screenUp = new THREE.Vector3(0, Math.cos(tilt), -Math.sin(tilt));
  const screenRight = new THREE.Vector3(1, 0, 0);
  const screenPos = screenCenter.clone().addScaledVector(screenN, 0.004);
  const screen = facetFromBasis(screenPos, screenRight, screenUp, screenN, screenW, screenH);

  const glass = new THREE.Mesh(new THREE.PlaneGeometry(screenW, screenH), palette.glass);
  glass.position.copy(screen.pos);
  glass.quaternion.copy(screen.quat);
  root.add(glass);

  /* Bezel frame around the screen. */
  const frame = new THREE.Group();
  frame.position.copy(screenCenter);
  frame.quaternion.copy(screen.quat);
  const bar = (w: number, h: number, x: number, y: number) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.03), palette.bezel);
    m.position.set(x, y, 0.008);
    frame.add(m);
  };
  const t = 0.07;
  bar(screenW + t * 2, t, 0, screenH / 2 + t / 2);
  bar(screenW + t * 2, t, 0, -screenH / 2 - t / 2);
  bar(t, screenH, -screenW / 2 - t / 2, 0);
  bar(t, screenH, screenW / 2 + t / 2, 0);
  root.add(frame);

  /* Marquee face. */
  const marquee = facetFromBasis(
    new THREE.Vector3(0, 2.635, 0.524),
    new THREE.Vector3(1, 0, 0),
    new THREE.Vector3(0, 1, 0),
    new THREE.Vector3(0, 0, 1),
    W - 0.1,
    0.52,
  );

  /* Coin door */
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.44, 0.014), palette.bezel);
  door.position.set(0, 0.62, 0.506);
  root.add(door);
  [-0.12, 0.12].forEach((x) => {
    const slot = new THREE.Mesh(
      new THREE.BoxGeometry(0.07, 0.11, 0.012),
      new THREE.MeshStandardMaterial({ color: '#050507', emissive: '#ff1e8e', emissiveIntensity: 0.25, roughness: 0.5 }),
    );
    slot.position.set(x, 0.66, 0.514);
    root.add(slot);
    const slit = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.05, 0.014), palette.joyShaft);
    slit.position.set(x, 0.66, 0.52);
    root.add(slit);
  });

  /* T-molding along the front outline of both side panels. */
  const trimPts = SILHOUETTE.slice(1, 10);
  [-1, 1].forEach((side) => {
    const xs = side * (W / 2 + 0.008);
    const p = new THREE.CurvePath<THREE.Vector3>();
    for (let i = 0; i < trimPts.length - 1; i++) {
      p.add(
        new THREE.LineCurve3(
          new THREE.Vector3(xs, trimPts[i][1], trimPts[i][0]),
          new THREE.Vector3(xs, trimPts[i + 1][1], trimPts[i + 1][0]),
        ),
      );
    }
    const tube = new THREE.Mesh(new THREE.TubeGeometry(p, 160, 0.016, 8, false), palette.trim);
    root.add(tube);
  });

  /* Flag every raycastable part so clicks on the deck do something. */
  slab.userData.role = 'deck';
  glass.userData.role = 'screen';

  return {
    root,
    info: { height: 3, width: W, depth: 1.28, screen, marquee },
    palette,
    buttons,
  };
}
