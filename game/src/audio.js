// Tiny generated sound kit: no audio files, everything is synthesised
// with WebAudio after the first user gesture.

export class SoundKit {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.sweepGain = null;
  }

  ensure() {
    if (this.ctx || typeof AudioContext === 'undefined') return;
    this.ctx = new AudioContext();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(this.ctx.destination);
    this.startSweepLoop();
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }

  tone(freq, dur, type = 'sine', gain = 0.16, slideTo = null) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g).connect(this.master);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  noiseBuffer() {
    if (this._noise) return this._noise;
    const len = this.ctx.sampleRate;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    this._noise = buf;
    return buf;
  }

  startSweepLoop() {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer();
    src.loop = true;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 2400;
    filter.Q.value = 0.7;
    this.sweepGain = this.ctx.createGain();
    this.sweepGain.gain.value = 0;
    src.connect(filter).connect(this.sweepGain).connect(this.master);
    src.start();
  }

  setSweep(level) {
    if (!this.ctx || !this.sweepGain) return;
    const target = this.muted ? 0 : Math.min(0.14, level * 0.14);
    this.sweepGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.06);
  }

  release(power) {
    this.tone(180 + power * 0.25, 0.22, 'triangle', 0.1, 90);
  }

  clack(strength) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer();
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 1400;
    const g = this.ctx.createGain();
    const vol = Math.min(0.5, 0.08 + strength / 420);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
    src.connect(filter).connect(g).connect(this.master);
    src.start(t, Math.random() * 0.5);
    src.stop(t + 0.12);
    this.tone(620, 0.07, 'sine', vol * 0.35, 380);
  }

  chime(good) {
    if (good) {
      this.tone(659, 0.18, 'sine', 0.14);
      setTimeout(() => this.tone(988, 0.28, 'sine', 0.14), 110);
    } else {
      this.tone(330, 0.25, 'sine', 0.1, 247);
    }
  }

  click() {
    this.tone(840, 0.05, 'square', 0.035);
  }

  // Crowd swell for a big take-out: filtered noise that rises and falls.
  cheer(big = false) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer();
    src.loop = true;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(700, t);
    filter.frequency.exponentialRampToValueAtTime(1300, t + 0.35);
    filter.Q.value = 0.55;
    const g = this.ctx.createGain();
    const peak = big ? 0.3 : 0.17;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + 0.3);
    g.gain.exponentialRampToValueAtTime(0.0001, t + (big ? 1.9 : 1.1));
    src.connect(filter).connect(g).connect(this.master);
    src.start(t, Math.random() * 0.4);
    src.stop(t + (big ? 2 : 1.2));
  }

  // Trophy fanfare: a little brass-ish arpeggio, all oscillators.
  fanfare() {
    if (!this.ctx || this.muted) return;
    const notes = [523, 659, 784, 1047, 784, 1047];
    notes.forEach((freq, i) => {
      setTimeout(() => this.tone(freq, i === notes.length - 1 ? 0.7 : 0.24, 'triangle', 0.16), i * 165);
    });
    this.cheer(true);
  }
}
