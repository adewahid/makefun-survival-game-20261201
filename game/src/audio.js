// Frostpine — tiny synthesized sound effects (WebAudio, no audio files).
// Every sound is an oscillator/noise burst composed here, so the game ships
// zero audio assets and makes no network request.
export class Sfx {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  ensure() {
    if (!this.ctx) {
      try { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { this.ctx = null; }
    }
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
  }

  tone(freq, dur, type = 'sine', vol = 0.12, slideTo = null) {
    if (this.muted || !this.ctx) return;
    const t0 = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t0);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g).connect(this.ctx.destination);
    o.start(t0); o.stop(t0 + dur + 0.02);
  }

  noise(dur, vol = 0.1, lowpass = 1200) {
    if (this.muted || !this.ctx) return;
    const t0 = this.ctx.currentTime;
    const len = Math.floor(this.ctx.sampleRate * dur);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass'; f.frequency.value = lowpass;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f).connect(g).connect(this.ctx.destination);
    src.start(t0);
  }

  chop() { this.noise(0.09, 0.16, 900); this.tone(140, 0.08, 'square', 0.06, 70); }
  pickup() { this.tone(620, 0.09, 'sine', 0.1, 940); }
  eat() { this.tone(300, 0.12, 'triangle', 0.1, 180); this.tone(420, 0.1, 'triangle', 0.07, 260); }
  build() { this.noise(0.18, 0.14, 700); this.tone(220, 0.16, 'triangle', 0.09, 330); }
  fire() { this.noise(0.35, 0.07, 500); this.tone(90, 0.3, 'sine', 0.06, 60); }
  hurt() { this.tone(220, 0.18, 'sawtooth', 0.1, 110); }
  wolfDie() { this.tone(300, 0.35, 'sawtooth', 0.09, 60); }
  howl() { this.tone(520, 0.9, 'sine', 0.05, 780); this.tone(780, 0.7, 'sine', 0.03, 520); }
  win() { [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => this.tone(f, 0.35, 'triangle', 0.1), i * 140)); }
  lose() { [400, 320, 240, 160].forEach((f, i) => setTimeout(() => this.tone(f, 0.4, 'triangle', 0.09), i * 160)); }
}
