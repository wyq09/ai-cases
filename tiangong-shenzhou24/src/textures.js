// 程序化贴图（Canvas 生成，零外部资源）
import * as THREE from 'three';
import { makeNoise2D, rng, clamp, TAU } from './util.js';

const FONT = '"PingFang SC","Hiragino Sans GB","Microsoft YaHei","Noto Sans CJK SC","Source Han Sans SC",sans-serif';

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}
function tex(c, { srgb = true, repeat = false, aniso = 8 } = {}) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
  t.anisotropy = aniso;
  t.needsUpdate = true;
  return t;
}

// 五星红旗
export function drawFlag(ctx, x, y, w) {
  const h = (w * 2) / 3;
  ctx.save();
  ctx.fillStyle = '#de2910';
  ctx.fillRect(x, y, w, h);
  const star = (cx, cy, r, rot) => {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = rot + (i * Math.PI) / 5;
      const rr = i % 2 === 0 ? r : r * 0.382;
      const px = cx + Math.sin(a) * rr, py = cy - Math.cos(a) * rr;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
  };
  ctx.fillStyle = '#ffde00';
  const u = w / 30;
  star(x + 5 * u, y + 5 * u, 3 * u, 0);
  const small = [[10, 2], [12, 4], [12, 7], [10, 9]];
  for (const [sx, sy] of small) {
    const cx = x + sx * u, cy = y + sy * u;
    const ang = Math.atan2(5 * u - (cy - y), 5 * u - (cx - x));
    star(cx, cy, 1 * u, ang);
  }
  ctx.restore();
}

