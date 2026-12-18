/* ==========================================================================
 * 10 Loading UI Effects — App Controller, Live Grid, Touch & Keyboard UX
 * ========================================================================== */
(function (global) {
  'use strict';

  const C = global.LoadingCore;
  const Audio = global.LoadingAudio;
  const EFFECTS = C.EFFECTS;

  const state = {
    view: 'stage',       // 'stage' | 'grid'
    currentIndex: 0,     // 0..9
    localT: 0,           // seconds within current effect cycle
    gridClock: 0.9,      // global clock for 10-card live gallery
    paused: false,
    autoPlay: false,
    sound: false,
    transitionAlpha: 0,
    prevIndex: -1,
    prevT: 0,
  };

  // DOM refs
  const stageCanvas = document.getElementById('stage-canvas');
  const stageCtx = stageCanvas.getContext('2d');
  const dockStrip = document.getElementById('dock-strip');
  const cardsGrid = document.getElementById('cards-grid');
  const btnStage = document.getElementById('btn-stage');
  const btnGrid = document.getElementById('btn-grid');
  const btnAuto = document.getElementById('btn-auto');
  const btnReplay = document.getElementById('btn-replay');
  const btnPause = document.getElementById('btn-pause');
  const iconPause = document.getElementById('icon-pause');
  const iconPlay = document.getElementById('icon-play');
  const btnSound = document.getElementById('btn-sound');
  const iconSoundOff = document.getElementById('icon-sound-off');
  const iconSoundOn = document.getElementById('icon-sound-on');
  const btnPrev = document.getElementById('btn-prev');
  const btnNext = document.getElementById('btn-next');
  const toastEl = document.getElementById('toast');
  const metaTheme = document.getElementById('meta-theme-color');

  const dockPills = [];
  const cardItems = []; // { el, canvas, ctx, index }

  let toastTimer = null;
  function showToast(msg) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('show'), 1400);
  }

  // --- Build Bottom Pill Dock ---
  EFFECTS.forEach((ef, idx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'dock-pill';
    btn.dataset.index = String(idx);
    btn.innerHTML = `<span class="pill-num">${ef.num}</span><span>${ef.name}</span>`;
    btn.addEventListener('click', () => {
      setEffect(idx, true);
    });
    dockStrip.appendChild(btn);
    dockPills.push(btn);
  });

  // --- Build 10-Card Live Overview Grid ---
  EFFECTS.forEach((ef, idx) => {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = `effect-card card-${ef.theme}`;
    card.style.background = ef.cardBg;
    card.dataset.index = String(idx);
    card.setAttribute('aria-label', `${ef.num} ${ef.name}`);

    const canvas = document.createElement('canvas');
    const numSpan = document.createElement('span');
    numSpan.className = 'card-num';
    numSpan.textContent = ef.num;

    const dotSpan = document.createElement('span');
    dotSpan.className = 'card-dot';

    const titleSpan = document.createElement('span');
    titleSpan.className = 'card-title';
    titleSpan.textContent = ef.name;

    card.appendChild(canvas);
    card.appendChild(numSpan);
    card.appendChild(dotSpan);
    card.appendChild(titleSpan);

    card.addEventListener('click', () => {
      setEffect(idx, false);
      setView('stage');
    });

    cardsGrid.appendChild(card);
    cardItems.push({ el: card, canvas, ctx: canvas.getContext('2d'), index: idx });
  });

  // --- Canvas Sizing (Retina High-DPI) ---
  function resizeStage() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = stageCanvas.getBoundingClientRect();
    const w = Math.max(1, Math.round(rect.width));
    const h = Math.max(1, Math.round(rect.height));
    const tw = Math.round(w * dpr);
    const th = Math.round(h * dpr);
    if (stageCanvas.width !== tw || stageCanvas.height !== th) {
      stageCanvas.width = tw;
      stageCanvas.height = th;
    }
    return { w, h, dpr };
  }

  function resizeCards() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    for (const item of cardItems) {
      const rect = item.el.getBoundingClientRect();
      if (rect.width < 2 || rect.height < 2) continue;
      const tw = Math.round(rect.width * dpr);
      const th = Math.round(rect.height * dpr);
      if (item.canvas.width !== tw || item.canvas.height !== th) {
        item.canvas.width = tw;
        item.canvas.height = th;
      }
    }
  }

  // --- Theme & Chrome Sync ---
  const THEME_COLORS = {
    'bouncing-dots': '#E9EFF7',
    'flowing-ring': '#121122',
    'jelly-gulp': '#F9E6BC',
    'cassette-tape': '#2A2221',
    'split-flap': '#EC9738',
    'water-drop': '#091840',
    'lego-bricks': '#FCE277',
    'radar-sweep': '#041E1E',
    'petal-bloom': '#F6EAF0',
    'rocket-launch': '#0C1232',
  };

  function syncUI() {
    const ef = EFFECTS[state.currentIndex];
    const isGrid = state.view === 'grid';

    document.body.classList.toggle('view-grid', isGrid);
    document.body.classList.toggle('view-stage', !isGrid);
    document.body.classList.toggle('theme-dark', !isGrid && ef.theme === 'dark');
    document.body.classList.toggle('theme-light', isGrid || ef.theme === 'light');

    if (metaTheme) {
      metaTheme.setAttribute('content', isGrid ? '#EFF0F3' : (THEME_COLORS[ef.id] || '#E9EFF7'));
    }

    btnStage.classList.toggle('active', !isGrid);
    btnGrid.classList.toggle('active', isGrid);
    btnAuto.classList.toggle('active', state.autoPlay);
    btnSound.classList.toggle('active', state.sound);

    iconPause.style.display = state.paused ? 'none' : '';
    iconPlay.style.display = state.paused ? '' : 'none';
    iconSoundOff.style.display = state.sound ? 'none' : '';
    iconSoundOn.style.display = state.sound ? '' : 'none';

    dockPills.forEach((pill, idx) => {
      const active = idx === state.currentIndex;
      pill.classList.toggle('active', active);
      if (active && !isGrid && typeof pill.scrollIntoView === 'function') {
        pill.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
      }
    });

    cardItems.forEach((item, idx) => {
      item.el.classList.toggle('is-current', idx === state.currentIndex);
    });
  }

  function updateHash() {
    try {
      const nextHash = state.view === 'grid' ? '#grid' : `#${EFFECTS[state.currentIndex].num}`;
      if (window.location.hash !== nextHash && typeof history.replaceState === 'function') {
        history.replaceState(null, '', nextHash);
      }
    } catch (_) {
      // Ignore restricted file:// history errors
    }
  }

  function setEffect(idx, withTransition = true) {
    const nextIdx = ((idx % EFFECTS.length) + EFFECTS.length) % EFFECTS.length;
    if (withTransition && nextIdx !== state.currentIndex && state.view === 'stage') {
      state.prevIndex = state.currentIndex;
      state.prevT = state.localT;
      state.transitionAlpha = 1;
    } else {
      state.transitionAlpha = 0;
    }
    state.currentIndex = nextIdx;
    state.localT = 0;
    Audio.resetCycle();
    syncUI();
    updateHash();
    renderFrame();
  }

  function setView(view) {
    const next = view === 'grid' ? 'grid' : 'stage';
    state.view = next;
    syncUI();
    updateHash();
    if (next === 'grid') {
      requestAnimationFrame(() => {
        resizeCards();
        renderFrame();
      });
    } else {
      resizeStage();
      renderFrame();
    }
  }

  function replay() {
    state.localT = 0;
    state.transitionAlpha = 0;
    Audio.resetCycle();
    if (state.paused) {
      state.paused = false;
      syncUI();
    }
    renderFrame();
  }

  // --- Controls Events ---
  btnStage.addEventListener('click', () => setView('stage'));
  btnGrid.addEventListener('click', () => setView('grid'));
  btnAuto.addEventListener('click', () => {
    state.autoPlay = !state.autoPlay;
    syncUI();
    showToast(state.autoPlay ? '已开启 10 款自动连播' : '已切换为单品循环');
  });
  btnReplay.addEventListener('click', () => {
    replay();
    showToast('已重播');
  });
  btnPause.addEventListener('click', () => {
    state.paused = !state.paused;
    syncUI();
  });
  btnSound.addEventListener('click', () => {
    state.sound = !state.sound;
    Audio.setEnabled(state.sound);
    syncUI();
    showToast(state.sound ? '合成音效已开启' : '音效已静音');
  });
  btnPrev.addEventListener('click', () => setEffect(state.currentIndex - 1, true));
  btnNext.addEventListener('click', () => setEffect(state.currentIndex + 1, true));

  // --- Touch Swipe & Tap-to-Replay on Full Stage ---
  let pointerStart = null;
  stageCanvas.addEventListener('pointerdown', (e) => {
    pointerStart = { x: e.clientX, y: e.clientY, t: performance.now() };
  });

  stageCanvas.addEventListener('pointerup', (e) => {
    if (!pointerStart) return;
    const dx = e.clientX - pointerStart.x;
    const dy = e.clientY - pointerStart.y;
    const dt = performance.now() - pointerStart.t;
    pointerStart = null;

    if (Math.abs(dx) > 44 && Math.abs(dx) > Math.abs(dy) * 1.25) {
      if (dx < 0) setEffect(state.currentIndex + 1, true);
      else setEffect(state.currentIndex - 1, true);
    } else if (Math.hypot(dx, dy) < 16 && dt < 350) {
      replay();
    }
  });

  stageCanvas.addEventListener('pointercancel', () => {
    pointerStart = null;
  });

  // --- Keyboard Navigation ---
  window.addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const k = e.key;
    if (k === 'ArrowRight') {
      e.preventDefault();
      if (state.view === 'grid') setView('stage');
      setEffect(state.currentIndex + 1, true);
    } else if (k === 'ArrowLeft') {
      e.preventDefault();
      if (state.view === 'grid') setView('stage');
      setEffect(state.currentIndex - 1, true);
    } else if (k === ' ') {
      e.preventDefault();
      state.paused = !state.paused;
      syncUI();
    } else if (k === 'r' || k === 'R') {
      replay();
    } else if (k === 'g' || k === 'G') {
      setView(state.view === 'grid' ? 'stage' : 'grid');
    } else if (k === 'a' || k === 'A') {
      state.autoPlay = !state.autoPlay;
      syncUI();
    } else if (k === 'm' || k === 'M') {
      state.sound = !state.sound;
      Audio.setEnabled(state.sound);
      syncUI();
    } else if (k >= '1' && k <= '9') {
      setEffect(Number(k) - 1, true);
      if (state.view === 'grid') setView('stage');
    } else if (k === '0') {
      setEffect(9, true);
      if (state.view === 'grid') setView('stage');
    }
  });

  // --- Hash Parsing ---
  function applyHash() {
    const h = (window.location.hash || '').replace('#', '').trim().toLowerCase();
    if (!h) return;
    if (h === 'grid' || h === 'all') {
      state.view = 'grid';
      return;
    }
    const asNum = parseInt(h, 10);
    if (!Number.isNaN(asNum) && asNum >= 1 && asNum <= EFFECTS.length) {
      state.currentIndex = asNum - 1;
      state.view = 'stage';
      return;
    }
    const byId = EFFECTS.findIndex((e) => e.id === h);
    if (byId >= 0) {
      state.currentIndex = byId;
      state.view = 'stage';
    }
  }
  window.addEventListener('hashchange', () => {
    applyHash();
    state.localT = 0;
    syncUI();
    resizeStage();
    resizeCards();
    renderFrame();
  });

  // --- Render Frame ---
  function renderSingleEffect(ctx, w, h, dpr, idx, localT, opts) {
    const meta = EFFECTS[idx];
    const fn = C.renderers[meta.id];
    if (!fn) return;
    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    fn(ctx, w, h, localT, meta, opts);
    if (!opts || !opts.compact) {
      C.drawStageChrome(ctx, w, h, meta, localT, opts);
    }
    ctx.restore();
  }

  function renderFrame() {
    if (state.view === 'stage') {
      const { w, h, dpr } = resizeStage();
      renderSingleEffect(stageCtx, w, h, dpr, state.currentIndex, state.localT, { compact: false });

      // Smooth cross-fade overlay when switching effects
      if (state.transitionAlpha > 0.01 && state.prevIndex >= 0 && state.prevIndex !== state.currentIndex) {
        stageCtx.save();
        stageCtx.globalAlpha = C.easeOutCubic(state.transitionAlpha);
        renderSingleEffect(stageCtx, w, h, dpr, state.prevIndex, state.prevT, { compact: false });
        stageCtx.restore();
      }
    } else {
      resizeCards();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      for (const item of cardItems) {
        const w = item.canvas.width / dpr;
        const h = item.canvas.height / dpr;
        if (w < 2 || h < 2) continue;
        const meta = EFFECTS[item.index];
        // Stagger phases gently so all 10 cards showcase rich active moments
        const phaseOffset = item.index * 0.43;
        const t = (state.gridClock + phaseOffset) % meta.cycleSec;
        renderSingleEffect(item.ctx, w, h, dpr, item.index, t, { compact: true });
      }
    }
  }

  // --- Main Animation Loop ---
  let lastTs = 0;
  function tick(ts) {
    if (!lastTs) lastTs = ts;
    const dt = Math.min(0.05, Math.max(0, (ts - lastTs) / 1000));
    lastTs = ts;

    if (!state.paused) {
      const meta = EFFECTS[state.currentIndex];
      if (state.view === 'stage') {
        state.localT += dt;
        Audio.updateForEffect(meta.id, state.localT, meta.loadEnd);
        if (state.localT >= meta.cycleSec) {
          if (state.autoPlay) {
            setEffect((state.currentIndex + 1) % EFFECTS.length, true);
          } else {
            state.localT %= meta.cycleSec;
            Audio.resetCycle();
          }
        }
        if (state.transitionAlpha > 0) {
          state.transitionAlpha = Math.max(0, state.transitionAlpha - dt / 0.28);
        }
      } else {
        state.gridClock += dt;
      }
    }

    renderFrame();
    requestAnimationFrame(tick);
  }

  window.addEventListener('resize', () => {
    resizeStage();
    resizeCards();
    renderFrame();
  });

  // --- Deterministic Inspection / Test API ---
  global.__LOADING_UI__ = {
    EFFECTS,
    setEffect: (idx) => setEffect(idx, false),
    setView: (v) => setView(v),
    setTime: (t) => {
      state.localT = Math.max(0, Number(t) || 0);
      state.gridClock = state.localT;
      state.transitionAlpha = 0;
      renderFrame();
    },
    pause: () => {
      state.paused = true;
      syncUI();
      renderFrame();
    },
    play: () => {
      state.paused = false;
      syncUI();
    },
    setAutoPlay: (flag) => {
      state.autoPlay = !!flag;
      syncUI();
    },
    getState: () => ({
      view: state.view,
      currentIndex: state.currentIndex,
      effectId: EFFECTS[state.currentIndex].id,
      effectName: EFFECTS[state.currentIndex].name,
      localT: state.localT,
      paused: state.paused,
      autoPlay: state.autoPlay,
      sound: state.sound,
    }),
  };

  // --- Boot ---
  applyHash();
  syncUI();
  resizeStage();
  renderFrame();
  requestAnimationFrame(tick);
})(typeof window !== 'undefined' ? window : globalThis);
