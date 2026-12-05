import { useEffect } from 'react';
import { triggerPrimary, useStore } from './store';

/** Mouse wheel, touch swipe and keyboard (arrows / space / enter) navigation. */
export function useInputs() {
  useEffect(() => {
    let lockUntil = 0;
    let acc = 0;
    let accTimer = 0;

    const go = (dir: 1 | -1) => {
      const now = performance.now();
      if (now < lockUntil) return;
      const s = useStore.getState();
      if (s.step === 0 && !s.introReady) return;
      lockUntil = now + 1100;
      if (dir > 0) s.next();
      else s.prev();
    };

    const onWheel = (e: WheelEvent) => {
      if (useStore.getState().menuOpen) return;
      acc += e.deltaY;
      window.clearTimeout(accTimer);
      accTimer = window.setTimeout(() => (acc = 0), 180);
      if (Math.abs(acc) > 45) {
        go(acc > 0 ? 1 : -1);
        acc = 0;
      }
    };

    let ty = 0;
    let tx = 0;
    const onTouchStart = (e: TouchEvent) => {
      ty = e.touches[0].clientY;
      tx = e.touches[0].clientX;
    };
    const onTouchEnd = (e: TouchEvent) => {
      const dy = ty - e.changedTouches[0].clientY;
      const dx = tx - e.changedTouches[0].clientX;
      if (Math.abs(dy) > 60 && Math.abs(dy) > Math.abs(dx)) go(dy > 0 ? 1 : -1);
    };

    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      const onControl = !!t?.closest?.('button, a, input, textarea');
      switch (e.key) {
        case 'ArrowDown':
        case 'ArrowRight':
        case 'PageDown':
          e.preventDefault();
          go(1);
          break;
        case 'ArrowUp':
        case 'ArrowLeft':
        case 'PageUp':
          e.preventDefault();
          go(-1);
          break;
        case ' ':
        case 'Enter': {
          if (onControl) return;
          const s = useStore.getState();
          if (s.step === 0 && !s.introReady) return;
          if (s.step === 1 && performance.now() - s.stepChangedAt < 420) return;
          e.preventDefault();
          if (!e.repeat) triggerPrimary();
          break;
        }
        case 'Escape':
          useStore.getState().setMenu(false);
          break;
      }
    };

    // Buttons shouldn't keep focus (otherwise Space would re-click them instead of the chapter action).
    const onClick = (e: MouseEvent) => (e.target as HTMLElement | null)?.closest?.('button')?.blur();

    window.addEventListener('wheel', onWheel, { passive: true });
    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchend', onTouchEnd, { passive: true });
    window.addEventListener('keydown', onKey);
    document.addEventListener('click', onClick);
    return () => {
      window.removeEventListener('wheel', onWheel);
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchend', onTouchEnd);
      window.removeEventListener('keydown', onKey);
      document.removeEventListener('click', onClick);
    };
  }, []);
}
