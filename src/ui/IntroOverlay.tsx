import { useEffect, useState } from 'react';
import { experienceConfig } from '../config/experienceConfig';
import { sfx, unlockAudio } from '../lib/audio';
import { useStore } from '../store';

const SEGMENTS = 22;
const MIN_LOAD_MS = 1250;
const MAX_WAIT_MS = 2600;

/** Interpolate segment color left-to-right from hot pink (#ff2a85) to electric violet (#b33cff). */
function segmentColor(index: number, total: number): string {
  const t = total > 1 ? index / (total - 1) : 0;
  const r = Math.round(255 + (179 - 255) * t);
  const g = Math.round(42 + (60 - 42) * t);
  const b = Math.round(133 + (255 - 133) * t);
  return `rgb(${r}, ${g}, ${b})`;
}

function preloadImage(src: string): Promise<void> {
  if (!src) return Promise.resolve();
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      if (typeof img.decode === 'function') void img.decode().catch(() => undefined).finally(resolve);
      else resolve();
    };
    img.onerror = () => resolve();
    img.src = src;
  });
}

/**
 * Chapter 0 — compact retro LOADING preloader on #000.
 * Pre-warms fonts, gallery photos, voice audio, and 3D WebGL shaders before fading away
 * to reveal the live 3D tilted CRT monitor behind it.
 */
export function IntroOverlay() {
  const visible = useStore((s) => s.step === 0);
  const introReady = useStore((s) => s.introReady);
  const setIntroReady = useStore((s) => s.setIntroReady);
  const goTo = useStore((s) => s.goTo);
  const [progress, setProgress] = useState(introReady ? 1 : 0);

  useEffect(() => {
    if (introReady) {
      setProgress(1);
      return;
    }
    let alive = true;
    let assetsDone = false;
    const t0 = performance.now();

    const fontsReady = document.fonts ? document.fonts.ready.catch(() => undefined) : Promise.resolve();
    const photosReady = Promise.all(experienceConfig.photos.map((p) => preloadImage(p.src)));
    const audioPrefetch = experienceConfig.audio.src
      ? fetch(experienceConfig.audio.src).catch(() => undefined)
      : Promise.resolve();

    void Promise.all([fontsReady, photosReady, audioPrefetch]).then(() => {
      assetsDone = true;
    });

    let raf = 0;
    const tick = (now: number) => {
      if (!alive) return;
      const elapsed = now - t0;
      const raw = Math.min(1, elapsed / MIN_LOAD_MS);
      const eased = 1 - Math.pow(1 - raw, 2.1);
      const sceneReady = useStore.getState().sceneReady;
      const allReady = (assetsDone && sceneReady) || elapsed >= MAX_WAIT_MS;
      const capped = allReady ? eased : Math.min(0.92, eased);
      setProgress(capped);
      if (raw >= 1 && allReady) {
        setProgress(1);
        window.setTimeout(() => {
          if (alive) setIntroReady(true);
        }, 120);
        return;
      }
      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => {
      alive = false;
      cancelAnimationFrame(raf);
    };
  }, [introReady, setIntroReady]);

  const pct = Math.min(100, Math.round(progress * 100));
  const filledSegments = Math.round(progress * SEGMENTS);

  return (
    <div
      className={`intro-overlay ${introReady ? 'ready' : ''} ${visible ? 'clickable' : 'hide'}`}
      onClick={() => {
        if (!visible || !introReady) return;
        unlockAudio();
        sfx('coin');
        goTo(1);
      }}
      role="button"
      aria-label="Click to play"
    >
      <div className={`preloader ${introReady ? 'done' : ''}`} aria-hidden={introReady}>
        <div className="preloader-box">
          <div className="preloader-top">
            <span className="preloader-label">LOADING</span>
            <span className="preloader-cursor" aria-hidden />
          </div>
          <div className="preloader-bar" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
            {Array.from({ length: SEGMENTS }, (_, i) => {
              const on = i < filledSegments;
              return (
                <span
                  key={i}
                  className={`preloader-seg ${on ? 'on' : ''}`}
                  style={on ? { backgroundColor: segmentColor(i, SEGMENTS) } : undefined}
                />
              );
            })}
          </div>
          <div className="preloader-pct">{pct}%</div>
        </div>
      </div>
    </div>
  );
}
