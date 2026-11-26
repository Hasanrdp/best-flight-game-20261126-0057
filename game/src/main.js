// main.js — the game itself: the loop, the screens, the camera and the
// wiring between the flight model, the missions, the renderer, the HUD
// and the sound. Open index.html in a desktop browser and it plays.

import { GAME_TITLE, GAME_TAGLINE, SORTIES } from './config.js';
import { Plane } from './plane.js';
import { Renderer } from './render.js';
import { Hud } from './hud.js';
import { GameAudio } from './audio.js';
import { Input } from './input.js';
import { Mission } from './missions.js';
import { makeClouds } from './sky.js';
import { heightAt } from './terrain.js';
import { SHOTS, stageShot } from './shots.js';
import { clamp } from './random.js';

const glCanvas = document.getElementById('gl');
const hudCanvas = document.getElementById('hud');
const menuEl = document.getElementById('menu');
const briefEl = document.getElementById('brief');
const debriefEl = document.getElementById('debrief');

class Game {
  constructor() {
    this.plane = new Plane();
    this.renderer = new Renderer(glCanvas);
    this.renderer.buildWorld();
    this.hud = new Hud(hudCanvas);
    this.audio = new GameAudio();
    this.input = new Input();
    this.clouds = makeClouds(20261126, 26);
    this.cameraMode = 'chase';
    this.phase = 'menu'; // menu | briefing | flying | paused | debrief
    this.sortieIndex = 0;
    this.mission = new Mission(0);
    this.clock = 0;
    this.frame = 0;
    this.shotName = null;
    this.shotSettled = false;
    this.pausedFrom = null;
    this.resize();
    window.addEventListener('resize', () => this.resize());
    this.buildMenu();
    this.wireButtons();
    const params = new URLSearchParams(location.search);
    const shot = params.get('shot');
    if (shot && SHOTS[shot]) {
      this.startShot(shot);
    }
    this.lastTime = performance.now();
    requestAnimationFrame((t) => this.loop(t));
  }

  resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.renderer.resize(w, h);
    this.hud.resize(w, h);
  }

  buildMenu() {
    const list = document.getElementById('sortie-list');
    list.innerHTML = '';
    SORTIES.forEach((s, i) => {
      const best = this.bestScore(i);
      const button = document.createElement('button');
      button.className = 'sortie-btn';
      button.innerHTML =
        '<span class="sortie-name">' + s.name + '</span>' +
        '<span class="sortie-brief">' + s.brief + '</span>' +
        '<span class="sortie-best">' + (best > 0 ? 'BEST ' + best : 'NOT FLOWN YET') + '</span>';
      button.addEventListener('click', () => {
        this.audio.ensure();
        this.audio.click();
        this.startSortie(i);
      });
      list.appendChild(button);
    });
    document.getElementById('title').textContent = GAME_TITLE;
    document.getElementById('tagline').textContent = GAME_TAGLINE;
  }

  bestScore(i) {
    try {
      return Number(localStorage.getItem('ridgeline-best-' + i) || 0);
    } catch {
      return 0;
    }
  }

  saveBest(i, score) {
    try {
      if (score > this.bestScore(i)) {
        localStorage.setItem('ridgeline-best-' + i, String(score));
      }
    } catch {
      // Storage may be unavailable; the score still shows in the debrief.
    }
  }

  wireButtons() {
    document.getElementById('fly-btn').addEventListener('click', () => {
      this.audio.ensure();
      this.audio.click();
      this.beginFlight();
    });
    document.getElementById('back-btn').addEventListener('click', () => {
      this.audio.click();
      this.showMenu();
    });
    document.getElementById('again-btn').addEventListener('click', () => {
      this.audio.click();
      this.startSortie(this.sortieIndex);
    });
    document.getElementById('next-btn').addEventListener('click', () => {
      this.audio.click();
      const next = (this.sortieIndex + 1) % SORTIES.length;
      this.startSortie(next);
    });
    document.getElementById('menu-btn').addEventListener('click', () => {
      this.audio.click();
      this.showMenu();
    });
    document.getElementById('mute-btn').addEventListener('click', () => {
      this.audio.ensure();
      this.audio.setMuted(!this.audio.muted);
      document.getElementById('mute-btn').textContent = this.audio.muted ? 'SOUND OFF' : 'SOUND ON';
    });
    glCanvas.addEventListener('pointerdown', () => this.audio.ensure());
  }

  showMenu() {
    this.phase = 'menu';
    menuEl.classList.remove('hidden');
    briefEl.classList.add('hidden');
    debriefEl.classList.add('hidden');
    this.buildMenu();
  }

  startSortie(i) {
    this.sortieIndex = i;
    this.mission = new Mission(i);
    const s = SORTIES[i];
    this.plane.reset(s.start.x, s.start.y, s.start.z, s.start.heading, s.start.speed);
    this.plane.fuel = s.fuel;
    this.plane.damage = 0;
    this.plane.throttle = 0;
    this.plane.gearDown = true;
    this.plane.flaps = false;
    this.renderer.setLight(s.light);
    this.cameraMode = 'chase';
    this.phase = 'briefing';
    document.getElementById('brief-title').textContent = s.name;
    document.getElementById('brief-text').textContent = s.brief;
    document.getElementById('brief-meta').textContent =
      s.rings.length + ' rings · ' + (Array.isArray(s.landAt) ? s.landAt.length + ' landings' : '1 landing') +
      ' · ' + Math.round(s.fuel) + '% fuel · ' + Math.floor(s.timeLimit / 60) + ':' +
      String(s.timeLimit % 60).padStart(2, '0') + ' on the clock';
    menuEl.classList.add('hidden');
    briefEl.classList.remove('hidden');
    debriefEl.classList.add('hidden');
    this.hud.showHelp(0, 0);
  }

  beginFlight() {
    briefEl.classList.add('hidden');
    this.mission.start();
    this.phase = 'flying';
    this.hud.showMessage(SORTIES[this.sortieIndex].name.toUpperCase(), 2.5, this.clock);
    this.hud.showHelp(9, this.clock);
    this.audio.ensure();
  }

  startShot(name) {
    this.shotName = name;
    this.sortieIndex = SHOTS[name].sortie;
    this.mission = new Mission(this.sortieIndex);
    const s = SORTIES[this.sortieIndex];
    this.plane.reset(s.start.x, s.start.y, s.start.z, s.start.heading, s.start.speed);
    this.plane.fuel = s.fuel;
    stageShot(this, name);
    this.phase = 'flying';
    menuEl.classList.add('hidden');
    briefEl.classList.add('hidden');
    debriefEl.classList.add('hidden');
  }

  showDebrief() {
    this.phase = 'debrief';
    const m = this.mission;
    const title = document.getElementById('debrief-title');
    const text = document.getElementById('debrief-text');
    if (m.phase === 'complete') {
      title.textContent = 'SORTIE COMPLETE';
      this.saveBest(this.sortieIndex, m.score);
      text.textContent =
        'All rings threaded and every landing made. Score ' + m.score +
        ' — best on this sortie is ' + this.bestScore(this.sortieIndex) + '.';
      document.getElementById('next-btn').classList.remove('hidden');
    } else if (m.phase === 'crashed') {
      title.textContent = 'AIRCRAFT DOWN';
      text.textContent =
        'The Kestrel is bent, not broken — the crew will have her flying by morning. ' +
        'Rings ' + m.ringsDone + '/' + m.rings.length + ' · score ' + m.score + '. Fly it again.';
      document.getElementById('next-btn').classList.add('hidden');
    } else {
      title.textContent = 'SORTIE OVER';
      text.textContent = 'Rings ' + m.ringsDone + '/' + m.rings.length + ' · score ' + m.score + '.';
      document.getElementById('next-btn').classList.add('hidden');
    }
    debriefEl.classList.remove('hidden');
  }

  handleEvents(events) {
    for (const e of events) {
      if (e.type === 'ring') {
        this.hud.showMessage('RING ' + e.index + ' OF ' + e.total, 1.6, this.clock);
        this.audio.ring();
      } else if (e.type === 'ringsDone') {
        this.hud.showMessage('ALL RINGS — LAND AT ' + e.landAt.toUpperCase(), 3, this.clock);
      } else if (e.type === 'land') {
        this.audio.touchdown();
        this.hud.showMessage(
          'TOUCHDOWN +' + e.gained + (e.soft ? ' — GREASED IT' : ''), 2.5, this.clock,
        );
      } else if (e.type === 'hard') {
        this.audio.touchdown();
        this.hud.showMessage('HARD LANDING — AIRFRAME ' + Math.round(100 - this.plane.damage) + '%', 2.5, this.clock);
      } else if (e.type === 'crash') {
        this.audio.crash();
        this.hud.showMessage('CRASH — ' + (e.reason || '').toUpperCase(), 3, this.clock);
        this.showDebrief();
      } else if (e.type === 'timeout') {
        this.hud.showMessage('OUT OF TIME', 3, this.clock);
        this.showDebrief();
      } else if (e.type === 'complete') {
        this.hud.showMessage('SORTIE COMPLETE — +' + e.timeBonus + ' TIME BONUS', 3, this.clock);
        this.showDebrief();
      } else if (e.type === 'nextLeg') {
        this.hud.showMessage('NEXT LEG — LAND AT ' + e.landAt.toUpperCase(), 3, this.clock);
      } else if (e.type === 'wrongStrip') {
        this.hud.showMessage('WRONG STRIP — THE MAIL GOES TO ' + e.want.toUpperCase(), 2.5, this.clock);
      } else if (e.type === 'landEarly') {
        this.hud.showMessage('RINGS FIRST — ' + (this.mission.rings.length - this.mission.ringsDone) + ' LEFT', 2.5, this.clock);
      } else if (e.type === 'landOffField') {
        this.hud.showMessage('OFF-FIELD LANDING — THE MAIL IS LATE', 2.5, this.clock);
      }
    }
  }

  loop(now) {
    const dt = clamp((now - this.lastTime) / 1000, 0.001, 0.05);
    this.lastTime = now;
    this.clock += dt;
    this.frame++;

    // Global keys.
    if (this.input.wasPressed('KeyM')) {
      this.audio.ensure();
      this.audio.setMuted(!this.audio.muted);
      document.getElementById('mute-btn').textContent = this.audio.muted ? 'SOUND OFF' : 'SOUND ON';
    }
    if (this.input.wasPressed('KeyC') && this.phase === 'flying') {
      this.cameraMode = this.cameraMode === 'chase' ? 'cockpit' : 'chase';
    }
    if (this.input.wasPressed('KeyP') && (this.phase === 'flying' || this.phase === 'paused')) {
      this.phase = this.phase === 'flying' ? 'paused' : 'flying';
      this.hud.showMessage(this.phase === 'paused' ? 'PAUSED — P TO RESUME' : '', 0.1, this.clock);
    }
    if (this.input.wasPressed('KeyR') && (this.phase === 'flying' || this.phase === 'debrief')) {
      this.startSortie(this.sortieIndex);
    }
    if (this.input.wasPressed('Escape') && this.phase !== 'menu') {
      this.showMenu();
    }

    if (this.phase === 'flying') {
      const stick = this.input.stick();
      const planeInput = {
        pitch: stick.pitch,
        roll: stick.roll,
        throttleDelta: this.input.throttleDelta(dt),
        throttle: null,
        brake: this.input.down('KeyB'),
      };
      if (this.input.wasPressed('KeyF')) planeInput.flaps = !this.plane.flaps;
      if (this.input.wasPressed('KeyG')) planeInput.gear = !this.plane.gearDown;
      if (this.shotName) {
        // Shots hold their staged attitude: no player input.
        planeInput.pitch = 0;
        planeInput.roll = 0;
        planeInput.throttleDelta = 0;
      }
      const result = this.plane.step(planeInput, dt, this.mission.sortie.wind);
      const events = this.mission.update(this.plane, dt);
      if (result) {
        events.push(...this.mission.onTouchdown(result, this.plane));
      }
      this.handleEvents(events);
      if (this.mission.phase === 'crashed' || this.mission.phase === 'complete') {
        if (this.phase === 'flying') this.phase = 'debrief';
      }
      this.audio.update(this.plane.throttle, this.plane.speed, this.plane.onGround);
      // Clouds drift east with the wind.
      for (const cloud of this.clouds) {
        cloud.x += cloud.drift * dt;
        if (cloud.x > 1300) cloud.x = -1300;
      }
    }

    this.renderer.updateCamera(this.plane, this.cameraMode, dt);
    this.renderer.render({
      plane: this.plane,
      rings: this.mission.rings,
      clouds: this.clouds,
      time: this.clock,
    });
    this.hud.draw(
      {
        plane: this.plane,
        sortie: this.mission.sortie,
        rings: this.mission.rings,
        nextRing: this.mission.nextRing,
        nextRingDist: this.mission.nextObjectiveDistance(this.plane),
        landingTarget: this.mission.landingTarget,
        score: this.mission.score,
        timeLeft: this.mission.timeLeft,
        cameraMode: this.cameraMode,
        phase: this.phase,
      },
      this.clock,
    );

    // Shot mode: once the camera has settled, say so for the screenshot
    // script. The frame is then identical on every run.
    if (this.shotName && !this.shotSettled && this.frame >= SHOTS[this.shotName].settleFrames) {
      this.shotSettled = true;
      window.__shotReady = true;
    }

    this.input.endFrame();
    requestAnimationFrame((t) => this.loop(t));
  }
}

const game = new Game();
// Exposed for automated play-tests (and nothing else): the live state.
window.__game = game;
