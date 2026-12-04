// 任务数学模型：神舟二十四号从酒泉发射 → 入轨 → 轨道追赶 → 交会 → 对接天宫空间站
// 纯数学模块（无 three 依赖），单位：km / s / rad；近景模型用米。
//
// 坐标系（与 three.js 一致，Y 轴指向北极）：
//   ECEF：p = (cosφ cosλ, sinφ, -cosφ sinλ) * r
//   ECI ：ECEF 绕 +Y 轴旋转 θ(t) = OMEGA_E * t
// 轨道面内用二维坐标 (X, Y)（ê1 = 升交点方向，ê2 = 运动方向 90°）。

import { DEG, TAU, clamp, lerp, smoothstep, smootherstep, v3, m3, quat, pchip } from './util.js';

export const R_E = 6371.0;
export const MU = 398600.4418;
export const OMEGA_E = 7.2921159e-5; // rad/s

export const SITE = { lat: 40.9606 * DEG, lon: 100.2914 * DEG, name: '酒泉卫星发射中心' };
export const STATION_ALT = 390; // 天宫轨道高度 km
export const INCL = 41.47 * DEG; // 轨道倾角
export const SUN_DECL = 10 * DEG;
export const SUN_LON = SITE.lon - 30 * DEG; // 发射时太阳在发射场以西 30°（当地约 14:00），保证发射与对接都在日照区

// 空间站本体坐标系（米）：X = 速度方向（天和核心舱轴线），Y = 天顶，Z = X × Y
// 径向（对地）对接端口位置：节点舱下方
export const PORT_BODY = [14.6, -1.9, 0];
export const CHASER_RING_EXT = 0.3; // 神舟对接环伸出量（米）
export const STATION_RING_EXT = 0.25; // 空间站端口对接环伸出量（米）
export const CONTACT_GAP = CHASER_RING_EXT + STATION_RING_EXT - 0.1; // 接触时两硬对接面间距
export const CHASER_HD = 8.5; // 神舟硬对接面到飞船坐标原点的距离（米，沿本体 +X）
export const STACK_OFFSET = 44.8; // 神舟在火箭上的安装位置（箭体 X，米）

export const T_IGNITION = -3;
export const T_LIFTOFF = 0;
export const T_PITCH = 12;
export const T_TOWER = 120;
export const T_BOOSTER = 152;
export const T_CORE = 158;
export const T_FAIRING = 200;
export const T_MECO = 580;
export const T_SEP = 590;
export const T_SOLAR0 = 640;
export const T_SOLAR1 = 760;
export const PHASING_K = 1; // 调相轨道圈数（到达远地点前再飞 K 圈）
export const HOLD_RANGE = 200; // 停泊点距离（米）
export const T_HOLD_DUR = 300; // 停泊前转移段
export const T_HOLD_LEN = 120; // 停泊时长

// ---------- 基础变换 ----------
export function llUnit(lat, lon) {
  const c = Math.cos(lat);
  return [c * Math.cos(lon), Math.sin(lat), -c * Math.sin(lon)];
}
export function unitToLL(v) {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return { lat: Math.asin(clamp(v[1] / l, -1, 1)), lon: Math.atan2(-v[2], v[0]) };
}
export function rotY(v, a) {
  const c = Math.cos(a), s = Math.sin(a);
  return [v[0] * c + v[2] * s, v[1], -v[0] * s + v[2] * c];
}
export const earthAngle = (t) => OMEGA_E * t;
// 用于 ECI ↔ ECEF 的自转角：上升段（0 ≤ t < T_SEP）冻结。
// 上升段的速度关键帧是按「相对地面」给定的（起飞时速度为 0），冻结自转后箭体起飞后
// 始终在发射台正上方，不会因为地球自转而与发射场错位；之后的自转角与真实值只差一个常数。
export const earthAngleEff = (t) => (t < 0 ? earthAngle(t) : t < T_SEP ? 0 : earthAngle(t - T_SEP));
export const ecefToEci = (p, t) => rotY(p, earthAngle(t));
export const eciToEcef = (p, t) => rotY(p, -earthAngleEff(t));

// ---------- 轨道面 ----------
function buildPlane() {
  const s = llUnit(SITE.lat, SITE.lon);
  const A = s[0], B = s[2];
  const rho = Math.hypot(A, B);
  const rhs = -s[1] / Math.tan(INCL);
  const alpha = Math.atan2(A, B);
  const d = Math.acos(clamp(rhs / rho, -1, 1));
  for (const sgn of [1, -1]) {
    const Om = alpha + sgn * d;
    const e1 = [Math.cos(Om), 0, -Math.sin(Om)];
    const n = [Math.sin(INCL) * Math.sin(Om), Math.cos(INCL), Math.sin(INCL) * Math.cos(Om)];
    const e2 = v3.cross(n, e1);
    const uSite = Math.atan2(v3.dot(s, e2), v3.dot(s, e1));
    if (Math.cos(uSite) > 0) return { Om, e1, e2, n, uSite };
  }
  throw new Error('轨道面求解失败');
}

