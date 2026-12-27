// Skyrail Cascade HD ego-browser visual & interaction regression
// Run via: node skyrail-cascade/test/ego.mjs
const path = await import('node:path');
const fs = await import('node:fs');

const here = globalThis.__CASE_DIR;
if (!here) throw new Error('Run via: node skyrail-cascade/test/ego.mjs');

const NAME = 'skyrail-cascade-qa';
const spaces = await listTaskSpaces();
const existing = spaces.find((s) => s.name === NAME && s.ownership === 'agent');
const task = existing ? await useTaskSpace(NAME) : await createTaskSpace(NAME);
const page = task.page('p1');

const shots = path.join(here, 'shots');
fs.mkdirSync(shots, { recursive: true });

let pass = 0, fail = 0;
const errors = [];
const ok = (cond, msg, extra) => {
  if (cond) pass++;
  else fail++;
  console.log(`${cond ? '  ok  ' : ' FAIL '} ${msg}${extra === undefined ? '' : ' — ' + extra}`);
};

const waitFrames = async (n = 4) => {
  await page.evaluate((count) => new Promise((resolve) => {
    let i = 0;
    const step = () => (++i >= count ? resolve() : requestAnimationFrame(step));
    requestAnimationFrame(step);
  }), n);
};

try {
  await page.cdp('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 2, mobile: false });
  await page.goto('file://' + path.join(here, 'index.html'));
  await page.waitForFunction(() => window.__SKYRAIL__ && typeof window.__SKYRAIL_ASSETS_READY__ === 'function', undefined, { timeout: 20000 });
  await page.evaluate(() => window.__SKYRAIL_ASSETS_READY__());
  await page.evaluate(() => {
    window.__ERRS__ = [];
    window.addEventListener('error', (e) => window.__ERRS__.push(e.message || String(e)));
    window.addEventListener('unhandledrejection', (e) => window.__ERRS__.push(String(e.reason)));
    localStorage.removeItem('skyrail-cascade-v1');
  });
  await waitFrames(8);

  // 1. Title screen (Retina 1440x900 @2x)
  let st = await page.evaluate(() => window.__SKYRAIL__.getState());
  ok(st.mode === 'title', 'boots to live 3D title screen', JSON.stringify({ mode: st.mode, fps: st.fps }));
  await page.evaluate(() => window.__SKYRAIL__.freeze(true));
  await waitFrames(3);
  await page.screenshot({ path: path.join(shots, 'title.png') });

  // 2. Stage Select verification (all 8 stages)
  await page.evaluate(() => {
    window.__SKYRAIL__.freeze(false);
    document.querySelector('[data-action="stages"]').click();
  });
  await waitFrames(3);
  const stageCards = await page.evaluate(() => document.querySelectorAll('.card').length);
  ok(stageCards === 8, 'Stage Select renders all 8 stages', 'cards=' + stageCards);

  // 3. Stage 1 Cascade Rim opening gameplay
  await page.evaluate(() => {
    window.__SKYRAIL__.startStage(0, 12);
    window.__SKYRAIL__.advance(0.86);
  });
  await waitFrames(4);
  st = await page.evaluate(() => window.__SKYRAIL__.getState());
  ok(st.mode === 'playing' && st.rings > 0 && st.speedKmh >= 245, 'Stage 1 runs, collects hex rings & holds speed', JSON.stringify({ rings: st.rings, speed: Math.round(st.speedKmh) }));
  await page.screenshot({ path: path.join(shots, 'cascade.png') });

  // 4. Canyon Drop + Overdrive Hoops + Rainbow
  const s1Events = await page.evaluate(() => window.__SKYRAIL__.events(0));
  const rampEv = s1Events.find((e) => e.type === 'ramp');
  ok(!!rampEv, 'Stage 1 has Canyon Drop ramp', rampEv ? 's=' + rampEv.s : 'missing');
  if (rampEv) {
    await page.evaluate((s) => {
      window.__SKYRAIL__.startStage(0, s - 15);
      window.__SKYRAIL__.advance(1.55);
    }, rampEv.s);
    await waitFrames(4);
    st = await page.evaluate(() => window.__SKYRAIL__.getState());
    ok(st.isAirborne || st.speedKmh > 290, 'Canyon Drop launches player airborne / overdrive', JSON.stringify({ air: st.isAirborne, speed: Math.round(st.speedKmh) }));
    await page.screenshot({ path: path.join(shots, 'drop.png') });
  }

  // 5. Golden Grind Rail + Barrier
  const railEv = s1Events.find((e) => e.type === 'rail');
  ok(!!railEv, 'Stage 1 has Golden Grind Rail', railEv ? 's=' + railEv.s : 'missing');
  if (railEv) {
    await page.evaluate((s) => {
      window.__SKYRAIL__.startStage(0, s - 18);
      window.__SKYRAIL__.advance(0.5);
    }, railEv.s);
    await waitFrames(4);
    await page.screenshot({ path: path.join(shots, 'grind.png') });
  }

  // 6. Colossal Sun Engine Portal
  const sunEv = s1Events.find((e) => e.type === 'sun');
  ok(!!sunEv, 'Stage 1 has Colossal Sun Engine portal', sunEv ? 's=' + sunEv.s : 'missing');
  if (sunEv) {
    await page.evaluate((s) => {
      window.__SKYRAIL__.startStage(0, s - 42);
      window.__SKYRAIL__.advance(0.12);
    }, sunEv.s);
    await waitFrames(4);
    await page.screenshot({ path: path.join(shots, 'sun.png') });
  }

  // 7. Finish Gantry + Twin Monolith Pylons + Real-Time Planar Road Reflection!
  const finEv = s1Events.find((e) => e.type === 'finish');
  ok(!!finEv, 'Stage 1 has Finish gantry', finEv ? 's=' + finEv.s : 'missing');
  if (finEv) {
    await page.evaluate((s) => {
      window.__SKYRAIL__.startStage(0, s - 54);
      window.__SKYRAIL__.advance(0.18);
    }, finEv.s);
    await waitFrames(4);
    await page.screenshot({ path: path.join(shots, 'finish.png') });
  }

  // 8. Endless Cascade mode check
  await page.evaluate(() => {
    window.__SKYRAIL__.startEndless();
    window.__SKYRAIL__.advance(1.2);
  });
  await waitFrames(3);
  st = await page.evaluate(() => window.__SKYRAIL__.getState());
  ok(st.stageIndex === -1 && st.s > 30, 'Endless mode streams infinitely', JSON.stringify({ s: Math.round(st.s), chunks: st.chunks }));

  // 9. Pause & Resume
  await page.evaluate(() => window.__SKYRAIL__.pause());
  await waitFrames(2);
  ok((await page.evaluate(() => window.__SKYRAIL__.getState().mode)) === 'paused', 'Pause enters paused screen');
  await page.evaluate(() => window.__SKYRAIL__.pause());
  await waitFrames(2);
  ok((await page.evaluate(() => window.__SKYRAIL__.getState().mode)) === 'playing', 'Resume returns to playing');

  // 10. Mobile Portrait (390x844 @2x)
  await page.cdp('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await page.evaluate(() => {
    window.__SKYRAIL__.startStage(0, 12);
    window.__SKYRAIL__.advance(0.85);
  });
  await waitFrames(5);
  const portraitCheck = await page.evaluate(() => {
    const touchVisible = getComputedStyle(document.getElementById('touch')).display !== 'none';
    const overflow = document.documentElement.scrollWidth > window.innerWidth + 1;
    const jumpRect = document.getElementById('jump').getBoundingClientRect();
    const boostRect = document.getElementById('boost').getBoundingClientRect();
    const noOverlap = boostRect.right <= jumpRect.left + 2;
    return { touchVisible, overflow, noOverlap };
  });
  ok(portraitCheck.touchVisible && !portraitCheck.overflow && portraitCheck.noOverlap, 'Mobile Portrait 390x844 touch HUD clean & zero overlap', JSON.stringify(portraitCheck));
  await page.screenshot({ path: path.join(shots, 'portrait.png') });

  // 11. Mobile Landscape (844x390 @2x)
  await page.cdp('Emulation.setDeviceMetricsOverride', { width: 844, height: 390, deviceScaleFactor: 2, mobile: true });
  await page.evaluate(() => {
    window.__SKYRAIL__.startStage(0, 480);
    window.__SKYRAIL__.advance(0.6);
  });
  await waitFrames(5);
  const landCheck = await page.evaluate(() => {
    const touchVisible = getComputedStyle(document.getElementById('touch')).display !== 'none';
    const overflow = document.documentElement.scrollWidth > window.innerWidth + 1;
    return { touchVisible, overflow };
  });
  ok(landCheck.touchVisible && !landCheck.overflow, 'Mobile Landscape 844x390 touch HUD clean', JSON.stringify(landCheck));
  await page.screenshot({ path: path.join(shots, 'landscape.png') });

  // 12. Console / Runtime error check
  const errs = await page.evaluate(() => window.__ERRS__ || []);
  ok(errs.length === 0, 'Zero runtime page errors', errs.length ? errs.join(' | ') : 'clean');
  if (errs.length) errors.push(...errs);

  // Restore desktop viewport cleanly
  await page.cdp('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
} finally {
  console.log(`\nEGO QA SUMMARY: ${pass} passed, ${fail} failed.`);
  if (fail > 0) process.exit(1);
}
