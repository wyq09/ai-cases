// 长征二号F 运载火箭模型（箭体坐标：+X 指向箭头，原点在芯一级底部）
import * as THREE from 'three';
import { tubeX, latheX, box, beam, merge, mesh, tubeBetween } from './geo.js';
import { rocketStageTexture } from './textures.js';
import { STACK_OFFSET } from './mission.js';

const TAU = Math.PI * 2;
export const R_CORE = 1.675;
export const R_BOOSTER = 1.125;
export const R_FAIRING = 1.9;

export function createRocket(mat) {
  const root = new THREE.Group();
  root.name = 'CZ-2F';
  const parts = {};

  // ================= 芯一级（含级间段） =================
  {
    const g = new THREE.Group();
    g.position.set(14, 0, 0);
    const o = -14;
    const skin = rocketStageTexture({
      C: TAU * R_CORE, L: 28.5, seed: 11,
      bands: [{ v0: 0.02, v1: 0.065, checker: true, cols: 12 }, { v0: 0.965, v1: 1.0, color: '#2b2d31' }],
      marks: [
        { type: 'flag', u: 0.25, v: 0.86, w: 2.0 },
        { type: 'text', text: '中国航天', u: 0.25, v: 0.55, h: 2.0, color: '#1b4f9c' },
        { type: 'text', text: 'CZ-2F', u: 0.75, v: 0.5, h: 1.0, color: '#202225', vertical: false },
      ],
    });
    const body = mesh(tubeX(R_CORE, R_CORE, o, o + 28.5, 48), new THREE.MeshStandardMaterial({ map: skin, roughness: 0.5, metalness: 0.08 }));
    g.add(body);
    // 发动机舱与 4 台发动机喷管
    const eng = [];
    for (const [y, z] of [[0.72, 0.72], [-0.72, 0.72], [0.72, -0.72], [-0.72, -0.72]]) {
      const n = latheX([[-1.85, 0.66], [-1.1, 0.48], [-0.15, 0.32]], 20);
      n.translate(0, y, z);
      eng.push(n);
    }
    g.add(mesh(merge(eng), mat.darkMetal));
    g.add(mesh(merge([tubeX(R_CORE * 0.97, R_CORE * 0.97, o - 0.2, o + 0.02, 40), tubeX(0.5, 0.5, o - 1.2, o - 0.2, 16)]), mat.steel));
    // 级间段（带排焰孔）
    const inter = mesh(tubeX(R_CORE, R_CORE, o + 28.5, o + 30.0, 48, true), mat.interstage);
    g.add(inter);
    const vents = [];
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU;
      const v = box(0.5, 0.42, 0.06, o + 29.25, Math.cos(a) * (R_CORE + 0.01), Math.sin(a) * (R_CORE + 0.01));
      v.rotateX(0);
      vents.push(v);
    }
    g.add(mesh(merge(vents), mat.black));
    root.add(g);
    parts.core1 = g;
  }

  // ================= 芯二级 =================
  {
    const g = new THREE.Group();
    g.position.set(36.5, 0, 0);
    const o = -36.5;
    const skin = rocketStageTexture({
      C: TAU * R_CORE, L: 13.5, seed: 12,
      bands: [{ v0: 0.0, v1: 0.03, color: '#2b2d31' }],
      marks: [
        { type: 'patch', u: 0.25, v: 0.5, r: 0.95, text: '神舟' },
        { type: 'text', text: '神舟二十四号', u: 0.75, v: 0.5, h: 1.05, color: '#b3261e', spacing: 1.1 },
      ],
    });
    g.add(mesh(tubeX(R_CORE, R_CORE, o + 30.0, o + 43.5, 48), new THREE.MeshStandardMaterial({ map: skin, roughness: 0.5, metalness: 0.08 })));
    // 主发动机 + 4 台游动发动机
    const eng = [latheX([[o + 28.2, 0.85], [o + 29.1, 0.55], [o + 29.9, 0.34]], 24)];
    for (const [y, z] of [[1.05, 0], [-1.05, 0], [0, 1.05], [0, -1.05]]) {
      const n = latheX([[o + 28.5, 0.26], [o + 29.3, 0.17], [o + 29.9, 0.1]], 14);
      n.translate(0, y, z);
      eng.push(n);
    }
    g.add(mesh(merge(eng), mat.darkMetal));
    // 飞船支架（过渡锥）
    g.add(mesh(latheX([[o + 43.5, R_CORE], [o + 44.8, 1.45]], 40, 0, TAU), mat.white));
    root.add(g);
    parts.stage2 = g;
  }

  // ================= 整流罩（两瓣） =================
  // A 瓣覆盖 -Y 侧（θ∈[0,π]），B 瓣覆盖 +Y 侧（θ∈[π,2π]）
  for (const [name, th0, sgn] of [['fairingA', 0, -1], ['fairingB', Math.PI, 1]]) {
    const g = new THREE.Group();
    g.position.set(49, 0, 0);
    const o = -49;
    const skin = rocketStageTexture({
      C: Math.PI * R_FAIRING, L: 7.2, seed: 13 + sgn,
      marks: sgn > 0
        ? [{ type: 'flag', u: 0.5, v: 0.62, w: 1.7 }, { type: 'text', text: '中国航天', u: 0.5, v: 0.26, h: 0.85, color: '#1b4f9c' }]
        : [{ type: 'text', text: '中国载人航天', u: 0.5, v: 0.42, h: 0.72, color: '#1b4f9c', spacing: 1.12 }],
    });
    const m1 = new THREE.MeshStandardMaterial({ map: skin, roughness: 0.5, metalness: 0.08, side: THREE.DoubleSide });
    const m2 = new THREE.MeshStandardMaterial({ color: 0xf0f0ec, roughness: 0.5, metalness: 0.08, side: THREE.DoubleSide });
    g.add(mesh(tubeX(R_FAIRING, R_FAIRING, o + 44.3, o + 51.5, 32, true, th0, Math.PI), m1));
    g.add(mesh(tubeX(R_FAIRING, 0.74, o + 51.5, o + 54.0, 32, true, th0, Math.PI), m2));
    // 顶部半环封盖（与壳体同角度范围）
    const cap = new THREE.RingGeometry(0.3, 0.74, 24, 1, Math.PI + th0, Math.PI);
    cap.rotateY(Math.PI / 2);
    cap.translate(o + 54.0, 0, 0);
    g.add(mesh(cap, m2));
    // 内部隔框（分离后可见）
    const ribs = [];
    for (const x of [45.2, 48.0, 51.0]) ribs.push(tubeX(R_FAIRING - 0.07, R_FAIRING - 0.07, o + x - 0.06, o + x + 0.06, 24, true, th0, Math.PI));
    g.add(mesh(merge(ribs), mat.steel, { cast: false }));
    root.add(g);
    parts[name] = g;
  }

  // ================= 逃逸塔 =================
  {
    const g = new THREE.Group();
    g.position.set(56, 0, 0);
    const o = -56;
    const truss = [];
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * TAU + Math.PI / 4;
      truss.push(beam([o + 54.0, Math.cos(a) * 0.5, Math.sin(a) * 0.5], [o + 56.0, Math.cos(a) * 0.3, Math.sin(a) * 0.3], 0.07));
    }
    for (let k = 0; k < 4; k++) {
      const a0 = (k / 4) * TAU + Math.PI / 4, a1 = ((k + 1) / 4) * TAU + Math.PI / 4;
      truss.push(beam([o + 54.0, Math.cos(a0) * 0.5, Math.sin(a0) * 0.5], [o + 55.0, Math.cos(a1) * 0.4, Math.sin(a1) * 0.4], 0.05));
      truss.push(beam([o + 55.0, Math.cos(a1) * 0.4, Math.sin(a1) * 0.4], [o + 56.0, Math.cos(a0) * 0.3, Math.sin(a0) * 0.3], 0.05));
    }
    g.add(mesh(merge(truss), mat.steel));
    g.add(mesh(tubeX(0.44, 0.44, o + 56.0, o + 57.4, 24), mat.white));
    g.add(mesh(latheX([[o + 57.4, 0.44], [o + 57.95, 0.24], [o + 58.3, 0.02]], 24), mat.white));
    const noz = [];
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * TAU;
      const n = tubeBetween([o + 56.25, Math.cos(a) * 0.42, Math.sin(a) * 0.42], [o + 55.75, Math.cos(a) * 0.85, Math.sin(a) * 0.85], 0.1, 0.19, 12);
      noz.push(n);
    }
    g.add(mesh(merge(noz), mat.darkMetal));
    root.add(g);
    parts.tower = g;
  }

  // ================= 助推器 ×4 =================
  const boosterDefs = [
    { name: 'booster0', pos: [7.5, 2.8, 0], out: [0, 1, 0] },
    { name: 'booster1', pos: [7.5, 0, 2.8], out: [0, 0, 1] },
    { name: 'booster2', pos: [7.5, -2.8, 0], out: [0, -1, 0] },
    { name: 'booster3', pos: [7.5, 0, -2.8], out: [0, 0, -1] },
  ];
  const boosterSkin = rocketStageTexture({
    C: TAU * R_BOOSTER, L: 12.2, seed: 15,
    bands: [{ v0: 0.93, v1: 1.0, color: '#2b2d31' }, { v0: 0.02, v1: 0.05, checker: true, cols: 8 }],
    marks: [{ type: 'text', text: 'CZ-2F', u: 0.5, v: 0.55, h: 0.75, color: '#1b4f9c', vertical: false }],
  });
  const boosterMat = new THREE.MeshStandardMaterial({ map: boosterSkin, roughness: 0.5, metalness: 0.08 });
  for (const b of boosterDefs) {
    const g = new THREE.Group();
    g.position.set(...b.pos);
    const o = -7.5;
    g.add(mesh(tubeX(R_BOOSTER, R_BOOSTER, o + 0.3, o + 12.5, 32), boosterMat));
    g.add(mesh(latheX([[o + 12.5, R_BOOSTER], [o + 14.1, 0.6], [o + 15.3, 0.1]], 32), mat.white));
    g.add(mesh(latheX([[o - 0.55, 0.64], [o + 0.0, 0.42], [o + 0.3, 0.3]], 20), mat.darkMetal));
    // 尾翼（朝外）
    const fin = box(1.5, 0.07, 1.7, o + 1.1, 0, 0);
    fin.translate(0, R_BOOSTER + 0.75, 0);
    const finG = fin.clone();
    if (b.out[1] === -1) finG.scale(1, -1, 1);
    if (b.out[2] === 1) finG.rotateX(Math.PI / 2);
    if (b.out[2] === -1) finG.rotateX(-Math.PI / 2);
    g.add(mesh(finG, mat.white));
    // 连接杆（朝内）
    const strut = box(0.16, 0.5, 0.16, o + 3.0, -R_BOOSTER - 0.05, 0);
    const strut2 = strut.clone();
    strut2.translate(0, 0, 0);
    strut2.translate(o + 9.5 - o - 3.0, 0, 0);
    const sg = merge([strut, strut2]);
    if (b.out[1] === -1) sg.scale(1, -1, 1);
    if (b.out[2] === 1) sg.rotateX(-Math.PI / 2);
    if (b.out[2] === -1) sg.rotateX(Math.PI / 2);
    g.add(mesh(sg, mat.steel));
    root.add(g);
    parts[b.name] = g;
  }

  // 喷口位置（供尾焰使用，箭体坐标）
  const nozzles = {
    core: [[0, 0.72, 0.72], [0, -0.72, 0.72], [0, 0.72, -0.72], [0, -0.72, -0.72]],
    boosters: boosterDefs.map((b) => [b.pos[0] - 7.5 - 0.55, b.pos[1], b.pos[2]]),
    stage2: [28.2, 0, 0],
  };

  return { group: root, parts, nozzles };
}
