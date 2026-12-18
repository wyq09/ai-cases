/* ==========================================================================
 * 10 Loading UI Effects — Shared Core, Math, Easing & Metadata
 * Pure deterministic rendering helpers shared by all 10 Canvas2D effects.
 * ========================================================================== */
(function (global) {
  'use strict';

  const EFFECTS = [
    {
      id: 'bouncing-dots',
      num: '01',
      name: '弹跳三点',
      en: 'Bouncing Dots',
      theme: 'light',
      cycleSec: 3.4,
      loadEnd: 2.25,
      cardBg: 'linear-gradient(180deg, #F8FAFD 0%, #E7EEF8 100%)',
      accent: '#2563EB',
    },
    {
      id: 'flowing-ring',
      num: '02',
      name: '流光圆环',
      en: 'Flowing Ring',
      theme: 'dark',
      cycleSec: 3.4,
      loadEnd: 2.25,
      cardBg: 'radial-gradient(circle at 50% 42%, #18172B 0%, #0C0B18 100%)',
      accent: '#FF8A3D',
    },
    {
      id: 'jelly-gulp',
      num: '03',
      name: '果冻吞球',
      en: 'Jelly Gulp',
      theme: 'light',
      cycleSec: 3.6,
      loadEnd: 2.45,
      cardBg: 'radial-gradient(circle at 50% 42%, #FBF3D7 0%, #F5DBA8 100%)',
      accent: '#F04842',
    },
    {
      id: 'cassette-tape',
      num: '04',
      name: '磁带缓冲',
      en: 'Cassette Tape',
      theme: 'dark',
      cycleSec: 3.5,
      loadEnd: 2.35,
      cardBg: 'radial-gradient(circle at 50% 38%, #41332E 0%, #17161B 100%)',
      accent: '#F26422',
    },
    {
      id: 'split-flap',
      num: '05',
      name: '机械翻页',
      en: 'Split-Flap',
      theme: 'light',
      cycleSec: 3.5,
      loadEnd: 2.35,
      cardBg: 'linear-gradient(155deg, #F4B64D 0%, #E6822E 100%)',
      accent: '#E6822E',
    },
    {
      id: 'water-drop',
      num: '06',
      name: '水滴注满',
      en: 'Water Fill',
      theme: 'dark',
      cycleSec: 3.6,
      loadEnd: 2.45,
      cardBg: 'radial-gradient(circle at 50% 45%, #11265C 0%, #050C26 100%)',
      accent: '#38BDF8',
    },
    {
      id: 'lego-bricks',
      num: '07',
      name: '积木拼合',
      en: 'Brick Snap',
      theme: 'light',
      cycleSec: 3.5,
      loadEnd: 2.35,
      cardBg: 'radial-gradient(circle at 50% 42%, #FEEB8E 0%, #FCD856 100%)',
      accent: '#F95741',
    },
    {
      id: 'radar-sweep',
      num: '08',
      name: '雷达扫描',
      en: 'Radar Sweep',
      theme: 'dark',
      cycleSec: 3.5,
      loadEnd: 2.35,
      cardBg: 'radial-gradient(circle at 50% 46%, #092B29 0%, #021415 100%)',
      accent: '#34D399',
    },
    {
      id: 'petal-bloom',
      num: '09',
      name: '花瓣绽放',
      en: 'Petal Bloom',
      theme: 'light',
      cycleSec: 3.5,
      loadEnd: 2.35,
      cardBg: 'radial-gradient(circle at 65% 30%, #FFF6EA 0%, #F5E7EF 52%, #EAE0F2 100%)',
      accent: '#A855F7',
    },
    {
      id: 'rocket-launch',
      num: '10',
      name: '火箭发射',
      en: 'Rocket Launch',
      theme: 'dark',
      cycleSec: 3.7,
      loadEnd: 2.25,
      cardBg: 'radial-gradient(circle at 50% 45%, #131B42 0%, #060A21 100%)',
      accent: '#F95738',
    },
  ];

  // --- Math & Easing ---
  const clamp = (v, lo = 0, hi = 1) => (v < lo ? lo : v > hi ? hi : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const invLerp = (a, b, v) => (a === b ? 0 : clamp((v - a) / (b - a), 0, 1));
  const smoothstep = (e0, e1, x) => {
    const t = invLerp(e0, e1, x);
    return t * t * (3 - 2 * t);
  };
  const easeOutCubic = (t) => 1 - Math.pow(1 - clamp(t), 3);
  const easeInCubic = (t) => Math.pow(clamp(t), 3);
  const easeInOutCubic = (t) => {
    const x = clamp(t);
    return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
  };
  const easeOutQuart = (t) => 1 - Math.pow(1 - clamp(t), 4);
  const easeOutBack = (t, s = 1.70158) => {
    const x = clamp(t) - 1;
    return 1 + (s + 1) * x * x * x + s * x * x;
  };
  const easeOutElastic = (t, amp = 1, period = 0.42) => {
    const x = clamp(t);
    if (x === 0 || x === 1) return x;
    return amp * Math.pow(2, -10 * x) * Math.sin(((x - period / 4) * (2 * Math.PI)) / period) + 1;
  };
  const springDamped = (t, freq = 14, zeta = 0.35) => {
    if (t <= 0) return 0;
    return Math.exp(-zeta * freq * t) * Math.sin(freq * Math.sqrt(Math.max(0.01, 1 - zeta * zeta)) * t);
  };

  // Deterministic pseudo-random (hash-based)
  function hash1(n) {
    const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
    return x - Math.floor(x);
  }

  // --- Shared Canvas Drawing Primitives ---
  function roundRectPath(ctx, x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  function drawFourPointStar(ctx, x, y, outerR, innerR, color, alpha = 1, rot = 0) {
    if (alpha <= 0.005 || outerR <= 0.2) return;
    ctx.save();
    ctx.globalAlpha = clamp(alpha);
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.fillStyle = color;
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      const r = i % 2 === 0 ? outerR : innerR;
      const px = Math.cos(a) * r;
      const py = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawSoftGlow(ctx, x, y, r, colorInner, colorOuter, alpha = 1) {
    if (alpha <= 0.005 || r <= 0.5) return;
    ctx.save();
    ctx.globalAlpha = clamp(alpha);
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, colorInner);
    g.addColorStop(1, colorOuter);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawCheckmarkPath(ctx, cx, cy, size, progress = 1, color = '#FFFFFF', lineWidth = 6) {
    const p = clamp(progress);
    if (p <= 0.001) return;
    const x0 = cx - size * 0.42;
    const y0 = cy + size * 0.02;
    const x1 = cx - size * 0.1;
    const y1 = cy + size * 0.34;
    const x2 = cx + size * 0.46;
    const y2 = cy - size * 0.3;

    const len1 = Math.hypot(x1 - x0, y1 - y0);
    const len2 = Math.hypot(x2 - x1, y2 - y1);
    const total = len1 + len2;
    const drawLen = total * p;

    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = lineWidth;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    if (drawLen <= len1) {
      const k = drawLen / len1;
      ctx.lineTo(lerp(x0, x1, k), lerp(y0, y1, k));
    } else {
      ctx.lineTo(x1, y1);
      const k = clamp((drawLen - len1) / len2);
      ctx.lineTo(lerp(x1, x2, k), lerp(y1, y2, k));
    }
    ctx.stroke();
    ctx.restore();
  }

  /**
   * Draw the stage status header ("加载中 •••" -> "✓ 已完成") and bottom caption ("01 | 弹跳三点")
   * Used in Full-Stage mode so it matches the video 1:1.
   */
  function drawStageChrome(ctx, w, h, meta, localT, opts) {
    if (opts && opts.compact) return;

    const isDone = localT >= meta.loadEnd;
    const doneAge = Math.max(0, localT - meta.loadEnd);
    const donePop = easeOutBack(clamp(doneAge / 0.28));
    const isDark = meta.theme === 'dark';

    const minDim = Math.min(w, h);
    const isPortrait = h > w * 1.1;
    const isShortLandscape = h < 480 && w > h;
    const s = isShortLandscape ? clamp(h / 460, 0.56, 0.85) : clamp(minDim / 640, 0.56, 1.35);

    const headerY = isPortrait ? h * 0.21 : isShortLandscape ? h * 0.145 : h * 0.155;
    const footerY = isPortrait ? h * 0.785 : isShortLandscape ? h * 0.765 : h * 0.845;

    ctx.save();
    ctx.textBaseline = 'middle';

    // --- Top Status Header ---
    const statusSize = Math.round(21 * s);
    ctx.font = `600 ${statusSize}px -apple-system, BlinkMacSystemFont, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif`;
    const mainInk = isDark ? 'rgba(241, 245, 255, 0.92)' : 'rgba(24, 30, 44, 0.88)';
    const mutedDot = isDark ? 'rgba(226, 234, 252, 0.28)' : 'rgba(24, 30, 44, 0.22)';

    if (!isDone) {
      const label = '加载中';
      const tw = ctx.measureText(label).width;
      const dotGap = 10 * s;
      const dotR = 2.7 * s;
      const totalW = tw + 12 * s + dotGap * 2 + dotR * 2;
      const startX = w / 2 - totalW / 2;

      ctx.fillStyle = mainInk;
      ctx.textAlign = 'left';
      ctx.fillText(label, startX, headerY);

      const phase = (localT * 3.4) % 3;
      for (let i = 0; i < 3; i++) {
        const dx = startX + tw + 13 * s + i * dotGap;
        const dist = Math.min(Math.abs(phase - i), Math.abs(phase - i - 3), Math.abs(phase - i + 3));
        const active = clamp(1 - dist * 1.25);
        const r = dotR * (0.88 + active * 0.42);
        const lift = -active * 2.2 * s;
        ctx.fillStyle = active > 0.2 ? mainInk : mutedDot;
        ctx.globalAlpha = 0.35 + active * 0.65;
        ctx.beginPath();
        ctx.arc(dx, headerY + 1 * s + lift, r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    } else {
      const label = '已完成';
      const tw = ctx.measureText(label).width;
      const badgeR = 9.5 * s;
      const gap = 8 * s;
      const totalW = badgeR * 2 + gap + tw;
      const startX = w / 2 - totalW / 2;

      ctx.save();
      ctx.translate(w / 2, headerY);
      const sc = 0.78 + 0.22 * donePop;
      ctx.scale(sc, sc);
      ctx.translate(-w / 2, -headerY);

      // Green check badge
      const bx = startX + badgeR;
      const by = headerY;
      ctx.fillStyle = isDark ? '#34D399' : '#16A34A';
      ctx.beginPath();
      ctx.arc(bx, by, badgeR, 0, Math.PI * 2);
      ctx.fill();

      drawCheckmarkPath(ctx, bx, by, badgeR * 1.08, clamp(doneAge / 0.2), isDark ? '#052E16' : '#FFFFFF', 2.2 * s);

      ctx.fillStyle = mainInk;
      ctx.textAlign = 'left';
      ctx.fillText(label, startX + badgeR * 2 + gap, headerY + 0.5 * s);
      ctx.restore();
    }

    // --- Bottom Index Caption ("01 | 弹跳三点") ---
    const capSize = Math.round(22 * s);
    ctx.font = `700 ${capSize}px -apple-system, BlinkMacSystemFont, "SF Pro Display", "PingFang SC", sans-serif`;
    const numW = ctx.measureText(meta.num).width;
    ctx.font = `500 ${capSize}px -apple-system, BlinkMacSystemFont, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif`;
    const nameW = ctx.measureText(meta.name).width;
    const divGap = 15 * s;
    const totalCapW = numW + divGap * 2 + nameW;
    const capX = w / 2 - totalCapW / 2;

    ctx.textAlign = 'left';
    ctx.fillStyle = isDark ? 'rgba(245, 248, 255, 0.94)' : 'rgba(20, 24, 34, 0.92)';
    ctx.font = `700 ${capSize}px -apple-system, BlinkMacSystemFont, "SF Pro Display", "PingFang SC", sans-serif`;
    ctx.fillText(meta.num, capX, footerY);

    // Thin vertical separator
    ctx.strokeStyle = isDark ? 'rgba(245, 248, 255, 0.25)' : 'rgba(20, 24, 34, 0.22)';
    ctx.lineWidth = Math.max(1.2, 1.5 * s);
    ctx.beginPath();
    ctx.moveTo(capX + numW + divGap, footerY - capSize * 0.44);
    ctx.lineTo(capX + numW + divGap, footerY + capSize * 0.44);
    ctx.stroke();

    ctx.fillStyle = isDark ? 'rgba(235, 241, 255, 0.88)' : 'rgba(24, 29, 40, 0.84)';
    ctx.font = `500 ${capSize}px -apple-system, BlinkMacSystemFont, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif`;
    ctx.fillText(meta.name, capX + numW + divGap * 2, footerY);

    ctx.restore();
  }

  /**
   * Compute unified hero scale factor for either full-stage or compact card.
   * Reference hero coordinate space is centered at (0, 0) with nominal unit span ~420x300.
   */
  function getHeroTransform(w, h, opts) {
    const compact = !!(opts && opts.compact);
    if (compact) {
      const s = Math.min(w / 420, h / 280) * 0.92;
      return { cx: w * 0.5, cy: h * 0.5, s };
    }
    const isPortrait = h > w * 1.1;
    const isShortLandscape = h < 480 && w > h;
    const base = isPortrait
      ? Math.min(w * 0.92, h * 0.46)
      : isShortLandscape
        ? Math.min(w * 0.56, h * 0.54)
        : Math.min(w * 0.72, h * 0.64);
    const s = clamp(base / 430, 0.44, 1.48);
    return { cx: w * 0.5, cy: h * (isPortrait ? 0.495 : isShortLandscape ? 0.465 : 0.5), s };
  }

  global.LoadingCore = {
    EFFECTS,
    clamp,
    lerp,
    invLerp,
    smoothstep,
    easeOutCubic,
    easeInCubic,
    easeInOutCubic,
    easeOutQuart,
    easeOutBack,
    easeOutElastic,
    springDamped,
    hash1,
    roundRectPath,
    drawFourPointStar,
    drawSoftGlow,
    drawCheckmarkPath,
    drawStageChrome,
    getHeroTransform,
    renderers: {},
  };
})(typeof window !== 'undefined' ? window : globalThis);
