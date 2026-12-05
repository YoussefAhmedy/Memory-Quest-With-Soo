# MemoryQuest | Arcade Gift

Interactive 3D retro arcade experience built with React, TypeScript, Vite, Tailwind CSS, Three.js / React Three Fiber, drei, GSAP, and Framer Motion.

## Customise
- Personalise content, chapters, voice memo subtitles, photos, and finale URL in `src/config/experienceConfig.ts`.
- Place audio in `public/audio/` and photos in `public/photos/`.
- Optionally override the final destination URL via `VITE_NEXT_SURPRISE_URL` (see `.env.example`).

## Controls
- **Opening CRT:** Click anywhere / `Space` / `Enter` to pull back and spin into `PRESS START`.
- **Attract State (`PRESS START`):** Click anywhere / `Space` / `Enter` to zoom into the cabinet.
- **Cabinet Controls:** White button = action · Green = back · Red = next · Blue = SFX toggle · Yellow = menu · Joystick = next.
- **Keyboard / Touch:** Arrow keys, scroll wheel, or swipe navigate stages; `Space` / `Enter` trigger the stage action.

## Credits
Base 3D arcade geometry: **"Pacman Arcade + animation" by Daniel Brück** (Sketchfab, CC Attribution).
