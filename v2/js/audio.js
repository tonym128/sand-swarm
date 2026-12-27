// PRISM SANDS — Procedural Web Audio Synthesizer (Zero External Assets)

export class PrismAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.masterGain = null;
    this.encOsc = null;
    this.encGain = null;
    this.encFilter = null;
    this.lastPopTime = 0;
  }

  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    try {
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.32;
      this.masterGain.connect(this.ctx.destination);

      // Continuous subtle prism harmonic hum for encirclement pressure
      this.encOsc = this.ctx.createOscillator();
      this.encOsc.type = 'sawtooth';
      this.encOsc.frequency.value = 110;

      this.encFilter = this.ctx.createBiquadFilter();
      this.encFilter.type = 'bandpass';
      this.encFilter.frequency.value = 420;
      this.encFilter.Q.value = 3.5;

      this.encGain = this.ctx.createGain();
      this.encGain.gain.value = 0.0;

      this.encOsc.connect(this.encFilter);
      this.encFilter.connect(this.encGain);
      this.encGain.connect(this.masterGain);
      this.encOsc.start();
    } catch {
      this.ctx = null;
    }
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.32, this.ctx.currentTime, 0.04);
    }
  }

  update(encirclementIntensity, recentKills, recentEncKills, anySurgeActive = false) {
    if (!this.ctx || this.muted || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;

    // Modulate encirclement / prism surge harmonic hum
    if (this.encGain && this.encOsc && this.encFilter) {
      const surgeBoost = anySurgeActive ? 0.09 : 0.0;
      const targetGain = (encirclementIntensity > 0.12 ? Math.min(0.24, encirclementIntensity * 0.28) : 0.0) + surgeBoost;
      this.encGain.gain.setTargetAtTime(targetGain, now, 0.08);
      this.encOsc.frequency.setTargetAtTime(110 + encirclementIntensity * 145 + (anySurgeActive ? 65 : 0), now, 0.08);
      this.encFilter.frequency.setTargetAtTime(360 + encirclementIntensity * 1200 + (anySurgeActive ? 450 : 0), now, 0.08);
    }

    // Crisp crystalline pops on grain eliminations (rate-limited for pleasant density)
    if ((recentKills > 0 || recentEncKills > 0) && now - this.lastPopTime > 0.045) {
      this.lastPopTime = now;
      const isEnc = recentEncKills > 0;
      this._playCrystalPop(isEnc, Math.min(1.0, (recentKills + recentEncKills * 2) * 0.12));
    }
  }

  _playCrystalPop(isEncirclement, intensity) {
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = isEncirclement ? 'triangle' : 'sine';
    const baseFreq = isEncirclement
      ? 680 + Math.random() * 520
      : 320 + Math.random() * 240;

    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * (isEncirclement ? 1.65 : 0.6), now + 0.075);

    const vol = (isEncirclement ? 0.16 : 0.08) * (0.5 + 0.5 * intensity);
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (isEncirclement ? 0.11 : 0.065));

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.12);
  }

  playMatchStart() {
    if (!this.ctx || this.muted) return;
    const notes = [330, 440, 659.25];
    const now = this.ctx.currentTime;
    notes.forEach((freq, idx) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      const t = now + idx * 0.075;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.16, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.25);
    });
  }

  playGameOver(victory) {
    if (!this.ctx || this.muted) return;
    const notes = victory ? [440, 554.37, 659.25, 880] : [392, 349.23, 311.13, 261.63];
    const now = this.ctx.currentTime;
    notes.forEach((freq, idx) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      const t = now + idx * 0.11;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.18, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.42);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.45);
    });
  }
}
