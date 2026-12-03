// 声音：WebAudio 合成的火箭轰鸣、分离闷响、提示音（无外部音频资源）
export function createAudio() {
  let ctx = null, master = null, rumbleGain = null, rumbleLp = null, crackGain = null, ambGain = null;
  let muted = false;

  function init() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.85;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 6;
    master.connect(comp); comp.connect(ctx.destination);
    const len = Math.floor(ctx.sampleRate * 3);
    // 棕噪声（低频轰鸣）
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; last = (last + 0.03 * w) / 1.03; d[i] = last * 3.4; }
    const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
    rumbleLp = ctx.createBiquadFilter(); rumbleLp.type = 'lowpass'; rumbleLp.frequency.value = 150; rumbleLp.Q.value = 0.6;
    rumbleGain = ctx.createGain(); rumbleGain.gain.value = 0;
    src.connect(rumbleLp); rumbleLp.connect(rumbleGain); rumbleGain.connect(master);
    src.start();
    // 爆裂声（发动机点火后的噼啪）
    const buf2 = ctx.createBuffer(1, len, ctx.sampleRate);
    const d2 = buf2.getChannelData(0);
    for (let i = 0; i < len; i++) d2[i] = (Math.random() * 2 - 1) * (Math.random() > 0.988 ? 1 : 0.22);
    const src2 = ctx.createBufferSource(); src2.buffer = buf2; src2.loop = true;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 850; bp.Q.value = 0.5;
    crackGain = ctx.createGain(); crackGain.gain.value = 0;
    src2.connect(bp); bp.connect(crackGain); crackGain.connect(master);
    src2.start();
    // 太空环境低鸣
    ambGain = ctx.createGain(); ambGain.gain.value = 0;
    for (const f of [55, 82.6, 110.4]) {
      const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f;
      const g = ctx.createGain(); g.gain.value = f === 55 ? 0.5 : 0.22;
      o.connect(g); g.connect(ambGain); o.start();
    }
    ambGain.connect(master);
    return true;
  }

  const now = () => ctx.currentTime;
  return {
    get ready() { return !!ctx; },
    unlock() {
      if (!ctx && !init()) return;
      if (ctx.state === 'suspended') ctx.resume();
    },
    setMuted(m) { muted = m; if (master) master.gain.setTargetAtTime(m ? 0 : 0.85, now(), 0.05); },
    // thrust: 0..1；dist: 相机到喷口距离（米）；vacuum: 是否真空
    setEngine(thrust, dist, vacuum) {
      if (!ctx) return;
      const att = 1 / (1 + dist / 220);
      const g = thrust * (vacuum ? 0.16 : 0.9) * att;
      rumbleGain.gain.setTargetAtTime(g, now(), 0.08);
      rumbleLp.frequency.setTargetAtTime(vacuum ? 90 : 120 + 260 * thrust * att, now(), 0.1);
      crackGain.gain.setTargetAtTime(vacuum ? 0 : thrust * 0.2 * att, now(), 0.08);
      ambGain.gain.setTargetAtTime(vacuum ? 0.05 : 0.0, now(), 0.6);
    },
    // 分离 / 点火的低频冲击
    thump(strength = 1) {
      if (!ctx) return;
      const t = now();
      const o = ctx.createOscillator(); o.type = 'sine';
      o.frequency.setValueAtTime(95, t); o.frequency.exponentialRampToValueAtTime(34, t + 0.45);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.7 * strength, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.6);
      o.connect(g); g.connect(master); o.start(t); o.stop(t + 0.65);
    },
    // 提示音
    blip(freq = 880, dur = 0.12, vol = 0.12) {
      if (!ctx) return;
      const t = now();
      const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = freq;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.02);
    },
    chime() {
      if (!ctx) return;
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => setTimeout(() => this.blip(f, 0.5, 0.1), i * 110));
    },
  };
}
