// 神舟二十四号 · 天宫空间站交会对接 —— 主程序
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import {
  createMission, R_E, SITE, STACK_OFFSET,
  T_IGNITION, T_LIFTOFF, T_BOOSTER, T_CORE, T_MECO, T_SEP,
  llUnit, rotY,
} from './mission.js';
import { clamp, smoothstep, smootherstep, quat as qm, v3 } from './util.js';
import { createMaterials } from './mats.js';
import { createRocket } from './rocket.js';
import { createShenzhou } from './shenzhou.js';
import { createStation } from './station.js';
import { createLaunchSite } from './launchsite.js';
import { createEarthSystem } from './earth.js';
import { createPlume, Particles, createLensFlare } from './fx.js';
import { createHud } from './hud.js';
import { createDirector } from './cameras.js';
import { createAudio } from './audio.js';
import { proceduralEarthTexture, proceduralNightTexture, proceduralCloudTexture } from './textures.js';

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const setLoading = (s) => { const el = $('loading'); if (el) el.textContent = s; };
const fail = (e) => { $('err').textContent = '初始化失败：' + (e && e.stack ? e.stack : e); console.error(e); };

const GRADE = {
  uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uVig: { value: 0.42 }, uCA: { value: 0.003 } },
  vertexShader: /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse; uniform float uTime, uVig, uCA; varying vec2 vUv;
    void main(){
      vec2 c = vUv - 0.5;
      float r2 = dot(c, c);
      vec2 off = c * r2 * uCA;
      vec3 col = vec3(texture2D(tDiffuse, vUv + off).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv - off).b);
      col *= 1.0 - uVig * smoothstep(0.14, 0.92, r2 * 1.9);
      float n = fract(sin(dot(gl_FragCoord.xy + mod(uTime, 7.0) * 61.7, vec2(12.9898, 78.233))) * 43758.5453);
      col += (n - 0.5) * 0.010;
      gl_FragColor = vec4(col, 1.0);
    }`,
};

async function loadImage(src) {
  const im = new Image();
  im.decoding = 'async';
  im.src = src;
  if (typeof im.decode === 'function') {
    await im.decode();
    return im;
  }
  return new Promise((res, rej) => {
    im.onload = () => res(im);
    im.onerror = () => rej(new Error('image load failed'));
  });
}

function downscale(img, max) {
  const k = max / img.width;
  const c = document.createElement('canvas');
  c.width = max; c.height = Math.round(img.height * k);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return c;
}

async function boot() {
  const tBoot0 = performance.now();
  const isMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) || window.innerWidth <= 860;
  const calcBasePR = (w, h) => {
    const dpr = window.devicePixelRatio || 1;
    let pr = Math.min(dpr, isMobile ? 1.35 : 1.5);
    if (isMobile && w > 0 && h > 0) pr = Math.min(pr, Math.sqrt(1.35e6 / (w * h)));
    return clamp(pr, 0.75, 1.5);
  };

  setLoading('初始化渲染器…');
  const canvas = $('gl');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
  let basePR = calcBasePR(window.innerWidth, window.innerHeight);
  let dynScale = 1.0;
  renderer.setPixelRatio(basePR);
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.info.autoReset = false;

  // ---------- 贴图资源（离主线程异步解码） ----------
  setLoading('加载地球影像…');
  const tDec0 = performance.now();
  const A = window.__ASSETS || {};
  const maxTex = renderer.capabilities.maxTextureSize;
  const maxAniso = Math.min(isMobile ? 4 : 8, renderer.capabilities.getMaxAnisotropy());
  const mkTex = (img, srgb) => {
    let src = img;
    if (img.width > Math.min(maxTex, 8192)) src = downscale(img, Math.min(maxTex, 8192));
    const t = new THREE.Texture(src);
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.ClampToEdgeWrapping;
    t.anisotropy = maxAniso;
    t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
    t.needsUpdate = true;
    return t;
  };
  const tryLoad = async (key) => { if (!A[key]) return null; try { return await loadImage(A[key]); } catch (e) { console.warn(key, e.message); return null; } };
  const [dayImg, nightImg, specImg, cloudImg] = await Promise.all([tryLoad('day'), tryLoad('night'), tryLoad('spec'), tryLoad('clouds')]);
  const dayTex = mkTex(dayImg || proceduralEarthTexture(), true);
  const nightTex = nightImg ? mkTex(nightImg, true) : mkTex(proceduralNightTexture(), true);
  const specTex = specImg ? mkTex(specImg, false) : null;
  const cloudTex = cloudImg ? mkTex(cloudImg, true) : (dayImg ? null : mkTex(proceduralCloudTexture(), true));
  const cloudAlpha = cloudImg ? 1 : 0;
  const tDec1 = performance.now();

  // 发射场地表底色：取昼面影像在酒泉附近的平均色，保证与远景地球无缝衔接
  let siteBase = [176, 150, 112];
  {
    const im = dayTex.image;
    const c = document.createElement('canvas'); c.width = 32; c.height = 32;
    const g = c.getContext('2d', { willReadFrequently: true });
    const u = SITE.lon / (2 * Math.PI) + 0.5, v = SITE.lat / Math.PI + 0.5;
    const sx = Math.max(0, u * im.width - 14), sy = Math.max(0, (1 - v) * im.height - 14);
    g.drawImage(im, sx, sy, 28, 28, 0, 0, 32, 32);
    const d = g.getImageData(0, 0, 32, 32).data;
    let r = 0, gg = 0, b = 0;
    for (let i = 0; i < d.length; i += 4) { r += d[i]; gg += d[i + 1]; b += d[i + 2]; }
    const n = d.length / 4;
    siteBase = [r / n, gg / n, b / n].map((x) => Math.round(x));
  }
  const mapImage = dayTex.image;

  // ---------- 任务模型 ----------
  setLoading('解算轨道与交会轨迹…');
  const mission = createMission();
  const T = mission.times;
  const tMis1 = performance.now();

  // ---------- 远景 ----------
  const earth = createEarthSystem({
    day: dayTex, night: nightTex, clouds: cloudTex, spec: specTex,
    cloudAlpha, bakedClouds: !cloudTex && !!dayImg,
    capRings: isMobile ? 76 : 104,
    capSegs: isMobile ? 192 : 256,
    starCount: isMobile ? 3200 : 5000,
  });
  const farCam = new THREE.PerspectiveCamera(45, window.innerWidth / Math.max(1, window.innerHeight), 0.02, 4e6);
  const toV3 = (p) => new THREE.Vector3(p[0], p[1], p[2]);
  const stationLine = earth.setOrbitLine('station', mission.orbitPath('station').map(toV3), 0x4dff9a, 0.32);
  const chaserLine = earth.setOrbitLine('chaser', mission.orbitPath('chaser').map(toV3), 0xffb347, 0.45);

  // ---------- 近景 ----------
  setLoading('构建航天器模型…');
  const near = new THREE.Scene();
  const nearCam = new THREE.PerspectiveCamera(45, window.innerWidth / Math.max(1, window.innerHeight), 0.3, 6e6);
  const mat = createMaterials();
  const sunLight = new THREE.DirectionalLight(0xfff3e2, 3.4);
  sunLight.castShadow = true;
  const smSize = isMobile ? 1024 : 1536;
  sunLight.shadow.mapSize.set(smSize, smSize);
  sunLight.shadow.bias = -0.0005;
  sunLight.shadow.normalBias = 0.04;
  near.add(sunLight, sunLight.target);
  const earthLight = new THREE.DirectionalLight(0x8fb6ff, 0.6);
  near.add(earthLight, earthLight.target);
  const hemi = new THREE.HemisphereLight(0x02030a, 0x2a4a7a, 0.4);
  near.add(hemi);
  const flameLight = new THREE.PointLight(0xffa24a, 0, 1200, 1.7);
  near.add(flameLight);

  // 环境反射（下方为地球反照，上方为太空）
  {
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envScene = new THREE.Scene();
    envScene.add(new THREE.Mesh(new THREE.SphereGeometry(1, 24, 12), new THREE.ShaderMaterial({
      side: THREE.BackSide,
      vertexShader: 'varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: 'varying vec3 vDir; void main(){ float d = normalize(vDir).y; vec3 earthc = mix(vec3(0.62,0.78,1.0), vec3(0.10,0.22,0.46), smoothstep(-0.1,-0.9,d)); vec3 col = mix(vec3(0.012,0.014,0.022), earthc, smoothstep(0.08,-0.22,d)); gl_FragColor = vec4(col,1.0); }',
    })));
    near.environment = pmrem.fromScene(envScene, 0.03).texture;
    near.environmentIntensity = 0.55;
    pmrem.dispose();
  }

  const root = new THREE.Group();
  near.add(root);
  const rocket = createRocket(mat);
  for (const k of Object.keys(rocket.parts)) root.add(rocket.parts[k]);
  const plumeGroup = new THREE.Group();
  root.add(plumeGroup);
  const plumeCore = createPlume({ length: 48, r0: 1.55, r1: 3.6, intensity: 1.9 });
  plumeGroup.add(plumeCore.mesh);
  const plumeBoosters = rocket.nozzles.boosters.map((p) => {
    const pl = createPlume({ length: 34, r0: 0.8, r1: 2.0, intensity: 1.6 });
    pl.mesh.position.set(...p);
    plumeGroup.add(pl.mesh);
    return pl;
  });
  const plumeStage2 = createPlume({ length: 30, r0: 0.95, r1: 4.8, colA: [0.45, 0.62, 1.0], colB: [1.0, 1.0, 1.0], intensity: 1.5 });
  plumeStage2.mesh.position.set(...rocket.nozzles.stage2);
  plumeGroup.add(plumeStage2.mesh);
  const shenzhou = createShenzhou(mat);
  root.add(shenzhou.group);
  const plumeSZ = createPlume({ length: 6, r0: 0.85, r1: 2.0, colA: [0.5, 0.65, 1.0], colB: [1.0, 1.0, 1.0], intensity: 1.6 });
  shenzhou.group.add(plumeSZ.mesh);
  const station = createStation(mat);
  root.add(station.group);
  const site = createLaunchSite(mat, siteBase);
  root.add(site.group);
  const particles = new Particles(isMobile ? 1400 : 3000);
  site.group.add(particles.mesh);
  const allPlumes = [plumeCore, ...plumeBoosters, plumeStage2, plumeSZ];
  const siteUp = new THREE.Vector3(), groundP = new THREE.Vector3();

  // ---------- 合成器（半分辨率 Bloom 兼顾璀璨辉光与 3x 提速） ----------
  const w0 = window.innerWidth, h0 = window.innerHeight;
  const maxSamples = renderer.capabilities.maxSamples || 0;
  const samples = Math.min(isMobile ? 2 : 4, maxSamples);
  const rt = new THREE.WebGLRenderTarget(Math.round(w0 * basePR), Math.round(h0 * basePR), { type: THREE.HalfFloatType, samples });
  const composer = new EffectComposer(renderer, rt);
  const passFar = new RenderPass(earth.scene, farCam);
  const passNear = new RenderPass(near, nearCam);
  passNear.clear = false;
  passNear.clearDepth = true;
  const bloom = new UnrealBloomPass(new THREE.Vector2(Math.max(1, Math.floor(w0 / 2)), Math.max(1, Math.floor(h0 / 2))), 0.40, 0.46, 1.05);
  const grade = new ShaderPass(GRADE);
  composer.addPass(passFar);
  composer.addPass(passNear);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  composer.addPass(grade);
  const flare = createLensFlare();
  const tScene1 = performance.now();

  // ---------- HUD / 机位 / 声音 ----------
  const director = createDirector(mission);
  const audio = createAudio();
  const sim = { t: -30, playing: false, speedMode: 'auto', speed: 1, started: false, time: 0, shake: 0, sepPulse: 0, noDynScale: false };

  const seekTo = (t) => {
    sim.t = clamp(t, -30, T.tEnd);
    sim.speed = sim.speedMode === 'auto' ? autoSpeed(sim.t) : Number(sim.speedMode);
    particles.clear();
    director.snap();
    hud?.hideBanner();
  };
  const hud = createHud(mission, mapImage, {
    onSeek: (t) => {
      seekTo(t);
    },
  });

  const F = {
    st: null,
    rocketPos: new THREE.Vector3(), rocketQuat: new THREE.Quaternion(), chaserQuat: new THREE.Quaternion(),
    stationPos: new THREE.Vector3(), stationQuat: new THREE.Quaternion(),
    sitePos: new THREE.Vector3(), siteQuat: new THREE.Quaternion(),
    R: new THREE.Vector3(), V: new THREE.Vector3(), N: new THREE.Vector3(), Xb: new THREE.Vector3(),
  };
  const sunDir = toV3(mission.sunDir);
  const siteEcef = llUnit(SITE.lat, SITE.lon);
  const qENU = (() => {
    const c = Math.cos(SITE.lat), s = Math.sin(SITE.lat), cl = Math.cos(SITE.lon), sl = Math.sin(SITE.lon);
    const east = [-sl, 0, -cl], up = siteEcef, south = [s * cl, -c, -s * sl];
    return qm.fromBasis(east, up, south);
  })();
  const tmpV = new THREE.Vector3(), tmpV2 = new THREE.Vector3(), tmpV3 = new THREE.Vector3(), tmpQ = new THREE.Quaternion();
  const qY = new THREE.Quaternion(), Yaxis = new THREE.Vector3(0, 1, 0);
  const chaserKm = new THREE.Vector3();
  let acc1 = 0, acc2 = 0, acc3 = 0, acc4 = 0, lastPhase = -1, camKm = new THREE.Vector3(), nozzleNear = new THREE.Vector3();
  const acc = { get a1() { return acc1; }, get a2() { return acc2; }, get a3() { return acc3; } };

  function autoSpeed(t) {
    if (t < 30) return 1;
    if (t < 120) return 2;
    if (t < 200) return 2.5;
    if (t < 580) return 8;
    if (t < 640) return 2;
    if (t < 790) return 3;
    if (t < T.tA - 70) return 120;
    if (t < T.tA + 70) return 4;
    if (t < T.tB - 900) return 250;
    if (t < T.tB - 40) return 40;
    if (t < T.tB + 60) return 4;
    if (t < T.tApp) return 14;
    if (t < T.tContact) {
      const r = mission.stateAt(t).tele.range;
      return r > 60 ? 32 : r > 12 ? 12 : r > 3 ? 5 : 1.6;
    }
    if (t < T.tRetract0) return 2;
    if (t < T.tCrew1) return 6;
    return 1;
  }

  // ---------- 每帧：摆放物体 ----------
  function place(st) {
    F.st = st;
    F.chaserQuat.set(st.chaser.quat[0], st.chaser.quat[1], st.chaser.quat[2], st.chaser.quat[3]);
    F.R.set(...st.chaser.R); F.V.set(...st.chaser.V); F.N.set(...st.chaser.N);
    const Xb = F.Xb.set(1, 0, 0).applyQuaternion(F.chaserQuat);
    F.rocketPos.copy(Xb).multiplyScalar(-STACK_OFFSET);
    F.rocketQuat.copy(F.chaserQuat);
    const P = st.chaser.pos;
    chaserKm.set(P[0], P[1], P[2]);
    // 火箭部件
    const deb = mission.debrisAt(st.t);
    for (const d of deb) {
      const part = rocket.parts[d.id];
      if (!part) continue;
      if (st.t < d.tSep) {
        const a = d.asm || d.offset;
        part.visible = true;
        part.scale.setScalar(1);
        part.position.set(a[0] + STACK_OFFSET, a[1], a[2]).applyQuaternion(F.rocketQuat).add(F.rocketPos);
        part.quaternion.copy(F.rocketQuat);
      } else {
        part.visible = d.visible;
        if (!d.visible) continue;
        part.position.set((d.pos[0] - P[0]) * 1000, (d.pos[1] - P[1]) * 1000, (d.pos[2] - P[2]) * 1000);
        part.quaternion.set(d.quat[0], d.quat[1], d.quat[2], d.quat[3]);
        part.scale.setScalar(0.25 + 0.75 * d.fade);
      }
    }
    // 尾焰
    const alt = st.tele.alt;
    const expand = clamp(1 - Math.exp(-alt / 13), 0, 1);
    const tt = sim.time;
    const th = st.thrust;
    plumeGroup.position.copy(F.rocketPos);
    plumeGroup.quaternion.copy(F.rocketQuat);
    siteUp.set(0, 1, 0).applyQuaternion(F.siteQuat);
    groundP.copy(F.sitePos).addScaledVector(siteUp, -3);
    for (const pl of allPlumes) pl.setGround(groundP, siteUp);
    plumeCore.set(st.t >= T_LIFTOFF && st.t < T_CORE ? th : 0, expand, tt);
    for (const b of plumeBoosters) b.set(st.t >= T_LIFTOFF && st.t < T_BOOSTER ? th : 0, expand, tt + 3.1);
    plumeStage2.set(st.t >= T_CORE && st.t < T_MECO ? th : 0, clamp(expand * 0.85 + 0.25, 0, 1), tt + 1.7);

    // 飞船 + RCS 冷气姿控脉冲
    shenzhou.group.quaternion.copy(F.chaserQuat);
    shenzhou.setSolar(st.solar);
    shenzhou.setRing(st.ringExt);
    const burnA = st.t > T.tA - 1 && st.t < T.tA + 48 ? smoothstep(T.tA - 1, T.tA + 3, st.t) * (1 - smoothstep(T.tA + 40, T.tA + 48, st.t)) : 0;
    const burnB = st.t > T.tB - 1 && st.t < T.tB + 48 ? smoothstep(T.tB - 1, T.tB + 3, st.t) * (1 - smoothstep(T.tB + 40, T.tB + 48, st.t)) : 0;
    plumeSZ.set(Math.max(burnA, burnB), 1, tt);
    if (st.t >= T.tB - 900 && st.t <= T.tB - 150) {
      const p = Math.pow(Math.max(0, Math.sin(st.t * 0.45 + tt * 1.2)), 8);
      shenzhou.setRcs(p * 0.72, 'slew', tt);
    } else if (st.t >= T.tB + 50 && st.t < T.tContact - 40) {
      const p = Math.pow(Math.max(0, Math.sin(st.t * 0.75 + tt * 1.6)), 10);
      shenzhou.setRcs(p * 0.65, 'brake', tt);
    } else {
      shenzhou.setRcs(0, 'off', tt);
    }

    // 空间站
    const sd = v3.dist(st.station.pos, P);
    station.group.visible = sd < 600;
    F.stationPos.set((st.station.pos[0] - P[0]) * 1000, (st.station.pos[1] - P[1]) * 1000, (st.station.pos[2] - P[2]) * 1000);
    F.stationQuat.set(st.station.quat[0], st.station.quat[1], st.station.quat[2], st.station.quat[3]);
    station.group.position.copy(F.stationPos);
    station.group.quaternion.copy(F.stationQuat);
    tmpQ.copy(F.stationQuat).invert();
    station.updateWings(tmpV2.copy(sunDir).applyQuaternion(tmpQ));
    station.setPortRing(st.stRingExt);
    const hk = smootherstep(T.tHatch0, T.tHatch1, st.t);
    station.setHatch(hk);
    station.setGlow(hk);
    if (station.group.visible) station.update(tt);

    // 发射场
    const ea = st.earthAngle;
    const sp = rotY(v3.mul(siteEcef, R_E), ea);
    F.sitePos.set((sp[0] - P[0]) * 1000, (sp[1] - P[1]) * 1000, (sp[2] - P[2]) * 1000);
    qY.setFromAxisAngle(Yaxis, ea);
    tmpQ.set(qENU[0], qENU[1], qENU[2], qENU[3]);
    F.siteQuat.copy(qY).multiply(tmpQ);
    const siteDist = F.sitePos.length();
    site.group.visible = siteDist < 4e5;
    site.group.position.copy(F.sitePos);
    site.group.quaternion.copy(F.siteQuat);
    site.setArms(smoothstep(-10, -3.5, st.t));
    site.setTerrainOpacity(1 - smoothstep(6000, 30000, siteDist));
    if (site.group.visible) site.update(tt);

    // 火焰光
    nozzleNear.copy(F.rocketPos).addScaledVector(Xb, -5);
    if (st.t < T_MECO && th > 0) {
      flameLight.position.copy(nozzleNear);
      flameLight.intensity = th * 900 * (0.88 + 0.24 * Math.sin(tt * 37.0)) * (1 - 0.6 * expand);
    } else if (burnA > 0 || burnB > 0) {
      flameLight.position.copy(Xb).multiplyScalar(-2);
      flameLight.intensity = Math.max(burnA, burnB) * 180;
    } else flameLight.intensity = 0;
    return deb;
  }

  // ---------- 粒子发射（发射场局部坐标） ----------
  function emit(dt, st) {
    const t = st.t;
    if (t < T_IGNITION || t > 260 || st.thrust <= 0) return;
    const th = st.thrust, alt = st.tele.alt;
    tmpQ.copy(F.siteQuat).invert();
    const local = (v) => tmpV2.copy(v).sub(F.sitePos).applyQuaternion(tmpQ);
    const base = local(nozzleNear).clone();
    const rnd = Math.random;
    if (alt < 0.5 && t < T_LIFTOFF + 26) {
      acc1 += dt * 70 * th;
      while (acc1 >= 1) {
        acc1 -= 1;
        const s = rnd() < 0.5 ? 1 : -1;
        particles.emit({
          x: s * (26 + rnd() * 30), y: -1.5 + rnd() * 4, z: (rnd() - 0.5) * 12,
          vx: s * (14 + rnd() * 26), vy: 1.5 + rnd() * 8, vz: (rnd() - 0.5) * 14,
          life: 6 + rnd() * 8, s0: 8, s1: 34 + rnd() * 34, heat: 0.45, heatDecay: 0.48, alpha: 0.3, drag: 0.85, buoy: 1.3,
        });
      }
    }
    if (alt < 0.4) {
      // 发射台周围浓密翻滚水蒸气
      acc2 += dt * 38 * th;
      while (acc2 >= 1) {
        acc2 -= 1;
        const a = rnd() * 6.283, sp = 6 + rnd() * 20;
        particles.emit({
          x: base.x + Math.cos(a) * (2 + rnd() * 6), y: -2.6 + rnd() * 3, z: base.z + Math.sin(a) * (2 + rnd() * 6),
          vx: Math.cos(a) * sp, vy: 1 + rnd() * 4, vz: Math.sin(a) * sp,
          life: 7 + rnd() * 8, s0: 6, s1: 22 + rnd() * 26, heat: 0.85, heatDecay: 0.95, alpha: 0.24, drag: 0.7, buoy: 1.0,
        });
      }
    }
    if (alt < 0.25 && t >= T_IGNITION && t < T_LIFTOFF + 6) {
      // 导流槽底部的炽热火星粒子（不飘到箭身上段）
      acc4 += dt * 46 * th;
      while (acc4 >= 1) {
        acc4 -= 1;
        const s = rnd() < 0.5 ? 1 : -1;
        particles.emit({
          x: s * (12 + rnd() * 24), y: -2.4 + rnd() * 2.2, z: (rnd() - 0.5) * 8,
          vx: s * (22 + rnd() * 36), vy: 2.5 + rnd() * 10, vz: (rnd() - 0.5) * 16,
          life: 0.7 + rnd() * 1.1, s0: 0.3, s1: 0.95, heat: 1.0, heatDecay: 1.7, alpha: 0.88, drag: 0.9, buoy: -1.5,
        });
      }
    }
    if (t > T_LIFTOFF - 1.5 && t < T_LIFTOFF + 16) {
      // 低温液氧结霜脱落：白色低温冷雾（heat=0），消除箭身黄点噪斑
      acc3 += dt * 68;
      while (acc3 >= 1) {
        acc3 -= 1;
        const h = 4 + rnd() * 40;
        const a = rnd() * 6.283;
        const p = tmpV3.set(0, Math.cos(a) * 2.1, Math.sin(a) * 2.1).applyQuaternion(F.rocketQuat).add(F.rocketPos);
        p.addScaledVector(F.Xb, h);
        const l = local(p);
        particles.emit({
          x: l.x, y: l.y, z: l.z, vx: Math.cos(a) * 2 + (rnd() - 0.5) * 2.5, vy: -4 - rnd() * 6, vz: Math.sin(a) * 2 + (rnd() - 0.5) * 2.5,
          life: 1.1 + rnd() * 1.6, s0: 0.35, s1: 1.5, heat: 0, heatDecay: 0, alpha: 0.34, drag: 0.45, buoy: -3.5,
        });
      }
    }
  }

  // ---------- 空间标记 ----------
  const W = () => window.innerWidth, H = () => Math.max(1, window.innerHeight);
  function project(pKm) {
    tmpV.set(pKm[0], pKm[1], pKm[2]).project(farCam);
    if (tmpV.z > 1 || tmpV.z < -1) return null;
    return [(tmpV.x * 0.5 + 0.5) * W(), (-tmpV.y * 0.5 + 0.5) * H()];
  }
  function occluded(pKm) {
    const o = camKm, d = tmpV.set(pKm[0] - o.x, pKm[1] - o.y, pKm[2] - o.z);
    const len = d.length();
    d.divideScalar(len);
    const b = o.dot(d), c = o.lengthSq() - R_E * R_E, disc = b * b - c;
    if (disc <= 0) return false;
    const tt = -b - Math.sqrt(disc);
    return tt > 0 && tt < len;
  }
  const fmtDist = (m) => (m >= 1e6 ? `${(m / 1000).toFixed(0)} km` : m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${m.toFixed(0)} m`);
  function updateLabels(st, deb) {
    const rig = director.out.rig;
    const closeRig = rig === 'station' || rig === 'dock' || rig === 'approach';
    const camTo = (p) => v3.dist([camKm.x, camKm.y, camKm.z], p) * 1000;
    const stD = camTo(st.station.pos);
    let s = project(st.station.pos);
    hud.setLabel('station', !!s && !occluded(st.station.pos) && stD > 400 && !closeRig, s ? s[0] : 0, s ? s[1] : 0, '天宫空间站', fmtDist(stD), 'st');
    const chD = camTo(st.chaser.pos);
    s = project(st.chaser.pos);
    hud.setLabel('chaser', !!s && !occluded(st.chaser.pos) && chD > 120 && (closeRig || rig === 'overview'), s ? s[0] : 0, s ? s[1] : 0, '神舟二十四号', fmtDist(chD), '');
    if (st.tele.alt > 15 && st.t < T_SEP + 400) {
      const sp = rotY(v3.mul(siteEcef, R_E), st.earthAngle);
      const d = camTo(sp);
      s = project(sp);
      hud.setLabel('site', !!s && !occluded(sp) && d > 8000, s ? s[0] : 0, s ? s[1] : 0, '酒泉卫星发射中心', fmtDist(d), 'deb');
    } else hud.setLabel('site', false);
    const names = { booster: '助推器', core: '一级火箭', tower: '逃逸塔', fairing: '整流罩', stage2: '二级火箭' };
    for (const d of deb) {
      if (!d.visible || st.t - d.tSep > 45 || st.t < d.tSep) { hud.setLabel(d.id, false); continue; }
      const dd = camTo(d.pos);
      s = project(d.pos);
      hud.setLabel(d.id, !!s && dd > 60 && dd < 9000, s ? s[0] : 0, s ? s[1] : 0, names[d.kind] || '', fmtDist(dd), 'deb');
    }
  }

  // ---------- 主循环 ----------
  let last = performance.now(), ready = false, firstFrameDone = false;
  let fpsAcc = 0, fpsFrames = 0;

  function frame(now) {
    requestAnimationFrame(frame);
    const dtRaw = (now - last) / 1000;
    const dt = Math.min(Math.max(dtRaw, 0), 0.1);
    if (window.SIM) { const s = window.SIM.dtStats; s.n++; if (dt < 0) s.neg++; if (dtRaw < s.min) s.min = dtRaw; if (dtRaw > s.max) s.max = dtRaw; }
    last = now;
    if (!ready) return;

    // 动态帧率保护：持续掉帧时温和降档渲染分辨率
    if (!sim.noDynScale && firstFrameDone && dtRaw > 0 && dtRaw < 0.25) {
      fpsAcc += dtRaw;
      fpsFrames++;
      if (fpsAcc >= 2.0) {
        const avgDt = fpsAcc / fpsFrames;
        if (avgDt > 0.042 && dynScale > 0.75) {
          dynScale = Math.max(0.75, dynScale * 0.88);
          renderer.setPixelRatio(basePR * dynScale);
          onResize();
        }
        fpsAcc = 0;
        fpsFrames = 0;
      }
    }

    renderer.info.reset();
    sim.time += dt;
    const target = sim.speedMode === 'auto' ? autoSpeed(sim.t) : Number(sim.speedMode);
    sim.speed += (target - sim.speed) * Math.min(1, dt * 2.5);
    if (sim.playing) sim.t = Math.min(T.tEnd, sim.t + dt * sim.speed);
    const st = mission.stateAt(sim.t);
    const deb = place(st);

    // 机位（传入真实屏幕纵横比，自动适配手机竖屏构图）
    const aspect = W() / H();
    const cam = director.update(dt, F, aspect);
    const camOverride = window.SIM && window.SIM.camOverride;
    if (camOverride) {
      cam.pos.set(camOverride.pos[0], camOverride.pos[1], camOverride.pos[2]);
      cam.quat.set(camOverride.quat[0], camOverride.quat[1], camOverride.quat[2], camOverride.quat[3]);
      cam.fov = camOverride.fov || 45;
      cam.rig = 'debug';
    }

    // 云台级防抖：暂停或轨道太空段绝对稳态（仅播放态的近地发射台点火前8秒施加极微弱震动）
    if (!sim.playing || camOverride) {
      sim.shake = 0;
      sim.sepPulse = 0;
    } else {
      let targetShake = 0;
      if (cam.rig === 'pad' && st.thrust > 0 && st.t >= T_IGNITION && st.t < T_LIFTOFF + 8 && st.tele.alt < 0.35) {
        const fadeGnd = 1 - smoothstep(0.08, 0.35, st.tele.alt);
        targetShake = 0.024 * st.thrust * fadeGnd;
      }
      sim.shake += (targetShake - sim.shake) * Math.min(1, dt * 8);
      sim.sepPulse *= Math.exp(-dt * 8);
      const sAmp = Math.min(0.038, sim.shake + sim.sepPulse);
      if (sAmp > 1e-5) {
        cam.pos.x += (Math.sin(sim.time * 47.3) + Math.sin(sim.time * 81.7 + 1.3)) * 0.5 * sAmp;
        cam.pos.y += (Math.sin(sim.time * 53.9 + 2.1) + Math.sin(sim.time * 91.1)) * 0.5 * sAmp;
        cam.pos.z += (Math.sin(sim.time * 61.7 + 0.7) + Math.sin(sim.time * 73.3 + 4.2)) * 0.5 * sAmp;
      }
    }

    nearCam.position.copy(cam.pos);
    nearCam.quaternion.copy(cam.quat);
    nearCam.fov = cam.fov;
    nearCam.updateProjectionMatrix();
    camKm.copy(cam.pos).multiplyScalar(0.001).add(chaserKm);
    farCam.position.copy(camKm);
    farCam.quaternion.copy(cam.quat);
    farCam.fov = cam.fov;
    farCam.updateProjectionMatrix();

    // 光照
    const up = F.R;
    let focus = F.rocketPos, S = st.t < T_SEP ? 62 : 20;
    if (cam.rig === 'station') { focus = F.stationPos; S = 70; }
    else if (cam.rig === 'dock') { focus = tmpV.set(0, 0, 0); S = 22; }
    else if (cam.rig === 'approach') { focus = tmpV.copy(F.stationPos).multiplyScalar(0.5); S = clamp(F.stationPos.length() * 0.6 + 45, 60, 150); }
    sunLight.target.position.copy(focus);
    sunLight.position.copy(focus).addScaledVector(sunDir, 400);
    const sc = sunLight.shadow.camera;
    if (sc.right !== S) { sc.left = -S; sc.right = S; sc.top = S; sc.bottom = -S; sc.near = 10; sc.far = 900; sc.updateProjectionMatrix(); }
    const dayF = smoothstep(-0.12, 0.25, up.dot(sunDir));
    const sunVis = smoothstep(-0.28, -0.08, up.dot(sunDir));
    sunLight.intensity = 3.4 * sunVis;
    earthLight.target.position.copy(focus);
    earthLight.position.copy(focus).addScaledVector(up, -400);
    earthLight.intensity = 0.85 * dayF * Math.pow(R_E / (R_E + st.tele.alt), 2);
    hemi.position.copy(up);
    hemi.intensity = 0.25 + 0.3 * dayF;
    near.environmentRotation.setFromQuaternion(tmpQ.setFromUnitVectors(Yaxis, up));

    // 远景（上升段非全景视角下隐藏轨道线，避免绿线劈过火箭）
    earth.update(camKm, sunDir, st.earthAngle, basePR * dynScale);
    const lineK = smoothstep(400, 4000, F.stationPos.length());
    const showOrbit = st.t >= T_SEP || cam.rig === 'overview';
    stationLine.visible = showOrbit && lineK > 0.01;
    stationLine.material.opacity = (cam.rig === 'overview' ? 0.55 : 0.28) * lineK;
    chaserLine.visible = st.t >= T_SEP && st.t < T.tB && lineK > 0.01;
    chaserLine.material.opacity = 0.45 * lineK;

    // 粒子
    emit(dt, st);
    tmpQ.copy(F.siteQuat).invert();
    const cl = tmpV.copy(cam.pos).sub(F.sitePos).applyQuaternion(tmpQ);
    const cd = tmpV2.set(0, 0, -1).applyQuaternion(cam.quat).applyQuaternion(tmpQ);
    particles.uniforms.uLight.value = 0.35 + 0.75 * smoothstep(-0.1, 0.3, siteEcef[1] * sunDir.y + siteEcef[0] * sunDir.x + siteEcef[2] * sunDir.z);
    particles.update(dt, cl, cd);

    // HUD
    const fired = hud.update(st, dt, cam.rig);
    for (const ev of fired) {
      if (ev.tag === 'sep') { audio.thump(1); if (sim.playing) sim.sepPulse = 0.032; }
      else if (ev.tag === 'fire') { audio.thump(1.2); audio.blip(660, 0.2); }
      else if (ev.tag === 'burn') audio.blip(520, 0.25, 0.14);
      else if (ev.tag === 'dock') audio.blip(880, 0.18);
      else audio.blip(740, 0.1, 0.08);
      if (ev.text === '任务圆满成功') audio.chime();
    }
    if (st.phaseIndex !== lastPhase) {
      lastPhase = st.phaseIndex;
      const B = { liftoff: 1, tower: 1, booster: 1, staging: 1, fairing: 1, insertion: 1, solar: 1, burn: 1, arrival: 1, approach: 1, contact: 1, retract: 1, hatch: 1, crew: 1, success: 1 };
      if (B[st.phase.id] && sim.started) {
        const names = { liftoff: ['点火起飞', 'LIFTOFF'], tower: ['逃逸塔分离', 'TOWER JETTISON'], booster: ['助推器分离', 'BOOSTER SEPARATION'], staging: ['一二级分离', 'STAGE SEPARATION'], fairing: ['整流罩分离', 'FAIRING SEPARATION'], insertion: ['船箭分离', 'SPACECRAFT SEPARATION'], solar: ['太阳帆板展开', 'SOLAR ARRAY DEPLOYMENT'], burn: ['轨道抬升点火', 'ORBIT RAISE BURN'], arrival: ['抵达停泊点', 'ARRIVAL AT HOLD POINT'], approach: ['最终逼近', 'FINAL APPROACH'], contact: ['对接接触', 'CONTACT'], retract: ['拉近锁紧', 'RETRACTION & HARD DOCK'], hatch: ['舱门开启', 'HATCH OPEN'], crew: ['乘组进入天宫', 'CREW TRANSFER'], success: ['任务圆满成功', 'MISSION SUCCESS'] };
        const n = names[st.phase.id];
        hud.showBanner(n[0], n[1], st.phase.id === 'success' ? 6 : 2.6);
      }
    }
    updateLabels(st, deb);

    // 声音
    const dist = cam.pos.distanceTo(nozzleNear);
    audio.setEngine(st.t < T_MECO ? st.thrust : Math.max(burnAOf(st), burnBOf(st)) * 0.5, dist, st.tele.alt > 60);

    // 光晕
    const sunPos = tmpV.copy(camKm).addScaledVector(sunDir, 1e6).project(farCam);
    let vis = 0;
    if (sunPos.z < 1) {
      const o = camKm, b = o.dot(sunDir), c = o.lengthSq() - R_E * R_E, disc = b * b - c;
      const blocked = disc > 0 && -b - Math.sqrt(disc) > 0;
      const edge = Math.max(Math.abs(sunPos.x), Math.abs(sunPos.y));
      vis = blocked ? 0 : (1 - smoothstep(1.0, 1.5, edge)) * (0.35 + 0.65 * (1 - smoothstep(0, 1, edge)));
    }
    flare.update(sunPos, vis);

    grade.uniforms.uTime.value = sim.time;
    composer.render(dt);
    renderer.autoClear = false;
    renderer.render(flare.scene, flare.cam);
    renderer.autoClear = true;

    if (!firstFrameDone) {
      firstFrameDone = true;
      if (window.SIM) window.SIM.perf.firstFrameMs = Math.round((performance.now() - tBoot0) * 10) / 10;
    }
  }
  const burnAOf = (st) => (st.t > T.tA - 1 && st.t < T.tA + 48 ? 1 : 0);
  const burnBOf = (st) => (st.t > T.tB - 1 && st.t < T.tB + 48 ? 1 : 0);

  // ---------- 交互 ----------
  const setPlay = (p) => {
    sim.playing = p;
    $('btn-play').textContent = p ? '⏸ 暂停' : '▶ 继续';
  };
  const startMission = () => {
    if (sim.started) return;
    sim.started = true;
    $('start').classList.add('hide');
    audio.unlock();
    setPlay(true);
  };
  $('btn-start').addEventListener('click', startMission);
  $('btn-play').addEventListener('click', () => { if (!sim.started) startMission(); else setPlay(!sim.playing); });
  $('btn-reset').addEventListener('click', () => { seekTo(-30); director.resetUser(); director.snap(); setPlay(true); });
  $('btn-next').addEventListener('click', () => {
    const i = mission.phases.findIndex((p) => p.t > sim.t + 0.5);
    if (i >= 0) seekTo(mission.phases[i].t - 0.05);
    if (!sim.started) startMission();
  });

  const SPEED_MODES = ['auto', '1', '4', '20'];
  const SPEED_LABELS = { auto: '⚡ 自动', '1': '⚡ 1×', '4': '⚡ 4×', '20': '⚡ 20×' };
  const btnSpeedCycle = $('btn-speed-cycle');
  const setSpeedMode = (mode) => {
    sim.speedMode = mode;
    for (const o of document.querySelectorAll('[data-speed]')) o.classList.toggle('on', o.dataset.speed === mode);
    if (btnSpeedCycle) btnSpeedCycle.textContent = SPEED_LABELS[mode] || '⚡ 自动';
  };
  for (const b of document.querySelectorAll('[data-speed]')) {
    b.addEventListener('click', () => setSpeedMode(b.dataset.speed));
  }
  if (btnSpeedCycle) {
    btnSpeedCycle.addEventListener('click', () => {
      const i = SPEED_MODES.indexOf(String(sim.speedMode));
      setSpeedMode(SPEED_MODES[(i + 1) % SPEED_MODES.length]);
    });
  }

  for (const b of document.querySelectorAll('[data-cam]')) {
    b.addEventListener('click', () => {
      director.setMode(b.dataset.cam);
      director.resetUser();
      for (const o of document.querySelectorAll('[data-cam]')) o.classList.toggle('on', o === b);
    });
  }

  // 移动端数据抽屉
  const panelsWrap = $('panels-wrap');
  const btnData = $('btn-data');
  const setDrawerOpen = (open) => {
    panelsWrap.classList.toggle('open', open);
    if (btnData) btnData.classList.toggle('on', open);
    if (open && panelsWrap.dataset.tab === 'map') hud.redrawMap();
  };
  if (btnData) btnData.addEventListener('click', () => setDrawerOpen(!panelsWrap.classList.contains('open')));
  $('drawer-close').addEventListener('click', () => setDrawerOpen(false));
  for (const b of document.querySelectorAll('#drawer-tabs [data-tab]')) {
    b.addEventListener('click', () => {
      panelsWrap.dataset.tab = b.dataset.tab;
      for (const o of document.querySelectorAll('#drawer-tabs [data-tab]')) o.classList.toggle('on', o === b);
      if (b.dataset.tab === 'map') hud.redrawMap();
    });
  }

  let soundOn = true;
  let hudOn = true;
  const syncResponsiveLabels = () => {
    const narrow = window.innerWidth <= 520;
    $('btn-next').textContent = narrow ? '⏭ 下段' : '⏭ 下一阶段';
    $('btn-sound').textContent = soundOn ? (narrow ? '🔊' : '🔊 声音') : (narrow ? '🔇' : '🔇 静音');
    $('btn-hud').textContent = hudOn ? (narrow ? '隐藏' : '隐藏 HUD') : (narrow ? '显示' : '显示 HUD');
  };
  $('btn-sound').addEventListener('click', () => { soundOn = !soundOn; audio.setMuted(!soundOn); syncResponsiveLabels(); });
  const toggleHud = () => { hudOn = !hudOn; hud.setVisible(hudOn); syncResponsiveLabels(); };
  $('btn-hud').addEventListener('click', toggleHud);
  $('hud-restore').addEventListener('click', toggleHud);
  syncResponsiveLabels();

  if (isMobile || 'ontouchstart' in window) {
    const sh = $('start-hint');
    if (sh) sh.textContent = '单指拖拽旋转 · 双指捏合缩放 · 双击复位 · 点击进度条跳转';
  }

  // 多指触控与鼠标交互（支持单指拖拽、双指捏合缩放、双击/双轻点复位）
  const ptrs = new Map();
  let pinchDist = 0, lastTapTime = 0, downPos = null;
  const twoDist = () => {
    const it = ptrs.values();
    const a = it.next().value, b = it.next().value;
    return Math.hypot(a.x - b.x, a.y - b.y);
  };
  canvas.addEventListener('pointerdown', (e) => {
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    try { canvas.setPointerCapture(e.pointerId); } catch {}
    if (ptrs.size === 1) {
      downPos = { x: e.clientX, y: e.clientY };
      pinchDist = 0;
    } else if (ptrs.size === 2) {
      pinchDist = twoDist();
      downPos = null;
    }
  });
  canvas.addEventListener('pointermove', (e) => {
    const prev = ptrs.get(e.pointerId);
    if (!prev) return;
    const dx = e.clientX - prev.x, dy = e.clientY - prev.y;
    prev.x = e.clientX; prev.y = e.clientY;
    if (ptrs.size === 1) {
      director.drag(dx, dy);
    } else if (ptrs.size === 2) {
      const d = twoDist();
      if (pinchDist > 4) director.wheel((pinchDist - d) * 0.008);
      pinchDist = d;
    }
  });
  const endPtr = (e) => {
    if (ptrs.size === 1 && downPos && Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y) < 12) {
      const now = performance.now();
      if (now - lastTapTime < 300) { director.resetUser(); lastTapTime = 0; }
      else lastTapTime = now;
    }
    ptrs.delete(e.pointerId);
    if (ptrs.size < 2) pinchDist = 0;
  };
  canvas.addEventListener('pointerup', endPtr);
  canvas.addEventListener('pointercancel', endPtr);
  canvas.addEventListener('wheel', (e) => { e.preventDefault(); director.wheel(e.deltaY * 0.0012); }, { passive: false });
  canvas.addEventListener('dblclick', () => director.resetUser());

  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') { e.preventDefault(); if (!sim.started) startMission(); else setPlay(!sim.playing); }
    else if (e.key === 'h' || e.key === 'H') toggleHud();
    else if (e.key === 'r' || e.key === 'R') $('btn-reset').click();
    else if (e.key === 'n' || e.key === 'N') $('btn-next').click();
    else if (e.key >= '1' && e.key <= '8') document.querySelectorAll('[data-cam]')[Number(e.key) - 1]?.click();
  });

  const onResize = () => {
    const w = window.innerWidth, h = Math.max(1, window.innerHeight);
    syncResponsiveLabels();
    basePR = calcBasePR(w, h);
    renderer.setPixelRatio(basePR * dynScale);
    renderer.setSize(w, h, false);
    composer.setSize(w, h);
    bloom.setSize(Math.max(1, Math.floor(w / 2)), Math.max(1, Math.floor(h / 2)));
    nearCam.aspect = farCam.aspect = w / h;
    nearCam.updateProjectionMatrix(); farCam.updateProjectionMatrix();
  };
  window.addEventListener('resize', onResize);

  const bootMs = Math.round((performance.now() - tBoot0) * 10) / 10;

  // ---------- 调试与性能接口 ----------
  window.SIM = {
    mission, sim, director, renderer, earth, near, farCam, nearCam, station, shenzhou, rocket, site, particles,
    composer, bloom, flare, grade, passFar, passNear, sunLight, earthLight, hemi, flameLight, plumes: { plumeCore, plumeBoosters, plumeStage2, plumeSZ }, acc,
    perf: {
      bootMs,
      decodeMs: Math.round((tDec1 - tDec0) * 10) / 10,
      missionMs: Math.round((tMis1 - tDec1) * 10) / 10,
      sceneMs: Math.round((tScene1 - tMis1) * 10) / 10,
      firstFrameMs: 0,
    },
    setTime: seekTo,
    setCam(name) { document.querySelector(`[data-cam="${name}"]`)?.click(); },
    setSpeed: setSpeedMode,
    setDrawer: setDrawerOpen,
    dtStats: { n: 0, neg: 0, min: 0, max: 0 },
    play() { if (!sim.started) startMission(); setPlay(true); },
    pause() { setPlay(false); },
    info() { return { t: sim.t, phase: mission.stateAt(sim.t).phase.id, rig: director.out.rig, calls: renderer.info.render.calls, tris: renderer.info.render.triangles }; },
    T,
  };

  // 首帧准备就绪
  place(mission.stateAt(sim.t));
  hud.drawMap(mission.stateAt(sim.t));
  ready = true;
  setLoading('');
  const sb = $('btn-start');
  sb.disabled = false;
  sb.textContent = '开始任务';
  if (params.has('autostart')) { sim.started = true; $('start').classList.add('hide'); setPlay(true); }
  if (params.has('t')) seekTo(Number(params.get('t')));
  if (params.has('cam')) window.SIM.setCam(params.get('cam'));
  requestAnimationFrame(frame);
}

boot().catch(fail);
