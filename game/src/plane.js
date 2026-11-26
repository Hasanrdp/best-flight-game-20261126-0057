// plane.js — the Kestrel K-9 bush plane: its mesh, built from boxes and
// wedges in the code (no model files), and its arcade flight model.
// The plane flies on heading, pitch, roll and speed; lift, stall, drag,
// fuel burn and ground contact all live here.

import { FLIGHT, RING_RADIUS, WORLD } from './config.js';
import { clamp, degToRad, angleDiff } from './random.js';
import { heightAt } from './terrain.js';

// One box, pushed as triangles with a flat colour. The renderer only
// needs positions, normals and colours, so a whole aircraft is a list of
// boxes with a few wedges.
function boxMesh(parts, cx, cy, cz, sx, sy, sz, color, rotY) {
  const hx = sx / 2;
  const hy = sy / 2;
  const hz = sz / 2;
  const cos = Math.cos(rotY || 0);
  const sin = Math.sin(rotY || 0);
  const corners = [
    [-hx, -hy, -hz], [hx, -hy, -hz], [hx, hy, -hz], [-hx, hy, -hz],
    [-hx, -hy, hz], [hx, -hy, hz], [hx, hy, hz], [-hx, hy, hz],
  ];
  const faces = [
    [0, 3, 2, 1, 0, 0, -1], [4, 5, 6, 7, 0, 0, 1],
    [0, 1, 5, 4, 0, -1, 0], [3, 7, 6, 2, 0, 1, 0],
    [0, 4, 7, 3, -1, 0, 0], [1, 2, 6, 5, 1, 0, 0],
  ];
  for (const f of faces) {
    const n = [f[4], f[5], f[6]];
    const shade = 0.82 + 0.18 * Math.max(0, n[1]);
    const c = [color[0] * shade, color[1] * shade, color[2] * shade];
    const base = parts.positions.length / 3;
    for (let k = 0; k < 4; k++) {
      const p = corners[f[k]];
      const rx = p[0] * cos + p[2] * sin;
      const rz = -p[0] * sin + p[2] * cos;
      parts.positions.push(cx + rx, cy + p[1], cz + rz);
      parts.normals.push(n[0] * cos + n[2] * sin, n[1], -n[0] * sin + n[2] * cos);
      parts.colors.push(c[0], c[1], c[2]);
    }
    parts.indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
}

// A wedge (a box with its top edge pulled back) for the nose and tail cone.
function wedgeMesh(parts, cx, cy, cz, sx, sy, sz, color, rotY) {
  const hx = sx / 2;
  const hy = sy / 2;
  const hz = sz / 2;
  const cos = Math.cos(rotY || 0);
  const sin = Math.sin(rotY || 0);
  function put(x, y, z, nx, ny, nz, shade) {
    const rx = x * cos + z * sin;
    const rz = -x * sin + z * cos;
    parts.positions.push(cx + rx, cy + y, cz + rz);
    parts.normals.push(nx * cos + nz * sin, ny, -nx * sin + nz * cos);
    parts.colors.push(color[0] * shade, color[1] * shade, color[2] * shade);
  }
  // Bottom, top slope, back and two sides.
  let base = parts.positions.length / 3;
  put(-hx, -hy, -hz, 0, -1, 0, 0.85); put(hx, -hy, -hz, 0, -1, 0, 0.85);
  put(hx, -hy, hz, 0, -1, 0, 0.85); put(-hx, -hy, hz, 0, -1, 0, 0.85);
  parts.indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  base = parts.positions.length / 3;
  put(-hx, hy, -hz, 0, 0.7, 0.7, 0.95); put(-hx, -hy, hz, 0, 0.7, 0.7, 0.95);
  put(hx, -hy, hz, 0, 0.7, 0.7, 0.95); put(hx, hy, -hz, 0, 0.7, 0.7, 0.95);
  parts.indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  base = parts.positions.length / 3;
  put(-hx, -hy, -hz, 0, 0, -1, 0.8); put(-hx, hy, -hz, 0, 0, -1, 0.8);
  put(hx, hy, -hz, 0, 0, -1, 0.8); put(hx, -hy, -hz, 0, 0, -1, 0.8);
  parts.indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  base = parts.positions.length / 3;
  put(-hx, -hy, -hz, -1, 0, 0, 0.88); put(-hx, -hy, hz, -1, 0, 0, 0.88);
  put(-hx, hy, -hz, -1, 0, 0, 0.88); put(-hx, -hy, hz, -1, 0, 0, 0.88);
  put(-hx, hy, hz, -1, 0, 0, 0.88); put(-hx, hy, -hz, -1, 0, 0, 0.88);
  parts.indices.push(base, base + 1, base + 2, base + 3, base + 4, base + 5);
  base = parts.positions.length / 3;
  put(hx, -hy, -hz, 1, 0, 0, 0.88); put(hx, hy, -hz, 1, 0, 0, 0.88);
  put(hx, -hy, hz, 1, 0, 0, 0.88); put(hx, -hy, hz, 1, 0, 0, 0.88);
  put(hx, hy, -hz, 1, 0, 0, 0.88); put(hx, hy, hz, 1, 0, 0, 0.88);
  parts.indices.push(base, base + 1, base + 2, base + 3, base + 4, base + 5);
}

export function buildPlaneMesh() {
  const parts = { positions: [], normals: [], colors: [], indices: [] };
  const cream = [0.93, 0.88, 0.74];
  const red = [0.78, 0.22, 0.16];
  const dark = [0.16, 0.17, 0.19];
  const amber = [0.95, 0.62, 0.18];
  const glass = [0.45, 0.65, 0.78];
  // Fuselage: nose wedge, cabin, tail wedge. Forward is -Z in model space.
  // The nose wedge is turned around so its point faces forward.
  wedgeMesh(parts, 0, 0, -2.6, 1.5, 1.5, 1.8, red, Math.PI);
  boxMesh(parts, 0, 0.1, -0.9, 1.6, 1.6, 2.6, cream, 0);
  boxMesh(parts, 0, 0.35, -0.6, 1.3, 0.5, 1.6, glass, 0); // canopy
  boxMesh(parts, 0, 0.15, 1.2, 1.3, 1.3, 2.4, cream, 0);
  wedgeMesh(parts, 0, 0.2, 3.0, 1.1, 1.0, 1.6, cream, 0);
  // Wings and tail, in signal red with amber tips.
  boxMesh(parts, 0, -0.05, -0.7, 11.4, 0.22, 1.9, red, 0);
  boxMesh(parts, -5.55, -0.05, -0.7, 0.5, 0.24, 1.9, amber, 0);
  boxMesh(parts, 5.55, -0.05, -0.7, 0.5, 0.24, 1.9, amber, 0);
  boxMesh(parts, 0, 0.35, 3.6, 3.6, 0.16, 1.1, red, 0);
  boxMesh(parts, 0, 0.75, 3.5, 0.18, 1.5, 1.2, red, 0);
  // Struts, landing gear and the mail pod under the belly.
  boxMesh(parts, -1.8, -0.75, -0.7, 0.16, 0.9, 0.16, dark, 0);
  boxMesh(parts, 1.8, -0.75, -0.7, 0.16, 0.9, 0.16, dark, 0);
  boxMesh(parts, -1.9, -1.25, -0.7, 0.5, 0.5, 0.5, dark, 0);
  boxMesh(parts, 1.9, -1.25, -0.7, 0.5, 0.5, 0.5, dark, 0);
  boxMesh(parts, 0, -1.2, 2.6, 0.4, 0.4, 0.4, dark, 0);
  boxMesh(parts, 0, -0.85, -0.4, 1.0, 0.5, 2.2, amber, 0); // mail pod
  // Navigation lights: tiny bright boxes on the wingtips and tail.
  boxMesh(parts, -5.85, -0.05, -0.7, 0.12, 0.12, 0.12, [1, 0.2, 0.2], 0);
  boxMesh(parts, 5.85, -0.05, -0.7, 0.12, 0.12, 0.12, [0.2, 1, 0.3], 0);
  return {
    positions: new Float32Array(parts.positions),
    normals: new Float32Array(parts.normals),
    colors: new Float32Array(parts.colors),
    indices: new Uint16Array(parts.indices),
  };
}

// The propeller is its own mesh so the renderer can spin it. The blades
// are short enough to barely clear the fuselage, so from behind they read
// as a propeller, not a stick.
export function buildPropellerMesh() {
  const parts = { positions: [], normals: [], colors: [], indices: [] };
  const dark = [0.28, 0.28, 0.3];
  const amber = [0.95, 0.62, 0.18];
  boxMesh(parts, 0, 1.25, 0, 0.3, 2.5, 0.12, dark, 0);
  boxMesh(parts, 0, 1.12, 0, 0.18, 0.26, 0.14, amber, 0);
  boxMesh(parts, 0, -1.12, 0, 0.18, 0.26, 0.14, amber, 0);
  boxMesh(parts, 0, 0, 0, 0.5, 0.5, 0.3, dark, 0);
  return {
    positions: new Float32Array(parts.positions),
    normals: new Float32Array(parts.normals),
    colors: new Float32Array(parts.colors),
    indices: new Uint16Array(parts.indices),
  };
}

// A glowing ring: a torus built from a tube swept around a circle.
export function buildRingMesh(radius, tube, segments, color, passed) {
  const positions = [];
  const normals = [];
  const colors = [];
  const indices = [];
  const tubeSegs = 8;
  const c = passed ? [0.35, 0.85, 0.4] : color;
  for (let i = 0; i <= segments; i++) {
    const a = (i / segments) * Math.PI * 2;
    const cx = Math.cos(a) * radius;
    const cy = Math.sin(a) * radius;
    for (let j = 0; j <= tubeSegs; j++) {
      const b = (j / tubeSegs) * Math.PI * 2;
      const nx = Math.cos(a) * Math.cos(b);
      const ny = Math.sin(a) * Math.cos(b);
      const nz = Math.sin(b);
      positions.push(cx + nx * tube, cy + ny * tube, nz * tube);
      normals.push(nx, ny, nz);
      const glow = 0.9 + 0.1 * Math.cos(b);
      colors.push(c[0] * glow, c[1] * glow, c[2] * glow);
    }
  }
  for (let i = 0; i < segments; i++) {
    for (let j = 0; j < tubeSegs; j++) {
      const a = i * (tubeSegs + 1) + j;
      const b = a + 1;
      const cc = a + tubeSegs + 1;
      const d = cc + 1;
      indices.push(a, cc, b, b, cc, d);
    }
  }
  return {
    positions: new Float32Array(positions),
    normals: new Float32Array(normals),
    colors: new Float32Array(colors),
    indices: new Uint16Array(indices),
  };
}

const KNOT_TO_MS = 0.514444;

// The flight model. All angles are radians; heading 0 is north (-Z),
// heading grows clockwise as seen from above. The plane's nose points
// along its heading, pitched up or down, banked into its turns.
export class Plane {
  constructor() {
    this.reset(0, 3, 700, 180, 0);
    this.throttle = 0;
    this.flaps = false;
    this.gearDown = true;
    this.fuel = 100;
    this.damage = 0;
    this.propAngle = 0;
  }

  reset(x, y, z, headingDeg, speedKnots) {
    this.x = x;
    this.y = y;
    this.z = z;
    this.heading = degToRad(headingDeg);
    this.pitch = 0;
    this.roll = 0;
    this.speed = speedKnots; // knots
    this.verticalSpeed = 0; // m/s
    this.onGround = true;
    this.stalled = false;
  }

  // One physics step. input: { pitch: -1..1, roll: -1..1, throttleDelta,
  // throttle: 0..1 | null, flaps, gear, brake }. dt in seconds.
  step(input, dt, windKnots) {
    const f = FLIGHT;
    if (input.throttle !== null && input.throttle !== undefined) {
      this.throttle = clamp(input.throttle, 0, 1);
    }
    if (input.throttleDelta) {
      this.throttle = clamp(this.throttle + input.throttleDelta * dt, 0, 1);
    }
    if (input.flaps !== undefined) this.flaps = input.flaps;
    if (input.gear !== undefined) this.gearDown = input.gear;
    const flapLift = this.flaps ? 1.25 : 1;
    const stallSpeed = f.stallSpeed / flapLift;

    // Pitch and roll answer the stick, eased toward the target so the
    // plane never snaps.
    const targetPitch = clamp(input.pitch * 0.42, -0.42, 0.42);
    const targetRoll = clamp(input.roll * f.maxBank, -f.maxBank, f.maxBank);
    this.pitch += (targetPitch - this.pitch) * Math.min(1, f.pitchRate * 2.4 * dt);
    this.roll += (targetRoll - this.roll) * Math.min(1, f.rollRate * 2.4 * dt);

    // Turns follow the bank: a right bank (roll > 0) turns right, which
    // grows the heading, since heading is measured clockwise from north.
    this.heading += Math.sin(this.roll) * f.turnRate * (this.speed / f.cruiseSpeed) * dt;
    this.heading = (this.heading + Math.PI * 2) % (Math.PI * 2);

    // Speed: throttle pushes, drag pulls, climbing bleeds speed.
    const thrust = this.throttle * f.accelPerSec;
    const drag = (this.speed / f.maxSpeed) * (this.speed / f.maxSpeed) * f.dragPerSec * 2.2;
    const climbCost = Math.max(0, Math.sin(this.pitch)) * this.speed * f.climbBleed;
    let accel = thrust - drag - climbCost;
    if (this.onGround) {
      accel -= input.brake ? 26 : 0;
      if (this.speed < 4 && this.throttle < 0.15) accel = Math.min(accel, 0);
    }
    this.speed = clamp(this.speed + accel * dt, 0, f.maxSpeed + 20);

    // Lift: enough speed and the wings hold the plane up; too slow and
    // it sinks, then stalls and the nose drops.
    const liftFactor = clamp((this.speed * this.speed) / (stallSpeed * stallSpeed), 0, 1.6);
    this.stalled = this.speed < stallSpeed && !this.onGround;
    let vsTarget = Math.sin(this.pitch) * this.speed * KNOT_TO_MS * liftFactor;
    if (this.stalled) {
      vsTarget = -9;
      this.pitch += (-0.3 - this.pitch) * Math.min(1, 2 * dt);
    }
    if (this.onGround) vsTarget = 0;
    this.verticalSpeed += (vsTarget - this.verticalSpeed) * Math.min(1, 3 * dt);

    // Move: forward along the heading, up by the vertical speed, plus a
    // little wind drift so the air never feels dead.
    const speedMs = this.speed * KNOT_TO_MS;
    const forwardX = Math.sin(this.heading);
    const forwardZ = -Math.cos(this.heading);
    // A light westerly drift, so the air never feels dead.
    this.x += (forwardX * Math.cos(this.pitch) * speedMs + windKnots * 0.12) * dt;
    this.z += forwardZ * Math.cos(this.pitch) * speedMs * dt;
    this.y += this.verticalSpeed * dt;

    // Takeoff: fast enough with the nose up and the wheels leave the ground.
    if (this.onGround && this.speed > f.takeoffSpeed && this.pitch > 0.06) {
      this.onGround = false;
      this.y = heightAt(this.x, this.z) + 1.6;
    }

    // Fuel burns with the throttle; an empty tank means a dead stick.
    const burn = (f.fuelBurnCruise + (f.fuelBurnFull - f.fuelBurnCruise) * this.throttle) * dt;
    this.fuel = Math.max(0, this.fuel - burn);
    if (this.fuel <= 0 && this.throttle > 0) this.throttle = 0;

    this.propAngle += (2 + this.throttle * 28) * dt;

    // Ground contact: land, bounce or crash, decided by where and how
    // hard the wheels meet the earth.
    const ground = heightAt(this.x, this.z);
    if (!this.onGround && this.y <= ground + 1.5) {
      return this.touchdown(ground);
    }
    return null;
  }

  touchdown(ground) {
    const f = FLIGHT;
    this.y = ground + 1.5;
    const vs = this.verticalSpeed;
    const overRunway = this.nearestStrip() !== null;
    const aligned = overRunway ? this.stripAlignment() : 1;
    if (this.speed > f.maxSpeed * 0.75 || Math.abs(vs) > 7 || (!this.gearDown && this.speed > 30)) {
      // Decide the reason before stopping the plane: the speed is part of it.
      const reason = this.speed > f.maxSpeed * 0.75 ? 'too fast' : Math.abs(vs) > 7 ? 'too hard' : 'gear up';
      this.damage = f.damageCrash;
      this.onGround = true;
      this.speed = 0;
      return { type: 'crash', reason };
    }
    this.onGround = true;
    if (Math.abs(vs) > 3.2) {
      this.damage = Math.min(100, this.damage + f.damageHardLanding);
      this.verticalSpeed = 0;
      return { type: 'hard', vs, strip: overRunway, aligned };
    }
    this.verticalSpeed = 0;
    return { type: 'land', vs, strip: overRunway, aligned };
  }

  // Which strip, if any, the plane is over right now.
  nearestStrip() {
    const strips = [
      { name: 'home', ...WORLD.homeRunway },
      { name: 'north', ...WORLD.northStrip },
      { name: 'east', ...WORLD.eastStrip },
    ];
    for (const s of strips) {
      const dx = this.x - s.x;
      const dz = this.z - s.z;
      const along = dx * Math.sin(degToRad(s.heading)) + dz * Math.cos(degToRad(s.heading));
      const across = dx * Math.cos(degToRad(s.heading)) - dz * Math.sin(degToRad(s.heading));
      if (Math.abs(along) < s.length / 2 + 6 && Math.abs(across) < s.width / 2 + 6) {
        return s.name;
      }
    }
    return null;
  }

  // 0 = perfectly lined up with the strip, 1 = across it.
  stripAlignment() {
    const strips = [
      { name: 'home', ...WORLD.homeRunway },
      { name: 'north', ...WORLD.northStrip },
      { name: 'east', ...WORLD.eastStrip },
    ];
    for (const s of strips) {
      const dx = this.x - s.x;
      const dz = this.z - s.z;
      const along = dx * Math.sin(degToRad(s.heading)) + dz * Math.cos(degToRad(s.heading));
      const across = dx * Math.cos(degToRad(s.heading)) - dz * Math.sin(degToRad(s.heading));
      if (Math.abs(along) < s.length / 2 + 6 && Math.abs(across) < s.width / 2 + 6) {
        const headingDeg = ((this.heading * 180) / Math.PI + 360) % 360;
        const stripDeg = ((s.heading % 360) + 360) % 360;
        const diff = Math.min(Math.abs(headingDeg - stripDeg), Math.abs(headingDeg - stripDeg - 180), Math.abs(headingDeg - stripDeg + 180));
        return clamp(diff / 45, 0, 1);
      }
    }
    return 1;
  }

  altitudeAgl() {
    return Math.max(0, this.y - heightAt(this.x, this.z));
  }

  headingDeg() {
    return ((this.heading * 180) / Math.PI + 360) % 360;
  }
}
