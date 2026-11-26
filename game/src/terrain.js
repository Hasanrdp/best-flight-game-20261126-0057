// terrain.js — the Kestrel Isles: three seeded islands rising out of the
// sea, with beaches, grass valleys, rocky ridges and snow caps, a home
// runway, two grass strips, a harbour village and a lighthouse. The mesh is
// built once from a heightfield; heightAt() is what the flight model and
// the camera use to stay above the ground.

import { WORLD } from './config.js';
import { makeFbm, clamp, lerp } from './random.js';

const GRID = 160; // vertices per side of the heightfield
const HALF = WORLD.size / 2;

// Three gaussian island bumps, so the archipelago reads as islands from
// the air instead of one noisy blob.
const ISLANDS = [
  { x: -80, z: 120, radius: 780, height: 118 },
  { x: -560, z: -620, radius: 430, height: 88 },
  { x: 720, z: -220, radius: 470, height: 96 },
];

const fbm = makeFbm(WORLD.seed, 5);

function islandHeight(x, z) {
  let h = 0;
  for (const isle of ISLANDS) {
    const dx = x - isle.x;
    const dz = z - isle.z;
    const d = Math.sqrt(dx * dx + dz * dz) / isle.radius;
    if (d < 1.4) {
      const fall = Math.max(0, 1 - d * d);
      h += isle.height * fall * fall;
    }
  }
  return h;
}

function detailHeight(x, z) {
  const n = fbm(x * 0.0016 + 7.3, z * 0.0016 + 2.9);
  const ridge = 1 - Math.abs(fbm(x * 0.004 + 1.7, z * 0.004 + 8.4));
  return n * 16 + ridge * ridge * 26;
}

export function groundHeight(x, z) {
  const base = islandHeight(x, z);
  if (base <= 0.5) return -6; // sea floor, well below the water plane
  const detail = detailHeight(x, z) * (base / 118);
  return base + detail - 4;
}

// Flatten the ground under each airstrip so the runway sits on level earth.
function flattenForStrips(x, z, h) {
  const strips = [WORLD.homeRunway, WORLD.northStrip, WORLD.eastStrip];
  for (const strip of strips) {
    const dx = x - strip.x;
    const dz = z - strip.z;
    const along = dx * Math.sin((strip.heading * Math.PI) / 180) + dz * Math.cos((strip.heading * Math.PI) / 180);
    const across = dx * Math.cos((strip.heading * Math.PI) / 180) - dz * Math.sin((strip.heading * Math.PI) / 180);
    const halfLen = strip.length / 2 + 40;
    const halfWid = strip.width / 2 + 34;
    if (Math.abs(along) < halfLen && Math.abs(across) < halfWid) {
      const edgeX = clamp((Math.abs(along) - (halfLen - 40)) / 40, 0, 1);
      const edgeZ = clamp((Math.abs(across) - (halfWid - 34)) / 34, 0, 1);
      const t = Math.max(edgeX, edgeZ);
      return lerp(3, h, t * t);
    }
  }
  return h;
}

// Colour the ground by height and slope: wet sand at the waterline, grass
// in the valleys, rock on the ridges, snow on the peaks, darker in dips.
function groundColor(x, z, h, slope) {
  const n = fbm(x * 0.01 + 3.1, z * 0.01 + 5.7);
  const vary = 0.9 + n * 0.2;
  let r;
  let g;
  let b;
  if (h < 2.5) {
    r = 0.87; g = 0.78; b = 0.58; // sand
  } else if (h < 14) {
    r = 0.42; g = 0.58; b = 0.3; // low grass
  } else if (h < 46) {
    r = 0.32; g = 0.5; b = 0.26; // high grass
  } else if (h < 82) {
    r = 0.48; g = 0.44; b = 0.38; // rock
  } else if (h < 108) {
    r = 0.6; g = 0.58; b = 0.55; // pale rock
  } else {
    r = 0.93; g = 0.94; b = 0.96; // snow
  }
  if (slope > 0.55 && h > 14) {
    r = 0.45; g = 0.4; b = 0.35; // steep faces read as cliff
  }
  // A few meadow patches and a darker tree line in the valleys.
  if (h > 4 && h < 40 && n > 0.32) {
    r *= 0.72; g *= 0.85; b *= 0.7;
  }
  return [r * vary, g * vary, b * vary];
}

