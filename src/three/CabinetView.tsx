import { useEffect, useMemo, useRef, type RefObject } from 'react';
import * as THREE from 'three';
import gsap from 'gsap';
import { Html } from '@react-three/drei';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { experienceConfig } from '../config/experienceConfig';
import { pressControl } from '../lib/controls';
import { useStore } from '../store';
import { ScreenRoot } from '../ui/ScreenRoot';
import { applyTheme, createMarqueeTexture, flashButton, roleOf, type BuiltCabinet, type CabinetInfo, type Facet } from './cabinetShared';

const PX_W = 960;

/**
 * The interactive CRT: React UI mounted flush on the monitor face with CSS3D (`Html transform occlude`).
 * Stays mounted continuously across the 360° spin; visibility is toggled via DOM ref (zero React re-renders).
 */
function ScreenMount({ facet, wrapRef }: { facet: Facet; wrapRef: RefObject<HTMLDivElement | null> }) {
  const occluder = useRef<THREE.Mesh>(null);
  const pxH = Math.round((PX_W * facet.h) / facet.w);
  const distanceFactor = (400 * facet.w) / PX_W;
  return (
    <group position={facet.pos} quaternion={facet.quat}>
      <Html
        transform
        center
        occlude={[occluder as RefObject<THREE.Object3D>]}
        distanceFactor={distanceFactor}
        zIndexRange={[10, 0]}
        position={[0, 0, 0.002]}
      >
        <div ref={wrapRef} style={{ width: PX_W, height: pxH }}>
          <ScreenRoot width={PX_W} height={pxH} />
        </div>
      </Html>
      {/* Occluder plate behind the glass: hides the DOM screen when the camera is behind the cabinet. */}
      <mesh ref={occluder} position={[0, 0, -0.04]}>
        <planeGeometry args={[facet.w * 1.4, facet.h * 1.4]} />
        <meshBasicMaterial transparent opacity={0} colorWrite={false} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
}

export function CabinetView({ built, onInfo }: { built: BuiltCabinet; onInfo: (i: CabinetInfo) => void }) {
  const { root, info, palette } = built;
  const style = useStore((s) => s.style);
  const step = useStore((s) => s.step);
  const group = useRef<THREE.Group>(null);
  const htmlWrapRef = useRef<HTMLDivElement | null>(null);
  const prevStepRef = useRef(step);
  const spinRef = useRef({ y: 0 });
  const backFacingRef = useRef(false);

  useEffect(() => applyTheme(palette, style), [palette, style]);
  useEffect(() => onInfo(info), [info, onInfo]);

  // Execute the full 360° cabinet spin when pulling back from the CRT opening (step 0 -> 1).
  useEffect(() => {
    const prev = prevStepRef.current;
    prevStepRef.current = step;
    const spinTarget = spinRef.current;
    if (prev === 0 && step === 1) {
      gsap.killTweensOf(spinTarget);
      spinTarget.y = 0;
      gsap.to(spinTarget, {
        y: Math.PI * 2,
        duration: 2.02,
        delay: 0.22,
        ease: 'power3.inOut',
        onComplete: () => {
          spinTarget.y = 0;
        },
      });
    } else if (step !== 1 && spinTarget.y !== 0) {
      gsap.killTweensOf(spinTarget);
      spinTarget.y = 0;
    }
    return () => {
      gsap.killTweensOf(spinTarget);
    };
  }, [step]);

  const marqueeTex = useMemo(
    () => createMarqueeTexture(experienceConfig.projectName, info.marquee.w / info.marquee.h),
    [info],
  );
  useEffect(() => () => marqueeTex.dispose(), [marqueeTex]);

  // Subtle floating motion + 360° spin rotation (zero React state mutations per frame).
  useFrame(({ clock }) => {
    const g = group.current;
    if (!g) return;
    const t = clock.elapsedTime;
    const isIntro = useStore.getState().step === 0;
    g.position.y = isIntro ? 0 : Math.sin(t * 0.9) * 0.014;
    g.rotation.y = spinRef.current.y + (isIntro ? 0 : Math.sin(t * 0.35) * 0.004);

    // Hide the CSS3D CRT screen via DOM ref while the back of the cabinet faces the camera during spin
    const facingAway = Math.cos(spinRef.current.y) < 0.08;
    if (facingAway !== backFacingRef.current) {
      backFacingRef.current = facingAway;
      if (htmlWrapRef.current) {
        htmlWrapRef.current.style.visibility = facingAway ? 'hidden' : 'visible';
      }
    }
  });

  const onClick = (e: ThreeEvent<MouseEvent>) => {
    const r = roleOf(e.object);
    if (!r) return;
    e.stopPropagation();
    if (r.role !== 'deck' && r.role !== 'screen') flashButton(r.target);
    pressControl(r.role);
  };
  const setHover = (on: boolean) => document.body.classList.toggle('hover-3d', on);

  return (
    <group ref={group}>
      <primitive
        object={root}
        onClick={onClick}
        onPointerOver={(e: ThreeEvent<PointerEvent>) => roleOf(e.object) && setHover(true)}
        onPointerOut={() => setHover(false)}
      />
      {/* Clean marquee: pitch-black plate with ONLY the project name. */}
      <mesh position={info.marquee.pos} quaternion={info.marquee.quat}>
        <planeGeometry args={[info.marquee.w, info.marquee.h]} />
        <meshBasicMaterial map={marqueeTex} toneMapped={false} />
      </mesh>
      <ScreenMount facet={info.screen} wrapRef={htmlWrapRef} />
    </group>
  );
}
