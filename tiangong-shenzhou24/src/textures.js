// 程序化贴图（Canvas 生成，零外部资源，毫秒级初始化）
import * as THREE from 'three';
import { rng, clamp, TAU } from './util.js';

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

// 快速周期值噪声（预计算格点，天然无缝平铺，比逐像素 FBM 快 50–100 倍）
function makePeriodicField(seed, size, basePeriod, octaves = 3, ridge = false) {
  const r = rng(seed);
  const out = new Float32Array(size * size);
  let amp = 1, norm = 0;
  for (let oct = 0; oct < octaves; oct++) {
    const P = basePeriod << oct;
    const grid = new Float32Array(P * P);
    for (let i = 0; i < grid.length; i++) grid[i] = r();
    const scale = P / size;
    for (let y = 0; y < size; y++) {
      const fy = y * scale;
      const iy0 = Math.floor(fy) % P;
      const iy1 = (iy0 + 1) % P;
      let ty = fy - Math.floor(fy);
      ty = ty * ty * (3 - 2 * ty);
      const row0 = iy0 * P, row1 = iy1 * P;
      for (let x = 0; x < size; x++) {
        const fx = x * scale;
        const ix0 = Math.floor(fx) % P;
        const ix1 = (ix0 + 1) % P;
        let tx = fx - Math.floor(fx);
        tx = tx * tx * (3 - 2 * tx);
        const a = grid[row0 + ix0], b = grid[row0 + ix1];
        const c = grid[row1 + ix0], d = grid[row1 + ix1];
        let v = (a + (b - a) * tx) + ((c + (d - c) * tx) - (a + (b - a) * tx)) * ty;
        if (ridge) v = 1 - Math.abs(v * 2 - 1);
        out[y * size + x] += v * amp;
      }
    }
    norm += amp;
    amp *= 0.5;
  }
  const inv = 1 / norm;
  for (let i = 0; i < out.length; i++) out[i] *= inv;
  return out;
}

