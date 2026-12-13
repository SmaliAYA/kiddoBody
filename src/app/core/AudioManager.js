/**
 * Fully procedural audio (Web Audio API): no audio files needed, nothing to download or license.
 *  - music    : soft pentatonic loop over a 4-chord progression
 *  - ambience : wind (filtered noise) + occasional bird chirps
 *  - sfx      : click, hover, collect, error, unlock, success
 * Browsers only allow sound after a user gesture, so call unlock() from the first click/key.
 */
const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);

// C – Am – F – G, one chord every 8 steps (a step = half a second).
const CHORDS = [
  { root: 48, tones: [0, 4, 7] },
  { root: 45, tones: [0, 3, 7] },
  { root: 41, tones: [0, 4, 7] },
  { root: 43, tones: [0, 4, 7] },
];
const PENTATONIC = [0, 2, 4, 7, 9, 12, 14];

export class AudioManager {
  constructor(save) {
    this.save = save;
    this.ctx = null;
    this.unlocked = false;
    this._timers = [];
    this._step = 0;
    this._nextTime = 0;
  }

  get muted() { return this.save.settings.muted; }

  /** Create/resume the AudioContext. Safe to call many times. */
  unlock() {
    if (this.unlocked) {
      if (this.ctx?.state === 'suspended') this.ctx.resume();
      return;
    }
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    try {
      this.ctx = new Ctx();
      this.master = this.ctx.createGain();
      this.musicGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();
      this.ambGain = this.ctx.createGain();
      this.musicGain.connect(this.master);
      this.sfxGain.connect(this.master);
      this.ambGain.connect(this.master);
      this.master.connect(this.ctx.destination);
      this.applySettings();
      this.unlocked = true;
      if (this.ctx.state === 'suspended') this.ctx.resume();
      this._startMusic();
      this._startAmbience();
    } catch (err) {
      console.warn('[AudioManager] Web Audio unavailable.', err);
      this.ctx = null;
    }
  }

  /** Push the saved settings (mute / volumes) to the gain nodes. */
  applySettings() {
    if (!this.ctx) return;
    const { muted, music, sfx } = this.save.settings;
    const t = this.ctx.currentTime;
    this.master.gain.cancelScheduledValues(t);
    this.master.gain.setTargetAtTime(muted ? 0 : 1, t, 0.05);
    this.musicGain.gain.setTargetAtTime(0.22 * music, t, 0.05);
    this.ambGain.gain.setTargetAtTime(0.5 * music + 0.1, t, 0.05);
    this.sfxGain.gain.setTargetAtTime(0.5 * sfx, t, 0.05);
  }

  setMuted(muted) {
    this.save.setSetting('muted', muted);
    this.applySettings();
    if (!muted) this.unlock();
  }

  toggleMuted() { this.setMuted(!this.muted); return this.muted; }

  // ── sound effects ─────────────────────────────────────────────────────────
  play(name) {
    if (!this.ctx || this.muted) return;
    const fx = {
      click: () => this._tone({ f: 520, f2: 760, d: 0.09, type: 'triangle', v: 0.5 }),
      hover: () => this._tone({ f: 880, d: 0.04, type: 'sine', v: 0.18 }),
      back: () => this._tone({ f: 600, f2: 380, d: 0.12, type: 'triangle', v: 0.45 }),
      select: () => { this._tone({ f: 660, d: 0.08, type: 'triangle', v: 0.4 }); this._tone({ f: 990, d: 0.12, type: 'triangle', v: 0.4, delay: 0.07 }); },
      collect: () => { this._tone({ f: 784, d: 0.08, v: 0.45 }); this._tone({ f: 1175, d: 0.14, v: 0.45, delay: 0.06 }); },
      pop: () => { this._tone({ f: 620, f2: 1250, d: 0.1, type: 'sine', v: 0.5 }); this._tone({ f: 1500, d: 0.05, v: 0.2, delay: 0.06 }); },
      oops: () => this._tone({ f: 330, f2: 230, d: 0.2, type: 'triangle', v: 0.3 }),
      flip: () => this._tone({ f: 420, f2: 700, d: 0.08, type: 'triangle', v: 0.35 }),
      error: () => this._tone({ f: 220, f2: 140, d: 0.22, type: 'sawtooth', v: 0.25 }),
      unlock: () => [523, 659, 784, 1047].forEach((f, i) => this._tone({ f, d: 0.18, v: 0.4, delay: i * 0.09 })),
      success: () => [523, 659, 784, 1047, 1319].forEach((f, i) => this._tone({ f, d: 0.28, type: 'triangle', v: 0.45, delay: i * 0.12 })),
    };
    (fx[name] ?? fx.click)();
  }

