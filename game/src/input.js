// input.js — keyboard and mouse. The game is played with the keyboard
// (arrows or WASD for pitch and bank, Shift/Ctrl for throttle) and the
// mouse for the menus. Every key the game uses is listed in one place.

export class Input {
  constructor() {
    this.keys = new Set();
    this.pressed = new Set();
    this.onKey = (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) {
        e.preventDefault();
      }
      if (!e.repeat) this.pressed.add(e.code);
      this.keys.add(e.code);
    };
    this.onKeyUp = (e) => {
      this.keys.delete(e.code);
    };
    this.onBlur = () => {
      this.keys.clear();
    };
    window.addEventListener('keydown', this.onKey);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
  }

  down(code) {
    return this.keys.has(code);
  }

  // True once, on the frame the key went down; cleared by endFrame().
  wasPressed(code) {
    return this.pressed.has(code);
  }

  endFrame() {
    this.pressed.clear();
  }

  // Stick position, -1..1 on each axis. ArrowUp climbs, ArrowDown dives,
  // ArrowLeft banks left, ArrowRight banks right; WASD mirrors the arrows.
  stick() {
    let pitch = 0;
    let roll = 0;
    if (this.down('ArrowUp') || this.down('KeyW')) pitch += 1;
    if (this.down('ArrowDown') || this.down('KeyS')) pitch -= 1;
    if (this.down('ArrowLeft') || this.down('KeyA')) roll -= 1;
    if (this.down('ArrowRight') || this.down('KeyD')) roll += 1;
    return { pitch, roll };
  }

  // Throttle rate per second; the flight model multiplies by dt.
  throttleDelta(dt) {
    let d = 0;
    if (this.down('ShiftLeft') || this.down('ShiftRight') || this.down('Equal')) d += 0.6;
    if (this.down('ControlLeft') || this.down('ControlRight') || this.down('Minus')) d -= 0.6;
    return d;
  }
}
