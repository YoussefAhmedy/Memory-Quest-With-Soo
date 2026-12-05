import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { experienceConfig, VOICE_MEMO_SUBTITLES } from '../../config/experienceConfig';
import { sfx, voice } from '../../lib/audio';
import { setPrimary, useStore } from '../../store';
import { MicSticker } from '../Stickers';

export { VOICE_MEMO_SUBTITLES };

const COLS = 56;
const SEG = 7; // px per pixel-segment
const MAX_SEGS = 8; // above & below the centre line

const fmt = (s: number) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/** Stage 1 — voice memory: REC timer, segmented pixel waveform, synced RTL Arabic subtitles, controls. */
export function AudioScreen() {
  const cfg = experienceConfig.audio;
  const canvas = useRef<HTMLCanvasElement>(null);
  const setVoicePlaying = useStore((s) => s.setVoicePlaying);
  const playing = useStore((s) => s.voicePlaying);
  const [time, setTime] = useState(0);
  const [started, setStarted] = useState(false);

  useEffect(() => {
    voice.configure(cfg.src, cfg.placeholderDuration);
    voice.reset();
    const unsub = voice.subscribe(() => {
      setVoicePlaying(voice.playing);
      if (voice.playing) setStarted(true);
    });
    setPrimary(() => voice.toggle());
    return () => {
      unsub();
      setPrimary(null);
      voice.reset();
      setVoicePlaying(false);
    };
  }, [cfg.src, cfg.placeholderDuration, setVoicePlaying]);

  // animation loop: waveform + timer synced to audio.currentTime
  useEffect(() => {
    let raf = 0;
    const smooth = new Array<number>(COLS).fill(0);
    const draw = () => {
      raf = requestAnimationFrame(draw);
      const c = canvas.current;
      if (!c) return;
      const g = c.getContext('2d')!;
      const dur = voice.duration || 1;
      const cur = voice.currentTime;
      const prog = cur / dur;
      setTime((t) => (cur === 0 && t !== 0 ? 0 : Math.abs(t - cur) >= 0.08 ? cur : t));
      const lv = voice.levels(COLS);
      g.clearRect(0, 0, c.width, c.height);
      g.save();
      g.scale(2, 2);
      const colW = 700 / COLS;
      const midY = 60;
      for (let i = 0; i < COLS; i++) {
        const env = 0.55 + 0.45 * Math.sin((i / COLS) * Math.PI); // taller in the middle
        smooth[i] += (lv[i] * env - smooth[i]) * 0.35;
        const segs = Math.round(smooth[i] * MAX_SEGS * 1.5);
        const t = i / (COLS - 1);
        const r = Math.round(255 - t * 100);
        const gC = Math.round(79 + t * 13);
        const b = Math.round(184 + t * 55);
        const played = i / COLS <= prog;
        const alpha = played ? 1 : 0.38;
        const x = i * colW + (colW - SEG) / 2;
        // baseline dash (always visible, like an idle line)
        g.fillStyle = `rgba(${r},${gC},${b},${alpha})`;
        g.fillRect(x, midY - SEG / 4, SEG, SEG / 2);
        for (let s = 1; s <= Math.min(segs, MAX_SEGS); s++) {
          g.fillRect(x, midY - SEG / 4 - s * (SEG + 1.5), SEG, SEG);
          g.fillRect(x, midY + SEG / 4 + (s - 1) * (SEG + 1.5) + 1.5, SEG, SEG);
        }
      }
      g.restore();
    };
    draw();
    return () => cancelAnimationFrame(raf);
  }, []);

  const finished = !playing && time >= (voice.duration || 1) - 0.05;
  const activeCaption = started
    ? VOICE_MEMO_SUBTITLES.find((cap) => time >= cap.start && time < cap.end) ?? null
    : null;

  return (
    <div className="screen-pad audio">
      <div className="rec-badge">
        <span className={`rec-dot ${playing ? 'on' : ''}`} />
        <span>REC {fmt(time)}</span>
      </div>

      <canvas ref={canvas} width={1400} height={240} className="wave" />

      <div className="transcript">
        <div className="tlabel">VOICE MEMO</div>
        <div className="ar-sub-wrap" dir="rtl" lang="ar">
          <AnimatePresence mode="wait">
            {activeCaption ? (
              <motion.blockquote
                key={activeCaption.start}
                dir="rtl"
                className="ar-sub"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.24, ease: 'easeOut' }}
              >
                {activeCaption.text}
              </motion.blockquote>
            ) : !started ? (
              <motion.p
                key="idle"
                dir="rtl"
                className="ar-sub ar-sub-idle"
                initial={{ opacity: 0 }}
                animate={{ opacity: 0.55 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.2 }}
              >
                اضغطي تشغيل لسماع التسجيل...
              </motion.p>
            ) : null}
          </AnimatePresence>
        </div>
      </div>

      <div className="controls">
        <button
          className="px-btn clickable"
          onClick={() => {
            sfx('click');
            voice.restart();
          }}
          aria-label="Replay"
        >
          ↺
        </button>
        <button
          className="px-btn big clickable"
          onClick={() => {
            sfx('click');
            voice.toggle();
          }}
        >
          {playing ? '❚❚ PAUSE' : finished ? '↺ REPLAY' : '▶ PLAY'}
        </button>
      </div>
      {!started && <div className="hint-blink">PRESS ▶ TO HEAR IT</div>}
      <MicSticker className="mic" size={96} />
    </div>
  );
}