// ---------- 二体 RK4（轨道面内二维） ----------
function deriv2(s) {
  const r2 = s[0] * s[0] + s[1] * s[1];
  const k = -MU / (r2 * Math.sqrt(r2));
  return [s[2], s[3], k * s[0], k * s[1]];
}
function rk4_2(s, dt) {
  const k1 = deriv2(s);
  const k2 = deriv2([s[0] + k1[0] * dt * 0.5, s[1] + k1[1] * dt * 0.5, s[2] + k1[2] * dt * 0.5, s[3] + k1[3] * dt * 0.5]);
  const k3 = deriv2([s[0] + k2[0] * dt * 0.5, s[1] + k2[1] * dt * 0.5, s[2] + k2[2] * dt * 0.5, s[3] + k2[3] * dt * 0.5]);
  const k4 = deriv2([s[0] + k3[0] * dt, s[1] + k3[1] * dt, s[2] + k3[2] * dt, s[3] + k3[3] * dt]);
  const o = new Array(4);
  for (let i = 0; i < 4; i++) o[i] = s[i] + (dt / 6) * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]);
  return o;
}
// 三维（用于分离物）
function deriv3(p) {
  const r2 = p[0] * p[0] + p[1] * p[1] + p[2] * p[2];
  const k = -MU / (r2 * Math.sqrt(r2));
  return [p[3], p[4], p[5], k * p[0], k * p[1], k * p[2]];
}
function rk4_3(s, dt) {
  const k1 = deriv3(s);
  const a2 = s.map((v, i) => v + k1[i] * dt * 0.5);
  const k2 = deriv3(a2);
  const a3 = s.map((v, i) => v + k2[i] * dt * 0.5);
  const k3 = deriv3(a3);
  const a4 = s.map((v, i) => v + k3[i] * dt);
  const k4 = deriv3(a4);
  return s.map((v, i) => v + (dt / 6) * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]));
}

// 分段轨迹表：按时间线性插值
class Traj {
  constructor() { this.ts = []; this.ss = []; }
  push(t, s) { this.ts.push(t); this.ss.push(s); }
  at(t) {
    const ts = this.ts, n = ts.length;
    if (t <= ts[0]) return this.ss[0];
    if (t >= ts[n - 1]) return this.ss[n - 1];
    let lo = 0, hi = n - 1;
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (ts[mid] <= t) lo = mid; else hi = mid; }
    const f = (t - ts[lo]) / (ts[hi] - ts[lo]);
    const a = this.ss[lo], b = this.ss[hi];
    return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f, a[3] + (b[3] - a[3]) * f];
  }
}

