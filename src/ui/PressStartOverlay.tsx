import { sfx } from '../lib/audio';
import { useStore } from '../store';

/**
 * Step 1 ('reveal') — Transparent full-screen click-anywhere target.
 * Guards against double-click spillovers from the intro screen so the 360° spin
 * and PRESS START reveal are never skipped accidentally.
 */
export function PressStartOverlay() {
  const active = useStore((s) => s.step === 1);
  const goTo = useStore((s) => s.goTo);

  return (
    <div
      className={`press-start-overlay ${active ? 'active clickable' : ''}`}
      onClick={() => {
        const s = useStore.getState();
        if (s.step !== 1 || performance.now() - s.stepChangedAt < 420) return;
        sfx('coin');
        goTo(2);
      }}
      role={active ? 'button' : undefined}
      tabIndex={active ? 0 : -1}
      aria-label="Press Start"
    />
  );
}
