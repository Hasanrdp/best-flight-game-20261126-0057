// render.js — the WebGL renderer: one small shader pair, a mesh helper,
// camera work and the draw list. Everything is drawn with vertex colours
// and one sun, so the whole game shares a single look.

import { LIGHTS } from './config.js';
import { buildSkyDome, buildSunDisc, buildCloudBlob } from './sky.js';
import { buildTerrain, buildSea } from './terrain.js';
import { buildPlaneMesh, buildPropellerMesh, buildRingMesh } from './plane.js';
import { buildAirfield } from './airfield.js';

const VERT = `
attribute vec3 aPos;
attribute vec3 aNormal;
attribute vec3 aColor;
uniform mat4 uProj;
uniform mat4 uView;
uniform mat4 uModel;
uniform mat3 uNormalMat;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform float uAmbient;
uniform float uEmissive;
uniform float uFogNear;
uniform float uFogFar;
varying vec3 vColor;
varying float vFog;
void main() {
  vec4 world = uModel * vec4(aPos, 1.0);
  vec4 view = uView * world;
  gl_Position = uProj * view;
  vec3 n = normalize(uNormalMat * aNormal);
  float diff = max(dot(n, normalize(uSunDir)), 0.0);
  vec3 lit = aColor * (uAmbient + diff * uSunColor);
  vColor = mix(lit, aColor * 1.25, uEmissive);
  vFog = clamp((-view.z - uFogNear) / (uFogFar - uFogNear), 0.0, 1.0);
}
`;

const FRAG = `
precision mediump float;
uniform vec3 uFogColor;
uniform float uFogAmount;
varying vec3 vColor;
varying float vFog;
void main() {
  vec3 c = mix(vColor, uFogColor, vFog * uFogAmount);
  gl_FragColor = vec4(c, 1.0);
}
`;

function compile(gl, type, src) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, src);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    throw new Error('shader: ' + gl.getShaderInfoLog(shader));
  }
  return shader;
}

// Minimal 4x4 matrix helpers (column-major, as WebGL expects).
export function mat4Identity() {
  return new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
}

export function mat4Multiply(a, b) {
  const out = new Float32Array(16);
  for (let c = 0; c < 4; c++) {
    for (let r = 0; r < 4; r++) {
      let sum = 0;
      for (let k = 0; k < 4; k++) sum += a[k * 4 + r] * b[c * 4 + k];
      out[c * 4 + r] = sum;
    }
  }
  return out;
}

export function mat4Perspective(fovY, aspect, near, far) {
  const f = 1 / Math.tan(fovY / 2);
  const out = new Float32Array(16);
  out[0] = f / aspect;
  out[5] = f;
  out[10] = (far + near) / (near - far);
  out[11] = -1;
  out[14] = (2 * far * near) / (near - far);
  return out;
}

export function mat4LookAt(eye, target, up) {
  const zx = eye[0] - target[0];
  const zy = eye[1] - target[1];
  const zz = eye[2] - target[2];
  let zl = Math.sqrt(zx * zx + zy * zy + zz * zz) || 1;
  const z = [zx / zl, zy / zl, zz / zl];
  const xx = up[1] * z[2] - up[2] * z[1];
  const xy = up[2] * z[0] - up[0] * z[2];
  const xz = up[0] * z[1] - up[1] * z[0];
  zl = Math.sqrt(xx * xx + xy * xy + xz * xz) || 1;
  const x = [xx / zl, xy / zl, xz / zl];
  const y = [
    z[1] * x[2] - z[2] * x[1],
    z[2] * x[0] - z[0] * x[2],
    z[0] * x[1] - z[1] * x[0],
  ];
  const out = new Float32Array(16);
  out[0] = x[0]; out[1] = y[0]; out[2] = z[0]; out[3] = 0;
  out[4] = x[1]; out[5] = y[1]; out[6] = z[1]; out[7] = 0;
  out[8] = x[2]; out[9] = y[2]; out[10] = z[2]; out[11] = 0;
  out[12] = -(x[0] * eye[0] + x[1] * eye[1] + x[2] * eye[2]);
  out[13] = -(y[0] * eye[0] + y[1] * eye[1] + y[2] * eye[2]);
  out[14] = -(z[0] * eye[0] + z[1] * eye[1] + z[2] * eye[2]);
  out[15] = 1;
  return out;
}

