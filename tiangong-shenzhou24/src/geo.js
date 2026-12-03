// 几何体构造辅助：所有航天器模型以 +X 为纵轴
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const TAU = Math.PI * 2;

// 沿 +X 的圆柱/圆台：x0 处半径 r0，x1 处半径 r1
export function tubeX(r0, r1, x0, x1, seg = 32, open = false, thetaStart = 0, thetaLen = TAU) {
  const g = new THREE.CylinderGeometry(r1, r0, x1 - x0, seg, 1, open, thetaStart, thetaLen);
  g.rotateZ(-Math.PI / 2);
  g.translate((x0 + x1) / 2, 0, 0);
  return g;
}

// 旋转体：profile 为 [x, r] 序列
export function latheX(profile, seg = 32, phiStart = 0, phiLen = TAU) {
  const pts = profile.map(([x, r]) => new THREE.Vector2(Math.max(r, 1e-4), x));
  const g = new THREE.LatheGeometry(pts, seg, phiStart, phiLen);
  g.rotateZ(-Math.PI / 2);
  return g;
}

// 沿任意轴的圆柱（从 p0 到 p1）
export function tubeBetween(p0, p1, r0, r1 = r0, seg = 12) {
  const a = new THREE.Vector3(...p0), b = new THREE.Vector3(...p1);
  const d = new THREE.Vector3().subVectors(b, a);
  const len = d.length();
  const g = new THREE.CylinderGeometry(r1, r0, len, seg, 1, false);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize());
  g.applyQuaternion(q);
  g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
  return g;
}

export function box(w, h, d, x = 0, y = 0, z = 0) {
  const g = new THREE.BoxGeometry(w, h, d);
  g.translate(x, y, z);
  return g;
}

// 沿任意方向的细杆（桁架）
export function beam(p0, p1, t = 0.25) {
  const a = new THREE.Vector3(...p0), b = new THREE.Vector3(...p1);
  const d = new THREE.Vector3().subVectors(b, a);
  const len = d.length();
  const g = new THREE.BoxGeometry(t, len, t);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize());
  g.applyQuaternion(q);
  g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
  return g;
}

export function sphere(r, x = 0, y = 0, z = 0, seg = 16) {
  const g = new THREE.SphereGeometry(r, seg, Math.max(8, seg >> 1));
  g.translate(x, y, z);
  return g;
}

// 圆环（对接环）：轴线沿 X
export function ringX(R, r, x = 0, seg = 40, tubeSeg = 10) {
  const g = new THREE.TorusGeometry(R, r, tubeSeg, seg);
  g.rotateY(Math.PI / 2);
  g.translate(x, 0, 0);
  return g;
}

// 沿任意轴的圆环
export function ringAt(R, r, pos, axis, seg = 40, tubeSeg = 10) {
  const g = new THREE.TorusGeometry(R, r, tubeSeg, seg);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(...axis).normalize());
  g.applyQuaternion(q);
  g.translate(pos[0], pos[1], pos[2]);
  return g;
}

export function merge(list) {
  const g = mergeGeometries(list.filter(Boolean), false);
  for (const x of list) if (x) x.dispose();
  return g;
}

export function mesh(geo, mat, { cast = true, receive = true, name = '' } = {}) {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = cast;
  m.receiveShadow = receive;
  m.name = name;
  return m;
}

// 太空环境下的光照贴图补偿：让金属/白色表面在只有太阳光时也有层次
export const ENV_INTENSITY = 0.35;
