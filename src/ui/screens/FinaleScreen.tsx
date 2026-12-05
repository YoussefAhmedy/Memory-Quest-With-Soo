import { useEffect, useRef } from 'react';
import { experienceConfig } from '../../config/experienceConfig';
import { sfx } from '../../lib/audio';
import { setPrimary, useStore } from '../../store';
import { Tunnel } from './TitleScreen';
import { PixelHeart } from '../Stickers';

const PRIVATE_PC_URL = 'https://the-personal-computer-frontend.vercel.app/';

export function openNextSurprise() {
  const url = experienceConfig.finale.nextSurpriseUrl || PRIVATE_PC_URL;
  sfx('confirm');
  window.location.href = url;
}

/** Stage 4 — "Next Surprise unlocked" portal screen. */
export function FinaleScreen() {
  const f = experienceConfig.finale;
  const ctaRef = useRef<HTMLAnchorElement>(null);
  const setCtaRect = useStore((s) => s.setCtaRect);

  useEffect(() => {
    sfx('coin');
    setPrimary(openNextSurprise);
    let raf = 0;
    let last = { left: 0, top: 0, width: 0, height: 0 };
    const start = performance.now();

    const updateIfChanged = () => {
      const el = ctaRef.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      if (r.width <= 10 || r.height <= 10) return;
      if (
        Math.abs(r.left - last.left) > 0.5 ||
        Math.abs(r.top - last.top) > 0.5 ||
        Math.abs(r.width - last.width) > 0.5 ||
        Math.abs(r.height - last.height) > 0.5
      ) {
        last = { left: r.left, top: r.top, width: r.width, height: r.height };
        setCtaRect(last);
      }
    };

    // Sync during the ~1.6s camera zoom settle, then only on window resize
    const settleLoop = (now: number) => {
      updateIfChanged();
      if (now - start < 1700) raf = requestAnimationFrame(settleLoop);
    };
    raf = requestAnimationFrame(settleLoop);
    window.addEventListener('resize', updateIfChanged);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', updateIfChanged);
      setCtaRect(null);
      setPrimary(null);
    };
  }, [setCtaRect]);

  return (
    <div className="screen-pad finale">
      <div className="finale-bg">
        <Tunnel staticRings dim />
      </div>
      <div className="finale-inner">
        <div className="badge-unlocked">
          <PixelHeart size={22} /> {f.badgeText} <PixelHeart size={22} />
        </div>
        <h2 dir="auto">{f.headline}</h2>
        <p dir="auto">{f.subtext}</p>
        <a
          ref={ctaRef}
          href={f.nextSurpriseUrl || PRIVATE_PC_URL}
          className="cta clickable"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            openNextSurprise();
          }}
        >
          {f.ctaLabel}
        </a>
      </div>
    </div>
  );
}