export function mat4FromYawPitchRoll(yaw, pitch, roll) {
  // R = Ry(yaw) * Rx(pitch) * Rz(roll), built from the three rotations so
  // the signs are easy to check: Ry turns the nose, Rx lifts it, Rz banks it.
  const cy = Math.cos(yaw);
  const sy = Math.sin(yaw);
  const cp = Math.cos(pitch);
  const sp = Math.sin(pitch);
  const cr = Math.cos(roll);
  const sr = Math.sin(roll);
  const ry = new Float32Array([
    cy, 0, -sy, 0,
    0, 1, 0, 0,
    sy, 0, cy, 0,
    0, 0, 0, 1,
  ]);
  const rx = new Float32Array([
    1, 0, 0, 0,
    0, cp, sp, 0,
    0, -sp, cp, 0,
    0, 0, 0, 1,
  ]);
  const rz = new Float32Array([
    cr, sr, 0, 0,
    -sr, cr, 0, 0,
    0, 0, 1, 0,
    0, 0, 0, 1,
  ]);
  return mat4Multiply(mat4Multiply(ry, rx), rz);
}

export function mat4Translate(m, x, y, z) {
  const out = new Float32Array(m);
  out[12] = m[0] * x + m[4] * y + m[8] * z + m[12];
  out[13] = m[1] * x + m[5] * y + m[9] * z + m[13];
  out[14] = m[2] * x + m[6] * y + m[10] * z + m[14];
  out[15] = m[3] * x + m[7] * y + m[11] * z + m[15];
  return out;
}

export function mat4Scale(m, x, y, z) {
  const out = new Float32Array(m);
  for (let i = 0; i < 4; i++) {
    out[i] = m[i] * x;
    out[4 + i] = m[4 + i] * y;
    out[8 + i] = m[8 + i] * z;
  }
  return out;
}