// 在圆柱展开图上按物理尺寸绘制文字（u 环绕，v 沿轴向，v=1 为顶部）
function labelOnCyl(ctx, W, H, C, L, text, u, v, hM, { color = '#1b4f9c', vertical = true, weight = 'bold', spacing = 1.18 } = {}) {
  const sx = W / C, sy = H / L; // 像素/米
  ctx.save();
  ctx.translate(u * W, (1 - v) * H);
  ctx.scale(sx / 100, sy / 100);
  ctx.scale(1, -1);
  ctx.font = `${weight} 100px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  if (vertical) {
    const n = text.length;
    const y0 = ((n - 1) * hM * spacing) / 2;
    for (let i = 0; i < n; i++) ctx.fillText(text[i], 0, -(y0 - i * hM * spacing));
  } else {
    ctx.fillText(text, 0, 0);
  }
  ctx.restore();
}

function panelLines(ctx, W, H, C, L, { rings = 6, seams = 8, color = 'rgba(0,0,0,0.10)' } = {}) {
  const sx = W / C, sy = H / L;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(1, 0.02 * sy);
  for (let i = 1; i < rings; i++) {
    const y = (i / rings) * H;
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
  }
  ctx.lineWidth = Math.max(1, 0.02 * sx);
  for (let i = 0; i < seams; i++) {
    const x = (i / seams) * W;
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke();
  }
  ctx.restore();
}

function grime(ctx, W, H, seed, amount = 0.06) {
  const n = makeNoise2D(seed);
  const img = ctx.getImageData(0, 0, W, H);
  const d = img.data;
  for (let y = 0; y < H; y += 1) {
    for (let x = 0; x < W; x += 1) {
      const v = 1 + n.fbm((x / W) * 24, (y / H) * 24 * (H / W), 4) * amount;
      const i = (y * W + x) * 4;
      d[i] = clamp(d[i] * v, 0, 255); d[i + 1] = clamp(d[i + 1] * v, 0, 255); d[i + 2] = clamp(d[i + 2] * v, 0, 255);
    }
  }
  ctx.putImageData(img, 0, 0);
}

// ---------- 火箭 / 舱体蒙皮 ----------
export function rocketStageTexture({ C, L, seed = 1, bands = [], marks = [] }) {
  const W = 1024, H = Math.min(4096, Math.max(512, Math.round((1024 * L) / C / 64) * 64));
  const c = canvas(W, H), ctx = c.getContext('2d');
  ctx.fillStyle = '#f1f1ee';
  ctx.fillRect(0, 0, W, H);
  panelLines(ctx, W, H, C, L, { rings: Math.max(2, Math.round(L / 4)), seams: 6 });
  for (const b of bands) {
    ctx.fillStyle = b.color;
    const y0 = (1 - b.v1) * H, y1 = (1 - b.v0) * H;
    if (b.checker) {
      const cols = b.cols || 16, cw = W / cols;
      for (let i = 0; i < cols; i++) {
        ctx.fillStyle = i % 2 ? '#16171a' : '#f1f1ee';
        ctx.fillRect(i * cw, y0, cw, y1 - y0);
      }
    } else ctx.fillRect(0, y0, W, y1 - y0);
  }
  for (const m of marks) {
    if (m.type === 'flag') {
      const sx = W / C, sy = H / L;
      ctx.save();
      ctx.translate(m.u * W, (1 - m.v) * H);
      ctx.scale(sx, sy);
      drawFlag(ctx, -m.w / 2, -m.w / 3, m.w);
      ctx.restore();
    } else if (m.type === 'text') {
      labelOnCyl(ctx, W, H, C, L, m.text, m.u, m.v, m.h, { color: m.color, vertical: m.vertical !== false, weight: m.weight, spacing: m.spacing });
    } else if (m.type === 'patch') {
      // 圆形任务徽标
      const sx = W / C, sy = H / L;
      ctx.save();
      ctx.translate(m.u * W, (1 - m.v) * H);
      ctx.scale(sx, sy);
      ctx.beginPath(); ctx.arc(0, 0, m.r, 0, TAU);
      ctx.fillStyle = '#0d2b6b'; ctx.fill();
      ctx.lineWidth = m.r * 0.12; ctx.strokeStyle = '#d8b45a'; ctx.stroke();
      ctx.beginPath(); ctx.arc(0, 0, m.r * 0.62, 0, TAU);
      ctx.fillStyle = '#f4f4f0'; ctx.fill();
      ctx.restore();
      labelOnCyl(ctx, W, H, C, L, m.text || '神舟', m.u, m.v, m.r * 0.42, { color: '#0d2b6b', vertical: false });
    }
  }
  grime(ctx, W, H, seed, 0.05);
  return tex(c);
}

export function moduleTexture({ C, L, seed = 3, base = '#e9e9e4', marks = [], rings, seams = 8, rails = true }) {
  const W = 1024, H = Math.min(4096, Math.max(512, Math.round((1024 * L) / C / 64) * 64));
  const c = canvas(W, H), ctx = c.getContext('2d');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, W, H);
  panelLines(ctx, W, H, C, L, { rings: rings ?? Math.max(2, Math.round(L / 2.2)), seams, color: 'rgba(0,0,0,0.13)' });
  // 黄色扶手
  if (rails) {
    const sx = W / C, sy = H / L;
    ctx.strokeStyle = '#c9a227';
    ctx.lineWidth = Math.max(2, 0.05 * sy);
    for (let i = 0; i < seams; i++) {
      const x = ((i + 0.5) / seams) * W;
      for (let k = 0; k < Math.floor(L / 3); k++) {
        const y = ((k + 0.3) / Math.floor(L / 3)) * H;
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y + 1.2 * sy); ctx.stroke();
      }
    }
  }
  for (const m of marks) {
    if (m.type === 'flag') {
      const sx = W / C, sy = H / L;
      ctx.save(); ctx.translate(m.u * W, (1 - m.v) * H); ctx.scale(sx, sy);
      drawFlag(ctx, -m.w / 2, -m.w / 3, m.w);
      ctx.restore();
    } else if (m.type === 'text') {
      labelOnCyl(ctx, W, H, C, L, m.text, m.u, m.v, m.h, { color: m.color || '#b3261e', vertical: m.vertical !== false, weight: m.weight, spacing: m.spacing });
    } else if (m.type === 'band') {
      ctx.fillStyle = m.color;
      ctx.fillRect(0, (1 - m.v1) * H, W, (m.v1 - m.v0) * H);
    }
  }
  grime(ctx, W, H, seed, 0.045);
  return tex(c);
}

// 太阳电池片
export function solarTexture(seed = 5) {
  const W = 512, H = 1024;
  const c = canvas(W, H), ctx = c.getContext('2d');
  ctx.fillStyle = '#101c44';
  ctx.fillRect(0, 0, W, H);
  const cols = 8, rows = 16;
  const r = rng(seed);
  for (let i = 0; i < cols; i++) {
    for (let j = 0; j < rows; j++) {
      const x = (i / cols) * W + 2, y = (j / rows) * H + 2;
      const w = W / cols - 4, h = H / rows - 4;
      const g = ctx.createLinearGradient(x, y, x + w, y + h);
      const b = 56 + r() * 40;
      g.addColorStop(0, `rgb(${b * 0.35},${b * 0.55},${b * 1.9})`);
      g.addColorStop(1, `rgb(${b * 0.2},${b * 0.35},${b * 1.2})`);
      ctx.fillStyle = g;
      ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = 'rgba(190,205,235,0.35)';
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(x + w / 2, y); ctx.lineTo(x + w / 2, y + h); ctx.stroke();
    }
  }
  ctx.strokeStyle = 'rgba(215,220,230,0.55)';
  ctx.lineWidth = 3;
  for (let i = 0; i <= cols; i++) { ctx.beginPath(); ctx.moveTo((i / cols) * W, 0); ctx.lineTo((i / cols) * W, H); ctx.stroke(); }
  for (let j = 0; j <= rows; j++) { ctx.beginPath(); ctx.moveTo(0, (j / rows) * H); ctx.lineTo(W, (j / rows) * H); ctx.stroke(); }
  return tex(c);
}

// 多层隔热膜（MLI）法线贴图：褶皱感
export function foilNormalTexture(seed = 9, size = 512) {
  const n = makeNoise2D(seed);
  const h = new Float32Array(size * size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = (x / size) * 14, v = (y / size) * 14;
    // 周期性采样（用 4 维环面近似：这里用整数倍频保证可平铺）
    const a = n.fbm(u, v, 5);
    const b = n.fbm(u + 14, v, 5), cc = n.fbm(u, v + 14, 5), d = n.fbm(u + 14, v + 14, 5);
    const fx = x / size, fy = y / size;
    const val = (a * (1 - fx) + b * fx) * (1 - fy) + (cc * (1 - fx) + d * fx) * fy;
    const ridge = Math.abs(n.fbm(u * 2.3, v * 2.3, 3));
    h[y * size + x] = val * 0.6 + ridge * 0.9;
  }
  const c = canvas(size, size), ctx = c.getContext('2d');
  const img = ctx.createImageData(size, size), d = img.data;
  const k = 3.2;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const xm = (x + size - 1) % size, xp = (x + 1) % size, ym = (y + size - 1) % size, yp = (y + 1) % size;
    const dx = (h[y * size + xp] - h[y * size + xm]) * k, dy = (h[yp * size + x] - h[ym * size + x]) * k;
    const l = Math.hypot(dx, dy, 1);
    const i = (y * size + x) * 4;
    d[i] = (-dx / l * 0.5 + 0.5) * 255; d[i + 1] = (-dy / l * 0.5 + 0.5) * 255; d[i + 2] = (1 / l * 0.5 + 0.5) * 255; d[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return tex(c, { srgb: false, repeat: true });
}

// 戈壁地表细节（可平铺，用作凹凸）
export function desertDetailTexture(seed = 21, size = 512) {
  const n = makeNoise2D(seed);
  const c = canvas(size, size), ctx = c.getContext('2d');
  const img = ctx.createImageData(size, size), d = img.data;
  const S = 8;
  const tile = (x, y) => {
    const u = (x / size) * S, v = (y / size) * S;
    const a = n.fbm(u, v, 5), b = n.fbm(u + S, v, 5), cc = n.fbm(u, v + S, 5), dd = n.fbm(u + S, v + S, 5);
    const fx = x / size, fy = y / size;
    return (a * (1 - fx) + b * fx) * (1 - fy) + (cc * (1 - fx) + dd * fx) * fy;
  };
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const v = clamp(128 + tile(x, y) * 95, 0, 255);
    const i = (y * size + x) * 4;
    d[i] = d[i + 1] = d[i + 2] = v; d[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return tex(c, { srgb: false, repeat: true, aniso: 4 });
}

// 发射场区地表图（覆盖 pad 周围 SPAN 米）
export function siteMapTexture({ span = 4096, base = [176, 150, 112], seed = 33, layout = null }) {
  const S = 2048;
  const c = canvas(S, S), ctx = c.getContext('2d');
  const n = makeNoise2D(seed);
  const img = ctx.createImageData(S, S), d = img.data;
  const m2p = S / span;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const u = (x / S) * 26, v = (y / S) * 26;
    const a = n.fbm(u, v, 6);
    const b = n.fbm(u * 3.1 + 40, v * 3.1 + 17, 4);
    // 雅丹/风蚀垄：沿主导风向的条带
    const streak = n.fbm(u * 0.7 + v * 0.25, v * 6.0, 4);
    let k = 1 + a * 0.07 + b * 0.045 + streak * 0.055;
    const i = (y * S + x) * 4;
    d[i] = clamp(base[0] * k, 0, 255);
    d[i + 1] = clamp(base[1] * k, 0, 255);
    d[i + 2] = clamp(base[2] * k * (1 - a * 0.05), 0, 255);
    d[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  // 局部坐标：x 向东，z 向南；画布 x→东，y→南
  const P = (x, z) => [(x / span + 0.5) * S, (z / span + 0.5) * S];
  const rect = (x, z, w, h, color, rot = 0) => {
    const [px, py] = P(x, z);
    ctx.save(); ctx.translate(px, py); ctx.rotate(rot);
    ctx.fillStyle = color; ctx.fillRect((-w / 2) * m2p, (-h / 2) * m2p, w * m2p, h * m2p);
    ctx.restore();
  };
  const road = (pts, w, color) => {
    ctx.save();
    ctx.strokeStyle = color; ctx.lineWidth = w * m2p; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.beginPath();
    pts.forEach(([x, z], i) => { const [px, py] = P(x, z); if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py); });
    ctx.stroke(); ctx.restore();
  };
  // 场坪与道路
  rect(0, 0, 620, 520, 'rgba(150,146,138,0.92)');
  rect(0, 0, 560, 460, 'rgba(168,164,156,0.95)');
  rect(0, 0, 120, 60, 'rgba(120,118,112,0.95)');
  road([[-300, 0], [-900, -40], [-1500, -300], [-1650, -700]], 14, 'rgba(92,90,86,0.9)');
  road([[300, 0], [800, 60], [1300, 40], [1700, -200]], 10, 'rgba(92,90,86,0.9)');
  road([[0, -250], [40, -900], [-100, -1500]], 10, 'rgba(92,90,86,0.9)');
  road([[-1500, -300], [-1900, 200], [-1800, 900]], 9, 'rgba(92,90,86,0.85)');
  if (layout) for (const b of layout) rect(b.x, b.z, b.w, b.d, b.color || 'rgba(96,94,90,0.95)', b.rot || 0);
  return tex(c, { aniso: 16 });
}

// 粒子用烟团
export function puffTexture(seed = 41, size = 256) {
  const n = makeNoise2D(seed);
  const c = canvas(size, size), ctx = c.getContext('2d');
  const img = ctx.createImageData(size, size), d = img.data;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = (x / size) * 2 - 1, v = (y / size) * 2 - 1;
    const r = Math.hypot(u, v);
    const nn = n.fbm(u * 2.6 + 9, v * 2.6 + 4, 5) * 0.5 + 0.5;
    let a = clamp(1 - r, 0, 1);
    a = Math.pow(a, 1.25) * (0.45 + 0.9 * nn);
    a = clamp(a * 1.25 - 0.08, 0, 1);
    const i = (y * size + x) * 4;
    const shade = 200 + nn * 55;
    d[i] = d[i + 1] = d[i + 2] = shade; d[i + 3] = a * 255;
  }
  ctx.putImageData(img, 0, 0);
  const t = tex(c, { srgb: true, aniso: 1 });
  return t;
}

// 镜头光晕元素
export function flareTexture(kind = 'glow', size = 256) {
  const c = canvas(size, size), ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  if (kind === 'glow') {
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.12, 'rgba(255,250,235,0.75)');
    g.addColorStop(0.35, 'rgba(255,235,200,0.22)'); g.addColorStop(1, 'rgba(255,220,180,0)');
  } else if (kind === 'ring') {
    g.addColorStop(0, 'rgba(120,180,255,0)'); g.addColorStop(0.62, 'rgba(120,180,255,0.05)');
    g.addColorStop(0.78, 'rgba(150,200,255,0.35)'); g.addColorStop(0.9, 'rgba(120,170,255,0.08)');
    g.addColorStop(1, 'rgba(120,170,255,0)');
  } else if (kind === 'hex') {
    g.addColorStop(0, 'rgba(255,200,140,0.0)'); g.addColorStop(0.7, 'rgba(255,200,140,0.18)');
    g.addColorStop(0.92, 'rgba(255,190,120,0.30)'); g.addColorStop(1, 'rgba(255,190,120,0)');
  } else {
    g.addColorStop(0, 'rgba(255,255,255,0.9)'); g.addColorStop(0.4, 'rgba(255,255,255,0.2)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  }
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  if (kind === 'streak') {
    ctx.globalCompositeOperation = 'lighter';
    const s = ctx.createLinearGradient(0, 0, size, 0);
    s.addColorStop(0, 'rgba(255,255,255,0)'); s.addColorStop(0.5, 'rgba(255,250,240,0.9)'); s.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = s;
    ctx.fillRect(0, size * 0.47, size, size * 0.06);
  }
  return tex(c, { aniso: 1 });
}

// 舱内灯光（舱门开启后的透光）
export function hatchGlowTexture(size = 128) {
  const c = canvas(size, size), ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(255,246,220,1)'); g.addColorStop(0.55, 'rgba(255,225,170,0.85)'); g.addColorStop(1, 'rgba(255,200,120,0.2)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, size, size);
  return tex(c);
}

// 兜底：程序化地球贴图（仅当外部影像缺失时使用）
export function proceduralEarthTexture(seed = 77, W = 2048, H = 1024) {
  const n = makeNoise2D(seed);
  const c = canvas(W, H), ctx = c.getContext('2d');
  const img = ctx.createImageData(W, H), d = img.data;
  for (let y = 0; y < H; y++) {
    const lat = (0.5 - y / H) * Math.PI;
    for (let x = 0; x < W; x++) {
      const lon = (x / W) * TAU - Math.PI;
      // 球面噪声：把经纬度映射到三维再采样（用两组二维噪声近似）
      const cx = Math.cos(lat) * Math.cos(lon), cy = Math.sin(lat), cz = Math.cos(lat) * Math.sin(lon);
      const a = n.fbm(cx * 1.7 + 5, cz * 1.7 + cy * 1.3, 6);
      const b = n.fbm(cx * 4.1 + 11, cz * 4.1 - cy * 2.7, 5);
      const h = a * 0.75 + b * 0.25 + 0.03;
      const sea = h < 0.02;
      let r, g, bl;
      if (sea) { const k = clamp((0.02 - h) * 6, 0, 1); r = 12 + 18 * (1 - k); g = 40 + 50 * (1 - k); bl = 90 + 70 * (1 - k); }
      else {
        const k = clamp((h - 0.02) * 4, 0, 1);
        const arid = clamp(n.fbm(cx * 2.3 + 30, cz * 2.3 + cy * 2.0, 4) * 1.5 + 0.4, 0, 1) * (1 - Math.abs(Math.sin(lat)) * 0.6);
        r = 60 + 120 * arid + 60 * k; g = 100 + 40 * arid + 30 * k; bl = 50 + 40 * arid + 40 * k;
      }
      const ice = Math.abs(lat) > 1.25 + n.fbm(lon * 3, 1.5, 3) * 0.12;
      if (ice) { r = 235; g = 240; bl = 245; }
      const i = (y * W + x) * 4;
      d[i] = clamp(r, 0, 255); d[i + 1] = clamp(g, 0, 255); d[i + 2] = clamp(bl, 0, 255); d[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

export function proceduralCloudTexture(seed = 91, W = 2048, H = 1024) {
  const n = makeNoise2D(seed);
  const c = canvas(W, H), ctx = c.getContext('2d');
  const img = ctx.createImageData(W, H), d = img.data;
  for (let y = 0; y < H; y++) {
    const lat = (0.5 - y / H) * Math.PI;
    for (let x = 0; x < W; x++) {
      const lon = (x / W) * TAU - Math.PI;
      const cx = Math.cos(lat) * Math.cos(lon), cy = Math.sin(lat), cz = Math.cos(lat) * Math.sin(lon);
      const w = n.fbm(cx * 2.2 + 3, cz * 2.2 + cy * 3.1, 4);
      const a = n.fbm(cx * 3.3 + w * 1.6, cz * 3.3 - cy * 2.2 + w * 1.2, 6);
      const v = clamp((a - 0.02) * 3.2, 0, 1);
      const i = (y * W + x) * 4;
      d[i] = d[i + 1] = d[i + 2] = 255; d[i + 3] = v * 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

export function proceduralNightTexture(seed = 93, W = 1024, H = 512) {
  const c = canvas(W, H), ctx = c.getContext('2d');
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
  const r = rng(seed);
  for (let i = 0; i < 2600; i++) {
    const x = r() * W, y = (0.25 + r() * 0.5) * H;
    const a = r() * 0.5 + 0.1;
    ctx.fillStyle = `rgba(255,${180 + r() * 60 | 0},${110 + r() * 60 | 0},${a})`;
    ctx.fillRect(x, y, 1 + r() * 2.2, 1 + r() * 1.6);
  }
  return c;
}
