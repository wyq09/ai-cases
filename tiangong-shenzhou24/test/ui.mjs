// 神舟二十四号 · UI 回归（ego-lite / ego-browser，禁止 Playwright）
// 运行（先在案例目录起本地服务：python3 -m http.server 8765 --bind 127.0.0.1）：
//   ego-browser nodejs < test/ui.mjs
// 复用常驻 TaskSpace 2 的页面 p1，不新开页面、不关闭 p1；截图写入 ./shots/
const URL = 'http://127.0.0.1:8765/index.html';
// ego 的 nodejs 进程不继承 shell 环境（cwd 为 /），截图目录必须写绝对路径
const SHOT_DIR = '/Users/yiqunwu/wuyiqun/power_project/ai-x/ai_coding/ai-cases/tiangong-shenzhou24/shots/';
const task = await taskSpace(2);
const page = task.page('p1');
await page.cdp('egoAutomated.disable');
await page.cdp('Runtime.enable');
await page.goto(URL + '?ui=' + Date.now(), { timeout: 60000 });
await page.waitForTimeout(4500);

let pass = 0, fail = 0;
const ok = (c, msg) => { c ? pass++ : fail++; console.log(`${c ? '  ok  ' : ' FAIL '} ${msg}`); };

// 收集运行期错误
await page.evaluate(() => {
  window.__errs = [];
  window.addEventListener('error', (e) => window.__errs.push(String(e.message || e)));
  window.addEventListener('unhandledrejection', (e) => window.__errs.push(String(e.reason)));
});
await page.evaluate(() => { window.SIM.pause(); document.getElementById('start').classList.add('hide'); });

// 采样画布亮度（5×5 网格取最大值），用于确认画面不是全黑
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
  { t: 2, name: '02-ignition', rig: 'pad', phase: 'liftoff', dock: false, wait: 4000 },
  { t: 26, name: '03-liftoff', rig: 'chase', phase: 'pitchover', dock: false, wait: 3500 },
  { t: 154, name: '04-booster', rig: 'chase', phase: 'booster', dock: false },
  { t: 170, name: '05-staging', rig: 'chase', phase: 'staging', dock: false },
  { t: 215, name: '06-fairing', rig: 'chase', phase: 'fairing', dock: false },
  { t: 900, name: '07-coast', rig: 'chase', phase: 'coast', dock: false },
  { t: 9000, name: '08-phasing-night', rig: 'overview', phase: 'phasing', dock: false, del: 55 },
  { t: 14500, name: '09-approach', rig: 'approach', phase: 'approach', dock: false },
  { t: 15200, name: '10-approach-near', rig: 'approach', phase: 'approach', dock: false },
  { t: 15500, name: '11-dock', rig: 'dock', phase: 'approach', dock: true },
  { t: 16010, name: '12-success', rig: 'station', phase: 'success', dock: false },
];

for (const s of SHOTS) {
  await page.evaluate((s) => {
    const S = window.SIM;
    S.setTime(s.t);
    S.director.setMode('auto');
    S.director.resetUser();
    S.director.user.del = s.del || 0;
  }, s);
  await page.waitForTimeout(s.wait || 2600);
  await page.screenshot({ path: SHOT_DIR + s.name + '.png' });
  const r = await page.evaluate(() => ({
    info: window.SIM.info(),
    dockOn: document.getElementById('dockhud').classList.contains('on'),
    errs: window.__errs.length,
    phaseText: (document.getElementById('phase') || {}).textContent || '',
  }));
  const l = await lum();
  ok(r.info.rig === s.rig, `${s.name} 机位 = ${s.rig}（实测 ${r.info.rig}）`);
  ok(r.info.phase === s.phase, `${s.name} 阶段 = ${s.phase}（实测 ${r.info.phase}）`);
  ok(r.dockOn === s.dock, `${s.name} 对接准星${s.dock ? '显示' : '隐藏'}（实测 ${r.dockOn}）`);
  ok(l > 24, `${s.name} 画面非全黑（采样最大亮度和 ${l}）`);
  ok(r.errs === 0, `${s.name} 运行期零报错`);
}

// 全局检查
const g = await page.evaluate(() => ({
  dt: window.SIM.dtStats,
  calls: window.SIM.renderer.info.render.calls,
  tris: window.SIM.renderer.info.render.triangles,
  errs: window.__errs,
  tex: { day: window.SIM.earth.scene.children[0].material.uniforms.uDay.value.image.width, night: window.SIM.earth.scene.children[0].material.uniforms.uNight.value.image.width },
}));
ok(g.dt.neg === 0, `dt 无负值（n=${g.dt.n}, neg=${g.dt.neg}）`);
ok(g.calls > 20 && g.tris > 50000, `渲染负载正常（calls=${g.calls}, tris=${g.tris}）`);
ok(g.tex.day === 5120 && g.tex.night === 3600, `贴图分辨率 day=${g.tex.day} night=${g.tex.night}`);
ok(g.errs.length === 0, `全程零运行期报错（${g.errs.join(' | ') || '无'}）`);

console.log(`\n${fail === 0 ? '全绿' : '有失败'}：${pass} 项通过 / ${fail} 项失败`);
