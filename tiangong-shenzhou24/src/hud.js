// HUD：遥测面板、时间线（可点击/拖动跳转）、地面轨迹图、空间标记、对接相机叠加、移动端迷你遥测
import { fmtTime, clamp, DEG, RAD } from './util.js';
import { SITE, INCL, eciToEcef, unitToLL } from './mission.js';

const PHASE_EN = {
  prelaunch: 'PRE-LAUNCH', liftoff: 'LIFTOFF', pitchover: 'PITCH-OVER', tower: 'TOWER JETTISON', booster: 'BOOSTER SEP',
  staging: 'STAGING', fairing: 'FAIRING SEP', insertion: 'SPACECRAFT SEP', solar: 'SOLAR ARRAY DEPLOY', coast: 'ON-ORBIT COAST',
  burn: 'ORBIT RAISE BURN', phasing: 'PHASING / CATCH-UP', arrival: 'ARRIVAL', hold: '200 m HOLD', approach: 'FINAL APPROACH',
  contact: 'CONTACT & CAPTURE', retract: 'RETRACTION & HARD DOCK', hatch: 'HATCH OPEN', crew: 'CREW TRANSFER', success: 'MISSION SUCCESS',
};
const SHORT_PHASE = {
  prelaunch: '准备', liftoff: '起飞', pitchover: '转弯', tower: '逃逸塔',
  booster: '助推器', staging: '级间', fairing: '整流罩', insertion: '船箭',
  solar: '帆板', coast: '待机', burn: '抬升', phasing: '追赶',
  arrival: '抵达', hold: '停泊', approach: '逼近', contact: '捕获',
  retract: '锁紧', hatch: '开舱', crew: '进驻', success: '成功',
};
const $ = (id) => document.getElementById(id);
const fmt = (v, d = 2) => {
  if (!Number.isFinite(v)) return '--';
  const s = v.toFixed(d);
  return Number(s) === 0 ? (0).toFixed(d) : s;
};

