/**
 * ─────────────────────────────────────────────────────────────────────────────
 *  EXPERIENCE CONFIG — the ONLY file you need to edit to personalise the gift.
 * ─────────────────────────────────────────────────────────────────────────────
 *  • Drop your own files in /public (e.g. /public/media/voice.mp3) and point the
 *    `src` fields below at them ("/media/voice.mp3").
 *  • Leave `src` empty and a self-contained placeholder is used instead
 *    (synthesised voice note, SVG polaroids, animated placeholder clip).
 *  • Text supports Arabic (RTL) and English (LTR) — direction is auto-detected
 *    per paragraph / caption.
 *
 *  3D model credit: "Pacman Arcade + animation" by Daniel Brück (Sketchfab,
 *  CC Attribution). Only the base cabinet geometry is used — all artwork,
 *  textures and animations are stripped & reskinned in code (see ArcadeModel.tsx).
 */

export type ChapterKind = 'audio' | 'photos' | 'message';
export type CabinetStyle = 'pure-black' | 'black-neon-trim';

export interface VoiceSubtitle {
  start: number;
  end: number;
  text: string;
}

export const VOICE_MEMO_SUBTITLES: VoiceSubtitle[] = [
  { start: 0.0,  end: 2.0,  text: "هاي يا سو..." },
  { start: 2.0,  end: 6.5,  text: "لما تسمعي الريكورد ده أظن إنتي جوه الموقع دلوقتي." },
  { start: 6.5,  end: 9.2,  text: "أتمنى أول حاجة تعجبك فكرته." },
  { start: 9.2,  end: 12.2, text: "طبعاً مش دي المفاجأة الكبيرة، المفاجأة الكبيرة قدام." },
  { start: 12.2, end: 15.2, text: "المهم... اليوم ده بالنسبة لي يوم مهم." },
  { start: 15.2, end: 18.8, text: "صحيح الدنيا مش ألذ حاجة الفترة دي،" },
  { start: 18.8, end: 22.2, text: "وده باين من غير حتى ما تحكي ولا حاجة." },
  { start: 22.2, end: 26.2, text: "بس حبيت أعمل حاجة يمكن تعمل يومك بطريقة ما أو بأخرى،" },
  { start: 26.2, end: 31.8, text: "أو حتى تخليكي مبتسمة حتى لو خمس ثواني... ده كفيل بالنسبة لي، أنا راضي عنه. تمام؟" },
  { start: 33.5, end: 40.8, text: "فأهم حاجة إن اليوم ده أنا حاولت مفوتوش أغلب الوقت، حتى لو كان يوم رمزي، بس حاجة بيننا وبين بعض." },
  { start: 40.8, end: 44.0, text: "بس حبيت تكون دي ميموري بيني وبينك." },
  { start: 44.0, end: 47.4, text: "حاجة كده برايفت، بما إن مفيش ميموريز تقريباً بيننا وبين بعض لوحدنا،" },
  { start: 47.4, end: 51.4, text: "لازم دايماً يكون في طرف تالت، أو ممكن نكون بين جروب كامل." },
  { start: 51.4, end: 56.2, text: "فحبيت تكون الحاجة المميزة دي... حبيت إني أخليها مميزة على قد ما أقدر." },
  { start: 56.2, end: 58.8, text: "وأتمنى تعجبك." },
  { start: 59.5, end: 63.0, text: "يا رب دايماً وإنتي معايا كده يا رب،" },
  { start: 63.0, end: 66.8, text: "ونفضل سوا، ومنتفارقش أبداً يا رب بإذن الله." },
  { start: 67.2, end: 73.1, text: "Enjoy your day، وأتمنى بقية الجيفت تعجبك." },
];

export interface PhotoItem {
  /** URL of the photo. Empty string → generated SVG placeholder. */
  src: string;
  caption: string;
}

/** Where the "Next Surprise" button sends the visitor. Can also be set with VITE_NEXT_SURPRISE_URL. */
export const NEXT_SURPRISE_URL: string =
  (import.meta.env.VITE_NEXT_SURPRISE_URL as string | undefined) ||
  'https://the-personal-computer-frontend.vercel.app/';

export const experienceConfig = {
  /** Used on the intro, the top marquee CanvasTexture and the title screen. */
  projectName: 'MEMORY QUEST',

  /** 'pure-black' (stealth black-on-black) or 'black-neon-trim' (cobalt T-molding). */
  cabinetStyle: 'pure-black' as CabinetStyle,

  /** Joystick ball colour. */
  joystickBall: 'white' as 'white' | 'black',

  /** Ordered story chapters between the cabinet reveal and the finale. */
  chapters: ['audio', 'photos', 'message'] as ChapterKind[],

  /** Title-screen texts */
  titleScreen: {
    introPrompt: 'CLICK TO PLAY',
    startPrompt: 'PRESS START',
    startHint: 'ENTER',
  },

  /** Stage 1 — voice memory */
  audio: {
    src: '/audio/voice-memo.mp3',
    placeholderDuration: 73,
    transcript: "You're such a sweetheart — and I never say it out loud enough.",
  },

  /** Stage 2 — polaroids (4 photos) */
  photos: [
    { src: '/photos/photo-1.jpg', caption: 'Say cheese!' },
    { src: '/photos/photo-2.jpg', caption: 'أجمل ذكرى معك' },
    { src: '/photos/photo-3.jpg', caption: 'Our little adventure' },
    { src: '/photos/photo-4.jpg', caption: 'Party!!' },
  ] as PhotoItem[],

  /** Stage 3 — written message (typewriter). Blank line = new paragraph. */
  message: {
    speaker: 'A MESSAGE FOR YOU',
    text:
      'Hey you,\n' +
      'I built this tiny arcade just to say thank you — for every laugh, every bad joke and every good memory.\n' +
      'كل عام وأنتِ بخير، يا أجمل صدفة في حياتي.\n' +
      'Player 1 is ready. Are you?',
  },

  /** Chapter 5 — the portal screen */
  finale: {
    badgeText: 'NEXT SURPRISE UNLOCKED',
    headline: 'Ready for the next surprise?',
    subtext: 'Your Private PC is waiting...',
    ctaLabel: 'OPEN THE PRIVATE PC →',
    nextSurpriseUrl: NEXT_SURPRISE_URL,
    openInNewTab: false,
  },
};

export type ExperienceConfig = typeof experienceConfig;
