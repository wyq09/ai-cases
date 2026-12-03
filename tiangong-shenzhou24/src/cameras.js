// 机位系统：跟随 / 地面跟踪 / 箭载 / 空间站 / 对接相机 / 全景，以及自动导播
import * as THREE from 'three';
import { clamp, lerp, smoothstep, smootherstep, DEG } from './util.js';
import { T_LIFTOFF, T_TOWER, T_BOOSTER, T_CORE, T_FAIRING, T_SEP, T_SOLAR1, PORT_BODY } from './mission.js';

const CHASE = {
  prelaunch: [200, 8, 120], liftoff: [215, 6, 125], pitchover: [200, 4, 150], tower: [185, 22, 78], booster: [165, -14, 92],
  staging: [150, -22, 96], fairing: [175, 14, 80], insertion: [200, 12, 50], solar: [250, 16, 24], coast: [230, 22, 34],
  burn: [185, -8, 26], phasing: [220, 26, 72], arrival: [205, 14, 44], hold: [205, 14, 44], approach: [200, 10, 38],
  contact: [195, 6, 32], retract: [195, 6, 32], hatch: [190, -4, 28], crew: [190, -4, 28], success: [210, 12, 32],
};
// 空间站机位：[方位角, 仰角, 距离, 可选目标点（站体坐标）]
const STATION = {
  arrival: [55, 10, 62], hold: [50, 4, 48], approach: [40, -6, 36], contact: [35, -16, 27], retract: [35, -16, 25],
  hatch: [30, -20, 21], crew: [30, -20, 21], success: [58, 12, 96, [4, 0, 0]],
};
const PAD_CAM = [150, 3.5, 300];

const v = (a) => new THREE.Vector3(a[0], a[1], a[2]);
const tmpA = new THREE.Vector3(), tmpB = new THREE.Vector3(), tmpC = new THREE.Vector3();
const tmpD = new THREE.Vector3(), tmpE = new THREE.Vector3();