export function createHud(mission, mapImage, { onSeek } = {}) {
  const el = {
    clock: $('clock'), phase: $('phase'), phaseEn: $('phase-en'),
    fill: $('tl-fill'), timeline: $('timeline'), track: $('tl-track'),
    mobTitle: $('tl-mob-title'), mobCount: $('tl-mob-count'), mobTrack: $('tl-mob-track'),
    mobFill: $('tl-mob-fill'), mobThumb: $('tl-mob-thumb'), mobTicks: $('tl-mob-ticks'),
    mtAlt: $('mt-alt'), mtVel: $('mt-vel'), mtK3: $('mt-k3'), mtV3: $('mt-v3'), mtU3: $('mt-u3'),
    alt: $('t-alt'), vel: $('t-vel'), dr: $('t-dr'), pitch: $('t-pitch'), g: $('t-g'), gbar: $('gbar-fill'),
    apo: $('t-apo'), per: $('t-per'), inc: $('t-inc'), rel: $('t-rel'), relU: $('t-rel-u'), rate: $('t-rate'), ll: $('t-ll'),
    log: $('log'), banner: $('banner'), bannerT: $('banner-t'), bannerS: $('banner-s'),
    labels: $('labels'), dock: $('dockhud'), dockDot: $('dock-dot'), dkR: $('dk-r'), dkV: $('dk-v'), dkO: $('dk-o'), dkA: $('dk-a'), locks: $('locks'),
    map: $('map'), hud: $('hud'), restore: $('hud-restore'),
  };
  const T = mission.times;
  const phases = mission.phases;
  const denom = Math.max(1, phases.length - 1);

  // ---------- 桌面时间线（圆点与进度条百分比 1:1 对齐，支持点击跳转） ----------
  const steps = phases.map((p, i) => {
    const d = document.createElement('div');
    d.className = 'step';
    d.title = p.name;
    d.dataset.phase = p.id;
    d.dataset.t = String(p.t);
    d.style.left = `${(i / denom) * 100}%`;
    d.innerHTML = `<i></i><span>${SHORT_PHASE[p.id] || p.name}</span>`;
    d.addEventListener('click', (e) => {
      e.stopPropagation();
      onSeek?.(p.t);
    });
    el.track.appendChild(d);
    return d;
  });
  el.track.addEventListener('click', (e) => {
    const rect = el.track.getBoundingClientRect();
    if (rect.width <= 0) return;
    const f = clamp((e.clientX - rect.left) / rect.width, 0, 1);
    const idx = f * denom;
    const i0 = Math.floor(idx), i1 = Math.min(phases.length - 1, i0 + 1);
    const t0 = phases[i0].t, t1 = i1 > i0 ? phases[i1].t : T.tEnd;
    onSeek?.(t0 + (t1 - t0) * (idx - i0));
  });

  // ---------- 手机端精简时间线（点击/拖动跳转） ----------
  for (let i = 0; i < phases.length; i++) {
    const tk = document.createElement('i');
    tk.style.left = `${(i / denom) * 100}%`;
    el.mobTicks.appendChild(tk);
  }
  let mobScrub = false;
  const seekMob = (clientX) => {
    const rect = el.mobTrack.getBoundingClientRect();
    if (rect.width <= 0) return;
    const f = clamp((clientX - rect.left) / rect.width, 0, 1);
    const idx = Math.round(f * denom);
    onSeek?.(phases[idx].t);
  };
  el.mobTrack.addEventListener('pointerdown', (e) => {
    mobScrub = true;
    el.mobTrack.setPointerCapture(e.pointerId);
    seekMob(e.clientX);
  });
  el.mobTrack.addEventListener('pointermove', (e) => { if (mobScrub) seekMob(e.clientX); });
  el.mobTrack.addEventListener('pointerup', () => { mobScrub = false; });
  el.mobTrack.addEventListener('pointercancel', () => { mobScrub = false; });

  for (let i = 0; i < 12; i++) el.locks.appendChild(document.createElement('i'));
  const lockEls = [...el.locks.children];

  // ---------- 地面轨迹 ----------
  const mctx = el.map.getContext('2d');
  const MW = el.map.width, MH = el.map.height;
  // lon / lat 为弧度，须乘以 RAD 转为角度再映射至全图坐标
  const X = (lon) => ((lon * RAD + 180) / 360) * MW;
  const Y = (lat) => ((90 - lat * RAD) / 180) * MH;
  const trackOf = (which, step) => mission.groundTrack(-30, T.tEnd, step, which);
  const tracks = { station: trackOf('station', 35), chaser: trackOf('chaser', 25) };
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
      mctx.globalAlpha = pass === 0 ? 0.95 : 0.32;
      mctx.lineWidth = w;
      mctx.stroke();
    }
    mctx.globalAlpha = 1;
  };
  let mapTimer = 0;
  let lastState = null;
  function drawMap(st) {
    if (!st) return;
    const t = st.t;
    mctx.globalAlpha = 1;
    if (mapImage) mctx.drawImage(mapImage, 0, 0, MW, MH);
    else { mctx.fillStyle = '#0a2038'; mctx.fillRect(0, 0, MW, MH); }
    mctx.fillStyle = 'rgba(4,10,26,0.22)';
    mctx.fillRect(0, 0, MW, MH);
    // 夜半球晨昏线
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
    mctx.fillStyle = 'rgba(2,6,20,0.60)';
    mctx.fill();
    // 经纬网
    mctx.strokeStyle = 'rgba(127,227,255,0.11)';
    mctx.lineWidth = 1;
    mctx.beginPath();
    for (let i = 1; i < 6; i++) { mctx.moveTo((i / 6) * MW, 0); mctx.lineTo((i / 6) * MW, MH); }
    for (let i = 1; i < 3; i++) { mctx.moveTo(0, (i / 3) * MH); mctx.lineTo(MW, (i / 3) * MH); }
    mctx.stroke();
    drawTrack(tracks.station, t, '#7dffb0', 2.2);
    drawTrack(tracks.chaser, t, '#ffc46b', 2.2);
    // 酒泉发射场
    const sx = X(SITE.lon), sy = Y(SITE.lat);
    mctx.fillStyle = '#ff6b5e';
    mctx.beginPath(); mctx.moveTo(sx, sy - 7); mctx.lineTo(sx + 5, sy); mctx.lineTo(sx, sy + 7); mctx.lineTo(sx - 5, sy); mctx.closePath(); mctx.fill();
    // 空间站与神舟当前星下点
    const mark = (ll, color, r) => {
      const px = X(ll.lon), py = Y(ll.lat);
      mctx.beginPath(); mctx.arc(px, py, r + 4.5, 0, 6.283); mctx.fillStyle = color + '38'; mctx.fill();
      mctx.beginPath(); mctx.arc(px, py, r, 0, 6.283); mctx.fillStyle = color; mctx.fill();
      mctx.strokeStyle = '#fff'; mctx.lineWidth = 1.5; mctx.stroke();
    };
    mark(unitToLL(eciToEcef(st.station.pos, t)), '#7dffb0', 4.5);
    mark(unitToLL(eciToEcef(st.chaser.pos, t)), '#ffc46b', 4.5);
  }

  // ---------- 事件日志与横幅 ----------
  let lastT = -1e9;
  let bannerTimer = 0;
  function showBanner(title, sub, dur = 2.6) {
    el.bannerT.textContent = title;
    el.bannerS.textContent = sub;
    el.banner.classList.add('show');
    bannerTimer = dur;
  }
  function hideBanner() {
    bannerTimer = 0;
    el.banner.classList.remove('show');
  }
  function addLog(ev) {
    const d = document.createElement('div');
    d.className = ev.tag;
    d.innerHTML = `<time>${fmtTime(ev.t)}</time><span>${ev.text}</span>`;
    el.log.appendChild(d);
    while (el.log.children.length > 14) el.log.removeChild(el.log.firstChild);
    el.log.scrollTop = el.log.scrollHeight;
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
    hideBanner,
    addLog,
    setLabel,
    drawMap,
    redrawMap() { drawMap(lastState); },
    update(st, dt, cam) {
      lastState = st;
      const t = st.t, tl = st.tele;
      el.clock.textContent = fmtTime(t);
      el.phase.textContent = st.phase.name;
      el.phaseEn.textContent = PHASE_EN[st.phase.id] || '';
      const pi = st.phaseIndex;
      const nextT = pi + 1 < phases.length ? phases[pi + 1].t : T.tEnd;
      const frac = clamp((t - phases[pi].t) / Math.max(1, nextT - phases[pi].t), 0, 1);
      const pct = clamp(((pi + frac) / denom) * 100, 0, 100);
      el.fill.style.width = `${pct}%`;
      for (let i = 0; i < steps.length; i++) {
        const cls = i < pi ? 'step done' : i === pi ? 'step on' : 'step';
        if (steps[i].className !== cls) steps[i].className = cls;
      }
      // 移动端进度条 & 迷你遥测
      el.mobTitle.textContent = st.phase.name;
      el.mobCount.textContent = `${pi + 1} / ${phases.length}`;
      el.mobFill.style.width = `${pct}%`;
      el.mobThumb.style.left = `${pct}%`;

      el.alt.textContent = fmt(Math.max(0, tl.alt), 2);
      el.vel.textContent = fmt(tl.speed, 3);
      el.dr.textContent = fmt(Math.max(0, tl.downrange), 1);
      el.pitch.textContent = fmt(tl.pitch, 1);
      el.g.textContent = fmt(tl.gLoad, 2);
      el.gbar.style.width = `${clamp((tl.gLoad / 4.2) * 100, 0, 100)}%`;
      el.apo.textContent = t >= 590 ? fmt(tl.apo, 1) : '--';
      el.per.textContent = t >= 590 ? fmt(tl.per, 1) : '--';
      el.inc.textContent = fmt(INCL / DEG, 2);

      el.mtAlt.textContent = fmt(Math.max(0, tl.alt), tl.alt >= 100 ? 1 : 2);
      el.mtVel.textContent = fmt(tl.speed, 2);

      const rd = t >= T.tB ? tl.range : tl.relDist;
      if (t >= 590) {
        if (rd >= 10000) {
          const s = fmt(rd / 1000, 1);
          el.rel.textContent = s; el.relU.textContent = 'km';
          el.mtK3.textContent = '距站'; el.mtV3.textContent = s; el.mtU3.textContent = 'km';
        } else {
          const s = fmt(rd, 1);
          el.rel.textContent = s; el.relU.textContent = 'm';
          el.mtK3.textContent = '距站'; el.mtV3.textContent = s; el.mtU3.textContent = 'm';
        }
        el.rate.textContent = fmt(Math.abs(tl.relRate), tl.relRate > -10 && tl.relRate < 10 ? 2 : 1);
      } else {
        el.rel.textContent = '--'; el.rate.textContent = '--';
        el.mtK3.textContent = '过载'; el.mtV3.textContent = fmt(tl.gLoad, 2); el.mtU3.textContent = 'G';
      }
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

      // 对接 HUD（仅「对接」机位显示）
      const wantDock = cam === 'dock';
      if (wantDock !== dockOn) { dockOn = wantDock; el.dock.classList.toggle('on', dockOn); }
      if (dockOn) {
        const lat = st.rel ? [st.rel[1], st.rel[2]] : [0, 0];
        const halfCross = Math.min(window.innerWidth * 0.28, window.innerHeight * 0.24, 120);
        const lim = Math.max(24, halfCross - 10);
        const k = lim * 0.85;
        el.dockDot.style.transform = `translate(${clamp(lat[0] * k, -lim, lim)}px, ${clamp(-lat[1] * k, -lim, lim)}px)`;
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
    setVisible(v) {
      el.hud.style.display = v ? '' : 'none';
      if (el.restore) el.restore.classList.toggle('show', !v);
    },
  };
  return api;
}
