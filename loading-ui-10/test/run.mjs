#!/usr/bin/env node
/**
 * Standalone Node logic & renderer smoke regression suite for loading-ui-10.
 * Verifies metadata, easing functions, all 10 Canvas2D renderers (loading + done + compact),
 * and zero-external-resource single-file bundle integrity.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

let passed = 0;
function test(name, fn) {
  try {
    fn();
    passed++;
    console.log(`  [PASS] ${name}`);
  } catch (err) {
    console.error(`  [FAIL] ${name}`);
    throw err;
  }
}

// Create lightweight Canvas2D mock verifying finite numeric arguments on every draw call
function createMockCtx() {
  let drawCalls = 0;
  const checkNums = (name, args) => {
    for (const a of args) {
      if (typeof a === 'number' && !Number.isFinite(a)) {
        throw new Error(`Non-finite numeric argument in ctx.${name}(${args.join(', ')})`);
      }
    }
    drawCalls++;
  };
  const gradStub = { addColorStop: (...a) => checkNums('addColorStop', a) };
  const ctx = new Proxy(
    {
      fillStyle: '#000',
      strokeStyle: '#000',
      lineWidth: 1,
      lineCap: 'butt',
      lineJoin: 'miter',
      globalAlpha: 1,
      font: '16px sans-serif',
      textAlign: 'left',
      textBaseline: 'alphabetic',
      measureText: (s) => ({ width: String(s).length * 10 }),
      createLinearGradient: (...a) => { checkNums('createLinearGradient', a); return gradStub; },
      createRadialGradient: (...a) => { checkNums('createRadialGradient', a); return gradStub; },
      getDrawCalls: () => drawCalls,
    },
    {
      get(target, prop) {
        if (prop in target) return target[prop];
        return (...args) => checkNums(String(prop), args);
      },
    },
  );
  return ctx;
}

// Load core + effects into isolated VM sandbox
const sandbox = { Math, Number, String, Array, Object, Set, Map, Date, console };
sandbox.window = sandbox;
sandbox.globalThis = sandbox;
vm.createContext(sandbox);

for (const file of ['src/core.js', 'src/effects-a.js', 'src/effects-b.js']) {
  const code = fs.readFileSync(path.join(ROOT, file), 'utf8');
  vm.runInContext(code, sandbox, { filename: file });
}

const C = sandbox.LoadingCore;

console.log('10 Loading UI Logic & Renderer Regression Suite');

test('1. Registry defines exactly 10 effects numbered 01..10 with complete metadata', () => {
  assert.equal(C.EFFECTS.length, 10);
  const ids = new Set();
  C.EFFECTS.forEach((ef, idx) => {
    assert.equal(ef.num, String(idx + 1).padStart(2, '0'));
    assert.ok(ef.name.length >= 2);
    assert.ok(ef.theme === 'light' || ef.theme === 'dark');
    assert.ok(ef.loadEnd > 1.5 && ef.cycleSec > ef.loadEnd + 0.5);
    assert.ok(!ids.has(ef.id), `Duplicate id: ${ef.id}`);
    ids.add(ef.id);
    assert.equal(typeof C.renderers[ef.id], 'function', `Missing renderer for ${ef.id}`);
  });
});

test('2. Math & easing helpers stay bounded and smooth', () => {
  assert.equal(C.clamp(-5, 0, 1), 0);
  assert.equal(C.clamp(5, 0, 1), 1);
  assert.equal(C.lerp(10, 20, 0.5), 15);
  assert.equal(C.easeOutCubic(0), 0);
  assert.equal(C.easeOutCubic(1), 1);
  assert.equal(C.easeInOutCubic(0), 0);
  assert.equal(C.easeInOutCubic(0.5), 0.5);
  assert.equal(C.easeInOutCubic(1), 1);
  assert.ok(C.easeOutBack(0.6) > 0.8);
});

test('3. All 10 renderers execute cleanly with finite geometry across loading, completion & compact modes', () => {
  for (const ef of C.EFFECTS) {
    const fn = C.renderers[ef.id];
    const times = [0, 0.35, 0.9, 1.5, ef.loadEnd - 0.05, ef.loadEnd, ef.loadEnd + 0.35, ef.cycleSec - 0.05];
    for (const t of times) {
      // Desktop stage
      const ctx1 = createMockCtx();
      fn(ctx1, 1280, 800, t, ef, { compact: false });
      C.drawStageChrome(ctx1, 1280, 800, ef, t, { compact: false });
      assert.ok(ctx1.getDrawCalls() > 25, `Too few draw calls for ${ef.id} at t=${t}`);

      // Mobile portrait stage
      const ctx2 = createMockCtx();
      fn(ctx2, 390, 844, t, ef, { compact: false });
      C.drawStageChrome(ctx2, 390, 844, ef, t, { compact: false });
      assert.ok(ctx2.getDrawCalls() > 25);

      // Compact 10-card gallery tile
      const ctx3 = createMockCtx();
      fn(ctx3, 210, 260, t, ef, { compact: true });
      assert.ok(ctx3.getDrawCalls() > 20);
    }
  }
});

test('4. Built index.html exists, has zero external URLs, and valid inline JS', () => {
  const htmlPath = path.join(ROOT, 'index.html');
  assert.ok(fs.existsSync(htmlPath), 'index.html missing');
  const html = fs.readFileSync(htmlPath, 'utf8');
  assert.ok(html.length > 20000, 'index.html unexpectedly small');
  assert.ok(!/https?:\/\//i.test(html), 'index.html must contain zero external http(s) URLs');
  assert.ok(!html.includes('/*__INLINE_CSS__*/') && !html.includes('/*__INLINE_JS__*/'));
  const m = html.match(/<script>([\s\S]*?)<\/script>/);
  assert.ok(m && m[1], 'Missing inline script');
  new vm.Script(m[1], { filename: 'index.html#inline' });
});

console.log(`\nALL ${passed} LOGIC & RENDERER TESTS PASSED.`);
