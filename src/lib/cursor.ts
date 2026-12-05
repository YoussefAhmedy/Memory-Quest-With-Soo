/** Purple pixel-sword cursor (desktop / pointer: fine only). Tip of the blade is the hotspot. */

function sword(blade: string, edge: string, guard: string, grip: string): string {
  const px: [number, number, string][] = [];
  for (let i = 0; i <= 9; i++) {
    px.push([i, i, blade]);
    if (i > 0) px.push([i - 1, i, edge]);
    if (i < 9) px.push([i + 1, i, edge]);
  }
  [[8, 12], [9, 11], [10, 10], [11, 9], [12, 8], [9, 12], [11, 10], [10, 11]].forEach(([x, y]) => px.push([x, y, guard]));
  [[11, 11], [12, 12], [13, 13]].forEach(([x, y]) => px.push([x, y, grip]));
  px.push([14, 14, guard]);
  const rects = px.map(([x, y, c]) => `<rect x='${x}' y='${y}' width='1' height='1' fill='${c}'/>`).join('');
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='32' height='32' viewBox='0 0 16 16' shape-rendering='crispEdges'>${rects}</svg>`;
  return `url("data:image/svg+xml;utf8,${encodeURIComponent(svg)}") 2 2, auto`;
}

export function installCursor() {
  const root = document.documentElement;
  root.style.setProperty('--cursor-sword', sword('#a678ff', '#6c3fd6', '#4b24a8', '#2a1470'));
  root.style.setProperty('--cursor-sword-hover', sword('#f0c8ff', '#d27bff', '#ff4fb8', '#7a2fd6'));
}
