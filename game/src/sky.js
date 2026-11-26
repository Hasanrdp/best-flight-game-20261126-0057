// sky.js — the sky dome, the sun and the drifting clouds. The dome is a
// big sphere whose vertices are coloured from horizon to zenith, so the
// sky and the terrain always share one palette. Clouds are soft white
// flattened blobs that drift slowly with the wind.

import { LIGHTS } from './config.js';
import { mulberry32 } from './random.js';

export function buildSkyDome(lightName) {
  const light = LIGHTS[lightName];
  const radius = 4200;
  const stacks = 14;
  const slices = 28;
  const positions = [];
  const normals = [];
  const colors = [];
  const indices = [];
  for (let s = 0; s <= stacks; s++) {
    const phi = (s / stacks) * Math.PI * 0.52; // a little past the horizon
    const y = Math.cos(phi);
    const ring = Math.sin(phi);
    for (let t = 0; t <= slices; t++) {
      const theta = (t / slices) * Math.PI * 2;
      const x = ring * Math.cos(theta);
      const z = ring * Math.sin(theta);
      positions.push(x * radius, y * radius, z * radius);
      normals.push(0, 1, 0);
      // Blend low -> mid -> top by height above the horizon.
      const h = y;
      let r;
      let g;
      let b;
      if (h < 0.22) {
        const k = h / 0.22;
        r = light.skyLow[0] + (light.skyMid[0] - light.skyLow[0]) * k;
        g = light.skyLow[1] + (light.skyMid[1] - light.skyLow[1]) * k;
        b = light.skyLow[2] + (light.skyMid[2] - light.skyLow[2]) * k;
      } else {
        const k = (h - 0.22) / 0.78;
        r = light.skyMid[0] + (light.skyTop[0] - light.skyMid[0]) * k;
        g = light.skyMid[1] + (light.skyTop[1] - light.skyMid[1]) * k;
        b = light.skyMid[2] + (light.skyTop[2] - light.skyMid[2]) * k;
      }
      colors.push(r, g, b);
    }
  }
  for (let s = 0; s < stacks; s++) {
    for (let t = 0; t < slices; t++) {
      const a = s * (slices + 1) + t;
      const b = a + 1;
      const c = a + slices + 1;
      const d = c + 1;
      indices.push(a, b, c, b, d, c);
    }
  }
  return {
    positions: new Float32Array(positions),
    normals: new Float32Array(normals),
    colors: new Float32Array(colors),
    indices: new Uint16Array(indices),
  };
}

// The sun is a flat disc placed far away along the light's sun direction,
// drawn unlit so it glows against the dome.
export function buildSunDisc(lightName) {
  const light = LIGHTS[lightName];
  const dir = light.sunDir;
  const len = Math.sqrt(dir[0] * dir[0] + dir[1] * dir[1] + dir[2] * dir[2]);
  const cx = (dir[0] / len) * 3800;
  const cy = (dir[1] / len) * 3800;
  const cz = (dir[2] / len) * 3800;
  const r = 150;
  const positions = [];
  const normals = [];
  const colors = [];
  const indices = [];
  const up = [0, 1, 0];
  let right = [dir[2], 0, -dir[0]];
  const rl = Math.sqrt(right[0] * right[0] + right[2] * right[2]) || 1;
  right = [right[0] / rl, 0, right[2] / rl];
  const upv = [
    dir[1] * right[2] - dir[2] * right[1],
    dir[2] * right[0] - dir[0] * right[2],
    dir[0] * right[1] - dir[1] * right[0],
  ];
  positions.push(cx, cy, cz);
  normals.push(0, 1, 0);
  colors.push(light.sunColor[0], light.sunColor[1], light.sunColor[2]);
  const segments = 24;
  for (let i = 0; i <= segments; i++) {
    const a = (i / segments) * Math.PI * 2;
    const px = cx + (right[0] * Math.cos(a) + upv[0] * Math.sin(a)) * r;
    const py = cy + (right[1] * Math.cos(a) + upv[1] * Math.sin(a)) * r;
    const pz = cz + (right[2] * Math.cos(a) + upv[2] * Math.sin(a)) * r;
    positions.push(px, py, pz);
    normals.push(0, 1, 0);
    // Fade the rim so the disc reads as a glow, not a coin.
    const edge = i === segments ? 1 : 0.85;
    colors.push(light.sunColor[0] * edge, light.sunColor[1] * edge, light.sunColor[2] * edge);
    if (i < segments) indices.push(0, 1 + i + 1, 1 + i);
  }
  return {
    positions: new Float32Array(positions),
    normals: new Float32Array(normals),
    colors: new Float32Array(colors),
    indices: new Uint16Array(indices),
    center: [cx, cy, cz],
  };
}

// Clouds: a set of flattened ellipsoid blobs (built from a low-poly
// sphere), each with a position, a scale and a drift speed. The renderer
// draws them with the same lit shader; their pale tops catch the sun.
export function makeClouds(seed, count) {
  const rand = mulberry32(seed);
  const clouds = [];
  for (let i = 0; i < count; i++) {
    clouds.push({
      x: (rand() - 0.5) * 2400,
      y: 170 + rand() * 110,
      z: (rand() - 0.5) * 2400,
      sx: 60 + rand() * 90,
      sy: 14 + rand() * 12,
      sz: 40 + rand() * 60,
      drift: 1.5 + rand() * 2.5,
      shade: 0.92 + rand() * 0.08,
    });
  }
  return clouds;
}

export function buildCloudBlob() {
  // A low-poly sphere, squashed at draw time by the cloud's scale.
  const stacks = 6;
  const slices = 10;
  const positions = [];
  const normals = [];
  const colors = [];
  const indices = [];
  for (let s = 0; s <= stacks; s++) {
    const phi = (s / stacks) * Math.PI;
    const y = Math.cos(phi);
    const ring = Math.sin(phi);
    for (let t = 0; t <= slices; t++) {
      const theta = (t / slices) * Math.PI * 2;
      const x = ring * Math.cos(theta);
      const z = ring * Math.sin(theta);
      positions.push(x, y, z);
      normals.push(x, y, z);
      const shade = y > 0 ? 1.0 : 0.82;
      colors.push(shade, shade, shade);
    }
  }
  for (let s = 0; s < stacks; s++) {
    for (let t = 0; t < slices; t++) {
      const a = s * (slices + 1) + t;
      const b = a + 1;
      const c = a + slices + 1;
      const d = c + 1;
      indices.push(a, b, c, b, d, c);
    }
  }
  return {
    positions: new Float32Array(positions),
    normals: new Float32Array(normals),
    colors: new Float32Array(colors),
    indices: new Uint16Array(indices),
  };
}
