import type { CSSProperties } from 'react';

const OUTLINE =
  'drop-shadow(3px 0 0 #fff) drop-shadow(-3px 0 0 #fff) drop-shadow(0 3px 0 #fff) drop-shadow(0 -3px 0 #fff) drop-shadow(0 4px 6px rgba(0,0,0,.5))';

const HEART_OUTLINED = [
  '..BB...BB..',
  '.BHRB.BRRB.',
  'BHHRRBBRRRB',
  'BRRRRRRRRRB',
  'BRRRRRRRRRB',
  '.BRRRRRRRB.',
  '..BRRRRRB..',
  '...BRRRB...',
  '....BRB....',
  '.....B.....',
];

export function PixelHeart({ size = 40, className, style }: { size?: number; className?: string; style?: CSSProperties }) {
  return (
    <svg width={size} height={(size * 10) / 11} viewBox="0 0 11 10" shapeRendering="crispEdges" className={className} style={style}>
      {HEART_OUTLINED.flatMap((row, y) =>
        [...row].map((c, x) => {
          if (c === '.') return null;
          const fill = c === 'B' ? '#000000' : c === 'H' ? '#ffd2d7' : '#ff4d5a';
          return <rect key={`${x}-${y}`} x={x} y={y} width="1.03" height="1.03" fill={fill} />;
        }),
      )}
    </svg>
  );
}

export function MicSticker({ size = 90, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" className={className} style={{ filter: OUTLINE }}>
      <rect x="22" y="6" width="20" height="30" rx="10" fill="#cfcfd8" stroke="#2a2a33" strokeWidth="3" />
      <path d="M26 14h12M26 20h12M26 26h12" stroke="#2a2a33" strokeWidth="2.5" />
      <path d="M14 30c0 12 8 18 18 18s18-6 18-18" fill="none" stroke="#2a2a33" strokeWidth="4" strokeLinecap="round" />
      <path d="M32 48v10M22 58h20" stroke="#2a2a33" strokeWidth="4" strokeLinecap="round" />
    </svg>
  );
}

export function CameraSticker({ size = 90, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" className={className} style={{ filter: OUTLINE }}>
      <rect x="6" y="18" width="52" height="36" rx="6" fill="#b9b9c4" stroke="#2a2a33" strokeWidth="3" />
      <rect x="14" y="10" width="14" height="10" rx="2" fill="#8a8a96" stroke="#2a2a33" strokeWidth="3" />
      <circle cx="32" cy="36" r="13" fill="#3a3a48" stroke="#2a2a33" strokeWidth="3" />
      <circle cx="32" cy="36" r="7" fill="#7aa8ff" stroke="#2a2a33" strokeWidth="2" />
      <circle cx="28" cy="32" r="2" fill="#fff" />
      <rect x="45" y="23" width="7" height="5" rx="1" fill="#ff5fb0" />
    </svg>
  );
}

export function CamcorderSticker({ size = 100, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" className={className} style={{ filter: OUTLINE }}>
      <rect x="6" y="20" width="40" height="28" rx="5" fill="#a9a9b4" stroke="#2a2a33" strokeWidth="3" />
      <path d="M46 28l12-7v22l-12-7z" fill="#8a8a96" stroke="#2a2a33" strokeWidth="3" strokeLinejoin="round" />
      <circle cx="24" cy="34" r="9" fill="#3a3a48" stroke="#2a2a33" strokeWidth="3" />
      <circle cx="24" cy="34" r="4" fill="#7aa8ff" />
      <rect x="12" y="12" width="18" height="8" rx="2" fill="#7a7a86" stroke="#2a2a33" strokeWidth="3" />
      <circle cx="40" cy="26" r="2.5" fill="#ff3355" />
    </svg>
  );
}
