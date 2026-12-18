/* ==========================================================================
 * Effects 01–05: Pure-Function Canvas2D 1:1 Replicas
 *   01 弹跳三点 · 02 流光圆环 · 03 果冻吞球 · 04 磁带缓冲 · 05 机械翻页
 * ========================================================================== */
(function (global) {
  'use strict';

  const C = global.LoadingCore;
  const {
    clamp, lerp, invLerp, smoothstep,
    easeOutCubic, easeInCubic, easeInOutCubic, easeOutQuart, easeOutBack, easeOutElastic, springDamped,
    hash1, roundRectPath, drawFourPointStar, drawSoftGlow, drawCheckmarkPath, getHeroTransform,
  } = C;

  /* ------------------------------------------------------------------------
   * 01 | 弹跳三点 (Bouncing Three Dots)
   * ------------------------------------------------------------------------ */
  function drawGelSphere(ctx, x, y, r, sx, sy, greenMix) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(sx, sy);

    // Interpolate blue -> emerald palette
    const cTop = greenMix < 0.5 ? '#7CB8FF' : '#6EE7B7';
    const cMid = greenMix < 0.5 ? '#2D72F6' : '#10B981';
    const cBot = greenMix < 0.5 ? '#1B49C8' : '#047857';
    const cRim = greenMix < 0.5 ? '#66B2FF' : '#5EEAD4';

    // Base sphere body
    const bg = ctx.createRadialGradient(-r * 0.28, -r * 0.34, r * 0.08, 0, 0, r * 1.05);
    bg.addColorStop(0, cTop);
    bg.addColorStop(0.42, cMid);
    bg.addColorStop(0.86, cBot);
    bg.addColorStop(1, cBot);
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();

    // Subtle bottom inner bounce light (caustic rim)
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.94, 0, Math.PI * 2);
    ctx.clip();
    const rim = ctx.createRadialGradient(0, r * 0.72, r * 0.06, 0, r * 0.55, r * 0.78);
    rim.addColorStop(0, cRim);
    rim.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.globalAlpha = 0.55;
    ctx.fillStyle = rim;
    ctx.fillRect(-r, -r, r * 2, r * 2);
    ctx.restore();

    // Top-left glossy specular highlight
    ctx.save();
    ctx.translate(-r * 0.3, -r * 0.34);
    ctx.rotate(-0.55);
    const sp = ctx.createRadialGradient(0, 0, 0, 0, 0, r * 0.44);
    sp.addColorStop(0, 'rgba(255,255,255,0.92)');
    sp.addColorStop(0.55, 'rgba(255,255,255,0.45)');
    sp.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = sp;
    ctx.scale(1, 0.58);
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.44, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Tiny crisp highlight dot
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath();
    ctx.arc(-r * 0.44, -r * 0.14, r * 0.08, 0, Math.PI * 2);
    ctx.fill();

    // Crisp rim outline
    ctx.strokeStyle = greenMix < 0.5 ? 'rgba(21, 56, 168, 0.32)' : 'rgba(4, 108, 78, 0.34)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(0, 0, r - 0.7, 0, Math.PI * 2);
    ctx.stroke();

    ctx.restore();
  }

  C.renderers['bouncing-dots'] = function renderBouncingDots(ctx, w, h, localT, meta, opts) {
    // Background
    const bg = ctx.createRadialGradient(w * 0.5, h * 0.42, 0, w * 0.5, h * 0.5, Math.max(w, h) * 0.78);
    bg.addColorStop(0, '#F8FAFD');
    bg.addColorStop(0.6, '#EDF2FA');
    bg.addColorStop(1, '#E2E9F5');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    const { cx, cy, s } = getHeroTransform(w, h, opts);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(s, s);

    const isDone = localT >= meta.loadEnd;
    const doneP = isDone ? easeInOutCubic(clamp((localT - meta.loadEnd) / 0.38)) : 0;
    const checkAge = Math.max(0, localT - (meta.loadEnd + 0.16));

    // Capsule dimensions contract from 392x112 pill into 116x116 circle on completion
    const pillW = lerp(392, 116, doneP);
    const pillH = lerp(112, 116, doneP);
    const pillR = pillH / 2;

    // Soft ambient cast shadow under capsule
    ctx.save();
    const sh = ctx.createRadialGradient(0, pillH * 0.5 + 10, 8, 0, pillH * 0.5 + 10, pillW * 0.52);
    sh.addColorStop(0, 'rgba(130, 152, 188, 0.32)');
    sh.addColorStop(0.65, 'rgba(130, 152, 188, 0.11)');
    sh.addColorStop(1, 'rgba(130, 152, 188, 0)');
    ctx.fillStyle = sh;
    ctx.scale(1, 0.24);
    ctx.beginPath();
    ctx.arc(0, (pillH * 0.5 + 12) / 0.24, pillW * 0.54, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Glossy white capsule shell
    const capGrad = ctx.createLinearGradient(0, -pillH / 2, 0, pillH / 2);
    capGrad.addColorStop(0, '#FFFFFF');
    capGrad.addColorStop(0.62, '#F7F9FD');
    capGrad.addColorStop(1, '#E3EAF5');
    roundRectPath(ctx, -pillW / 2, -pillH / 2, pillW, pillH, pillR);
    ctx.fillStyle = capGrad;
    ctx.fill();

    // Outer metallic-white rim stroke
    ctx.strokeStyle = '#C7D3E6';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Inner bright top bevel
    roundRectPath(ctx, -pillW / 2 + 2.5, -pillH / 2 + 2.5, pillW - 5, pillH - 5, pillR - 2.5);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
    ctx.lineWidth = 2;
    ctx.stroke();

    const spacing = 84 * (1 - doneP);
    const dotR = 26;

    // Bounce timing for the 3 dots (0 -> 1 -> 2)
    const starts = [0.14, 0.80, 1.46];
    const bounceDur = 0.62;

    if (doneP < 0.92) {
      ctx.save();
      ctx.globalAlpha = 1 - smoothstep(0.55, 0.92, doneP);

      // Draw concave sockets first
      for (let i = 0; i < 3; i++) {
        const bx = (i - 1) * spacing;
        const sockG = ctx.createLinearGradient(bx, -dotR, bx, dotR);
        sockG.addColorStop(0, '#CFD9EA');
        sockG.addColorStop(0.45, '#E4EBF6');
        sockG.addColorStop(1, '#F6F9FD');
        ctx.fillStyle = sockG;
        ctx.beginPath();
        ctx.arc(bx, 0, dotR + 2.5, 0, Math.PI * 2);
        ctx.fill();

        // Concave bottom highlight rim
        ctx.strokeStyle = 'rgba(255,255,255,0.85)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(bx, 0, dotR + 2.5, 0.15 * Math.PI, 0.85 * Math.PI);
        ctx.stroke();
      }

      // Draw each bouncing sphere + landing burst
      for (let i = 0; i < 3; i++) {
        const bx = (i - 1) * spacing;
        const dt = localT - starts[i];
        let yOff = 0;
        let sx = 1;
        let sy = 1;
        let greenMix = 0;

        if (dt >= 0) {
          if (dt < 0.09) {
            // Anticipation squash
            const p = dt / 0.09;
            const sq = Math.sin(p * Math.PI);
            sx = 1 + 0.16 * sq;
            sy = 1 - 0.16 * sq;
            yOff = 4 * sq;
          } else if (dt < 0.45) {
            // Parabolic air arc with stretch
            const p = (dt - 0.09) / 0.36;
            const arc = 4 * p * (1 - p);
            yOff = -104 * arc;
            const vel = Math.abs(1 - 2 * p);
            sx = lerp(0.96, 0.78, vel);
            sy = lerp(1.04, 1.24, vel);
            greenMix = p > 0.96 ? 1 : 0;
          } else {
            // Landing squash + damped spring rebound
            greenMix = 1;
            const landT = dt - 0.45;
            const wob = springDamped(landT, 24, 0.36);
            sx = 1 + 0.24 * Math.exp(-landT * 9) * Math.cos(landT * 18) + wob * 0.08;
            sy = 1 / sx;
            yOff = Math.max(0, 5 * Math.exp(-landT * 10));

            // Expanding ring + sparkle burst right after landing
            if (landT < 0.42) {
              const bp = landT / 0.42;
              const ringR = dotR * (1.02 + 0.65 * easeOutCubic(bp));
              ctx.save();
              ctx.strokeStyle = `rgba(16, 185, 129, ${(1 - bp) * 0.55})`;
              ctx.lineWidth = 2.2 * (1 - bp * 0.5);
              ctx.beginPath();
              ctx.arc(bx, 0, ringR, 0, Math.PI * 2);
              ctx.stroke();

              // 5 crisp radial ticks around impact
              const tickAngles = [-2.55, -2.0, -1.35, -0.75, -0.25];
              ctx.strokeStyle = `rgba(16, 185, 129, ${(1 - bp) * 0.85})`;
              ctx.lineWidth = 2;
              ctx.lineCap = 'round';
              for (const a of tickAngles) {
                const r0 = dotR + 8 + bp * 12;
                const r1 = r0 + 9 * (1 - bp * 0.7);
                ctx.beginPath();
                ctx.moveTo(bx + Math.cos(a) * r0, Math.sin(a) * r0);
                ctx.lineTo(bx + Math.cos(a) * r1, Math.sin(a) * r1);
                ctx.stroke();
              }
              drawFourPointStar(ctx, bx - 4, -dotR - 14 - bp * 8, 7 * (1 - bp * 0.6), 2.5 * (1 - bp * 0.6), '#0EA5E9', 1 - bp);
              ctx.restore();
            }
          }
        }

        // Socket shadow shrinks when sphere rises
        const shadowScale = clamp(1 - Math.abs(yOff) / 140, 0.35, 1);
        ctx.fillStyle = `rgba(30, 58, 138, ${0.14 * shadowScale})`;
        ctx.beginPath();
        ctx.ellipse(bx, dotR * 0.68, dotR * 0.68 * shadowScale, dotR * 0.22 * shadowScale, 0, 0, Math.PI * 2);
        ctx.fill();

        drawGelSphere(ctx, bx, yOff, dotR, sx, sy, greenMix);
      }
      ctx.restore();
    }

    // Completion Emerald Circle Badge + White Checkmark
    if (doneP > 0.35) {
      const badgeIn = easeOutBack(invLerp(0.35, 0.95, doneP));
      const badgeR = 46 * clamp(badgeIn, 0, 1.15);

      const g = ctx.createRadialGradient(-badgeR * 0.25, -badgeR * 0.3, 4, 0, 0, badgeR * 1.1);
      g.addColorStop(0, '#34D399');
      g.addColorStop(0.55, '#10B981');
      g.addColorStop(1, '#059669');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, badgeR, 0, Math.PI * 2);
      ctx.fill();

      // Subtle top gloss on green badge
      const gloss = ctx.createLinearGradient(0, -badgeR, 0, 0);
      gloss.addColorStop(0, 'rgba(255,255,255,0.28)');
      gloss.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = gloss;
      ctx.beginPath();
      ctx.arc(0, 0, badgeR * 0.92, Math.PI, 0);
      ctx.fill();

      drawCheckmarkPath(ctx, 0, 1, 44 * clamp(badgeIn, 0, 1.05), clamp(checkAge / 0.26), '#FFFFFF', 6.5);
    }

    ctx.restore();
  };

  /* ------------------------------------------------------------------------
   * 02 | 流光圆环 (Flowing Light Ring)
   * ------------------------------------------------------------------------ */
  C.renderers['flowing-ring'] = function renderFlowingRing(ctx, w, h, localT, meta, opts) {
    // Midnight navy radial background
    const bg = ctx.createRadialGradient(w * 0.5, h * 0.45, 0, w * 0.5, h * 0.5, Math.max(w, h) * 0.78);
    bg.addColorStop(0, '#1B1A30');
    bg.addColorStop(0.58, '#121122');
    bg.addColorStop(1, '#090814');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Subtle cosmic dust specks
    if (!opts || !opts.compact) {
      ctx.fillStyle = 'rgba(210, 222, 255, 0.24)';
      for (let i = 0; i < 36; i++) {
        const px = hash1(i * 3.1) * w;
        const py = hash1(i * 7.3 + 11) * h;
        const r = 0.7 + hash1(i * 13.7) * 1.1;
        const tw = 0.45 + 0.55 * Math.sin(localT * 2.5 + i * 1.9);
        ctx.globalAlpha = 0.18 * tw;
        ctx.beginPath();
        ctx.arc(px, py, r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    const { cx, cy, s } = getHeroTransform(w, h, opts);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(s, s);

    const isDone = localT >= meta.loadEnd;
    const rawP = clamp(localT / meta.loadEnd);
    const prog = isDone ? 1 : easeInOutCubic(rawP);
    const doneAge = Math.max(0, localT - meta.loadEnd);
    const pct = Math.min(100, Math.round(prog * 100));

    const ringR = 114;
    const outerR = 136;

    // Warm ambient glow behind dial as progress rises
    drawSoftGlow(ctx, 0, 0, 178, `rgba(255, 168, 76, ${0.06 + prog * 0.14})`, 'rgba(255, 168, 76, 0)', 1);

    // Outer dark metallic casing ring
    ctx.fillStyle = '#181A2C';
    ctx.beginPath();
    ctx.arc(0, 0, outerR, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(130, 148, 200, 0.2)';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Recessed track channel
    ctx.strokeStyle = '#0D0E1A';
    ctx.lineWidth = 19;
    ctx.beginPath();
    ctx.arc(0, 0, ringR, 0, Math.PI * 2);
    ctx.stroke();

    // Inner circular dial face
    const faceG = ctx.createRadialGradient(0, -24, 8, 0, 0, 104);
    faceG.addColorStop(0, '#1A1C30');
    faceG.addColorStop(1, '#0F101E');
    ctx.fillStyle = faceG;
    ctx.beginPath();
    ctx.arc(0, 0, 102, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.06)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // 72 precision outer ticks
    const headAngle = -Math.PI / 2 + prog * Math.PI * 2;
    for (let i = 0; i < 72; i++) {
      const a = -Math.PI / 2 + (i / 72) * Math.PI * 2;
      const major = i % 6 === 0;
      const r0 = major ? 127.5 : 130;
      const r1 = major ? 136.5 : 135;
      const frac = i / 72;
      const lit = frac <= prog;
      ctx.strokeStyle = lit
        ? `rgba(255, ${Math.round(lerp(140, 232, frac))}, ${Math.round(lerp(80, 165, frac))}, ${major ? 0.85 : 0.45})`
        : major
          ? 'rgba(138, 152, 196, 0.48)'
          : 'rgba(110, 124, 168, 0.24)';
      ctx.lineWidth = major ? 1.5 : 1;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * r0, Math.sin(a) * r0);
      ctx.lineTo(Math.cos(a) * r1, Math.sin(a) * r1);
      ctx.stroke();
    }

    // Glowing molten progress arc (multi-segment smooth gradient)
    const totalSegs = Math.max(2, Math.ceil(prog * 96));
    const startA = -Math.PI / 2;
    const sweepA = prog * Math.PI * 2;

    if (prog > 0.005) {
      // Soft wide under-glow
      ctx.save();
      ctx.lineCap = 'round';
      for (let i = 0; i < totalSegs; i++) {
        const f0 = i / totalSegs;
        const f1 = (i + 1) / totalSegs;
        const a0 = startA + f0 * sweepA;
        const a1 = startA + f1 * sweepA + 0.018;
        const r = 255;
        const g = Math.round(lerp(92, 232, Math.pow(f1, 0.85)));
        const b = Math.round(lerp(52, 162, Math.pow(f1, 1.3)));
        ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, 0.24)`;
        ctx.lineWidth = 24;
        ctx.beginPath();
        ctx.arc(0, 0, ringR, a0, a1);
        ctx.stroke();
      }

      // Main crisp glowing arc
      for (let i = 0; i < totalSegs; i++) {
        const f0 = i / totalSegs;
        const f1 = (i + 1) / totalSegs;
        const a0 = startA + f0 * sweepA;
        const a1 = startA + f1 * sweepA + 0.015;
        const r = 255;
        const g = Math.round(lerp(88, 240, Math.pow(f1, 0.8)));
        const b = Math.round(lerp(48, 178, Math.pow(f1, 1.35)));
        ctx.strokeStyle = `rgb(${r}, ${g}, ${b})`;
        ctx.lineWidth = 13.5;
        ctx.beginPath();
        ctx.arc(0, 0, ringR, a0, a1);
        ctx.stroke();
      }

      // Bright inner hot-core filament along leading third
      for (let i = Math.floor(totalSegs * 0.55); i < totalSegs; i++) {
        const f0 = i / totalSegs;
        const f1 = (i + 1) / totalSegs;
        const localF = invLerp(0.55, 1, f1);
        const a0 = startA + f0 * sweepA;
        const a1 = startA + f1 * sweepA + 0.015;
        ctx.strokeStyle = `rgba(255, 252, 234, ${localF * 0.72})`;
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.arc(0, 0, ringR, a0, a1);
        ctx.stroke();
      }
      ctx.restore();

      // Leading comet head flare
      const hx = Math.cos(headAngle) * ringR;
      const hy = Math.sin(headAngle) * ringR;
      const flareScale = isDone ? 0.85 + 0.15 * Math.sin(doneAge * 8) : 1;
      drawSoftGlow(ctx, hx, hy, 34 * flareScale, 'rgba(255, 244, 194, 0.88)', 'rgba(255, 148, 56, 0)', 1);
      drawFourPointStar(ctx, hx, hy, 17 * flareScale, 3.6 * flareScale, '#FFFDF5', 0.96, localT * 0.8);
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(hx, hy, 5.2, 0, Math.PI * 2);
      ctx.fill();

      // Trailing tiny embers
      if (!isDone) {
        for (let k = 0; k < 5; k++) {
          const lag = 0.06 + k * 0.055;
          const ea = headAngle - lag;
          const radOff = Math.sin(localT * 10 + k * 2.1) * 7;
          const ex = Math.cos(ea) * (ringR + radOff);
          const ey = Math.sin(ea) * (ringR + radOff);
          ctx.fillStyle = `rgba(255, 232, 168, ${0.7 - k * 0.12})`;
          ctx.beginPath();
          ctx.arc(ex, ey, 2.2 - k * 0.3, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    // Completion orbit rings & burst sparks
    if (isDone) {
      const burstP = clamp(doneAge / 0.75);
      const orbitAlpha = Math.sin(clamp(doneAge / 0.9) * Math.PI) * 0.45 + 0.18 * Math.exp(-doneAge * 1.4);
      ctx.strokeStyle = `rgba(255, 214, 130, ${orbitAlpha})`;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(0, 0, 148 + easeOutCubic(burstP) * 18, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = `rgba(255, 152, 72, ${orbitAlpha * 0.6})`;
      ctx.beginPath();
      ctx.arc(0, 0, 158 + easeOutCubic(burstP) * 26, -0.4, 2.5);
      ctx.stroke();

      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2 + 0.3;
        const dist = 144 + easeOutCubic(burstP) * (24 + hash1(i * 5) * 24);
        const alpha = (1 - burstP) * 0.9;
        const sx = Math.cos(a) * dist;
        const sy = Math.sin(a) * dist;
        if (i % 3 === 0) {
          drawFourPointStar(ctx, sx, sy, 6.5, 2, '#FFE8A3', alpha);
        } else {
          ctx.strokeStyle = `rgba(255, 198, 110, ${alpha})`;
          ctx.lineWidth = 1.8;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(sx, sy);
          ctx.lineTo(sx + Math.cos(a) * 8, sy + Math.sin(a) * 8);
          ctx.stroke();
        }
      }
    }

    // Center Percentage -> Checkmark
    if (!isDone) {
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '700 48px -apple-system, BlinkMacSystemFont, "SF Pro Display", "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(pct + '%', 0, 2);
    } else {
      const checkPop = easeOutBack(clamp(doneAge / 0.3));
      ctx.save();
      ctx.scale(0.82 + 0.18 * checkPop, 0.82 + 0.18 * checkPop);
      drawSoftGlow(ctx, 0, 0, 52, 'rgba(255, 236, 178, 0.22)', 'rgba(255, 236, 178, 0)', 1);
      drawCheckmarkPath(ctx, 0, 2, 78, clamp(doneAge / 0.28), '#FFF8E3', 9.5);
      ctx.restore();
    }

    ctx.restore();
  };

  /* ------------------------------------------------------------------------
   * 03 | 果冻吞球 (Jelly Swallowing Balls)
   * ------------------------------------------------------------------------ */
  function drawJellySilhouette(ctx, wHalf, hTop, dent) {
    // Cute rounded gumdrop silhouette with optional top impact dent
    ctx.beginPath();
    ctx.moveTo(-wHalf, 0);
    // Left flank rising to crown
    ctx.bezierCurveTo(-wHalf * 1.03, -hTop * 0.62, -wHalf * 0.66, -hTop, 0, -hTop + dent);
    // Crown descending to right flank
    ctx.bezierCurveTo(wHalf * 0.66, -hTop, wHalf * 1.03, -hTop * 0.62, wHalf, 0);
    // Soft plump base curve
    ctx.bezierCurveTo(wHalf * 0.98, 22, wHalf * 0.56, 26, 0, 26);
    ctx.bezierCurveTo(-wHalf * 0.56, 26, -wHalf * 0.98, 22, -wHalf, 0);
    ctx.closePath();
  }

  function drawCandyOrb(ctx, x, y, r, palette) {
    ctx.save();
    ctx.translate(x, y);
    const g = ctx.createRadialGradient(-r * 0.28, -r * 0.32, r * 0.08, 0, 0, r * 1.05);
    g.addColorStop(0, palette[0]);
    g.addColorStop(0.55, palette[1]);
    g.addColorStop(1, palette[2]);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();

    // Gloss dot
    ctx.fillStyle = 'rgba(255,255,255,0.82)';
    ctx.beginPath();
    ctx.ellipse(-r * 0.3, -r * 0.32, r * 0.26, r * 0.16, -0.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = palette[2];
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(0, 0, r - 0.6, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  C.renderers['jelly-gulp'] = function renderJellyGulp(ctx, w, h, localT, meta, opts) {
    // Warm creamy peach backdrop
    const bg = ctx.createRadialGradient(w * 0.5, h * 0.42, 0, w * 0.5, h * 0.5, Math.max(w, h) * 0.8);
    bg.addColorStop(0, '#FDF6DC');
    bg.addColorStop(0.65, '#F9E6BC');
    bg.addColorStop(1, '#F4D7A2');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    const { cx, cy, s } = getHeroTransform(w, h, opts);
    ctx.save();
    ctx.translate(cx, cy + 44 * s);
    ctx.scale(s, s);

    const isDone = localT >= meta.loadEnd;
    const doneAge = Math.max(0, localT - meta.loadEnd);

    // 3 candy orbs schedule: drop -> impact -> sink
    const orbs = [
      { dropAt: 0.08, hitAt: 0.48, startX: -14, colors: ['#FBCFE8', '#F43F8E', '#BE185D'] },
      { dropAt: 0.84, hitAt: 1.24, startX: 6, colors: ['#A5F3FC', '#06B6D4', '#0E7490'] },
      { dropAt: 1.60, hitAt: 2.00, startX: 16, colors: ['#DDD6FE', '#7C6CF6', '#4C1D95'] },
    ];

    let eaten = 0;
    let sx = 1;
    let sy = 1;
    let dent = 0;
    let mouthOpen = 0;
    let gazeY = 0;

    // Accumulate squash/wobble from each orb impact
    for (let i = 0; i < orbs.length; i++) {
      const o = orbs[i];
      if (localT >= o.hitAt) {
        const dt = localT - o.hitAt;
        eaten += smoothstep(0, 0.22, dt);
        const wDecay = Math.exp(-dt * 5.2);
        const squash = Math.sin(dt * 18) * 0.16 * wDecay + 0.14 * Math.exp(-dt * 11);
        sx += squash;
        sy -= squash * 0.85;
        dent += 16 * Math.exp(-dt * 13) * (1 - clamp(dt / 0.24));
        mouthOpen = Math.max(mouthOpen, 1 - smoothstep(0.05, 0.34, dt));
      } else if (localT >= o.dropAt) {
        // Anticipation look-up
        const p = invLerp(o.dropAt, o.hitAt, localT);
        gazeY = Math.min(gazeY, -4.5 * Math.sin(p * Math.PI));
        sy += 0.04 * Math.sin(p * Math.PI);
        sx -= 0.03 * Math.sin(p * Math.PI);
      }
    }

    // Happy celebratory bounce on completion
    let jumpY = 0;
    if (isDone) {
      const bounce = Math.sin(clamp(doneAge / 0.36) * Math.PI) * Math.exp(-doneAge * 2.2);
      jumpY = -16 * bounce;
      const wob = springDamped(doneAge, 16, 0.34) * 0.12;
      sx += -wob;
      sy += wob;
    }

    // Gentle idle breathing
    const breath = Math.sin(localT * 3.8) * 0.015;
    sx += breath;
    sy -= breath;

    // Plump growth as jelly swallows orbs
    const grow = 1 + eaten * 0.068;
    const wHalf = 86 * grow;
    const hTop = 116 * grow;

    // Floor contact shadow
    const shW = wHalf * sx * (1 - Math.abs(jumpY) / 140);
    const shGrad = ctx.createRadialGradient(0, 28, 8, 0, 28, shW * 1.15);
    shGrad.addColorStop(0, 'rgba(180, 96, 36, 0.28)');
    shGrad.addColorStop(0.7, 'rgba(180, 96, 36, 0.1)');
    shGrad.addColorStop(1, 'rgba(180, 96, 36, 0)');
    ctx.fillStyle = shGrad;
    ctx.beginPath();
    ctx.ellipse(0, 28, shW * 1.12, 16, 0, 0, Math.PI * 2);
    ctx.fill();

    // Draw falling candy orb (above jelly before sink)
    for (let i = 0; i < orbs.length; i++) {
      const o = orbs[i];
      if (localT >= o.dropAt && localT < o.hitAt + 0.18) {
        const fallP = invLerp(o.dropAt, o.hitAt, localT);
        const sinkP = invLerp(o.hitAt, o.hitAt + 0.18, localT);
        const ox = lerp(o.startX, 0, easeOutCubic(fallP));
        const crownY = -hTop * sy + jumpY;
        const oy = fallP < 1
          ? lerp(-205, crownY - 6, easeInCubic(fallP))
          : lerp(crownY - 6, crownY + 26, easeOutCubic(sinkP));
        const orbR = 16 * (1 - sinkP * 0.72);
        ctx.save();
        ctx.globalAlpha = 1 - sinkP;
        drawCandyOrb(ctx, ox, oy, orbR, o.colors);
        ctx.restore();
      }
    }

    // Draw Jelly Body (anchored near base y=22 so squash feels grounded!)
    ctx.save();
    ctx.translate(0, 22 + jumpY);
    ctx.scale(sx, sy);
    ctx.translate(0, -22);

    drawJellySilhouette(ctx, wHalf, hTop, dent);

    // Rich strawberry-coral translucent gradient
    const jGrad = ctx.createRadialGradient(-wHalf * 0.22, -hTop * 0.72, 10, 0, -hTop * 0.25, hTop * 1.25);
    jGrad.addColorStop(0, '#FF9088');
    jGrad.addColorStop(0.36, '#FA5C54');
    jGrad.addColorStop(0.78, '#EA423E');
    jGrad.addColorStop(1, '#E65336');
    ctx.fillStyle = jGrad;
    ctx.fill();

    // Warm translucent orange-amber bottom internal bounce glow
    ctx.save();
    ctx.clip();
    const subGlow = ctx.createRadialGradient(wHalf * 0.18, 24, 6, 0, 20, wHalf * 1.05);
    subGlow.addColorStop(0, 'rgba(255, 198, 96, 0.72)');
    subGlow.addColorStop(0.55, 'rgba(255, 152, 68, 0.28)');
    subGlow.addColorStop(1, 'rgba(255, 152, 68, 0)');
    ctx.fillStyle = subGlow;
    ctx.fillRect(-wHalf * 1.2, -hTop * 1.2, wHalf * 2.4, hTop * 1.6);

    // Subtle translucent micro-bubbles inside lower belly
    const bubbles = [
      [-46, 6, 4.2], [-37, 13, 3.1], [-54, 15, 2.5], [-42, 19, 2.2], [-31, 4, 2.4],
      [34, 15, 3.8], [45, 9, 4.4], [55, 14, 2.6], [26, 18, 2.4], [40, 20, 2.1],
    ];
    ctx.strokeStyle = 'rgba(255, 232, 208, 0.56)';
    ctx.lineWidth = 1.2;
    for (const [bx, by, br] of bubbles) {
      const bob = Math.sin(localT * 2.4 + bx) * 1.2;
      ctx.beginPath();
      ctx.arc(bx * grow, by + bob, br, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Top-left curved glossy jelly specular crescent
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.68)';
    ctx.lineWidth = 5.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-wHalf * 0.62, -hTop * 0.54);
    ctx.quadraticCurveTo(-wHalf * 0.45, -hTop * 0.85, -wHalf * 0.14, -hTop * 0.88);
    ctx.stroke();

    ctx.fillStyle = 'rgba(255, 255, 255, 0.62)';
    ctx.beginPath();
    ctx.arc(-wHalf * 0.67, -hTop * 0.38, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Soft outer rim stroke
    drawJellySilhouette(ctx, wHalf, hTop, dent);
    ctx.strokeStyle = 'rgba(196, 46, 42, 0.42)';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // --- Kawaii Face ---
    const faceY = -hTop * 0.34;
    const eyeX = 27 * grow;

    // Rosy cheek blushes
    ctx.fillStyle = 'rgba(255, 128, 134, 0.52)';
    ctx.beginPath();
    ctx.ellipse(-eyeX - 11, faceY + 11, 10, 5.5, 0, 0, Math.PI * 2);
    ctx.ellipse(eyeX + 11, faceY + 11, 10, 5.5, 0, 0, Math.PI * 2);
    ctx.fill();

    if (!isDone) {
      // Glossy oval dark eyes
      for (const side of [-1, 1]) {
        const ex = side * eyeX;
        const ey = faceY + gazeY;
        ctx.fillStyle = '#2B1316';
        ctx.beginPath();
        ctx.ellipse(ex, ey, 6.2, 8.2, 0, 0, Math.PI * 2);
        ctx.fill();
        // Catchlight
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(ex - 2, ey - 2.6, 2.3, 0, Math.PI * 2);
        ctx.fill();
      }

      // Mouth: happy smile OR cute 'o' gulp when eating
      if (mouthOpen > 0.15) {
        ctx.fillStyle = '#3B1518';
        ctx.beginPath();
        ctx.ellipse(0, faceY + 10, 8.5 * mouthOpen, 6.2 * mouthOpen, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#FF7E82';
        ctx.beginPath();
        ctx.ellipse(0, faceY + 12.2, 4.6 * mouthOpen, 2.4 * mouthOpen, 0, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.strokeStyle = '#2B1316';
        ctx.lineWidth = 3.2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(0, faceY + 4, 8.5, 0.16 * Math.PI, 0.84 * Math.PI);
        ctx.stroke();
      }
    } else {
      // Joyful curved happy eyes (^ ^)
      ctx.strokeStyle = '#2B1316';
      ctx.lineWidth = 3.6;
      ctx.lineCap = 'round';
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.arc(side * eyeX, faceY + 4, 9.5, 1.12 * Math.PI, 1.88 * Math.PI);
        ctx.stroke();
      }
      // Bigger happy smile
      ctx.beginPath();
      ctx.arc(0, faceY + 3, 9.5, 0.14 * Math.PI, 0.86 * Math.PI);
      ctx.stroke();

      // White checkmark on lower belly
      drawCheckmarkPath(ctx, 0, 9, 24, clamp(doneAge / 0.25), '#FFFFFF', 4.2);
    }

    ctx.restore();

    // Celebratory warm golden 4-point sparkles around jelly on completion
    if (isDone) {
      const spAlpha = clamp(doneAge / 0.25);
      const pts = [
        [-114, -95, 9], [116, -86, 8], [-128, -22, 6.5], [130, -14, 7.5], [0, 56, 6.5],
      ];
      pts.forEach(([px, py, pr], idx) => {
        const pulse = 0.72 + 0.28 * Math.sin(doneAge * 7 + idx * 1.4);
        drawFourPointStar(ctx, px, py, pr * pulse, pr * 0.26 * pulse, '#F59E0B', spAlpha * 0.9);
      });
    }

    ctx.restore();
  };

  /* ------------------------------------------------------------------------
   * 04 | 磁带缓冲 (Cassette Tape Buffering)
   * ------------------------------------------------------------------------ */
  function drawScrew(ctx, x, y, r, angle) {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = '#CCC6B8';
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#8F887A';
    ctx.lineWidth = 1.1;
    ctx.stroke();
    ctx.rotate(angle);
    ctx.strokeStyle = '#736D61';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-r * 0.65, 0);
    ctx.lineTo(r * 0.65, 0);
    ctx.stroke();
    ctx.restore();
  }

  function drawTapeReel(ctx, x, y, tapeR, hubR, rot) {
    ctx.save();
    ctx.translate(x, y);

    // Outer magnetic tape coil
    const coilG = ctx.createRadialGradient(0, 0, hubR, 0, 0, tapeR);
    coilG.addColorStop(0, '#36271E');
    coilG.addColorStop(0.5, '#593F30');
    coilG.addColorStop(0.88, '#412E22');
    coilG.addColorStop(1, '#271B14');
    ctx.fillStyle = coilG;
    ctx.beginPath();
    ctx.arc(0, 0, tapeR, 0, Math.PI * 2);
    ctx.fill();

    // Subtle concentric magnetic tape grooves
    ctx.strokeStyle = 'rgba(255, 224, 196, 0.08)';
    ctx.lineWidth = 1;
    for (let rr = hubR + 5; rr < tapeR - 2; rr += 4.5) {
      ctx.beginPath();
      ctx.arc(0, 0, rr, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Outer metallic thin rim
    ctx.strokeStyle = 'rgba(215, 196, 178, 0.25)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(0, 0, tapeR, 0, Math.PI * 2);
    ctx.stroke();

    // Rotating ivory/silver 6-hole hub
    ctx.rotate(rot);
    const hubG = ctx.createRadialGradient(-6, -6, 2, 0, 0, hubR);
    hubG.addColorStop(0, '#F6F3EA');
    hubG.addColorStop(0.75, '#D8D2C5');
    hubG.addColorStop(1, '#ABA496');
    ctx.fillStyle = hubG;
    ctx.beginPath();
    ctx.arc(0, 0, hubR, 0, Math.PI * 2);
    ctx.fill();

    // 6 circular cutouts around hub
    ctx.fillStyle = '#181615';
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * hubR * 0.62, Math.sin(a) * hubR * 0.62, hubR * 0.19, 0, Math.PI * 2);
      ctx.fill();
    }

    // Center spindle socket
    ctx.fillStyle = '#2B2624';
    ctx.beginPath();
    ctx.arc(0, 0, hubR * 0.26, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#9C9486';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.restore();
  }

  C.renderers['cassette-tape'] = function renderCassetteTape(ctx, w, h, localT, meta, opts) {
    // Warm espresso-charcoal vignette backdrop
    const bg = ctx.createRadialGradient(w * 0.5, h * 0.36, 0, w * 0.5, h * 0.5, Math.max(w, h) * 0.8);
    bg.addColorStop(0, '#493831');
    bg.addColorStop(0.45, '#2A2221');
    bg.addColorStop(1, '#141318');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    const { cx, cy, s } = getHeroTransform(w, h, opts);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(s, s);

    const isDone = localT >= meta.loadEnd;
    const prog = isDone ? 1 : easeInOutCubic(clamp(localT / meta.loadEnd));
    const doneAge = Math.max(0, localT - meta.loadEnd);

    const cw = 356;
    const ch = 212;
    const cr = 20;

    // Ground cast shadow
    ctx.save();
    const sh = ctx.createRadialGradient(0, ch / 2 + 16, 12, 0, ch / 2 + 16, cw * 0.56);
    sh.addColorStop(0, 'rgba(0, 0, 0, 0.55)');
    sh.addColorStop(0.7, 'rgba(0, 0, 0, 0.22)');
    sh.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = sh;
    ctx.scale(1, 0.22);
    ctx.beginPath();
    ctx.arc(0, (ch / 2 + 18) / 0.22, cw * 0.56, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 3D bottom extrusion lip of cassette shell
    roundRectPath(ctx, -cw / 2, -ch / 2 + 10, cw, ch, cr);
    ctx.fillStyle = '#8F877A';
    ctx.fill();

    // Main cream-ivory shell body
    const shellG = ctx.createLinearGradient(0, -ch / 2, 0, ch / 2);
    shellG.addColorStop(0, '#F5F2E9');
    shellG.addColorStop(0.65, '#E7E2D5');
    shellG.addColorStop(1, '#D5CFC1');
    roundRectPath(ctx, -cw / 2, -ch / 2, cw, ch, cr);
    ctx.fillStyle = shellG;
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.6)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // 4 corner metallic screws
    drawScrew(ctx, -cw / 2 + 16, -ch / 2 + 16, 5.5, 0.6);
    drawScrew(ctx, cw / 2 - 16, -ch / 2 + 16, 5.5, -0.5);
    drawScrew(ctx, -cw / 2 + 16, ch / 2 - 16, 5.5, -0.7);
    drawScrew(ctx, cw / 2 - 16, ch / 2 - 16, 5.5, 0.8);

    // Top bar details: left vent slits
    ctx.fillStyle = '#B8B1A2';
    roundRectPath(ctx, -cw / 2 + 34, -ch / 2 + 11, 48, 3.2, 1.6);
    ctx.fill();
    roundRectPath(ctx, -cw / 2 + 34, -ch / 2 + 17, 48, 3.2, 1.6);
    ctx.fill();

    // Top-center 3 mini indicator pills
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = i < 2 ? '#F26422' : '#A69F91';
      roundRectPath(ctx, -18 + i * 14, -ch / 2 + 13, 8, 4.5, 2.2);
      ctx.fill();
    }

    // Top-right 3 indicator blocks
    const topBlocks = ['#F26422', '#F59E0B', '#3E3A36'];
    topBlocks.forEach((col, i) => {
      ctx.fillStyle = col;
      roundRectPath(ctx, cw / 2 - 84 + i * 18, -ch / 2 + 10, 13, 9, 2.5);
      ctx.fill();
    });

    // Recessed dark glossy tape window
    const wx = -152;
    const wy = -74;
    const ww = 304;
    const wh = 128;
    roundRectPath(ctx, wx, wy, ww, wh, 16);
    ctx.fillStyle = '#0F0E0E';
    ctx.fill();
    ctx.strokeStyle = '#ABA496';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Clip inside tape window for reels + sheen
    ctx.save();
    roundRectPath(ctx, wx + 1, wy + 1, ww - 2, wh - 2, 15);
    ctx.clip();

    // Subtle recessed radial lighting inside window
    const winG = ctx.createRadialGradient(0, -10, 12, 0, -10, 165);
    winG.addColorStop(0, '#24201E');
    winG.addColorStop(1, '#090808');
    ctx.fillStyle = winG;
    ctx.fillRect(wx, wy, ww, wh);

    // Spinning Left & Right tape reels (tape transfers from left -> right!)
    const spinAngle = (isDone ? meta.loadEnd * 3.6 + doneAge * 0.9 : localT * 3.6);
    const leftTapeR = lerp(55, 38, prog);
    const rightTapeR = lerp(38, 55, prog);
    drawTapeReel(ctx, -78, -10, leftTapeR, 30, spinAngle);
    drawTapeReel(ctx, 78, -10, rightTapeR, 30, spinAngle * 1.06);

    // Center vertical 3-bar buffer LED housing
    roundRectPath(ctx, -16, -42, 32, 64, 8);
    ctx.fillStyle = '#1E1D1D';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    ctx.lineWidth = 1;
    ctx.stroke();

    const thresholds = [0.15, 0.5, 0.84];
    for (let i = 0; i < 3; i++) {
      // Bottom-to-top order
      const by = 4 - i * 18;
      const lit = prog >= thresholds[i];
      if (lit) {
        drawSoftGlow(ctx, 0, by + 6, 18, 'rgba(249, 115, 22, 0.45)', 'rgba(249, 115, 22, 0)', 1);
      }
      roundRectPath(ctx, -9, by, 18, 12, 3.5);
      ctx.fillStyle = lit ? (i === 2 ? '#FB923C' : '#F26422') : '#383432';
      ctx.fill();
    }

    // Subtle glass reflection diagonal
    ctx.fillStyle = 'rgba(255, 255, 255, 0.045)';
    ctx.beginPath();
    ctx.moveTo(wx, wy);
    ctx.lineTo(wx + ww * 0.55, wy);
    ctx.lineTo(wx + ww * 0.25, wy + wh);
    ctx.lineTo(wx, wy + wh);
    ctx.closePath();
    ctx.fill();

    // Completion: Sleek Play Button Overlay in center of window
    if (isDone) {
      const pop = easeOutBack(clamp(doneAge / 0.3));
      const pR = 37 * pop;

      // Subtle translucent dark horizontal band across reels like video 04b
      const bandA = smoothstep(0.08, 0.35, doneAge) * 0.48;
      ctx.fillStyle = `rgba(12, 10, 10, ${bandA})`;
      ctx.fillRect(wx, -16, ww, 12);

      drawSoftGlow(ctx, 0, -10, 56 * pop, 'rgba(242, 100, 34, 0.48)', 'rgba(242, 100, 34, 0)', 1);

      const btnG = ctx.createLinearGradient(0, -10 - pR, 0, -10 + pR);
      btnG.addColorStop(0, '#FF7A38');
      btnG.addColorStop(1, '#E64E15');
      ctx.fillStyle = btnG;
      ctx.beginPath();
      ctx.arc(0, -10, pR, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#FFF5EC';
      ctx.lineWidth = 2.4;
      ctx.stroke();

      // White play triangle
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.moveTo(-10 * pop, -10 - 15 * pop);
      ctx.lineTo(17 * pop, -10);
      ctx.lineTo(-10 * pop, -10 + 15 * pop);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // Bottom horizontal progress slider
    const trX = -128;
    const trY = 76;
    const trW = 256;
    const trH = 8;
    roundRectPath(ctx, trX, trY, trW, trH, 4);
    ctx.fillStyle = '#C2BBAE';
    ctx.fill();

    const fillW = Math.max(8, trW * prog);
    roundRectPath(ctx, trX, trY, fillW, trH, 4);
    ctx.fillStyle = '#F26422';
    ctx.fill();

    // Tactile dark slider thumb
    const thumbX = trX + trW * prog;
    roundRectPath(ctx, thumbX - 7, trY - 6.5, 14, 21, 3.5);
    ctx.fillStyle = '#2B2827';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.restore();
  };

  /* ------------------------------------------------------------------------
   * 05 | 机械翻页 (Mechanical Split-Flap Flip)
   * ------------------------------------------------------------------------ */
  function drawFlapCard(ctx, x, y, cw, ch, prevChar, nextChar, flipP) {
    const r = 10;
    const halfH = ch / 2;

    const drawCharClipped = (chStr, isTop, shadeAlpha) => {
      ctx.save();
      ctx.beginPath();
      if (isTop) ctx.rect(x, y, cw, halfH - 1);
      else ctx.rect(x, y + halfH + 1, cw, halfH - 1);
      ctx.clip();

      // Card surface
      const g = ctx.createLinearGradient(0, y, 0, y + ch);
      g.addColorStop(0, '#272930');
      g.addColorStop(0.49, '#191B20');
      g.addColorStop(0.51, '#14151A');
      g.addColorStop(1, '#202228');
      roundRectPath(ctx, x, y, cw, ch, r);
      ctx.fillStyle = g;
      ctx.fill();

      // Crisp digit
      ctx.fillStyle = '#F8FAFC';
      ctx.font = '700 76px -apple-system, BlinkMacSystemFont, "SF Pro Display", "Helvetica Neue", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(chStr, x + cw / 2, y + ch / 2 + 3);

      if (shadeAlpha > 0.005) {
        roundRectPath(ctx, x, y, cw, ch, r);
        ctx.fillStyle = `rgba(0, 0, 0, ${shadeAlpha})`;
        ctx.fill();
      }
      ctx.restore();
    };

    // Card recessed socket
    roundRectPath(ctx, x, y, cw, ch, r);
    ctx.fillStyle = '#0D0E12';
    ctx.fill();

    if (flipP <= 0.001 || prevChar === nextChar) {
      drawCharClipped(nextChar, true, 0);
      drawCharClipped(nextChar, false, 0);
    } else {
      // Static underlying halves: new top revealed underneath, old bottom stays until covered
      drawCharClipped(nextChar, true, (1 - clamp(flipP * 2)) * 0.25);
      drawCharClipped(prevChar, false, clamp((flipP - 0.5) * 2) * 0.35);

      if (flipP < 0.5) {
        // Folding top flap of prevChar going 1 -> 0
        const scaleY = Math.cos(flipP * Math.PI);
        ctx.save();
        ctx.translate(0, y + halfH);
        ctx.scale(1, Math.max(0.01, scaleY));
        ctx.translate(0, -(y + halfH));
        drawCharClipped(prevChar, true, flipP * 0.9);
        ctx.restore();
      } else {
        // Unfolding bottom flap of nextChar going 0 -> 1
        const scaleY = Math.cos((1 - flipP) * Math.PI);
        ctx.save();
        ctx.translate(0, y + halfH);
        ctx.scale(1, Math.max(0.01, scaleY));
        ctx.translate(0, -(y + halfH));
        drawCharClipped(nextChar, false, (1 - flipP) * 0.7);
        ctx.restore();
      }
    }

    // Center split seam
    ctx.fillStyle = '#07080B';
    ctx.fillRect(x, y + halfH - 1.5, cw, 3);

    // Subtle card border
    roundRectPath(ctx, x, y, cw, ch, r);
    ctx.strokeStyle = 'rgba(255,255,255,0.07)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  function drawBrassHinge(ctx, x, y) {
    const g = ctx.createLinearGradient(0, y - 9, 0, y + 9);
    g.addColorStop(0, '#6E4C14');
    g.addColorStop(0.32, '#F0CA74');
    g.addColorStop(0.55, '#CFA044');
    g.addColorStop(1, '#5D3E10');
    roundRectPath(ctx, x - 3.5, y - 8.5, 7, 17, 2);
    ctx.fillStyle = g;
    ctx.fill();
  }

  C.renderers['split-flap'] = function renderSplitFlap(ctx, w, h, localT, meta, opts) {
    // Vibrant tangerine-amber gradient background
    const bg = ctx.createLinearGradient(0, 0, w * 0.4, h);
    bg.addColorStop(0, '#F5BA4E');
    bg.addColorStop(0.55, '#EC9738');
    bg.addColorStop(1, '#E2792B');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Subtle 45-degree diagonal light bands matching video 05
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 244, 212, 0.055)';
    ctx.lineWidth = Math.max(16, w * 0.028);
    const step = Math.max(54, w * 0.088);
    for (let x = -h; x < w + h; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, h);
      ctx.lineTo(x + h * 0.65, 0);
      ctx.stroke();
    }
    ctx.restore();

    const { cx, cy, s } = getHeroTransform(w, h, opts);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(s, s);

    // Determine flip milestones: 000% -> 033% -> 067% -> 100%
    const stages = [
      { t: 0.40, prev: '000%', next: '033%', leds: 1 },
      { t: 1.12, prev: '033%', next: '067%', leds: 2 },
      { t: 1.84, prev: '067%', next: '100%', leds: 3 },
    ];
    const flipDur = 0.28;

    let prevStr = '000%';
    let nextStr = '000%';
    let flipP = 0;
    let litLeds = 0;

    for (let i = 0; i < stages.length; i++) {
      const st = stages[i];
      if (localT >= st.t) {
        prevStr = st.prev;
        nextStr = st.next;
        flipP = easeInOutCubic(clamp((localT - st.t) / flipDur));
        litLeds = st.leds;
      }
    }

    const hw = 392;
    const hh = 166;

    // Ground cast shadow
    ctx.save();
    const sh = ctx.createRadialGradient(0, hh / 2 + 12, 10, 0, hh / 2 + 12, hw * 0.56);
    sh.addColorStop(0, 'rgba(105, 42, 6, 0.45)');
    sh.addColorStop(0.7, 'rgba(105, 42, 6, 0.16)');
    sh.addColorStop(1, 'rgba(105, 42, 6, 0)');
    ctx.fillStyle = sh;
    ctx.scale(1, 0.2);
    ctx.beginPath();
    ctx.arc(0, (hh / 2 + 14) / 0.2, hw * 0.56, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Brushed dark aluminum bezel
    const bezG = ctx.createLinearGradient(0, -hh / 2, 0, hh / 2);
    bezG.addColorStop(0, '#444853');
    bezG.addColorStop(0.12, '#282B33');
    bezG.addColorStop(0.88, '#17191F');
    bezG.addColorStop(1, '#2D3038');
    roundRectPath(ctx, -hw / 2, -hh / 2, hw, hh, 22);
    ctx.fillStyle = bezG;
    ctx.fill();
    ctx.strokeStyle = '#0D0E12';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Inner dark recessed display cavity
    roundRectPath(ctx, -hw / 2 + 12, -hh / 2 + 12, hw - 24, hh - 30, 14);
    ctx.fillStyle = '#0B0C10';
    ctx.fill();

    // 4 Split-Flap cards
    const cardW = 81;
    const cardH = 118;
    const gap = 8;
    const startX = -((cardW * 4 + gap * 3) / 2);
    const cardY = -hh / 2 + 21;

    for (let i = 0; i < 4; i++) {
      const cxCard = startX + i * (cardW + gap);
      // Slight staggered cascade across digits
      const staggerP = clamp((flipP - i * 0.07) / (1 - 0.21));
      drawFlapCard(ctx, cxCard, cardY, cardW, cardH, prevStr[i], nextStr[i], staggerP);
    }

    // Brass hinges between and beside cards
    const hingeY = cardY + cardH / 2;
    for (let i = 0; i <= 4; i++) {
      const hx = i === 0
        ? startX - 2
        : i === 4
          ? startX + 4 * cardW + 3 * gap + 2
          : startX + i * cardW + (i - 0.5) * gap;
      drawBrassHinge(ctx, hx, hingeY);
    }

    // 3 Bottom mint LED indicator pills
    const ledY = hh / 2 - 11;
    for (let i = 0; i < 3; i++) {
      const lx = (i - 1) * 20;
      const on = i < litLeds;
      if (on) {
        drawSoftGlow(ctx, lx, ledY, 12, 'rgba(94, 234, 212, 0.55)', 'rgba(94, 234, 212, 0)', 1);
      }
      roundRectPath(ctx, lx - 6.5, ledY - 2.3, 13, 4.6, 2.3);
      ctx.fillStyle = on ? '#6EE7B7' : '#3B3E47';
      ctx.fill();
    }

    ctx.restore();
  };
})(typeof window !== 'undefined' ? window : globalThis);
