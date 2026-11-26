// airfield.js — everything built on the ground: the three airstrips with
// their markings, the harbour village, the lighthouse and the windsock.
// One static mesh, drawn with the same lit shader as the terrain.

import { WORLD } from './config.js';
import { degToRad } from './random.js';

function makeBuilder() {
  return { positions: [], normals: [], colors: [], indices: [] };
}

function quad(parts, corners, normal, color) {
  const base = parts.positions.length / 3;
  for (const c of corners) {
    parts.positions.push(c[0], c[1], c[2]);
    parts.normals.push(normal[0], normal[1], normal[2]);
    parts.colors.push(color[0], color[1], color[2]);
  }
  parts.indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
}

function box(parts, cx, cy, cz, sx, sy, sz, color) {
  const hx = sx / 2;
  const hy = sy / 2;
  const hz = sz / 2;
  const faces = [
    { n: [0, 0, -1], pts: [[-hx, -hy, -hz], [-hx, hy, -hz], [hx, hy, -hz], [hx, -hy, -hz]], s: 0.8 },
    { n: [0, 0, 1], pts: [[-hx, -hy, hz], [hx, -hy, hz], [hx, hy, hz], [-hx, hy, hz]], s: 0.85 },
    { n: [0, -1, 0], pts: [[-hx, -hy, -hz], [hx, -hy, -hz], [hx, -hy, hz], [-hx, -hy, hz]], s: 0.7 },
    { n: [0, 1, 0], pts: [[-hx, hy, -hz], [-hx, hy, hz], [hx, hy, hz], [hx, hy, -hz]], s: 1 },
    { n: [-1, 0, 0], pts: [[-hx, -hy, -hz], [-hx, -hy, hz], [-hx, hy, hz], [-hx, hy, -hz]], s: 0.88 },
    { n: [1, 0, 0], pts: [[hx, -hy, -hz], [hx, hy, -hz], [hx, hy, hz], [hx, -hy, hz]], s: 0.88 },
  ];
  for (const f of faces) {
    const c = [color[0] * f.s, color[1] * f.s, color[2] * f.s];
    quad(parts, f.pts.map((p) => [cx + p[0], cy + p[1], cz + p[2]]), f.n, c);
  }
}

// A pyramid roof for a village house.
function roof(parts, cx, cy, cz, sx, sz, height, color) {
  const hx = sx / 2;
  const hz = sz / 2;
  const apex = [cx, cy + height, cz];
  const corners = [
    [cx - hx, cy, cz - hz],
    [cx + hx, cy, cz - hz],
    [cx + hx, cy, cz + hz],
    [cx - hx, cy, cz + hz],
  ];
  for (let i = 0; i < 4; i++) {
    const a = corners[i];
    const b = corners[(i + 1) % 4];
    const base = parts.positions.length / 3;
    const ex = b[0] - a[0];
    const ez = b[2] - a[2];
    const n = [ez * height, hx * 2 + hz * 2, -ex * height];
    const nl = Math.sqrt(n[0] * n[0] + n[1] * n[1] + n[2] * n[2]) || 1;
    const shade = 0.85 + 0.15 * Math.max(0, n[1] / nl);
    const c = [color[0] * shade, color[1] * shade, color[2] * shade];
    parts.positions.push(a[0], a[1], a[2], apex[0], apex[1], apex[2], b[0], b[1], b[2]);
    for (let k = 0; k < 3; k++) parts.normals.push(n[0] / nl, n[1] / nl, n[2] / nl);
    for (let k = 0; k < 3; k++) parts.colors.push(c[0], c[1], c[2]);
    parts.indices.push(base, base + 1, base + 2);
  }
}

