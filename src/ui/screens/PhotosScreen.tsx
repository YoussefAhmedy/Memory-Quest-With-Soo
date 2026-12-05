import { useCallback, useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { experienceConfig } from '../../config/experienceConfig';
import { sfx } from '../../lib/audio';
import { placeholderPhoto } from '../../lib/placeholders';
import { setPrimary } from '../../store';
import { CameraSticker } from '../Stickers';

// Resting pose of the card at stack depth 0 (front), 1, 2, 3…
const POSES = [
  { x: 95, y: 0, r: 4 },
  { x: -115, y: 12, r: -8 },
  { x: -10, y: -16, r: -2 },
  { x: 180, y: 18, r: 11 },
  { x: -190, y: -8, r: -13 },
];

/** Chapter 3 — a stack of tilted, overlapping polaroids. Click a card to bring it to the front / cycle. */
export function PhotosScreen() {
  const photos = useMemo(() => experienceConfig.photos.slice(0, 5), []);
  const [order, setOrder] = useState<number[]>(() => photos.map((_, i) => i)); // order[0] = front

  const cycle = useCallback(() => {
    sfx('click');
    setOrder((o) => [...o.slice(1), o[0]]);
  }, []);

  useEffect(() => {
    setPrimary(cycle);
    return () => setPrimary(null);
  }, [cycle]);

  const bringToFront = (idx: number) => {
    sfx('click');
    setOrder((o) => (o[0] === idx ? [...o.slice(1), o[0]] : [idx, ...o.filter((i) => i !== idx)]));
  };

  return (
    <div className="screen-pad photos">
      <CameraSticker className="cam-sticker" size={84} />
      <div className="stack">
        {photos.map((p, i) => {
          const depth = order.indexOf(i);
          const pose = POSES[depth % POSES.length];
          return (
            <motion.button
              key={i}
              className="polaroid clickable"
              onClick={() => bringToFront(i)}
              initial={false}
              animate={{ x: pose.x, y: pose.y, rotate: pose.r, scale: 1 - depth * 0.025 }}
              whileHover={depth === 0 ? { scale: 1.03 } : undefined}
              transition={{ type: 'spring', stiffness: 220, damping: 22 }}
              style={{ zIndex: photos.length - depth }}
              aria-label={p.caption}
            >
              <div className="ph">
                <img src={p.src || placeholderPhoto(i)} alt="" draggable={false} />
              </div>
              <div className="cap" dir="auto">
                {p.caption}
              </div>
            </motion.button>
          );
        })}
      </div>
      <div className="photo-count">
        {order[0] + 1} / {photos.length} · TAP A PHOTO
      </div>
    </div>
  );
}
