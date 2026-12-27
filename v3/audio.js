// SANDSTORM 3D — Procedural Web Audio Synthesizer (Zero External Assets)

export class SandstormAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.unlocked = false;
    this.flowGain = null;
    this.flowFilter = null;
    this.lastClashTime = 0;
    this.lastEncircleTime = 0;
  }

  unlock() {
    if (this.unlocked) {
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.unlocked = true;

      // Continuous filtered sand-flow bed
      const len = this.ctx.sampleRate * 2;
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      let last = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        last = (last + 0.04 * w) / 1.04;
        data[i] = last * 3.0;
      }
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;

      this.flowFilter = this.ctx.createBiquadFilter();
      this.flowFilter.type = 'bandpass';
      this.flowFilter.frequency.value = 600;
      this.flowFilter.Q.value = 0.9;

      this.flowGain = this.ctx.createGain();
      this.flowGain.gain.value = 0.0;

      src.connect(this.flowFilter);
      this.flowFilter.connect(this.flowGain);
      this.flowGain.connect(this.ctx.destination);
      src.start();
    } catch {
      // Ignore in headless/restricted environments
    }
  }

  setMuted(m) {
    this.muted = m;
    if (this.flowGain && this.ctx) {
      this.flowGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05);
    }
  }

  toggleMute() {
    this.setMuted(!this.muted);
    return this.muted;
  }

  update(avgSpeed, clashKills, encircleKills, active, anySurge = false) {
    if (!this.ctx || !this.unlocked || this.muted || this.ctx.state !== 'running') {
      return;
    }
    const now = this.ctx.currentTime;

    // Modulate desert sand flow whisper (swells dynamically during Sandstorm Surge!)
    if (this.flowGain && this.flowFilter) {
      const surgeBoost = anySurge ? 0.035 : 0.0;
      const targetVol = active ? Math.min(0.095, avgSpeed * 0.0022 + surgeBoost) : 0.0;
      const targetFreq = 420 + Math.min(1400, avgSpeed * 55) + (anySurge ? 420 : 0);
      this.flowGain.gain.setTargetAtTime(targetVol, now, 0.07);
      this.flowFilter.frequency.setTargetAtTime(targetFreq, now, 0.07);
    }

    // Direct clash granular crunch
    if (clashKills > 0 && now - this.lastClashTime > 0.065) {
      this.lastClashTime = now;
      this.playCrunch(Math.min(1, 0.35 + clashKills * 0.12));
    }

    // Encirclement crush resonant thump + crystalline shatter!
    if (encircleKills > 0 && now - this.lastEncircleTime > 0.11) {
      this.lastEncircleTime = now;
      this.playEncircleBurst(Math.min(1, 0.45 + encircleKills * 0.14));
    }
  }

  playCrunch(intensity) {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(190 + Math.random() * 140, now);
    osc.frequency.exponentialRampToValueAtTime(65, now + 0.055);
    gain.gain.setValueAtTime(0.055 * intensity, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.065);
  }

  playEncircleBurst(intensity) {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;

    // Sub-bass crush thump
    const bass = this.ctx.createOscillator();
    const bGain = this.ctx.createGain();
    bass.type = 'sine';
    bass.frequency.setValueAtTime(135, now);
    bass.frequency.exponentialRampToValueAtTime(42, now + 0.18);
    bGain.gain.setValueAtTime(0.14 * intensity, now);
    bGain.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
    bass.connect(bGain);
    bGain.connect(this.ctx.destination);
    bass.start(now);
    bass.stop(now + 0.20);

    // High crystalline sand-shatter shimmer
    const chime = this.ctx.createOscillator();
    const cGain = this.ctx.createGain();
    chime.type = 'sine';
    const baseFreq = 660 + Math.random() * 340;
    chime.frequency.setValueAtTime(baseFreq, now);
    chime.frequency.exponentialRampToValueAtTime(baseFreq * 1.45, now + 0.11);
    cGain.gain.setValueAtTime(0.06 * intensity, now);
    cGain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    chime.connect(cGain);
    cGain.connect(this.ctx.destination);
    chime.start(now);
    chime.stop(now + 0.13);
  }

  playVictory(isWin) {
    if (!this.ctx || this.muted || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const notes = isWin ? [392, 493.88, 587.33, 783.99] : [349.23, 311.13, 261.63];
    notes.forEach((freq, idx) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      const t = now + idx * 0.09;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.09, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.42);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + 0.45);
    });
  }
}