class Mesh {
  constructor(gl, data) {
    this.count = data.indices.length;
    this.pos = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.pos);
    gl.bufferData(gl.ARRAY_BUFFER, data.positions, gl.STATIC_DRAW);
    this.nor = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.nor);
    gl.bufferData(gl.ARRAY_BUFFER, data.normals, gl.STATIC_DRAW);
    this.col = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.col);
    gl.bufferData(gl.ARRAY_BUFFER, data.colors, gl.STATIC_DRAW);
    this.idx = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.idx);
    const IndexType = data.indices instanceof Uint32Array ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT;
    this.indexType = IndexType;
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, data.indices, gl.STATIC_DRAW);
  }

  draw(gl, program, model) {
    gl.uniformMatrix4fv(program.uModel, false, model);
    const normalMat = new Float32Array([
      model[0], model[1], model[2],
      model[4], model[5], model[6],
      model[8], model[9], model[10],
    ]);
    gl.uniformMatrix3fv(program.uNormalMat, false, normalMat);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.pos);
    gl.vertexAttribPointer(program.aPos, 3, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.nor);
    gl.vertexAttribPointer(program.aNormal, 3, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.col);
    gl.vertexAttribPointer(program.aColor, 3, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.idx);
    gl.drawElements(gl.TRIANGLES, this.count, this.indexType, 0);
  }
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    const gl = canvas.getContext('webgl', { antialias: true, preserveDrawingBuffer: true });
    if (!gl) throw new Error('WebGL is not available in this browser');
    this.gl = gl;
    gl.getExtension('OES_element_index_uint');
    const program = gl.createProgram();
    gl.attachShader(program, compile(gl, gl.VERTEX_SHADER, VERT));
    gl.attachShader(program, compile(gl, gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      throw new Error('program: ' + gl.getProgramInfoLog(program));
    }
    gl.useProgram(program);
    this.program = {
      handle: program,
      aPos: gl.getAttribLocation(program, 'aPos'),
      aNormal: gl.getAttribLocation(program, 'aNormal'),
      aColor: gl.getAttribLocation(program, 'aColor'),
      uProj: gl.getUniformLocation(program, 'uProj'),
      uView: gl.getUniformLocation(program, 'uView'),
      uModel: gl.getUniformLocation(program, 'uModel'),
      uNormalMat: gl.getUniformLocation(program, 'uNormalMat'),
      uSunDir: gl.getUniformLocation(program, 'uSunDir'),
      uSunColor: gl.getUniformLocation(program, 'uSunColor'),
      uAmbient: gl.getUniformLocation(program, 'uAmbient'),
      uEmissive: gl.getUniformLocation(program, 'uEmissive'),
      uFogColor: gl.getUniformLocation(program, 'uFogColor'),
      uFogNear: gl.getUniformLocation(program, 'uFogNear'),
      uFogFar: gl.getUniformLocation(program, 'uFogFar'),
      uFogAmount: gl.getUniformLocation(program, 'uFogAmount'),
    };
    gl.enableVertexAttribArray(this.program.aPos);
    gl.enableVertexAttribArray(this.program.aNormal);
    gl.enableVertexAttribArray(this.program.aColor);
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.BACK);
    this.meshes = {};
    this.lightName = 'dawn';
    this.setLight('dawn');
    this.camera = { eye: [0, 40, 760], target: [0, 10, 600] };
  }

  setLight(name) {
    this.lightName = name;
    const light = LIGHTS[name];
    const gl = this.gl;
    const p = this.program;
    gl.uniform3fv(p.uSunDir, new Float32Array(light.sunDir));
    gl.uniform3fv(p.uSunColor, new Float32Array(light.sunColor));
    gl.uniform1f(p.uAmbient, light.ambient);
    gl.uniform3fv(p.uFogColor, new Float32Array(light.fogColor));
    gl.uniform1f(p.uFogNear, light.fogNear);
    gl.uniform1f(p.uFogFar, light.fogFar);
    gl.uniform1f(p.uFogAmount, 0.85);
    this.skyDome = new Mesh(gl, buildSkyDome(name));
    this.sunDisc = new Mesh(gl, buildSunDisc(name));
  }

  buildWorld() {
    const gl = this.gl;
    this.meshes.terrain = new Mesh(gl, buildTerrain());
    this.meshes.sea = new Mesh(gl, buildSea());
    this.meshes.plane = new Mesh(gl, buildPlaneMesh());
    this.meshes.prop = new Mesh(gl, buildPropellerMesh());
    this.meshes.cloud = new Mesh(gl, buildCloudBlob());
    this.meshes.airfield = new Mesh(gl, buildAirfield());
    this.ringMeshes = {
      next: new Mesh(gl, buildRingMesh(26, 1.1, 40, [1.0, 0.72, 0.15], false)),
      passed: new Mesh(gl, buildRingMesh(26, 1.1, 40, [0.35, 0.85, 0.4], true)),
    };
  }

  resize(width, height) {
    this.canvas.width = width;
    this.canvas.height = height;
    this.gl.viewport(0, 0, width, height);
    this.aspect = width / height;
  }

  // Chase camera: behind and above the plane, eased so it never snaps.
  // Cockpit camera: from the pilot's seat, looking straight ahead.
  updateCamera(plane, mode, dt) {
    const fx = Math.sin(plane.heading);
    const fz = -Math.cos(plane.heading);
    if (mode === 'cockpit') {
      // From the pilot's seat: high enough to see over the nose, so the
      // nose and the wing roots sit at the bottom of frame and the course
      // ahead stays clear.
      const eye = [
        plane.x + fx * 0.2,
        plane.y + 1.05,
        plane.z + fz * 0.2,
      ];
      const target = [
        plane.x + fx * 80,
        plane.y + Math.sin(plane.pitch) * 80 - 2,
        plane.z + fz * 80,
      ];
      this.camera.eye = eye;
      this.camera.target = target;
      return;
    }
    const back = 13;
    const up = 5.0;
    const desired = [
      plane.x - fx * back,
      plane.y + up,
      plane.z - fz * back,
    ];
    const k = Math.min(1, 5 * dt);
    this.camera.eye[0] += (desired[0] - this.camera.eye[0]) * k;
    this.camera.eye[1] += (desired[1] - this.camera.eye[1]) * k;
    this.camera.eye[2] += (desired[2] - this.camera.eye[2]) * k;
    this.camera.target = [
      plane.x + fx * 12,
      plane.y + 0.5,
      plane.z + fz * 12,
    ];
  }

  render(state) {
    const gl = this.gl;
    const p = this.program;
    const light = LIGHTS[this.lightName];
    gl.clearColor(light.fogColor[0], light.fogColor[1], light.fogColor[2], 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const proj = mat4Perspective((62 * Math.PI) / 180, this.aspect || 16 / 9, 0.5, 9000);
    const view = mat4LookAt(this.camera.eye, this.camera.target, [0, 1, 0]);
    gl.uniformMatrix4fv(p.uProj, false, proj);
    gl.uniformMatrix4fv(p.uView, false, view);
    const identity = mat4Identity();

    // Sky dome and sun follow the camera so the horizon never runs out.
    gl.depthMask(false);
    gl.uniform1f(p.uEmissive, 1);
    gl.uniform1f(p.uFogAmount, 0);
    const skyModel = mat4Translate(identity, this.camera.eye[0], 0, this.camera.eye[2]);
    this.skyDome.draw(gl, p, skyModel);
    this.sunDisc.draw(gl, p, identity);
    gl.depthMask(true);
    gl.uniform1f(p.uEmissive, 0);
    gl.uniform1f(p.uFogAmount, 0.85);

    // Sea, terrain, airfield.
    this.meshes.sea.draw(gl, p, identity);
    this.meshes.terrain.draw(gl, p, identity);
    this.meshes.airfield.draw(gl, p, identity);

    // Rings: the next one glows amber, cleared ones sit green.
    gl.uniform1f(p.uEmissive, 0.55);
    for (const ring of state.rings) {
      const mesh = ring.passed ? this.ringMeshes.passed : this.ringMeshes.next;
      let model = mat4Translate(identity, ring.x, ring.y, ring.z);
      model = mat4Multiply(model, mat4FromYawPitchRoll(ring.yaw || 0, 0, 0));
      const pulse = ring.passed ? 1 : 1 + Math.sin(state.time * 3) * 0.03;
      model = mat4Scale(model, pulse, pulse, pulse);
      mesh.draw(gl, p, model);
    }
    gl.uniform1f(p.uEmissive, 0);

    // The plane, banked and pitched, with its propeller spinning. The
    // model faces -Z, so yaw is -heading, pitch is nose-up and roll is
    // negated: a right bank drops the right wing.
    const plane = state.plane;
    let model = mat4Translate(identity, plane.x, plane.y, plane.z);
    model = mat4Multiply(model, mat4FromYawPitchRoll(-plane.heading, plane.pitch, -plane.roll));
    this.meshes.plane.draw(gl, p, model);
    let propModel = mat4Translate(identity, plane.x, plane.y, plane.z);
    propModel = mat4Multiply(propModel, mat4FromYawPitchRoll(-plane.heading, plane.pitch, -plane.roll));
    propModel = mat4Translate(propModel, 0, 0.1, -3.55);
    propModel = mat4Multiply(propModel, mat4FromYawPitchRoll(0, 0, plane.propAngle));
    gl.uniform1f(p.uEmissive, 0.25);
    this.meshes.prop.draw(gl, p, propModel);
    gl.uniform1f(p.uEmissive, 0);

    // Clouds drift with the wind. They are lit mostly by their own glow,
    // so they read as bright cloud, not grey stone.
    gl.uniform1f(p.uEmissive, 0.45);
    for (const cloud of state.clouds) {
      let cm = mat4Translate(identity, cloud.x, cloud.y, cloud.z);
      cm = mat4Scale(cm, cloud.sx, cloud.sy, cloud.sz);
      this.meshes.cloud.draw(gl, p, cm);
    }
    gl.uniform1f(p.uEmissive, 0);
  }
}
