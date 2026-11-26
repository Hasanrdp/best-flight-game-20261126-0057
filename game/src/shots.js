// shots.js — the staged moments the screenshots are taken from. A shot
// is a fixed, deterministic state: same seed, same plane, same rings,
// same light, every time. The game reads ?shot=<name>&seed=<n> and jumps
// straight into that moment with the menu hidden, so the screenshots are
// real renders of the game's own code.

import { degToRad } from './random.js';

function headingToward(from, to) {
  const dx = to.x - from.x;
  const dz = to.z - from.z;
  return (Math.atan2(dx, -dz) * 180) / Math.PI;
}

export const SHOTS = {
  // On the home runway at dawn, throttle coming up, the first ring's
  // course ahead: the cover.
  start: {
    sortie: 0,
    light: 'dawn',
    camera: 'chase',
    plane: { x: 0, y: 3, z: 730, heading: 0, speed: 0, pitch: 0, roll: 0, throttle: 0.55 },
    ringsPassed: 0,
    message: 'SORTIE 1 — FIRST LIGHT',
    settleFrames: 40,
  },
  // Mid-course, banked into the turn with the next ring dead ahead.
  play: {
    sortie: 0,
    light: 'dawn',
    camera: 'chase',
    plane: { x: -110, y: 160, z: 300, heading: 0, speed: 98, pitch: 0.04, roll: 0.38, throttle: 0.78 },
    ringsPassed: 1,
    message: 'RING 2 OF 6',
    settleFrames: 40,
  },
  // Coast run: the last ring of the first sortie, over the sea east of
  // the main island, the ridge and the next ring ahead.
  cockpit: {
    sortie: 0,
    light: 'dawn',
    camera: 'chase',
    plane: { x: 450, y: 110, z: 250, heading: 0, speed: 98, pitch: 0.02, roll: -0.25, throttle: 0.78 },
    ringsPassed: 5,
    towardRing: 5,
    message: 'RING 6 OF 6 — LAST RING',
    settleFrames: 40,
  },
  // Flaring over the threshold at dusk, gear down, flaps down.
  end: {
    sortie: 2,
    light: 'dusk',
    camera: 'chase',
    plane: { x: -4, y: 9, z: 780, heading: 0, speed: 52, pitch: 0.08, roll: 0, throttle: 0.25 },
    ringsPassed: 8,
    flaps: true,
    message: 'TOUCHDOWN — DUSK RUN COMPLETE',
    settleFrames: 40,
  },
};

// Place the plane and mission exactly as the shot describes. The heading
// for the play shot is recomputed from the course so the ring sits
// centred in frame.
export function stageShot(game, name) {
  const shot = SHOTS[name];
  if (!shot) return null;
  const mission = game.mission;
  const plane = game.plane;
  const p = shot.plane;
  plane.reset(p.x, p.y, p.z, p.heading, p.speed);
  plane.pitch = p.pitch;
  plane.roll = p.roll;
  plane.throttle = p.throttle;
  plane.fuel = 82;
  plane.gearDown = true;
  plane.flaps = shot.flaps === true;
  plane.onGround = name === 'start';
  if (name === 'play') {
    const ring = mission.rings[1];
    plane.heading = degToRad(headingToward({ x: p.x, y: p.y, z: p.z }, ring));
    plane.pitch = 0.04;
  }
  if (shot.towardRing !== undefined) {
    const ring = mission.rings[shot.towardRing];
    plane.heading = degToRad(headingToward({ x: p.x, y: p.y, z: p.z }, ring));
  }
  for (let i = 0; i < shot.ringsPassed && i < mission.rings.length; i++) {
    mission.rings[i].passed = true;
    mission.nextRingIndex = i + 1;
  }
  mission.score = shot.ringsPassed * 100;
  mission.timeLeft = 214;
  mission.phase = 'flying';
  game.renderer.setLight(shot.light);
  game.cameraMode = shot.camera;
  game.hud.showMessage(shot.message, 999, game.clock);
  game.hud.showHelp(0, 0);
  return shot;
}
