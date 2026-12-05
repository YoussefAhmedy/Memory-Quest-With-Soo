import { useEffect, useRef } from 'react';
import { experienceConfig } from '../../config/experienceConfig';
import { PixelHeart } from '../Stickers';

const RINGS_PER_WAVE = 14;
const RING_TRAVEL_SEC = 2.25;
const RING_STAGGER_SEC = 0.11;
const PAUSE_SEC = 1.25;
const WAVE_CYCLE_SEC = (RINGS_PER_WAVE - 1) * RING_STAGGER_SEC + RING_TRAVEL_SEC + PAUSE_SEC;

const smoothstep = (e0: number, e1: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};

const toTitleCase = (s: string) => (s === s.toUpperCase() ? s.charAt(0).toUpperCase() + s.slice(1).toLowerCase() : s);

/**
 * Traces a clean concentric rounded rectangle with subtle CRT glass barrel bow.
 */
function traceRoundedCrtRing(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  hw: number,
  hh: number,
  bow = 0.032,
) {
  const cr = Math.min(hw, hh) * 0.24;
  const bx = hw * bow;
  const by = hh * bow;

  ctx.beginPath();
  ctx.moveTo(cx - hw + cr, cy - hh);
  ctx.quadraticCurveTo(cx, cy - hh - by, cx + hw - cr, cy - hh);
  ctx.quadraticCurveTo(cx + hw, cy - hh, cx + hw, cy - hh + cr);
  ctx.quadraticCurveTo(cx + hw + bx, cy, cx + hw, cy + hh - cr);
  ctx.quadraticCurveTo(cx + hw, cy + hh, cx + hw - cr, cy + hh);
  ctx.quadraticCurveTo(cx, cy + hh + by, cx - hw + cr, cy + hh);
  ctx.quadraticCurveTo(cx - hw, cy + hh, cx - hw, cy + hh - cr);
  ctx.quadraticCurveTo(cx - hw - bx, cy, cx - hw, cy - hh + cr);
  ctx.quadraticCurveTo(cx - hw, cy - hh, cx - hw + cr, cy - hh);
  ctx.closePath();
}

function createScanlinePattern(ctx: CanvasRenderingContext2D): CanvasPattern | null {
  const p = document.createElement('canvas');
  p.width = 4;
  p.height = 4;
  const pg = p.getContext('2d');
  if (!pg) return null;
  pg.clearRect(0, 0, 4, 4);
  pg.fillStyle = 'rgba(0, 0, 0, 0.48)';
  pg.fillRect(0, 2, 4, 2);
  return ctx.createPattern(p, 'repeat');
}

/**
 * 60fps CRT-warped concentric neon tunnel waves:
 * - "waves" mode: thick luminous white-pink / hot rose-pink bands with cyan/red CRT
 *   chromatic aberration and crisp horizontal scanlines, separated by dark black bands.
 * - "static" mode: subtle stationary concentric rounded-rectangle rings for the Finale CRT.
 */
