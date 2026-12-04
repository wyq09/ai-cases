// 神舟二十四号 · UI 与多端视觉回归（ego-browser，禁止 Playwright）
// 运行（先在案例目录起本地服务：python3 -m http.server 8765 --bind 127.0.0.1）：
//   ego-browser nodejs < test/ui.mjs
// 复用常驻 TaskSpace 的页面 p1，不新开页面、不关闭 p1；截图写入 ./shots/
const URL = 'http://127.0.0.1:8765/index.html';
const SHOT_DIR = '/Users/yiqunwu/wuyiqun/power_project/ai-x/ai_coding/ai-cases/tiangong-shenzhou24/shots/';

const spaces = await listTaskSpaces();
const existing = spaces.find((s) => s.name === 'tiangong-shenzhou24-opt' && s.ownership === 'agent');
const task = existing ? await taskSpace(existing.id) : await taskSpace('tiangong-shenzhou24-opt');
console.log({ taskSpaceId: task.spaceId, name: task.name });
const page = task.page('p1');
await page.cdp('egoAutomated.disable');
await page.cdp('Runtime.enable');

async function setViewport(width, height, mobile = false, dpr = 1) {
  await page.cdp('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: dpr, mobile });
  await page.cdp('Emulation.setTouchEmulationEnabled', { enabled: mobile });
}

await setViewport(1440, 900, false, 1);
await page.goto(URL + '?ui=' + Date.now(), { timeout: 60000 });
await page.waitForFunction(() => Boolean(window.SIM && window.SIM.perf && window.SIM.perf.firstFrameMs > 0), undefined, { timeout: 15000 });

let pass = 0, fail = 0;
const ok = (c, msg) => { c ? pass++ : fail++; console.log(`${c ? '  ok  ' : ' FAIL '} ${msg}`); };

// 收集运行期错误
await page.evaluate(() => {
  window.__errs = [];
  window.addEventListener('error', (e) => window.__errs.push(String(e.message || e)));
  window.addEventListener('unhandledrejection', (e) => window.__errs.push(String(e.reason)));
});

// 1. 冷启动性能与初始化校验
const perf = await page.evaluate(() => ({
  perf: window.SIM.perf,
  startReady: !document.getElementById('btn-start').disabled,
}));
console.log('— 冷启动性能 —', perf.perf);
ok(perf.startReady, '启动按钮已解锁就绪');
ok(perf.perf.bootMs < 1000, `冷启动 bootMs < 1000 ms（实测 ${perf.perf.bootMs} ms）`);
ok(perf.perf.firstFrameMs < 3500, `首帧渲染 firstFrameMs < 3500 ms（实测 ${perf.perf.firstFrameMs} ms，其中含首帧 GPU 着色器编译）`);

await page.evaluate(() => {
  window.SIM.noDynScale = true;
  window.SIM.pause();
  document.getElementById('start').classList.add('hide');
});

// 2. 顶部时间线对齐、防重叠、防裁切 & 点击跳转
await page.evaluate(() => window.SIM.setTime(1600));
await page.waitForTimeout(150);
const tlCheck = await page.evaluate(() => {
  const tb = document.getElementById('topbar').getBoundingClientRect();
  const tl = document.getElementById('timeline').getBoundingClientRect();
  const fill = document.getElementById('tl-fill').getBoundingClientRect();
  const steps = [...document.querySelectorAll('#timeline .step')];
  const onDot = document.querySelector('#timeline .step.on i').getBoundingClientRect();
  let clipped = 0, overlap = 0;
  const spanRects = steps.map((s) => s.querySelector('span').getBoundingClientRect());
  for (const r of spanRects) {
    if (r.bottom > tl.bottom + 1 || r.top < tl.top - 1 || r.left < tl.left - 2 || r.right > tl.right + 2) clipped++;
  }
  for (let i = 0; i < spanRects.length - 1; i++) {
    if (spanRects[i].right > spanRects[i + 1].left + 1) overlap++;
  }
  const dotCenterX = onDot.left + onDot.width / 2;
  const fillRightErr = Math.abs(fill.right - dotCenterX);
  return {
    gapTop: tl.top - tb.bottom,
    stepCount: steps.length,
    clipped,
    overlap,
    fillRightErr,
    tlBottom: tl.bottom,
  };
});
ok(tlCheck.gapTop >= -1, `时间线与顶栏无重叠（间距 ${tlCheck.gapTop.toFixed(1)} px）`);
ok(tlCheck.stepCount === 20, `时间线包含全部 20 个阶段节点（实测 ${tlCheck.stepCount}）`);
ok(tlCheck.clipped === 0 && tlCheck.overlap === 0, `时间线文字零裁切零重叠（clipped=${tlCheck.clipped}, overlap=${tlCheck.overlap}）`);

// 点击第 11 个节点（轨道抬升）验证精准跳转与进度条圆心对齐
await page.click('#timeline .step >> nth=10', { label: 'Click burn timeline step' });
await page.waitForTimeout(160);
const jumpCheck = await page.evaluate(() => {
  const S = window.SIM;
  const fill = document.getElementById('tl-fill').getBoundingClientRect();
  const onDot = document.querySelector('#timeline .step.on i').getBoundingClientRect();
  return {
    phase: S.info().phase,
    err: Math.abs(fill.right - (onDot.left + onDot.width / 2)),
  };
});
ok(jumpCheck.phase === 'burn', `点击时间线节点精确跳转（phase=${jumpCheck.phase}）`);
ok(jumpCheck.err <= 6, `进度条右缘与当前高亮圆点圆心对齐（误差 ${jumpCheck.err.toFixed(2)} px）`);

// 3. 地面轨迹小地图验证（不再坍缩于原点）
const mapSpan = await page.evaluate(() => {
  const c = document.getElementById('map');
  const ctx = c.getContext('2d');
  const d = ctx.getImageData(0, 0, c.width, c.height).data;
  let minX = c.width, maxX = -1, minY = c.height, maxY = -1, hits = 0;
  for (let y = 0; y < c.height; y += 2) {
    for (let x = 0; x < c.width; x += 2) {
      const i = (y * c.width + x) * 4;
      const r = d[i], g = d[i + 1], b = d[i + 2];
      const isGreenTrack = g > 190 && r < 160 && b > 120 && b < 210;
      const isAmberTrack = r > 210 && g > 150 && g < 215 && b < 140;
      if (isGreenTrack || isAmberTrack) {
        hits++;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  return { hits, spanX: (maxX - minX) / c.width, spanY: (maxY - minY) / c.height };
});
ok(mapSpan.hits > 30 && mapSpan.spanX > 0.35 && mapSpan.spanY > 0.25,
  `地面轨迹小地图完整跨越全球绘制（hits=${mapSpan.hits}, spanX=${(mapSpan.spanX * 100).toFixed(0)}%, spanY=${(mapSpan.spanY * 100).toFixed(0)}%）`);

// 4. 镜头稳定性与 FOV 单调过渡校验
await page.evaluate(() => { window.SIM.pause(); window.SIM.setTime(2); });
await page.waitForTimeout(200);
const pauseDrift = await page.evaluate(() => new Promise((res) => {
  const p0 = window.SIM.nearCam.position.clone();
  const q0 = window.SIM.nearCam.quaternion.clone();
  let maxP = 0, maxQ = 0, n = 0;
  const tick = () => {
    const p = window.SIM.nearCam.position;
    const q = window.SIM.nearCam.quaternion;
    maxP = Math.max(maxP, p.distanceTo(p0));
    maxQ = Math.max(maxQ, 1 - Math.abs(q.dot(q0)));
    if (++n < 15) requestAnimationFrame(tick);
    else res({ maxP, maxQ });
  };
  requestAnimationFrame(tick);
}));
ok(pauseDrift.maxP === 0 && pauseDrift.maxQ === 0, `暂停状态下镜头绝对静止零晃动（posDrift=${pauseDrift.maxP}, quatDrift=${pauseDrift.maxQ}）`);

// 播放态太空段无剧烈晃动 & 切机位 FOV 平滑单调
await page.evaluate(() => {
  window.SIM.setTime(90);
  window.SIM.director.setMode('chase');
  window.SIM.director.snap();
  window.SIM.play();
});
await page.waitForTimeout(350);
const fovSweep = await page.evaluate(() => new Promise((res) => {
  window.SIM.director.setMode('onboard'); // 46 -> 74
  const fovs = [];
  let n = 0;
  const tick = () => {
    fovs.push(window.SIM.nearCam.fov);
    if (++n < 18) requestAnimationFrame(tick);
    else {
      window.SIM.pause();
      let back = 0;
      for (let i = 1; i < fovs.length; i++) if (fovs[i] < fovs[i - 1] - 0.05) back++;
      res({ f0: fovs[0], f1: fovs[fovs.length - 1], back });
    }
  };
  requestAnimationFrame(tick);
}));
ok(fovSweep.back === 0 && fovSweep.f1 > fovSweep.f0, `机位切换 FOV 单调平滑过渡（${fovSweep.f0.toFixed(1)}° -> ${fovSweep.f1.toFixed(1)}°, 回弹=${fovSweep.back}）`);

// 5. 隐藏与恢复 HUD 按钮
await page.click('#btn-hud', { label: 'Hide HUD' });
await page.waitForTimeout(80);
const hid = await page.evaluate(() => ({
  hudDisp: getComputedStyle(document.getElementById('hud')).display,
  restoreDisp: getComputedStyle(document.getElementById('hud-restore')).display,
}));
ok(hid.hudDisp === 'none' && hid.restoreDisp !== 'none', '隐藏 HUD 后悬浮恢复按钮可见');
await page.click('#hud-restore', { label: 'Restore HUD' });
await page.waitForTimeout(80);
const restored = await page.evaluate(() => ({
  hudDisp: getComputedStyle(document.getElementById('hud')).display,
  restoreDisp: getComputedStyle(document.getElementById('hud-restore')).display,
}));
ok(restored.hudDisp !== 'none' && restored.restoreDisp === 'none', '点击悬浮按钮恢复完整 HUD');

// 6. 桌面端 12 关键帧实拍与核心断言
const lum = () => page.evaluate(() => new Promise((res) => {
  requestAnimationFrame(() => {
    const gl = window.SIM.renderer.getContext();
    const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    const b = new Uint8Array(4);
    let mx = 0;
    for (let i = 1; i < 5; i++) for (let j = 1; j < 5; j++) {
      gl.readPixels(Math.floor(w * i / 5), Math.floor(h * j / 5), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, b);
      mx = Math.max(mx, b[0] + b[1] + b[2]);
    }
    res(mx);
  });
}));

const SHOTS = [
  { t: -20, name: '01-pad', rig: 'pad', phase: 'prelaunch', dock: false },
  { t: 2, name: '02-ignition', rig: 'pad', phase: 'liftoff', dock: false, wait: 2200 },
  { t: 26, name: '03-liftoff', rig: 'chase', phase: 'pitchover', dock: false, wait: 1800 },
  { t: 154, name: '04-booster', rig: 'chase', phase: 'booster', dock: false },
  { t: 170, name: '05-staging', rig: 'chase', phase: 'staging', dock: false },
  { t: 215, name: '06-fairing', rig: 'chase', phase: 'fairing', dock: false },
  { t: 900, name: '07-coast', rig: 'chase', phase: 'coast', dock: false },
  { t: 9000, name: '08-phasing-night', rig: 'overview', phase: 'phasing', dock: false, del: 55, wait: 1200 },
  { t: 14500, name: '09-approach', rig: 'approach', phase: 'approach', dock: false },
  { t: 15200, name: '10-approach-near', rig: 'approach', phase: 'approach', dock: false },
  { t: 15500, name: '11-dock', rig: 'dock', phase: 'approach', dock: true },
  { t: 16010, name: '12-success', rig: 'station', phase: 'success', dock: false },
];

for (const s of SHOTS) {
  await page.evaluate((s) => {
    const S = window.SIM;
    S.pause();
    S.setTime(s.t);
    S.director.setMode('auto');
    S.director.resetUser();
    S.director.user.del = s.del || 0;
    S.director.snap();
  }, s);
  await page.waitForTimeout(s.wait || 600);
  await page.screenshot({ path: SHOT_DIR + s.name + '.png' });
  const r = await page.evaluate(() => ({
    info: window.SIM.info(),
    dockOn: document.getElementById('dockhud').classList.contains('on'),
    errs: window.__errs.length,
    altText: document.getElementById('t-alt').textContent,
  }));
  const l = await lum();
  ok(r.info.rig === s.rig, `${s.name} 机位 = ${s.rig}（实测 ${r.info.rig}）`);
  ok(r.info.phase === s.phase, `${s.name} 阶段 = ${s.phase}（实测 ${r.info.phase}）`);
  ok(r.dockOn === s.dock, `${s.name} 对接准星${s.dock ? '显示' : '隐藏'}（实测 ${r.dockOn}）`);
  ok(l > 24, `${s.name} 画面非全黑（采样最大亮度和 ${l}）`);
  if (s.name === '01-pad') ok(r.altText === '0.00', `起飞前高度显示 0.00（实测 ${r.altText}）`);
  ok(r.errs === 0, `${s.name} 运行期零报错`);
}

// 7. 手机竖屏 390x844 适配与交互回归
await setViewport(390, 844, true, 2);
await page.evaluate(() => {
  window.dispatchEvent(new Event('resize'));
  const S = window.SIM;
  S.setTime(2);
  S.director.setMode('auto');
  S.director.resetUser();
  S.director.snap();
});
await page.waitForTimeout(800);
const mobPortGeo = await page.evaluate(() => {
  const sw = document.documentElement.scrollWidth, iw = window.innerWidth, ih = window.innerHeight;
  const ts = document.getElementById('top-stack').getBoundingClientRect();
  const ct = document.getElementById('controls').getBoundingClientRect();
  const mt = document.getElementById('mini-tele').getBoundingClientRect();
  const tl = document.getElementById('tl-mobile').getBoundingClientRect();
  return {
    overflow: sw > iw + 1,
    sw, iw, ih,
    topBottom: ts.bottom,
    ctrlTop: ct.top,
    ctrlBottom: ct.bottom,
    freeCenterH: ct.top - ts.bottom,
    miniTeleOk: mt.height > 15 && mt.right <= iw + 1,
    tlMobOk: tl.height > 20 && tl.right <= iw + 1,
  };
});
ok(!mobPortGeo.overflow, `手机竖屏 390×844 零横向溢出（sw=${mobPortGeo.sw}, iw=${mobPortGeo.iw}）`);
ok(mobPortGeo.miniTeleOk && mobPortGeo.tlMobOk && mobPortGeo.ctrlBottom <= mobPortGeo.ih + 1 && mobPortGeo.freeCenterH > 400,
  `手机竖屏布局完整不遮挡主画布（中心可视高 ${mobPortGeo.freeCenterH.toFixed(0)} px）`);
await page.screenshot({ path: SHOT_DIR + 'mobile-portrait-pad.png' });

// 数据抽屉打开 & 三标签切换
await page.click('#btn-data', { label: 'Open mobile data drawer' });
await page.waitForTimeout(200);
const drawerTele = await page.evaluate(() => ({
  open: document.getElementById('panels-wrap').classList.contains('open'),
  teleVis: getComputedStyle(document.getElementById('telemetry')).display !== 'none',
}));
await page.click('#drawer-tabs [data-tab="map"]', { label: 'Switch to Ground Track tab' });
await page.waitForTimeout(200);
const drawerMap = await page.evaluate(() => {
  const r = document.getElementById('map').getBoundingClientRect();
  return {
    tab: document.getElementById('panels-wrap').dataset.tab,
    mapW: r.width,
    mapH: r.height,
  };
});
await page.screenshot({ path: SHOT_DIR + 'mobile-portrait-drawer.png' });
await page.click('#drawer-tabs [data-tab="log"]', { label: 'Switch to Event Log tab' });
await page.waitForTimeout(200);
const drawerLog = await page.evaluate(() => ({
  tab: document.getElementById('panels-wrap').dataset.tab,
  logVis: getComputedStyle(document.getElementById('logbox')).display !== 'none',
}));
await page.click('#drawer-close', { label: 'Close mobile data drawer' });
await page.waitForTimeout(160);
const actRowFit = await page.evaluate(() => {
  const row = document.querySelector('#controls .act-row');
  return { sw: row.scrollWidth, cw: row.clientWidth, ok: row.scrollWidth <= row.clientWidth + 2 };
});
ok(actRowFit.ok, `手机竖屏底栏操作按钮全部可见零裁切（scrollW=${actRowFit.sw}, clientW=${actRowFit.cw}）`);
ok(drawerTele.open && drawerTele.teleVis && drawerMap.tab === 'map' && drawerMap.mapW > 280 && drawerLog.tab === 'log' && drawerLog.logVis,
  `手机数据抽屉开关与三标签切换正常（${JSON.stringify({ drawerTele, drawerMap, drawerLog })}）`);

// 手机单指拖拽 & 双指捏合缩放触控回归
const touchBefore = await page.evaluate(() => ({ daz: window.SIM.director.user.daz, zoom: window.SIM.director.user.zoom }));
await page.cdp('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 195, y: 420, id: 1 }] });
await page.cdp('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 255, y: 400, id: 1 }] });
await page.cdp('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
await page.waitForTimeout(100);
await page.cdp('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 160, y: 420, id: 2 }, { x: 230, y: 420, id: 3 }] });
await page.cdp('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 110, y: 420, id: 2 }, { x: 280, y: 420, id: 3 }] });
await page.cdp('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
await page.waitForTimeout(120);
const touchAfter = await page.evaluate(() => ({ daz: window.SIM.director.user.daz, zoom: window.SIM.director.user.zoom }));
ok(Math.abs(touchAfter.daz - touchBefore.daz) > 5 && touchAfter.zoom < touchBefore.zoom,
  `手机单指旋转与双指捏合缩放生效（Δaz=${(touchAfter.daz - touchBefore.daz).toFixed(1)}°, zoom=${touchAfter.zoom.toFixed(2)}）`);

// 手机竖屏对接准星适配
await page.evaluate(() => {
  const S = window.SIM;
  S.setTime(15500);
  S.director.setMode('auto');
  S.director.resetUser();
  S.director.snap();
});
await page.waitForTimeout(500);
const mobDock = await page.evaluate(() => {
  const cross = document.querySelector('#dockhud .cross').getBoundingClientRect();
  return { inside: cross.left >= 0 && cross.right <= window.innerWidth && cross.width > 120 };
});
ok(mobDock.inside, '手机竖屏对接准星尺寸自适应且不裁切');
await page.screenshot({ path: SHOT_DIR + 'mobile-portrait-dock.png' });

// 8. 手机横屏 844x390 适配回归
await setViewport(844, 390, true, 2);
await page.evaluate(() => {
  window.dispatchEvent(new Event('resize'));
  const S = window.SIM;
  S.setTime(16010);
  S.director.setMode('auto');
  S.director.resetUser();
  S.director.snap();
});
await page.waitForTimeout(600);
const mobLandGeo = await page.evaluate(() => {
  const sw = document.documentElement.scrollWidth, iw = window.innerWidth, ih = window.innerHeight;
  const ts = document.getElementById('top-stack').getBoundingClientRect();
  const ct = document.getElementById('controls').getBoundingClientRect();
  return { overflow: sw > iw + 1, freeCenterH: ct.top - ts.bottom, ctrlBottom: ct.bottom, ih };
});
ok(!mobLandGeo.overflow && mobLandGeo.ctrlBottom <= mobLandGeo.ih + 1 && mobLandGeo.freeCenterH >= 200,
  `手机横屏 844×390 零溢出且中心视口充裕（freeH=${mobLandGeo.freeCenterH.toFixed(0)} px）`);
await page.screenshot({ path: SHOT_DIR + 'mobile-landscape-orbit.png' });

// 全局检查 & 清理模拟视口恢复桌面常态
const g = await page.evaluate(() => ({
  dt: window.SIM.dtStats,
  calls: window.SIM.renderer.info.render.calls,
  tris: window.SIM.renderer.info.render.triangles,
  errs: window.__errs,
  tex: {
    day: window.SIM.earth.scene.children[0].material.uniforms.uDay.value.image.width,
    night: window.SIM.earth.scene.children[0].material.uniforms.uNight.value.image.width,
  },
}));
await page.cdp('Emulation.setTouchEmulationEnabled', { enabled: false });
await page.cdp('Emulation.clearDeviceMetricsOverride');

ok(g.dt.neg === 0, `dt 无负值（n=${g.dt.n}, neg=${g.dt.neg}）`);
ok(g.calls > 15 && g.tris > 30000, `渲染负载正常（calls=${g.calls}, tris=${g.tris}）`);
ok(g.tex.day === 2048 && g.tex.night === 1536, `优化贴图分辨率 day=${g.tex.day} night=${g.tex.night}`);
ok(g.errs.length === 0, `全程零运行期报错（${g.errs.join(' | ') || '无'}）`);

console.log(`\n${fail === 0 ? '全绿' : '有失败'}：${pass} 项通过 / ${fail} 项失败`);
if (fail > 0) process.exitCode = 1;
