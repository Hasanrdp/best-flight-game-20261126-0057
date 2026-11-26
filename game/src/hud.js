// hud.js — the cockpit instruments, drawn on a 2D canvas over the 3D
// view: a compass tape, airspeed and altitude tapes, an artificial
// horizon, throttle, fuel and damage bars, and the mission panel. The
// instruments are lit amber on dark glass, so they read at a glance
// when the screenshot is shrunk to a contact sheet.

const AMBER = '#ffb347';
const GREEN = '#7dff8a';
const RED = '#ff5a4e';
const PANEL = 'rgba(8, 12, 20, 0.62)';
const LINE = 'rgba(255, 179, 71, 0.85)';

export class Hud {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.message = null;
    this.messageUntil = 0;
    this.helpUntil = 0;
  }

  resize(width, height) {
    this.canvas.width = width;
    this.canvas.height = height;
  }

  showMessage(text, seconds, now) {
    this.message = text;
    this.messageUntil = now + seconds;
  }

  showHelp(seconds, now) {
    this.helpUntil = now + seconds;
  }

  panel(ctx, x, y, w, h) {
    ctx.fillStyle = PANEL;
    ctx.strokeStyle = 'rgba(255, 179, 71, 0.35)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 8);
    ctx.fill();
    ctx.stroke();
  }

  // A vertical tape: a scale of numbers sliding past a centre marker,
  // with the current value in a bright box.
  tape(ctx, x, y, w, h, value, step, unit, label, format) {
    const c = ctx;
    this.panel(c, x, y, w, h);
    c.save();
    c.beginPath();
    c.rect(x, y, w, h);
    c.clip();
    const pxPerUnit = h / (step * 6);
    const midY = y + h / 2;
    c.font = '600 15px ui-monospace, Menlo, monospace';
    c.textAlign = 'left';
    c.textBaseline = 'middle';
    const first = Math.floor((value - step * 3) / step) * step;
    for (let v = first; v <= value + step * 3 + 0.001; v += step) {
      const dy = (value - v) * pxPerUnit;
      const yy = midY + dy;
      if (yy < y + 8 || yy > y + h - 8) continue;
      const major = Math.round(v) % (step * 5) === 0;
      c.strokeStyle = major ? LINE : 'rgba(255, 179, 71, 0.4)';
      c.lineWidth = major ? 2 : 1;
      c.beginPath();
      c.moveTo(x + w - 14, yy);
      c.lineTo(x + w - 2, yy);
      c.stroke();
      if (major) {
        c.fillStyle = 'rgba(255, 230, 190, 0.9)';
        c.fillText(String(Math.round(v)), x + 8, yy);
      }
    }
    c.restore();
    // Centre marker and digital readout.
    c.fillStyle = AMBER;
    c.beginPath();
    c.moveTo(x + w, midY - 11);
    c.lineTo(x + w + 10, midY);
    c.lineTo(x + w, midY + 11);
    c.closePath();
    c.fill();
    c.fillStyle = '#1a1206';
    c.font = '700 21px ui-monospace, Menlo, monospace';
    c.textAlign = 'center';
    c.fillText(format(value), x + w / 2, y - 16);
    c.fillStyle = 'rgba(255, 230, 190, 0.85)';
    c.font = '600 12px ui-monospace, Menlo, monospace';
    c.fillText(label + ' ' + unit, x + w / 2, y + h + 16);
  }

  compass(ctx, cx, y, w, headingDeg) {
    const c = ctx;
    this.panel(c, cx - w / 2, y, w, 34);
    c.save();
    c.beginPath();
    c.rect(cx - w / 2, y, w, 34);
    c.clip();
    const pxPerDeg = w / 120;
    c.font = '600 14px ui-monospace, Menlo, monospace';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    for (let d = Math.floor(headingDeg - 60); d <= headingDeg + 60; d += 5) {
      const norm = ((d % 360) + 360) % 360;
      const dx = (d - headingDeg) * pxPerDeg;
      const xx = cx + dx;
      const major = norm % 30 === 0;
      c.strokeStyle = major ? LINE : 'rgba(255, 179, 71, 0.4)';
      c.lineWidth = major ? 2 : 1;
      c.beginPath();
      c.moveTo(xx, y + 22);
      c.lineTo(xx, y + 32);
      c.stroke();
      if (major) {
        const label = { 0: 'N', 90: 'E', 180: 'S', 270: 'W' }[norm];
        c.fillStyle = 'rgba(255, 230, 190, 0.95)';
        c.fillText(label || String(norm).padStart(3, '0'), xx, y + 12);
      }
    }
    c.restore();
    // Centre caret and digital heading.
    c.fillStyle = AMBER;
    c.beginPath();
    c.moveTo(cx - 7, y);
    c.lineTo(cx + 7, y);
    c.lineTo(cx, y + 9);
    c.closePath();
    c.fill();
    c.fillStyle = '#1a1206';
    c.font = '700 15px ui-monospace, Menlo, monospace';
    c.fillText(String(Math.round(headingDeg)).padStart(3, '0') + '°', cx, y + 46);
  }

  attitude(ctx, cx, cy, r, pitch, roll) {
    const c = ctx;
    c.save();
    c.beginPath();
    c.arc(cx, cy, r, 0, Math.PI * 2);
    c.clip();
    c.translate(cx, cy);
    c.rotate(-roll);
    const pitchPx = pitch * r * 1.6;
    // Sky above the horizon line, ground below it.
    c.fillStyle = '#2f6db3';
    c.fillRect(-r, -r - pitchPx, r * 2, r + pitchPx);
    c.fillStyle = '#7a5230';
    c.fillRect(-r, pitchPx, r * 2, r - pitchPx + 1);
    c.strokeStyle = 'rgba(255, 255, 255, 0.9)';
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(-r, -pitchPx);
    c.lineTo(r, -pitchPx);
    c.stroke();
    // Pitch ladder.
    c.strokeStyle = 'rgba(255, 255, 255, 0.55)';
    c.lineWidth = 1;
    for (const deg of [-20, -10, 10, 20]) {
      const yy = -pitchPx - (deg * Math.PI / 180) * r * 1.6;
      c.beginPath();
      c.moveTo(-14, yy);
      c.lineTo(14, yy);
      c.stroke();
    }
    c.restore();
    // Fixed wings and the rim.
    c.strokeStyle = AMBER;
    c.lineWidth = 2;
    c.beginPath();
    c.arc(cx, cy, r, 0, Math.PI * 2);
    c.stroke();
    c.beginPath();
    c.moveTo(cx - r + 6, cy);
    c.lineTo(cx - 8, cy);
    c.moveTo(cx + 8, cy);
    c.lineTo(cx + r - 6, cy);
    c.moveTo(cx, cy - 4);
    c.lineTo(cx, cy + 4);
    c.stroke();
    c.fillStyle = AMBER;
    c.beginPath();
    c.arc(cx, cy, 3, 0, Math.PI * 2);
    c.fill();
  }

  bar(ctx, x, y, w, h, frac, color, label, text) {
    const c = ctx;
    c.fillStyle = 'rgba(255, 255, 255, 0.12)';
    c.beginPath();
    c.roundRect(x, y, w, h, 4);
    c.fill();
    c.fillStyle = color;
    c.beginPath();
    c.roundRect(x, y, Math.max(2, w * Math.max(0, Math.min(1, frac))), h, 4);
    c.fill();
    c.fillStyle = 'rgba(255, 230, 190, 0.95)';
    c.font = '600 12px ui-monospace, Menlo, monospace';
    c.textAlign = 'left';
    c.textBaseline = 'middle';
    c.fillText(label + ' ' + text, x + w + 8, y + h / 2);
  }

  draw(state, now) {
    const c = this.ctx;
    const W = this.canvas.width;
    const H = this.canvas.height;
    c.clearRect(0, 0, W, H);
    if (!state || state.phase === 'menu') return;
    const plane = state.plane;
    const sortie = state.sortie;
    c.shadowColor = 'rgba(255, 179, 71, 0.55)';
    c.shadowBlur = 8;

    // Compass tape across the top.
    this.compass(c, W / 2, 12, 420, plane.headingDeg());

    // Airspeed left, altitude right.
    this.tape(c, 18, H / 2 - 90, 86, 180, plane.speed, 10, 'KT', 'AIRSPEED', (v) => String(Math.round(v)));
    this.tape(c, W - 104, H / 2 - 90, 86, 180, plane.y * 3.28, 100, 'FT', 'ALTITUDE', (v) => String(Math.round(v)));

    // Vertical speed under the altitude tape.
    const vsi = plane.verticalSpeed * 196.85; // m/s -> ft/min
    c.fillStyle = vsi >= 0 ? GREEN : RED;
    c.font = '700 15px ui-monospace, Menlo, monospace';
    c.textAlign = 'center';
    c.fillText((vsi >= 0 ? '+' : '') + Math.round(vsi) + ' FPM', W - 61, H / 2 + 134);

    // Attitude indicator, bottom centre-left.
    this.attitude(c, W / 2 - 190, H - 78, 46, plane.pitch, plane.roll);

    // Throttle, fuel and damage bars, bottom left.
    const bx = 18;
    const by = H - 108;
    c.textAlign = 'left';
    this.bar(c, bx, by, 150, 12, plane.throttle, AMBER, 'THR', Math.round(plane.throttle * 100) + '%');
    this.bar(c, bx, by + 22, 150, 12, plane.fuel / 100, plane.fuel > 25 ? GREEN : RED, 'FUEL', Math.round(plane.fuel) + '%');
    this.bar(c, bx, by + 44, 150, 12, plane.damage / 100, plane.damage > 60 ? RED : AMBER, 'DMG', Math.round(plane.damage) + '%');
    c.fillStyle = 'rgba(255, 230, 190, 0.85)';
    c.font = '600 12px ui-monospace, Menlo, monospace';
    c.fillText(
      (plane.gearDown ? 'GEAR DOWN' : 'GEAR UP') + '  ' + (plane.flaps ? 'FLAPS DOWN' : 'FLAPS UP'),
      bx, by + 68,
    );

    // Mission panel, top left.
    const ringsDone = state.rings.filter((r) => r.passed).length;
    const totalRings = state.rings.length;
    this.panel(c, 18, 12, 300, 96);
    c.fillStyle = AMBER;
    c.font = '700 15px ui-monospace, Menlo, monospace';
    c.textAlign = 'left';
    c.textBaseline = 'alphabetic';
    c.fillText(sortie.name.toUpperCase(), 30, 34);
    c.fillStyle = 'rgba(255, 230, 190, 0.95)';
    c.font = '600 13px ui-monospace, Menlo, monospace';
    c.fillText('RINGS  ' + ringsDone + ' / ' + totalRings, 30, 58);
    if (state.nextRing) {
      c.fillText('NEXT RING  ' + Math.round(state.nextRingDist) + ' m', 30, 78);
    }
    if (state.landingTarget) {
      c.fillText('LAND AT  ' + state.landingTarget.toUpperCase(), 30, 78);
    }
    c.fillText('SCORE  ' + state.score, 30, 98);

    // Timer and wind, top right.
    this.panel(c, W - 218, 12, 200, 58);
    c.fillStyle = 'rgba(255, 230, 190, 0.95)';
    c.font = '700 20px ui-monospace, Menlo, monospace';
    c.textAlign = 'right';
    const t = Math.max(0, Math.ceil(state.timeLeft));
    c.fillText(Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0'), W - 30, 38);
    c.font = '600 12px ui-monospace, Menlo, monospace';
    c.fillText('WIND ' + sortie.wind + ' KT  ·  ' + state.cameraMode.toUpperCase(), W - 30, 58);

    // Centre message.
    if (this.message && now < this.messageUntil) {
      c.font = '700 30px ui-monospace, Menlo, monospace';
      c.textAlign = 'center';
      c.fillStyle = '#fff3d6';
      c.shadowColor = 'rgba(0, 0, 0, 0.8)';
      c.shadowBlur = 12;
      c.fillText(this.message, W / 2, H * 0.3);
      c.shadowColor = 'rgba(255, 179, 71, 0.55)';
      c.shadowBlur = 8;
    }

    // Stall and fuel warnings.
    if (plane.stalled && !plane.onGround) {
      c.font = '700 24px ui-monospace, Menlo, monospace';
      c.textAlign = 'center';
      c.fillStyle = RED;
      c.fillText('STALL — NOSE DOWN, THROTTLE UP', W / 2, H * 0.42);
    }
    if (plane.fuel <= 25 && plane.fuel > 0) {
      c.font = '700 18px ui-monospace, Menlo, monospace';
      c.textAlign = 'center';
      c.fillStyle = RED;
      c.fillText('LOW FUEL', W / 2, H * 0.42 + 28);
    }

    // Controls reminder, fading out after the first seconds of flight.
    if (now < this.helpUntil) {
      c.font = '600 13px ui-monospace, Menlo, monospace';
      c.textAlign = 'center';
      c.fillStyle = 'rgba(255, 240, 210, 0.85)';
      c.fillText(
        '↑↓ pitch · ←→ bank · SHIFT / CTRL throttle · F flaps · G gear · C camera · P pause · M sound',
        W / 2, H - 16,
      );
    }
    c.shadowBlur = 0;
  }
}
