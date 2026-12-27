// BLOODFORGE — Procedural Web Audio Synthesizer (Zero External Assets)

export class ForgeAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.master = null;
    this.humOsc = null;
    this.humOsc2 = null;
    this.humGain = null;
    this.lastClashAt = 0;
    this.lastAnvilAt = 0;
    this.lastSurgeAt = 0;
  }

  unlock() {
    if (this.muted) return;
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.28;
      this.master.connect(this.ctx.destination);

      // Continuous low alchemical crucible hum modulated by encirclement intensity
      this.humGain = this.ctx.createGain();
      this.humGain.gain.value = 0.0001;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 420;
      this.humGain.connect(filter);
      filter.connect(this.master);

      this.humOsc = this.ctx.createOscillator();
      this.humOsc.type = 'sawtooth';
      this.humOsc.frequency.value = 92;
      this.humOsc.connect(this.humGain);
      this.humOsc.start();

      this.humOsc2 = this.ctx.createOscillator();
      this.humOsc2.type = 'triangle';
      this.humOsc2.frequency.value = 138;
      this.humOsc2.connect(this.humGain);
      this.humOsc2.start();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  setMuted(m) {
    this.muted = !!m;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.muted ? 0.0 : 0.28, this.ctx.currentTime, 0.04);
    }
  }

  toggleMute() {
    this.setMuted(!this.muted);
    return this.muted;
  }

  updateLive(encircleIntensity, clashPulse, crushPulse, anvilPulse, surgePulse) {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;

    // Modulate alchemical encirclement tension chord
    const targetHum = Math.min(0.22, encircleIntensity * 0.22);
    this.humGain.gain.setTargetAtTime(Math.max(0.0001, targetHum), now, 0.08);
    this.humOsc.frequency.setTargetAtTime(92 + encircleIntensity * 58, now, 0.08);
    this.humOsc2.frequency.setTargetAtTime(138 + encircleIntensity * 112, now, 0.08);

    // Metallic sand clash sparkle
    if (clashPulse > 0.22 && now - this.lastClashAt > 0.085) {
      this.lastClashAt = now;
      this._playGrainPop(520 + Math.random() * 440, 0.055, 0.07 * Math.min(1, clashPulse));
    }

    // Deep resonant anvil slam on Wall-Pin or heavy Blood Crush
    if ((anvilPulse > 0.25 || crushPulse > 0.45) && now - this.lastAnvilAt > 0.24) {
      this.lastAnvilAt = now;
      this._playAnvilSlam(anvilPulse > 0.25);
    }

    // Blood Surge ignition whoosh
    if (surgePulse > 0.5 && now - this.lastSurgeAt > 0.22) {
      this.lastSurgeAt = now;
      this._playSurgeWhoosh();
    }
  }

  playSiphonChain(tier) {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const baseFreq = tier >= 3 ? 659.25 : tier >= 2 ? 523.25 : 440.0;
    [1.0, 1.5].forEach((mult, idx) => {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(baseFreq * mult, now + idx * 0.045);
      g.gain.setValueAtTime(0.13, now + idx * 0.045);
      g.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.045 + 0.38);
      osc.connect(g);
      g.connect(this.master);
      osc.start(now + idx * 0.045);
      osc.stop(now + idx * 0.045 + 0.40);
    });
  }

  _playGrainPop(freq, dur, vol) {
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.45, now + dur);
    g.gain.setValueAtTime(vol, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(g);
    g.connect(this.master);
    osc.start(now);
    osc.stop(now + dur + 0.01);
  }

  _playAnvilSlam(isAnvil) {
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = isAnvil ? 'sawtooth' : 'sine';
    const f0 = isAnvil ? 220 : 165;
    osc.frequency.setValueAtTime(f0, now);
    osc.frequency.exponentialRampToValueAtTime(52, now + 0.24);
    g.gain.setValueAtTime(0.24, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.26);
    osc.connect(g);
    g.connect(this.master);
    osc.start(now);
    osc.stop(now + 0.27);

    if (isAnvil) {
      // Metallic ring harmonic overtone
      const ring = this.ctx.createOscillator();
      const rg = this.ctx.createGain();
      ring.type = 'sine';
      ring.frequency.setValueAtTime(880, now);
      ring.frequency.exponentialRampToValueAtTime(660, now + 0.22);
      rg.gain.setValueAtTime(0.09, now);
      rg.gain.exponentialRampToValueAtTime(0.0001, now + 0.23);
      ring.connect(rg);
      rg.connect(this.master);
      ring.start(now);
      ring.stop(now + 0.24);
    }
  }

  _playSurgeWhoosh() {
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(190, now);
    osc.frequency.exponentialRampToValueAtTime(540, now + 0.16);
    g.gain.setValueAtTime(0.14, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.19);
    osc.connect(g);
    g.connect(this.master);
    osc.start(now);
    osc.stop(now + 0.2);
  }

  playMatchStart() {
    this.unlock();
    if (this.muted || !this.ctx) return;
    const notes = [220, 277.18, 329.63, 440];
    notes.forEach((f, i) => {
      const now = this.ctx.currentTime + i * 0.065;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, now);
      g.gain.setValueAtTime(0.14, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.3);
      osc.connect(g);
      g.connect(this.master);
      osc.start(now);
      osc.stop(now + 0.32);
    });
  }

  playMatchEnd(victory) {
    if (this.muted || !this.ctx) return;
    if (this.humGain) {
      this.humGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.08);
    }
    const notes = victory ? [293.66, 369.99, 440, 587.33] : [261.63, 233.08, 196.0, 146.83];
    notes.forEach((f, i) => {
      const now = this.ctx.currentTime + i * 0.11;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = victory ? 'triangle' : 'sawtooth';
      osc.frequency.setValueAtTime(f, now);
      g.gain.setValueAtTime(0.16, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.45);
      osc.connect(g);
      g.connect(this.master);
      osc.start(now);
      osc.stop(now + 0.47);
    });
  }
}
