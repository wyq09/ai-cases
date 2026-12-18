/* ==========================================================================
 * 10 Loading UI Effects — Procedural WebAudio Micro-SFX
 * Zero external files; cleanly unlocks on user gesture.
 * ========================================================================== */
(function (global) {
  'use strict';

  class SoundEngine {
    constructor() {
      this.ctx = null;
      this.enabled = false;
      this._fired = new Set();
    }

    ensureContext() {
      if (!this.ctx && typeof window !== 'undefined') {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (AC) this.ctx = new AC();
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    }

    setEnabled(flag) {
      this.enabled = !!flag;
      if (this.enabled) {
        this.ensureContext();
        this.playTick(680, 0.05, 0.06);
      }
    }

    resetCycle() {
      this._fired.clear();
    }

    triggerOnce(key, fn) {
      if (!this.enabled || this._fired.has(key)) return;
      this._fired.add(key);
      if (this.ensureContext()) fn();
    }

    playTick(freq = 540, dur = 0.06, gainPeak = 0.08, type = 'sine') {
      const ctx = this.ctx;
      if (!ctx || !this.enabled) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(Math.max(60, freq * 0.65), now + dur);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(gainPeak, now + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + dur + 0.02);
    }

    playPop(baseFreq = 320, rise = 1.9, dur = 0.11, gainPeak = 0.11) {
      const ctx = this.ctx;
      if (!ctx || !this.enabled) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(baseFreq, now);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * rise, now + dur * 0.55);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.15, now + dur);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(gainPeak, now + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + dur + 0.02);
    }

    playClack(pitch = 220) {
      const ctx = this.ctx;
      if (!ctx || !this.enabled) return;
      const now = ctx.currentTime;
      const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.045), ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < data.length; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (data.length * 0.25));
      }
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = pitch * 4;
      filter.Q.value = 1.8;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.14, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.045);
      src.connect(filter);
      filter.connect(g);
      g.connect(ctx.destination);
      src.start(now);
    }

    playComplete() {
      const ctx = this.ctx;
      if (!ctx || !this.enabled) return;
      const notes = [523.25, 659.25, 783.99];
      notes.forEach((f, idx) => {
        const now = ctx.currentTime + idx * 0.055;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(f, now);
        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(0.075, now + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.26);
        osc.connect(g);
        g.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.28);
      });
    }

    updateForEffect(effectId, localT, loadEnd) {
      if (!this.enabled) return;
      switch (effectId) {
        case 'bouncing-dots':
          if (localT > 0.56) this.triggerOnce('b1', () => this.playPop(380, 1.7, 0.12));
          if (localT > 1.24) this.triggerOnce('b2', () => this.playPop(440, 1.7, 0.12));
          if (localT > 1.92) this.triggerOnce('b3', () => this.playPop(520, 1.7, 0.12));
          break;
        case 'flowing-ring':
          if (localT > 0.25) this.triggerOnce('r1', () => this.playTick(440, 0.09, 0.05, 'triangle'));
          if (localT > 1.2) this.triggerOnce('r2', () => this.playTick(587, 0.09, 0.05, 'triangle'));
          break;
        case 'jelly-gulp':
          if (localT > 0.52) this.triggerOnce('j1', () => this.playPop(260, 2.1, 0.14));
          if (localT > 1.28) this.triggerOnce('j2', () => this.playPop(310, 2.1, 0.14));
          if (localT > 2.04) this.triggerOnce('j3', () => this.playPop(370, 2.1, 0.14));
          break;
        case 'cassette-tape':
          if (localT > 0.65) this.triggerOnce('c1', () => this.playClack(300));
          if (localT > 1.45) this.triggerOnce('c2', () => this.playClack(340));
          if (localT > 2.15) this.triggerOnce('c3', () => this.playClack(380));
          break;
        case 'split-flap':
          if (localT > 0.42) this.triggerOnce('f1', () => this.playClack(260));
          if (localT > 1.15) this.triggerOnce('f2', () => this.playClack(290));
          if (localT > 1.88) this.triggerOnce('f3', () => this.playClack(330));
          break;
        case 'water-drop':
          if (localT > 0.34) this.triggerOnce('w1', () => this.playPop(420, 1.95, 0.11));
          if (localT > 0.88) this.triggerOnce('w2', () => this.playPop(480, 1.95, 0.11));
          if (localT > 1.42) this.triggerOnce('w3', () => this.playPop(540, 1.95, 0.11));
          if (localT > 1.96) this.triggerOnce('w4', () => this.playPop(620, 1.95, 0.11));
          break;
        case 'lego-bricks':
          if (localT > 0.58) this.triggerOnce('l1', () => this.playClack(460));
          if (localT > 1.28) this.triggerOnce('l2', () => this.playClack(520));
          if (localT > 1.98) this.triggerOnce('l3', () => this.playClack(590));
          break;
        case 'radar-sweep':
          if (localT > 0.55) this.triggerOnce('s1', () => this.playTick(980, 0.14, 0.06));
          if (localT > 1.22) this.triggerOnce('s2', () => this.playTick(1120, 0.14, 0.06));
          if (localT > 1.88) this.triggerOnce('s3', () => this.playTick(1280, 0.14, 0.06));
          break;
        case 'petal-bloom':
          for (let i = 0; i < 6; i++) {
            const at = 0.25 + i * 0.34;
            if (localT > at) {
              const scale = [523, 587, 659, 784, 880, 1046][i];
              this.triggerOnce('p' + i, () => this.playTick(scale, 0.14, 0.045, 'triangle'));
            }
          }
          break;
        case 'rocket-launch':
          if (localT > 0.65) this.triggerOnce('k1', () => this.playTick(330, 0.08, 0.06, 'sawtooth'));
          if (localT > 1.38) this.triggerOnce('k2', () => this.playTick(440, 0.08, 0.06, 'sawtooth'));
          if (localT > 2.15) this.triggerOnce('k3', () => this.playPop(180, 3.2, 0.26, 0.1));
          break;
      }
      if (localT >= loadEnd) {
        this.triggerOnce('done', () => this.playComplete());
      }
    }
  }

  global.LoadingAudio = new SoundEngine();
})(typeof window !== 'undefined' ? window : globalThis);
