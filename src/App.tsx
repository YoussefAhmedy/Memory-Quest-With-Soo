/**
 * Memory Quest — 3D retro arcade gift.
 * Cabinet geometry: "Pacman Arcade + animation" by Daniel Brück (Sketchfab, CC Attribution).
 * All personal content lives in src/config/experienceConfig.ts.
 */
import { useEffect, useRef } from 'react';
import { experienceConfig } from './config/experienceConfig';
import { sfx } from './lib/audio';
import { installCursor } from './lib/cursor';
import { STEPS, useStore } from './store';
import { ArcadeScene } from './three/ArcadeScene';
import { Hud } from './ui/Hud';
import { IntroOverlay } from './ui/IntroOverlay';
import { PressStartOverlay } from './ui/PressStartOverlay';
import { openNextSurprise } from './ui/screens/FinaleScreen';
import { useInputs } from './useInputs';

export default function App() {
  const step = useStore((s) => s.step);
  const menuOpen = useStore((s) => s.menuOpen);
  const ctaRect = useStore((s) => s.ctaRect);
  const prev = useRef(step);
  useInputs();

  useEffect(() => {
    installCursor();
    document.title = 'MemoryQuest | Arcade Gift';
  }, []);

  useEffect(() => {
    if (prev.current === 0 && step === 1) sfx('whoosh');
    prev.current = step;
  }, [step]);

  const isFinale = STEPS[step] === 'finale';

  return (
    <div className="fixed inset-0 overflow-hidden bg-black">
      <ArcadeScene />
      <PressStartOverlay />
      <IntroOverlay />
      {isFinale && !menuOpen && (
        <button
          type="button"
          aria-label={experienceConfig.finale.ctaLabel}
          className="finale-cta-hitbox clickable"
          style={
            ctaRect
              ? {
                  left: ctaRect.left,
                  top: ctaRect.top,
                  width: ctaRect.width,
                  height: ctaRect.height,
                }
              : undefined
          }
          onClick={openNextSurprise}
        />
      )}
      <Hud />
    </div>
  );
}
