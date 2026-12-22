// Every tuning number, colour and roster entry for Sunset Kart Grand Prix, in one place.
// The playfield is a fixed 1280x480 logical area; the renderer scales it to the window, so
// no rule below depends on the screen size.

export const FIELD = { width: 1280, height: 480 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** Laps to the finish. */
export const LAPS = 3;

/** Half the road's width, in pixels. */
export const ROAD_HALF = 55;

/**
 * The Sunset Loop's centreline, as control points for a closed Catmull-Rom spline. The loop
 * runs clockwise from the start straight along the bottom: east, up the right side, west along
 * the top, and back down the left. Points stay ~35 px or more inside the field edges.
 */
export const TRACK_POINTS = [
  [640, 405],
  [940, 405],
  [1120, 385],
  [1195, 285],
  [1150, 155],
  [1000, 85],
  [760, 75],
  [520, 95],
  [310, 75],
  [150, 135],
  [95, 260],
  [160, 385],
];

/** Kart physics. */
export const KART = {
  accel: 260,
  brake: 380,
  maxSpeed: 340,
  reverseMax: 120,
  steer: 2.6,
  driftSteer: 3.5,
  offTrackMax: 140,
  radius: 16,
};

/** The six-kart roster. Pip is the player; the rest are AI rivals, fastest first. */
export const ROSTER = [
  { name: 'Pip', color: '#e23b3b', helmet: '#ffffff', number: 1, skill: 1.0, player: true },
  { name: 'Momo', color: '#3b7de2', helmet: '#ffe9a8', number: 2, skill: 0.97 },
  { name: 'Ziggy', color: '#f2c531', helmet: '#2b3a55', number: 3, skill: 0.95 },
  { name: 'Bramble', color: '#37b24d', helmet: '#fff3d6', number: 4, skill: 0.93 },
  { name: 'Luna', color: '#9b59d0', helmet: '#ffe9a8', number: 5, skill: 0.91 },
  { name: 'Kip', color: '#f2801f', helmet: '#2b3a55', number: 6, skill: 0.89 },
];

/** Where the item boxes sit, as fractions of one lap along the centreline. */
export const BOX_FRACTIONS = [0.15, 0.4, 0.65, 0.9];

/** Seconds before a picked-up item box comes back. */
export const BOX_RESPAWN = 4;

/** The four items, with their roulette weights and what they do. */
export const ITEMS = {
  berry: { name: 'Turbo Berry', color: '#ff5d8f', weight: 0.35, blurb: 'Boost! 1.5x speed' },
  oil: { name: 'Oil Slick', color: '#3a3345', weight: 0.25, blurb: 'Drop a slippery trap' },
  rocket: { name: 'Rocket', color: '#ff7a1a', weight: 0.25, blurb: 'Fire it at a rival' },
  shield: { name: 'Bubble Shield', color: '#4fc3f7', weight: 0.15, blurb: 'Blocks one spin' },
};
export const ITEM_ORDER = ['berry', 'oil', 'rocket', 'shield'];

export const PALETTE = {
  backdrop: '#241a2e',
  grass: '#79a94b',
  grassLight: '#8fb85a',
  grassDark: '#6d9c42',
  road: '#4b4b55',
  roadEdge: '#f2ead8',
  roadDash: '#ffd94d',
  curbRed: '#e23b3b',
  curbWhite: '#f8f8f8',
  pond: '#5db8d6',
  pondDeep: '#3d8fb0',
  panel: '#241a2e',
  panelEdge: '#ff9e5e',
  text: '#fff6e8',
  muted: '#d8c9b8',
  gold: '#ffd94d',
  titleA: '#ffb347',
  titleB: '#ff5d8f',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best finish is kept between visits (this browser only). */
export const BEST_KEY = 'sunset-kart.best-pos';