// One airstrip: dark asphalt, white edge lines, centreline dashes and
// threshold bars, laid flat at y = 3.05 just above the flattened ground.
function strip(parts, s, asphalt, paint) {
  const h = degToRad(s.heading);
  const sin = Math.sin(h);
  const cos = Math.cos(h);
  function pt(along, across, y) {
    return [
      s.x + along * sin + across * cos,
      y,
      s.z + along * cos - across * sin,
    ];
  }
  const L = s.length / 2;
  const W = s.width / 2;
  quad(parts, [pt(-L, -W, 3.05), pt(L, -W, 3.05), pt(L, W, 3.05), pt(-L, W, 3.05)], [0, 1, 0], asphalt);
  // Edge lines.
  quad(parts, [pt(-L, -W + 1, 3.12), pt(L, -W + 1, 3.12), pt(L, -W + 2.2, 3.12), pt(-L, -W + 2.2, 3.12)], [0, 1, 0], paint);
  quad(parts, [pt(-L, W - 2.2, 3.12), pt(L, W - 2.2, 3.12), pt(L, W - 1, 3.12), pt(-L, W - 1, 3.12)], [0, 1, 0], paint);
  // Centreline dashes.
  for (let a = -L + 18; a < L - 18; a += 26) {
    quad(parts, [pt(a, -0.6, 3.12), pt(a + 14, -0.6, 3.12), pt(a + 14, 0.6, 3.12), pt(a, 0.6, 3.12)], [0, 1, 0], paint);
  }
  // Threshold bars at both ends.
  for (const end of [-1, 1]) {
    const a0 = end * (L - 14);
    const a1 = a0 + end * 8;
    const lo = Math.min(a0, a1);
    const hi = Math.max(a0, a1);
    for (let k = -3; k <= 3; k++) {
      const across = k * 3.2;
      quad(parts, [pt(lo, across - 1.1, 3.12), pt(hi, across - 1.1, 3.12), pt(hi, across + 1.1, 3.12), pt(lo, across + 1.1, 3.12)], [0, 1, 0], paint);
    }
  }
}

export function buildAirfield() {
  const parts = makeBuilder();
  const asphalt = [0.19, 0.2, 0.22];
  const paint = [0.92, 0.92, 0.88];
  strip(parts, WORLD.homeRunway, asphalt, paint);
  strip(parts, WORLD.northStrip, [0.32, 0.38, 0.26], paint);
  strip(parts, WORLD.eastStrip, [0.32, 0.38, 0.26], paint);

  // Hangar and fuel drums beside the home strip.
  box(parts, 34, 8, 640, 26, 10, 18, [0.62, 0.58, 0.5]);
  box(parts, 34, 14.5, 640, 27, 1.5, 19, [0.45, 0.2, 0.16]);
  box(parts, -32, 4.5, 668, 4, 3, 4, [0.85, 0.3, 0.15]);
  box(parts, -32, 4.5, 676, 4, 3, 4, [0.85, 0.3, 0.15]);
  box(parts, -32, 4.5, 684, 4, 3, 4, [0.2, 0.5, 0.85]);

  // Windsock: a pole and an orange cone pointing into the wind.
  box(parts, -22, 7, 600, 0.7, 14, 0.7, [0.85, 0.85, 0.85]);
  const sock = [0.95, 0.45, 0.12];
  box(parts, -19.4, 13.4, 600, 5.4, 1.6, 1.6, sock);
  box(parts, -16.2, 13.4, 600, 1.8, 1.1, 1.1, [0.98, 0.98, 0.95]);

  // Harbour village: a dozen houses with coloured walls and red roofs,
  // tucked on the shore west of the home strip.
  const walls = [
    [0.88, 0.8, 0.66], [0.85, 0.72, 0.6], [0.78, 0.82, 0.85],
    [0.9, 0.85, 0.7], [0.82, 0.68, 0.55],
  ];
  const roofs = [
    [0.72, 0.25, 0.18], [0.55, 0.2, 0.15], [0.3, 0.35, 0.55],
  ];
  const village = [
    [-150, 700, 0], [-178, 716, 1], [-140, 730, 2], [-168, 690, 3],
    [-196, 706, 4], [-128, 706, 0], [-186, 742, 1], [-152, 748, 2],
    [-210, 726, 3], [-120, 724, 4], [-176, 664, 0], [-146, 668, 1],
  ];
  village.forEach((v, i) => {
    const w = 9 + (i % 3) * 2;
    const d = 8 + (i % 2) * 2;
    box(parts, v[0], 6, v[1], w, 6, d, walls[v[2]]);
    roof(parts, v[0], 9, v[1], w + 1.5, d + 1.5, 3.5, roofs[i % 3]);
  });

  // Lighthouse on the point south-west of the village, white with a red top.
  box(parts, -268, 12, 560, 7, 24, 7, [0.92, 0.92, 0.9]);
  box(parts, -268, 25, 560, 8.5, 3, 8.5, [0.78, 0.22, 0.16]);
  box(parts, -268, 28.5, 560, 5, 4, 5, [0.2, 0.25, 0.3]);
  box(parts, -268, 31.5, 560, 6, 1.2, 6, [0.78, 0.22, 0.16]);

  // A little jetty reaching into the sea from the village shore.
  box(parts, -150, 1.6, 780, 4, 1.2, 60, [0.5, 0.38, 0.26]);

  return {
    positions: new Float32Array(parts.positions),
    normals: new Float32Array(parts.normals),
    colors: new Float32Array(parts.colors),
    indices: new Uint32Array(parts.indices),
  };
}
