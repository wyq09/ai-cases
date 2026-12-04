// 酒泉卫星发射中心：地形、发射台、塔架、避雷塔、厂房
// 局部坐标：x = 东，y = 上（发射台面为 0），z = 南
import * as THREE from 'three';
import { box, beam, merge, mesh, tubeBetween, sphere, latheX } from './geo.js';
import { siteMapTexture, desertDetailTexture } from './textures.js';
import { makeNoise2D, TAU, smoothstep } from './util.js';
import { R_E } from './mission.js';

export const SITE_SPAN = 4096; // 场区地表图覆盖范围（米）
const GROUND_Y = -3; // 发射台面比周围地面高 3 米

// 建筑布局（米）：x 东 / z 南
export const BUILDINGS = [
  { name: '垂直总装测试厂房', x: -1650, z: -700, w: 110, d: 60, h: 85, mat: 'building', stripe: true },
  { name: '发射控制中心', x: 300, z: 260, w: 60, d: 25, h: 18, mat: 'building' },
  { name: '测试厂房', x: -420, z: -260, w: 80, d: 40, h: 26, mat: 'building' },
  { name: '宿舍区', x: -900, z: 420, w: 120, d: 30, h: 12, mat: 'building' },
  { name: '跟踪站', x: 700, z: 150, w: 30, d: 30, h: 14, mat: 'building', dish: true },
  { name: '推进剂库', x: 190, z: -210, w: 90, d: 40, h: 10, mat: 'building' },
  { name: '气象站', x: -260, z: 320, w: 24, d: 18, h: 9, mat: 'building' },
];

