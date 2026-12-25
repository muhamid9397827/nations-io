/*
 * NATIONS.IO canvas renderer: arena, flags, shields, orbs, power-ups, meteors and FX.
 * Works with a Sim instance (solo / attract) or a snapshot-backed scene (multiplayer).
 */
import { FLAG_IMAGES, flagPath } from './flags.js';

const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;

export const THEMES = [
  {
    name: 'emerald', bg0: '#04130f', bg1: '#06101f', arena0: '#0b2b2a', arena1: '#071a26', arena2: '#050d18',
    grid: 'rgba(110, 255, 205, 0.075)', ring: '#5ff0a8', ring2: '#b9ffe1', glow: 'rgba(95, 240, 168, 0.5)',
    accent: '#6fffc8', danger: '#ff7b8f',
  },
  {
    name: 'royal', bg0: '#050d1f', bg1: '#040817', arena0: '#0c2345', arena1: '#081730', arena2: '#050d1e',
    grid: 'rgba(120, 190, 255, 0.08)', ring: '#5ee7ff', ring2: '#c5f6ff', glow: 'rgba(94, 231, 255, 0.5)',
    accent: '#7df0ff', danger: '#ff7b8f',
  },
  {
    name: 'sunset', bg0: '#1a0d08', bg1: '#0a0b18', arena0: '#3a1d14', arena1: '#1b1420', arena2: '#0a0c17',
    grid: 'rgba(255, 195, 120, 0.075)', ring: '#ffb347', ring2: '#ffe3ae', glow: 'rgba(255, 159, 67, 0.5)',
    accent: '#ffc266', danger: '#ff6b81',
  },
  {
    name: 'violet', bg0: '#110a22', bg1: '#070b1a', arena0: '#241647', arena1: '#130f2c', arena2: '#070a18',
    grid: 'rgba(185, 165, 255, 0.08)', ring: '#b39bff', ring2: '#e6ddff', glow: 'rgba(155, 140, 255, 0.5)',
    accent: '#c9b8ff', danger: '#ff7b9c',
  },
  {
    name: 'crimson', bg0: '#1a0811', bg1: '#080a16', arena0: '#321327', arena1: '#140d20', arena2: '#080a15',
    grid: 'rgba(255, 150, 175, 0.075)', ring: '#ff7b8f', ring2: '#ffd3da', glow: 'rgba(255, 107, 129, 0.48)',
    accent: '#ff9fb0', danger: '#ffb347',
  },
];

const POWER_COLORS = { overdrive: '#ff9f43', aegis: '#ffd166', magnet: '#5ad1ff', surge: '#7dffb2' };
const POWER_ICONS = { overdrive: 'bolt', aegis: 'shield', magnet: 'magnet', surge: 'plus' };

function hashSeed(seed) {
  let h = (seed >>> 0) || 1;
  h ^= h >>> 16; h = Math.imul(h, 0x7feb352d); h ^= h >>> 15; h = Math.imul(h, 0x846ca68b); h ^= h >>> 16;
  return h >>> 0;
}

function roundRectPath(ctx, x, y, w, h, r) {
  const rr = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function makeOrbSprite(color, inner = '#ffffff') {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 31);
  g.addColorStop(0, 'rgba(255,255,255,0.95)');
  g.addColorStop(0.14, inner);
  g.addColorStop(0.26, color);
  g.addColorStop(0.46, hexA(color, 0.34));
  g.addColorStop(0.75, hexA(color, 0.1));
  g.addColorStop(1, hexA(color, 0));
  x.fillStyle = g;
  x.fillRect(0, 0, 64, 64);
  return c;
}

function hexA(hex, a) {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
}

