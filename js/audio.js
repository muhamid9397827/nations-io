/* Tiny WebAudio synthesizer — every sound is generated at runtime, no audio files needed. */

const NOTE = (semitonesFromA4) => 440 * Math.pow(2, semitonesFromA4 / 12);

export class Sfx {
  constructor() {
    this.enabled = true;
    this.ctx = null;
    this.master = null;
    this.noiseBuf = null;
    this.lastAt = {};
  }

  unlock() {
    if (!this.enabled) return null;
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      try {
        this.ctx = new AC();
        const comp = this.ctx.createDynamicsCompressor();
        comp.threshold.value = -18; comp.knee.value = 22; comp.ratio.value = 6; comp.attack.value = 0.004; comp.release.value = 0.18;
        this.master = this.ctx.createGain();
        this.master.gain.value = 0.52;
        this.master.connect(comp); comp.connect(this.ctx.destination);
        this._makeNoise();
      } catch (e) { this.ctx = null; return null; }
    }
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    return this.ctx;
  }

  setEnabled(on) {
    this.enabled = !!on;
    if (this.master) this.master.gain.value = this.enabled ? 0.52 : 0;
  }

  _makeNoise() {
    const len = this.ctx.sampleRate * 1.2;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.noiseBuf = buf;
  }

  _tone(o) {
    const ctx = this.ctx;
    const t0 = ctx.currentTime + (o.delay || 0);
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = o.type || 'sine';
    osc.frequency.setValueAtTime(Math.max(20, o.freq), t0);
    if (o.endFreq) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.endFreq), t0 + o.dur);
    const vol = Math.max(0.0001, o.vol ?? 0.15);
    const atk = o.attack ?? 0.008;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + atk);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + o.dur);
    let node = osc;
    if (o.lp) {
      const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = o.lp;
      node.connect(f); node = f;
    }
    node.connect(g); g.connect(this.master);
    osc.start(t0); osc.stop(t0 + o.dur + 0.03);
  }

  _noise(o) {
    const ctx = this.ctx;
    const t0 = ctx.currentTime + (o.delay || 0);
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const f = ctx.createBiquadFilter();
    f.type = o.filter || 'bandpass';
    f.frequency.setValueAtTime(o.freq || 1200, t0);
    if (o.endFreq) f.frequency.exponentialRampToValueAtTime(o.endFreq, t0 + o.dur);
    f.Q.value = o.q ?? 0.9;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0001, o.vol ?? 0.15), t0 + (o.attack ?? 0.005));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + o.dur);
    src.connect(f); f.connect(g); g.connect(this.master);
    src.start(t0); src.stop(t0 + o.dur + 0.03);
  }

  play(name, opt = {}) {
    if (!this.enabled) return;
    const ctx = this.unlock();
    if (!ctx) return;
    const now = performance.now();
    const throttle = { orb: 24, gold: 40, hit: 40, tick: 100, ui: 26, danger: 1400, capitalDown: 250, supplyCut: 120, collapse: 180 }[name] || 0;
    if (throttle && this.lastAt[name] && now - this.lastAt[name] < throttle) return;
    this.lastAt[name] = now;
    const combo = Math.min(8, Math.max(0, (opt.combo || 1) - 1));
    switch (name) {
      case 'ui':
        this._tone({ freq: 620, endFreq: 780, dur: 0.07, type: 'triangle', vol: 0.08 });
        break;
      case 'back':
        this._tone({ freq: 520, endFreq: 380, dur: 0.08, type: 'triangle', vol: 0.07 });
        break;
      case 'start':
        [0, 4, 7, 12].forEach((st, i) => this._tone({ freq: NOTE(st - 12), dur: 0.22, type: 'triangle', vol: 0.11, delay: i * 0.07 }));
        this._noise({ freq: 400, endFreq: 2600, dur: 0.35, vol: 0.06, delay: 0.05 });
        break;
      case 'orb':
        this._tone({ freq: NOTE(combo * 2 - 5), endFreq: NOTE(combo * 2 - 1), dur: 0.085, type: 'sine', vol: 0.085 });
        break;
      case 'gold':
        this._tone({ freq: NOTE(7 + combo), endFreq: NOTE(14 + combo), dur: 0.11, type: 'triangle', vol: 0.12 });
        this._tone({ freq: NOTE(14 + combo), endFreq: NOTE(19 + combo), dur: 0.14, type: 'sine', vol: 0.08, delay: 0.06 });
        break;
      case 'dash':
        this._noise({ freq: 480, endFreq: 2800, dur: 0.2, vol: 0.16, q: 0.7 });
        this._tone({ freq: 170, endFreq: 70, dur: 0.18, type: 'sawtooth', vol: 0.06, lp: 600 });
        break;
      case 'shield':
        this._tone({ freq: NOTE(-3), endFreq: NOTE(9), dur: 0.26, type: 'triangle', vol: 0.12 });
        this._tone({ freq: NOTE(9), endFreq: NOTE(9), dur: 0.32, type: 'sine', vol: 0.06, delay: 0.05 });
        break;
      case 'block':
        this._tone({ freq: 880, endFreq: 420, dur: 0.16, type: 'square', vol: 0.07, lp: 1800 });
        this._noise({ freq: 3200, endFreq: 1800, dur: 0.12, vol: 0.13, q: 1.3 });
        break;
      case 'clash':
        this._tone({ freq: 1200, endFreq: 300, dur: 0.16, type: 'sawtooth', vol: 0.07, lp: 2400 });
        this._noise({ freq: 2400, dur: 0.14, vol: 0.12, q: 2.4 });
        break;
      case 'steal':
        this._tone({ freq: 190, endFreq: 62, dur: 0.2, type: 'sine', vol: 0.22 });
        this._noise({ freq: 900, endFreq: 260, dur: 0.16, vol: 0.16, filter: 'lowpass' });
        this._tone({ freq: NOTE(combo), endFreq: NOTE(combo + 7), dur: 0.16, type: 'triangle', vol: 0.1, delay: 0.05 });
        break;
      case 'hurt':
        this._tone({ freq: 260, endFreq: 90, dur: 0.22, type: 'sawtooth', vol: 0.1, lp: 700 });
        break;
      case 'eliminate':
        this._noise({ freq: 1600, endFreq: 140, dur: 0.5, vol: 0.2, filter: 'lowpass' });
        this._tone({ freq: 330, endFreq: 55, dur: 0.5, type: 'sawtooth', vol: 0.13, lp: 900 });
        break;
      case 'power':
        [0, 5, 12, 17].forEach((st, i) => this._tone({ freq: NOTE(st - 5), dur: 0.16, type: 'triangle', vol: 0.11, delay: i * 0.055 }));
        break;
      case 'eventWarn':
        this._tone({ freq: 440, dur: 0.16, type: 'square', vol: 0.055, lp: 1600 });
        this._tone({ freq: 440, dur: 0.16, type: 'square', vol: 0.055, lp: 1600, delay: 0.24 });
        break;
      case 'eventStart':
        this._tone({ freq: 300, endFreq: 700, dur: 0.45, type: 'sawtooth', vol: 0.08, lp: 1400 });
        this._noise({ freq: 600, endFreq: 3000, dur: 0.5, vol: 0.1, delay: 0.08 });
        break;
      case 'meteorWarn':
        this._tone({ freq: 900, endFreq: 300, dur: 0.4, type: 'sine', vol: 0.09 });
        break;
      case 'meteorHit':
        this._noise({ freq: 260, endFreq: 60, dur: 0.55, vol: 0.3, filter: 'lowpass' });
        this._tone({ freq: 95, endFreq: 38, dur: 0.5, type: 'sine', vol: 0.24 });
        break;
      case 'tick':
        this._tone({ freq: 760, dur: 0.05, type: 'square', vol: 0.045, lp: 1800 });
        break;
      case 'claim': {
        // Pitch rises with claimed area; big/huge claims add a short fuller flourish.
        this._tone({ freq: NOTE(2 + combo), endFreq: NOTE(9 + combo), dur: 0.12, type: 'triangle', vol: 0.11 });
        this._tone({ freq: NOTE(9 + combo), endFreq: NOTE(14 + combo), dur: 0.16, type: 'sine', vol: 0.08, delay: 0.07 });
        this._noise({ freq: 500, endFreq: 2400, dur: 0.2, vol: 0.07, delay: 0.02 });
        if (opt.big) {
          this._tone({ freq: NOTE(5 + combo), dur: 0.2, type: 'triangle', vol: 0.075, delay: 0.11 });
          this._tone({ freq: NOTE(12 + combo), endFreq: NOTE(17 + combo), dur: 0.26, type: 'sine', vol: 0.07, delay: 0.16 });
          this._noise({ freq: 900, endFreq: 4200, dur: 0.34, vol: 0.075, delay: 0.05 });
        }
        if (opt.huge) {
          this._tone({ freq: NOTE(-5), endFreq: NOTE(0), dur: 0.42, type: 'sine', vol: 0.16, delay: 0.02 });
          this._tone({ freq: NOTE(19 + Math.min(5, combo * 0.4)), dur: 0.32, type: 'triangle', vol: 0.06, delay: 0.26 });
        }
        break;
      }
      case 'cut':
        this._tone({ freq: 980, endFreq: 240, dur: 0.16, type: 'sawtooth', vol: 0.08, lp: 2000 });
        this._noise({ freq: 2600, endFreq: 500, dur: 0.16, vol: 0.15, q: 1.8 });
        break;
      case 'combo':
        this._tone({ freq: NOTE(12 + combo), endFreq: NOTE(19 + combo), dur: 0.14, type: 'triangle', vol: 0.11 });
        break;
      case 'win':
        [0, 4, 7, 12, 16, 19, 24].forEach((st, i) => this._tone({ freq: NOTE(st - 12), dur: 0.38, type: 'triangle', vol: 0.13, delay: i * 0.095 }));
        this._tone({ freq: NOTE(0), dur: 1.1, type: 'sine', vol: 0.08, delay: 0.6 });
        break;
      case 'lose':
        [7, 4, 0, -5].forEach((st, i) => this._tone({ freq: NOTE(st - 12), dur: 0.32, type: 'triangle', vol: 0.11, delay: i * 0.14 }));
        break;
      case 'shieldBreak':
        this._tone({ freq: 520, endFreq: 180, dur: 0.22, type: 'triangle', vol: 0.08 });
        break;
      case 'danger':
        // Short two-tap warning; when a rival is inside actual cut range add a lower, tighter tap.
        this._tone({ freq: 660, dur: 0.06, type: 'sine', vol: 0.05 });
        this._tone({ freq: 660, dur: 0.06, type: 'sine', vol: 0.04, delay: 0.13 });
        if (opt.critical) {
          this._tone({ freq: 440, dur: 0.07, type: 'triangle', vol: 0.06, delay: 0.25 });
          this._tone({ freq: 520, dur: 0.06, type: 'sine', vol: 0.05, delay: 0.36 });
        }
        break;
      case 'rivalry':
        this._tone({ freq: 430, endFreq: 620, dur: 0.16, type: 'triangle', vol: 0.1 });
        this._tone({ freq: 620, endFreq: 470, dur: 0.16, type: 'triangle', vol: 0.075, delay: 0.12 });
        break;
      case 'rivalryDone':
        [0, 4, 7, 12, 16].forEach((st, i) => this._tone({ freq: NOTE(st), dur: 0.22, type: 'triangle', vol: 0.11, delay: i * 0.07 }));
        this._noise({ freq: 700, endFreq: 3200, dur: 0.3, vol: 0.06, delay: 0.03 });
        break;
      case 'supplyCut':
        this._tone({ freq: 760, endFreq: 190, dur: 0.2, type: 'triangle', vol: 0.09 });
        this._noise({ freq: 2600, endFreq: 420, dur: 0.24, vol: 0.14, q: 1.5 });
        break;
      case 'collapse':
        this._noise({ freq: 340, endFreq: 70, dur: 0.5, vol: 0.2, filter: 'lowpass' });
        this._tone({ freq: 120, endFreq: 46, dur: 0.46, type: 'sine', vol: 0.16 });
        break;
      case 'capitalDown':
        this._tone({ freq: 520, endFreq: 260, dur: 0.18, type: 'triangle', vol: 0.13 });
        this._tone({ freq: 260, endFreq: 86, dur: 0.34, type: 'sawtooth', vol: 0.1, lp: 1000, delay: 0.12 });
        this._noise({ freq: 1500, endFreq: 120, dur: 0.55, vol: 0.22, filter: 'lowpass', delay: 0.08 });
        this._tone({ freq: 98, endFreq: 42, dur: 0.5, type: 'sine', vol: 0.22, delay: 0.1 });
        break;
      default:
        this._tone({ freq: 500, dur: 0.06, type: 'triangle', vol: 0.06 });
    }
  }
}
