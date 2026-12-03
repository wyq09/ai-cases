// 特效：发动机尾焰、粒子（烟雾/蒸汽/火花）、镜头光晕
import * as THREE from 'three';
import { flareTexture, puffTexture } from './textures.js';

const NOISE = /* glsl */ `
float hash13(vec3 p){ p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float vnoise(vec3 p){
  vec3 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash13(i), hash13(i + vec3(1,0,0)), f.x), mix(hash13(i + vec3(0,1,0)), hash13(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hash13(i + vec3(0,0,1)), hash13(i + vec3(1,0,1)), f.x), mix(hash13(i + vec3(0,1,1)), hash13(i + vec3(1,1,1)), f.x), f.y), f.z);
}
float fbm(vec3 p){ return vnoise(p) * 0.55 + vnoise(p * 2.1) * 0.3 + vnoise(p * 4.3) * 0.15; }
`;

// ---------------- 尾焰 ----------------
// 双层锥体：外层为膨胀的半透明包络，内层为高温亮芯；沿轴向观察时补一个亮盘，避免「空心暗圆」
const PLUME_VERT = /* glsl */ `
varying vec2 vUv; varying vec3 vN; varying vec3 vV; varying vec3 vW; varying vec3 vAxis; varying float vDist;
void main(){
  vUv = uv;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vW = wp.xyz;
  vAxis = normalize(mat3(modelMatrix) * vec3(-1.0, 0.0, 0.0));
  vec4 mv = viewMatrix * wp;
  vN = normalize(normalMatrix * normal);
  vV = normalize(-mv.xyz);
  vDist = length(mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;
const PLUME_FRAG = /* glsl */ `
uniform float uTime, uPower, uExpand, uIntensity;
uniform vec3 uColA, uColB, uGroundP, uGroundN;
varying vec2 vUv; varying vec3 vN; varying vec3 vV; varying vec3 vW; varying vec3 vAxis; varying float vDist;
${NOISE}
void main(){
  // 尾焰不穿过地面（打到导流槽后由烟尘粒子接管）
  if (dot(vW - uGroundP, uGroundN) < 0.0) discard;
  float t = vUv.y;
  float n = fbm(vec3(vUv.x * 12.0, t * 8.0 - uTime * 13.0, uTime * 1.7));
  float n2 = fbm(vec3(vUv.x * 26.0 + 3.0, t * 20.0 - uTime * 24.0, 1.7));
  // 真空膨胀后尾焰更快耗散
  float fade = pow(max(1.0 - t, 0.0), 1.25 + 1.3 * uExpand);
  float diamonds = 1.0 + 0.6 * (1.0 - uExpand) * sin(t * 44.0 - uTime * 5.0) * exp(-t * 3.2);
  float edge = 0.3 + 0.7 * pow(abs(dot(normalize(vN), normalize(vV))), 1.5);
  // 从喷口后方顺着喷流看进去：给一个亮芯
  float into = max(-dot(normalize(vW - cameraPosition), normalize(vAxis)), 0.0);
  float core = pow(into, 6.0);
  // 相机钻进尾焰时淡出，避免整屏发白
  float nearFade = smoothstep(1.5, 16.0, vDist);
  float a = fade * (0.5 + 0.85 * n) * diamonds * (edge + 0.9 * core) * uPower * nearFade;
  vec3 col = mix(uColA, uColB, pow(fade, 2.0) * (0.55 + 0.45 * n2));
  gl_FragColor = vec4(col * a * uIntensity, 1.0);
}`;

function plumeLayer({ length, r0, r1, colA, colB, intensity }) {
  const pts = [];
  const N = 28;
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const r = r0 + (r1 - r0) * Math.pow(t, 0.62) * (1 - 0.12 * t);
    pts.push(new THREE.Vector2(Math.max(r, 0.02), t * length));
  }
  const geo = new THREE.LatheGeometry(pts, 28);
  geo.rotateZ(-Math.PI / 2);
  geo.rotateY(Math.PI);
  const uniforms = {
    uTime: { value: 0 }, uPower: { value: 0 }, uExpand: { value: 0 }, uIntensity: { value: intensity },
    uColA: { value: new THREE.Color(...colA) }, uColB: { value: new THREE.Color(...colB) },
    uGroundP: { value: new THREE.Vector3(0, -1e9, 0) }, uGroundN: { value: new THREE.Vector3(0, 1, 0) },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms, vertexShader: PLUME_VERT, fragmentShader: PLUME_FRAG,
    blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, transparent: true,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 5;
  return { mesh, uniforms, intensity };
}

export function createPlume({ length = 30, r0 = 1.0, r1 = 2.4, colA = [1.0, 0.42, 0.1], colB = [1.0, 0.93, 0.75], intensity = 2.6, core = true } = {}) {
  const group = new THREE.Group();
  const outer = plumeLayer({ length, r0, r1, colA, colB, intensity });
  group.add(outer.mesh);
  const layers = [outer];
  if (core) {
    const ca = colA.map((c, i) => c * 0.3 + colB[i] * 0.7);
    const inner = plumeLayer({ length: length * 0.6, r0: r0 * 0.5, r1: r1 * 0.38, colA: ca, colB: [1, 1, 1], intensity: intensity * 1.55 });
    group.add(inner.mesh);
    layers.push(inner);
  }
  return {
    mesh: group, uniforms: outer.uniforms,
    // power: 推力 0..1；expand: 0（海平面）→ 1（真空）
    set(power, expand, time) {
      for (const l of layers) {
        l.uniforms.uPower.value = power;
        l.uniforms.uExpand.value = expand;
        l.uniforms.uTime.value = time;
        l.uniforms.uIntensity.value = l.intensity * (1 - 0.62 * expand);
      }
      group.visible = power > 0.01;
      group.scale.set(1 + expand * 1.25, 1 + expand * 2.4, 1 + expand * 2.4);
    },
    setGround(p, n) { for (const l of layers) { l.uniforms.uGroundP.value.copy(p); l.uniforms.uGroundN.value.copy(n); } },
  };
}

// ---------------- 粒子 ----------------
const P_VERT = /* glsl */ `
attribute vec3 aPos;
attribute vec4 aData; // size, rot, alpha, heat
varying vec2 vUv; varying vec2 vAH;
void main(){
  vec4 mv = modelViewMatrix * vec4(aPos, 1.0);
  float c = cos(aData.y), s = sin(aData.y);
  vec2 q = position.xy;
  mv.xy += vec2(q.x * c - q.y * s, q.x * s + q.y * c) * aData.x;
  gl_Position = projectionMatrix * mv;
  vUv = position.xy + 0.5;
  vAH = aData.zw;
}`;
const P_FRAG = /* glsl */ `
uniform sampler2D uTex;
uniform vec3 uSmoke, uFire;
uniform float uLight;
varying vec2 vUv; varying vec2 vAH;
void main(){
  vec4 t = texture2D(uTex, vUv);
  float a = t.a * vAH.x;
  if (a < 0.003) discard;
  vec3 smoke = uSmoke * t.rgb * uLight;
  vec3 fire = uFire * (0.55 + 0.45 * t.rgb);
  vec3 col = mix(smoke, fire, vAH.y);
  gl_FragColor = vec4(col * a, a * (1.0 - vAH.y * 0.9));
}`;

export class Particles {
  constructor(max = 4000) {
    this.max = max;
    this.count = 0;
    const f = (n) => new Float32Array(max * n);
    this.pos = f(3); this.vel = f(3);
    this.age = f(1); this.life = f(1);
    this.s0 = f(1); this.s1 = f(1);
    this.rot = f(1); this.rotV = f(1);
    this.heat = f(1); this.heatDecay = f(1);
    this.alpha = f(1); this.drag = f(1); this.buoy = f(1);
    this.seed = f(1);
    const geo = new THREE.InstancedBufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0]), 3));
    geo.setIndex([0, 1, 2, 0, 2, 3]);
    this.aPos = new THREE.InstancedBufferAttribute(f(3), 3);
    this.aData = new THREE.InstancedBufferAttribute(f(4), 4);
    this.aPos.setUsage(THREE.DynamicDrawUsage);
    this.aData.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('aPos', this.aPos);
    geo.setAttribute('aData', this.aData);
    geo.instanceCount = 0;
    this.uniforms = {
      uTex: { value: puffTexture() },
      uSmoke: { value: new THREE.Color(0.92, 0.9, 0.88) },
      uFire: { value: new THREE.Color(3.2, 1.5, 0.45) },
      uLight: { value: 1 },
    };
    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms, vertexShader: P_VERT, fragmentShader: P_FRAG,
      transparent: true, depthWrite: false,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
    });
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 6;
    this.geo = geo;
    this.order = new Uint32Array(max);
    this.depth = new Float32Array(max);
  }
  emit(o) {
    if (this.count >= this.max) return;
    const i = this.count++;
    this.pos[i * 3] = o.x; this.pos[i * 3 + 1] = o.y; this.pos[i * 3 + 2] = o.z;
    this.vel[i * 3] = o.vx || 0; this.vel[i * 3 + 1] = o.vy || 0; this.vel[i * 3 + 2] = o.vz || 0;
    this.age[i] = 0; this.life[i] = o.life || 4;
    this.s0[i] = o.s0 || 2; this.s1[i] = o.s1 || 10;
    this.rot[i] = Math.random() * 6.28; this.rotV[i] = (Math.random() - 0.5) * (o.spin ?? 0.6);
    this.heat[i] = o.heat || 0; this.heatDecay[i] = o.heatDecay ?? 1.2;
    this.alpha[i] = o.alpha ?? 0.5; this.drag[i] = o.drag ?? 0.6; this.buoy[i] = o.buoy ?? 0;
    this.seed[i] = Math.random();
  }
  update(dt, camPos, camDir) {
    const { pos, vel, age, life } = this;
    let n = this.count;
    for (let i = 0; i < n;) {
      age[i] += dt;
      if (age[i] >= life[i]) {
        n--;
        if (i !== n) {
          for (let k = 0; k < 3; k++) { pos[i * 3 + k] = pos[n * 3 + k]; vel[i * 3 + k] = vel[n * 3 + k]; }
          age[i] = age[n]; life[i] = life[n]; this.s0[i] = this.s0[n]; this.s1[i] = this.s1[n];
          this.rot[i] = this.rot[n]; this.rotV[i] = this.rotV[n]; this.heat[i] = this.heat[n]; this.heatDecay[i] = this.heatDecay[n];
          this.alpha[i] = this.alpha[n]; this.drag[i] = this.drag[n]; this.buoy[i] = this.buoy[n]; this.seed[i] = this.seed[n];
        }
        continue;
      }
      const k = Math.exp(-this.drag[i] * dt);
      vel[i * 3] *= k; vel[i * 3 + 1] = vel[i * 3 + 1] * k + this.buoy[i] * dt; vel[i * 3 + 2] *= k;
      pos[i * 3] += vel[i * 3] * dt; pos[i * 3 + 1] += vel[i * 3 + 1] * dt; pos[i * 3 + 2] += vel[i * 3 + 2] * dt;
      this.rot[i] += this.rotV[i] * dt;
      this.heat[i] = Math.max(0, this.heat[i] - this.heatDecay[i] * dt);
      i++;
    }
    this.count = n;
    // 按视深排序（远 → 近）
    const order = this.order, depth = this.depth;
    for (let i = 0; i < n; i++) {
      order[i] = i;
      depth[i] = (pos[i * 3] - camPos.x) * camDir.x + (pos[i * 3 + 1] - camPos.y) * camDir.y + (pos[i * 3 + 2] - camPos.z) * camDir.z;
    }
    const idx = Array.prototype.slice.call(order.subarray(0, n));
    idx.sort((a, b) => depth[b] - depth[a]);
    const ap = this.aPos.array, ad = this.aData.array;
    for (let j = 0; j < n; j++) {
      const i = idx[j];
      const t = age[i] / life[i];
      ap[j * 3] = pos[i * 3]; ap[j * 3 + 1] = pos[i * 3 + 1]; ap[j * 3 + 2] = pos[i * 3 + 2];
      const size = this.s0[i] + (this.s1[i] - this.s0[i]) * Math.pow(t, 0.55);
      const fadeIn = Math.min(1, t * 8);
      const fadeOut = Math.pow(1 - t, 1.4);
      ad[j * 4] = size; ad[j * 4 + 1] = this.rot[i]; ad[j * 4 + 2] = this.alpha[i] * fadeIn * fadeOut; ad[j * 4 + 3] = this.heat[i];
    }
    this.aPos.needsUpdate = true;
    this.aData.needsUpdate = true;
    this.geo.instanceCount = n;
  }
  clear() { this.count = 0; this.geo.instanceCount = 0; }
}

// ---------------- 镜头光晕 ----------------
export function createLensFlare() {
  const scene = new THREE.Scene();
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const texGlow = flareTexture('glow');
  const texRing = flareTexture('ring');
  const texHex = flareTexture('hex');
  const texDot = flareTexture('dot');
  const texStreak = flareTexture('streak');
  const mk = (tex, size, color, k, along = 1) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({
      map: tex, color, blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false, transparent: true,
    }));
    m.userData = { size, k, along };
    m.renderOrder = 10;
    scene.add(m);
    return m;
  };
  const items = [
    mk(texGlow, 0.55, new THREE.Color(1.0, 0.92, 0.8), 1),
    mk(texStreak, 1.5, new THREE.Color(0.9, 0.85, 0.75), 1),
    mk(texRing, 0.22, new THREE.Color(0.35, 0.5, 0.9), 0.62),
    mk(texHex, 0.1, new THREE.Color(0.9, 0.6, 0.3), 0.36),
    mk(texDot, 0.05, new THREE.Color(0.5, 0.8, 0.6), 0.16),
    mk(texRing, 0.34, new THREE.Color(0.6, 0.45, 0.8), -0.28),
    mk(texDot, 0.09, new THREE.Color(0.9, 0.7, 0.4), -0.55),
    mk(texHex, 0.16, new THREE.Color(0.4, 0.6, 0.9), -0.8),
  ];
  return {
    scene, cam,
    // sunNdc: 太阳在屏幕上的 NDC 坐标；vis: 0..1 可见度
    update(sunNdc, vis) {
      const aspect = window.innerWidth / window.innerHeight;
      for (const m of items) {
        const { size, k } = m.userData;
        m.visible = vis > 0.01;
        const x = sunNdc.x * k, y = sunNdc.y * k;
        m.position.set(x, y, 0);
        m.scale.set(size * (m.userData.along ? 1 : 1), size, 1);
        if (m.material.map === texStreak) m.scale.set(size * aspect * 0.5, size * 0.35, 1);
        m.material.opacity = vis * (k === 1 ? 0.9 : 0.55);
      }
    },
  };
}
