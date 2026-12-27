// Procedural Web Audio synthesizer for Dune Tactics (zero external files)
export class DuneAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.initialized = false;
    this.clashGain = null;
    this.encircleGain = null;
    this.encircleOsc = null;
  }

  unlock() {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    try {
      this.ctx = new AudioCtx();
      this.initialized = true;

      // 1. Continuous granular sand-clash noise bed (bandpass-filtered noise)
      const bufSize = this.ctx.sampleRate * 2;
      const noiseBuf = this.ctx.createBuffer(1, bufSize, this.ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < bufSize; i++) {
        data[i] = (Math.random() * 2 - 1) * 0.6;
      }
      const noise = this.ctx.createBufferSource();
      noise.buffer = noiseBuf;
      noise.loop = true;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 1350;
      filter.Q.value = 1.4;

      this.clashGain = this.ctx.createGain();
      this.clashGain.gain.value = 0.0;

      noise.connect(filter);
      filter.connect(this.clashGain);
      this.clashGain.connect(this.ctx.destination);
      noise.start();

      // 2. Deep resonant encirclement pressure-vortex hum
      this.encircleOsc = this.ctx.createOscillator();
      this.encircleOsc.type = 'sawtooth';
      this.encircleOsc.frequency.value = 84;

      const encFilter = this.ctx.createBiquadFilter();
      encFilter.type = 'lowpass';
      encFilter.frequency.value = 260;
      encFilter.Q.value = 4.5;

      this.encircleGain = this.ctx.createGain();
      this.encircleGain.gain.value = 0.0;

      this.encircleOsc.connect(encFilter);
      encFilter.connect(this.encircleGain);
      this.encircleGain.connect(this.ctx.destination);
      this.encircleOsc.start();
    } catch (_) {
      this.initialized = false;
    }
  }

  setMuted(m) {
    this.muted = m;
    if (this.muted) {
      this.updateCombat(0, 0);
    }
  }

  updateCombat(clashIntensity, encircleIntensity) {
    if (!this.initialized || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    if (this.muted) {
      this.clashGain.gain.setTargetAtTime(0, now, 0.06);
      this.encircleGain.gain.setTargetAtTime(0, now, 0.06);
      return;
    }
    const cVol = Math.min(0.11, (clashIntensity / 280) * 0.11);
    const eVol = Math.min(0.16, (encircleIntensity / 55) * 0.16);
    this.clashGain.gain.setTargetAtTime(cVol, now, 0.07);
    this.encircleGain.gain.setTargetAtTime(eVol, now, 0.08);
    if (this.encircleOsc) {
      const pitch = 78 + Math.min(58, encircleIntensity * 0.9);
      this.encircleOsc.frequency.setTargetAtTime(pitch, now, 0.08);
    }
  }

  playTone(freq, duration = 0.12, type = 'triangle', vol = 0.12, slideTo = null) {
    if (this.muted || !this.initialized || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) {
      osc.frequency.exponentialRampToValueAtTime(slideTo, now + duration);
    }
    g.gain.setValueAtTime(vol, now);
    g.gain.exponentialRampToValueAtTime(0.0008, now + duration);
    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playStart() {
    this.playTone(220, 0.22, 'triangle', 0.13, 330);
    setTimeout(() => this.playTone(440, 0.28, 'sine', 0.12, 554), 90);
  }

  playVictory() {
    const notes = [330, 415.3, 493.88, 659.25];
    notes.forEach((n, idx) => {
      setTimeout(() => this.playTone(n, 0.34, 'triangle', 0.13), idx * 95);
    });
  }

  playDefeat() {
    const notes = [311.13, 277.18, 233.08, 185.0];
    notes.forEach((n, idx) => {
      setTimeout(() => this.playTone(n, 0.36, 'sawtooth', 0.09), idx * 110);
    });
  }

  playClick() {
    this.playTone(520, 0.055, 'sine', 0.07, 660);
  }

  playSurge() {
    this.playTone(190, 0.16, 'sine', 0.10, 420);
  }
}