function buildTerrain() {
  const rings = 84, segs = 72, a0 = 4, growth = 1.128;
  const R = R_E * 1000 + GROUND_Y;
  const n = rings * segs + 1;
  const pos = new Float32Array(n * 3), uv = new Float32Array(n * 2), col = new Float32Array(n * 4);
  const noise = makeNoise2D(123);
  pos[0] = 0; pos[1] = GROUND_Y; pos[2] = 0;
  uv[0] = 0.5; uv[1] = 0.5; col[0] = col[1] = col[2] = 1; col[3] = 1;
  let p = 1, d = a0;
  for (let i = 0; i < rings; i++) {
    const y = Math.sqrt(Math.max(R * R - d * d, 0)) - R + GROUND_Y;
    const alpha = 1 - smoothstep(20000, 55000, d);
    for (let j = 0; j < segs; j++) {
      const a = (j / segs) * TAU;
      const x = d * Math.cos(a), z = d * Math.sin(a);
      pos[p * 3] = x; pos[p * 3 + 1] = y; pos[p * 3 + 2] = z;
      uv[p * 2] = x / SITE_SPAN + 0.5; uv[p * 2 + 1] = 0.5 - z / SITE_SPAN;
      const tint = 1 + 0.055 * noise.fbm(x / 9000, z / 9000, 4) + 0.03 * noise.fbm(x / 900, z / 900, 3);
      col[p * 4] = tint; col[p * 4 + 1] = tint * 0.99; col[p * 4 + 2] = tint * 0.96; col[p * 4 + 3] = alpha;
      p++;
    }
    d *= growth;
  }
  const idx = [];
  for (let j = 0; j < segs; j++) idx.push(0, 1 + j, 1 + ((j + 1) % segs));
  for (let i = 0; i < rings - 1; i++) {
    const r0 = 1 + i * segs, r1 = r0 + segs;
    for (let j = 0; j < segs; j++) {
      const j1 = (j + 1) % segs;
      const A = r0 + j, B = r0 + j1, C = r1 + j, D = r1 + j1;
      idx.push(A, B, C, B, D, C);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 4));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

export function createLaunchSite(mat, baseColor = [176, 150, 112]) {
  const g = new THREE.Group();
  g.name = 'Jiuquan';

  // ---------- 地形 ----------
  const layout = BUILDINGS.map((b) => ({ x: b.x, z: b.z, w: b.w + 8, d: b.d + 8 }));
  const siteMap = siteMapTexture({ span: SITE_SPAN, base: baseColor, layout });
  const detail = desertDetailTexture();
  detail.repeat.set(SITE_SPAN / 7, SITE_SPAN / 7);
  const terrainMat = new THREE.MeshStandardMaterial({
    map: siteMap, bumpMap: detail, bumpScale: 0.55, roughness: 0.96, metalness: 0,
    vertexColors: true, transparent: true,
  });
  // 场区地表图只覆盖 ±SPAN/2：超出后 UV 被 ClampToEdge 拉伸成放射状条纹，
  // 注入 GPU 高频戈壁沙砾与风蚀波纹，并平滑过渡到基础沙色，远处自然衔接地球地平线
  const baseCol = new THREE.Color().setRGB(baseColor[0] / 255, baseColor[1] / 255, baseColor[2] / 255, THREE.SRGBColorSpace);
  terrainMat.onBeforeCompile = (sh) => {
    sh.uniforms.uBaseCol = { value: baseCol };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vTerrainPos;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvTerrainPos = position;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', /* glsl */ `
        #include <common>
        uniform vec3 uBaseCol;
        varying vec3 vTerrainPos;
        float tHash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
        float tNoise(vec2 p){
          vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(tHash(i), tHash(i + vec2(1.0, 0.0)), f.x), mix(tHash(i + vec2(0.0, 1.0)), tHash(i + vec2(1.0, 1.0)), f.x), f.y);
        }`)
      .replace('#include <map_fragment>', /* glsl */ `
        #ifdef USE_MAP
          vec2 sq = abs(vMapUv - 0.5) * 2.0;
          float inside = 1.0 - smoothstep(0.88, 1.0, max(sq.x, sq.y));
          vec4 sampledDiffuseColor = texture2D(map, vMapUv);
          sampledDiffuseColor.rgb = mix(uBaseCol, sampledDiffuseColor.rgb, inside);
          float dCam = length(vTerrainPos.xz);
          float nearK = 1.0 - smoothstep(140.0, 2800.0, dCam);
          float grit = tNoise(vTerrainPos.xz * 0.42) * 0.65 + tNoise(vTerrainPos.xz * 1.9) * 0.35 - 0.5;
          float ripple = sin(vTerrainPos.x * 0.38 + vTerrainPos.z * 0.14 + grit * 2.2) * 0.5;
          sampledDiffuseColor.rgb *= 1.0 + (grit * 0.11 + ripple * 0.03) * nearK;
          diffuseColor *= sampledDiffuseColor;
        #endif`);
  };
  const terrain = mesh(buildTerrain(), terrainMat, { cast: false, receive: true });
  terrain.renderOrder = -5;
  g.add(terrain);

  // ---------- 发射台 ----------
  {
    const parts = [box(90, 3, 28, 0, -1.5, 21), box(90, 3, 28, 0, -1.5, -21)];
    g.add(mesh(merge(parts), mat.concrete));
    g.add(mesh(box(90, 0.4, 14, 0, GROUND_Y - 0.1, 0), mat.concreteDark));
    // 导流槽出口斜面
    for (const s of [1, -1]) g.add(mesh(box(16, 0.5, 14, s * 52, GROUND_Y + 1.2, 0).rotateZ(s * -0.22), mat.concreteDark));
    // 发射台座（支撑臂 + 环形平台）
    const mount = [];
    const ring = new THREE.RingGeometry(2.2, 4.2, 32);
    ring.rotateX(-Math.PI / 2);
    ring.translate(0, 0.02, 0);
    mount.push(ring);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * TAU + Math.PI / 4;
      mount.push(box(2.4, 1.4, 1.0, Math.cos(a) * 2.9, 0.7, Math.sin(a) * 2.9).rotateY(-a));
    }
    g.add(mesh(merge(mount), mat.darkMetal));
    // 台面标识
    g.add(mesh(merge([box(86, 0.04, 0.5, 0, 0.03, 19.5), box(86, 0.04, 0.5, 0, 0.03, -19.5)]), mat.towerRed, { cast: false }));
  }

  // ---------- 发射塔架 ----------
  const tower = new THREE.Group();
  {
    const TX = -16, H = 72, S = 5;
    const steel = [];
    for (const [dx, dz] of [[S, S], [-S, S], [S, -S], [-S, -S]]) steel.push(box(0.9, H, 0.9, TX + dx, H / 2, dz));
    for (let y = 6; y <= H; y += 6) {
      steel.push(box(2 * S, 0.4, 0.4, TX, y, S), box(2 * S, 0.4, 0.4, TX, y, -S), box(0.4, 0.4, 2 * S, TX + S, y, 0), box(0.4, 0.4, 2 * S, TX - S, y, 0));
    }
    for (let y = 0; y < H; y += 6) {
      const s = (y / 6) % 2 === 0 ? 1 : -1;
      steel.push(beam([TX - S, y, S], [TX + S, y + 6, S], 0.28), beam([TX - S, y, -S], [TX + S, y + 6, -S], 0.28));
      steel.push(beam([TX + S, y, -S * s], [TX + S, y + 6, S * s], 0.28), beam([TX - S, y, -S * s], [TX - S, y + 6, S * s], 0.28));
    }
    tower.add(mesh(merge(steel), mat.towerSteel));
    const plat = [];
    for (const y of [12, 24, 36, 48, 60, 70]) plat.push(box(2 * S + 1.6, 0.25, 2 * S + 1.6, TX, y, 0));
    plat.push(box(3.2, H, 3.2, TX - 1.5, H / 2, -1.5));
    tower.add(mesh(merge(plat), mat.gray));
    // 塔顶吊机
    tower.add(mesh(merge([box(18, 1.2, 1.2, TX + 6, H + 1.6, 0), box(4, 3, 4, TX - 2, H + 1.5, 0), beam([TX - 4, H + 3, 0], [TX + 14, H + 2.2, 0], 0.3)]), mat.towerRed));
  }
  g.add(tower);
  // 摆杆（脐带臂）
  const arms = [];
  for (const y of [20, 34, 48]) {
    const a = new THREE.Group();
    a.position.set(-11, y, 0);
    a.add(mesh(merge([box(9.3, 1.0, 1.3, 4.65, 0, 0), box(0.5, 1.6, 2.2, 9.2, 0, 0)]), mat.towerRed));
    a.add(mesh(box(8.6, 0.3, 0.3, 4.6, -0.8, 0), mat.steel));
    g.add(a);
    arms.push(a);
  }

  // ---------- 避雷塔 ----------
  {
    const masts = [];
    const red = [], white = [];
    for (const [x, z] of [[78, 66], [-78, 66], [78, -66], [-78, -66]]) {
      const H = 74, seg = 6;
      for (let i = 0; i < seg; i++) {
        const y0 = (i / seg) * H, y1 = ((i + 1) / seg) * H;
        const r0 = 1.9 - (i / seg) * 1.5, r1 = 1.9 - ((i + 1) / seg) * 1.5;
        const c = new THREE.CylinderGeometry(r1, r0, y1 - y0, 4, 1, true);
        c.translate(x, (y0 + y1) / 2 + GROUND_Y, z);
        (i % 2 ? white : red).push(c);
      }
      red.push(beam([x, H + GROUND_Y, z], [x, H + 9 + GROUND_Y, z], 0.16));
    }
    g.add(mesh(merge(red), mat.towerRed));
    g.add(mesh(merge(white), mat.white));
  }

  // ---------- 航空障碍警示灯 ----------
  const beaconMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(6.5, 0.55, 0.35) });
  {
    const beacons = [];
    for (const [x, z] of [[78, 66], [-78, 66], [78, -66], [-78, -66]]) beacons.push(sphere(0.42, x, 74 + 9 + GROUND_Y + 0.15, z, 10));
    beacons.push(sphere(0.45, -18, 75.3, 0, 10), sphere(0.38, -2, 74.35, 0, 10));
    g.add(mesh(merge(beacons), beaconMat, { cast: false, receive: false }));
  }

  // ---------- 厂房与设施 ----------
  {
    const byMat = {};
    for (const b of BUILDINGS) {
      (byMat[b.mat] ||= []).push(box(b.w, b.h, b.d, b.x, b.h / 2 + GROUND_Y, b.z));
      if (b.stripe) (byMat.buildingBlue ||= []).push(box(b.w + 0.4, b.h * 0.96, b.d * 0.32, b.x, b.h / 2 + GROUND_Y, b.z));
      if (b.dish) {
        const d = latheX([[0, 0.05], [0.5, 0.9], [1.2, 1.6]], 24);
        d.rotateZ(-1.0);
        d.rotateY(0.6);
        d.translate(b.x, b.h + 3, b.z);
        (byMat.white ||= []).push(d, beam([b.x, b.h, b.z], [b.x, b.h + 3, b.z], 0.5));
      }
    }
    // 推进剂储罐
    const tanks = [];
    for (const [x, z, r] of [[150, -180, 9], [175, -180, 9], [200, -180, 7], [130, -210, 6]]) tanks.push(sphere(r, x, r + GROUND_Y, z, 20));
    byMat.white = (byMat.white || []).concat(tanks);
    for (const k of Object.keys(byMat)) g.add(mesh(merge(byMat[k]), mat[k]));
    // 储罐支柱
    g.add(mesh(merge([[150, -180], [175, -180], [200, -180]].map(([x, z]) => box(1, 9, 1, x, GROUND_Y + 4.5, z))), mat.steel));
  }

  return {
    group: g,
    terrain,
    setArms(f) { for (const a of arms) a.rotation.y = -f * 1.45; },
    setTerrainOpacity(o) { terrainMat.opacity = o; },
    update(time) {
      const pulse = 0.25 + 0.75 * Math.pow(0.5 + 0.5 * Math.sin(time * 2.6), 2.5);
      beaconMat.color.setRGB(6.5 * pulse, 0.55 * pulse, 0.35 * pulse);
    },
  };
}
