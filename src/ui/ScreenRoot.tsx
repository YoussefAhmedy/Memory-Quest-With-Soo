import type { SyntheticEvent } from 'react';
import { STEPS, useStore } from '../store';
import { AudioScreen } from './screens/AudioScreen';
import { FinaleScreen } from './screens/FinaleScreen';
import { MessageScreen } from './screens/MessageScreen';
import { PhotosScreen } from './screens/PhotosScreen';
import { TitleScreen } from './screens/TitleScreen';

const stop = (e: SyntheticEvent) => e.stopPropagation();

/** The DOM that is mounted flush on the cabinet's CRT glass (via drei <Html transform>). */
export function ScreenRoot({ width, height }: { width: number; height: number }) {
  const id = STEPS[useStore((s) => s.step)];
  return (
    <div
      className="crt"
      style={{ width, height }}
      // Keep screen clicks from also reaching the R3F canvas listeners (no double-firing).
      onClick={stop}
      onPointerDown={stop}
      onPointerUp={stop}
      onPointerMove={stop}
      onDoubleClick={stop}
    >
      <div className="crt-content" key={id === 'intro' || id === 'reveal' ? 'title' : id}>
        {id === 'intro' && <TitleScreen mode="intro" />}
        {id === 'reveal' && <TitleScreen mode="reveal" />}
        {id === 'audio' && <AudioScreen />}
        {id === 'photos' && <PhotosScreen />}
        {id === 'message' && <MessageScreen />}
        {id === 'finale' && <FinaleScreen />}
      </div>
      <div className="crt-phosphor" />
      <div className="crt-scan" />
      <div className="crt-vig" />
      <div className="crt-glare" />
    </div>
  );
}
