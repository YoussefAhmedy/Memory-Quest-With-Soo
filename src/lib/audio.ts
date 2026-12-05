/**
 * Audio helpers:
 *  • sfx()            — tiny toggleable 8-bit UI sounds (Web Audio, no assets)
 *  • voice            — voice-note player. Uses a real file when `src` is set,
 *                       otherwise a synthesised "babble" voice so the demo works
 *                       with zero assets. Exposes live levels for the waveform.
 */

let ctx: AudioContext | null = null;

export function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!ctx) {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

/** Call inside early user tap/click gestures so mobile iOS/Android audio unlocks cleanly. */
export function unlockAudio() {
  const c = getCtx();
  if (c && c.state === 'suspended') void c.resume();
}

let sfxOn = true;
export const setSfxEnabled = (v: boolean) => {
  sfxOn = v;
};

export type SfxKind = 'click' | 'select' | 'confirm' | 'back' | 'whoosh' | 'coin' | 'type';

function tone(c: AudioContext, freq: number, start: number, dur: number, type: OscillatorType, gain: number, endFreq?: number) {
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, start);
  if (endFreq) o.frequency.exponentialRampToValueAtTime(endFreq, start + dur);
  g.gain.setValueAtTime(0.0001, start);
  g.gain.exponentialRampToValueAtTime(gain, start + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  o.connect(g).connect(c.destination);
  o.start(start);
  o.stop(start + dur + 0.02);
}

export function sfx(kind: SfxKind) {
  if (!sfxOn) return;
  const c = getCtx();
  if (!c) return;
  const t = c.currentTime;
  switch (kind) {
    case 'click':
      tone(c, 880, t, 0.07, 'square', 0.05, 660);
      break;
    case 'type':
      tone(c, 1200 + Math.random() * 200, t, 0.025, 'square', 0.018);
      break;
    case 'select':
      tone(c, 523, t, 0.07, 'square', 0.05);
      tone(c, 784, t + 0.07, 0.1, 'square', 0.05);
      break;
    case 'back':
      tone(c, 440, t, 0.08, 'square', 0.05);
      tone(c, 294, t + 0.08, 0.1, 'square', 0.05);
      break;
    case 'confirm':
      [523, 659, 784, 1047].forEach((f, i) => tone(c, f, t + i * 0.07, 0.12, 'square', 0.05));
      break;
    case 'coin':
      tone(c, 988, t, 0.08, 'square', 0.06);
      tone(c, 1319, t + 0.08, 0.35, 'square', 0.06);
      break;
    case 'whoosh':
      tone(c, 120, t, 0.9, 'sawtooth', 0.03, 900);
      break;
  }
}

/* ───────────────────────── Voice note engine ───────────────────────── */

interface Syllable {
  start: number;
  dur: number;
  f0: number;
  f1: number;
  vowel: [number, number];
}

const VOWELS: [number, number][] = [
  [800, 1200],
  [500, 1800],
  [320, 2300],
  [500, 900],
  [320, 800],
];

function mulberry32(a: number) {
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function buildSchedule(duration: number): Syllable[] {
  const rnd = mulberry32(1337);
  const out: Syllable[] = [];
  let t = 0.35;
  while (t < duration - 0.5) {
    const dur = 0.11 + rnd() * 0.17;
    const f0 = 120 + rnd() * 90;
    out.push({
      start: t,
      dur,
      f0,
      f1: f0 * (0.85 + rnd() * 0.35),
      vowel: VOWELS[Math.floor(rnd() * VOWELS.length)],
    });
    t += dur + 0.04 + (rnd() > 0.82 ? 0.28 + rnd() * 0.25 : rnd() * 0.05);
  }
  return out;
}

type Listener = () => void;

class VoiceEngine {
  private audioEl: HTMLAudioElement | null = null;
  private mediaSource: MediaElementAudioSourceNode | null = null;
  private master: GainNode | null = null;
  private analyser: AnalyserNode | null = null;
  private data: Uint8Array<ArrayBuffer> | null = null;

  private src = '';
  private synthDur = 8;
  private schedule: Syllable[] = [];
  private synthT = 0;
  private nextIdx = 0;
  private raf = 0;
  private last = 0;

  playing = false;
  private listeners = new Set<Listener>();

  subscribe(fn: Listener) {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  }
  private emit() {
    this.listeners.forEach((l) => l());
  }

  configure(src: string, placeholderDuration: number) {
    if (this.src === src && this.synthDur === placeholderDuration && (this.audioEl || !src)) return;
    this.pause();
    this.src = src;
    this.synthDur = placeholderDuration;
    this.schedule = buildSchedule(placeholderDuration);
    this.synthT = 0;
    this.nextIdx = 0;
    if (src) {
      this.audioEl = new Audio(src);
      this.audioEl.preload = 'auto';
      this.audioEl.setAttribute('playsinline', '');
      this.audioEl.addEventListener('ended', () => this.finish());
      this.audioEl.addEventListener('error', () => {
        // Missing file → silently fall back to the synthesised voice note.
        this.audioEl = null;
        this.src = '';
      });
    } else {
      this.audioEl = null;
    }
  }

  private ensureGraph() {
    const c = getCtx();
    if (!c) return null;
    if (!this.master) {
      this.master = c.createGain();
      this.master.gain.value = 0.9;
      this.analyser = c.createAnalyser();
      this.analyser.fftSize = 128;
      this.analyser.smoothingTimeConstant = 0.7;
      this.data = new Uint8Array(new ArrayBuffer(this.analyser.frequencyBinCount));
      this.master.connect(this.analyser);
      this.analyser.connect(c.destination);
    }
    if (this.audioEl && !this.mediaSource) {
      try {
        this.mediaSource = c.createMediaElementSource(this.audioEl);
        this.mediaSource.connect(this.master);
      } catch {
        /* ignore */
      }
    }
    return c;
  }

  get duration() {
    if (this.audioEl && isFinite(this.audioEl.duration) && this.audioEl.duration > 0) return this.audioEl.duration;
    return this.synthDur;
  }
  get currentTime() {
    return this.audioEl ? this.audioEl.currentTime : this.synthT;
  }
  get finished() {
    return !this.playing && this.currentTime >= this.duration - 0.05;
  }

  play() {
    if (this.playing) return;
    if (this.finished) this.seekStart();
    const c = this.ensureGraph();
    if (c && c.state === 'suspended') void c.resume();
    this.playing = true;
    if (this.audioEl) {
      const p = this.audioEl.play();
      if (p) void p.catch(() => this.pause());
    } else if (c) {
      this.last = performance.now();
      const loop = () => {
        if (!this.playing) return;
        const now = performance.now();
        this.synthT += (now - this.last) / 1000;
        this.last = now;
        while (this.nextIdx < this.schedule.length && this.schedule[this.nextIdx].start <= this.synthT) {
          this.speak(c, this.schedule[this.nextIdx]);
          this.nextIdx++;
        }
        if (this.synthT >= this.synthDur) {
          this.synthT = this.synthDur;
          this.finish();
          return;
        }
        this.raf = requestAnimationFrame(loop);
      };
      this.raf = requestAnimationFrame(loop);
    }
    this.emit();
  }

  pause() {
    if (!this.playing) return;
    this.playing = false;
    cancelAnimationFrame(this.raf);
    this.audioEl?.pause();
    this.emit();
  }

  toggle() {
    if (this.playing) this.pause();
    else this.play();
  }

  private seekStart() {
    this.synthT = 0;
    this.nextIdx = 0;
    if (this.audioEl) this.audioEl.currentTime = 0;
  }

  restart() {
    this.pause();
    this.seekStart();
    this.play();
  }

  reset() {
    this.pause();
    this.seekStart();
    this.emit();
  }

  private finish() {
    this.playing = false;
    cancelAnimationFrame(this.raf);
    this.emit();
  }

  private speak(c: AudioContext, s: Syllable) {
    if (!this.master) return;
    const t = c.currentTime;
    const osc = c.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(s.f0, t);
    osc.frequency.linearRampToValueAtTime(s.f1, t + s.dur);
    const lfo = c.createOscillator();
    const lfoGain = c.createGain();
    lfo.frequency.value = 5.5;
    lfoGain.gain.value = 3;
    lfo.connect(lfoGain).connect(osc.frequency);
    const env = c.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.exponentialRampToValueAtTime(0.5, t + 0.025);
    env.gain.exponentialRampToValueAtTime(0.0001, t + s.dur);
    s.vowel.forEach((f, i) => {
      const bp = c.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = f;
      bp.Q.value = 6;
      const g = c.createGain();
      g.gain.value = i === 0 ? 1 : 0.55;
      osc.connect(bp).connect(g).connect(env);
    });
    env.connect(this.master);
    osc.start(t);
    lfo.start(t);
    osc.stop(t + s.dur + 0.03);
    lfo.stop(t + s.dur + 0.03);
  }

  /** Returns `n` normalised (0..1) levels for the waveform. */
  levels(n: number): number[] {
    const out = new Array<number>(n).fill(0);
    if (!this.playing) return out;
    let sum = 0;
    if (this.analyser && this.data) {
      this.analyser.getByteFrequencyData(this.data);
      const bins = Math.min(this.data.length, 48);
      for (let i = 0; i < n; i++) {
        const b = Math.floor((i / n) * bins);
        const v = this.data[b] / 255;
        out[i] = v;
        sum += v;
      }
    }
    if (sum < 0.01) {
      const t = performance.now() / 1000;
      for (let i = 0; i < n; i++) out[i] = 0.25 + 0.35 * Math.abs(Math.sin(t * 7 + i * 0.7) * Math.cos(t * 3 + i * 0.25));
    }
    return out;
  }
}

export const voice = new VoiceEngine();
