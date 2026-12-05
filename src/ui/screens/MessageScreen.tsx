import { useCallback, useEffect, useRef, useState } from 'react';
import { experienceConfig } from '../../config/experienceConfig';
import { sfx } from '../../lib/audio';
import { setPrimary, useStore } from '../../store';

/** Chapter 4b — retro arcade dialogue box with a typewriter reveal. */
export function MessageScreen() {
  const { text, speaker } = experienceConfig.message;
  const [n, setN] = useState(0);
  const nRef = useRef(0);
  const done = n >= text.length;
  const next = useStore((s) => s.next);

  useEffect(() => {
    const id = window.setInterval(() => {
      if (nRef.current >= text.length) return window.clearInterval(id);
      nRef.current += 1;
      if (nRef.current % 3 === 0 && text[nRef.current - 1].trim()) sfx('type');
      setN(nRef.current);
    }, 34);
    return () => window.clearInterval(id);
  }, [text]);

  const advance = useCallback(() => {
    if (nRef.current < text.length) {
      nRef.current = text.length;
      setN(text.length);
      sfx('click');
    } else next();
  }, [text, next]);

  useEffect(() => {
    setPrimary(advance);
    return () => setPrimary(null);
  }, [advance]);

  return (
    <div className="screen-pad message">
      <div className="dialog clickable" onClick={advance} role="button">
        <div className="speaker">{speaker}</div>
        <div className="body">
          {text
            .slice(0, n)
            .split('\n')
            .map((line, i) => (
              <p key={i} dir="auto">
                {line}
              </p>
            ))}
          {!done && <span className="caret">█</span>}
        </div>
        <div className="dlg-foot">{done ? <span className="hint-blink">NEXT ▶</span> : <span>CLICK TO SKIP</span>}</div>
      </div>
    </div>
  );
}
