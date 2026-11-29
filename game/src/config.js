// Tumbleworks — a physics sandbox. Every tuning number and colour in one
// place. The playfield is a fixed 1280x800 logical area; the renderer scales
// it to the window, so no rule below depends on the screen size.

export const FIELD = { width: 1280, height: 800, groundY: 752, toolbarH: 64 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** Physics substeps per fixed step, and solver iterations per substep. */
export const SUBSTEPS = 2;
export const SOLVER_ITERATIONS = 6;

export const PHYSICS = {
  gravity: 1400,
  airDrag: 0.02,
  angularDrag: 0.05,
  maxSpeed: 2600,
  /** Bodies slower than this (px/s) for a while are put to sleep. */
  sleepSpeed: 6,
  sleepTime: 0.6,
  /** Hard cap on live bodies, so a wild click-spam never kills the frame. */
  maxBodies: 220,
};

export const TOOLS = {
  grab: { key: '1', label: 'Grab', hint: 'Drag parts around — fling them!' },
  steel: { key: '2', label: 'Steel ball', hint: 'Click to drop a heavy steel ball' },
  bouncy: { key: '3', label: 'Bouncy ball', hint: 'Click to drop a super-bouncy ball' },
  box: { key: '4', label: 'Wood box', hint: 'Click to drop a wooden crate' },
  plank: { key: '5', label: 'Plank', hint: 'Click to drop a plank — drag to rotate it first' },
  wheel: { key: '6', label: 'Wheel', hint: 'Click to drop a motor wheel (it drives!)' },
  spring: { key: '7', label: 'Spring', hint: 'Click two parts to join them with a spring' },
  rope: { key: '8', label: 'Rope', hint: 'Click two parts to tie them with a rope' },
  pin: { key: '9', label: 'Pin', hint: 'Click a part to pin it in place (click again to free it)' },
  bomb: { key: '0', label: 'Bomb', hint: 'Click to detonate — everything nearby flies!' },
  eraser: { key: 'E', label: 'Erase', hint: 'Click a part to remove it' },
};

export const MISSIONS = {
  free: { label: 'Free Play', stars: 0 },
  bridge: { label: 'Bridge the Gap', stars: 3 },
  tower: { label: 'Topple the Tower', stars: 3 },
  hoop: { label: 'Hoop Shot', stars: 3 },
};

export const PALETTE = {
  skyTop: '#7ec8f7',
  skyMid: '#bfe6fb',
  skyLow: '#ffe9b8',
  sun: '#ffd94d',
  hillFar: '#9ccb8e',
  hillNear: '#6fae62',
  ground: '#8a6b48',
  groundTop: '#5da24a',
  groundDark: '#6e5439',
  chasm: '#2b1d12',
  panel: '#20242e',
  panelEdge: '#3a4152',
  text: '#f4f6f8',
  muted: '#aab2c0',
  accent: '#ffb020',
  accentDark: '#e08d00',
  wood: '#b07a3e',
  woodDark: '#8a5c28',
  woodLight: '#d29a58',
  steel: '#9aa7b8',
  steelDark: '#6b7686',
  rubber: '#e5534b',
  rubberDark: '#b03a34',
  glass: '#a8d8ea',
  wheel: '#3a3f4a',
  wheelHub: '#ffb020',
  rope: '#e8dcc0',
  spring: '#ffd94d',
  pin: '#ff5d5d',
  bomb: '#2b2f38',
  star: '#ffd94d',
  danger: '#e5534b',
  ok: '#58c472',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score and mission stars are kept between visits (this browser only). */
export const BEST_KEY = 'tumbleworks.best';
export const STARS_KEY = 'tumbleworks.stars';
