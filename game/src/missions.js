// missions.js — the sorties: what has to happen on each flight, in what
// order, and what it pays. A sortie is a list of rings to thread and one
// or more strips to land on; the state machine walks the pilot through
// them and keeps the score.

import { SORTIES, SCORE, RING_RADIUS, WORLD } from './config.js';
import { heightAt } from './terrain.js';
import { clamp } from './random.js';

function distance3D(a, b) {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  const dz = a.z - b.z;
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}

// Rings face the course: each ring's normal points along the leg that
// leads into it, from the previous ring (or the runway for the first).
function ringYaw(rings, i) {
  const ring = rings[i];
  const prev = i === 0 ? { x: 0, y: 40, z: 700 } : rings[i - 1];
  const dx = ring.x - prev.x;
  const dz = ring.z - prev.z;
  return Math.atan2(dx, dz);
}

export class Mission {
  constructor(sortieIndex) {
    this.sortieIndex = sortieIndex;
    this.sortie = SORTIES[sortieIndex];
    this.rings = this.sortie.rings.map((r, i) => ({
      x: r.x,
      // A ring must hang in open air: lift it above the ridge it crosses.
      y: Math.max(r.y, heightAt(r.x, r.z) + 45),
      z: r.z,
      yaw: ringYaw(this.sortie.rings, i),
      passed: false,
    }));
    this.nextRingIndex = 0;
    // landAt is one strip name, or a queue of them for the island hop.
    this.landQueue = Array.isArray(this.sortie.landAt)
      ? [...this.sortie.landAt]
      : [this.sortie.landAt];
    this.landedStrips = [];
    this.score = 0;
    this.timeLeft = this.sortie.timeLimit;
    this.phase = 'briefing'; // briefing | flying | landed | crashed | complete
    this.events = [];
    this.ringsClearedAt = 0;
  }

  start() {
    this.phase = 'flying';
  }

  get nextRing() {
    return this.nextRingIndex < this.rings.length ? this.rings[this.nextRingIndex] : null;
  }

  get landingTarget() {
    if (this.nextRing) return null;
    return this.landQueue[0] || null;
  }

  get ringsDone() {
    return this.rings.filter((r) => r.passed).length;
  }

  get allRingsDone() {
    return this.nextRingIndex >= this.rings.length;
  }

  // One step of the mission logic, after the plane has moved. Returns
  // events the game loop turns into messages and sounds.
  update(plane, dt) {
    this.events = [];
    if (this.phase !== 'flying') return this.events;
    this.timeLeft -= dt;
    if (this.timeLeft <= 0) {
      this.timeLeft = 0;
      this.phase = 'crashed';
      this.events.push({ type: 'timeout' });
      return this.events;
    }
    // Rings: passing within the ring's radius of its centre, from either
    // side, counts. The next ring only — no skipping ahead.
    const ring = this.nextRing;
    if (ring) {
      const d = distance3D(plane, ring);
      if (d < RING_RADIUS) {
        ring.passed = true;
        this.nextRingIndex++;
        this.score += SCORE.ring;
        this.events.push({
          type: 'ring',
          index: this.nextRingIndex,
          total: this.rings.length,
        });
        if (this.nextRingIndex >= this.rings.length) {
          this.events.push({ type: 'ringsDone', landAt: this.landQueue[0] });
        }
      }
    }
    return this.events;
  }

  // Called when the plane touches down. A landing only counts when every
  // ring is done, the strip is the one the sortie asks for, and the
  // approach was lined up with it.
  onTouchdown(result, plane) {
    this.events = [];
    if (this.phase !== 'flying') return this.events;
    if (result.type === 'crash') {
      this.phase = 'crashed';
      this.events.push({ type: 'crash', reason: result.reason });
      return this.events;
    }
    if (result.type === 'hard') {
      this.events.push({ type: 'hard', damage: plane.damage });
      if (plane.damage >= 100) {
        this.phase = 'crashed';
        this.events.push({ type: 'crash', reason: 'airframe failed' });
      }
      return this.events;
    }
    // A gentle touchdown.
    const strip = result.strip;
    const want = this.landQueue[0];
    if (!this.allRingsDone) {
      this.events.push({ type: 'landEarly', strip });
      return this.events;
    }
    if (strip && strip === want && result.aligned < 0.5) {
      this.landedStrips.push(strip);
      this.landQueue.shift();
      const soft = Math.abs(result.vs) < 1.6;
      const gained = SCORE.landing + (soft ? SCORE.softLandingBonus : 0);
      this.score += gained;
      this.events.push({ type: 'land', strip, soft, gained });
      if (this.landQueue.length === 0) {
        const timeBonus = Math.round(this.timeLeft * SCORE.timeBonusPerSec);
        this.score += timeBonus;
        this.phase = 'complete';
        this.events.push({ type: 'complete', timeBonus, score: this.score });
      } else {
        this.events.push({ type: 'nextLeg', landAt: this.landQueue[0] });
      }
    } else if (strip) {
      this.events.push({ type: 'wrongStrip', strip, want });
    } else {
      this.events.push({ type: 'landOffField' });
    }
    return this.events;
  }

  // Distance to the next objective, for the HUD.
  nextObjectiveDistance(plane) {
    const ring = this.nextRing;
    if (ring) return distance3D(plane, ring);
    const target = this.landingTarget;
    if (!target) return 0;
    const strip =
      target === 'home'
        ? WORLD.homeRunway
        : target === 'north'
          ? WORLD.northStrip
          : WORLD.eastStrip;
    return distance3D(plane, { x: strip.x, y: 3, z: strip.z });
  }

  static count() {
    return SORTIES.length;
  }

  static title(i) {
    return SORTIES[i].name;
  }
}
