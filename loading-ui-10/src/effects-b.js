/* ==========================================================================
 * Effects 06–10: Pure-Function Canvas2D 1:1 Replicas
 *   06 水滴注满 · 07 积木拼合 · 08 雷达扫描 · 09 花瓣绽放 · 10 火箭发射
 * ========================================================================== */
(function (global) {
  'use strict';

  const C = global.LoadingCore;
  const {
    clamp, lerp, invLerp, smoothstep,
    easeOutCubic, easeInCubic, easeInOutCubic, easeOutQuart, easeOutBack, springDamped,
    hash1, roundRectPath, drawFourPointStar, drawSoftGlow, drawCheckmarkPath, getHeroTransform,
  } = C;

  /* ------------------------------------------------------------------------
   * 06 | 水滴注满 (Water Droplet Filling)
   * ------------------------------------------------------------------------ */
  function drawWaterDrop(ctx, x, y, r) {
    ctx.save();
    ctx.translate(x, y);
    ctx.beginPath();
    ctx.moveTo(0, -r * 1.48);
    ctx.bezierCurveTo(r * 0.62, -r * 0.45, r * 1.02, r * 0.12, r * 0.94, r * 0.56);
    ctx.arc(0, r * 0.52, r * 0.94, 0.04, Math.PI - 0.04, false);
    ctx.bezierCurveTo(-r * 1.02, r * 0.12, -r * 0.62, -r * 0.45, 0, -r * 1.48);
    ctx.closePath();

    const g = ctx.createRadialGradient(-r * 0.25, r * 0.15, r * 0.08, 0, r * 0.3, r * 1.4);
    g.addColorStop(0, '#BAE6FD');
    g.addColorStop(0.45, '#38BDF8');
    g.addColorStop(1, '#0369A1');
    ctx.fillStyle = g;
    ctx.fill();

    ctx.strokeStyle = 'rgba(186, 230, 253, 0.65)';
    ctx.lineWidth = 1.1;
    ctx.stroke();

    // Glossy left specular streak
    ctx.fillStyle = 'rgba(255,255,255,0.82)';
    ctx.beginPath();
    ctx.ellipse(-r * 0.34, r * 0.32, r * 0.17, r * 0.34, 0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  C.renderers['water-drop'] = function renderWaterDrop(ctx, w, h, localT, meta, opts) {
    // Deep ocean midnight radial backdrop
    const bg = ctx.createRadialGradient(w * 0.5, h * 0.48, 0, w * 0.5, h * 0.5, Math.max(w, h) * 0.8);
    bg.addColorStop(0, '#132C69');
    bg.addColorStop(0.55, '#091840');
    bg.addColorStop(1, '#040B22');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Subtle ocean starlight specks
    if (!opts || !opts.compact) {
      ctx.fillStyle = 'rgba(186, 230, 253, 0.35)';
      for (let i = 0; i < 32; i++) {
        const px = hash1(i * 4.7 + 2) * w;
        const py = hash1(i * 9.1 + 5) * h;
        const r = 0.7 + hash1(i * 15.3) * 1.1;
        ctx.globalAlpha = 0.14 + 0.18 * Math.sin(localT * 2.2 + i * 1.7);
        ctx.beginPath();
        ctx.arc(px, py, r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    const { cx, cy, s } = getHeroTransform(w, h, opts);
    ctx.save();
    ctx.translate(cx, cy + 8 * s);
    ctx.scale(s, s);

    const isDone = localT >= meta.loadEnd;
    const doneAge = Math.max(0, localT - meta.loadEnd);
    const R = 114;

    // 5 droplets schedule driving stepped fluid rises so a drop is nearly always visible
    const drops = [
      { start: 0.02, hit: 0.36, x: -26, add: 0.22 },
      { start: 0.44, hit: 0.80, x: 46, add: 0.22 },
      { start: 0.88, hit: 1.24, x: 18, add: 0.20 },
      { start: 1.32, hit: 1.68, x: -16, add: 0.16 },
      { start: 1.76, hit: 2.12, x: 2, add: 0.12 },
    ];

    let fillLevel = 0.08;
    let waveAmp = 5.5;
    for (let i = 0; i < drops.length; i++) {
      const d = drops[i];
      if (localT >= d.hit) {
        const dt = localT - d.hit;
        fillLevel += d.add * easeOutCubic(clamp(dt / 0.36));
        waveAmp += 9.5 * Math.exp(-dt * 4.5);
      }
    }
    if (isDone) {
      fillLevel = lerp(fillLevel, 1.04, easeOutCubic(clamp(doneAge / 0.25)));
      waveAmp = 3 * Math.exp(-doneAge * 3);
    }
    fillLevel = clamp(fillLevel, 0, 1.05);
    const pct = isDone ? 100 : Math.min(99, Math.round(clamp(fillLevel) * 100));

    // Soft azure outer halo around glass orb
    drawSoftGlow(ctx, 0, 0, R * 1.42, `rgba(56, 189, 248, ${0.14 + clamp(fillLevel) * 0.16})`, 'rgba(56, 189, 248, 0)', 1);

    // Interior dark glass cavity
    const cavG = ctx.createRadialGradient(0, -30, 10, 0, 0, R);
    cavG.addColorStop(0, '#0C1E4B');
    cavG.addColorStop(1, '#06112E');
    ctx.fillStyle = cavG;
    ctx.beginPath();
    ctx.arc(0, 0, R, 0, Math.PI * 2);
    ctx.fill();

    // Water surface y-coordinate inside sphere
    const waterY = lerp(R * 0.92, -R * 1.05, clamp(fillLevel));

    // Falling droplet OUTSIDE/ENTERING sphere
    for (let i = 0; i < drops.length; i++) {
      const d = drops[i];
      if (localT >= d.start && localT < d.hit + 0.05) {
        const p = invLerp(d.start, d.hit, localT);
        const dy = lerp(-R - 56, Math.min(waterY, R * 0.72), easeInCubic(p));
        const dr = 14 * (0.75 + 0.25 * clamp(p * 3));
        drawWaterDrop(ctx, d.x, dy, dr);
      }
    }

    // Clipped liquid interior
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, R - 2.5, 0, Math.PI * 2);
    ctx.clip();

    const drawWaveLayer = (yBase, phase, freq, amp, gradColors, strokeTop) => {
      ctx.beginPath();
      ctx.moveTo(-R - 10, R + 10);
      for (let x = -R - 10; x <= R + 10; x += 6) {
        const wy = yBase
          + Math.sin(x * freq + phase) * amp
          + Math.cos(x * freq * 1.7 - phase * 1.3) * (amp * 0.35);
        ctx.lineTo(x, wy);
      }
      ctx.lineTo(R + 10, R + 10);
      ctx.closePath();

      const wg = ctx.createLinearGradient(0, yBase - amp, 0, R);
      wg.addColorStop(0, gradColors[0]);
      wg.addColorStop(0.45, gradColors[1]);
      wg.addColorStop(1, gradColors[2]);
      ctx.fillStyle = wg;
      ctx.fill();

      if (strokeTop) {
        ctx.beginPath();
        for (let x = -R - 10; x <= R + 10; x += 6) {
          const wy = yBase
            + Math.sin(x * freq + phase) * amp
            + Math.cos(x * freq * 1.7 - phase * 1.3) * (amp * 0.35);
          if (x === -R - 10) ctx.moveTo(x, wy);
          else ctx.lineTo(x, wy);
        }
        ctx.strokeStyle = 'rgba(224, 242, 254, 0.78)';
        ctx.lineWidth = 2.4;
        ctx.stroke();
      }
    };

    // Back wave
    drawWaveLayer(waterY + 4, -localT * 4.4 + 1.4, 0.032, waveAmp * 0.8, ['#0EA5E9', '#0284C7', '#1E3A8A'], false);
    // Front luminous wave
    drawWaveLayer(waterY, localT * 5.2, 0.036, waveAmp, ['#67E8F9', '#2589F5', '#153CB8'], fillLevel < 0.98);

    // Rising effervescent bubbles inside water
    for (let i = 0; i < 16; i++) {
      const seedX = (hash1(i * 11.3) * 2 - 1) * (R * 0.72);
      const speed = 26 + hash1(i * 5.7) * 34;
      const cycle = ((localT * speed + hash1(i * 19.1) * 180) % (R * 1.85));
      const by = R - cycle;
      if (by > waterY + 8) {
        const br = 2.4 + hash1(i * 7.9) * 4.8;
        const bx = seedX + Math.sin(localT * 3 + i) * 4;
        ctx.strokeStyle = 'rgba(224, 242, 254, 0.58)';
        ctx.fillStyle = 'rgba(186, 230, 253, 0.14)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(bx, by, br, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = 'rgba(255,255,255,0.75)';
        ctx.beginPath();
        ctx.arc(bx - br * 0.3, by - br * 0.3, br * 0.24, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Impact splash droplets right after each drop lands
    for (let i = 0; i < drops.length; i++) {
      const d = drops[i];
      if (localT >= d.hit && localT < d.hit + 0.32) {
        const sp = invLerp(d.hit, d.hit + 0.32, localT);
        for (const dir of [-1, 0, 1]) {
          const sx = d.x + dir * (16 + sp * 28);
          const sy = waterY - 26 * (4 * sp * (1 - sp)) - (dir === 0 ? 10 : 0);
          ctx.fillStyle = `rgba(186, 230, 253, ${(1 - sp) * 0.9})`;
          ctx.beginPath();
          ctx.arc(sx, sy, 3.2 * (1 - sp * 0.5), 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    // Center Percentage or Checkmark inside water sphere
    if (!isDone) {
      ctx.font = '700 44px -apple-system, BlinkMacSystemFont, "SF Pro Display", "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(4, 16, 48, 0.35)';
      ctx.fillText(pct + '%', 0, 6);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillText(pct + '%', 0, 4);
    } else {
      const pop = easeOutBack(clamp(doneAge / 0.3));
      ctx.save();
      ctx.scale(0.84 + 0.16 * pop, 0.84 + 0.16 * pop);
      drawCheckmarkPath(ctx, 0, 2, 74, clamp(doneAge / 0.28), '#FFFFFF', 9.5);
      ctx.restore();
    }

    ctx.restore();

    // Crystal Glass Sphere Rim & Specular Highlights
    const rimG = ctx.createLinearGradient(-R, -R, R, R);
    rimG.addColorStop(0, 'rgba(186, 230, 253, 0.92)');
    rimG.addColorStop(0.4, 'rgba(96, 165, 250, 0.45)');
    rimG.addColorStop(0.75, 'rgba(56, 189, 248, 0.8)');
    rimG.addColorStop(1, 'rgba(147, 197, 253, 0.95)');
    ctx.strokeStyle = rimG;
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.arc(0, 0, R, 0, Math.PI * 2);
    ctx.stroke();

    // Inner glass reflection arc (top-left)
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.42)';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, 0, R - 8, -2.55, -1.65);
    ctx.stroke();

    // Bottom-right caustic rim reflection
    ctx.strokeStyle = 'rgba(186, 230, 253, 0.36)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, R - 7, 0.38, 1.32);
    ctx.stroke();

    ctx.restore();
  };

  /* ------------------------------------------------------------------------
   * 07 | 积木拼合 (LEGO Brick Assembly)
   * ------------------------------------------------------------------------ */
  function drawLegoBrick(ctx, x, y, size, rot, sx, sy, colors) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.scale(sx, sy);

    const half = size / 2;
    const rad = 11;

    // Slight drop shadow when airborne
    roundRectPath(ctx, -half, -half + 5, size, size, rad);
    ctx.fillStyle = '#1D1924';
    ctx.fill();

    // Main brick body
    roundRectPath(ctx, -half, -half, size, size, rad);
    ctx.fillStyle = colors.body;
    ctx.fill();

    // Bottom bevel shade strip inside brick
    ctx.save();
    roundRectPath(ctx, -half, -half, size, size, rad);
    ctx.clip();
    ctx.fillStyle = colors.shade;
    ctx.fillRect(-half, half - 11, size, 11);
    ctx.fillStyle = colors.hi;
    ctx.fillRect(-half, -half, size, 7);
    ctx.restore();

    // Bold comic outline
    roundRectPath(ctx, -half, -half, size, size, rad);
    ctx.strokeStyle = '#1D1924';
    ctx.lineWidth = 3.8;
    ctx.stroke();

    // 4 raised circular LEGO studs (2x2)
    const offsets = [-size * 0.22, size * 0.22];
    const studR = size * 0.132;
    for (const oy of offsets) {
      for (const ox of offsets) {
        // Stud 3D lower shadow
        ctx.fillStyle = colors.shade;
        ctx.beginPath();
        ctx.arc(ox, oy + 2.8, studR, 0, Math.PI * 2);
        ctx.fill();

        // Stud top face
        ctx.fillStyle = colors.body;
        ctx.beginPath();
        ctx.arc(ox, oy, studR, 0, Math.PI * 2);
        ctx.fill();

        // Stud outline
        ctx.strokeStyle = '#1D1924';
        ctx.lineWidth = 2.6;
        ctx.stroke();

        // Crisp specular highlight arc on stud
        ctx.strokeStyle = colors.hi;
        ctx.lineWidth = 2.2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(ox, oy, studR * 0.62, -2.55, -1.35);
        ctx.stroke();
      }
    }

    ctx.restore();
  }

  function drawStarburstBadge(ctx, x, y, outerR, innerR, points, pop) {
    if (pop <= 0.01) return;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(pop, pop);

    ctx.beginPath();
    const total = points * 2;
    for (let i = 0; i < total; i++) {
      const a = (i / total) * Math.PI * 2 - Math.PI / 2;
      const r = i % 2 === 0 ? outerR : innerR;
      const px = Math.cos(a) * r;
      const py = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();

    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.strokeStyle = '#1D1924';
    ctx.lineWidth = 3.2;
    ctx.lineJoin = 'round';
    ctx.stroke();

    ctx.restore();
  }

  C.renderers['lego-bricks'] = function renderLegoBricks(ctx, w, h, localT, meta, opts) {
    // Cheerful buttercup pastel yellow backdrop
    const bg = ctx.createRadialGradient(w * 0.5, h * 0.42, 0, w * 0.5, h * 0.5, Math.max(w, h) * 0.8);
    bg.addColorStop(0, '#FEF1A2');
    bg.addColorStop(0.65, '#FCE277');
    bg.addColorStop(1, '#FCD54F');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Comic polka-dot background pattern
    const dotStep = opts && opts.compact ? 14 : 24;
    const dotR = opts && opts.compact ? 1.8 : 2.8;
    ctx.fillStyle = 'rgba(225, 174, 34, 0.24)';
    for (let y = dotStep * 0.5; y < h; y += dotStep) {
      const rowOff = (Math.floor(y / dotStep) % 2) * (dotStep * 0.5);
      for (let x = rowOff; x < w + dotStep; x += dotStep) {
        ctx.beginPath();
        ctx.arc(x, y, dotR, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    const { cx, cy, s } = getHeroTransform(w, h, opts);
    ctx.save();
    ctx.translate(cx, cy + 16 * s);
    ctx.scale(s, s);

    const isDone = localT >= meta.loadEnd;
    const doneAge = Math.max(0, localT - meta.loadEnd);

    const trayW = 338;
    const trayH = 124;
    const slotSize = 94;
    const slotGap = 12;

    // Comic hard 2.5D drop shadow under tray
    roundRectPath(ctx, -trayW / 2 + 4, -trayH / 2 + 7, trayW, trayH, 20);
    ctx.fillStyle = '#1D1924';
    ctx.fill();

    // Creamy white comic tray frame
    roundRectPath(ctx, -trayW / 2, -trayH / 2, trayW, trayH, 20);
    ctx.fillStyle = '#FAF7F0';
    ctx.fill();
    ctx.strokeStyle = '#1D1924';
    ctx.lineWidth = 4.6;
    ctx.stroke();

    // 3 Recessed numbered slots
    const slotCenters = [-slotSize - slotGap, 0, slotSize + slotGap];
    for (let i = 0; i < 3; i++) {
      const sx = slotCenters[i] - slotSize / 2;
      const sy = -slotSize / 2;
      roundRectPath(ctx, sx, sy, slotSize, slotSize, 12);
      ctx.fillStyle = '#E4DEC9';
      ctx.fill();
      ctx.strokeStyle = '#2B2734';
      ctx.lineWidth = 2.6;
      ctx.stroke();

      // Recessed number label 1, 2, 3
      ctx.fillStyle = '#A89F8D';
      ctx.font = '800 32px -apple-system, BlinkMacSystemFont, "SF Pro Rounded", "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(i + 1), slotCenters[i], 2);
    }

    // 3 LEGO bricks dropping & snapping in sequence
    const bricks = [
      {
        start: 0.14, snap: 0.56, startX: slotCenters[0] - 28, startRot: -0.28,
        colors: { body: '#FB5C46', shade: '#D63D29', hi: '#FF9888' },
      },
      {
        start: 0.84, snap: 1.26, startX: slotCenters[1] + 18, startRot: 0.24,
        colors: { body: '#8B5CF6', shade: '#6A3AD9', hi: '#C4A6FF' },
      },
      {
        start: 1.54, snap: 1.96, startX: slotCenters[2] + 24, startRot: -0.22,
        colors: { body: '#24D68C', shade: '#12A869', hi: '#7BF2BE' },
      },
    ];

    for (let i = 0; i < bricks.length; i++) {
      const b = bricks[i];
      if (localT < b.start) continue;

      let bx = slotCenters[i];
      let by = 0;
      let rot = 0;
      let bsx = 1;
      let bsy = 1;

      if (localT < b.snap) {
        const p = invLerp(b.start, b.snap, localT);
        const dropP = easeInCubic(p);
        bx = lerp(b.startX, slotCenters[i], easeOutCubic(p));
        by = lerp(-152, 0, dropP);
        rot = lerp(b.startRot, 0, easeOutCubic(p));
        const scalePop = lerp(0.55, 1.0, easeOutBack(clamp(p * 2.2)));
        bsx = scalePop;
        bsy = scalePop;
      } else {
        const dt = localT - b.snap;
        const wob = springDamped(dt, 24, 0.38);
        bsx = 1 + 0.14 * Math.exp(-dt * 10) + wob * 0.05;
        bsy = 1 / bsx;
        by = 3 * Math.exp(-dt * 12);

        // Comic snap impact lines & stars
        if (dt < 0.34) {
          const bp = dt / 0.34;
          const alpha = 1 - bp;
          const rays = [-2.5, -1.9, -1.25, -0.65];
          ctx.save();
          ctx.strokeStyle = `rgba(29, 25, 36, ${alpha * 0.85})`;
          ctx.lineWidth = 2.4;
          ctx.lineCap = 'round';
          for (const a of rays) {
            const r0 = 46 + bp * 10;
            const r1 = r0 + 13 * (1 - bp * 0.5);
            ctx.beginPath();
            ctx.moveTo(slotCenters[i] + Math.cos(a) * r0, -14 + Math.sin(a) * r0);
            ctx.lineTo(slotCenters[i] + Math.cos(a) * r1, -14 + Math.sin(a) * r1);
            ctx.stroke();
          }
          drawFourPointStar(ctx, slotCenters[i] - 26, -56 - bp * 12, 7.5 * alpha, 2.5 * alpha, b.colors.body, alpha);
          drawFourPointStar(ctx, slotCenters[i] + 30, -52 - bp * 14, 6.5 * alpha, 2.2 * alpha, '#1D1924', alpha);
          ctx.restore();
        }
      }

      drawLegoBrick(ctx, bx, by, slotSize, rot, bsx, bsy, b.colors);
    }

    // Completion: Comic jagged starburst checkmark badge popping over center brick
    if (isDone) {
      const pop = easeOutBack(clamp(doneAge / 0.3));
      const bx = 0;
      const by = -68;
      drawStarburstBadge(ctx, bx, by, 44, 29, 13, pop);
      drawCheckmarkPath(ctx, bx, by + 1, 34 * pop, clamp((doneAge - 0.06) / 0.24), '#1D1924', 5.5);

      // Extra festive comic sparks around top
      const spA = clamp(doneAge / 0.25) * (0.75 + 0.25 * Math.sin(doneAge * 8));
      drawFourPointStar(ctx, -64, -76, 6.5, 2, '#FB5C46', spA);
      drawFourPointStar(ctx, 68, -72, 6.5, 2, '#24D68C', spA);
    }

    ctx.restore();
  };

  /* ------------------------------------------------------------------------
   * 08 | 雷达扫描 (Radar Sweep)
   * ------------------------------------------------------------------------ */
  C.renderers['radar-sweep'] = function renderRadarSweep(ctx, w, h, localT, meta, opts) {
    // Deep tactical emerald-black radial backdrop
    const bg = ctx.createRadialGradient(w * 0.5, h * 0.48, 0, w * 0.5, h * 0.5, Math.max(w, h) * 0.8);
    bg.addColorStop(0, '#092F2D');
    bg.addColorStop(0.55, '#041E1E');
    bg.addColorStop(1, '#011213');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Subtle tactical square coordinate grid
    const gridStep = opts && opts.compact ? 16 : 26;
    ctx.strokeStyle = 'rgba(52, 211, 153, 0.055)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = (w % gridStep) / 2; x < w; x += gridStep) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
    }
    for (let y = (h % gridStep) / 2; y < h; y += gridStep) {
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
    }
    ctx.stroke();

    const { cx, cy, s } = getHeroTransform(w, h, opts);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(s, s);

    const isDone = localT >= meta.loadEnd;
    const doneAge = Math.max(0, localT - meta.loadEnd);
    const R = 122;

    // Ambient emerald CRT glow
    drawSoftGlow(ctx, 0, 0, R * 1.45, 'rgba(52, 211, 153, 0.14)', 'rgba(52, 211, 153, 0)', 1);

    // Scope circular background
    const scG = ctx.createRadialGradient(0, 0, 10, 0, 0, R);
    scG.addColorStop(0, 'rgba(10, 52, 46, 0.72)');
    scG.addColorStop(1, 'rgba(3, 24, 24, 0.92)');
    ctx.fillStyle = scG;
    ctx.beginPath();
    ctx.arc(0, 0, R, 0, Math.PI * 2);
    ctx.fill();

    // 4 Concentric range rings
    for (let i = 1; i <= 4; i++) {
      const rr = (R / 4) * i;
      ctx.strokeStyle = i === 4 ? 'rgba(110, 231, 183, 0.65)' : 'rgba(52, 211, 153, 0.22)';
      ctx.lineWidth = i === 4 ? 1.8 : 1;
      ctx.beginPath();
      ctx.arc(0, 0, rr, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Crosshairs + 45-degree radial sector lines
    ctx.strokeStyle = 'rgba(52, 211, 153, 0.16)';
    ctx.lineWidth = 1;
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 4;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * -R, Math.sin(a) * -R);
      ctx.lineTo(Math.cos(a) * R, Math.sin(a) * R);
      ctx.stroke();
    }

    // Outer precision azimuth ticks
    for (let i = 0; i < 60; i++) {
      const a = (i / 60) * Math.PI * 2;
      const major = i % 5 === 0;
      ctx.strokeStyle = major ? 'rgba(110, 231, 183, 0.62)' : 'rgba(52, 211, 153, 0.26)';
      ctx.lineWidth = major ? 1.5 : 1;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * (R + 5), Math.sin(a) * (R + 5));
      ctx.lineTo(Math.cos(a) * (R + (major ? 12 : 9)), Math.sin(a) * (R + (major ? 12 : 9)));
      ctx.stroke();
    }

    // 4 Rotating bright mint outer bracket arcs
    const bracketRot = localT * 0.22;
    ctx.strokeStyle = '#6EE7B7';
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    for (let i = 0; i < 4; i++) {
      const a0 = bracketRot + (i * Math.PI) / 2 - 0.16;
      const a1 = a0 + 0.34;
      ctx.beginPath();
      ctx.arc(0, 0, R + 15, a0, a1);
      ctx.stroke();
    }

    // Rotating sweep beam (fades smoothly on completion)
    const sweepAlpha = isDone ? clamp(1 - doneAge / 0.35) : 1;
    const startAngle = -Math.PI * 0.72;
    const sweepSpeed = 3.1;
    const curAngle = startAngle + localT * sweepSpeed;

    if (sweepAlpha > 0.01) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(0, 0, R - 1, 0, Math.PI * 2);
      ctx.clip();

      const sectorSpan = 1.18;
      const slices = 34;
      for (let i = 0; i < slices; i++) {
        const f0 = i / slices;
        const f1 = (i + 1) / slices;
        const a0 = curAngle - sectorSpan * (1 - f0);
        const a1 = curAngle - sectorSpan * (1 - f1);
        const alpha = Math.pow(f1, 2.1) * 0.56 * sweepAlpha;
        ctx.fillStyle = `rgba(74, 242, 178, ${alpha})`;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, R, a0, a1 + 0.01);
        ctx.closePath();
        ctx.fill();
      }

      // Bright leading sweep ray
      ctx.strokeStyle = `rgba(180, 255, 224, ${0.95 * sweepAlpha})`;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(curAngle) * R, Math.sin(curAngle) * R);
      ctx.stroke();

      // Target blips discovered as sweep beam crosses them
      const blips = [
        { x: -46, y: 18, detectAt: 0.48 },
        { x: -16, y: 46, detectAt: 1.05 },
        { x: 52, y: -32, detectAt: 1.72 },
      ];

      for (const b of blips) {
        if (localT >= b.detectAt) {
          const age = localT - b.detectAt;
          const glow = Math.exp(-age * 0.55) * sweepAlpha;
          // Expanding sonar ping ring
          if (age < 0.85) {
            const rp = age / 0.85;
            ctx.strokeStyle = `rgba(110, 231, 183, ${(1 - rp) * 0.8 * sweepAlpha})`;
            ctx.lineWidth = 1.8;
            ctx.beginPath();
            ctx.arc(b.x, b.y, 6 + easeOutCubic(rp) * 28, 0, Math.PI * 2);
            ctx.stroke();
          }
          drawSoftGlow(ctx, b.x, b.y, 18, `rgba(110, 231, 183, ${0.85 * glow})`, 'rgba(52, 211, 153, 0)', 1);
          ctx.fillStyle = `rgba(220, 255, 240, ${0.4 + 0.6 * glow})`;
          ctx.beginPath();
          ctx.arc(b.x, b.y, 4.6, 0, Math.PI * 2);
          ctx.fill();
        } else {
          // Faint undetected blip echo
          ctx.fillStyle = `rgba(52, 211, 153, ${0.22 * sweepAlpha})`;
          ctx.beginPath();
          ctx.arc(b.x, b.y, 2.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Center radar origin dot
      ctx.fillStyle = `rgba(167, 243, 208, ${0.9 * sweepAlpha})`;
      ctx.beginPath();
      ctx.arc(0, 0, 3.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }

    // Completion: Glowing neon-mint Checkmark + tip sonar ping ring
    if (isDone) {
      const checkP = clamp(doneAge / 0.34);
      const glowPulse = 0.85 + 0.15 * Math.sin(doneAge * 6);

      // Soft neon bloom layer under checkmark
      drawSoftGlow(ctx, 0, 4, 72, `rgba(52, 211, 153, ${0.28 * glowPulse})`, 'rgba(52, 211, 153, 0)', 1);
      drawCheckmarkPath(ctx, 0, 4, 108, checkP, 'rgba(52, 211, 153, 0.36)', 18);
      drawCheckmarkPath(ctx, 0, 4, 108, checkP, '#6EE7B7', 9.5);
      drawCheckmarkPath(ctx, 0, 4, 108, checkP, '#DCFCE7', 3.5);

      // Sonar ping ring at checkmark upper-right tip (matching frame 08b)
      if (doneAge > 0.22) {
        const tp = clamp((doneAge - 0.22) / 0.7);
        const tipX = 108 * 0.46;
        const tipY = 4 - 108 * 0.30;
        ctx.strokeStyle = `rgba(110, 231, 183, ${(1 - tp) * 0.72 + 0.14})`;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(tipX, tipY, 8 + easeOutCubic(tp) * 32, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    ctx.restore();
  };

  /* ------------------------------------------------------------------------
   * 09 | 花瓣绽放 (Petal Bloom)
   * ------------------------------------------------------------------------ */
  const PETAL_COLORS = [
    ['#A78BFA', '#7C6CF6'], // 0 Periwinkle Violet
    ['#D884F8', '#A855F7'], // 1 Orchid Purple
    ['#F472C4', '#EC4899'], // 2 Hot Rose Pink
    ['#FB7185', '#F43F5E'], // 3 Coral Rose
    ['#FCA57A', '#F97316'], // 4 Warm Peach
    ['#FCD36D', '#F59E0B'], // 5 Golden Apricot
    ['#FDE68A', '#EAB308'], // 6 Soft Lemon
    ['#86EFAC', '#34D399'], // 7 Fresh Mint
    ['#5EEAD4', '#10B981'], // 8 Aqua Emerald
    ['#67E8F9', '#06B6D4'], // 9 Sky Cyan
    ['#7DD3FC', '#3B82F6'], // 10 Cornflower Blue
    ['#93A8FD', '#6366F1'], // 11 Soft Indigo
  ];

  function drawGlassPetal(ctx, angle, scale, colors, isGhost) {
    if (scale <= 0.01) return;
    ctx.save();
    ctx.rotate(angle);
    ctx.scale(scale, scale);

    // Lush rounded stained-glass petal extending upward along -Y from center
    const len = 132;
    const wid = 44;
    ctx.beginPath();
    ctx.moveTo(0, -14);
    ctx.bezierCurveTo(-wid, -len * 0.32, -wid * 1.08, -len * 0.86, 0, -len);
    ctx.bezierCurveTo(wid * 1.08, -len * 0.86, wid, -len * 0.32, 0, -14);
    ctx.closePath();

    if (isGhost) {
      const gg = ctx.createLinearGradient(0, -14, 0, -len);
      gg.addColorStop(0, 'rgba(255, 255, 255, 0.58)');
      gg.addColorStop(1, 'rgba(255, 255, 255, 0.24)');
      ctx.fillStyle = gg;
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.58)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    } else {
      const g = ctx.createLinearGradient(-wid * 0.45, -16, wid * 0.35, -len);
      g.addColorStop(0, colors[1]);
      g.addColorStop(0.68, colors[0]);
      g.addColorStop(1, colors[0]);
      ctx.globalAlpha = 0.84;
      ctx.fillStyle = g;
      ctx.fill();

      // Luminous top-tip frosted sheen
      const sheen = ctx.createRadialGradient(0, -len * 0.78, 2, 0, -len * 0.76, wid * 0.9);
      sheen.addColorStop(0, 'rgba(255, 255, 255, 0.45)');
      sheen.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.globalAlpha = 0.7;
      ctx.fillStyle = sheen;
      ctx.fill();

      // Delicate inner glass highlight rib
      ctx.globalAlpha = 0.55;
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(-wid * 0.42, -len * 0.44);
      ctx.quadraticCurveTo(-wid * 0.44, -len * 0.78, -5, -len * 0.92);
      ctx.stroke();

      // Crisp frosted-white outer edge
      ctx.globalAlpha = 0.94;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    ctx.restore();
  }

  C.renderers['petal-bloom'] = function renderPetalBloom(ctx, w, h, localT, meta, opts) {
    // Dreamy pastel blush-cream-lavender atmospheric backdrop
    ctx.fillStyle = '#F6EAF0';
    ctx.fillRect(0, 0, w, h);
    drawSoftGlow(ctx, w * 0.72, h * 0.28, Math.max(w, h) * 0.55, 'rgba(255, 244, 214, 0.78)', 'rgba(255, 244, 214, 0)', 1);
    drawSoftGlow(ctx, w * 0.25, h * 0.72, Math.max(w, h) * 0.52, 'rgba(222, 208, 246, 0.65)', 'rgba(222, 208, 246, 0)', 1);

    // Subtle twinkling pastel white stars
    if (!opts || !opts.compact) {
      for (let i = 0; i < 14; i++) {
        const sx = hash1(i * 6.3 + 4) * w;
        const sy = hash1(i * 11.7 + 9) * h;
        const tw = 0.3 + 0.7 * Math.abs(Math.sin(localT * 2.2 + i * 1.8));
        drawFourPointStar(ctx, sx, sy, 4.8 * tw, 1.3 * tw, '#FFFFFF', 0.82 * tw);
      }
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

    // Gentle whole-flower breathing expansion on completion
    const bloomBreath = isDone ? 1 + 0.045 * Math.sin(clamp(doneAge / 0.5) * Math.PI) : 1;
    const baseRot = -0.32 + (isDone ? doneAge * 0.08 : 0);

    ctx.save();
    ctx.scale(bloomBreath, bloomBreath);

    // Soft pastel halo behind blossom
    drawSoftGlow(ctx, 0, 0, 155, 'rgba(216, 180, 254, 0.22)', 'rgba(216, 180, 254, 0)', 1);

    // 1. Ghosted translucent frosted white petals (always subtly visible)
    for (let i = 0; i < 12; i++) {
      const a = baseRot + (i / 12) * Math.PI * 2;
      drawGlassPetal(ctx, a, 1, null, true);
    }

    // 2. Blooming rainbow translucent petals in clockwise order
    for (let i = 0; i < 12; i++) {
      const a = baseRot + (i / 12) * Math.PI * 2;
      const startP = i / 12.6;
      const pLocal = invLerp(startP, startP + 0.13, prog);
      if (pLocal > 0.001) {
        const sc = easeOutBack(pLocal, 1.35);
        drawGlassPetal(ctx, a, sc, PETAL_COLORS[i], false);
      }
    }

    // Soft drop shadow under center white medallion
    drawSoftGlow(ctx, 0, 6, 52, 'rgba(92, 68, 128, 0.22)', 'rgba(92, 68, 128, 0)', 1);

    // Elevated crisp white center medallion
    const medR = 42;
    const medG = ctx.createRadialGradient(-10, -12, 4, 0, 0, medR);
    medG.addColorStop(0, '#FFFFFF');
    medG.addColorStop(0.8, '#FAF8FC');
    medG.addColorStop(1, '#EBE7F2');
    ctx.fillStyle = medG;
    ctx.beginPath();
    ctx.arc(0, 0, medR, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.95)';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Percentage -> Purple-Indigo Checkmark
    if (!isDone) {
      ctx.fillStyle = '#2A2736';
      ctx.font = '700 26px -apple-system, BlinkMacSystemFont, "SF Pro Display", "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(pct + '%', 0, 1);
    } else {
      const pop = easeOutBack(clamp(doneAge / 0.28));
      ctx.save();
      ctx.scale(0.8 + 0.2 * pop, 0.8 + 0.2 * pop);
      drawCheckmarkPath(ctx, 0, 1, 34, clamp(doneAge / 0.26), '#7C3AED', 4.8);
      ctx.restore();
    }

    // Sparkling stars on petal tips at completion
    if (isDone) {
      const spA = clamp(doneAge / 0.25);
      const stars = [[-126, 2, 7.5], [128, 42, 7], [-56, -126, 6], [96, -86, 6.5]];
      stars.forEach(([sx, sy, sr], idx) => {
        const pulse = 0.72 + 0.28 * Math.sin(doneAge * 7 + idx * 1.5);
        drawFourPointStar(ctx, sx, sy, sr * pulse, sr * 0.25 * pulse, '#FFFFFF', spA);
      });
    }

    ctx.restore();
    ctx.restore();
  };

  /* ------------------------------------------------------------------------
   * 10 | 火箭发射 (Rocket Launch)
   * ------------------------------------------------------------------------ */
  function drawRocketShip(ctx, x, y, scale, litLeds, flamePower, localT) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);

    // Thruster flame plume (under nozzle)
    if (flamePower > 0.05) {
      const flick = 0.88 + 0.16 * Math.sin(localT * 46) + 0.08 * Math.cos(localT * 73);
      const fLen = (34 + 62 * flamePower) * flick;
      const fWid = (16 + 11 * flamePower) * (0.94 + 0.06 * Math.sin(localT * 38));

      drawSoftGlow(ctx, 0, 74 + fLen * 0.35, 36 + 30 * flamePower, 'rgba(255, 136, 48, 0.42)', 'rgba(255, 136, 48, 0)', 1);

      // Outer crimson-orange flame
      ctx.beginPath();
      ctx.moveTo(-fWid, 66);
      ctx.quadraticCurveTo(-fWid * 1.05, 66 + fLen * 0.52, 0, 66 + fLen);
      ctx.quadraticCurveTo(fWid * 1.05, 66 + fLen * 0.52, fWid, 66);
      ctx.closePath();
      const fg1 = ctx.createLinearGradient(0, 64, 0, 66 + fLen);
      fg1.addColorStop(0, '#FF6A2B');
      fg1.addColorStop(0.55, '#F95738');
      fg1.addColorStop(1, 'rgba(239, 68, 68, 0.15)');
      ctx.fillStyle = fg1;
      ctx.fill();

      // Middle golden-yellow flame
      ctx.beginPath();
      ctx.moveTo(-fWid * 0.66, 66);
      ctx.quadraticCurveTo(-fWid * 0.68, 66 + fLen * 0.44, 0, 66 + fLen * 0.72);
      ctx.quadraticCurveTo(fWid * 0.68, 66 + fLen * 0.44, fWid * 0.66, 66);
      ctx.closePath();
      ctx.fillStyle = '#FCD34D';
      ctx.fill();

      // White-hot inner core
      ctx.beginPath();
      ctx.moveTo(-fWid * 0.34, 66);
      ctx.quadraticCurveTo(-fWid * 0.3, 66 + fLen * 0.25, 0, 66 + fLen * 0.42);
      ctx.quadraticCurveTo(fWid * 0.3, 66 + fLen * 0.25, fWid * 0.34, 66);
      ctx.closePath();
      ctx.fillStyle = '#FFFBEB';
      ctx.fill();
    }

    // Left & Right Swept Crimson-Orange Fins
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.scale(side, 1);
      ctx.beginPath();
      ctx.moveTo(31, 6);
      ctx.bezierCurveTo(56, 20, 65, 50, 56, 78);
      ctx.quadraticCurveTo(40, 60, 27, 54);
      ctx.closePath();
      const finG = ctx.createLinearGradient(28, 12, 62, 74);
      finG.addColorStop(0, '#FF7652');
      finG.addColorStop(0.5, '#F04528');
      finG.addColorStop(1, '#B91C1C');
      ctx.fillStyle = finG;
      ctx.fill();
      ctx.restore();
    }

    // Engine Nozzle
    ctx.beginPath();
    ctx.moveTo(-18, 56);
    ctx.lineTo(18, 56);
    ctx.lineTo(14, 68);
    ctx.lineTo(-14, 68);
    ctx.closePath();
    const nozG = ctx.createLinearGradient(-18, 56, 18, 56);
    nozG.addColorStop(0, '#475569');
    nozG.addColorStop(0.45, '#94A3B8');
    nozG.addColorStop(1, '#1E293B');
    ctx.fillStyle = nozG;
    ctx.fill();

    // Main Silver-White Teardrop Fuselage
    const traceBody = () => {
      ctx.beginPath();
      ctx.moveTo(0, -96);
      ctx.bezierCurveTo(32, -64, 42, -14, 34, 42);
      ctx.quadraticCurveTo(28, 60, 18, 60);
      ctx.lineTo(-18, 60);
      ctx.quadraticCurveTo(-28, 60, -34, 42);
      ctx.bezierCurveTo(-42, -14, -32, -64, 0, -96);
      ctx.closePath();
    };

    traceBody();
    const bodyG = ctx.createLinearGradient(-38, -20, 38, 10);
    bodyG.addColorStop(0, '#E2E8F0');
    bodyG.addColorStop(0.28, '#FFFFFF');
    bodyG.addColorStop(0.68, '#E6ECF5');
    bodyG.addColorStop(1, '#94A3B8');
    ctx.fillStyle = bodyG;
    ctx.fill();

    // Clipped Red Nose Cone + Lower Collar Trim
    ctx.save();
    traceBody();
    ctx.clip();

    const noseG = ctx.createLinearGradient(-26, -96, 26, -44);
    noseG.addColorStop(0, '#FF7A56');
    noseG.addColorStop(0.55, '#EE4226');
    noseG.addColorStop(1, '#B91C1C');
    ctx.fillStyle = noseG;
    ctx.beginPath();
    ctx.moveTo(-42, -100);
    ctx.lineTo(42, -100);
    ctx.lineTo(42, -52);
    ctx.quadraticCurveTo(0, -40, -42, -52);
    ctx.closePath();
    ctx.fill();

    // Specular streak on nose cone
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.beginPath();
    ctx.ellipse(-9, -72, 4.5, 16, 0.25, 0, Math.PI * 2);
    ctx.fill();

    // Subtle dark collar strip near nozzle
    ctx.fillStyle = '#475569';
    ctx.fillRect(-36, 52, 72, 10);
    ctx.restore();

    // Circular Porthole Window
    const winY = -12;
    const bezelG = ctx.createLinearGradient(-22, winY - 22, 22, winY + 22);
    bezelG.addColorStop(0, '#F1F5F9');
    bezelG.addColorStop(0.5, '#94A3B8');
    bezelG.addColorStop(1, '#475569');
    ctx.fillStyle = bezelG;
    ctx.beginPath();
    ctx.arc(0, winY, 22, 0, Math.PI * 2);
    ctx.fill();

    const glassG = ctx.createRadialGradient(-5, winY - 6, 2, 0, winY, 17.5);
    glassG.addColorStop(0, '#BAE6FD');
    glassG.addColorStop(0.45, '#3B82F6');
    glassG.addColorStop(1, '#1E3A8A');
    ctx.fillStyle = glassG;
    ctx.beginPath();
    ctx.arc(0, winY, 16.5, 0, Math.PI * 2);
    ctx.fill();

    // Porthole glass glossy highlight
    ctx.fillStyle = 'rgba(255,255,255,0.78)';
    ctx.beginPath();
    ctx.ellipse(-5.5, winY - 6, 5.5, 3.2, -0.55, 0, Math.PI * 2);
    ctx.fill();

    // 3 Tiny Fuselage Status LEDs below porthole
    for (let i = 0; i < 3; i++) {
      const lx = (i - 1) * 10;
      const ly = 26;
      const lit = i < litLeds;
      ctx.fillStyle = lit ? '#10B981' : '#94A3B8';
      ctx.beginPath();
      ctx.arc(lx, ly, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  function drawSmokeCloud(ctx, x, y, r, alpha) {
    if (alpha <= 0.01 || r <= 1) return;
    ctx.save();
    ctx.globalAlpha = clamp(alpha);
    const g = ctx.createRadialGradient(x - r * 0.25, y - r * 0.28, r * 0.1, x, y, r);
    g.addColorStop(0, '#FFF8E6');
    g.addColorStop(0.58, '#F8D4A4');
    g.addColorStop(1, '#DDA26B');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  C.renderers['rocket-launch'] = function renderRocketLaunch(ctx, w, h, localT, meta, opts) {
    // Deep starry space indigo backdrop
    const bg = ctx.createRadialGradient(w * 0.5, h * 0.45, 0, w * 0.5, h * 0.5, Math.max(w, h) * 0.82);
    bg.addColorStop(0, '#16204C');
    bg.addColorStop(0.55, '#0C1232');
    bg.addColorStop(1, '#05081B');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    const isDone = localT >= meta.loadEnd;
    const doneAge = Math.max(0, localT - meta.loadEnd);
    const launchP = isDone ? easeInCubic(clamp(doneAge / 0.88)) : 0;

    // Starfield (stretches into downward speed streaks during liftoff!)
    const starCount = opts && opts.compact ? 28 : 65;
    for (let i = 0; i < starCount; i++) {
      const sx = hash1(i * 5.3 + 1) * w;
      const baseY = hash1(i * 11.1 + 7) * h;
      const speedY = launchP * (120 + hash1(i * 17.3) * 240);
      const sy = (baseY + speedY) % h;
      const r = 0.8 + hash1(i * 23.9) * 1.4;
      const tw = 0.45 + 0.55 * Math.sin(localT * 3 + i * 2.1);

      if (launchP > 0.08) {
        const streak = launchP * (14 + r * 14);
        ctx.strokeStyle = `rgba(220, 232, 255, ${0.45 * tw})`;
        ctx.lineWidth = r * 0.9;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx, sy - streak);
        ctx.stroke();
      } else {
        ctx.fillStyle = `rgba(226, 236, 255, ${0.55 * tw})`;
        ctx.beginPath();
        ctx.arc(sx, sy, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    const { cx, cy, s } = getHeroTransform(w, h, opts);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(s, s);

    // 3-Stage ignition milestones
    const seg1 = smoothstep(0.32, 0.56, localT);
    const seg2 = smoothstep(1.06, 1.30, localT);
    const seg3 = smoothstep(1.86, 2.12, localT);
    const litLeds = (seg1 > 0.5 ? 1 : 0) + (seg2 > 0.5 ? 1 : 0) + (seg3 > 0.5 ? 1 : 0);

    // Pre-ignition rumble -> liftoff ascent
    const rumbleAmp = isDone ? 1.5 * (1 - launchP) : (seg1 * 1.2 + seg2 * 1.8 + seg3 * 2.8);
    const rx = Math.sin(localT * 62) * rumbleAmp;
    const ryPre = Math.cos(localT * 54) * rumbleAmp * 0.6;
    const liftY = -launchP * 320;
    const rocketY = -24 + ryPre + liftY;
    const flamePower = clamp(0.18 + seg1 * 0.22 + seg2 * 0.25 + seg3 * 0.35 + (isDone ? 0.55 : 0), 0, 1.5);

    // Volumetric cartoon smoke clouds billowing organically on ignition 3 & liftoff
    if (localT >= 1.98) {
      const smokeAge = localT - 1.98;
      const smokeFade = 1 - smoothstep(0.95, 1.45, smokeAge);
      const puffs = [
        { dx: -10, dy: 80, vx: -58, vy: -8, maxR: 38, delay: 0.04 },
        { dx: 12, dy: 78, vx: 56, vy: -12, maxR: 40, delay: 0.05 },
        { dx: 0, dy: 74, vx: -4, vy: -18, maxR: 36, delay: 0.0 },
        { dx: -30, dy: 86, vx: -86, vy: 6, maxR: 30, delay: 0.09 },
        { dx: 34, dy: 88, vx: 82, vy: 2, maxR: 32, delay: 0.08 },
        { dx: -48, dy: 76, vx: -108, vy: -10, maxR: 24, delay: 0.14 },
        { dx: 52, dy: 74, vx: 102, vy: -14, maxR: 25, delay: 0.13 },
        { dx: -18, dy: 88, vx: -34, vy: 12, maxR: 28, delay: 0.06 },
        { dx: 22, dy: 88, vx: 38, vy: 10, maxR: 28, delay: 0.07 },
        { dx: 4, dy: 90, vx: 6, vy: 14, maxR: 30, delay: 0.03 },
      ];
      for (const p of puffs) {
        const pt = Math.max(0, smokeAge - p.delay);
        if (pt <= 0) continue;
        const grow = easeOutCubic(clamp(pt / 0.42));
        const px = p.dx + p.vx * easeOutCubic(clamp(pt / 0.85));
        const py = p.dy + p.vy * grow;
        drawSmokeCloud(ctx, px, py, p.maxR * grow, smokeFade * 0.96);
      }
    }

    // Draw Rocket (smoothly fades at top if launched off-screen in compact mode)
    const rocketAlpha = isDone ? 1 - smoothstep(0.72, 0.98, launchP) : 1;
    if (rocketAlpha > 0.01) {
      ctx.save();
      ctx.globalAlpha = rocketAlpha;
      drawRocketShip(ctx, rx, rocketY, 1, litLeds, flamePower, localT);
      ctx.restore();
    }

    // 3-Segment Ignition Bar beneath rocket
    const barY = 114;
    const segW = 62;
    const segH = 14;
    const segGap = 11;
    const segColors = ['#F95738', '#FBBF24', '#34D399'];
    const segVals = [seg1, seg2, seg3];

    for (let i = 0; i < 3; i++) {
      const bx = (i - 1) * (segW + segGap) - segW / 2;
      // Dark slot background
      roundRectPath(ctx, bx, barY - segH / 2, segW, segH, segH / 2);
      ctx.fillStyle = '#131936';
      ctx.fill();

      // Colored fill
      if (segVals[i] > 0.01) {
        ctx.save();
        roundRectPath(ctx, bx + 1.5, barY - segH / 2 + 1.5, segW - 3, segH - 3, (segH - 3) / 2);
        ctx.clip();
        ctx.fillStyle = segColors[i];
        ctx.fillRect(bx, barY - segH / 2, segW * segVals[i], segH);
        // Gloss top strip
        ctx.fillStyle = 'rgba(255,255,255,0.28)';
        ctx.fillRect(bx, barY - segH / 2 + 1.5, segW * segVals[i], 3.5);
        ctx.restore();
      }

      // Crisp border
      roundRectPath(ctx, bx, barY - segH / 2, segW, segH, segH / 2);
      ctx.strokeStyle = segVals[i] > 0.5 ? 'rgba(255,255,255,0.52)' : 'rgba(130, 148, 200, 0.42)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    ctx.restore();
  };
})(typeof window !== 'undefined' ? window : globalThis);
