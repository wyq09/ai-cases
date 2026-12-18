// Subtle procedural Web Audio synthesizer: precision freehub ratchet + diamond crystal chimes + sprint whoosh.

function createAudioEngine() {
  let ctx = null;
  let enabled = false;
  let tickAccum = 0;
  let chimeAccum = 0;

  function ensureContext() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function playRatchet(speedNorm) {
    if (!ctx || !enabled) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(1600 + speedNorm * 650, now);
    osc.frequency.exponentialRampToValueAtTime(420, now + 0.018);

    gain.gain.setValueAtTime(0.018 * Math.min(1.0, speedNorm + 0.2), now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.022);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.024);
  }

  function playDiamondChime(intensity = 1.0) {
    if (!ctx || !enabled) return;
    const now = ctx.currentTime;
    const scale = [1760, 2093, 2349, 2637, 3136, 3520, 4186];
    const freq = scale[Math.floor(Math.random() * scale.length)];

    const osc = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(freq * 1.998, now);

    gain.gain.setValueAtTime(0.024 * intensity, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.42);

    osc.connect(gain);
    osc2.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc2.start(now);
    osc.stop(now + 0.45);
    osc2.stop(now + 0.45);
  }

  function triggerBurst() {
    if (!enabled) return;
    ensureContext();
    if (!ctx) return;
    for (let i = 0; i < 4; i++) {
      setTimeout(() => playDiamondChime(1.3), i * 55);
    }
  }

  function setEnabled(next) {
    enabled = !!next;
    if (enabled) {
      ensureContext();
      playDiamondChime(0.9);
    }
    return enabled;
  }

  function update(dt, wheelSpeed, blingBoost) {
    if (!enabled || !ctx || ctx.state !== 'running') return;
    if (wheelSpeed > 0.2) {
      const clickRate = Math.min(28, 3 + wheelSpeed * 2.2);
      tickAccum += dt * clickRate;
      if (tickAccum >= 1) {
        tickAccum %= 1;
        playRatchet(Math.min(1.5, wheelSpeed / 8.0));
      }
    }
    chimeAccum += dt * (0.28 + blingBoost * 0.26);
    if (chimeAccum >= 1.0) {
      chimeAccum = 0;
      if (Math.random() < 0.72) playDiamondChime(0.55 + blingBoost * 0.14);
    }
  }

  return {
    setEnabled,
    isEnabled: () => enabled,
    triggerBurst,
    update,
  };
}

window.PELICAN_AUDIO = {
  createAudioEngine,
};
