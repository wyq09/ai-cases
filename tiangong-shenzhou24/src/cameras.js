// 机位系统：跟随 / 地面跟踪 / 箭载 / 空间站 / 对接相机 / 全景，以及自动导播
import * as THREE from 'three';
import { clamp, lerp, smootherstep, DEG } from './util.js';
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

const tmpA = new THREE.Vector3(), tmpB = new THREE.Vector3(), tmpC = new THREE.Vector3();
const tmpD = new THREE.Vector3(), tmpE = new THREE.Vector3(), tmpZ = new THREE.Vector3();
const tmpOffA = new THREE.Vector3(), tmpOffB = new THREE.Vector3();
const tmpDirA = new THREE.Vector3(), tmpDirB = new THREE.Vector3(), tmpDir = new THREE.Vector3();
const tmpLook = new THREE.Vector3(), tmpUp = new THREE.Vector3();
const m4 = new THREE.Matrix4(), m4A = new THREE.Matrix4(), m4B = new THREE.Matrix4();
const qA = new THREE.Quaternion(), qB = new THREE.Quaternion(), qAxis = new THREE.Quaternion();

function shortAngleLerp(cur, target, alpha) {
  const diff = ((target - cur + 540) % 360) - 180;
  return cur + diff * alpha;
}

export function createDirector(mission) {
  const T = mission.times;
  const user = { daz: 0, del: 0, zoom: 1, touched: 0 };
  const curUser = { daz: 0, del: 0, zoom: 1 };
  let mode = 'auto';
  let cur = 'pad', prev = null, blend = 1, snapped = true;
  const out = { pos: new THREE.Vector3(), quat: new THREE.Quaternion(), fov: 45, rig: 'pad' };
  const rigOut = () => ({ pos: new THREE.Vector3(), look: new THREE.Vector3(), up: new THREE.Vector3(), fov: 45 });
  const bufA = rigOut(), bufB = rigOut();

  const smoothChase = { az: 200, el: 8, dist: 120, init: false };
  const smoothStation = { az: 55, el: 10, dist: 62, lx: PORT_BODY[0], ly: PORT_BODY[1], lz: PORT_BODY[2], init: false };

  const focus = (f, target) => {
    const k = smootherstep(T_SEP, T_SEP + 20, f.st.t);
    tmpA.set(29, 0, 0).applyQuaternion(f.rocketQuat).add(f.rocketPos);
    tmpB.set(4.3, 0, 0).applyQuaternion(f.chaserQuat);
    return target.lerpVectors(tmpA, tmpB, k);
  };
  const orbit = (target, frameX, frameZ, up, az, el, dist, o) => {
    const a = az * DEG, e = el * DEG;
    const ce = Math.cos(e);
    o.pos.copy(target)
      .addScaledVector(frameX, ce * Math.cos(a) * dist)
      .addScaledVector(frameZ, ce * Math.sin(a) * dist)
      .addScaledVector(up, Math.sin(e) * dist);
    o.look.copy(target);
    o.up.copy(up);
  };

  const rigs = {
    chase(f, o, dt, fovScale, distScale) {
      const p = CHASE[f.st.phase.id] || CHASE.coast;
      if (!smoothChase.init) {
        smoothChase.az = p[0]; smoothChase.el = p[1]; smoothChase.dist = p[2]; smoothChase.init = true;
      } else if (dt > 0) {
        const a = 1 - Math.exp(-dt * 2.6);
        smoothChase.az = shortAngleLerp(smoothChase.az, p[0], a);
        smoothChase.el = lerp(smoothChase.el, p[1], a);
        smoothChase.dist = lerp(smoothChase.dist, p[2], a);
      }
      const tgt = focus(f, tmpC);
      const az = smoothChase.az + curUser.daz;
      const el = clamp(smoothChase.el + curUser.del, -89, 89);
      const dist = smoothChase.dist * curUser.zoom * distScale;
      orbit(tgt, f.V, f.N, f.R, az, el, dist, o);
      o.fov = clamp(46 * fovScale, 20, 68);
    },
    pad(f, o, _dt, fovScale, distScale) {
      o.pos.set(PAD_CAM[0] * distScale, PAD_CAM[1], PAD_CAM[2] * distScale).applyQuaternion(f.siteQuat).add(f.sitePos);
      focus(f, o.look);
      o.up.set(0, 1, 0).applyQuaternion(f.siteQuat);
      const d = o.pos.distanceTo(o.look);
      o.fov = clamp(((2 * Math.atan(72 / Math.max(d, 1)) * 180) / Math.PI) * fovScale, 2.4, 58);
    },
    onboard(f, o, _dt, fovScale) {
      if (f.st.t < T_SEP) {
        o.pos.set(29.7, 2.05, 0).applyQuaternion(f.rocketQuat).add(f.rocketPos);
        o.look.set(-1, -0.05, 0).applyQuaternion(f.rocketQuat).add(o.pos);
        o.up.set(0, 1, 0).applyQuaternion(f.rocketQuat);
        o.fov = clamp(74 * fovScale, 40, 88);
      } else {
        o.pos.set(6.2, 1.28, 0.3).applyQuaternion(f.chaserQuat);
        o.look.set(1, -0.06, 0).applyQuaternion(f.chaserQuat).add(o.pos);
        o.up.set(0, 1, 0).applyQuaternion(f.chaserQuat);
        o.fov = clamp(62 * fovScale, 40, 78);
      }
    },
    station(f, o, dt, fovScale, distScale) {
      const p = STATION[f.st.phase.id] || STATION.arrival;
      const lp = p[3] || PORT_BODY;
      if (!smoothStation.init) {
        smoothStation.az = p[0]; smoothStation.el = p[1]; smoothStation.dist = p[2];
        smoothStation.lx = lp[0]; smoothStation.ly = lp[1]; smoothStation.lz = lp[2];
        smoothStation.init = true;
      } else if (dt > 0) {
        const a = 1 - Math.exp(-dt * 2.4);
        smoothStation.az = shortAngleLerp(smoothStation.az, p[0], a);
        smoothStation.el = lerp(smoothStation.el, p[1], a);
        smoothStation.dist = lerp(smoothStation.dist, p[2], a);
        smoothStation.lx = lerp(smoothStation.lx, lp[0], a);
        smoothStation.ly = lerp(smoothStation.ly, lp[1], a);
        smoothStation.lz = lerp(smoothStation.lz, lp[2], a);
      }
      const tgt = tmpC.set(smoothStation.lx, smoothStation.ly, smoothStation.lz).applyQuaternion(f.stationQuat).add(f.stationPos);
      const X = tmpA.set(1, 0, 0).applyQuaternion(f.stationQuat);
      const Y = tmpB.set(0, 1, 0).applyQuaternion(f.stationQuat);
      const Z = tmpZ.set(0, 0, 1).applyQuaternion(f.stationQuat);
      const az = smoothStation.az + curUser.daz;
      const el = clamp(smoothStation.el + curUser.del, -89, 89);
      const dist = smoothStation.dist * curUser.zoom * distScale;
      orbit(tgt, X, Z, Y, az, el, dist, o);
      o.fov = clamp(44 * fovScale, 20, 68);
    },
    // 逼近段越肩机位：相机在神舟后侧方，前景是带帆板的飞船、远处是空间站对接口
    approach(f, o, _dt, fovScale, distScale) {
      const port = tmpC.set(...PORT_BODY).applyQuaternion(f.stationQuat).add(f.stationPos);
      const range = port.length();
      const A = tmpD.copy(port);
      if (range > 1e-3) A.multiplyScalar(1 / range); else A.set(0, 1, 0).applyQuaternion(f.stationQuat);
      const up = tmpB.set(1, 0, 0).applyQuaternion(f.stationQuat);
      up.addScaledVector(A, -up.dot(A));
      if (up.lengthSq() < 1e-6) up.set(0, 0, 1).applyQuaternion(f.stationQuat).addScaledVector(A, -A.z);
      up.normalize();
      const Z = tmpE.crossVectors(A, up).normalize();
      const back = range + 26 + 0.06 * range, side = 10, rise = 8;
      const dist = Math.hypot(back, side, rise);
      const az = Math.atan2(side, -back) / DEG, el = Math.asin(rise / dist) / DEG;
      orbit(port, A, Z, up, az + curUser.daz, clamp(el + curUser.del, -89, 89), dist * curUser.zoom * distScale, o);
      o.fov = clamp(44 * fovScale, 20, 68);
    },
    dock(f, o, _dt, fovScale) {
      o.pos.set(8.56, 0.0, 0.18).applyQuaternion(f.chaserQuat);
      const focusDist = Math.max(3.5, f.st.tele.range);
      o.look.set(8.56 + focusDist, 0.0, 0.0).applyQuaternion(f.chaserQuat);
      o.up.set(0, 1, 0).applyQuaternion(f.chaserQuat);
      o.fov = clamp(44 * fovScale, 20, 64);
    },
    overview(f, o, _dt, fovScale, distScale) {
      const tgt = focus(f, tmpC);
      orbit(tgt, f.V, f.N, f.R, -60 + curUser.daz, clamp(28 + curUser.del, -89, 89), 2.4e6 * curUser.zoom * distScale, o);
      o.fov = clamp(40 * fovScale, 20, 64);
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
    if (t < T.tB + 60) return 'station';
    if (t < T.tContact - 18) return range > 45 ? 'approach' : 'dock';
    if (t < T.tHatch1 + 20) return 'station';
    return 'station';
  }

  const api = {
    user, out,
    get mode() { return mode; },
    setMode(m) { mode = m; if (m !== 'auto') api.setRig(m); },
    setRig(name) { if (name !== cur && rigs[name]) { prev = cur; cur = name; blend = 0; } },
    resetUser() { user.daz = 0; user.del = 0; user.zoom = 1; },
    snap() {
      snapped = true;
      smoothChase.init = false;
      smoothStation.init = false;
      blend = 1;
      prev = null;
      curUser.daz = user.daz;
      curUser.del = user.del;
      curUser.zoom = user.zoom;
    },
    drag(dx, dy) {
      user.daz -= dx * 0.25;
      user.del = clamp(user.del + dy * 0.2, -80, 80);
      user.touched = 4;
    },
    wheel(k) { user.zoom = clamp(user.zoom * Math.exp(k), 0.12, 6); user.touched = 4; },
    update(dt, f, aspect = 16 / 9) {
      if (mode === 'auto') {
        const want = autoRig(f.st.t);
        if (want !== cur) {
          if (snapped) { cur = want; prev = null; blend = 1; }
          else { prev = cur; cur = want; blend = 0; }
        }
      }
      snapped = false;
      if (user.touched > 0) user.touched = Math.max(0, user.touched - dt);
      const ua = dt > 0 ? 1 - Math.exp(-dt * 10) : 1;
      curUser.daz += (user.daz - curUser.daz) * ua;
      curUser.del += (user.del - curUser.del) * ua;
      curUser.zoom = Math.exp(lerp(Math.log(curUser.zoom), Math.log(user.zoom), ua));

      const fovScale = aspect < 1 ? clamp(1 + (1 - aspect) * 0.40, 1, 1.30) : 1;
      const distScale = aspect < 1 ? clamp(1 + (1 - aspect) * 0.52, 1, 1.36) : 1;

      rigs[cur](f, bufA, dt, fovScale, distScale);
      m4A.lookAt(bufA.pos, bufA.look, bufA.up);
      qA.setFromRotationMatrix(m4A);

      if (blend < 1 && prev && prev !== cur) {
        blend = Math.min(1, blend + dt / 1.5);
        rigs[prev](f, bufB, dt, fovScale, distScale);
        m4B.lookAt(bufB.pos, bufB.look, bufB.up);
        qB.setFromRotationMatrix(m4B);

        const k = smootherstep(0, 1, blend);
        tmpLook.lerpVectors(bufB.look, bufA.look, k);
        tmpOffA.subVectors(bufA.pos, bufA.look);
        tmpOffB.subVectors(bufB.pos, bufB.look);
        const dA = Math.max(tmpOffA.length(), 0.05);
        const dB = Math.max(tmpOffB.length(), 0.05);
        const ratio = Math.max(dA, dB) / Math.min(dA, dB);
        const dist = ratio > 4
          ? Math.exp(lerp(Math.log(dB), Math.log(dA), k))
          : lerp(dB, dA, k);
        tmpDirA.copy(tmpOffA).multiplyScalar(1 / dA);
        tmpDirB.copy(tmpOffB).multiplyScalar(1 / dB);
        const dot = clamp(tmpDirB.dot(tmpDirA), -1, 1);
        if (dot < -0.995) {
          tmpUp.set(0, 1, 0);
          if (Math.abs(tmpDirB.dot(tmpUp)) > 0.9) tmpUp.set(1, 0, 0);
          tmpZ.crossVectors(tmpDirB, tmpUp).normalize();
          qAxis.setFromAxisAngle(tmpZ, Math.PI * k);
          tmpDir.copy(tmpDirB).applyQuaternion(qAxis);
        } else {
          tmpDir.lerpVectors(tmpDirB, tmpDirA, k).normalize();
        }
        out.pos.copy(tmpLook).addScaledVector(tmpDir, dist);
        out.quat.copy(qB).slerp(qA, k);
        out.fov = lerp(bufB.fov, bufA.fov, k);
      } else {
        blend = 1;
        out.pos.copy(bufA.pos);
        out.quat.copy(qA);
        out.fov = bufA.fov;
      }
      out.rig = cur;
      return out;
    },
  };
  return api;
}
