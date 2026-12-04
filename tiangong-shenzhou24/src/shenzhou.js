// 神舟载人飞船模型（本体坐标：+X 指向前端对接环，原点在推进舱后端）
import * as THREE from 'three';
import { tubeX, latheX, box, merge, mesh, ringX, sphere } from './geo.js';
import { moduleTexture } from './textures.js';
import { skinMaterial } from './mats.js';
import { createRcsJet } from './fx.js';
import { CHASER_HD } from './mission.js';

const TAU = Math.PI * 2;
const WING_PANEL = 2.3;

export function createShenzhou(mat) {
  const g = new THREE.Group();
  g.name = 'Shenzhou-24';

  // ---------- 推进舱 ----------
  g.add(mesh(latheX([[0, 1.36], [0.45, 1.25]], 40), mat.gold));
  g.add(mesh(tubeX(1.25, 1.25, 0.45, 1.4, 40), mat.gold2));
  const radTex = moduleTexture({ C: TAU * 1.25, L: 1.6, seed: 31, base: '#f4f4f0', rings: 2, seams: 10, rails: false });
  g.add(mesh(tubeX(1.25, 1.25, 1.4, 3.0, 40), skinMaterial(radTex, { roughness: 0.3 })));
  const noz = [];
  for (const [y, z] of [[0.5, 0.5], [-0.5, 0.5], [0.5, -0.5], [-0.5, -0.5]]) {
    const n = latheX([[-0.5, 0.3], [0.0, 0.2], [0.2, 0.12]], 16);
    n.translate(0, y, z);
    noz.push(n);
  }
  g.add(mesh(merge(noz), mat.darkMetal));
  g.add(mesh(tubeX(1.3, 1.3, 2.95, 3.05, 40), mat.steel));

  // ---------- 返回舱（钟形） ----------
  g.add(mesh(latheX([[3.0, 0.9], [3.12, 1.22], [3.3, 1.25]], 40), mat.heatShield));
  g.add(mesh(latheX([[3.3, 1.25], [4.6, 1.2], [5.5, 0.95]], 40), mat.reentrySkin || (mat.reentrySkin = new THREE.MeshStandardMaterial({ color: 0xcfc9bb, roughness: 0.62, metalness: 0.08 }))));
  // 舷窗
  for (const s of [1, -1]) {
    const w = new THREE.CircleGeometry(0.16, 20);
    w.rotateX(-s * Math.PI / 2);
    w.translate(4.55, s * 1.185, 0);
    g.add(mesh(w, mat.glass, { cast: false }));
  }
  g.add(mesh(tubeX(0.95, 0.95, 5.46, 5.56, 32), mat.steel));

  // ---------- 轨道舱 ----------
  const omTex = moduleTexture({
    C: TAU * 1.125, L: 2.35, seed: 33, base: '#ecebe6', rings: 3, seams: 8,
    marks: [{ type: 'flag', u: 0.25, v: 0.5, w: 0.95 }, { type: 'text', text: '神舟', u: 0.75, v: 0.5, h: 0.55, color: '#1b4f9c', vertical: false }],
  });
  g.add(mesh(tubeX(1.125, 1.125, 5.5, 7.85, 40), skinMaterial(omTex)));
  g.add(mesh(latheX([[7.85, 1.125], [8.2, 0.9], [8.35, 0.62]], 40), mat.offwhite));
  g.add(mesh(tubeX(0.62, 0.62, 8.3, CHASER_HD, 32), mat.steel));
  // 交会对接天线
  for (const s of [1, -1]) {
    const a = latheX([[0, 0.02], [0.35, 0.2]], 14);
    a.rotateZ(-Math.PI / 2);
    a.rotateX(s * 0.5);
    a.translate(7.0, 0, s * 1.13);
    g.add(mesh(a, mat.white));
  }
  // 舱门（侧向）
  const hatch = new THREE.CircleGeometry(0.36, 24);
  hatch.rotateX(Math.PI / 2);
  hatch.translate(6.6, 0, 1.127);
  g.add(mesh(hatch, mat.gray, { cast: false }));
  // 交会灯
  const lg = new THREE.Mesh(sphere(0.045, 7.6, 1.14, 0.2, 8), mat.lightGreen);
  const lr = new THREE.Mesh(sphere(0.045, 7.6, -1.14, -0.2, 8), mat.lightRed);
  g.add(lg, lr);

  // ---------- 对接环（可伸缩） ----------
  const ring = new THREE.Group();
  ring.position.set(CHASER_HD, 0, 0);
  {
    const geos = [ringX(0.5, 0.032, 0, 48, 8)];
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * TAU;
      const p = box(0.16, 0.1, 0.02, 0.08, 0, 0);
      p.rotateZ(-0.5);
      p.translate(0, 0.5, 0);
      p.rotateX(a);
      geos.push(p);
      const s = box(0.03, 0.03, 0.03, -0.15, 0.5, 0);
      s.rotateX(a);
      geos.push(s);
    }
    ring.add(mesh(merge(geos), mat.steel));
  }
  g.add(ring);

  // ---------- 太阳翼（Z 形折叠，三折） ----------
  const panelMats = [mat.frame, mat.frame, mat.frame, mat.frame, mat.solar, mat.kapton];
  const mkPanel = (y0) => {
    const pg = new THREE.BoxGeometry(1.9, WING_PANEL, 0.045);
    pg.translate(0, y0 + WING_PANEL / 2, 0);
    const m = new THREE.Mesh(pg, panelMats);
    m.castShadow = true; m.receiveShadow = true;
    return m;
  };
  const wings = [];
  for (const s of [1, -1]) {
    const wing = new THREE.Group();
    wing.position.set(2.75, s * 1.32, 0);
    wing.add(mesh(box(0.12, 0.4, 0.12, 0, s * 0.2, 0), mat.frame));
    wing.add(mkPanel(s * 0.4));
    const h1 = new THREE.Group();
    h1.position.set(s * 0.07, s * (0.4 + WING_PANEL + 0.05), 0);
    h1.add(mkPanel(0));
    const h2 = new THREE.Group();
    h2.position.set(-s * 0.07, s * (WING_PANEL + 0.05), 0);
    h2.add(mkPanel(0));
    h1.add(h2);
    wing.add(h1);
    g.add(wing);
    wings.push({ wing, h1, h2, s });
  }

  // ---------- RCS 姿控与制动喷口 ----------
  const rcsBrake = [], rcsAtt = [];
  for (const [y, z] of [[1.27, 0], [-1.27, 0], [0, 1.27], [0, -1.27]]) {
    const j = createRcsJet({ length: 1.8, r0: 0.035, r1: 0.36 });
    j.mesh.position.set(2.8, y, z);
    j.mesh.rotation.z = -Math.PI / 2; // 朝 +X 制动喷气
    g.add(j.mesh);
    rcsBrake.push(j);
  }
  for (const [rx, py, pz] of [
    [0, 1.28, 0],
    [Math.PI, -1.28, 0],
    [Math.PI / 2, 0, 1.28],
    [-Math.PI / 2, 0, -1.28],
  ]) {
    const j = createRcsJet({ length: 1.4, r0: 0.03, r1: 0.28 });
    j.mesh.position.set(0.75, py, pz);
    j.mesh.rotation.x = rx;
    g.add(j.mesh);
    rcsAtt.push(j);
  }

  const api = {
    group: g,
    ring,
    enginePoint: [0, 0, 0],
    hdPoint: [CHASER_HD, 0, 0],
    // f: 0 收拢 → 1 展开
    setSolar(f) {
      const fold = 1 - f;
      for (const w of wings) {
        w.wing.rotation.z = w.s * fold * (Math.PI / 2) * 0.985;
        w.h1.rotation.z = -w.s * fold * Math.PI;
        w.h2.rotation.z = w.s * fold * Math.PI;
      }
    },
    setRing(ext) {
      ring.position.x = CHASER_HD + ext;
    },
    setRcs(level, mode, time) {
      for (let i = 0; i < rcsBrake.length; i++) {
        const j = rcsBrake[i];
        const p = mode === 'brake' ? level : 0;
        j.mesh.visible = p > 0.02;
        j.uniforms.uPower.value = p;
        j.uniforms.uTime.value = time;
      }
      for (let i = 0; i < rcsAtt.length; i++) {
        const j = rcsAtt[i];
        const on = mode === 'slew' ? (i % 2 === 0 ? level : level * 0.4) : mode === 'brake' && i === 1 ? level * 0.55 : 0;
        j.mesh.visible = on > 0.02;
        j.uniforms.uPower.value = on;
        j.uniforms.uTime.value = time;
      }
    },
  };
  api.setSolar(0);
  api.setRing(0);
  return api;
}
