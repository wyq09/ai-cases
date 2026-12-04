// 天宫空间站模型（本体坐标：X = 天和核心舱轴线（速度方向），Y = 天顶，Z = X × Y）
import * as THREE from 'three';
import { tubeX, latheX, box, beam, merge, mesh, ringAt, sphere } from './geo.js';
import { moduleTexture } from './textures.js';
import { skinMaterial } from './mats.js';
import { PORT_BODY } from './mission.js';

const TAU = Math.PI * 2;

export function createStation(mat) {
  const g = new THREE.Group();
  g.name = 'Tiangong';
  const solarTex = mat.solar.map;

  // ================= 天和核心舱 =================
  {
    const core = new THREE.Group();
    core.name = 'Tianhe';
    // 资源舱（小柱段）
    core.add(mesh(tubeX(1.4, 1.4, 0.35, 3.3, 40), mat.gold2));
    core.add(mesh(tubeX(1.45, 1.45, 3.2, 3.4, 40), mat.steel));
    // 大柱段
    const big = moduleTexture({
      C: TAU * 2.1, L: 7.0, seed: 51, base: '#ecebe6', rings: 4, seams: 10,
      marks: [
        { type: 'flag', u: 0.25, v: 0.76, w: 1.55 },
        { type: 'text', text: '中国空间站', u: 0.25, v: 0.35, h: 0.70, color: '#b3261e', spacing: 1.14 },
        { type: 'text', text: '天和', u: 0.75, v: 0.5, h: 1.0, color: '#1b4f9c', spacing: 1.2 },
      ],
    });
    core.add(mesh(tubeX(2.1, 2.1, 3.3, 10.3, 48), skinMaterial(big)));
    // 过渡锥 + 小柱段
    core.add(mesh(latheX([[10.3, 2.1], [11.1, 1.4]], 48), mat.offwhite));
    const small = moduleTexture({ C: TAU * 1.4, L: 2.3, seed: 52, base: '#e9e8e2', rings: 2, seams: 8 });
    core.add(mesh(tubeX(1.4, 1.4, 11.1, 13.4, 40), skinMaterial(small)));
    // 节点舱
    const node = moduleTexture({ C: TAU * 1.55, L: 2.3, seed: 53, base: '#e4e3dd', rings: 2, seams: 8, rails: false });
    core.add(mesh(tubeX(1.55, 1.55, 13.4, 15.7, 40), skinMaterial(node)));
    core.add(mesh(latheX([[15.7, 1.55], [16.2, 1.0], [16.35, 0.62]], 40), mat.offwhite));
    core.add(mesh(tubeX(0.62, 0.62, 16.3, 16.6, 32), mat.steel));
    core.add(mesh(ringAt(0.5, 0.03, [16.6, 0, 0], [1, 0, 0], 40, 8), mat.steel));
    // 四个侧向端口
    const sidePort = (rot, r = 0.62) => {
      const p = tubeX(r, r, 1.5, 1.9, 32);
      p.rotateZ(rot.z);
      p.rotateY(rot.y);
      p.translate(PORT_BODY[0], 0, 0);
      return p;
    };
    core.add(mesh(sidePort({ z: -Math.PI / 2, y: 0 }), mat.steel)); // 径向（对地）
    core.add(mesh(sidePort({ z: 0, y: -Math.PI / 2 }), mat.steel)); // +Z
    core.add(mesh(sidePort({ z: 0, y: Math.PI / 2 }), mat.steel)); // -Z
    core.add(mesh(sidePort({ z: Math.PI / 2, y: 0 }, 0.5), mat.offwhite)); // 天顶出舱口
    // 辐射器
    for (const s of [1, -1]) core.add(mesh(box(3.2, 2.0, 0.06, 6.6, 0, s * 2.2), mat.radiator));
    // 机械臂（天和机械臂，停靠姿态）
    const arm = [];
    const a0 = [11.9, 1.55, 0.55], a1 = [15.6, 2.6, 1.5], a2 = [13.2, 2.2, 3.3];
    arm.push(beam(a0, a1, 0.22), beam(a1, a2, 0.22));
    arm.push(sphere(0.24, ...a0, 12), sphere(0.24, ...a1, 12), sphere(0.2, ...a2, 12));
    core.add(mesh(merge(arm), mat.steel));
    core.add(mesh(merge([box(0.5, 0.3, 0.5, 11.9, 1.45, 0.55), box(0.3, 0.3, 0.3, ...a2)]), mat.gold));
    // 天线
    const dish = latheX([[0, 0.02], [0.12, 0.3], [0.3, 0.52]], 20);
    dish.rotateZ(Math.PI / 2);
    dish.translate(14.6, 1.75, -0.7);
    core.add(mesh(dish, mat.white));
    core.add(mesh(beam([14.6, 1.5, -0.7], [14.6, 1.78, -0.7], 0.06), mat.steel));
    g.add(core);
  }

  // ================= 问天 / 梦天 实验舱 =================
  const buildLab = (sign, name, label, seed) => {
    const lab = new THREE.Group();
    lab.name = name;
    lab.rotation.y = sign > 0 ? -Math.PI / 2 : Math.PI / 2; // 本地 +X → ±Z
    lab.add(mesh(tubeX(0.62, 0.62, 1.9, 2.25, 32), mat.steel));
    lab.add(mesh(tubeX(1.4, 1.4, 2.25, 4.6, 40), mat.gold2));
    lab.add(mesh(latheX([[4.6, 1.4], [5.2, 2.1]], 48), mat.offwhite));
    const skin = moduleTexture({
      C: TAU * 2.1, L: 8.0, seed, base: '#ecebe6', rings: 5, seams: 10,
      marks: [
        { type: 'flag', u: 0.25, v: 0.78, w: 1.6 },
        { type: 'text', text: label, u: 0.25, v: 0.4, h: 1.25, color: '#1b4f9c', spacing: 1.25 },
        { type: 'text', text: '中国空间站', u: 0.75, v: 0.5, h: 0.8, color: '#b3261e', spacing: 1.15 },
      ],
    });
    lab.add(mesh(tubeX(2.1, 2.1, 5.2, 13.2, 48), skinMaterial(skin)));
    lab.add(mesh(latheX([[13.2, 2.1], [14.0, 1.7]], 48), mat.offwhite));
    lab.add(mesh(tubeX(1.7, 1.7, 14.0, 16.5, 40), mat.gold2));
    lab.add(mesh(tubeX(0.5, 0.5, 16.5, 16.9, 24), mat.steel));
    // 舱外载荷平台 / 货物气闸
    if (sign > 0) {
      lab.add(mesh(box(1.6, 0.5, 1.2, 6.0, 2.35, 0), mat.gold));
      const arm = [beam([3.2, 1.5, 0.6], [5.4, 2.6, 1.4], 0.16), beam([5.4, 2.6, 1.4], [7.6, 2.3, 0.6], 0.16), sphere(0.18, 3.2, 1.5, 0.6, 10), sphere(0.18, 5.4, 2.6, 1.4, 10)];
      lab.add(mesh(merge(arm), mat.steel));
    } else {
      lab.add(mesh(box(1.4, 1.0, 1.4, 15.6, 1.9, 0), mat.offwhite));
      lab.add(mesh(box(2.4, 0.4, 1.6, 9.0, 2.35, 0), mat.gold));
    }
    g.add(lab);
  };
  buildLab(1, 'Wentian', '问天', 61);
  buildLab(-1, 'Mengtian', '梦天', 62);

  // ================= 天舟货运飞船（停靠后向端口） =================
  {
    const tz = new THREE.Group();
    tz.name = 'Tianzhou';
    tz.rotation.y = Math.PI; // 本地 +X → -X
    tz.add(mesh(tubeX(0.62, 0.62, 0.0, 0.35, 32), mat.steel));
    const skin = moduleTexture({
      C: TAU * 1.675, L: 6.15, seed: 71, base: '#e8e7e1', rings: 4, seams: 8,
      marks: [{ type: 'text', text: '天舟', u: 0.25, v: 0.5, h: 1.0, color: '#1b4f9c', spacing: 1.25 }, { type: 'flag', u: 0.75, v: 0.5, w: 1.2 }],
    });
    tz.add(mesh(tubeX(1.675, 1.675, 0.35, 6.5, 44), skinMaterial(skin)));
    tz.add(mesh(latheX([[6.5, 1.675], [7.1, 1.4]], 44), mat.offwhite));
    tz.add(mesh(tubeX(1.4, 1.4, 7.1, 9.6, 40), mat.gold2));
    tz.add(mesh(latheX([[9.6, 1.4], [10.3, 0.9], [10.6, 0.5]], 40), mat.steel));
    const noz = [];
    for (const [y, z] of [[0.5, 0.5], [-0.5, 0.5], [0.5, -0.5], [-0.5, -0.5]]) {
      const n = latheX([[10.5, 0.14], [10.9, 0.3]], 14);
      n.translate(0, y, z);
      noz.push(n);
    }
    tz.add(mesh(merge(noz), mat.darkMetal));
    g.add(tz);
  }

  // ================= 太阳翼（对日定向，按重复次数共享贴图） =================
  const wings = [];
  const solarMats = new Map();
  const mkWing = (root, len, wid, axisSign, boom = true) => {
    const w = new THREE.Group();
    w.position.set(...root);
    const repY = Math.max(1, Math.round(len / wid));
    let sm = solarMats.get(repY);
    if (!sm) {
      const t = solarTex.clone();
      t.needsUpdate = true;
      t.repeat.set(1, repY);
      sm = mat.solar.clone();
      sm.map = t;
      sm.emissiveMap = t;
      solarMats.set(repY, sm);
    }
    const pg = new THREE.BoxGeometry(wid, 0.05, len);
    pg.translate(0, 0, axisSign * (len / 2 + 0.25));
    const m = new THREE.Mesh(pg, [mat.frame, mat.frame, sm, mat.kapton, mat.frame, mat.frame]);
    m.castShadow = true; m.receiveShadow = true;
    w.add(m);
    if (boom) w.add(mesh(box(0.18, 0.18, len + 0.6, 0, -0.1, axisSign * (len / 2 + 0.1)), mat.steel));
    w.add(mesh(box(0.5, 0.5, 0.5, 0, 0, axisSign * 0.1), mat.steel));
    g.add(w);
    wings.push(w);
  };
  mkWing([1.8, 0, 1.45], 11, 3.0, 1);
  mkWing([1.8, 0, -1.45], 11, 3.0, -1);
  mkWing([PORT_BODY[0], 0, 16.9], 27, 4.5, 1);
  mkWing([PORT_BODY[0], 0, -16.9], 27, 4.5, -1);
  mkWing([-8.3, 0, 1.45], 6.5, 2.6, 1, false);
  mkWing([-8.3, 0, -1.45], 6.5, 2.6, -1, false);

  // ================= 径向端口：对接环 + 舱门 =================
  const portRing = new THREE.Group();
  portRing.position.set(PORT_BODY[0], PORT_BODY[1], PORT_BODY[2]);
  {
    const geos = [ringAt(0.5, 0.032, [0, 0, 0], [0, 1, 0], 48, 8)];
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * TAU + Math.PI / 3;
      const p = box(0.02, 0.16, 0.1, 0.5, -0.08, 0);
      p.rotateZ(0.5);
      p.rotateY(a);
      geos.push(p);
    }
    portRing.add(mesh(merge(geos), mat.steel));
  }
  g.add(portRing);
  const hatch = new THREE.Group();
  hatch.position.set(PORT_BODY[0] + 0.42, PORT_BODY[1] + 0.05, PORT_BODY[2]);
  {
    const d = new THREE.CircleGeometry(0.42, 28);
    d.rotateX(Math.PI / 2);
    d.translate(-0.42, 0, 0);
    hatch.add(mesh(d, mat.gray, { cast: false }));
  }
  g.add(hatch);
  const glow = new THREE.Mesh(new THREE.CircleGeometry(0.44, 28).rotateX(Math.PI / 2).translate(PORT_BODY[0], PORT_BODY[1] + 0.42, PORT_BODY[2]), mat.hatchGlow);
  g.add(glow);
  // 对接靶标
  {
    const t = box(0.5, 0.02, 0.5, PORT_BODY[0], PORT_BODY[1] + 0.2, 1.0);
    g.add(mesh(t, mat.white));
    g.add(mesh(merge([box(0.44, 0.03, 0.05, PORT_BODY[0], PORT_BODY[1] + 0.19, 1.0), box(0.05, 0.03, 0.44, PORT_BODY[0], PORT_BODY[1] + 0.19, 1.0)]), mat.black));
  }

  // ================= 灯光 =================
  const lights = [];
  const strobeWhite = mat.lightWhite.clone();
  const strobeAmber = mat.lightAmber.clone();
  const addLight = (p, m, r = 0.09) => { const s = new THREE.Mesh(sphere(r, ...p, 8), m); g.add(s); lights.push(s); return s; };
  addLight([PORT_BODY[0], 1.75, 0.9], strobeWhite);
  addLight([PORT_BODY[0], 0, 17.2], mat.lightGreen);
  addLight([PORT_BODY[0], 0, -17.2], mat.lightRed);
  addLight([0.6, 0, 0], strobeAmber);
  addLight([PORT_BODY[0], -1.62, 0.75], mat.lightGreen, 0.05);
  addLight([PORT_BODY[0], -1.62, -0.75], mat.lightRed, 0.05);

  const api = {
    group: g,
    wings,
    lights,
    port: PORT_BODY,
    setPortRing(ext) { portRing.position.y = PORT_BODY[1] - ext; },
    setHatch(f) { hatch.rotation.z = -f * 1.75; },
    setGlow(f) { mat.hatchGlow.opacity = f; },
    update(time) {
      const wPulse = Math.pow(0.5 + 0.5 * Math.sin(time * 3.1), 10.0);
      const aPulse = Math.pow(0.5 + 0.5 * Math.sin(time * 3.1 + 1.6), 8.0);
      const wk = 0.28 + 0.72 * wPulse;
      const ak = 0.25 + 0.75 * aPulse;
      strobeWhite.color.setRGB(6.0 * wk, 6.0 * wk, 6.5 * wk);
      strobeAmber.color.setRGB(7.0 * ak, 4.0 * ak, 0.8 * ak);
    },
    // 太阳方向（本体坐标）→ 太阳翼绕长轴（Z）对日定向
    updateWings(sunBody) {
      const ang = Math.atan2(-sunBody.x, sunBody.y);
      for (const w of wings) w.rotation.z = ang;
    },
  };
  return api;
}
