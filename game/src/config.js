// config.js — every tunable number of Ridgeline Mail Run in one place:
// the world, the aircraft, the sorties and the scoring. Nothing here is
// read from the network; the seed fixes the terrain and every course.

export const GAME_TITLE = 'Ridgeline Mail Run';
export const GAME_TAGLINE = 'A bush-plane mail run over the Kestrel Isles';

// The world is a square of WORLD_SIZE metres centred on (0, 0). The home
// runway sits near the south shore of the main island; two smaller strips
// wait on the north and east isles.
export const WORLD = {
  seed: 20261126,
  size: 2600,
  seaLevel: 0,
  maxHeight: 150,
  homeRunway: { x: 0, z: 620, heading: 0, length: 260, width: 26 },
  northStrip: { x: -560, z: -640, heading: 35, length: 200, width: 20 },
  eastStrip: { x: 720, z: -180, heading: -50, length: 200, width: 20 },
};

// Arcade flight model, tuned so the plane feels heavy at low speed and
// lively at cruise. Speeds are knots; the sim converts to metres per second.
export const FLIGHT = {
  minSpeed: 0,
  cruiseSpeed: 95,
  maxSpeed: 165,
  stallSpeed: 34,
  takeoffSpeed: 42,
  accelPerSec: 26,
  dragPerSec: 9,
  climbBleed: 0.55,
  pitchRate: 0.85,
  rollRate: 1.9,
  turnRate: 0.55,
  maxBank: 1.05,
  gravity: 9.8,
  fuelCapacity: 100,
  fuelBurnCruise: 0.55,
  fuelBurnFull: 1.1,
  damageHardLanding: 34,
  damageCrash: 100,
};

// One sortie is one flight: its rings, its landing targets, its light and
// its fuel. The ring courses are fixed coordinates so every pilot flies
// the same sky; the terrain seed never moves them.
export const SORTIES = [
  {
    id: 'first-light',
    name: 'Sortie 1 — First Light',
    brief:
      'Dawn over the Kestrel Isles. Take off from Home Strip, thread six mail rings over the ridge, and bring her home. Watch your speed on the climb.',
    start: { x: 0, y: 3, z: 700, heading: 0, speed: 0 },
    fuel: 100,
    timeLimit: 360,
    light: 'dawn',
    wind: 2,
    rings: [
      { x: -60, y: 55, z: 380 },
      { x: -260, y: 70, z: 120 },
      { x: -420, y: 95, z: -160 },
      { x: -180, y: 80, z: -420 },
      { x: 140, y: 65, z: -380 },
      { x: 260, y: 50, z: -60 },
    ],
    landAt: 'home',
  },
  {
    id: 'island-hop',
    name: 'Sortie 2 — Island Hop',
    brief:
      'Two parcels, two strips. Land on North Strip, then East Strip, then home. Short fields, so come in slow with flaps down — and mind the crosswind.',
    start: { x: 0, y: 3, z: 700, heading: 0, speed: 0 },
    fuel: 100,
    timeLimit: 420,
    light: 'noon',
    wind: 6,
    rings: [
      { x: -180, y: 60, z: 300 },
      { x: -420, y: 75, z: -120 },
      { x: -560, y: 45, z: -420 },
      { x: 80, y: 70, z: -520 },
      { x: 520, y: 60, z: -360 },
      { x: 720, y: 40, z: -240 },
    ],
    landAt: ['north', 'east', 'home'],
  },
  {
    id: 'dusk-run',
    name: 'Sortie 3 — Dusk Run',
    brief:
      'Last light, tight fuel. Eight rings around the whole archipelago and a dusk landing back home. Fly clean lines — every wasted turn costs fuel you do not have.',
    start: { x: 0, y: 3, z: 700, heading: 0, speed: 0 },
    fuel: 72,
    timeLimit: 420,
    light: 'dusk',
    wind: 4,
    rings: [
      { x: -120, y: 60, z: 420 },
      { x: -380, y: 85, z: 180 },
      { x: -520, y: 100, z: -260 },
      { x: -300, y: 75, z: -560 },
      { x: 60, y: 65, z: -480 },
      { x: 420, y: 80, z: -420 },
      { x: 640, y: 60, z: -120 },
      { x: 380, y: 55, z: 240 },
    ],
    landAt: 'home',
  },
];

// Scoring: rings pay, landings pay more when they are gentle, and the
// clock pays when you are quick. Damage is the only thing that subtracts.
export const SCORE = {
  ring: 100,
  landing: 250,
  softLandingBonus: 150,
  timeBonusPerSec: 2,
  crashPenalty: 0,
};

export const RING_RADIUS = 26;

// Light presets: sky colours, sun direction and fog for each time of day.
export const LIGHTS = {
  dawn: {
    skyTop: [0.36, 0.55, 0.85],
    skyMid: [0.85, 0.68, 0.52],
    skyLow: [0.98, 0.76, 0.5],
    sunDir: [-0.55, 0.28, -0.79],
    sunColor: [1.0, 0.82, 0.55],
    fogColor: [0.92, 0.72, 0.55],
    fogNear: 500,
    fogFar: 2400,
    ambient: 0.6,
  },
  noon: {
    skyTop: [0.22, 0.47, 0.83],
    skyMid: [0.55, 0.74, 0.92],
    skyLow: [0.85, 0.9, 0.94],
    sunDir: [-0.25, 0.85, -0.35],
    sunColor: [1.0, 0.96, 0.88],
    fogColor: [0.78, 0.85, 0.92],
    fogNear: 700,
    fogFar: 2600,
    ambient: 0.7,
  },
  dusk: {
    skyTop: [0.16, 0.2, 0.42],
    skyMid: [0.62, 0.32, 0.42],
    skyLow: [0.98, 0.55, 0.28],
    sunDir: [0.72, 0.12, -0.68],
    sunColor: [1.0, 0.55, 0.3],
    fogColor: [0.85, 0.5, 0.38],
    fogNear: 450,
    fogFar: 2100,
    ambient: 0.45,
  },
};
