// NEON HARBOUR GP — configuration: the night harbour circuit, its cars, and the race rules.
// Every number here is original to this game; the track is a closed harbour loop with a jump
// bridge over the harbour mouth, a container-yard hairpin and a crane-gantry chicane.

export const GAME_TITLE = 'NEON HARBOUR GP';
export const GAME_SUBTITLE = 'NIGHT HARBOUR CIRCUIT';
export const SEED_DEFAULT = 7;
export const TOTAL_LAPS = 3;
export const CAR_COUNT = 5;

// World size in world units; the camera shows a window of it.
export const WORLD = { width: 2400, height: 1600 };
export const TRACK_WIDTH = 150;
export const TRACK_HALF = TRACK_WIDTH / 2;

// Control points of the harbour loop, clockwise, starting on the south quay straight.
// The loop hugs the docks, swings around the lighthouse point, dives through the crane
// gantry and hairpins in the container yard before the jump bridge back over the water.
export const TRACK_POINTS = [
  [300, 1250], [700, 1300], [1200, 1280], [1700, 1300],
  [2050, 1200], [2150, 950], [2050, 700], [1800, 550],
  [1400, 480], [1000, 520], [700, 420], [450, 600],
  [350, 900], [420, 1050],
];

// Progress fractions (0..1 around the loop) of the jump bridge over the harbour mouth.
export const JUMP_START = 0.60;
export const JUMP_END = 0.665;

// Car physics, tuned for arcade feel: fast straights, braking that matters in the hairpin.
export const CAR_PHYSICS = {
  accel: 260,
  brake: 600,
  reverseAccel: 220,
  maxSpeed: 340,
  maxReverse: 140,
  offTrackMaxSpeed: 180,
  offTrackAccel: 120,
  turnRate: 2.7,
  grip: 9.0,
  driftGrip: 2.6,
  driftTurnBoost: 1.45,
  drag: 0.25,
  radius: 20,
};

// Display speed: world units per second -> km/h shown on the speedometer.
export const SPEED_KMH = 0.75;

// The five cars: the player (cyan, car 07) and four rivals with distinct silhouettes.
export const CARS = [
  { name: 'YOU', number: '07', color: '#19d3ff', glow: '#00a8ff', ai: false },
  { name: 'VESPER', number: '22', color: '#ff2d95', glow: '#ff0066', ai: true },
  { name: 'ORION', number: '41', color: '#ffd23e', glow: '#ff9f00', ai: true },
  { name: 'JOLT', number: '58', color: '#7dff5e', glow: '#2fd94a', ai: true },
  { name: 'EMBER', number: '93', color: '#ff7a1a', glow: '#ff4d00', ai: true },
];

// Harbour dressing: container stacks and cranes placed beside (never on) the track.
export const CONTAINERS = [
  { x: 1560, y: 1010, w: 220, h: 90, rows: 3, palette: ['#ff5a3c', '#2ec4b6', '#ffd23e'] },
  { x: 1880, y: 830, w: 150, h: 120, rows: 2, palette: ['#7dff5e', '#ff2d95', '#19d3ff'] },
  { x: 900, y: 700, w: 260, h: 80, rows: 2, palette: ['#2ec4b6', '#ffd23e', '#ff5a3c'] },
  { x: 560, y: 760, w: 130, h: 150, rows: 3, palette: ['#ff2d95', '#7dff5e', '#2ec4b6'] },
];
export const CRANES = [
  { x: 1180, y: 380 }, { x: 1520, y: 400 }, { x: 860, y: 640 },
];

// Palette for the night scene.
export const PALETTE = {
  water: '#061224',
  waterLine: '#0e2a4a',
  quay: '#101827',
  asphalt: '#1b2334',
  asphaltEdge: '#2b3a55',
  neonCyan: '#00f0ff',
  neonPink: '#ff2d95',
  neonAmber: '#ffb020',
  checkerA: '#f5f5f5',
  checkerB: '#111111',
  hudBg: '#050b18',
  hudLine: 'rgba(0, 240, 255, 0.45)',
};
