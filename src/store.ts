import { create } from 'zustand';
import { experienceConfig, type CabinetStyle, type ChapterKind } from './config/experienceConfig';
import { setSfxEnabled, sfx } from './lib/audio';

export type StepId = 'intro' | 'reveal' | ChapterKind | 'finale';

export const STEPS: StepId[] = [
  'intro',
  'reveal',
  ...experienceConfig.chapters,
  'finale',
];

export const STEP_LABELS: Record<StepId, string> = {
  intro: 'Intro',
  reveal: 'The Cabinet',
  audio: 'Voice Memory',
  photos: 'Photo Memories',
  message: 'Written Message',
  finale: 'Next Surprise',
};

export interface ScreenRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

interface State {
  step: number;
  stepChangedAt: number;
  introReady: boolean;
  sceneReady: boolean;
  style: CabinetStyle;
  soundOn: boolean;
  menuOpen: boolean;
  voicePlaying: boolean;
  ctaRect: ScreenRect | null;
  goTo: (i: number) => void;
  next: () => void;
  prev: () => void;
  setIntroReady: (v: boolean) => void;
  setSceneReady: (v: boolean) => void;
  toggleStyle: () => void;
  toggleSound: () => void;
  setMenu: (v: boolean) => void;
  setVoicePlaying: (v: boolean) => void;
  setCtaRect: (r: ScreenRect | null) => void;
}

const clamp = (i: number) => Math.max(0, Math.min(STEPS.length - 1, i));

export const useStore = create<State>((set, get) => ({
  step: 0,
  stepChangedAt: 0,
  introReady: false,
  sceneReady: false,
  style: experienceConfig.cabinetStyle,
  soundOn: true,
  menuOpen: false,
  voicePlaying: false,
  ctaRect: null,
  goTo: (i) => {
    const target = clamp(i);
    if (target === get().step) return;
    sfx(target > get().step ? 'select' : 'back');
    set({ step: target, stepChangedAt: performance.now(), menuOpen: false });
  },
  next: () => get().goTo(get().step + 1),
  prev: () => get().goTo(get().step - 1),
  setIntroReady: (v) => set({ introReady: v }),
  setSceneReady: (v) => set({ sceneReady: v }),
  toggleStyle: () =>
    set((s) => ({ style: s.style === 'pure-black' ? 'black-neon-trim' : 'pure-black' })),
  toggleSound: () => {
    const v = !get().soundOn;
    setSfxEnabled(v);
    set({ soundOn: v });
    if (v) sfx('coin');
  },
  setMenu: (v) => set({ menuOpen: v }),
  setVoicePlaying: (v) => set({ voicePlaying: v }),
  setCtaRect: (ctaRect) => set({ ctaRect }),
}));

/* The active screen registers what "primary action" (Space / Enter / big white button) does. */
let primaryHandler: (() => void) | null = null;
export const setPrimary = (fn: (() => void) | null) => {
  primaryHandler = fn;
};
export const triggerPrimary = () => {
  if (primaryHandler) primaryHandler();
  else useStore.getState().next();
};