export function buildTerrain() {
  const heights = new Float32Array((GRID + 1) * (GRID + 1));
  for (let j = 0; j <= GRID; j++) {
    for (let i = 0; i <= GRID; i++) {
      const x = -HALF + (i / GRID) * WORLD.size;
      const z = -HALF + (j / GRID) * WORLD.size;
      heights[j * (GRID + 1) + i] = flattenForStrips(x, z, groundHeight(x, z));
    }
  }
  const positions = [];
  const normals = [];
  const colors = [];
  const indices = [];
  const cell = WORLD.size / GRID;

  function heightAtGrid(i, j) {
    const ci = clamp(i, 0, GRID);
    const cj = clamp(j, 0, GRID);
    return heights[cj * (GRID + 1) + ci];
  }

  for (let j = 0; j <= GRID; j++) {
    for (let i = 0; i <= GRID; i++) {
      const x = -HALF + i * cell;
      const z = -HALF + j * cell;
      const h = heights[j * (GRID + 1) + i];
      positions.push(x, h, z);
      const hx = heightAtGrid(i + 1, j) - heightAtGrid(i - 1, j);
      const hz = heightAtGrid(i, j + 1) - heightAtGrid(i, j - 1);
      const nx = -hx / (2 * cell);
      const nz = -hz / (2 * cell);
      const len = Math.sqrt(nx * nx + 1 + nz * nz);
      normals.push(nx / len, 1 / len, nz / len);
      const slope = Math.sqrt(hx * hx + hz * hz) / (2 * cell);
      const c = groundColor(x, z, h, slope);
      colors.push(c[0], c[1], c[2]);
    }
  }
  for (let j = 0; j < GRID; j++) {
    for (let i = 0; i < GRID; i++) {
      const a = j * (GRID + 1) + i;
      const b = a + 1;
      const c = a + GRID + 1;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }
  return {
    positions: new Float32Array(positions),
    normals: new Float32Array(normals),
    colors: new Float32Array(colors),
    indices: new Uint32Array(indices),
  };
}

// Height of the terrain at any (x, z), bilinearly interpolated from the
// same heightfield the mesh was built from.
export function heightAt(x, z) {
  const fx = clamp((x + HALF) / WORLD.size, 0, 1) * GRID;
  const fz = clamp((z + HALF) / WORLD.size, 0, 1) * GRID;
  const i = Math.min(Math.floor(fx), GRID - 1);
  const j = Math.min(Math.floor(fz), GRID - 1);
  const tx = fx - i;
  const tz = fz - j;
  const h00 = groundHeightAtGrid(i, j);
  const h10 = groundHeightAtGrid(i + 1, j);
  const h01 = groundHeightAtGrid(i, j + 1);
  const h11 = groundHeightAtGrid(i + 1, j + 1);
  const top = lerp(h00, h10, tx);
  const bot = lerp(h01, h11, tx);
  return lerp(top, bot, tz);
}

const gridCache = new Map();
function groundHeightAtGrid(i, j) {
  const key = i + ',' + j;
  let h = gridCache.get(key);
  if (h === undefined) {
    const x = -HALF + (i / GRID) * WORLD.size;
    const z = -HALF + (j / GRID) * WORLD.size;
    h = flattenForStrips(x, z, groundHeight(x, z));
    gridCache.set(key, h);
  }
  return h;
}

// The sea is one big flat quad at y = 0 with a gentle two-tone colour.
export function buildSea() {
  const s = HALF * 2.4;
  return {
    positions: new Float32Array([-s, 0, -s, s, 0, -s, s, 0, s, -s, 0, s]),
    normals: new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0]),
    colors: new Float32Array([0.13, 0.38, 0.55, 0.15, 0.42, 0.6, 0.13, 0.38, 0.55, 0.15, 0.42, 0.6]),
    indices: new Uint16Array([0, 2, 1, 0, 3, 2]),
  };
}
