/** Self-contained placeholder art (SVG data URIs) so the project works with zero assets. */

const PALETTES: [string, string, string, string][] = [
  ['#2b0a4f', '#ff3ea5', '#ffd166', '#6a2bd9'],
  ['#071a52', '#00a3ff', '#ff6ec7', '#3a1c9c'],
  ['#3a0a3a', '#ff7a59', '#ffe08a', '#c026d3'],
  ['#0b1f3a', '#22d3ee', '#f472b6', '#7c3aed'],
];

const HEART = 'M0 2 L1 1 L2 1 L3 2 L4 1 L5 1 L6 2 L6 4 L3 7 L0 4 Z';

export function placeholderPhoto(index: number): string {
  const [bg, a, sun, mt] = PALETTES[index % PALETTES.length];
  const stars = Array.from({ length: 26 }, (_, i) => {
    const x = (i * 97 + index * 41) % 640;
    const y = (i * 53 + index * 17) % 220;
    return `<rect x="${x}" y="${y}" width="4" height="4" fill="#fff" opacity="${0.35 + ((i * 7) % 5) / 10}"/>`;
  }).join('');
  const grid = Array.from({ length: 9 }, (_, i) => `<line x1="0" x2="640" y1="${300 + i * i * 4 + 6}" y2="${300 + i * i * 4 + 6}" stroke="${a}" stroke-opacity=".55"/>`).join('');
  const rays = Array.from({ length: 13 }, (_, i) => `<line x1="${320 + (i - 6) * 20}" y1="300" x2="${320 + (i - 6) * 140}" y2="520" stroke="${a}" stroke-opacity=".45"/>`).join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 520" shape-rendering="crispEdges">
  <defs>
    <linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${bg}"/><stop offset="1" stop-color="${a}"/></linearGradient>
    <linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${sun}"/><stop offset="1" stop-color="${a}"/></linearGradient>
  </defs>
  <rect width="640" height="520" fill="url(#s)"/>
  ${stars}
  <circle cx="320" cy="250" r="96" fill="url(#g)"/>
  <polygon points="0,300 90,200 170,270 260,170 360,290 450,210 540,280 640,220 640,310 0,310" fill="${mt}"/>
  <rect y="300" width="640" height="220" fill="${bg}"/>
  ${grid}${rays}
  <g transform="translate(${70 + index * 30},${70 + (index % 2) * 30}) scale(9)" fill="#ff4d6d"><path d="${HEART}"/></g>
  <g transform="translate(${470 - index * 20},${110 + (index % 3) * 18}) scale(5)" fill="#ffd1dc"><path d="${HEART}"/></g>
</svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}
