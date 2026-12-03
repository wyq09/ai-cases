// HUD：遥测面板、时间线、事件日志、地面轨迹图、空间标记、对接相机叠加
import { fmtTime, clamp, DEG, RAD } from './util.js';
import { R_E, SITE, INCL, eciToEcef, unitToLL, llUnit } from './mission.js';

const PHASE_EN = {
  prelaunch: 'PRE-LAUNCH', liftoff: 'LIFTOFF', pitchover: 'PITCH-OVER', tower: 'TOWER JETTISON', booster: 'BOOSTER SEP',
  staging: 'STAGING', fairing: 'FAIRING SEP', insertion: 'SPACECRAFT SEP', solar: 'SOLAR ARRAY DEPLOY', coast: 'ON-ORBIT COAST',
  burn: 'ORBIT RAISE BURN', phasing: 'PHASING / CATCH-UP', arrival: 'ARRIVAL', hold: '200 m HOLD', approach: 'FINAL APPROACH',
  contact: 'CONTACT & CAPTURE', retract: 'RETRACTION & HARD DOCK', hatch: 'HATCH OPEN', crew: 'CREW TRANSFER', success: 'MISSION SUCCESS',
};
const $ = (id) => document.getElementById(id);
const fmt = (v, d = 2) => (Number.isFinite(v) ? v.toFixed(d) : '--');