export function createMission() {
  const plane = buildPlane();
  const sunDir = llUnit(SUN_DECL, SUN_LON);
  const { e1, e2, uSite } = plane;
  const toEci = (X, Y) => [e1[0] * X + e2[0] * Y, e1[1] * X + e2[1] * Y, e1[2] * X + e2[2] * Y];
  const dirEci = (th) => toEci(Math.cos(th), Math.sin(th));

  // ---------- 上升段：速度 v(t) 与航迹角 γ(t) 关键帧 → 积分得到高度与航程 ----------
  const vK = pchip(
    [0, 12, 30, 60, 90, 120, 152, 158, 200, 260, 330, 400, 470, 540, 580, 590],
    [0, 0.05, 0.15, 0.33, 0.6, 0.95, 1.42, 1.52, 2.2, 3.2, 4.3, 5.45, 6.5, 7.35, 7.77, 7.79],
  );
  const gK = pchip(
    [0, 12, 30, 60, 90, 120, 152, 158, 200, 260, 330, 400, 470, 540, 580, 590],
    [90, 90, 80, 62, 47, 36, 26, 24.5, 17.4, 10.4, 5.8, 2.95, 1.2, 0.3, 0, 0].map((d) => d * DEG),
  );
  const ASC_DT = 0.05;
  const ascN = Math.round(T_SEP / ASC_DT);
  const ascAlt = new Float64Array(ascN + 1), ascDr = new Float64Array(ascN + 1), ascQ = new Float64Array(ascN + 1);
  let h = 0, th = 0, qMax = 0, tMaxQ = 0;
  for (let i = 1; i <= ascN; i++) {
    const t = (i - 0.5) * ASC_DT;
    const v = vK(t), g = gK(t);
    // 水平速度按当地半径换算成地心角速度，保证位置导数与速度矢量一致
    h += v * Math.sin(g) * ASC_DT;
    th += ((v * Math.cos(g)) / (R_E + h)) * ASC_DT;
    ascAlt[i] = h; ascDr[i] = th * R_E;
    const rho = 1.225 * Math.exp(-h / 8.5);
    const q = 0.5 * rho * v * v * 1000; // kPa
    ascQ[i] = q;
    if (q > qMax) { qMax = q; tMaxQ = i * ASC_DT; }
  }
  const ascAt = (t) => {
    const x = clamp(t / ASC_DT, 0, ascN), i = Math.min(Math.floor(x), ascN - 1), f = x - i;
    return { alt: ascAlt[i] + (ascAlt[i + 1] - ascAlt[i]) * f, dr: ascDr[i] + (ascDr[i + 1] - ascDr[i]) * f };
  };
  // 上升段状态（ECI）
  function ascentState(t) {
    const tt = clamp(t, 0, T_SEP);
    const { alt, dr: d } = ascAt(tt);
    const v = tt > 0 ? vK(tt) : 0, g = tt > 0 ? gK(tt) : Math.PI / 2;
    const th = uSite + d / R_E; // d = 地心角 * R_E
    const r = R_E + alt;
    const rh = [Math.cos(th), Math.sin(th)];
    const vr = v * Math.sin(g), vh = v * Math.cos(g);
    const p2 = [r * rh[0], r * rh[1]];
    const v2 = [vr * rh[0] - vh * rh[1], vr * rh[1] + vh * rh[0]];
    return { p2, v2, th, r, vr, vh, alt, dr: d, v, gamma: g };
  }

  // ---------- 入轨后：轨道面内二维积分 + 两次点火 ----------
  const s0 = ascentState(T_SEP);
  const coast1 = new Traj(); // 入轨 → 第一次点火（近地点）
  const coast2 = new Traj(); // 调相轨道 → 远地点（圆化点火）
  const coast3 = new Traj(); // 圆化后（供停泊段衔接）
  const DT = 0.5;
  let st = s0.p2.concat(s0.v2);
  let t = T_SEP;
  coast1.push(t, st);
  let tA = 0, stA = null, dvA = 0, Tc = 0, aPhase = 0, rpA = 0;
  {
    // 找入轨后第一次过近地点（r·v 由负变正）
    let prev = st, prevT = t;
    while (t < T_SEP + 20000) {
      const cur = rk4_2(prev, DT);
      const d0 = prev[0] * prev[2] + prev[1] * prev[3];
      const d1 = cur[0] * cur[2] + cur[1] * cur[3];
      if (d1 >= 0 && d0 < 0 && t > T_SEP + 60) {
        let lo = 0, hi = DT, s = prev;
        for (let k = 0; k < 40; k++) {
          const mid = (lo + hi) / 2, sm = rk4_2(prev, mid);
          if (sm[0] * sm[2] + sm[1] * sm[3] < 0) lo = mid; else hi = mid;
        }
        tA = prevT + (lo + hi) / 2;
        stA = rk4_2(prev, (lo + hi) / 2);
        break;
      }
      prev = cur; prevT += DT; t = prevT;
      coast1.push(t, cur);
    }
    if (!stA) throw new Error('未找到近地点');
    const r_p = Math.hypot(stA[0], stA[1]);
    const v_p = Math.hypot(stA[2], stA[3]);
    const r_a = R_E + STATION_ALT - HOLD_RANGE / 1000;
    aPhase = (r_p + r_a) / 2;
    Tc = TAU * Math.sqrt((aPhase * aPhase * aPhase) / MU);
    const v_pNew = Math.sqrt(MU * (2 / r_p - 1 / aPhase));
    dvA = v_pNew - v_p;
    rpA = r_p;
    const k = v_pNew / v_p;
    stA = [stA[0], stA[1], stA[2] * k, stA[3] * k];
  }
  const tB = tA + (PHASING_K + 0.5) * Tc;
  {
    let s = stA, tt = tA;
    coast2.push(tt, s);
    while (tt < tB - 1e-6) {
      const step = Math.min(DT, tB - tt);
      s = rk4_2(s, step); tt += step;
      coast2.push(tt, s);
    }
    // 远地点圆化点火
    const r = Math.hypot(s[0], s[1]);
    const v = Math.hypot(s[2], s[3]);
    const vc = Math.sqrt(MU / r);
    const k = vc / v;
    s = [s[0], s[1], s[2] * k, s[3] * k];
    coast3.push(tB, s);
    tt = tB;
    for (let i = 0; i < 240; i++) { s = rk4_2(s, DT); tt += DT; coast3.push(tt, s); }
  }
  const dvB = Math.sqrt(MU / (R_E + STATION_ALT - HOLD_RANGE / 1000)) - Math.sqrt(MU * (2 / (R_E + STATION_ALT - HOLD_RANGE / 1000) - 1 / aPhase));

  // ---------- 空间站轨道：圆轨道，相位由追赶轨迹决定（保证远地点时空间站正好在正上方） ----------
  const rS = R_E + STATION_ALT;
  const nS = Math.sqrt(MU / (rS * rS * rS));
  const sB = coast2.at(tB);
  const thB = Math.atan2(sB[1], sB[0]);
  const uS0 = thB - nS * tB;
  const stationAt = (tt) => {
    const u = uS0 + nS * tt;
    const c = Math.cos(u), sn = Math.sin(u);
    const p2 = [rS * c, rS * sn];
    const v2 = [-rS * nS * sn, rS * nS * c];
    const pos = toEci(p2[0], p2[1]);
    const vel = toEci(v2[0], v2[1]);
    const R = v3.norm(pos), V = v3.norm(vel), N = v3.cross(R, V);
    const quatS = quat.fromBasis(V, R, v3.cross(V, R)); // X=速度方向, Y=天顶, Z=X×Y=-N
    const port = v3.add(pos, v3.add(v3.mul(V, PORT_BODY[0] / 1000), v3.mul(R, PORT_BODY[1] / 1000)));
    return { pos, vel, R, V, N, quat: quatS, port, u, p2, v2 };
  };

  // ---------- 停泊 → 最终逼近 → 对接（相对端口的 LVLH 坐标，米） ----------
  const stB = stationAt(tB);
  const chB = coast3.at(tB), chB1 = coast3.at(tB + 1);
  const relPos = (c, s) => {
    const d = v3.sub(c, s.pos);
    return [v3.dot(d, s.R) * 1000, v3.dot(d, s.V) * 1000, v3.dot(d, s.N) * 1000];
  };
  const relB = relPos(toEci(chB[0], chB[1]), stB);
  const relB1 = relPos(toEci(chB1[0], chB1[1]), stationAt(tB + 1));
  // 停泊段以「神舟硬对接面」相对「空间站端口硬对接面」的 LVLH 坐标为准
  const rel0 = [relB[0] - PORT_BODY[1] + CHASER_HD, relB[1] - PORT_BODY[0], relB[2]];
  const relV0 = v3.sub(relB1, relB);
  const TAU_DECAY = 8;
  const rel1 = v3.add(rel0, v3.mul(relV0, TAU_DECAY));
  const holdPos = [-HOLD_RANGE, 0, 0];
  const tHold = tB + T_HOLD_DUR;
  const tApp = tHold + T_HOLD_LEN;
  // 逼近速度曲线：25 m 外 0.2 m/s，之后线性减速到 0.05 m/s
  const closeSpeed = (r) => (r >= 25 ? 0.2 : 0.05 + 0.15 * (r / 25));
  const APP_DT = 0.25;
  const appR = [HOLD_RANGE], appT = [0];
  {
    let r = HOLD_RANGE, tt = 0;
    while (r > CONTACT_GAP) {
      const k1 = closeSpeed(r), k2 = closeSpeed(r - k1 * APP_DT * 0.5);
      r -= k2 * APP_DT; tt += APP_DT;
      appR.push(r); appT.push(tt);
    }
  }
  const appDur = appT[appT.length - 1];
  const tContact = tApp + appDur;
  const rangeAt = (tau) => {
    if (tau <= 0) return HOLD_RANGE;
    if (tau >= appDur) return CONTACT_GAP;
    const x = tau / APP_DT, i = Math.min(Math.floor(x), appR.length - 2), f = x - i;
    return appR[i] + (appR[i + 1] - appR[i]) * f;
  };
  // 接触后的时间节点
  const tCapture = tContact + 15;
  const tRetract0 = tContact + 60, tRetract1 = tContact + 180;
  const tLock = tContact + 240;
  const tHatch0 = tContact + 240, tHatch1 = tContact + 330;
  const tCrew0 = tContact + 330, tCrew1 = tContact + 420;
  const tSuccess = tContact + 420;
  const tEnd = tContact + 520;

  function relAt(tt) {
    if (tt < tB + 30) {
      const k = TAU_DECAY * (1 - Math.exp(-(tt - tB) / TAU_DECAY));
      return [rel0[0] + relV0[0] * k, rel0[1] + relV0[1] * k, rel0[2] + relV0[2] * k];
    }
    if (tt < tHold) {
      const f = smootherstep(tB + 30, tHold, tt);
      return v3.lerp(rel1, holdPos, f);
    }
    if (tt < tApp) {
      const f = smootherstep(tHold + 40, tApp - 10, tt);
      return [-HOLD_RANGE, 0.6 * f, -0.4 * f];
    }
    if (tt < tContact) {
      const r = rangeAt(tt - tApp);
      const lat = smoothstep(CONTACT_GAP, 60, r);
      return [-r, 0.6 * lat, -0.4 * lat];
    }
    // 接触后：缓冲振荡 → 拉近 → 锁紧
    let R = -CONTACT_GAP;
    if (tt < tRetract0) R += 0.03 * Math.exp(-(tt - tContact) / 10) * Math.sin((TAU * (tt - tContact)) / 5);
    else R += CONTACT_GAP * smootherstep(tRetract0, tRetract1, tt);
    return [R, 0, 0];
  }

  // ---------- 阶段与事件 ----------
  const phases = [
    { id: 'prelaunch', name: '发射准备', t: -30 },
    { id: 'liftoff', name: '点火起飞', t: T_LIFTOFF },
    { id: 'pitchover', name: '程序转弯', t: T_PITCH },
    { id: 'tower', name: '逃逸塔分离', t: T_TOWER },
    { id: 'booster', name: '助推器分离', t: T_BOOSTER },
    { id: 'staging', name: '一二级分离', t: T_CORE },
    { id: 'fairing', name: '整流罩分离', t: T_FAIRING },
    { id: 'insertion', name: '船箭分离', t: T_SEP },
    { id: 'solar', name: '太阳帆板展开', t: T_SOLAR0 },
    { id: 'coast', name: '在轨待机', t: T_SOLAR1 + 40 },
    { id: 'burn', name: '轨道抬升', t: tA },
    { id: 'phasing', name: '轨道追赶', t: tA + 90 },
    { id: 'arrival', name: '抵达停泊点', t: tB - 300 },
    { id: 'hold', name: '200米停泊', t: tHold },
    { id: 'approach', name: '最终逼近', t: tApp },
    { id: 'contact', name: '对接捕获', t: tContact },
    { id: 'retract', name: '拉近锁紧', t: tRetract0 },
    { id: 'hatch', name: '舱门开启', t: tHatch0 },
    { id: 'crew', name: '乘组进入', t: tCrew0 },
    { id: 'success', name: '任务成功', t: tSuccess },
  ];
  const events = [
    { t: -30, text: '进入发射倒计时', tag: 'pad' },
    { t: -10, text: '摆杆解锁，准备起飞', tag: 'pad' },
    { t: T_IGNITION, text: '发动机点火', tag: 'fire' },
    { t: T_LIFTOFF, text: '点火起飞！', tag: 'fire' },
    { t: T_PITCH, text: '程序转弯开始', tag: 'ascent' },
    { t: tMaxQ, text: `通过最大动压（${qMax.toFixed(1)} kPa）`, tag: 'ascent' },
    { t: T_TOWER, text: '逃逸塔分离', tag: 'sep' },
    { t: T_BOOSTER, text: '助推器分离', tag: 'sep' },
    { t: T_CORE, text: '一二级分离，二级发动机点火', tag: 'sep' },
    { t: T_FAIRING, text: '整流罩分离', tag: 'sep' },
    { t: T_MECO, text: '二级发动机关机', tag: 'ascent' },
    { t: T_SEP, text: '船箭分离，进入近地轨道', tag: 'sep' },
    { t: T_SOLAR0, text: '太阳帆板展开', tag: 'orbit' },
    { t: T_SOLAR1, text: '太阳帆板展开完成', tag: 'orbit' },
    { t: tA, text: `轨道抬升点火（Δv ${(dvA * 1000).toFixed(0)} m/s）`, tag: 'burn' },
    { t: tA + 90, text: '进入调相轨道，开始追赶空间站', tag: 'orbit' },
    { t: tB - 600, text: '建立对接姿态', tag: 'orbit' },
    { t: tB, text: `远地点圆化点火（Δv ${(dvB * 1000).toFixed(0)} m/s）`, tag: 'burn' },
    { t: tB + 2, text: '抵达 200 米停泊点', tag: 'dock' },
    { t: tApp, text: '开始最终逼近', tag: 'dock' },
    { t: tContact, text: '对接机构接触', tag: 'dock' },
    { t: tCapture, text: '对接机构捕获', tag: 'dock' },
    { t: tRetract0, text: '对接环拉近', tag: 'dock' },
    { t: tLock, text: '12 把对接锁锁紧完成', tag: 'dock' },
    { t: tHatch0, text: '舱门开启', tag: 'dock' },
    { t: tCrew0, text: '乘组进入天宫空间站', tag: 'dock' },
    { t: tSuccess, text: '任务圆满成功', tag: 'dock' },
  ].sort((a, b) => a.t - b.t);

  // ---------- 分离物（助推器 / 一级 / 整流罩 / 逃逸塔 / 二级） ----------
  // offset：分离后本体坐标系中的位置（米）；asm：分离前（装配状态）的位置；relV：分离瞬间相对速度（米/秒，本体坐标）
  const debrisDefs = [
    { id: 'booster0', kind: 'booster', tSep: T_BOOSTER, offset: [7.5 - STACK_OFFSET, 2.8, 0], relV: [0, 9, 0], spin: [1, 0, 0.2], rate: 0.5, life: 420 },
    { id: 'booster1', kind: 'booster', tSep: T_BOOSTER, offset: [7.5 - STACK_OFFSET, 0, 2.8], relV: [0, 0, 9], spin: [0, 1, 0.3], rate: -0.42, life: 420 },
    { id: 'booster2', kind: 'booster', tSep: T_BOOSTER, offset: [7.5 - STACK_OFFSET, -2.8, 0], relV: [0, -9, 0], spin: [1, 0, -0.2], rate: 0.47, life: 420 },
    { id: 'booster3', kind: 'booster', tSep: T_BOOSTER, offset: [7.5 - STACK_OFFSET, 0, -2.8], relV: [0, 0, -9], spin: [0, 1, -0.3], rate: -0.5, life: 420 },
    { id: 'core1', kind: 'core', tSep: T_CORE, offset: [14 - STACK_OFFSET, 0, 0], relV: [-14, 0, 0], spin: [0.2, 1, 0], rate: 0.12, life: 420 },
    { id: 'tower', kind: 'tower', tSep: T_TOWER, offset: [56 - STACK_OFFSET, 0, 0], relV: [26, 6, 3], spin: [0.3, 0.2, 1], rate: 0.9, life: 300 },
    { id: 'fairingA', kind: 'fairing', tSep: T_FAIRING, asm: [49 - STACK_OFFSET, 0, 0], offset: [49 - STACK_OFFSET, -0.9, 0], relV: [-6, -13, 2], spin: [1, 0.1, 0.2], rate: 0.6, life: 400 },
    { id: 'fairingB', kind: 'fairing', tSep: T_FAIRING, asm: [49 - STACK_OFFSET, 0, 0], offset: [49 - STACK_OFFSET, 0.9, 0], relV: [-6, 13, -2], spin: [1, -0.1, -0.2], rate: -0.55, life: 400 },
    { id: 'stage2', kind: 'stage2', tSep: T_SEP, offset: [36.5 - STACK_OFFSET, 0, 0], relV: [-2.2, 0.4, 0.2], spin: [0.1, 0.3, 1], rate: 0.06, life: 900 },
  ];
  const debrisCache = new Map();

  // ---------- 姿态 ----------
  const attFromXY = (x, yRef) => { const [X, Y, Z] = m3.basisFromXY(x, yRef); return quat.fromBasis(X, Y, Z); };
  const rollBasis = (X, Y, Z, a) => {
    const c = Math.cos(a), s = Math.sin(a);
    return [X, v3.add(v3.mul(Y, c), v3.mul(Z, s)), v3.add(v3.mul(Y, -s), v3.mul(Z, c))];
  };
  // 上升段箭体姿态：X 轴沿速度方向（含滚转程序）
  function rocketAtt(tt) {
    const s = ascentState(tt);
    const rh = dirEci(s.th), th = toEci(-Math.sin(s.th), Math.cos(s.th));
    let X;
    if (s.v < 1e-4) X = rh;
    else X = v3.norm(v3.add(v3.mul(rh, s.vr), v3.mul(th, s.vh)));
    const [Xb, Yb, Zb] = m3.basisFromXY(X, plane.n);
    const [X2, Y2, Z2] = rollBasis(Xb, Yb, Zb, -35 * DEG * smoothstep(T_PITCH, 75, tt));
    return quat.fromBasis(X2, Y2, Z2);
  }
  // 停泊/逼近段的姿态误差（度）
  function dockErrors(r) {
    const k1 = smoothstep(2, 45, r), k2 = smoothstep(2, 30, r);
    return { pitch: -0.6 * k1 * DEG, yaw: 0.9 * k1 * DEG, roll: 3.2 * k2 * DEG };
  }

  // ---------- 主查询 ----------
  function stateAt(tt) {
    const station = stationAt(tt);
    let chaser;
    let regime;
    if (tt < T_SEP) {
      regime = 'ascent';
      const s = ascentState(tt);
      let vel = tt > 0 ? toEci(s.v2[0], s.v2[1]) : [0, 0, 0];
      let q = rocketAtt(tt);
      // 飞船坐标原点 = 火箭底部 + 44.8 m（沿箭体轴线）
      let pos = v3.add(toEci(s.p2[0], s.p2[1]), v3.mul(quat.rotate(q, [1, 0, 0]), STACK_OFFSET / 1000));
      // 起飞前速度为 0：用轨道面内的运动方向作为「前向」参考
      let Vdir = v3.len(vel) > 1e-6 ? null : toEci(-Math.sin(uSite), Math.cos(uSite));
      if (tt < 0) {
        // 发射前箭体与发射场固连，随地球自转
        const ea = earthAngleEff(tt);
        pos = rotY(pos, ea);
        vel = rotY(vel, ea);
        q = quat.mul(quat.axisAngle([0, 1, 0], ea), q);
        if (Vdir) Vdir = rotY(Vdir, ea);
      }
      const R = v3.norm(pos);
      const V = Vdir || v3.norm(v3.sub(vel, v3.mul(R, v3.dot(vel, R))));
      chaser = { pos, vel, quat: q, R, V, N: v3.cross(R, V), alt: s.alt, dr: s.dr, gamma: s.gamma, p2: s.p2, v2: s.v2 };
    } else {
      const s = tt < tA ? coast1.at(tt) : tt < tB ? coast2.at(tt) : null;
      let pos, vel, p2, v2;
      let rel = null;
      if (s) {
        regime = tt < tA ? 'coast' : 'phasing';
        p2 = [s[0], s[1]]; v2 = [s[2], s[3]];
        vel = toEci(v2[0], v2[1]);
        // 船箭分离后 30 秒内平滑去掉装栈偏移（飞船相对二级向前离开）
        const k = (STACK_OFFSET / 1000) * (1 - smoothstep(T_SEP, T_SEP + 30, tt));
        pos = v3.add(toEci(p2[0], p2[1]), v3.mul(v3.norm(vel), k));
      } else {
        regime = 'rendezvous';
        rel = relAt(tt);
        pos = v3.add(station.port, v3.add(v3.add(v3.mul(station.R, (rel[0] - CHASER_HD) / 1000), v3.mul(station.V, rel[1] / 1000)), v3.mul(station.N, rel[2] / 1000)));
        const e = 0.25;
        const ra = relAt(tt - e), rb = relAt(tt + e);
        const rv = [(rb[0] - ra[0]) / (2 * e), (rb[1] - ra[1]) / (2 * e), (rb[2] - ra[2]) / (2 * e)];
        vel = v3.add(station.vel, v3.add(v3.add(v3.mul(station.R, rv[0] / 1000), v3.mul(station.V, rv[1] / 1000)), v3.mul(station.N, rv[2] / 1000)));
        // 轨道面二维坐标（用于显示轨道根数）
        p2 = [v3.dot(pos, e1), v3.dot(pos, e2)]; v2 = [v3.dot(vel, e1), v3.dot(vel, e2)];
      }
      const R = v3.norm(pos), V = v3.norm(v3.sub(vel, v3.mul(R, v3.dot(vel, R)))), N = v3.cross(R, V);
      // 姿态：入轨后保持对地定向并让帆板朝向太阳 → 逼近前转为对接姿态
      const qPro = attFromXY(V, v3.cross(sunDir, V)); // Z 指向太阳（帆板法向）
      const tSlew0 = tB - 900, tSlew1 = tB - 150;
      const Xd = station.R, Yd = station.V, Zd = station.N;
      let q = quat.fromBasis(Xd, Yd, Zd);
      if (tt < tSlew0) {
        const q0 = rocketAtt(T_SEP);
        q = tt < T_SEP + 150 ? quat.slerp(q0, qPro, smoothstep(T_SEP + 10, T_SEP + 150, tt)) : qPro;
      } else if (tt < tSlew1) {
        q = quat.slerp(qPro, q, smootherstep(tSlew0, tSlew1, tt));
      } else {
        const r = tt < tApp ? HOLD_RANGE : Math.max(0, -relAt(tt)[0]);
        const er = dockErrors(tt < tApp ? HOLD_RANGE : r);
        const qe = quat.mul(quat.axisAngle([0, 0, 1], er.yaw), quat.mul(quat.axisAngle([0, 1, 0], er.pitch), quat.axisAngle([1, 0, 0], er.roll)));
        q = quat.mul(q, qe);
      }
      chaser = { pos, vel, quat: q, R, V, N, p2, v2, rel };
      if (tt >= tSlew1) {
        const r = tt < tApp ? HOLD_RANGE : Math.max(0, -relAt(tt)[0]);
        const er = dockErrors(r);
        chaser.attErr = Math.hypot(er.pitch, er.yaw) / DEG;
      }
    }
    // 遥测
    const alt = Math.hypot(chaser.p2[0], chaser.p2[1]) - R_E;
    const speed = v3.len(chaser.vel);
    const subPt = unitToLL(v3.norm(eciToEcef(chaser.pos, tt)));
    const siteEcef = llUnit(SITE.lat, SITE.lon);
    const downrange = Math.acos(clamp(v3.dot(v3.norm(eciToEcef(chaser.pos, tt)), siteEcef), -1, 1)) * R_E;
    const X = quat.rotate(chaser.quat, [1, 0, 0]);
    const pitch = Math.asin(clamp(v3.dot(X, chaser.R), -1, 1)) / DEG;
    // 轨道根数
    let apo = NaN, per = NaN;
    if (tt >= T_SEP) {
      const r = Math.hypot(chaser.p2[0], chaser.p2[1]);
      const v2s = chaser.v2[0] * chaser.v2[0] + chaser.v2[1] * chaser.v2[1];
      const a = 1 / (2 / r - v2s / MU);
      const hz = chaser.p2[0] * chaser.v2[1] - chaser.p2[1] * chaser.v2[0];
      const ecc = Math.sqrt(Math.max(0, 1 - (hz * hz) / (MU * a)));
      apo = a * (1 + ecc) - R_E; per = a * (1 - ecc) - R_E;
    }
    // 相对空间站
    const rel = v3.sub(chaser.pos, station.pos);
    const relDist = v3.len(rel) * 1000; // 米
    const relRate = (v3.dot(v3.sub(chaser.vel, station.vel), v3.norm(rel)) * 1000); // m/s，接近为负
    // 过载（近似关键帧）
    const gLoad = tt < T_LIFTOFF ? 1 : tt < T_BOOSTER ? lerp(1.2, 3.6, smoothstep(0, T_BOOSTER, tt))
      : tt < T_CORE ? 1.4 : tt < T_MECO ? lerp(1.3, 3.2, smoothstep(T_CORE, T_MECO, tt)) : 0;
    // 推力状态
    let thrust = 0, stage = 'pad';
    if (tt >= T_IGNITION && tt < T_LIFTOFF) { thrust = smoothstep(T_IGNITION, T_LIFTOFF - 0.3, tt); stage = 'ignition'; }
    else if (tt >= T_LIFTOFF && tt < T_BOOSTER) { thrust = 1; stage = 'core+booster'; }
    else if (tt >= T_BOOSTER && tt < T_CORE) { thrust = 0.85; stage = 'core'; }
    else if (tt >= T_CORE && tt < T_MECO) { thrust = 0.55 + 0.25 * smoothstep(T_CORE, T_MECO, tt); stage = 'stage2'; }
    else if (tt >= T_MECO && tt < T_SEP) { thrust = 0; stage = 'coast'; }
    else if (tt >= T_SEP) { stage = 'spacecraft'; }
    // 帆板展开 / 对接环
    const solar = smootherstep(T_SOLAR0, T_SOLAR1, tt);
    const ringExt = tt < T_SEP + 200 ? 0 : tt < tRetract0 ? CHASER_RING_EXT * smoothstep(T_SEP + 200, T_SEP + 320, tt)
      : CHASER_RING_EXT * (1 - smootherstep(tRetract0, tRetract1, tt));
    const stRingExt = tt < tRetract0 ? STATION_RING_EXT : STATION_RING_EXT * (1 - smootherstep(tRetract0, tRetract1, tt));
    // 太阳在空间站处的仰角
    const sunElevStation = Math.asin(clamp(v3.dot(station.R, sunDir), -1, 1)) / DEG;
    const sunElevSite = Math.asin(clamp(v3.dot(rotY(siteEcef, earthAngleEff(tt)), sunDir), -1, 1)) / DEG;
    // 阶段
    let pi = 0;
    for (let i = 0; i < phases.length; i++) if (tt >= phases[i].t) pi = i;
    return {
      t: tt, phase: phases[pi], phaseIndex: pi, regime,
      chaser, station,
      sunDir, earthAngle: earthAngleEff(tt),
      thrust, stage, solar, ringExt, stRingExt,
      tele: {
        alt, speed, downrange, pitch, apo, per, relDist, relRate, gLoad,
        lat: subPt.lat / DEG, lon: subPt.lon / DEG, sunElevStation, sunElevSite,
        range: tt >= tB ? -relAt(tt)[0] : relDist,
      },
    };
  }

  // 分离物状态（按需积分，带缓存）
  function debrisAt(tt = 0) {
    const out = [];
    for (const d of debrisDefs) {
      if (!(tt >= d.tSep) || tt > d.tSep + d.life) { out.push({ ...d, visible: false }); continue; }
      let c = debrisCache.get(d.id);
      if (!c || tt < c.t) {
        const s = stateAt(d.tSep);
        const q = s.chaser.quat;
        const off = v3.mul(quat.rotate(q, d.offset), 0.001);
        const rv = v3.mul(quat.rotate(q, d.relV), 0.001);
        c = { t: d.tSep, s: [...v3.add(s.chaser.pos, off), ...v3.add(s.chaser.vel, rv)], q0: q };
        debrisCache.set(d.id, c);
      }
      let guard = 0;
      while (c.t < tt - 1e-9 && guard++ < 100000) {
        const step = Math.min(0.5, tt - c.t);
        c.s = rk4_3(c.s, step); c.t += step;
      }
      const pos = [c.s[0], c.s[1], c.s[2]];
      const ang = d.rate * (tt - d.tSep);
      const q = quat.mul(quat.axisAngle(v3.norm(d.spin), ang), c.q0);
      const alt = v3.len(pos) - R_E;
      const fade = 1 - smoothstep(d.tSep + d.life - 40, d.tSep + d.life, tt);
      // 碎片再入后 RK4 可能发散，位置非有限值时直接隐藏
      const ok = Number.isFinite(alt) && Number.isFinite(fade);
      out.push({ ...d, visible: ok && alt > 25 && fade > 0.01, fade: ok ? fade : 0, pos, quat: q, alt: ok ? alt : 0, glow: ok ? smoothstep(110, 70, alt) : 0 });
    }
    return out;
  }

  // 地面轨迹采样（用于小地图）
  function groundTrack(t0, t1, step, which = 'chaser') {
    const pts = [];
    for (let t = t0; t <= t1; t += step) {
      const s = stateAt(t);
      const p = which === 'chaser' ? s.chaser.pos : s.station.pos;
      pts.push({ t, ...unitToLL(eciToEcef(p, t)) });
    }
    return pts;
  }

  return {
    plane, sunDir, stateAt, debrisAt, groundTrack, ascentState, rocketAtt,
    phases, events, debrisDefs,
    times: {
      tMaxQ, qMax, tA, tB, tHold, tApp, tContact, tCapture, tRetract0, tRetract1, tLock, tHatch0, tHatch1, tCrew0, tCrew1, tSuccess, tEnd,
      dvA, dvB, Tc, aPhase, rpA, appDur, uS0, uSite, nS, rel0, relV0,
    },
    stationAt,
    // 轨道线（ECI，km）
    orbitPath(which) {
      if (which === 'station') {
        const pts = [];
        for (let i = 0; i <= 256; i++) { const u = (i / 256) * TAU; pts.push(toEci(rS * Math.cos(u), rS * Math.sin(u))); }
        return pts;
      }
      const pts = [];
      for (let tt = T_SEP; tt <= tB; tt += 30) pts.push(stateAt(tt).chaser.pos);
      return pts;
    },
  };
}
