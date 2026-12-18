// 10 Loading UI Effects — ego-browser desktop + mobile visual & interaction regression
// Run via: node loading-ui-10/test/ego.mjs
// Reuses persistent TaskSpace page `p1`; never opens unclosed pages.
import path from 'node:path';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';

const here = globalThis.__CASE_DIR;
if (!here) throw new Error('Please run via: node loading-ui-10/test/ego.mjs');

const BASE = pathToFileURL(path.join(here, 'index.html')).href;
const SHOTS = path.join(here, 'shots');
fs.mkdirSync(SHOTS, { recursive: true });

const NAME = 'loading-ui-10 regression';
const entry = (await listTaskSpaces()).find((s) => s.name === NAME);
const task = entry ? await taskSpace(entry.id) : await taskSpace(NAME);
const page = task.page('p1');
await page.cdp('egoAutomated.disable');
await page.cdp('Runtime.enable');

const setVP = async (width, height, mobile, dpr) => {
  await page.cdp('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: dpr, mobile });
  await page.cdp('Emulation.setTouchEmulationEnabled', { enabled: mobile });
  await page.waitForTimeout(240);
};

let pass = 0;
let fail = 0;
const ok = (cond, msg, extra) => {
  if (cond) pass++;
  else fail++;
  console.log(`${cond ? '  ok  ' : ' FAIL '} ${msg}${extra === undefined ? '' : ' — ' + extra}`);
};

const evalFn = (fn, arg) => (arg === undefined ? page.evaluate(fn) : page.evaluate(fn, arg));

// Showcase mid-action timestamps for each of the 10 effects
const MID_TIMES = [1.05, 1.32, 1.15, 1.38, 1.48, 1.08, 1.12, 1.35, 1.42, 1.55];
const DONE_TIMES = [2.68, 2.68, 2.85, 2.75, 2.72, 2.82, 2.75, 2.78, 2.75, 2.48];

try {
  /* ========== 1. Desktop 1280×800 ========== */
  await setVP(1280, 800, false, 2);
  await page.goto(BASE);
  await page.waitForFunction(() => Boolean(window.__LOADING_UI__), undefined, { timeout: 15000 });
  await evalFn(() => {
    window.__errs = [];
    window.addEventListener('error', (e) => window.__errs.push(String(e.message)));
    window.addEventListener('unhandledrejection', (e) => window.__errs.push(String(e.reason)));
  });
  await page.waitForTimeout(200);

  const boot = await evalFn(() => {
    const api = window.__LOADING_UI__;
    api.pause();
    const canvas = document.getElementById('stage-canvas');
    const r = canvas.getBoundingClientRect();
    return {
      count: api.EFFECTS.length,
      state: api.getState(),
      canvasW: r.width,
      canvasH: r.height,
      overflowX: document.documentElement.scrollWidth > window.innerWidth + 1,
      pills: document.querySelectorAll('.dock-pill').length,
      cards: document.querySelectorAll('.effect-card').length,
    };
  });

  ok(boot.count === 10, '10 effects registered', boot.count);
  ok(boot.canvasW >= 1200 && boot.canvasH >= 750, 'Desktop canvas fills viewport', `${boot.canvasW}x${boot.canvasH}`);
  ok(!boot.overflowX, 'Desktop zero horizontal overflow');
  ok(boot.pills === 10 && boot.cards === 10, '10 dock pills & 10 gallery cards rendered');

  // Capture ALL 10 effects (mid-loading + completion) on desktop
  for (let i = 0; i < 10; i++) {
    const num = String(i + 1).padStart(2, '0');
    await evalFn(([idx, t]) => {
      window.__LOADING_UI__.setView('stage');
      window.__LOADING_UI__.setEffect(idx);
      window.__LOADING_UI__.setTime(t);
    }, [i, MID_TIMES[i]]);
    await page.waitForTimeout(80);
    await page.screenshot({ path: path.join(SHOTS, `desktop-${num}-load.png`) });

    await evalFn((t) => window.__LOADING_UI__.setTime(t), DONE_TIMES[i]);
    await page.waitForTimeout(80);
    await page.screenshot({ path: path.join(SHOTS, `desktop-${num}-done.png`) });
  }
  ok(true, 'Captured desktop loading & done shots for all 10 effects');

  // Desktop 10-card live overview grid
  await evalFn(() => {
    window.__LOADING_UI__.setView('grid');
    window.__LOADING_UI__.setTime(1.18);
  });
  await page.waitForTimeout(280);
  const gridDesktop = await evalFn(() => {
    const cards = [...document.querySelectorAll('.effect-card')];
    const row1 = cards.slice(0, 5).map((c) => Math.round(c.getBoundingClientRect().top));
    const canvasesOk = cards.every((c) => {
      const cv = c.querySelector('canvas');
      return cv && cv.width > 100 && cv.height > 100;
    });
    return {
      inGrid: document.body.classList.contains('view-grid'),
      sameTopRow: new Set(row1).size === 1,
      canvasesOk,
      overflowX: document.documentElement.scrollWidth > window.innerWidth + 1,
    };
  });
  ok(gridDesktop.inGrid && gridDesktop.sameTopRow, 'Desktop 10-card grid renders crisp 5x2 layout');
  ok(gridDesktop.canvasesOk, 'All 10 overview card canvases render at high DPI');
  ok(!gridDesktop.overflowX, 'Desktop grid zero horizontal overflow');
  await page.screenshot({ path: path.join(SHOTS, 'desktop-grid.png') });

  // Interactive test: click card #05 in grid -> jumps to stage effect 05
  await page.click('loc=css:.effect-card[data-index="4"]');
  await page.waitForTimeout(260);
  const afterCardClick = await evalFn(() => window.__LOADING_UI__.getState());
  ok(afterCardClick.view === 'stage' && afterCardClick.currentIndex === 4, 'Clicking grid card 05 opens stage #05', JSON.stringify(afterCardClick));

  // Interactive test: click next button -> #06, toggle auto-play
  await page.click('loc=css:#btn-next');
  await page.waitForTimeout(160);
  await page.click('loc=css:#btn-auto');
  await page.waitForTimeout(120);
  const afterNext = await evalFn(() => window.__LOADING_UI__.getState());
  ok(afterNext.currentIndex === 5 && afterNext.autoPlay === true, 'Next button & auto-play toggle work', `${afterNext.effectName}, auto=${afterNext.autoPlay}`);

  /* ========== 2. Mobile Portrait 390×844 ========== */
  await setVP(390, 844, true, 2);
  await evalFn(() => {
    window.__LOADING_UI__.setAutoPlay(false);
    window.__LOADING_UI__.pause();
    window.__LOADING_UI__.setView('stage');
    window.__LOADING_UI__.setEffect(0);
    window.__LOADING_UI__.setTime(1.05);
  });
  await page.waitForTimeout(220);

  const mobStage = await evalFn(() => ({
    overflowX: document.documentElement.scrollWidth > window.innerWidth + 1,
    dockVisible: document.querySelector('.dock-strip').getBoundingClientRect().height >= 36,
    arrowHidden: getComputedStyle(document.querySelector('.nav-arrow.prev')).display === 'none',
    canvasW: document.getElementById('stage-canvas').getBoundingClientRect().width,
  }));
  ok(!mobStage.overflowX, 'Mobile portrait stage zero horizontal overflow');
  ok(mobStage.dockVisible && mobStage.arrowHidden, 'Mobile portrait shows scrollable dock & hides side arrows');
  await page.screenshot({ path: path.join(SHOTS, 'mobile-01-stage.png') });

  // Capture a couple diverse mobile stage shots (03 jelly, 06 water, 10 rocket)
  for (const [idx, t, fname] of [
    [2, 1.15, 'mobile-03-jelly.png'],
    [5, 1.08, 'mobile-06-water.png'],
    [9, 1.55, 'mobile-10-rocket.png'],
  ]) {
    await evalFn(([i, tt]) => {
      window.__LOADING_UI__.setEffect(i);
      window.__LOADING_UI__.setTime(tt);
    }, [idx, t]);
    await page.waitForTimeout(120);
    await page.screenshot({ path: path.join(SHOTS, fname) });
  }

  // Mobile 10-card live overview grid (2 columns x 5 rows)
  await evalFn(() => {
    window.__LOADING_UI__.setView('grid');
    window.__LOADING_UI__.setTime(1.18);
  });
  await page.waitForTimeout(280);
  const mobGrid = await evalFn(() => {
    const cards = [...document.querySelectorAll('.effect-card')];
    const r0 = cards[0].getBoundingClientRect();
    const r1 = cards[1].getBoundingClientRect();
    const r2 = cards[2].getBoundingClientRect();
    return {
      twoCols: Math.abs(r0.top - r1.top) < 2 && r2.top > r0.bottom,
      overflowX: document.documentElement.scrollWidth > window.innerWidth + 1,
    };
  });
  ok(mobGrid.twoCols && !mobGrid.overflowX, 'Mobile portrait grid renders 2x5 layout with zero overflow');
  await page.screenshot({ path: path.join(SHOTS, 'mobile-grid.png') });

  /* ========== 3. Mobile Landscape 844×390 ========== */
  await setVP(844, 390, true, 2);
  await evalFn(() => {
    window.__LOADING_UI__.setView('stage');
    window.__LOADING_UI__.setEffect(3);
    window.__LOADING_UI__.setTime(1.38);
  });
  await page.waitForTimeout(220);
  const mobLand = await evalFn(() => ({
    overflowX: document.documentElement.scrollWidth > window.innerWidth + 1,
    canvasH: document.getElementById('stage-canvas').getBoundingClientRect().height,
  }));
  ok(!mobLand.overflowX && mobLand.canvasH >= 380, 'Mobile landscape zero overflow and full canvas');
  await page.screenshot({ path: path.join(SHOTS, 'mobile-landscape.png') });

  const errs = await evalFn(() => window.__errs || []);
  ok(errs.length === 0, 'Zero runtime JS errors', JSON.stringify(errs));
} finally {
  // Restore clean desktop viewport on p1
  await page.cdp('Emulation.clearDeviceMetricsOverride').catch(() => {});
}

console.log(`\nEGO-BROWSER REGRESSION: ${pass} passed, ${fail} failed.`);
if (fail > 0) process.exit(1);