// 复用型漆面微噪点图案（仅生成一次，128x128）
let grainCanvas = null;
function getGrainCanvas() {
  if (grainCanvas) return grainCanvas;
  const S = 128;
  const c = canvas(S, S), ctx = c.getContext('2d');
  const f = makePeriodicField(701, S, 16, 3, false);
  const img = ctx.createImageData(S, S), d = img.data;
  for (let i = 0; i < S * S; i++) {
    const v = Math.round(232 + f[i] * 23);
    const p = i * 4;
    d[p] = v; d[p + 1] = v; d[p + 2] = v; d[p + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  grainCanvas = c;
  return c;
}

function applySurfaceFinish(ctx, W, H, seed, amount = 0.06) {
  ctx.save();
  ctx.globalCompositeOperation = 'multiply';
  ctx.globalAlpha = clamp(amount * 8, 0.25, 0.75);
  const pat = ctx.createPattern(getGrainCanvas(), 'repeat');
  if (pat) {
    ctx.fillStyle = pat;
    ctx.fillRect(0, 0, W, H);
  }
  // 细微金属段差与纵向高光阴影
  const r = rng(seed);
  const grad = ctx.createLinearGradient(0, 0, W, 0);
  grad.addColorStop(0, 'rgba(244,246,248,1)');
  grad.addColorStop(0.28 + r() * 0.1, 'rgba(255,255,255,1)');
  grad.addColorStop(0.65, 'rgba(238,241,245,1)');
  grad.addColorStop(1, 'rgba(244,246,248,1)');
  ctx.globalAlpha = 0.45;
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);
  ctx.restore();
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

// 在圆柱展开图上按物理尺寸绘制文字（u 环绕，v 沿轴向，v=1 为顶部/+X）
// CanvasTexture 默认 flipY=true，因此画布顶部 y=0 即 v=1；无需 Y 轴翻转，文字天然正向
function labelOnCyl(ctx, W, H, C, L, text, u, v, hM, { color = '#1b4f9c', vertical = true, weight = 'bold', spacing = 1.18 } = {}) {
  const sx = W / C, sy = H / L; // 像素/米
  const effH = vertical
    ? Math.min(hM, (L * 0.88) / Math.max(1, text.length * spacing))
    : hM;
  ctx.save();
  ctx.translate(u * W, (1 - v) * H);
  ctx.scale((sx * effH) / 100, (sy * effH) / 100);
  ctx.font = `${weight} 100px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  if (vertical) {
    const n = text.length;
    for (let i = 0; i < n; i++) ctx.fillText(text[i], 0, (i - (n - 1) / 2) * 100 * spacing);
  } else {
    ctx.fillText(text, 0, 0);
  }
  ctx.restore();
}

function panelLines(ctx, W, H, C, L, { rings = 6, seams = 8, color = 'rgba(0,0,0,0.11)', rivets = true } = {}) {
  const sx = W / C, sy = H / L;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(1, 0.02 * sy);
  for (let i = 1; i < rings; i++) {
    const y = (i / rings) * H;
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.beginPath(); ctx.moveTo(0, y + 1.5); ctx.lineTo(W, y + 1.5); ctx.stroke();
    ctx.strokeStyle = color;
  }
  ctx.lineWidth = Math.max(1, 0.02 * sx);
  for (let i = 0; i < seams; i++) {
    const x = (i / seams) * W;
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke();
  }
  if (rivets) {
    ctx.fillStyle = 'rgba(0,0,0,0.08)';
    for (let i = 1; i < rings; i++) {
      const y = (i / rings) * H - 3;
      for (let k = 0; k < seams * 4; k++) {
        ctx.fillRect(((k + 0.5) / (seams * 4)) * W, y, 1.5, 1.5);
      }
    }
  }
  ctx.restore();
}

// ---------- 火箭 / 舱体蒙皮 ----------
export function rocketStageTexture({ C, L, seed = 1, bands = [], marks = [] }) {
  const W = 512, H = Math.min(1536, Math.max(256, Math.round((512 * L) / C / 32) * 32));
  const c = canvas(W, H), ctx = c.getContext('2d');
  ctx.fillStyle = '#f2f2ef';
  ctx.fillRect(0, 0, W, H);
  panelLines(ctx, W, H, C, L, { rings: Math.max(2, Math.round(L / 4)), seams: 6 });
  for (const b of bands) {
    ctx.fillStyle = b.color;
    const y0 = (1 - b.v1) * H, y1 = (1 - b.v0) * H;
    if (b.checker) {
      const cols = b.cols || 16, cw = W / cols;
      for (let i = 0; i < cols; i++) {
        ctx.fillStyle = i % 2 ? '#16171a' : '#f2f2ef';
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
  applySurfaceFinish(ctx, W, H, seed, 0.05);
  return tex(c);
}

export function moduleTexture({ C, L, seed = 3, base = '#e9e9e4', marks = [], rings, seams = 8, rails = true }) {
  const W = 512, H = Math.min(1536, Math.max(256, Math.round((512 * L) / C / 32) * 32));
  const c = canvas(W, H), ctx = c.getContext('2d');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, W, H);
  panelLines(ctx, W, H, C, L, { rings: rings ?? Math.max(2, Math.round(L / 2.2)), seams, color: 'rgba(0,0,0,0.13)' });
  if (rails) {
    const sy = H / L;
    ctx.strokeStyle = '#c9a227';
    ctx.lineWidth = Math.max(1.5, 0.05 * sy);
    const nBars = Math.max(1, Math.floor(L / 3));
    for (let i = 0; i < seams; i++) {
      const x = ((i + 0.5) / seams) * W;
      for (let k = 0; k < nBars; k++) {
        const y = ((k + 0.3) / nBars) * H;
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
  applySurfaceFinish(ctx, W, H, seed, 0.045);
  return tex(c);
}

// 太阳电池片
export function solarTexture(seed = 5) {
  const W = 256, H = 512;
  const c = canvas(W, H), ctx = c.getContext('2d');
  ctx.fillStyle = '#0e193d';
  ctx.fillRect(0, 0, W, H);
  const cols = 8, rows = 16;
  const r = rng(seed);
  for (let i = 0; i < cols; i++) {
    for (let j = 0; j < rows; j++) {
      const x = (i / cols) * W + 1.5, y = (j / rows) * H + 1.5;
      const w = W / cols - 3, h = H / rows - 3;
      const g = ctx.createLinearGradient(x, y, x + w, y + h);
      const b = 58 + r() * 38;
      g.addColorStop(0, `rgb(${b * 0.32},${b * 0.54},${b * 1.92})`);
      g.addColorStop(1, `rgb(${b * 0.18},${b * 0.34},${b * 1.24})`);
      ctx.fillStyle = g;
      ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = 'rgba(200,215,240,0.38)';
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(x + w / 2, y); ctx.lineTo(x + w / 2, y + h); ctx.stroke();
    }
  }
  ctx.strokeStyle = 'rgba(218,224,234,0.58)';
  ctx.lineWidth = 2;
  for (let i = 0; i <= cols; i++) { ctx.beginPath(); ctx.moveTo((i / cols) * W, 0); ctx.lineTo((i / cols) * W, H); ctx.stroke(); }
  for (let j = 0; j <= rows; j++) { ctx.beginPath(); ctx.moveTo(0, (j / rows) * H); ctx.lineTo(W, (j / rows) * H); ctx.stroke(); }
  return tex(c);
}

// 多层隔热膜（MLI）法线贴图：3 层尖脊周期褶皱
export function foilNormalTexture(seed = 9, size = 128) {
  const f1 = makePeriodicField(seed, size, 12, 3, true);
  const f2 = makePeriodicField(seed + 101, size, 24, 2, false);
  const h = new Float32Array(size * size);
  for (let i = 0; i < h.length; i++) h[i] = f1[i] * 0.72 + f2[i] * 0.38;
  const c = canvas(size, size), ctx = c.getContext('2d');
  const img = ctx.createImageData(size, size), d = img.data;
  const k = 3.4;
  for (let y = 0; y < size; y++) {
    const ym = (y + size - 1) % size, yp = (y + 1) % size;
    const row = y * size, rowM = ym * size, rowP = yp * size;
    for (let x = 0; x < size; x++) {
      const xm = (x + size - 1) % size, xp = (x + 1) % size;
      const dx = (h[row + xp] - h[row + xm]) * k;
      const dy = (h[rowP + x] - h[rowM + x]) * k;
      const inv = 1 / Math.hypot(dx, dy, 1);
      const i = (row + x) * 4;
      d[i] = (-dx * inv * 0.5 + 0.5) * 255;
      d[i + 1] = (-dy * inv * 0.5 + 0.5) * 255;
      d[i + 2] = (inv * 0.5 + 0.5) * 255;
      d[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return tex(c, { srgb: false, repeat: true });
}

// 戈壁地表细节（可平铺，用作凹凸）
export function desertDetailTexture(seed = 21, size = 128) {
  const f1 = makePeriodicField(seed, size, 8, 4, false);
  const f2 = makePeriodicField(seed + 53, size, 24, 2, true);
  const c = canvas(size, size), ctx = c.getContext('2d');
  const img = ctx.createImageData(size, size), d = img.data;
  for (let i = 0; i < size * size; i++) {
    const v = clamp(128 + ((f1[i] - 0.5) * 90 + (f2[i] - 0.5) * 35), 0, 255);
    const p = i * 4;
    d[p] = d[p + 1] = d[p + 2] = v; d[p + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return tex(c, { srgb: false, repeat: true, aniso: 4 });
}

// 发射场区地表图（256x256 快速戈壁底纹 + 1024x1024 高清矢量场坪/导流槽/转运铁轨）
export function siteMapTexture({ span = 4096, base = [176, 150, 112], seed = 33, layout = null }) {
  const B = 256;
  const fBase = makePeriodicField(seed, B, 8, 4, false);
  const fStreak = makePeriodicField(seed + 77, B, 12, 3, true);
  const bg = canvas(B, B), bctx = bg.getContext('2d');
  const img = bctx.createImageData(B, B), d = img.data;
  for (let y = 0; y < B; y++) {
    for (let x = 0; x < B; x++) {
      const idx = y * B + x;
      const sx = (x + Math.floor(y * 0.25)) % B;
      const streak = fStreak[y * B + sx] - 0.5;
      const a = fBase[idx] - 0.5;
      const k = 1 + a * 0.12 + streak * 0.08;
      const p = idx * 4;
      d[p] = clamp(base[0] * k, 0, 255);
      d[p + 1] = clamp(base[1] * k, 0, 255);
      d[p + 2] = clamp(base[2] * k * (1 - a * 0.06), 0, 255);
      d[p + 3] = 255;
    }
  }
  bctx.putImageData(img, 0, 0);

  const S = 1024;
  const c = canvas(S, S), ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(bg, 0, 0, S, S);
  applySurfaceFinish(ctx, S, S, seed + 5, 0.04);

  const m2p = S / span;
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

  // 场坪混凝土区与接缝线
  rect(0, 0, 620, 520, 'rgba(148,144,136,0.92)');
  rect(0, 0, 560, 460, 'rgba(168,164,156,0.95)');
  ctx.save();
  ctx.strokeStyle = 'rgba(95,92,86,0.22)';
  ctx.lineWidth = 1;
  for (let gx = -260; gx <= 260; gx += 40) {
    const [x0, y0] = P(gx, -220), [x1, y1] = P(gx, 220);
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
  }
  for (let gz = -200; gz <= 200; gz += 40) {
    const [x0, y0] = P(-260, gz), [x1, y1] = P(260, gz);
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
  }
  ctx.restore();

  // 双侧导流槽底影与台面安全标线
  rect(0, 0, 128, 66, 'rgba(112,110,104,0.96)');
  rect(0, 0, 110, 22, 'rgba(62,60,58,0.95)');
  rect(0, 31, 126, 2.6, 'rgba(218,165,48,0.85)');
  rect(0, -31, 126, 2.6, 'rgba(218,165,48,0.85)');

  // 道路网络
  road([[-300, 0], [-900, -40], [-1500, -300], [-1650, -700]], 14, 'rgba(92,90,86,0.9)');
  road([[300, 0], [800, 60], [1300, 40], [1700, -200]], 10, 'rgba(92,90,86,0.9)');
  road([[0, -250], [40, -900], [-100, -1500]], 10, 'rgba(92,90,86,0.9)');
  road([[-1500, -300], [-1900, 200], [-1800, 900]], 9, 'rgba(92,90,86,0.85)');

  // 垂直总装测试厂房至发射塔的直行转运铁轨
  {
    const [x0, y0] = P(-1650, -700), [x1, y1] = P(-18, 0);
    const dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy) || 1;
    const nx = (-dy / l) * 2.2 * m2p, ny = (dx / l) * 2.2 * m2p;
    ctx.save();
    ctx.strokeStyle = 'rgba(130,126,120,0.85)';
    ctx.lineWidth = Math.max(2, 10 * m2p);
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
    ctx.strokeStyle = 'rgba(46,48,52,0.9)';
    ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(x0 + nx, y0 + ny); ctx.lineTo(x1 + nx, y1 + ny); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x0 - nx, y0 - ny); ctx.lineTo(x1 - nx, y1 - ny); ctx.stroke();
    ctx.restore();
  }

  if (layout) for (const b of layout) rect(b.x, b.z, b.w, b.d, b.color || 'rgba(96,94,90,0.95)', b.rot || 0);
  return tex(c, { aniso: 16 });
}

// 粒子用烟团
export function puffTexture(seed = 41, size = 128) {
  const f = makePeriodicField(seed, size, 6, 3, false);
  const c = canvas(size, size), ctx = c.getContext('2d');
  const img = ctx.createImageData(size, size), d = img.data;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = (x / size) * 2 - 1, v = (y / size) * 2 - 1;
    const r = Math.hypot(u, v);
    const nn = f[y * size + x];
    let a = clamp(1 - r, 0, 1);
    a = Math.pow(a, 1.35) * (0.45 + 0.9 * nn);
    a = clamp(a * 1.28 - 0.08, 0, 1);
    const i = (y * size + x) * 4;
    const shade = 205 + nn * 50;
    d[i] = d[i + 1] = d[i + 2] = shade; d[i + 3] = a * 255;
  }
  ctx.putImageData(img, 0, 0);
  return tex(c, { srgb: true, aniso: 1 });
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
export function proceduralEarthTexture(seed = 77, W = 1024, H = 512) {
  const f = makePeriodicField(seed, 256, 8, 4, false);
  const c = canvas(W, H), ctx = c.getContext('2d');
  const img = ctx.createImageData(W, H), d = img.data;
  for (let y = 0; y < H; y++) {
    const lat = (0.5 - y / H) * Math.PI;
    const sy = ((y * 256) / H) | 0;
    for (let x = 0; x < W; x++) {
      const sx = ((x * 256) / W) | 0;
      const h = f[sy * 256 + sx] * 2 - 0.96;
      const sea = h < 0.02;
      let r, g, bl;
      if (sea) { const k = clamp((0.02 - h) * 6, 0, 1); r = 12 + 18 * (1 - k); g = 40 + 50 * (1 - k); bl = 90 + 70 * (1 - k); }
      else {
        const k = clamp((h - 0.02) * 4, 0, 1);
        const arid = clamp(1 - Math.abs(Math.sin(lat)) * 0.7, 0, 1);
        r = 60 + 110 * arid + 50 * k; g = 100 + 35 * arid + 30 * k; bl = 50 + 35 * arid + 35 * k;
      }
      if (Math.abs(lat) > 1.26) { r = 235; g = 240; bl = 245; }
      const i = (y * W + x) * 4;
      d[i] = clamp(r, 0, 255); d[i + 1] = clamp(g, 0, 255); d[i + 2] = clamp(bl, 0, 255); d[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

export function proceduralCloudTexture(seed = 91, W = 1024, H = 512) {
  const f = makePeriodicField(seed, 256, 8, 4, false);
  const c = canvas(W, H), ctx = c.getContext('2d');
  const img = ctx.createImageData(W, H), d = img.data;
  for (let y = 0; y < H; y++) {
    const sy = ((y * 256) / H) | 0;
    for (let x = 0; x < W; x++) {
      const sx = ((x * 256) / W) | 0;
      const v = clamp((f[sy * 256 + sx] - 0.48) * 3.0, 0, 1);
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
