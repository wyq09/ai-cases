// 神舟二十四号 · 任务模型逻辑回归（纯 node，无浏览器）
// 覆盖：时间线关键节点、上升段运动学、调相轨道设计、交会相对运动、分离物、地面轨迹、异常值防护
// 运行：node test/run.mjs
import { createMission, R_E, SITE, T_SEP, T_LIFTOFF, T_BOOSTER, T_CORE, T_FAIRING, T_MECO, T_SOLAR0, T_SOLAR1, HOLD_RANGE, earthAngle, earthAngleEff, eciToEcef, llUnit, unitToLL } from '../src/mission.js';

let pass = 0, fail = 0;
const near = (a, b, tol, msg) => {
  const ok = Math.abs(a - b) <= tol;
  ok ? pass++ : fail++;
  console.log(`${ok ? '  ok  ' : ' FAIL '} ${msg}  实测 ${typeof a === 'number' ? a.toFixed(3) : a} / 期望 ${b} ±${tol}`);
};
const ok = (cond, msg) => { cond ? pass++ : fail++; console.log(`${cond ? '  ok  ' : ' FAIL '} ${msg}`); };

const m = createMission();
const T = m.times;
console.log('— 时间线关键节点 —');
near(T.tMaxQ, 72.0, 1.0, '最大动压时刻 tMaxQ (s)');
near(T.qMax, 25.5, 1.5, '最大动压 qMax (kPa)');
near(T.tA, 5904, 30, '轨道抬升点火 tA (s)');
near(T.dvA * 1000, 50.2, 1.5, '轨道抬升 Δv (m/s)');
near(T.tB, 14032, 60, '远地点圆化点火 tB (s)');
near(T.dvB * 1000, 53.7, 2.0, '远地点圆化 Δv (m/s)');
near(T.Tc, 5419, 60, '调相轨道周期 Tc (s)');
ok(T.tHold > T.tB && T.tApp > T.tHold && T.tContact > T.tApp, '停泊/逼近/接触时刻单调递增');
near(T.tContact - T.tApp, 1097, 60, '最终逼近时长 (s)');
ok(T.tEnd > T.tSuccess && T.tSuccess >= T.tCrew1, '任务成功时刻在乘组进入之后、结束之前');

console.log('— 调相轨道 —');
near(T.rpA - R_E, 204, 2, '调相轨道近地点高度 (km)');
near(2 * T.aPhase - T.rpA - R_E, 389.8, 3, '调相轨道远地点高度 (km)');
near(T.rel0[0], -189.6, 2, '抵达时相对距离（径向, m）');
near(T.rel0[1], -14.6, 2, '抵达时相对距离（沿迹, m）');
near(T.rel0[2], 0, 0.5, '抵达时相对距离（法向, m）');

console.log('— 上升段运动学 —');
const s0 = m.stateAt(-20);
near(s0.tele.alt, 0, 0.01, 'T-20 高度 (km)');
near(s0.tele.speed, 0, 0.001, 'T-20 速度 (km/s)');
near(s0.tele.gLoad, 1, 0.01, 'T-20 过载 (G)');
let mono = true, prevAlt = -1;
for (let t = 0; t <= T_SEP; t += 2) { const a = m.stateAt(t).tele.alt; if (a < prevAlt - 1e-6) mono = false; prevAlt = a; }
ok(mono, '上升段高度单调不减');
const sSep = m.stateAt(T_SEP);
ok(sSep.tele.alt > 150 && sSep.tele.alt < 260, `船箭分离高度在 150–260 km（实测 ${sSep.tele.alt.toFixed(1)}）`);
near(sSep.tele.speed, 7.7, 0.25, '船箭分离速度 (km/s)');
const sMeco = m.stateAt(T_MECO);
ok(sMeco.thrust === 0 && m.stateAt(T_MECO - 1).thrust > 0, 'T_MECO 关机后推力为 0');

console.log('— 上升段地球自转冻结（发射场始终在箭体正下方）—');
const siteEcef = llUnit(SITE.lat, SITE.lon);
const siteDist = (t) => {
  const st = m.stateAt(t);
  const p = eciToEcef(st.chaser.pos, t);
  const d = Math.acos(Math.min(1, (p[0] * siteEcef[0] + p[1] * siteEcef[1] + p[2] * siteEcef[2]) / Math.hypot(p[0], p[1], p[2]))) * R_E * 1000;
  return d; // 米
};
near(siteDist(2), 0, 200, 'T+2 箭体到发射场水平距离 (m)');
near(siteDist(10), 0, 120, 'T+10 箭体到发射场水平距离 (m)');
ok(siteDist(60) < 5000, `T+60 箭体到发射场水平距离即真实航程（实测 ${siteDist(60).toFixed(0)} m）`);
ok(earthAngleEff(-10) === earthAngle(-10) && earthAngleEff(100) === 0 && earthAngleEff(T_SEP + 10) === earthAngle(10), 'earthAngleEff 分段正确');
ok(m.stateAt(100).earthAngle === 0 && Math.abs(m.stateAt(T_SEP + 100).earthAngle - earthAngle(100)) < 1e-12, 'stateAt.earthAngle 使用有效自转角');