export function Tunnel({
  dim = false,
  active = true,
  staticRings = false,
}: {
  rings?: number;
  dim?: boolean;
  active?: boolean;
  staticRings?: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const scanPattern = createScanlinePattern(ctx);
    let w = 0;
    let h = 0;
    let dpr = 1;

    const resize = () => {
      w = Math.max(1, canvas.clientWidth || 960);
      h = Math.max(1, canvas.clientHeight || 595);
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    let raf = 0;
    const startTime = performance.now();

    const drawStatic = () => {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = '#030107';
      ctx.fillRect(0, 0, w, h);

      const cx = w * 0.5;
      const cy = h * 0.5;
      const count = 6;
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 1; i <= count; i++) {
        const u = i / count;
        const hw = w * 0.5 * (0.28 + u * 0.78);
        const hh = h * 0.5 * (0.28 + u * 0.78);
        const alpha = (dim ? 0.16 : 0.34) * (0.55 + 0.45 * u);
        traceRoundedCrtRing(ctx, cx, cy, hw, hh, 0.016);
        ctx.strokeStyle = `hsla(${315 + i * 3}, 92%, 58%, ${alpha.toFixed(4)})`;
        ctx.lineWidth = Math.max(1.2, Math.min(w, h) * 0.0028);
        ctx.stroke();
      }
      ctx.globalCompositeOperation = 'source-over';
    };

    const drawFrame = (now: number) => {
      if (staticRings) {
        drawStatic();
        return;
      }
      if (active) raf = requestAnimationFrame(drawFrame);

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, w, h);

      const elapsed = (now - startTime) / 1000;
      const cycleTime = elapsed % WAVE_CYCLE_SEC;
      const cx = w * 0.5;
      const cy = h * 0.5;
      const baseThickness = Math.max(6, Math.min(w, h) * 0.022);
      const dimMul = dim ? 0.38 : 0.96;

      ctx.globalCompositeOperation = 'lighter';
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';

      for (let i = 0; i < RINGS_PER_WAVE; i++) {
        const localT = cycleTime - i * RING_STAGGER_SEC;
        if (localT <= 0 || localT >= RING_TRAVEL_SEC) continue;

        const u = localT / RING_TRAVEL_SEC;
        const scale = 0.04 + 1.44 * Math.pow(u, 1.55);
        const hw = cx * scale;
        const hh = cy * scale;

        const fadeIn = smoothstep(0.01, 0.16, u);
        const fadeOut = 1 - smoothstep(0.76, 1.0, u);
        const alpha = fadeIn * fadeOut * dimMul;
        if (alpha <= 0.004) continue;

        const lw = baseThickness * (0.35 + 1.55 * Math.pow(u, 0.85));

        // 1. CRT RGB chromatic aberration fringes (outer cyan/teal & inner warm magenta-red)
        if (!dim && u > 0.14) {
          const caAlpha = alpha * 0.34 * smoothstep(0.14, 0.45, u);
          traceRoundedCrtRing(ctx, cx, cy, hw * 1.012, hh * 1.012);
          ctx.strokeStyle = `rgba(75, 235, 225, ${caAlpha.toFixed(4)})`;
          ctx.lineWidth = lw * 0.58;
          ctx.stroke();

          traceRoundedCrtRing(ctx, cx, cy, hw * 0.988, hh * 0.988);
          ctx.strokeStyle = `rgba(255, 45, 115, ${(caAlpha * 0.85).toFixed(4)})`;
          ctx.lineWidth = lw * 0.58;
          ctx.stroke();
        }

        // 2. Rich violet / magenta outer band falloff
        const bodyHue = 282 + 44 * smoothstep(0.1, 0.8, u);
        traceRoundedCrtRing(ctx, cx, cy, hw, hh);
        ctx.strokeStyle = `hsla(${bodyHue}, 88%, 48%, ${(alpha * 0.66).toFixed(4)})`;
        ctx.lineWidth = lw * 1.4;
        ctx.stroke();

        // 3. Hot rose-pink shoulder (#ff6bb5)
        traceRoundedCrtRing(ctx, cx, cy, hw, hh);
        ctx.strokeStyle = `hsla(${320 + 12 * u}, 96%, 68%, ${(alpha * 0.86).toFixed(4)})`;
        ctx.lineWidth = lw * 0.86;
        ctx.stroke();

        // 4. Luminous soft white-pink crest (#ffdff2)
        traceRoundedCrtRing(ctx, cx, cy, hw, hh);
        ctx.strokeStyle = `hsla(328, 100%, 91%, ${(alpha * 0.94).toFixed(4)})`;
        ctx.lineWidth = lw * 0.38;
        ctx.stroke();
      }

      // Authentic horizontal CRT TV scanlines across the glowing bands
      ctx.globalCompositeOperation = 'source-over';
      if (scanPattern) {
        ctx.fillStyle = scanPattern;
        ctx.fillRect(0, 0, w, h);
      }

      // Dark CRT curved-glass corner vignette
      const vig = ctx.createRadialGradient(cx, cy, Math.min(w, h) * 0.25, cx, cy, Math.max(w, h) * 0.7);
      vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
      vig.addColorStop(1, 'rgba(0, 0, 0, 0.82)');
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, w, h);
    };

    drawFrame(performance.now());

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [dim, active, staticRings]);

  return (
    <div className="tunnel" aria-hidden>
      <canvas ref={canvasRef} className="tunnel-canvas" />
    </div>
  );
}

/**
 * Title screen rendered live on the 3D cabinet's tilted CRT glass.
 * Compact slanted `Memory` / `Quest` with contoured solid black silhouette,
 * snug tilted pixel hearts, and tiny sine-wave `CLICK TO PLAY`.
 */
export function TitleScreen({ active = true }: { mode: 'intro' | 'reveal'; active?: boolean }) {
  const { projectName, titleScreen } = experienceConfig;
  const words = projectName.trim().split(/\s+/).map(toTitleCase);
  const lines =
    words.length > 1
      ? [words.slice(0, Math.ceil(words.length / 2)).join(' '), words.slice(Math.ceil(words.length / 2)).join(' ')]
      : words;
  const promptChars = [...titleScreen.introPrompt];

  return (
    <div className="title-fill">
      <Tunnel active={active} />
      <div className="title-center">
        <div className="logo-wrap">
          <h1 className="logo" dir="auto">
            {lines.map((l, i) => (
              <span key={i}>{l}</span>
            ))}
          </h1>
          <PixelHeart className="heart h1" size={0} />
          <PixelHeart className="heart h2" size={0} />
        </div>
        <p className="title-prompt" aria-label={titleScreen.introPrompt}>
          {promptChars.map((ch, i) => (
            <span
              key={i}
              className="wave-char"
              style={{ animationDelay: `${-(promptChars.length - i) * 0.11}s` }}
            >
              {ch === ' ' ? '\u00A0' : ch}
            </span>
          ))}
        </p>
      </div>
    </div>
  );
}