function makePowerSprite(type) {
  const c = document.createElement('canvas');
  c.width = c.height = 80;
  const x = c.getContext('2d');
  const col = POWER_COLORS[type];
  const glow = x.createRadialGradient(40, 40, 4, 40, 40, 39);
  glow.addColorStop(0, hexA(col, 0.5)); glow.addColorStop(0.5, hexA(col, 0.18)); glow.addColorStop(1, hexA(col, 0));
  x.fillStyle = glow; x.fillRect(0, 0, 80, 80);
  // Hexagonal core
  x.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = -Math.PI / 2 + i * Math.PI / 3;
    const px = 40 + Math.cos(a) * 24, py = 40 + Math.sin(a) * 24;
    if (i === 0) x.moveTo(px, py); else x.lineTo(px, py);
  }
  x.closePath();
  x.fillStyle = 'rgba(8, 14, 28, 0.9)';
  x.fill();
  const g2 = x.createLinearGradient(20, 20, 60, 60);
  g2.addColorStop(0, '#ffffff'); g2.addColorStop(0.35, col); g2.addColorStop(1, hexA(col, 0.65));
  x.strokeStyle = g2; x.lineWidth = 2.6; x.stroke();
  x.fillStyle = '#ffffff';
  x.strokeStyle = '#ffffff';
  const icon = POWER_ICONS[type];
  if (icon === 'bolt') {
    x.beginPath(); x.moveTo(44, 22); x.lineTo(31, 41); x.lineTo(39, 41); x.lineTo(35, 58); x.lineTo(50, 37); x.lineTo(42, 37); x.closePath(); x.fillStyle = col; x.fill();
  } else if (icon === 'shield') {
    x.beginPath(); x.moveTo(40, 23); x.lineTo(54, 28); x.lineTo(54, 40); x.quadraticCurveTo(53, 51, 40, 57); x.quadraticCurveTo(27, 51, 26, 40); x.lineTo(26, 28); x.closePath(); x.fillStyle = col; x.fill();
  } else if (icon === 'magnet') {
    x.lineWidth = 7; x.lineCap = 'butt'; x.strokeStyle = col;
    x.beginPath(); x.arc(40, 38, 12, 0, Math.PI, false); x.lineTo(28, 28); x.moveTo(52, 38); x.lineTo(52, 28); x.stroke();
    x.fillStyle = '#fff'; x.fillRect(24.5, 24, 7, 4); x.fillRect(48.5, 24, 7, 4);
  } else {
    x.fillStyle = col; roundRectPath(x, 36, 25, 8, 30, 3); x.fill(); roundRectPath(x, 25, 36, 30, 8, 3); x.fill();
  }
  return c;
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.W = 1; this.H = 1; this.dpr = 1;
    this.sprites = {
      orb: makeOrbSprite('#7cf5d2'),
      gold: makeOrbSprite('#ffd166', '#fff3c4'),
      tempGold: makeOrbSprite('#ffe08a', '#fff8dd'),
    };
    for (const k of Object.keys(POWER_COLORS)) this.sprites['pw_' + k] = makePowerSprite(k);
    this.flags = {};
    this.fx = [];
    this.rings = [];
    this.texts = [];
    this.trails = [];
    this.flashColor = '#ffffff';
    this.flashAlpha = 0;
    this.shakeAmp = 0;
    this.cam = { x: 0, y: 0, zoom: 0.9, snap: true };
    this.theme = THEMES[1];
    this.seedHash = 1;
    this.time = 0;
    this.attract = true;
    this.visibleIds = new Set();
    this._boundResize = () => this.resize();
    window.addEventListener('resize', this._boundResize);
    window.addEventListener('orientationchange', this._boundResize);
    this.resize();
  }

  resize() {
    const c = this.canvas;
    const w = Math.max(1, c.clientWidth || window.innerWidth || 1);
    const h = Math.max(1, c.clientHeight || window.innerHeight || 1);
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const pw = Math.round(w * dpr), ph = Math.round(h * dpr);
    if (c.width !== pw || c.height !== ph) { c.width = pw; c.height = ph; }
    this.W = w; this.H = h; this.dpr = dpr;
  }

  reset(seed, snap = true) {
    this.seedHash = hashSeed(seed);
    this.fx.length = 0; this.rings.length = 0; this.texts.length = 0; this.trails.length = 0;
    this.flashAlpha = 0; this.shakeAmp = 0;
    if (snap) this.cam.snap = true;
  }

  shake(amount) { this.shakeAmp = Math.min(22, Math.max(this.shakeAmp, amount)); }
  flash(color, alpha) { this.flashColor = color; this.flashAlpha = Math.max(this.flashAlpha, alpha); }

  screenToWorld(sx, sy) {
    return { x: this.cam.x + (sx - this.W / 2) / this.cam.zoom, y: this.cam.y + (sy - this.H / 2) / this.cam.zoom };
  }

  /* ------------------------------------------------------------- FX spawners */
  burst(x, y, color, n = 10, speed = 220, size = 3, life = 0.5) {
    if (this.fx.length > 420) this.fx.splice(0, this.fx.length - 420 + n);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU, s = speed * (0.3 + Math.random() * 0.8);
      this.fx.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: life * (0.6 + Math.random() * 0.7), max: life, size: size * (0.6 + Math.random() * 0.8), color, drag: 2.8 });
    }
  }

  streaks(x, y, dx, dy, color, n = 8) {
    for (let i = 0; i < n; i++) {
      const a = Math.atan2(dy, dx) + Math.PI + (Math.random() - 0.5) * 0.9;
      const s = 150 + Math.random() * 280;
      this.fx.push({ x: x + (Math.random() - 0.5) * 30, y: y + (Math.random() - 0.5) * 30, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.32 + Math.random() * 0.22, max: 0.5, size: 2 + Math.random() * 2.5, color, drag: 3.2 });
    }
  }

  ring(x, y, r0, r1, color, life = 0.45, width = 3) {
    if (this.rings.length > 40) this.rings.shift();
    this.rings.push({ x, y, r0, r1, color, life, max: life, width });
  }

  text(x, y, str, color = '#ffffff', size = 14, life = 1.0) {
    if (this.texts.length > 36) this.texts.shift();
    this.texts.push({ x, y, str: String(str), color, size, life, max: life, vy: -54, vx: (Math.random() - 0.5) * 16 });
  }

  handleEvents(events, localId, sfx) {
    if (!events || !events.length) return;
    const isLocal = (id) => id != null && localId != null && String(id) === String(localId);
    let localSound = null;
    for (const e of events) {
      switch (e.type) {
        case 'orb': {
          if (isLocal(e.id)) {
            this.burst(e.x, e.y, '#8dffe0', 4, 130, 2.2, 0.35);
            if (e.combo >= 2) this.text(e.x, e.y - 14, `+${e.amount}`, '#a9ffe8', 12 + Math.min(4, e.combo), 0.6);
            if (e.combo >= 3 && !localSound) localSound = { name: 'combo', combo: e.combo };
          }
          break;
        }
        case 'gold': {
          if (isLocal(e.id)) {
            this.burst(e.x, e.y, '#ffe08a', 12, 220, 3, 0.55);
            this.ring(e.x, e.y, 10, 58, '#ffd166', 0.45, 3);
            this.text(e.x, e.y - 18, `+${e.amount}`, '#ffe08a', 17, 0.85);
          }
          break;
        }
        case 'dash': {
          if (isLocal(e.id)) this.streaks(e.x, e.y, e.dx, e.dy, '#a5f3ff', 9);
          else this.streaks(e.x, e.y, e.dx, e.dy, 'rgba(180,220,255,0.55)', 4);
          break;
        }
        case 'shield': {
          if (isLocal(e.id)) { this.ring(e.x, e.y, 24, 84, '#5ee7ff', 0.5, 3); this.text(e.x, e.y - 44, 'SHIELD', '#a7f3ff', 12, 0.65); }
          break;
        }
        case 'block': {
          this.ring(e.x, e.y, 16, 78, '#9fefff', 0.4, 4);
          this.burst(e.x, e.y, '#c7f7ff', 10, 260, 2.6, 0.45);
          if (isLocal(e.id) || isLocal(e.by)) {
            this.text(e.x, e.y - 34, e._blockText || '', '#c7f7ff', 14, 0.7);
            this.shake(5);
          }
          break;
        }
        case 'clash': {
          this.burst(e.x, e.y, '#ffd166', 14, 320, 3, 0.45);
          this.ring(e.x, e.y, 12, 70, '#ffd166', 0.35, 3);
          this.text(e.x, e.y - 36, e._clashText || '', '#ffe4a3', 14, 0.7);
          this.shake(7);
          break;
        }
        case 'steal': {
          const mine = isLocal(e.id), hurt = isLocal(e.victim);
          this.burst(e.x, e.y, '#ffd166', mine || hurt ? 18 : 7, 320, 3.2, 0.55);
          this.ring(e.x, e.y, 10, 74, mine ? '#7dffcf' : '#ffd166', 0.38, 3.5);
          if (mine) {
            this.text(e.x, e.y - 34, `+${e.amount}`, '#8dffd2', 20, 0.95);
            this.flash('#7dffcf', 0.1); this.shake(6);
          } else if (hurt) {
            this.text(e.x, e.y - 34, `-${e.amount}`, '#ff7b8f', 21, 0.95);
            this.flash('#ff5b78', 0.26); this.shake(14);
          } else {
            this.text(e.x, e.y - 30, `-${e.amount}`, '#ffb3bf', 12, 0.65);
          }
          break;
        }
        case 'eliminate': {
          this.burst(e.x, e.y, '#ffffff', 26, 380, 3.6, 0.7);
          this.burst(e.x, e.y, '#ff8a9c', 18, 280, 3, 0.8);
          this.ring(e.x, e.y, 18, 150, '#ffffff', 0.6, 4);
          this.ring(e.x, e.y, 10, 96, '#ff8a9c', 0.5, 3);
          const d = Math.hypot(e.x - this.cam.x, e.y - this.cam.y);
          this.shake(clamp(18 - d / 60, 3, 16));
          break;
        }
        case 'power': {
          const col = POWER_COLORS[e.power] || '#ffffff';
          const mine = isLocal(e.id);
          this.ring(e.x, e.y, 20, 110, col, 0.55, 4);
          this.burst(e.x, e.y, col, mine ? 22 : 10, 300, 3.2, 0.65);
          if (mine) {
            this.flash(col, 0.14);
            this.text(e.x, e.y - 40, e._powerName || '', col, 18, 1.0);
          }
          break;
        }
        case 'meteor': {
          this.ring(e.x, e.y, e.r * 0.5, e.r * 1.5, '#ff8a6b', 0.55, 5);
          this.ring(e.x, e.y, e.r * 0.2, e.r * 1.1, '#ffe0a3', 0.4, 4);
          this.burst(e.x, e.y, '#ffb36b', 26, 440, 4, 0.65);
          this.burst(e.x, e.y, '#ff6b6b', 18, 300, 3.4, 0.8);
          const d = Math.hypot(e.x - this.cam.x, e.y - this.cam.y);
          this.shake(clamp(24 - d / 55, 4, 21));
          break;
        }
        case 'meteorHit': {
          if (isLocal(e.id)) {
            this.text(e.x, e.y - 36, `-${e.amount}`, '#ff8a9c', 21, 0.95);
            this.flash('#ff5b78', 0.3); this.shake(15);
          } else this.text(e.x, e.y - 30, `-${e.amount}`, '#ffb3bf', 12, 0.6);
          this.burst(e.x, e.y, '#ff9f6b', 10, 240, 3, 0.5);
          break;
        }
        case 'meteorBlock': {
          this.ring(e.x, e.y, 20, 96, '#9fefff', 0.45, 4);
          this.burst(e.x, e.y, '#c7f7ff', 12, 260, 3, 0.5);
          break;
        }
        default: break;
      }
    }
    if (localSound && sfx) sfx.play(localSound.name, { combo: localSound.combo });
  }

  /* ---------------------------------------------------------------- camera */
  _computeCamera(scene, opts) {
    const W = this.W, H = this.H;
    const attract = !!opts.attract;
    let R = scene.radius || 900;
    let target = null;
    const selfId = scene.selfId;
    let self = null;
    if (selfId != null && scene.players) self = scene.players.find((p) => String(p.id) === String(selfId));
    if (attract) {
      let leader = null;
      for (const p of scene.players || []) {
        if (!p.alive) continue;
        if (!leader || p.energy > leader.energy) leader = p;
      }
      target = leader || { x: 0, y: 0 };
    } else if (self && self.alive) target = self;
    else {
      let leader = null;
      for (const p of scene.players || []) {
        if (!p.alive) continue;
        if (!leader || p.energy > leader.energy) leader = p;
      }
      target = leader || { x: 0, y: 0 };
    }
    let zoom;
    if (attract) {
      zoom = clamp((Math.min(W, H) * 0.5) / Math.max(R * 1.05, 260), 0.22, 0.85);
    } else {
      zoom = clamp(Math.min(W, H) / 840, 0.56, 1.08);
      // Pull the zoom back slightly as the ring closes, so the edge stays readable.
      if (W < 720) zoom *= 0.96;
    }
    return { tx: target.x, ty: target.y, zoom, attract };
  }

  _updateCamera(target, dt, instant = false) {
    const c = this.cam;
    if (instant || c.snap) {
      c.x = target.tx; c.y = target.ty; c.zoom = target.zoom; c.snap = false;
      return;
    }
    const k = 1 - Math.exp(-7.5 * dt);
    c.x += (target.tx - c.x) * k;
    c.y += (target.ty - c.y) * k;
    c.zoom += (target.zoom - c.zoom) * (1 - Math.exp(-4 * dt));
  }

  /* ------------------------------------------------------------- update FX */
  stepFx(dt) {
    this.time += dt;
    if (this.shakeAmp > 0.05) this.shakeAmp *= Math.exp(-7 * dt); else this.shakeAmp = 0;
    if (this.flashAlpha > 0.002) this.flashAlpha = Math.max(0, this.flashAlpha - dt * 1.9); else this.flashAlpha = 0;
    for (let i = this.fx.length - 1; i >= 0; i--) {
      const p = this.fx[i];
      p.life -= dt;
      if (p.life <= 0) { this.fx.splice(i, 1); continue; }
      p.x += p.vx * dt; p.y += p.vy * dt;
      const d = Math.exp(-(p.drag || 2.6) * dt);
      p.vx *= d; p.vy *= d;
    }
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i]; r.life -= dt; if (r.life <= 0) this.rings.splice(i, 1);
    }
    for (let i = this.texts.length - 1; i >= 0; i--) {
      const s = this.texts[i]; s.life -= dt; if (s.life <= 0) { this.texts.splice(i, 1); continue; }
      s.y += s.vy * dt; s.x += s.vx * dt; s.vy *= Math.exp(-1.8 * dt);
    }
  }

  /* ----------------------------------------------------------------- render */
  render(scene, opts = {}, dt = 0.016) {
    const ctx = this.ctx;
    const W = this.W, H = this.H;
    const attract = !!opts.attract;
    if (this.attract !== attract) { this.attract = attract; this.cam.snap = true; }
    if (this._seed !== scene.seed) {
      this._seed = scene.seed;
      this.seedHash = hashSeed(scene.seed);
      this.cam.snap = true;
    }
    const TH = THEMES[this.seedHash % THEMES.length];
    this.theme = TH;
    const R = scene.radius || 900;

    const camTarget = this._computeCamera(scene, opts);
    this._updateCamera(camTarget, dt, camTarget.attract && this.cam.snap);
    const z = this.cam.zoom;
    const sx = (this.shakeAmp ? (Math.random() - 0.5) * 2 * this.shakeAmp : 0);
    const sy = (this.shakeAmp ? (Math.random() - 0.5) * 2 * this.shakeAmp : 0);
    const camX = this.cam.x + sx / z, camY = this.cam.y + sy / z;
    const w2sX = (x) => (x - camX) * z + W / 2;
    const w2sY = (y) => (y - camY) * z + H / 2;
    const t = scene.time || 0;

    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    // Background gradient (screen space)
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, TH.bg0); bg.addColorStop(1, TH.bg1);
    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);

    // Ambient distant glow behind the arena
    const cx = w2sX(0), cy = w2sY(0), ringS = R * z;
    const outerGlow = ctx.createRadialGradient(cx, cy, ringS * 0.55, cx, cy, ringS * 1.6);
    outerGlow.addColorStop(0, hexA(TH.ring, 0.11));
    outerGlow.addColorStop(0.6, hexA(TH.ring, 0.035));
    outerGlow.addColorStop(1, hexA(TH.ring, 0));
    ctx.fillStyle = outerGlow;
    ctx.fillRect(0, 0, W, H);

    // ---------------- Arena body
    ctx.save();
    ctx.beginPath(); ctx.arc(cx, cy, ringS, 0, TAU);
    const ag = ctx.createRadialGradient(cx, cy, 0, cx, cy, ringS);
    ag.addColorStop(0, TH.arena0); ag.addColorStop(0.62, TH.arena1); ag.addColorStop(1, TH.arena2);
    ctx.fillStyle = ag; ctx.fill();
    ctx.restore();

    // Grid clipped to arena
    ctx.save();
    ctx.beginPath(); ctx.arc(cx, cy, ringS, 0, TAU); ctx.clip();
    const gridStep = 110;
    const halfW = W / 2 / z + gridStep, halfH = H / 2 / z + gridStep;
    const startX = Math.floor((camX - halfW) / gridStep) * gridStep;
    const endX = camX + halfW;
    const startY = Math.floor((camY - halfH) / gridStep) * gridStep;
    const endY = camY + halfH;
    ctx.strokeStyle = TH.grid; ctx.lineWidth = 1;
    ctx.beginPath();
    for (let gx = startX; gx <= endX; gx += gridStep) { const X = w2sX(gx); ctx.moveTo(X, 0); ctx.lineTo(X, H); }
    for (let gy = startY; gy <= endY; gy += gridStep) { const Y = w2sY(gy); ctx.moveTo(0, Y); ctx.lineTo(W, Y); }
    ctx.stroke();
    // Soft inner edge warning gradient
    const edge = ctx.createRadialGradient(cx, cy, Math.max(0, ringS - 130 * z), cx, cy, ringS);
    edge.addColorStop(0, 'rgba(255, 90, 110, 0)');
    edge.addColorStop(1, 'rgba(255, 90, 110, 0.12)');
    ctx.fillStyle = edge;
    ctx.fillRect(cx - ringS, cy - ringS, ringS * 2, ringS * 2);
    ctx.restore();

    // Ambient dust motes
    ctx.save();
    ctx.fillStyle = hexA(TH.ring2, 0.5);
    for (let i = 0; i < 26; i++) {
      const h = (this.seedHash + i * 7919) >>> 0;
      const a = ((h % 360) / 180) * Math.PI + t * 0.01 * (((h >> 9) % 3) + 1);
      const rad = (0.15 + ((h >> 3) % 75) / 100) * R;
      const px = w2sX(Math.cos(a + (h % 17)) * rad), py = w2sY(Math.sin(a * 1.3 + (h % 23)) * rad);
      if (px < -10 || px > W + 10 || py < -10 || py > H + 10) continue;
      const al = 0.1 + 0.22 * (0.5 + 0.5 * Math.sin(t * 1.4 + i));
      ctx.globalAlpha = al * z;
      ctx.beginPath(); ctx.arc(px, py, (1.2 + (i % 3) * 0.6) * z, 0, TAU); ctx.fill();
    }
    ctx.restore();

    // Arena ring
    const collapsing = scene.event && scene.event.type === 'collapse' && scene.event.phase === 'active';
    const ringCol = collapsing ? '#ff8a8a' : TH.ring;
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.strokeStyle = hexA(ringCol, 0.16); ctx.lineWidth = 14 * z; ctx.beginPath(); ctx.arc(cx, cy, ringS, 0, TAU); ctx.stroke();
    ctx.strokeStyle = hexA(ringCol, 0.95); ctx.lineWidth = Math.max(2.5, 4.5 * z); ctx.beginPath(); ctx.arc(cx, cy, ringS, 0, TAU); ctx.stroke();
    ctx.strokeStyle = hexA(TH.ring2, 0.75); ctx.lineWidth = Math.max(1, 1.6 * z);
    ctx.setLineDash([16 * z, 22 * z]); ctx.lineDashOffset = -t * 22 * z;
    ctx.beginPath(); ctx.arc(cx, cy, ringS - 10 * z, 0, TAU); ctx.stroke();
    ctx.setLineDash([]);
    if (collapsing) {
      ctx.strokeStyle = 'rgba(255, 120, 120, 0.5)'; ctx.lineWidth = Math.max(1, 2 * z);
      ctx.setLineDash([6 * z, 16 * z]); ctx.lineDashOffset = t * 60 * z;
      ctx.beginPath(); ctx.arc(cx, cy, ringS + 14 * z, 0, TAU); ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.restore();

    // ---------------- World objects
    const viewPad = 70;
    const inView = (x, y) => {
      const X = w2sX(x), Y = w2sY(y);
      return X > -viewPad && X < W + viewPad && Y > -viewPad && Y < H + viewPad;
    };

    // Orbs
    const orbList = scene.orbs || [];
    for (let i = 0; i < orbList.length; i++) {
      const o = orbList[i];
      if (!inView(o.x, o.y)) continue;
      const gold = o.type === 1 || o.type === 2 || o.temp;
      const base = gold ? 30 : 21;
      const pulse = 1 + 0.14 * Math.sin(t * 2.4 + (o.phase || i * 1.7));
      let size = base * z * pulse;
      if (gold) size *= 1.05;
      if (o.temp && o.life < 2.6) size *= clamp(o.life / 2.6, 0.35, 1);
      ctx.globalAlpha = o.temp && o.life < 1.2 ? 0.55 + 0.45 * Math.abs(Math.sin(t * 12 + i)) : 1;
      const spr = o.type === 2 || o.temp ? this.sprites.tempGold : gold ? this.sprites.gold : this.sprites.orb;
      ctx.drawImage(spr, w2sX(o.x) - size / 2, w2sY(o.y) - size / 2, size, size);
    }
    ctx.globalAlpha = 1;

    // Power-ups
    for (const pw of scene.powerups || []) {
      if (!inView(pw.x, pw.y)) continue;
      const col = POWER_COLORS[pw.type] || '#fff';
      const bob = Math.sin(t * 3 + pw.id) * 5;
      const X = w2sX(pw.x), Y = w2sY(pw.y + bob * 0.6);
      const core = 72 * z * (1 + 0.05 * Math.sin(t * 4 + pw.id));
      ctx.save();
      ctx.globalAlpha = pw.ttl < 4 ? 0.55 + 0.45 * Math.abs(Math.sin(t * 9)) : 1;
      // rotating outer ring
      ctx.strokeStyle = hexA(col, 0.75); ctx.lineWidth = Math.max(1.5, 2.4 * z);
      ctx.setLineDash([10 * z, 8 * z]); ctx.lineDashOffset = -t * 34;
      ctx.beginPath(); ctx.arc(X, Y, 34 * z, 0, TAU); ctx.stroke();
      ctx.setLineDash([]);
      ctx.strokeStyle = hexA(col, 0.95); ctx.lineWidth = Math.max(1.5, 2.6 * z);
      const ttlMax = 19;
      const ratio = clamp((pw.ttl ?? ttlMax) / ttlMax, 0, 1);
      ctx.beginPath(); ctx.arc(X, Y, 29 * z, -Math.PI / 2, -Math.PI / 2 + TAU * ratio); ctx.stroke();
      ctx.drawImage(this.sprites['pw_' + pw.type], X - core / 2, Y - core / 2, core, core);
      ctx.restore();
    }

    // Meteor telegraphs (under players) and impacts
    const meteors = scene.meteors || [];
    for (const m of meteors) {
      if (!inView(m.x, m.y)) continue;
      const X = w2sX(m.x), Y = w2sY(m.y), mr = m.r * z;
      if (!m.hit) {
        const timer = Math.max(0, m.timer);
        const spin = t * 0.9;
        const urgent = timer < 0.7;
        ctx.save();
        ctx.translate(X, Y);
        ctx.fillStyle = `rgba(255, 70, 90, ${0.09 + (urgent ? 0.1 + 0.08 * Math.sin(t * 24) : 0.03)})`;
        ctx.beginPath(); ctx.arc(0, 0, mr, 0, TAU); ctx.fill();
        // Danger hatch inside
        ctx.save();
        ctx.beginPath(); ctx.arc(0, 0, mr, 0, TAU); ctx.clip();
        ctx.strokeStyle = `rgba(255, 120, 110, ${urgent ? 0.26 : 0.12})`; ctx.lineWidth = Math.max(1, 2 * z);
        const hatchGap = 22 * z;
        ctx.beginPath();
        for (let d = -mr * 2; d < mr * 2; d += hatchGap) {
          ctx.moveTo(d + (t * 14) % hatchGap - mr, -mr); ctx.lineTo(d + (t * 14) % hatchGap + mr, mr);
        }
        ctx.stroke(); ctx.restore();
        // outer dashed ring
        ctx.strokeStyle = `rgba(255, 110, 120, ${urgent ? 0.95 : 0.75})`; ctx.lineWidth = Math.max(2, 3 * z);
        ctx.setLineDash([11 * z, 9 * z]); ctx.lineDashOffset = spin * 24 * z;
        ctx.beginPath(); ctx.arc(0, 0, mr, 0, TAU); ctx.stroke();
        ctx.setLineDash([]);
        // closing inner ring (timer fraction)
        const frac = clamp(timer / 3.2, 0, 1);
        ctx.strokeStyle = 'rgba(255, 205, 160, 0.9)'; ctx.lineWidth = Math.max(1.5, 2 * z);
        ctx.beginPath(); ctx.arc(0, 0, mr * frac, 0, TAU); ctx.stroke();
        // target cross
        ctx.strokeStyle = 'rgba(255, 190, 170, 0.85)'; ctx.lineWidth = Math.max(1.2, 1.8 * z);
        ctx.beginPath(); ctx.moveTo(-9 * z, 0); ctx.lineTo(9 * z, 0); ctx.moveTo(0, -9 * z); ctx.lineTo(0, 9 * z); ctx.stroke();
        ctx.restore();
      } else {
        const k = clamp(m.impactT / 0.6, 0, 1);
        const rr = mr * (0.55 + k * 0.9);
        ctx.save();
        ctx.globalAlpha = 1 - k;
        const g = ctx.createRadialGradient(X, Y, 0, X, Y, rr);
        g.addColorStop(0, 'rgba(255, 245, 220, 0.95)'); g.addColorStop(0.25, 'rgba(255, 170, 90, 0.8)');
        g.addColorStop(0.6, 'rgba(255, 80, 70, 0.35)'); g.addColorStop(1, 'rgba(255, 80, 70, 0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(X, Y, rr, 0, TAU); ctx.fill();
        ctx.strokeStyle = 'rgba(255, 220, 180, 0.9)'; ctx.lineWidth = Math.max(2, 4 * z);
        ctx.beginPath(); ctx.arc(X, Y, rr * 0.82, 0, TAU); ctx.stroke();
        ctx.restore();
      }
    }

    // Player rings / magnet circles under flags
    const alive = (scene.players || []).filter((p) => p.alive);
    for (const p of alive) {
      if (!inView(p.x, p.y)) continue;
      const pz = p.radius * z;
      if (p.magnet > 0) {
        ctx.save();
        ctx.strokeStyle = 'rgba(90, 209, 255, 0.18)'; ctx.lineWidth = Math.max(1, 1.6 * z);
        ctx.setLineDash([8 * z, 10 * z]); ctx.lineDashOffset = t * 28 * z;
        ctx.beginPath(); ctx.arc(w2sX(p.x), w2sY(p.y), 165 * z, 0, TAU); ctx.stroke();
        ctx.restore();
      }
      if (String(p.id) === String(scene.selfId) && !attract) {
        ctx.save();
        ctx.strokeStyle = 'rgba(125, 243, 255, 0.5)'; ctx.lineWidth = Math.max(1.5, 2.2 * z);
        ctx.setLineDash([7 * z, 9 * z]); ctx.lineDashOffset = -t * 30 * z;
        ctx.beginPath(); ctx.arc(w2sX(p.x), w2sY(p.y), pz * 1.34 + 6 * z, 0, TAU); ctx.stroke();
        ctx.restore();
      }
    }

    // Dash trails
    for (const p of alive) {
      if (p.dashTime > 0.02) {
        const img = FLAG_IMAGES[p.country] || FLAG_IMAGES.sy;
        const w = p.radius * 2.35, h = w * 0.64;
        for (let k = 1; k <= 4; k++) {
          const back = k * (16 + p.dashTime * 40);
          const px = p.x - p.dashDx * back, py = p.y - p.dashDy * back;
          if (!inView(px, py)) continue;
          ctx.save();
          ctx.globalAlpha = 0.22 * (1 - k / 5) * clamp(p.dashTime / 0.2, 0.3, 1);
          const X = w2sX(px), Y = w2sY(py);
          ctx.drawImage(img, X - w * z / 2, Y - h * z / 2, w * z, h * z);
          ctx.restore();
        }
      }
    }

    // Flags
    const labels = [];
    for (const p of alive) {
      const X = w2sX(p.x), Y = w2sY(p.y);
      const pr = p.radius * z;
      if (X < -pr * 3 || X > W + pr * 3 || Y < -pr * 3 || Y > H + pr * 3) continue;
      const img = FLAG_IMAGES[p.country] || FLAG_IMAGES.sy;
      const w = p.radius * 2.35 * z, h = w * 0.64;
      const wob = Math.sin(t * 2.2 + (p.x + p.y) * 0.01) * 0.025;
      const tilt = clamp((p.vx || 0) / 300, -1, 1) * 0.07 * (p.angle != null ? 1 : 1) + wob;
      ctx.save();
      ctx.translate(X, Y);
      ctx.rotate(tilt);
      // drop shadow card
      ctx.save();
      ctx.shadowColor = 'rgba(0, 0, 0, 0.55)'; ctx.shadowBlur = 16 * z; ctx.shadowOffsetY = 8 * z;
      roundRectPath(ctx, -w / 2, -h / 2, w, h, Math.max(4, 9 * z));
      ctx.fillStyle = 'rgba(3, 7, 15, 0.85)'; ctx.fill();
      ctx.restore();
      // flag image clipped to rounded card
      ctx.save();
      roundRectPath(ctx, -w / 2, -h / 2, w, h, Math.max(4, 9 * z));
      ctx.clip();
      ctx.drawImage(img, -w / 2, -h / 2, w, h);
      // gloss sheen
      const gloss = ctx.createLinearGradient(0, -h / 2, 0, h / 2);
      gloss.addColorStop(0, 'rgba(255,255,255,0.16)'); gloss.addColorStop(0.35, 'rgba(255,255,255,0.02)'); gloss.addColorStop(1, 'rgba(0,0,0,0.16)');
      ctx.fillStyle = gloss; ctx.fillRect(-w / 2, -h / 2, w, h);
      // hit flash tint
      if (p.hitFlash > 0) {
        ctx.fillStyle = `rgba(255, 90, 110, ${clamp(p.hitFlash * 1.8, 0, 0.65)})`;
        ctx.fillRect(-w / 2, -h / 2, w, h);
      }
      ctx.restore();
      // border
      const local = String(p.id) === String(scene.selfId) && !attract;
      roundRectPath(ctx, -w / 2, -h / 2, w, h, Math.max(4, 9 * z));
      ctx.strokeStyle = local ? 'rgba(160, 247, 255, 0.95)' : 'rgba(255, 255, 255, 0.55)';
      ctx.lineWidth = local ? Math.max(1.8, 2.4 * z) : Math.max(1.2, 1.5 * z);
      ctx.stroke();
      ctx.restore();

      // Overdrive aura
      if (p.overdrive > 0) {
        ctx.save();
        ctx.strokeStyle = 'rgba(255, 159, 67, 0.8)'; ctx.lineWidth = Math.max(1.5, 2.2 * z);
        for (let k = 0; k < 3; k++) {
          const a0 = t * 2.4 + k * (TAU / 3);
          ctx.beginPath(); ctx.arc(X, Y, pr * 1.42 + 4 * z, a0, a0 + 1.15); ctx.stroke();
        }
        ctx.restore();
      }
      // Shield / Aegis bubble
      if (p.shield > 0 || p.aegis > 0) {
        const gold = p.aegis > 0;
        const col = gold ? '#ffd166' : '#63e9ff';
        const rr = Math.max(pr * 1.5, pr + 16 * z) + 5 * z + Math.sin(t * 6 + p.x) * 2 * z;
        ctx.save();
        const sg = ctx.createRadialGradient(X, Y, rr * 0.55, X, Y, rr);
        sg.addColorStop(0, hexA(col, 0.02)); sg.addColorStop(0.82, hexA(col, 0.13)); sg.addColorStop(1, hexA(col, 0.32));
        ctx.fillStyle = sg; ctx.beginPath(); ctx.arc(X, Y, rr, 0, TAU); ctx.fill();
        ctx.strokeStyle = hexA(col, 0.9); ctx.lineWidth = Math.max(1.8, 2.8 * z);
        ctx.beginPath(); ctx.arc(X, Y, rr, 0, TAU); ctx.stroke();
        // rotating inner arcs + remaining time
        ctx.strokeStyle = hexA(col, 0.55); ctx.lineWidth = Math.max(1.2, 1.8 * z);
        ctx.setLineDash([12 * z, 14 * z]); ctx.lineDashOffset = -t * 40 * z;
        ctx.beginPath(); ctx.arc(X, Y, rr - 6 * z, 0, TAU); ctx.stroke();
        ctx.setLineDash([]);
        const remain = p.aegis > 0 ? p.aegis / 4.6 : p.shield / 2.6;
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = Math.max(2, 3 * z);
        ctx.beginPath(); ctx.arc(X, Y, rr, -Math.PI / 2, -Math.PI / 2 + TAU * clamp(remain, 0, 1)); ctx.stroke();
        ctx.restore();
      }

      if (!attract) labels.push({ p, X, Y, pr, local, dead: false });
    }

    // Particles (world space)
    for (const pt of this.fx) {
      const X = w2sX(pt.x), Y = w2sY(pt.y);
      if (X < -20 || X > W + 20 || Y < -20 || Y > H + 20) continue;
      const a = clamp(pt.life / pt.max, 0, 1);
      ctx.globalAlpha = a;
      ctx.fillStyle = pt.color;
      const s = Math.max(1, pt.size * z * (0.5 + a * 0.6));
      ctx.beginPath(); ctx.arc(X, Y, s, 0, TAU); ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Rings
    for (const r of this.rings) {
      const k = 1 - clamp(r.life / r.max, 0, 1);
      const ease = 1 - Math.pow(1 - k, 3);
      const rad = lerp(r.r0, r.r1, ease) * z;
      ctx.save();
      ctx.globalAlpha = (1 - k) * 0.9;
      ctx.strokeStyle = r.color; ctx.lineWidth = Math.max(1.2, r.width * z * (1 - k * 0.5));
      ctx.beginPath(); ctx.arc(w2sX(r.x), w2sY(r.y), rad, 0, TAU); ctx.stroke();
      ctx.restore();
    }

    // Floating texts
    ctx.save();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (const s of this.texts) {
      const k = clamp(s.life / s.max, 0, 1);
      const X = w2sX(s.x), Y = w2sY(s.y);
      if (X < -80 || X > W + 80 || Y < -40 || Y > H + 40) continue;
      const pop = 1 + 0.25 * Math.max(0, (k - 0.82) / 0.18);
      ctx.globalAlpha = Math.min(1, k * 2.2);
      ctx.font = `800 ${Math.round(s.size * pop)}px "Segoe UI", Tahoma, Arial, sans-serif`;
      ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(3, 8, 18, 0.85)';
      ctx.strokeText(s.str, X, Y);
      ctx.fillStyle = s.color; ctx.fillText(s.str, X, Y);
    }
    ctx.restore();

    // Player labels (screen-space for crisp text)
    if (!attract) {
      for (const lb of labels) {
        const p = lb.p;
        const name = String(p.name || '');
        const fs = lb.local ? 12.5 : 11.5;
        ctx.font = `700 ${fs}px "Segoe UI", Tahoma, Arial, sans-serif`;
        const tw = ctx.measureText(name).width;
        const pillW = tw + (lb.local ? 22 : 16), pillH = lb.local ? 22 : 20;
        const topY = lb.Y - lb.pr * 0.64 - (p.shield > 0 || p.aegis > 0 ? lb.pr * 0.62 + 12 : 0) - pillH - 10;
        const px = lb.X - pillW / 2;
        ctx.save();
        ctx.globalAlpha = 0.94;
        roundRectPath(ctx, px, topY, pillW, pillH, pillH / 2);
        ctx.fillStyle = lb.local ? 'rgba(6, 25, 42, 0.86)' : 'rgba(5, 11, 24, 0.7)';
        ctx.fill();
        ctx.strokeStyle = lb.local ? 'rgba(125, 243, 255, 0.75)' : 'rgba(255, 255, 255, 0.12)';
        ctx.lineWidth = 1.2; ctx.stroke();
        ctx.fillStyle = lb.local ? '#d9fbff' : '#e8f1ff';
        ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
        ctx.fillText(name, px + (lb.local ? 11 : 8), topY + pillH / 2 + 0.5);
        // mini energy bar
        const bw = pillW, bh = 3.5, bx = px, by = topY + pillH + 4;
        const ratio = clamp(p.energy / 180, 0, 1);
        roundRectPath(ctx, bx, by, bw, bh, 2); ctx.fillStyle = 'rgba(2, 8, 18, 0.72)'; ctx.fill();
        roundRectPath(ctx, bx, by, Math.max(2, bw * ratio), bh, 2);
        ctx.fillStyle = ratio > 0.55 ? '#6ff0b4' : ratio > 0.28 ? '#ffd166' : '#ff6b81'; ctx.fill();
        ctx.restore();
      }
    }

    // Outside-ring warning arrow for the local player
    const selfP = scene.selfId != null ? (scene.players || []).find((p) => String(p.id) === String(scene.selfId)) : null;
    if (selfP && selfP.alive && !attract) {
      const d = Math.hypot(selfP.x, selfP.y);
      if (d > R + 2) {
        const X = w2sX(selfP.x), Y = w2sY(selfP.y);
        const ang = Math.atan2(-selfP.y, -selfP.x);
        const pulse = 0.6 + 0.4 * Math.sin(t * 10);
        ctx.save();
        ctx.translate(X + Math.cos(ang) * (selfP.radius * z + 34), Y + Math.sin(ang) * (selfP.radius * z + 34));
        ctx.rotate(ang);
        ctx.fillStyle = `rgba(255, 107, 129, ${0.65 + 0.35 * pulse})`;
        ctx.beginPath(); ctx.moveTo(16, 0); ctx.lineTo(-8, -10); ctx.lineTo(-3, 0); ctx.lineTo(-8, 10); ctx.closePath(); ctx.fill();
        ctx.restore();
      }
    }

    // ---------------- Screen-space effects
    const selfState = selfP && selfP.alive ? selfP : null;
    if (selfState && !attract) {
      const en = Math.max(0, selfState.energy);
      if (en < 32 && scene.state === 'playing') {
        const a = (1 - en / 32) * (0.2 + 0.1 * Math.sin(t * 7));
        const vg = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.32, W / 2, H / 2, Math.max(W, H) * 0.72);
        vg.addColorStop(0, 'rgba(255, 50, 80, 0)'); vg.addColorStop(1, `rgba(255, 50, 80, ${a})`);
        ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
      }
      const dc = Math.hypot(selfState.x, selfState.y);
      if (dc > R && scene.state === 'playing') {
        const a = 0.2 + 0.08 * Math.sin(t * 8);
        const vg = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.max(W, H) * 0.7);
        vg.addColorStop(0, 'rgba(255, 60, 90, 0)'); vg.addColorStop(1, `rgba(255, 60, 90, ${a})`);
        ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
      }
      if (selfState.shield > 0 || selfState.aegis > 0) {
        const col = selfState.aegis > 0 ? '255, 209, 102' : '94, 231, 255';
        const vg = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.42, W / 2, H / 2, Math.max(W, H) * 0.75);
        vg.addColorStop(0, `rgba(${col}, 0)`); vg.addColorStop(1, `rgba(${col}, 0.12)`);
        ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
      }
      if (selfState.overdrive > 0) {
        const vg = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.42, W / 2, H / 2, Math.max(W, H) * 0.78);
        vg.addColorStop(0, 'rgba(255, 159, 67, 0)'); vg.addColorStop(1, 'rgba(255, 159, 67, 0.1)');
        ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
      }
    }
    if (this.flashAlpha > 0) {
      ctx.globalAlpha = this.flashAlpha;
      ctx.fillStyle = this.flashColor;
      ctx.fillRect(0, 0, W, H);
      ctx.globalAlpha = 1;
    }

    // Subtle screen vignette
    const vg = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.4, W / 2, H / 2, Math.max(W, H) * 0.78);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.42)');
    ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
  }
}