  _tone({ f, f2, d = 0.15, type = 'sine', v = 0.4, delay = 0 }) {
    const ctx = this.ctx;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(f, t0);
    if (f2) osc.frequency.exponentialRampToValueAtTime(f2, t0 + d);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(v, t0 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + d);
    osc.connect(g).connect(this.sfxGain);
    osc.start(t0);
    osc.stop(t0 + d + 0.05);
  }

  // ── music ─────────────────────────────────────────────────────────────────
  _startMusic() {
    this._step = 0;
    this._nextTime = this.ctx.currentTime + 0.1;
    const schedule = () => {
      if (!this.ctx) return;
      while (this._nextTime < this.ctx.currentTime + 0.8) {
        this._musicStep(this._step, this._nextTime);
        this._nextTime += 0.5;
        this._step++;
      }
    };
    schedule();
    this._timers.push(setInterval(schedule, 250));
  }

  _musicStep(step, time) {
    const chord = CHORDS[Math.floor(step / 8) % CHORDS.length];
    if (step % 8 === 0) {
      chord.tones.forEach((tone) => this._note(midi(chord.root + tone), time, 4.2, 'triangle', 0.5, 0.9));
      this._note(midi(chord.root - 12), time, 3.6, 'sine', 0.6, 0.4);
    }
    if (Math.random() < 0.55) {
      const pitch = chord.root + 24 + PENTATONIC[Math.floor(Math.random() * PENTATONIC.length)];
      this._note(midi(pitch), time, 0.9, 'sine', 0.35, 0.02);
    }
  }

  _note(freq, time, dur, type, vol, attack) {
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(vol * 0.35, time + Math.max(0.01, attack));
    g.gain.exponentialRampToValueAtTime(0.0001, time + dur);
    osc.connect(g).connect(this.musicGain);
    osc.start(time);
    osc.stop(time + dur + 0.05);
  }

  // ── ambience ──────────────────────────────────────────────────────────────
  _startAmbience() {
    const ctx = this.ctx;
    const length = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 420;
    filter.Q.value = 0.6;
    const wind = ctx.createGain();
    wind.gain.value = 0.05;
    const lfo = ctx.createOscillator();
    const lfoDepth = ctx.createGain();
    lfo.frequency.value = 0.12;
    lfoDepth.gain.value = 0.03;
    lfo.connect(lfoDepth).connect(wind.gain);
    noise.connect(filter).connect(wind).connect(this.ambGain);
    noise.start();
    lfo.start();

    const chirp = () => {
      if (!this.ctx) return;
      if (!this.muted) {
        const base = 2200 + Math.random() * 1400;
        const count = 2 + Math.floor(Math.random() * 3);
        for (let i = 0; i < count; i++) {
          const t0 = ctx.currentTime + i * 0.11;
          const osc = ctx.createOscillator();
          const g = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(base, t0);
          osc.frequency.exponentialRampToValueAtTime(base * 1.35, t0 + 0.07);
          g.gain.setValueAtTime(0.0001, t0);
          g.gain.exponentialRampToValueAtTime(0.12, t0 + 0.015);
          g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.09);
          osc.connect(g).connect(this.ambGain);
          osc.start(t0);
          osc.stop(t0 + 0.12);
        }
      }
      this._timers.push(setTimeout(chirp, 3500 + Math.random() * 5000));
    };
    this._timers.push(setTimeout(chirp, 2000));
  }

  dispose() {
    this._timers.forEach((id) => { clearInterval(id); clearTimeout(id); });
    this._timers.length = 0;
    this.ctx?.close();
    this.ctx = null;
    this.unlocked = false;
  }
}
