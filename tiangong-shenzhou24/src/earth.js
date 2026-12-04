// 远景：地球（自适应细分球冠网格 + 逐像素着色）、12步大气散射与夜面辉光、光谱星空、银河、太阳
import * as THREE from 'three';
import { R_E } from './mission.js';
import { smoothstep } from './util.js';

const TAU = Math.PI * 2;
const R_ATM = R_E + 120;
const H_ATM = 8.5;
const R_CLOUD = R_E + 8;

function buildCapGeometry(rings = 104, segs = 256, a0 = 0.0005, growth = 1.08, aMax = 1.18) {
  const n = rings * segs + 1;
  const pos = new Float32Array(n * 3);
  pos[0] = 0; pos[1] = 1; pos[2] = 0;
  let p = 3, a = a0;
  for (let i = 0; i < rings; i++) {
    const s = Math.sin(a), c = Math.cos(a);
    for (let j = 0; j < segs; j++) {
      const ph = (j / segs) * TAU;
      pos[p++] = s * Math.cos(ph); pos[p++] = c; pos[p++] = s * Math.sin(ph);
    }
    a = Math.min(a * growth, aMax);
  }
  const idxCount = segs * 3 + (rings - 1) * segs * 6;
  const idx = n <= 65535 ? new Uint16Array(idxCount) : new Uint32Array(idxCount);
  let q = 0;
  for (let j = 0; j < segs; j++) { idx[q++] = 0; idx[q++] = 1 + ((j + 1) % segs); idx[q++] = 1 + j; }
  for (let i = 0; i < rings - 1; i++) {
    const r0 = 1 + i * segs, r1 = r0 + segs;
    for (let j = 0; j < segs; j++) {
      const j1 = (j + 1) % segs;
      const A = r0 + j, B = r0 + j1, C = r1 + j, D = r1 + j1;
      idx[q++] = A; idx[q++] = B; idx[q++] = C;
      idx[q++] = B; idx[q++] = D; idx[q++] = C;
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  return g;
}

const NOISE_GLSL = /* glsl */ `
float hash13(vec3 p){ p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float vnoise(vec3 p){
  vec3 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash13(i), hash13(i + vec3(1,0,0)), f.x), mix(hash13(i + vec3(0,1,0)), hash13(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hash13(i + vec3(0,0,1)), hash13(i + vec3(1,0,1)), f.x), mix(hash13(i + vec3(0,1,1)), hash13(i + vec3(1,1,1)), f.x), f.y), f.z);
}
float fbm3(vec3 p){ return vnoise(p) * 0.5 + vnoise(p * 2.03) * 0.3 + vnoise(p * 4.1) * 0.2; }
`;

const EARTH_VERT = /* glsl */ `
varying vec3 vWorld;
void main(){
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorld = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;

const EARTH_FRAG = /* glsl */ `
uniform sampler2D uDay, uNight, uSpec, uClouds;
uniform mat3 uEcefFromEci;
uniform vec3 uSun, uCam;
uniform float uR, uRc, uCloudAlpha, uHasNight, uHasClouds, uHasSpec, uBaked, uSunI, uNightW;
varying vec3 vWorld;
${NOISE_GLSL}
const float PI = 3.14159265;
vec2 uvOf(vec3 d, vec3 ddx, vec3 ddy, out vec2 gx, out vec2 gy){
  vec2 uv = vec2(atan(-d.z, d.x) / (2.0 * PI) + 0.5, asin(clamp(d.y, -1.0, 1.0)) / PI + 0.5);
  float r2 = max(d.x * d.x + d.z * d.z, 1e-7);
  float inv = 1.0 / (2.0 * PI * r2);
  float yk = 1.0 / (PI * sqrt(max(1.0 - d.y * d.y, 1e-7)));
  gx = vec2((d.z * ddx.x - d.x * ddx.z) * inv, ddx.y * yk);
  gy = vec2((d.z * ddy.x - d.x * ddy.z) * inv, ddy.y * yk);
  return uv;
}
float cloudAt(vec3 d, vec3 ddx, vec3 ddy){
  vec2 gx, gy;
  vec2 uv = uvOf(d, ddx, ddy, gx, gy);
  vec4 c = textureGrad(uClouds, uv, gx, gy);
  return mix(c.r, c.a, uCloudAlpha);
}
void main(){
  vec3 N = normalize(vWorld);
  vec3 d = uEcefFromEci * N;
  vec2 gx, gy;
  vec2 uv = uvOf(d, dFdx(d), dFdy(d), gx, gy);
  vec3 day = textureGrad(uDay, uv, gx, gy).rgb;
  vec3 toCam = uCam - N * uR;
  float dist = length(toCam);
  vec3 V = toCam / dist;
  float ndl = dot(N, uSun);
  float dayF = smoothstep(-0.14, 0.22, ndl);
  vec3 sunCol = mix(vec3(1.0, 0.38, 0.14), vec3(1.0, 0.98, 0.95), smoothstep(-0.06, 0.32, ndl));
  // 昼面影像里烘焙的云：从「高亮度 + 低饱和度」推导云掩码
  float cm = 0.0;
  if (uBaked > 0.5) {
    float lum = dot(day, vec3(0.299, 0.587, 0.114));
    float mx = max(day.r, max(day.g, day.b)), mn = min(day.r, min(day.g, day.b));
    float sat = (mx - mn) / max(mx, 1e-3);
    cm = smoothstep(0.34, 0.72, lum) * (1.0 - smoothstep(0.09, 0.24, sat));
  }
  // 近地多尺度细节噪声（地表与云团纹理锐化，云上柔和叠加立体感）
  float df = (1.0 - smoothstep(140.0, 950.0, dist)) * (1.0 - cm * 0.8);
  float dn = fbm3(d * 720.0), dn2 = fbm3(d * 4400.0);
  vec3 albedo = day * (1.0 + ((dn - 0.5) * 0.38 + (dn2 - 0.5) * 0.28) * df);
  // 水体掩膜
  float water = uHasSpec > 0.5 ? textureGrad(uSpec, uv, gx, gy).r : smoothstep(0.03, -0.02, day.r - day.b);
  // 独立云层（带视差）
  float cl = 0.0, shadow = 0.0;
  if (uHasClouds > 0.5) {
    vec3 w = -V;
    float b = dot(uCam, w);
    float disc = b * b - (dot(uCam, uCam) - uRc * uRc);
    float tc = -b - sqrt(max(disc, 0.0));
    vec3 dc = normalize(uCam + w * max(tc, 0.0));
    vec3 dcl = uEcefFromEci * dc;
    cl = cloudAt(dcl, dFdx(dcl), dFdy(dcl));
    vec3 Ls = uEcefFromEci * uSun;
    vec3 ds = normalize(d + Ls * (0.012));
    shadow = cloudAt(ds, dFdx(ds), dFdy(ds)) * 0.42;
  }
  float cloudTot = max(cl, cm);
  vec3 col = albedo * sunCol * max(ndl, 0.0) * uSunI + albedo * 0.014;
  // 晨昏线金红-暮光散射带
  float term = exp(-pow((ndl + 0.025) * 9.5, 2.0));
  col += vec3(0.95, 0.36, 0.16) * 0.11 * term * (0.45 + 0.55 * cloudTot);
  // 夜面微弱环境光
  col += albedo * vec3(0.018, 0.026, 0.048) * (1.0 - dayF);
  // 海洋镜面高光（云下抑制）
  vec3 Hh = normalize(uSun + V);
  float ndh = max(dot(N, Hh), 0.0);
  col += sunCol * water * (pow(ndh, 140.0) * 1.85 + pow(ndh, 20.0) * 0.16) * dayF * (1.0 - cloudTot);
  // 夜间灯光：减法去底色保留 mip 可见性，按真实夜景贴图宽度补偿距离衰减
  if (uHasNight > 0.5) {
    vec3 nl = max(textureGrad(uNight, uv, gx, gy).rgb - vec3(0.0, 0.0, 0.008), 0.0);
    float nlum = dot(nl, vec3(0.3, 0.6, 0.1));
    nl *= smoothstep(0.0, 0.004, nlum);
    nl *= 0.32 + 0.78 * smoothstep(0.015, 0.30, nlum);
    nl *= 0.74 + 0.54 * vnoise(d * 2400.0);
    float fw = max(length(gx), length(gy)) * uNightW;
    float boost = 1.0 + 0.92 * smoothstep(1.2, 12.0, fw);
    col += nl * boost * (1.0 - smoothstep(-0.22, 0.02, ndl)) * vec3(1.0, 0.78, 0.46) * 1.75 * (1.0 - cloudTot * 0.8);
  }
  col *= 1.0 - shadow * dayF;
  if (uHasClouds > 0.5) {
    vec3 cloudCol = sunCol * (max(ndl, 0.0) * uSunI * 1.08 + 0.03) + vec3(0.01, 0.012, 0.02);
    col = mix(col, cloudCol, clamp(cl * 0.95, 0.0, 1.0));
  } else {
    col += cm * sunCol * max(ndl, 0.0) * uSunI * (0.10 + 0.04 * (dn - 0.5) * df);
  }
  // 临边雾化 + 夜侧微弱高空大气辉光
  float ndv = max(dot(N, V), 0.0);
  float haze = pow(1.0 - ndv, 3.5);
  col = mix(col, vec3(0.30, 0.54, 0.98) * (0.05 + dayF) * uSunI * 0.52, haze * 0.62);
  col += vec3(0.08, 0.34, 0.22) * haze * (1.0 - dayF) * 0.22;
  gl_FragColor = vec4(col, 1.0);
}`;

const ATM_VERT = /* glsl */ `
varying vec3 vWorld;
void main(){
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorld = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;

const ATM_FRAG = /* glsl */ `
uniform vec3 uCam, uSun;
uniform float uR, uRa, uH, uSunI, uBetaK;
varying vec3 vWorld;
const vec3 BETA0 = vec3(5.8e-3, 13.5e-3, 33.1e-3);
const float PI = 3.14159265;
float columnToSun(vec3 p){
  float r = length(p);
  float h = max(r - uR, 0.0);
  float mu = dot(p / r, uSun);
  float rho = exp(-h / uH);
  if (mu >= 0.0) {
    float zen = degrees(acos(clamp(mu, 0.0, 1.0)));
    float am = 1.0 / (mu + 0.15 * pow(93.885 - zen, -1.253));
    return uH * rho * am;
  }
  float hmin = r * sqrt(max(1.0 - mu * mu, 0.0)) - uR;
  if (hmin < 0.0) return 1e9;
  return 583.0 * exp(-hmin / uH);
}
void main(){
  vec3 rd = normalize(vWorld - uCam);
  float b = dot(uCam, rd);
  float c = dot(uCam, uCam) - uR * uR;
  float disc = b * b - c;
  float tGround = 1e9;
  if (disc > 0.0) { float t = -b - sqrt(disc); if (t > 0.0) tGround = t; }
  float tAtm = -b + sqrt(max(b * b - (dot(uCam, uCam) - uRa * uRa), 0.0));
  float tMax = min(tGround, tAtm);
  if (tMax <= 0.0) discard;
  vec3 BETA = BETA0 * uBetaK;
  const int N = 12;
  float dt = tMax / float(N);
  vec3 tau = vec3(0.0), sum = vec3(0.0);
  for (int i = 0; i < N; i++) {
    vec3 p = uCam + rd * (dt * (float(i) + 0.5));
    float rho = exp(-max(length(p) - uR, 0.0) / uH);
    vec3 dtau = BETA * rho * dt;
    vec3 tv = exp(-(tau + 0.5 * dtau));
    vec3 ts = exp(-BETA * min(columnToSun(p), 60.0));
    sum += tv * ts * (1.0 - exp(-dtau));
    tau += dtau;
  }
  float cs = dot(rd, -uSun);
  float phase = 0.75 * (1.0 + cs * cs) * 0.44 + 0.58 * pow(max(cs, 0.0), 10.0) + 0.08;
  vec3 col = sum * uSunI * phase;
  float lum = dot(col, vec3(0.3, 0.5, 0.2));
  col = mix(col, vec3(lum), 0.05) * 1.15;
  // 外边缘微弱夜天光辉光（Airglow）
  float hClosest = length(uCam + rd * max(-b, 0.0)) - uR;
  float airglow = exp(-pow((hClosest - 88.0) / 18.0, 2.0)) * step(tAtm - 1.0, tGround);
  float nightMask = 1.0 - smoothstep(-0.18, 0.14, dot(normalize(vWorld), uSun));
  col += vec3(0.05, 0.28, 0.16) * airglow * nightMask * 0.16;
  gl_FragColor = vec4(col, 1.0);
}`;

const STAR_VERT = /* glsl */ `
attribute float aSize;
attribute vec3 aColor;
uniform float uPx, uFade;
varying vec3 vColor;
void main(){
  vColor = aColor * uFade;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = aSize * uPx;
}`;
const STAR_FRAG = /* glsl */ `
varying vec3 vColor;
void main(){
  float d = length(gl_PointCoord - 0.5);
  float a = smoothstep(0.5, 0.0, d);
  gl_FragColor = vec4(vColor * a * a, 1.0);
}`;

const MW_VERT = /* glsl */ `
varying vec3 vDir;
void main(){
  vDir = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
const MW_FRAG = /* glsl */ `
uniform float uFade;
varying vec3 vDir;
${NOISE_GLSL}
void main(){
  vec3 d = normalize(vDir);
  vec3 gn = normalize(vec3(0.36, 0.52, 0.78));
  float lat = dot(d, gn);
  float band = exp(-lat * lat * 20.0);
  float n = fbm3(d * 5.0) * 0.65 + fbm3(d * 15.0) * 0.35;
  float dust = smoothstep(0.38, 0.72, fbm3(d * 8.0 + 3.7));
  vec3 gc = normalize(cross(gn, vec3(0.0, 1.0, 0.0)));
  float core = exp(-pow(acos(clamp(dot(d, gc), -1.0, 1.0)), 2.0) * 2.6);
  float v = band * (0.22 + 1.25 * n) * (1.0 - 0.62 * dust * band) * (0.45 + 1.3 * core);
  vec3 col = vec3(0.72, 0.80, 1.0) * v * 0.088 + vec3(1.0, 0.82, 0.58) * v * core * 0.052;
  gl_FragColor = vec4(col * uFade, 1.0);
}`;

export function createEarthSystem({ day, night, clouds, spec = null, cloudAlpha = 0, bakedClouds = false, capRings = 104, capSegs = 256, starCount = 5000 }) {
  const scene = new THREE.Scene();
  const Y = new THREE.Vector3(0, 1, 0);

  // ---------- 地球（scene.children[0]） ----------
  const nightW = night && night.image && night.image.width ? night.image.width : 1024;
  const capUniforms = {
    uDay: { value: day }, uNight: { value: night }, uSpec: { value: spec }, uClouds: { value: clouds },
    uEcefFromEci: { value: new THREE.Matrix3() },
    uSun: { value: new THREE.Vector3(1, 0, 0) }, uCam: { value: new THREE.Vector3() },
    uR: { value: R_E }, uRc: { value: R_CLOUD },
    uCloudAlpha: { value: cloudAlpha }, uHasNight: { value: night ? 1 : 0 }, uHasClouds: { value: clouds ? 1 : 0 },
    uHasSpec: { value: spec ? 1 : 0 }, uBaked: { value: bakedClouds ? 1 : 0 },
    uSunI: { value: 1.08 }, uNightW: { value: nightW },
  };
  const capMat = new THREE.ShaderMaterial({ uniforms: capUniforms, vertexShader: EARTH_VERT, fragmentShader: EARTH_FRAG });
  const a0 = capRings < 90 ? 0.0007 : 0.0005;
  const growth = capRings < 90 ? 1.105 : 1.08;
  const cap = new THREE.Mesh(buildCapGeometry(capRings, capSegs, a0, growth, 1.18), capMat);
  cap.scale.setScalar(R_E);
  cap.frustumCulled = false;
  cap.renderOrder = 0;
  scene.add(cap);

  // ---------- 光谱星空 ----------
  const sp = new Float32Array(starCount * 3), ss = new Float32Array(starCount), sc = new Float32Array(starCount * 3);
  let seed = 12345;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  for (let i = 0; i < starCount; i++) {
    const u = rnd() * 2 - 1, ph = rnd() * TAU, s = Math.sqrt(1 - u * u);
    sp[i * 3] = s * Math.cos(ph); sp[i * 3 + 1] = u; sp[i * 3 + 2] = s * Math.sin(ph);
    const m = Math.pow(rnd(), 3.4);
    ss[i] = 1.1 + m * 2.9;
    const temp = rnd();
    const b = 0.35 + m * 2.4;
    if (temp < 0.2) { sc[i * 3] = b * 0.72; sc[i * 3 + 1] = b * 0.84; sc[i * 3 + 2] = b * 1.05; }
    else if (temp < 0.65) { sc[i * 3] = b * 0.96; sc[i * 3 + 1] = b * 0.97; sc[i * 3 + 2] = b; }
    else if (temp < 0.88) { sc[i * 3] = b * 1.02; sc[i * 3 + 1] = b * 0.92; sc[i * 3 + 2] = b * 0.78; }
    else { sc[i * 3] = b * 1.05; sc[i * 3 + 1] = b * 0.78; sc[i * 3 + 2] = b * 0.58; }
  }
  const sg = new THREE.BufferGeometry();
  sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
  sg.setAttribute('aSize', new THREE.BufferAttribute(ss, 1));
  sg.setAttribute('aColor', new THREE.BufferAttribute(sc, 3));
  const starUniforms = { uPx: { value: 1 }, uFade: { value: 1 } };
  const stars = new THREE.Points(sg, new THREE.ShaderMaterial({
    uniforms: starUniforms, vertexShader: STAR_VERT, fragmentShader: STAR_FRAG,
    blending: THREE.AdditiveBlending, depthWrite: false, depthTest: true, transparent: true,
  }));
  stars.scale.setScalar(1.8e6);
  stars.frustumCulled = false;
  stars.renderOrder = 1;
  scene.add(stars);

  const mwUniforms = { uFade: { value: 1 } };
  const mw = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), new THREE.ShaderMaterial({
    uniforms: mwUniforms, vertexShader: MW_VERT, fragmentShader: MW_FRAG, side: THREE.BackSide,
    blending: THREE.AdditiveBlending, depthWrite: false, depthTest: true, transparent: true,
  }));
  mw.scale.setScalar(1.7e6);
  mw.frustumCulled = false;
  mw.renderOrder = 1;
  scene.add(mw);

  // ---------- 太阳 ----------
  const sun = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), new THREE.MeshBasicMaterial({ color: new THREE.Color(60, 56, 46) }));
  sun.scale.setScalar(1.5e6 * Math.tan(0.2666 * Math.PI / 180));
  sun.frustumCulled = false;
  sun.renderOrder = 2;
  scene.add(sun);

  // ---------- 大气 ----------
  const atmUniforms = {
    uCam: { value: new THREE.Vector3() }, uSun: { value: new THREE.Vector3(1, 0, 0) },
    uR: { value: R_E }, uRa: { value: R_ATM }, uH: { value: H_ATM }, uSunI: { value: 1.0 }, uBetaK: { value: 0.5 },
  };
  const atmGeo = new THREE.SphereGeometry(R_ATM, 80, 40);
  const mkAtm = (side) => {
    const m = new THREE.Mesh(atmGeo, new THREE.ShaderMaterial({
      uniforms: atmUniforms, vertexShader: ATM_VERT, fragmentShader: ATM_FRAG, side,
      blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, transparent: true,
    }));
    m.frustumCulled = false;
    m.renderOrder = 3;
    scene.add(m);
    return m;
  };
  const atmInside = mkAtm(THREE.BackSide);
  const atmOutside = mkAtm(THREE.FrontSide);

  // ---------- 轨道线 ----------
  const orbitGroup = new THREE.Group();
  scene.add(orbitGroup);
  const mkLine = (pts, color, opacity = 0.55) => {
    const g = new THREE.BufferGeometry().setFromPoints(pts);
    const l = new THREE.Line(g, new THREE.LineBasicMaterial({ color, transparent: true, opacity, depthWrite: false }));
    l.frustumCulled = false;
    orbitGroup.add(l);
    return l;
  };

  const tmp = new THREE.Vector3();
  return {
    scene, cap, stars, mw, sun, capUniforms, atmUniforms,
    setOrbitLine(name, pts, color, opacity) {
      const old = orbitGroup.getObjectByName(name);
      if (old) { orbitGroup.remove(old); old.geometry.dispose(); }
      const l = mkLine(pts, color, opacity);
      l.name = name;
      return l;
    },
    update(camKm, sunDir, earthAngle, pixelRatio) {
      const d = tmp.copy(camKm).normalize();
      cap.quaternion.setFromUnitVectors(Y, d);
      const c = Math.cos(-earthAngle), s = Math.sin(-earthAngle);
      capUniforms.uEcefFromEci.value.set(c, 0, s, 0, 1, 0, -s, 0, c);
      capUniforms.uCam.value.copy(camKm);
      capUniforms.uSun.value.copy(sunDir);
      atmUniforms.uCam.value.copy(camKm);
      atmUniforms.uSun.value.copy(sunDir);
      stars.position.copy(camKm);
      mw.position.copy(camKm);
      sun.position.copy(camKm).addScaledVector(sunDir, 1.5e6);
      starUniforms.uPx.value = pixelRatio;
      const altKm = camKm.length() - R_E;
      const sunElev = d.dot(sunDir);
      const daySky = smoothstep(-0.12, 0.12, sunElev) * (1 - smoothstep(8, 70, altKm));
      const fade = 1 - 0.985 * daySky;
      starUniforms.uFade.value = fade;
      mwUniforms.uFade.value = fade;
      const inside = camKm.length() < R_ATM;
      atmInside.visible = inside;
      atmOutside.visible = !inside;
    },
  };
}