export function createDirector(mission) {
  const T = mission.times;
  const user = { daz: 0, del: 0, zoom: 1, touched: 0 };
  let mode = 'auto';
  let cur = 'pad', prev = null, blend = 1;
  const out = { pos: new THREE.Vector3(), quat: new THREE.Quaternion(), fov: 45, rig: 'pad' };
  const rigOut = () => ({ pos: new THREE.Vector3(), look: new THREE.Vector3(), up: new THREE.Vector3(), fov: 45 });
  const bufA = rigOut(), bufB = rigOut();
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();

  const focus = (f, out) => {
    // 火箭阶段看箭体中部，分离后看飞船中部
    const k = smootherstep(T_SEP, T_SEP + 20, f.st.t);
    tmpA.set(29, 0, 0).applyQuaternion(f.rocketQuat).add(f.rocketPos);
    tmpB.set(4.3, 0, 0).applyQuaternion(f.chaserQuat);
    return out.lerpVectors(tmpA, tmpB, k);
  };
  const orbit = (target, frameX, frameZ, up, az, el, dist, o) => {
    const a = az * DEG, e = el * DEG;
    o.pos.copy(target)
      .addScaledVector(frameX, Math.cos(e) * Math.cos(a) * dist)
      .addScaledVector(frameZ, Math.cos(e) * Math.sin(a) * dist)
      .addScaledVector(up, Math.sin(e) * dist);
    o.look.copy(target);
    o.up.copy(up);
  };

  const rigs = {
    chase(f, o) {
      const p = CHASE[f.st.phase.id] || CHASE.coast;
      const tgt = focus(f, tmpC);
      const az = p[0] + user.daz, el = clamp(p[1] + user.del, -89, 89), dist = p[2] * user.zoom;
      orbit(tgt, f.V, f.N, f.R, az, el, dist, o);
      o.fov = 46;
    },
    pad(f, o) {
      o.pos.set(...PAD_CAM).applyQuaternion(f.siteQuat).add(f.sitePos);
      focus(f, o.look);
      o.up.set(0, 1, 0).applyQuaternion(f.siteQuat);
      const d = o.pos.distanceTo(o.look);
      o.fov = clamp((2 * Math.atan(72 / Math.max(d, 1)) * 180) / Math.PI, 2.2, 46);
    },
    onboard(f, o) {
      if (f.st.t < T_SEP) {
        o.pos.set(29.7, 2.05, 0).applyQuaternion(f.rocketQuat).add(f.rocketPos);
        o.look.set(-1, -0.05, 0).applyQuaternion(f.rocketQuat).add(o.pos);
        o.up.set(0, 1, 0).applyQuaternion(f.rocketQuat);
        o.fov = 74;
      } else {
        o.pos.set(6.2, 1.28, 0.3).applyQuaternion(f.chaserQuat);
        o.look.set(1, -0.06, 0).applyQuaternion(f.chaserQuat).add(o.pos);
        o.up.set(0, 1, 0).applyQuaternion(f.chaserQuat);
        o.fov = 62;
      }
    },
    station(f, o) {
      const p = STATION[f.st.phase.id] || STATION.arrival;
      const tgt = tmpC.set(...(p[3] || PORT_BODY)).applyQuaternion(f.stationQuat).add(f.stationPos);
      const X = tmpA.set(1, 0, 0).applyQuaternion(f.stationQuat);
      const Y = tmpB.set(0, 1, 0).applyQuaternion(f.stationQuat);
      const Z = new THREE.Vector3(0, 0, 1).applyQuaternion(f.stationQuat);
      const az = p[0] + user.daz, el = clamp(p[1] + user.del, -89, 89), dist = p[2] * user.zoom;
      orbit(tgt, X, Z, Y, az, el, dist, o);
      o.fov = 44;
    },
    // 逼近段越肩机位：相机在神舟后侧方，前景是带帆板的飞船、远处是空间站对接口；
    // 逼近轴 = 飞船 → 对接口，相机 up 取站体 X（核心舱轴线），实验舱在画面里左右展开
    approach(f, o) {
      const port = tmpC.set(...PORT_BODY).applyQuaternion(f.stationQuat).add(f.stationPos);
      const range = port.length();
      const A = tmpD.copy(port);
      if (range > 1e-3) A.multiplyScalar(1 / range); else A.set(0, 1, 0).applyQuaternion(f.stationQuat);
      const up = tmpB.set(1, 0, 0).applyQuaternion(f.stationQuat);
      up.addScaledVector(A, -up.dot(A));
      if (up.lengthSq() < 1e-6) up.set(0, 0, 1).applyQuaternion(f.stationQuat).addScaledVector(A, -A.z);
      up.normalize();
      const Z = tmpE.crossVectors(A, up).normalize();
      // 相机落在「对接口 − 逼近轴 × (range + back)」处：即飞船后方 back 米
      const back = range + 26 + 0.06 * range, side = 10, rise = 8;
      const dist = Math.hypot(back, side, rise);
      const az = Math.atan2(side, -back) / DEG, el = Math.asin(rise / dist) / DEG;
      orbit(port, A, Z, up, az + user.daz, clamp(el + user.del, -89, 89), dist * user.zoom, o);
      o.fov = 44;
    },
    dock(f, o) {
      o.pos.set(8.56, 0.0, 0.46).applyQuaternion(f.chaserQuat);
      o.look.set(1, 0, 0).applyQuaternion(f.chaserQuat).add(o.pos);
      o.up.set(0, 1, 0).applyQuaternion(f.chaserQuat);
      o.fov = 44;
    },
    overview(f, o) {
      const tgt = focus(f, tmpC);
      orbit(tgt, f.V, f.N, f.R, -60 + user.daz, clamp(28 + user.del, -89, 89), 2.4e6 * user.zoom, o);
      o.fov = 40;
    },
  };

  function autoRig(t) {
    const range = mission.stateAt(t).tele.range;
    if (t < T_LIFTOFF + 24) return 'pad';
    if (t < T_TOWER - 4) return 'chase';
    if (t < T_BOOSTER - 3) return 'chase';
    if (t < T_CORE + 24) return 'chase';
    if (t < T_FAIRING - 5) return 'onboard';
    if (t < T_SEP + 30) return 'chase';
    if (t < T_SOLAR1 + 80) return 'chase';
    if (t < T.tA - 150) return 'chase';
    if (t < T.tA + 140) return 'chase';
    if (t < T.tB - 1800) return 'overview';
    if (t < T.tB - 40) return 'chase';
    if (t < T.tB + 60) return 'station';       // 抵达停泊点：先给空间站一个特写
    if (t < T.tContact - 18) return range > 45 ? 'approach' : 'dock';
    if (t < T.tHatch1 + 20) return 'station';
    return 'station';                          // 乘组进入 / 任务成功：全景
  }

  const api = {
    user, out,
    get mode() { return mode; },
    setMode(m) { mode = m; if (m !== 'auto') api.setRig(m); },
    setRig(name) { if (name !== cur) { prev = cur; cur = name; blend = 0; } },
    resetUser() { user.daz = 0; user.del = 0; user.zoom = 1; },
    drag(dx, dy) {
      user.daz -= dx * 0.25;
      user.del = clamp(user.del + dy * 0.2, -80, 80);
      user.touched = 4;
    },
    wheel(k) { user.zoom = clamp(user.zoom * Math.exp(k), 0.12, 6); user.touched = 4; },
    update(dt, f) {
      if (mode === 'auto') {
        const want = autoRig(f.st.t);
        if (want !== cur) { prev = cur; cur = want; blend = 0; }
      }
      if (user.touched > 0) user.touched -= dt;
      rigs[cur](f, bufA);
      let o = bufA;
      if (blend < 1 && prev && prev !== cur) {
        blend = Math.min(1, blend + dt / 1.5);
        rigs[prev](f, bufB);
        const k = smootherstep(0, 1, blend);
        o = { pos: bufA.pos.clone().lerp(bufB.pos, 1 - k), look: bufA.look.clone().lerp(bufB.look, 1 - k), up: bufA.up.clone().lerp(bufB.up, 1 - k).normalize(), fov: lerp(bufA.fov, bufB.fov, k) };
      } else blend = 1;
      out.pos.copy(o.pos);
      out.fov = o.fov;
      m4.lookAt(o.pos, o.look, o.up);
      q.setFromRotationMatrix(m4);
      out.quat.copy(q);
      out.rig = cur;
      return out;
    },
  };
  return api;
}
