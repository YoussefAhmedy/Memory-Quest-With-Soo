import { useEffect } from 'react';
import { sfx } from '../lib/audio';
import { STEPS, STEP_LABELS, useStore } from '../store';

/**
 * Minimal top-right HUD: hidden during intro, tunnel, and PRESS START (step <= 1);
 * fades in smoothly once inside the active arcade. Plus bottom progress dots.
 */
export function Hud() {
  const { menuOpen, setMenu, step, goTo, soundOn, toggleSound, style, toggleStyle } = useStore();
  const showMenuBtn = step >= 2;

  useEffect(() => {
    if (!showMenuBtn && menuOpen) setMenu(false);
  }, [showMenuBtn, menuOpen, setMenu]);

  return (
    <>
      <button
        className={`hud-burger clickable ${showMenuBtn ? 'show' : ''}`}
        aria-label="Menu"
        aria-expanded={menuOpen}
        tabIndex={showMenuBtn ? 0 : -1}
        onClick={() => {
          if (!showMenuBtn) return;
          sfx('click');
          setMenu(!menuOpen);
        }}
      >
        <span />
        <span />
        <span />
      </button>

      {menuOpen && showMenuBtn && <div className="hud-backdrop" onClick={() => setMenu(false)} />}
      <nav className={`hud-menu ${menuOpen && showMenuBtn ? 'open' : ''}`} aria-hidden={!menuOpen || !showMenuBtn}>
        <h3>CHAPTERS</h3>
        <ol>
          {STEPS.map((id, i) => (
            <li key={id}>
              <button className={`clickable ${i === step ? 'active' : ''}`} onClick={() => goTo(i)} tabIndex={menuOpen && showMenuBtn ? 0 : -1}>
                <b>{String(i).padStart(2, '0')}</b> {STEP_LABELS[id]}
              </button>
            </li>
          ))}
        </ol>
        <h3>OPTIONS</h3>
        <button className="opt clickable" onClick={toggleSound} tabIndex={menuOpen && showMenuBtn ? 0 : -1}>
          8-BIT SFX <em className={soundOn ? 'on' : ''}>{soundOn ? 'ON' : 'OFF'}</em>
        </button>
        <button
          className="opt clickable"
          onClick={() => {
            sfx('click');
            toggleStyle();
          }}
          tabIndex={menuOpen && showMenuBtn ? 0 : -1}
        >
          CABINET <em className={style === 'black-neon-trim' ? 'on' : ''}>{style === 'pure-black' ? 'PURE BLACK' : 'NEON TRIM'}</em>
        </button>
      </nav>

      {step > 1 && (
        <div className="hud-bottom">
          <div className="dots">
            {STEPS.map((id, i) =>
              i < 2 ? null : (
                <button key={id} className={`clickable ${i === step ? 'active' : ''}`} onClick={() => goTo(i)} aria-label={STEP_LABELS[id]} title={STEP_LABELS[id]} />
              ),
            )}
          </div>
          <p>
            SCROLL / ↑ ↓ · SPACE: ACTION · <span style={{ color: '#3be37a' }}>■</span> BACK <span style={{ color: '#ff4a64' }}>■</span> NEXT <span style={{ color: '#fff' }}>■</span> ACTION
          </p>
        </div>
      )}
    </>
  );
}
