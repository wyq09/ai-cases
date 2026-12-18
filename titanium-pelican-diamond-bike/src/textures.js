// Procedural HDR-like studio PMREM environment maps and micro-machined metal/runway textures.

function createSeededRandom(seed) {
  let s = seed >>> 0;
  return function next() {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function buildStudioEnvironment(renderer, theme) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(theme.bgBottom).multiplyScalar(0.35);

  const addPanel = (pos, size, colorHex, intensity, lookAtOrigin = true) => {
    const mat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(colorHex).multiplyScalar(intensity),
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(size[0], size[1]), mat);
    mesh.position.set(pos[0], pos[1], pos[2]);
    if (lookAtOrigin) mesh.lookAt(0, 0, 0);
    envScene.add(mesh);
    return mesh;
  };

  // High-contrast jewelry photography softboxes for crisp dark-vs-bright metallic contrast
  addPanel([0, 12, 0], [16, 2.4], 0xffffff, 5.2);
  addPanel([0, 10, 9], [14, 1.2], theme.keyColor, 6.4);
  addPanel([0, 10, -9], [14, 1.2], theme.rimColor, 5.2);
  addPanel([14, 4, 6], [2.4, 7.5], 0xfff2c6, 7.2);
  addPanel([-14, 5, 5], [2.4, 8.0], theme.rimColor, 5.6);
  addPanel([-12, 4, -9], [5, 2.6], theme.accentColor, 4.4);
  addPanel([11, 3, -10], [5, 2.0], theme.fillColor, 4.2);

  // Horizon bright band (sharp thin line gives liquid-gold reflections along curves!)
  const horizonGeo = new THREE.CylinderGeometry(20, 20, 0.45, 48, 1, true);
  const horizonMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(theme.ringColorA).multiplyScalar(2.4),
    side: THREE.BackSide,
  });
  const horizonBand = new THREE.Mesh(horizonGeo, horizonMat);
  horizonBand.position.y = 0.85;
  envScene.add(horizonBand);

  // Thin secondary prism accent strips
  const stripColors = [0xff4fd8, 0x45f0ff, 0xffe46b, 0x7eff9a, 0x8ea0ff, 0xff8a3d];
  for (let i = 0; i < 12; i++) {
    const angle = (i / 12) * Math.PI * 2;
    const elev = 2.0 + (i % 3) * 3.0;
    const r = 14.0;
    addPanel(
      [Math.cos(angle) * r, elev, Math.sin(angle) * r],
      [i % 2 === 0 ? 0.42 : 1.4, i % 2 === 0 ? 4.8 : 0.45],
      stripColors[i % stripColors.length],
      4.5 + (i % 3) * 1.4
    );
  }

  // Intense pinpoint sparkle lamps for discrete diamond scintillation flashes
  const rng = createSeededRandom(20261219);
  for (let i = 0; i < 20; i++) {
    const theta = rng() * Math.PI * 2;
    const phi = rng() * Math.PI * 0.58;
    const r = 15.5;
    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.18 + rng() * 0.14, 10, 10),
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(stripColors[i % stripColors.length]).lerp(new THREE.Color(0xffffff), 0.72).multiplyScalar(11.0),
      })
    );
    bulb.position.set(
      Math.sin(phi) * Math.cos(theta) * r,
      Math.cos(phi) * r + 1.4,
      Math.sin(phi) * Math.sin(theta) * r
    );
    envScene.add(bulb);
  }

  // Subtle dark floor card with gold bounce grid
  const floorCard = new THREE.Mesh(
    new THREE.PlaneGeometry(36, 36),
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(theme.bgHorizon).multiplyScalar(0.55),
      side: THREE.DoubleSide,
    })
  );
  floorCard.rotation.x = Math.PI / 2;
  floorCard.position.y = -4;
  envScene.add(floorCard);

  const rt = pmrem.fromScene(envScene, 0.015);
  pmrem.dispose();
  envScene.traverse((obj) => {
    if (obj.geometry) obj.geometry.dispose();
    if (obj.material) obj.material.dispose();
  });
  return rt;
}

function createBrushedTitaniumMaps() {
  const size = 512;
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d');

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d');

  const rng = createSeededRandom(4242);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#242424';
  rCtx.fillRect(0, 0, size, size);

  // Fine directional brushed streaks
  for (let y = 0; y < size; y++) {
    const tone = Math.floor(110 + (rng() - 0.5) * 34);
    bCtx.fillStyle = `rgb(${tone},${tone},${tone})`;
    bCtx.fillRect(0, y, size, 1);

    const rTone = Math.floor(24 + rng() * 32);
    rCtx.fillStyle = `rgb(${rTone},${rTone},${rTone})`;
    rCtx.fillRect(0, y, size, 1);
  }

  // Hand-hammered luxury micro-facets
  for (let i = 0; i < 480; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const rad = 6 + rng() * 18;
    const g = bCtx.createRadialGradient(x, y, 0, x, y, rad);
    const bright = rng() > 0.5 ? 168 : 88;
    g.addColorStop(0, `rgba(${bright},${bright},${bright},0.16)`);
    g.addColorStop(1, 'rgba(128,128,128,0)');
    bCtx.fillStyle = g;
    bCtx.beginPath();
    bCtx.arc(x, y, rad, 0, Math.PI * 2);
    bCtx.fill();
  }

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(3, 3);

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(3, 3);

  return { bumpMap, roughnessMap };
}