export function createHud(mission, mapImage) {
  const el = {
    clock: $('clock'), phase: $('phase'), phaseEn: $('phase-en'), fill: $('tl-fill'), timeline: $('timeline'),
    alt: $('t-alt'), vel: $('t-vel'), dr: $('t-dr'), pitch: $('t-pitch'), g: $('t-g'), gbar: $('gbar-fill'),
    apo: $('t-apo'), per: $('t-per'), inc: $('t-inc'), rel: $('t-rel'), relU: $('t-rel-u'), rate: $('t-rate'), ll: $('t-ll'),
    log: $('log'), banner: $('banner'), bannerT: $('banner-t'), bannerS: $('banner-s'),
    labels: $('labels'), dock: $('dockhud'), dockDot: $('dock-dot'), dkR: $('dk-r'), dkV: $('dk-v'), dkO: $('dk-o'), dkA: $('dk-a'), locks: $('locks'),
    map: $('map'), hud: $('hud'),
  };
  const T = mission.times;

  // ---------- 时间线 ----------
  const phases = mission.phases;
  const steps = phases.map((p, i) => {
    const d = document.createElement('div');
    d.className = 'step';
    d.style.left = `${((i + 0.5) / phases.length) * 100}%`;
    d.innerHTML = `<i></i><span>${p.name}</span>`;
    el.timeline.querySelector('.track').appendChild(d);
    return d;
  });
  for (let i = 0; i < 12; i++) el.locks.appendChild(document.createElement('i'));
  const lockEls = [...el.locks.children];

  // ---------- 地面轨迹 ----------
  const mctx = el.map.getContext('2d');
  const MW = el.map.width, MH = el.map.height;
  const X = (lon) => ((lon / RAD + 180) / 360) * MW;
  const Y = (lat) => ((90 - lat / RAD) / 180) * MH;
  const trackOf = (which, step) => mission.groundTrack(-30, T.tEnd, step, which);
  const tracks = { station: trackOf('station', 20), chaser: trackOf('chaser', 15) };
  const drawTrack = (pts, tNow, color, w) => {
    for (const pass of [0, 1]) {
      mctx.beginPath();
      let pen = false;
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i], b = pts[i + 1];
        const future = a.t > tNow;
        if ((pass === 1) !== future) { pen = false; continue; }
        if (Math.abs(b.lon - a.lon) > Math.PI) { pen = false; continue; }
        if (!pen) { mctx.moveTo(X(a.lon), Y(a.lat)); pen = true; }
        mctx.lineTo(X(b.lon), Y(b.lat));
      }
      mctx.strokeStyle = color;
      mctx.globalAlpha = pass === 0 ? 0.95 : 0.3;
      mctx.lineWidth = w;
      mctx.stroke();
    }
    mctx.globalAlpha = 1;
  };
  let mapTimer = 0;
  function drawMap(st) {
    const t = st.t;
    mctx.globalAlpha = 1;
    if (mapImage) mctx.drawImage(mapImage, 0, 0, MW, MH);
    else { mctx.fillStyle = '#0a2038'; mctx.fillRect(0, 0, MW, MH); }
    mctx.fillStyle = 'rgba(4,10,26,0.25)';
    mctx.fillRect(0, 0, MW, MH);
    // 夜半球
    const s = unitToLL(eciToEcef(st.sunDir, t));
    const dec = s.lat;
    mctx.beginPath();
    const sgn = dec >= 0 ? 1 : -1;
    for (let i = 0; i <= 90; i++) {
      const lon = -Math.PI + (i / 90) * Math.PI * 2;
      const lat = Math.atan(-Math.cos(lon - s.lon) / Math.tan(Math.abs(dec) + 1e-4)) * sgn;
      const px = X(lon), py = Y(lat);
      if (i === 0) mctx.moveTo(px, py); else mctx.lineTo(px, py);
    }
    mctx.lineTo(MW, sgn > 0 ? MH : 0);
    mctx.lineTo(0, sgn > 0 ? MH : 0);
    mctx.closePath();
    mctx.fillStyle = 'rgba(2,6,20,0.62)';
    mctx.fill();
    // 经纬网
    mctx.strokeStyle = 'rgba(127,227,255,0.10)';
    mctx.lineWidth = 1;
    mctx.beginPath();
    for (let i = 1; i < 6; i++) { mctx.moveTo((i / 6) * MW, 0); mctx.lineTo((i / 6) * MW, MH); }
    for (let i = 1; i < 3; i++) { mctx.moveTo(0, (i / 3) * MH); mctx.lineTo(MW, (i / 3) * MH); }
    mctx.stroke();
    drawTrack(tracks.station, t, '#7dffb0', 2);
    drawTrack(tracks.chaser, t, '#ffc46b', 2);
    // 发射场
    const sx = X(SITE.lon), sy = Y(SITE.lat);
    mctx.fillStyle = '#ff6b5e';
    mctx.beginPath(); mctx.moveTo(sx, sy - 7); mctx.lineTo(sx + 5, sy); mctx.lineTo(sx, sy + 7); mctx.lineTo(sx - 5, sy); mctx.closePath(); mctx.fill();
    // 当前位置
    const mark = (ll, color, r) => {
      const px = X(ll.lon), py = Y(ll.lat);
      mctx.beginPath(); mctx.arc(px, py, r + 4, 0, 6.283); mctx.fillStyle = color + '33'; mctx.fill();
      mctx.beginPath(); mctx.arc(px, py, r, 0, 6.283); mctx.fillStyle = color; mctx.fill();
      mctx.strokeStyle = '#fff'; mctx.lineWidth = 1.5; mctx.stroke();
    };
    mark(unitToLL(eciToEcef(st.station.pos, t)), '#7dffb0', 4.5);
    mark(unitToLL(eciToEcef(st.chaser.pos, t)), '#ffc46b', 4.5);
  }

  // ---------- 事件日志与横幅 ----------
  let lastT = -1e9;
  let bannerTimer = 0;
  const BANNERS = {
    liftoff: ['点火起飞', 'LIFTOFF'], tower: ['逃逸塔分离', 'TOWER JETTISON'], booster: ['助推器分离', 'BOOSTER SEPARATION'],
    staging: ['一二级分离', 'STAGE SEPARATION'], fairing: ['整流罩分离', 'FAIRING SEPARATION'], insertion: ['船箭分离', 'SPACECRAFT SEPARATION'],
    solar: ['太阳帆板展开', 'SOLAR ARRAY DEPLOYMENT'], burn: ['轨道抬升点火', 'ORBIT RAISE BURN'], arrival: ['抵达停泊点', 'ARRIVAL AT HOLD POINT'],
    approach: ['最终逼近', 'FINAL APPROACH'], contact: ['对接接触', 'CONTACT'], retract: ['拉近锁紧', 'RETRACTION & HARD DOCK'],
    hatch: ['舱门开启', 'HATCH OPEN'], crew: ['乘组进入天宫', 'CREW TRANSFER'], success: ['任务圆满成功', 'MISSION SUCCESS'],
  };
  function showBanner(title, sub, dur = 2.6) {
    el.bannerT.textContent = title;
    el.bannerS.textContent = sub;
    el.banner.classList.add('show');
    bannerTimer = dur;
  }
  function addLog(ev) {
    const d = document.createElement('div');
    d.className = ev.tag;
    d.innerHTML = `<time>${fmtTime(ev.t)}</time><span>${ev.text}</span>`;
    el.log.appendChild(d);
    while (el.log.children.length > 9) el.log.removeChild(el.log.firstChild);
  }

  // ---------- 空间标记 ----------
  const labelPool = new Map();
  function setLabel(name, vis, x, y, text, sub, cls) {
    let L = labelPool.get(name);
    if (!L) {
      const d = document.createElement('div');
      d.className = `lab ${cls || ''}`;
      d.innerHTML = '<div class="ret"></div><div class="tx"></div>';
      el.labels.appendChild(d);
      L = { d, tx: d.querySelector('.tx'), text: '', sub: '' };
      labelPool.set(name, L);
    }
    if (!vis) { if (L.vis !== false) { L.d.style.display = 'none'; L.vis = false; } return; }
    if (L.vis !== true) { L.d.style.display = ''; L.vis = true; }
    L.d.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -50%)`;
    if (L.text !== text || L.sub !== sub) {
      L.text = text; L.sub = sub;
      L.tx.innerHTML = `${text}${sub ? `<small>${sub}</small>` : ''}`;
    }
  }

  let dockOn = false;
  const api = {
    el,
    showBanner,
    addLog,
    setLabel,
    drawMap,
    // 每帧调用；返回本帧新触发的事件
    update(st, dt, cam) {
      const t = st.t, tl = st.tele;
      el.clock.textContent = fmtTime(t);
      el.phase.textContent = st.phase.name;
      el.phaseEn.textContent = PHASE_EN[st.phase.id] || '';
      const pi = st.phaseIndex;
      const nextT = pi + 1 < phases.length ? phases[pi + 1].t : T.tEnd;
      const frac = clamp((t - phases[pi].t) / Math.max(1, nextT - phases[pi].t), 0, 1);
      el.fill.style.width = `${((pi + frac) / phases.length) * 100}%`;
      for (let i = 0; i < steps.length; i++) {
        const cls = i < pi ? 'step done' : i === pi ? 'step on' : 'step';
        if (steps[i].className !== cls) steps[i].className = cls;
      }
      el.alt.textContent = fmt(tl.alt, 2);
      el.vel.textContent = fmt(tl.speed, 3);
      el.dr.textContent = fmt(tl.downrange, 1);
      el.pitch.textContent = fmt(tl.pitch, 1);
      el.g.textContent = fmt(tl.gLoad, 2);
      el.gbar.style.width = `${clamp((tl.gLoad / 4.2) * 100, 0, 100)}%`;
      el.apo.textContent = t >= 590 ? fmt(tl.apo, 1) : '--';
      el.per.textContent = t >= 590 ? fmt(tl.per, 1) : '--';
      el.inc.textContent = fmt(INCL / DEG, 2);
      const rd = t >= T.tB ? tl.range : tl.relDist;
      if (t >= 590) {
        if (rd >= 10000) { el.rel.textContent = fmt(rd / 1000, 1); el.relU.textContent = 'km'; }
        else { el.rel.textContent = fmt(rd, 1); el.relU.textContent = 'm'; }
        el.rate.textContent = fmt(Math.abs(tl.relRate), tl.relRate > -10 && tl.relRate < 10 ? 2 : 1);
      } else { el.rel.textContent = '--'; el.rate.textContent = '--'; }
      el.ll.textContent = `${fmt(Math.abs(tl.lat), 1)}°${tl.lat >= 0 ? 'N' : 'S'}  ${fmt(Math.abs(tl.lon), 1)}°${tl.lon >= 0 ? 'E' : 'W'}`;
      // 事件
      const fired = [];
      if (t > lastT) {
        for (const ev of mission.events) if (ev.t > lastT && ev.t <= t) { fired.push(ev); addLog(ev); }
      } else if (t < lastT - 1) {
        el.log.innerHTML = '';
        for (const ev of mission.events) if (ev.t <= t) addLog(ev);
      }
      lastT = t;
      if (bannerTimer > 0) { bannerTimer -= dt; if (bannerTimer <= 0) el.banner.classList.remove('show'); }
      mapTimer -= dt;
      if (mapTimer <= 0) { mapTimer = 0.12; drawMap(st); }
      // 对接 HUD
      // 准星只在「对接」机位下显示；自动导播的侧向机位保留底部距离/速度读数即可
      const wantDock = cam === 'dock';
      if (wantDock !== dockOn) { dockOn = wantDock; el.dock.classList.toggle('on', dockOn); }
      if (dockOn) {
        const lat = st.rel ? [st.rel[1], st.rel[2]] : [0, 0];
        el.dockDot.style.transform = `translate(${clamp(lat[0] * 90, -110, 110)}px, ${clamp(-lat[1] * 90, -110, 110)}px)`;
        el.dkR.textContent = fmt(Math.max(0, tl.range), 2);
        el.dkV.textContent = fmt(Math.abs(tl.relRate), 3);
        el.dkO.textContent = fmt(Math.hypot(lat[0], lat[1]), 2);
        el.dkA.textContent = fmt(st.attErr ? st.attErr : 0, 2);
        const locks = t < T.tRetract1 ? 0 : Math.min(12, Math.floor(((t - T.tRetract1) / Math.max(1, T.tLock - T.tRetract1)) * 12) + 1);
        for (let i = 0; i < 12; i++) lockEls[i].classList.toggle('on', i < locks);
        el.locks.classList.toggle('on', t >= T.tRetract0);
      }
      return fired;
    },
    setVisible(v) { el.hud.style.display = v ? '' : 'none'; },
  };
  return api;
}