console.log('— 交会与对接 —');
const sHold = m.stateAt(T.tHold + 60);
near(sHold.tele.range, HOLD_RANGE, 1.5, '停泊点距离 (m)');
near(Math.abs(sHold.tele.relRate), 0, 0.05, '停泊点相对速度 (m/s)');
const sContact = m.stateAt(T.tContact);
near(sContact.tele.range, 0.45, 0.35, '接触时对接面间距 (m)');
const sEnd = m.stateAt(T.tEnd);
near(sEnd.tele.range, 0, 0.05, '任务结束时对接面间距 (m)');
near(sEnd.tele.alt, 390, 3, '任务结束时轨道高度 (km)');
ok(m.stateAt(T.tApp).tele.range > 150 && m.stateAt(T.tContact - 30).tele.range < 12, '最终逼近距离单调收敛');

console.log('— 轨道与地面轨迹 —');
const path = m.orbitPath('station');
near(path.length, 257, 0, '空间站轨道线采样点数');
const r0 = Math.hypot(...path[0]), r1 = Math.hypot(...path[128]);
near(r0, R_E + 390, 2, '空间站轨道半径 (km)');
near(r1, R_E + 390, 2, '空间站轨道半径（对侧, km）');
const track = m.groundTrack(T_SEP, T.tB, 120);
ok(track.length > 50 && track.every(p => Number.isFinite(p.lat) && Number.isFinite(p.lon)), '地面轨迹全部为有限值');
const pS = eciToEcef(m.stateAt(T_SEP).chaser.pos, T_SEP);
const ll = unitToLL(pS.map((x) => x / Math.hypot(...pS)));
ok(Math.abs(ll.lat / Math.PI * 180) <= 41.6, `星下点纬度不超过轨道倾角（实测 ${(ll.lat / Math.PI * 180).toFixed(2)}°）`);

console.log('— 全时间线扫描（无 NaN / 无发散）—');
let bad = 0, n = 0;
for (let t = -30; t <= T.tEnd; t += 7) {
  const st = m.stateAt(t); n++;
  const vals = [st.tele.alt, st.tele.speed, st.tele.relDist, st.tele.relRate, st.tele.lat, st.tele.lon, st.tele.apo, st.tele.per, st.chaser.pos[0], st.chaser.pos[1], st.chaser.pos[2], st.station.pos[0]];
  const needApo = t >= T_SEP;
  const chk = needApo ? vals : vals.slice(0, 6).concat(vals.slice(8));
  if (!chk.every(Number.isFinite) || st.tele.alt < -1 || st.tele.alt > 500) bad++;
}
ok(bad === 0, `stateAt 全时间线扫描 ${n} 点全部有限且高度合理`);

console.log('— 分离物 —');
const d1 = m.debrisAt(T_BOOSTER + 30);
ok(d1.length > 0 && d1.some(d => d.visible && d.alt > 0 && Number.isFinite(d.fade)), '助推器分离后 30 s 可见且数值有限');
const d2 = m.debrisAt(T.tEnd);
ok(d2.every(d => d.visible === false), '任务结束时所有分离物均不可见');
ok(m.debrisAt().every(d => d.visible === false), 'debrisAt() 缺省参数不产生 NaN');
ok(m.debrisAt(-1e9).every(d => d.visible === false) && m.debrisAt(1e9).every(d => d.visible === false), '极端时刻不产生 NaN');

console.log('— 阶段与事件 —');
ok(m.phases.every((p, i) => i === 0 || p.t >= m.phases[i - 1].t), '阶段时间单调不减');
ok(m.events.every((e, i) => i === 0 || e.t >= m.events[i - 1].t), '事件时间单调不减');
ok(m.phases.length === 20, `阶段数 = 20（实测 ${m.phases.length}）`);
ok(m.events.length >= 20, `事件数 ≥ 20（实测 ${m.events.length}）`);
for (const t of [T_LIFTOFF, T_BOOSTER, T_CORE, T_FAIRING, T_SEP, T_SOLAR0, T_SOLAR1]) {
  const st = m.stateAt(t);
  ok(st.phase && st.phase.id, `t=${t} 有对应阶段（${st.phase.id}）`);
}

console.log(`\n${fail === 0 ? '全绿' : '有失败'}：${pass} 项通过 / ${fail} 项失败`);
process.exit(fail === 0 ? 0 : 1);