function createFeatherScaleMaps() {
  const size = 512;
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const ctx = bumpCanvas.getContext('2d');

  ctx.fillStyle = '#555';
  ctx.fillRect(0, 0, size, size);

  // Scalloped machined titanium feather grain
  const rows = 8;
  const cols = 6;
  const cellW = size / cols;
  const cellH = size / rows;

  for (let r = -1; r <= rows; r++) {
    const offsetX = (r % 2) * (cellW * 0.5);
    for (let c = -1; c <= cols; c++) {
      const cx = c * cellW + offsetX + cellW * 0.5;
      const cy = r * cellH + cellH * 0.5;

      const grad = ctx.createRadialGradient(cx, cy - cellH * 0.15, 2, cx, cy, cellW * 0.72);
      grad.addColorStop(0, '#f2f2f2');
      grad.addColorStop(0.7, '#9e9e9e');
      grad.addColorStop(1, '#323232');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(cx, cy, cellW * 0.56, cellH * 0.66, 0, 0, Math.PI * 2);
      ctx.fill();

      // Central rachis ridge
      ctx.strokeStyle = 'rgba(255,255,255,0.65)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(cx, cy - cellH * 0.45);
      ctx.lineTo(cx, cy + cellH * 0.48);
      ctx.stroke();

      // Micro barbs
      ctx.strokeStyle = 'rgba(235,235,235,0.32)';
      ctx.lineWidth = 1;
      for (let b = -4; b <= 4; b++) {
        const by = cy + b * 6.5;
        ctx.beginPath();
        ctx.moveTo(cx, by);
        ctx.lineTo(cx - cellW * 0.36, by + 10);
        ctx.moveTo(cx, by);
        ctx.lineTo(cx + cellW * 0.36, by + 10);
        ctx.stroke();
      }
    }
  }

  const tex = new THREE.CanvasTexture(bumpCanvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2.4, 2.2);
  return tex;
}

function createRunwayTexture() {
  const w = 1024;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  // Deep obsidian polished stone base
  ctx.fillStyle = '#08070d';
  ctx.fillRect(0, 0, w, h);

  // Subtle metallic grid lines for exact zero-slip visual proof
  ctx.strokeStyle = 'rgba(255, 224, 150, 0.14)';
  ctx.lineWidth = 2;
  const stepX = w / 8;
  for (let x = 0; x <= w; x += stepX) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }

  // Alternating polished/satin diamond chevron bands
  ctx.strokeStyle = 'rgba(245, 201, 94, 0.28)';
  ctx.lineWidth = 3;
  for (let x = -h; x < w + h; x += stepX) {
    ctx.beginPath();
    ctx.moveTo(x, h * 0.5);
    ctx.lineTo(x - 68, h * 0.12);
    ctx.moveTo(x, h * 0.5);
    ctx.lineTo(x - 68, h * 0.88);
    ctx.stroke();
  }

  // Center laser rail & tick marks (1 tick = 0.5m)
  ctx.fillStyle = 'rgba(255, 232, 165, 0.85)';
  ctx.fillRect(0, h * 0.5 - 3, w, 6);
  for (let i = 0; i < 16; i++) {
    const x = (i / 16) * w;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 244, 200, 0.92)' : 'rgba(110, 235, 255, 0.72)';
    ctx.fillRect(x, h * 0.5 - 14, i % 4 === 0 ? 5 : 2.5, 28);
  }

  // Outer runway gold curbs
  ctx.fillStyle = 'rgba(255, 210, 100, 0.95)';
  ctx.fillRect(0, 14, w, 12);
  ctx.fillRect(0, h - 26, w, 12);

  // Subtle mirror grain
  const rng = createSeededRandom(9981);
  for (let i = 0; i < 320; i++) {
    const x = rng() * w;
    const y = rng() * h;
    ctx.fillStyle = `rgba(255,255,255,${0.015 + rng() * 0.025})`;
    ctx.fillRect(x, y, 20 + rng() * 140, 1.5);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createStarSpriteTexture() {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const cx = size * 0.5;

  const glow = ctx.createRadialGradient(cx, cx, 0, cx, cx, cx);
  glow.addColorStop(0, 'rgba(255,255,255,1)');
  glow.addColorStop(0.14, 'rgba(255,250,220,0.92)');
  glow.addColorStop(0.45, 'rgba(160,228,255,0.22)');
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, size, size);

  // Razor-sharp 4-point star flare
  const drawRay = (angle, len, width) => {
    ctx.save();
    ctx.translate(cx, cx);
    ctx.rotate(angle);
    const rg = ctx.createLinearGradient(-len, 0, len, 0);
    rg.addColorStop(0, 'rgba(255,255,255,0)');
    rg.addColorStop(0.5, 'rgba(255,255,255,0.95)');
    rg.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = rg;
    ctx.fillRect(-len, -width * 0.5, len * 2, width);
    ctx.restore();
  };

  drawRay(0, cx * 0.96, 3.2);
  drawRay(Math.PI * 0.5, cx * 0.96, 3.2);
  drawRay(Math.PI * 0.25, cx * 0.62, 1.8);
  drawRay(-Math.PI * 0.25, cx * 0.62, 1.8);

  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

window.PELICAN_TEXTURES = {
  buildStudioEnvironment,
  createBrushedTitaniumMaps,
  createFeatherScaleMaps,
  createRunwayTexture,
  createStarSpriteTexture,
};
