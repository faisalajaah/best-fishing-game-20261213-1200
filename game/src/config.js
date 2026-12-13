// Teluk Senja — every tuning number, palette and table in one place. The playfield
// is a fixed 1280x720 logical area; the renderer scales it to the window, so no rule
// below depends on the screen size. All text shown to the player is Indonesian.

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** The horizon: sky above this line, water below it. */
export const WATER_Y = 250;

/** Where the angler stands on the pier, and where the line leaves the rod tip. */
export const ANGLER = { x: 205, y: 545 };
export const ROD_TIP = { x: 268, y: 452 };
export const PIER = { x: 60, y: 560, width: 300, height: 160 };

/** Casts per day; the day ends after the last cast is resolved. */
export const DAY_CASTS = 10;
export const STARTING_COINS = 0;

/** Where the best coin total is kept between visits (this browser only). */
export const BEST_KEY = 'teluk-senja.best-coins';
export const MUTE_KEY = 'teluk-senja.muted';

/** Screens. render.js (batch 2) imports these from here; main.js drives them. */
export const SCREEN_TITLE = 'title';
export const SCREEN_SPOT = 'spot';
export const SCREEN_PLAY = 'play';
export const SCREEN_SUMMARY = 'summary';
export const SCREEN_SHOP = 'shop';
export const SCREEN_PAUSED = 'paused';

/** Fishing spots. castMin/castMax are pixel distances from the rod tip; depth and
 *  current shape the water and the fight; mix weights which species show up. */
export const SPOTS = {
  dermaga: {
    id: 'dermaga',
    name: 'Dermaga',
    desc: 'Air dangkal dekat tiang kayu. Ikan kecil ramai, cocok buat pemula.',
    depthM: 4,
    current: 0.2,
    castMin: 120,
    castMax: 380,
    water: ['#2e7f9e', '#1d5a78'],
    mix: { kembung: 0.3, baronang: 0.2, lele: 0.15, gurame: 0.15, bandeng: 0.1, kakap: 0.1 },
  },
  bakau: {
    id: 'bakau',
    name: 'Bakau',
    desc: 'Sela akar bakau yang teduh. Gurame dan lele bersembunyi di sini.',
    depthM: 7,
    current: 0.35,
    castMin: 200,
    castMax: 520,
    water: ['#2a6f5e', '#17493d'],
    mix: { gurame: 0.25, lele: 0.2, baronang: 0.2, bandeng: 0.15, kakap: 0.15, tenggiri: 0.05 },
  },
  laut: {
    id: 'laut',
    name: 'Laut Dalam',
    desc: 'Lempar jauh ke air biru dalam. Di sinilah ikan besar berburu.',
    depthM: 40,
    current: 0.6,
    castMin: 380,
    castMax: 700,
    water: ['#1d4e89', '#0f2f5c'],
    mix: { tenggiri: 0.25, kakap: 0.2, tuna: 0.15, pari: 0.1, kembung: 0.15, bandeng: 0.15 },
  },
};
export const SPOT_ORDER = ['dermaga', 'bakau', 'laut'];

/** Times of day. The day walks Pagi -> Siang -> Senja as casts are spent. */
export const TIMES = [
  {
    id: 'pagi', label: 'Pagi', clock: '06:00', bite: 1.0,
    sky: ['#ffe3b3', '#ffb877', '#ff9e6b'], sun: { x: 190, y: 96, r: 34 },
  },
  {
    id: 'siang', label: 'Siang', clock: '12:00', bite: 0.8,
    sky: ['#bfe6ff', '#7ec8f2', '#4aa8dd'], sun: { x: 640, y: 70, r: 40 },
  },
  {
    id: 'senja', label: 'Senja', clock: '17:30', bite: 1.3,
    sky: ['#ff9e5e', '#e85d75', '#7a4a8a'], sun: { x: 1080, y: 150, r: 46 },
  },
];

/** Rods. cast is the max cast distance in pixels; strength is the line's safe load
 *  in kg — a fish heavier than the line strains it much faster. */
export const RODS = {
  bambu: { id: 'bambu', name: 'Joran Bambu', cast: 380, strength: 6, price: 0, desc: 'Bambu warisan bapak. Ringan, tapi talinya tipis.' },
  fiber: { id: 'fiber', name: 'Joran Fiber', cast: 540, strength: 12, price: 120, desc: 'Fiber lentur, lempar lebih jauh dan tali lebih kuat.' },
  karbon: { id: 'karbon', name: 'Joran Karbon', cast: 720, strength: 25, price: 400, desc: 'Karbon ringan. Sampai ke Laut Dalam, tahan ikan besar.' },
};
export const ROD_ORDER = ['bambu', 'fiber', 'karbon'];

/** Baits. attract lists the species each bait pulls in; the rest may still bite,
 *  but far less often. */
export const BAITS = {
  cacing: { id: 'cacing', name: 'Cacing', price: 0, attract: ['lele', 'gurame', 'kembung', 'bandeng'], desc: 'Umpan klasik. Semua ikan kecil suka.' },
  udang: { id: 'udang', name: 'Udang', price: 15, attract: ['kakap', 'tenggiri', 'baronang', 'pari'], desc: 'Udang segar, aroma kuat di air asin.' },
  buatan: { id: 'buatan', name: 'Umpan Buatan', price: 30, attract: ['tuna', 'tenggiri', 'pari', 'kakap'], desc: 'Minnow berkilau. Pemangsa besar mengejarnya.' },
};
export const BAIT_ORDER = ['cacing', 'udang', 'buatan'];

/** The fight: how fast reeling closes the distance, and how tension builds and
 *  eases. Tension at 100 snaps the line. */
export const FIGHT = {
  reelSpeed: 9, // metres per second while reeling against a tired fish
  tensionReel: 26, // tension per second while reeling
  tensionRun: 34, // tension per second while the fish runs
  tensionRelief: 36, // tension lost per second while the line is slack
  snapAt: 100,
  catchDistance: 1.5, // metres from the angler: the fish is landed
  pxPerMetre: 40,
};

/** How many fish shadows swim under the water at once. */
export const SHADOW_COUNT = 9;

export const PALETTE = {
  panel: '#1c2733',
  panelEdge: '#33506b',
  text: '#f4efe4',
  muted: '#a8b8c4',
  coin: '#f2c94c',
  danger: '#ff6b5e',
  ok: '#7ddc8a',
  pier: '#8a6b4a',
  pierDark: '#6b4f33',
  anglerShirt: '#e8b23a',
  anglerSkin: '#c98d5f',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
