/*
 * NATIONS.IO canvas renderer: flag-territory map, trails, waving flag heads,
 * orbs, power-ups, meteors and FX. Works with a Sim instance (solo / attract)
 * or a snapshot-backed scene (multiplayer).
 */
import { FLAG_IMAGES, flagPath, countryColor, countryRgb } from './flags.js';
import { GRID } from './sim.js';

const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;

const GN = GRID.N, GCELL = GRID.CELL, GHALF = GRID.HALF, GSIZE = GRID.SIZE;
/* The full-colour flag itself tiles the land, scaled 1.4× larger than the original
 * 144×96 px motif to reduce repetition while keeping every flag's original colours. */
const FLAG_TILE_SCALE = 1.4;
const TILE_H = Math.round(GCELL * 8 * FLAG_TILE_SCALE);
const TILE_W = Math.round(TILE_H * 1.5); // keep the flags' exact 3:2 proportions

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

/* Round the corners of a traced territory contour so stair-stepped grid borders read as
 * continuous smooth curves without changing the underlying ownership grid. */
function addSmoothChain(path, pts, closed, tx, ty) {
  const n = pts.length;
  if (n === 0) return;
  if (n === 1) { path.moveTo(tx(pts[0][0]), ty(pts[0][1])); return; }
  if (n === 2) {
    path.moveTo(tx(pts[0][0]), ty(pts[0][1]));
    path.lineTo(tx(pts[1][0]), ty(pts[1][1]));
    if (closed) path.closePath();
    return;
  }
  const R = 0.5; // corner radius in grid cells (~6 px in world space)
  const corner = (i) => {
    const B = pts[i];
    const A = closed ? pts[(i - 1 + n) % n] : pts[i - 1];
    const C = closed ? pts[(i + 1) % n] : pts[i + 1];
    const abx = A[0] - B[0], aby = A[1] - B[1];
    const cbx = C[0] - B[0], cby = C[1] - B[1];
    const ab = Math.hypot(abx, aby) || 1, cb = Math.hypot(cbx, cby) || 1;
    const r = Math.min(R, ab * 0.5, cb * 0.5);
    return {
      ix: B[0] + abx / ab * r, iy: B[1] + aby / ab * r,
      ox: B[0] + cbx / cb * r, oy: B[1] + cby / cb * r,
      bx: B[0], by: B[1],
    };
  };
  if (!closed) {
    path.moveTo(tx(pts[0][0]), ty(pts[0][1]));
    for (let i = 1; i < n - 1; i++) {
      const c = corner(i);
      path.lineTo(tx(c.ix), ty(c.iy));
      path.quadraticCurveTo(tx(c.bx), ty(c.by), tx(c.ox), ty(c.oy));
    }
    path.lineTo(tx(pts[n - 1][0]), ty(pts[n - 1][1]));
    return;
  }
  const c0 = corner(0);
  path.moveTo(tx(c0.ox), ty(c0.oy));
  for (let i = 1; i < n; i++) {
    const c = corner(i);
    path.lineTo(tx(c.ix), ty(c.iy));
    path.quadraticCurveTo(tx(c.bx), ty(c.by), tx(c.ox), ty(c.oy));
  }
  path.lineTo(tx(c0.ix), ty(c0.iy));
  path.quadraticCurveTo(tx(c0.bx), ty(c0.by), tx(c0.ox), ty(c0.oy));
  path.closePath();
}

function hexA(hex, a) {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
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

function makePowerSprite(type) {
  const c = document.createElement('canvas');
  c.width = c.height = 80;
  const x = c.getContext('2d');
  const col = POWER_COLORS[type];
  const glow = x.createRadialGradient(40, 40, 4, 40, 40, 39);
  glow.addColorStop(0, hexA(col, 0.5)); glow.addColorStop(0.5, hexA(col, 0.18)); glow.addColorStop(1, hexA(col, 0));
  x.fillStyle = glow; x.fillRect(0, 0, 80, 80);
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
    this.fx = [];
    this.rings = [];
    this.texts = [];
    this.flashColor = '#ffffff';
    this.flashAlpha = 0;
    this.shakeAmp = 0;
    this.cam = { x: 0, y: 0, zoom: 0.85, snap: true };
    this.theme = THEMES[1];
    this.seedHash = 1;
    this.time = 0;
    this.attract = true;

    // Flag patterns are filled straight onto the main canvas in world space (crisp, no giant bitmap).
    this._tiles = new Map();
    this._patterns = new Map();
    // Tiny sampled minimap image (≈200 px for the 800-cell grid), rebuilt only when ownership changes.
    this._mmRes = Math.min(200, GN);
    this._mmFactor = Math.ceil(GN / this._mmRes);
    this._minimapCanvas = document.createElement('canvas');
    this._minimapCanvas.width = this._mmRes; this._minimapCanvas.height = this._mmRes;
    this._minimapCtx = this._minimapCanvas.getContext('2d');
    this._minimapImg = this._minimapCtx.createImageData(this._mmRes, this._mmRes);
    this._minimapOwner = new Int16Array(GN * GN).fill(-1);
    this._minimapLast = -1e9;
    this._minimapSig = '';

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
    this.fx.length = 0; this.rings.length = 0; this.texts.length = 0;
    this.flashAlpha = 0; this.shakeAmp = 0;
    this._minimapOwner.fill(-1);
    this._minimapLast = -1e9;
    this._minimapSig = '';
    this._patterns.clear();
    this._tiles.clear();
    if (snap) this.cam.snap = true;
  }

  shake(amount) { this.shakeAmp = Math.min(22, Math.max(this.shakeAmp, amount)); }
  flash(color, alpha) { this.flashColor = color; this.flashAlpha = Math.max(this.flashAlpha, alpha); }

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
        case 'claim': {
          const mine = isLocal(e.id);
          const n = Math.min(26, 8 + e.cells * 0.5);
          this.ring(e.x, e.y, 16, Math.min(170, 46 + e.cells * 1.6), mine ? '#9dffe6' : '#ffffff', 0.55, mine ? 4 : 2.5);
          if (mine) {
            this.burst(e.x, e.y, '#a8ffe2', Math.round(n), 300, 3.2, 0.7);
            if (e.stolen > 0) this.burst(e.x, e.y, '#ffd166', Math.round(Math.min(18, 6 + e.stolen * 0.5)), 260, 3, 0.65);
            this.text(e.x, e.y - 26, `+${e.cells}`, '#b6ffe9', 20, 1.0);
            if (e.stolen > 0) this.text(e.x, e.y - 52, e._stolenText || '', '#ffe08a', 14, 1.05);
            this.flash('#7dffcf', 0.07); this.shake(3 + Math.min(7, e.cells * 0.08));
          }
          break;
        }
        case 'cut': {
          const mine = isLocal(e.id), byMe = isLocal(e.by);
          const col = byMe ? '#8dffd2' : '#ff9aa8';
          this.burst(e.x, e.y, col, mine ? 20 : 9, 330, 3.4, 0.6);
          this.ring(e.x, e.y, 10, mine ? 110 : 60, col, 0.42, 3.5);
          if (byMe) {
            this.text(e.x, e.y - 30, e._cutByText || 'CUT', '#8dffd2', 17, 0.85);
            this.flash('#7dffcf', 0.06); this.shake(4);
          } else if (mine) {
            this.text(e.x, e.y - 32, e._cutText || '', '#ff8fa3', 20, 1.05);
            this.flash('#ff5b78', 0.24); this.shake(13);
          }
          break;
        }
        case 'dash': {
          if (isLocal(e.id)) this.streaks(e.x, e.y, e.dx, e.dy, '#a5f3ff', 9);
          else this.streaks(e.x, e.y, e.dx, e.dy, 'rgba(180,220,255,0.5)', 4);
          break;
        }
        case 'shield': {
          if (isLocal(e.id)) { this.ring(e.x, e.y, 26, 86, '#5ee7ff', 0.5, 3); this.text(e.x, e.y - 48, e._shieldText || 'SHIELD', '#a7f3ff', 13, 0.65); }
          break;
        }
        case 'block': {
          this.ring(e.x, e.y, 16, 78, '#9fefff', 0.4, 4);
          this.burst(e.x, e.y, '#c7f7ff', 10, 260, 2.6, 0.45);
          if (isLocal(e.id) || isLocal(e.by)) {
            this.text(e.x, e.y - 34, e._blockText || '', '#c7f7ff', 14, 0.7);
            this.shake(3);
          }
          break;
        }
        case 'eliminate': {
          this.burst(e.x, e.y, '#ffffff', 26, 380, 3.6, 0.7);
          this.burst(e.x, e.y, '#ff8a9c', 18, 280, 3, 0.8);
          this.ring(e.x, e.y, 18, 150, '#ffffff', 0.6, 4);
          this.ring(e.x, e.y, 10, 96, '#ff8a9c', 0.5, 3);
          const d = Math.hypot(e.x - this.cam.x, e.y - this.cam.y);
          this.shake(clamp(18 - d / 60, 2, 16));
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
        case 'end': break;
        default: break;
      }
    }
    if (localSound && sfx) sfx.play(localSound.name, { combo: localSound.combo });
  }

  /* ---------------------------------------------------------- territory map */

  _flagTile(country) {
    let tile = this._tiles.get(country);
    if (tile) return tile;
    tile = document.createElement('canvas');
    tile.width = TILE_W; tile.height = TILE_H;
    const c = tile.getContext('2d');
    const img = FLAG_IMAGES[country] || FLAG_IMAGES.sy;
    c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high';
    c.drawImage(img, 0, 0, TILE_W, TILE_H);
    this._tiles.set(country, tile);
    return tile;
  }

  _pattern(country) {
    let pat = this._patterns.get(country);
    if (pat) return pat;
    // If flags are not decoded yet, fall back to a solid accent colour so the map is never blank.
    const img = FLAG_IMAGES[country] || FLAG_IMAGES.sy;
    if (!img || !img.complete || img.naturalWidth === 0) return null;
    try {
      pat = this.ctx.createPattern(this._flagTile(country), 'repeat');
    } catch (e) { pat = null; }
    if (pat) this._patterns.set(country, pat);
    return pat;
  }

  _territoryOf(scene) {
    if (scene.territory && scene.territory.owner) return scene.territory;
    if (scene.owner) return { owner: scene.owner };
    return null;
  }

  _drawTerritory(ctx, scene, w2sX, w2sY, z, camX, camY) {
    const terr = this._territoryOf(scene);
    if (!terr) return;
    const W = this.W, H = this.H;
    const owner = terr.owner;
    const players = scene.players || [];
    const selfId = scene.selfId != null ? String(scene.selfId) : null;
    const x0 = Math.max(0, Math.floor((camX - W / 2 / z + GHALF) / GCELL) - 1);
    const x1 = Math.min(GN - 1, Math.ceil((camX + W / 2 / z + GHALF) / GCELL) + 1);
    const y0 = Math.max(0, Math.floor((camY - H / 2 / z + GHALF) / GCELL) - 1);
    const y1 = Math.min(GN - 1, Math.ceil((camY + H / 2 / z + GHALF) / GCELL) + 1);

    // 1) flag-pattern layer: visible cells batched per owner and filled in world space
    const fills = new Map();
    for (let gy = y0; gy <= y1; gy++) {
      const row = gy * GN;
      let gx = x0;
      while (gx <= x1) {
        const ow = owner[row + gx];
        if (ow <= 0) { gx++; continue; }
        let end = gx + 1;
        while (end <= x1 && owner[row + end] === ow) end++;
        let path = fills.get(ow);
        if (!path) { path = new Path2D(); fills.set(ow, path); }
        // Merge horizontal runs and overlap rows slightly so no grid seams show through.
        path.rect(gx * GCELL, gy * GCELL, (end - gx) * GCELL, GCELL + 0.35);
        gx = end;
      }
    }
    if (fills.size) {
      ctx.save();
      ctx.translate(w2sX(-GHALF), w2sY(-GHALF));
      ctx.scale(z, z);
      ctx.imageSmoothingEnabled = true;
      for (const [ow, path] of fills) {
        const pl = players[ow - 1];
        const country = pl ? pl.country : 'sy';
        const pat = this._pattern(country);
        ctx.fillStyle = pat || countryColor(country);
        ctx.fill(path);
      }
      ctx.restore();
    }

    // 2) continuous borders for every owner: trace boundary edges into chained paths so all
    // four sides are outlined and corners join smoothly (no broken or dashed edges).
    let selfOwner = 0;
    if (selfId != null) {
      for (let k = 0; k < players.length; k++) {
        if (players[k] && String(players[k].id) === selfId) { selfOwner = k + 1; break; }
      }
    }
    const VW = GN + 1;
    const graphs = new Map();
    const addEdge = (ow, ax, ay, bx, by) => {
      let g = graphs.get(ow);
      if (!g) { g = { ax: [], ay: [], bx: [], by: [], out: new Map(), done: [] }; graphs.set(ow, g); }
      const idx = g.ax.length;
      g.ax.push(ax); g.ay.push(ay); g.bx.push(bx); g.by.push(by); g.done.push(false);
      const key = ay * VW + ax;
      let list = g.out.get(key);
      if (!list) { list = []; g.out.set(key, list); }
      list.push(idx);
    };
    for (let gy = y0; gy <= y1; gy++) {
      const row = gy * GN;
      for (let gx = x0; gx <= x1; gx++) {
        const i = row + gx;
        const ow = owner[i];
        if (ow <= 0) continue;
        const up = gy > 0 ? owner[i - GN] : 0;
        const down = gy + 1 < GN ? owner[i + GN] : 0;
        const left = gx > 0 ? owner[i - 1] : 0;
        const right = gx + 1 < GN ? owner[i + 1] : 0;
        const mine = ow === selfOwner;
        // Shared neutral/owner borders are drawn once; the local player's outline always includes all its sides.
        if (up !== ow && (mine || up === 0 || ow < up)) addEdge(ow, gx, gy, gx + 1, gy);
        if (right !== ow && (mine || right === 0 || ow < right)) addEdge(ow, gx + 1, gy, gx + 1, gy + 1);
        if (down !== ow && (mine || down === 0 || ow < down)) addEdge(ow, gx + 1, gy + 1, gx, gy + 1);
        if (left !== ow && (mine || left === 0 || ow < left)) addEdge(ow, gx, gy + 1, gx, gy);
      }
    }
    const borderPaths = new Map();
    const vx2s = (vx) => w2sX(vx * GCELL - GHALF);
    const vy2s = (vy) => w2sY(vy * GCELL - GHALF);
    const isStraight = (a, b, c) => {
      const dx1 = b[0] - a[0], dy1 = b[1] - a[1], dx2 = c[0] - b[0], dy2 = c[1] - b[1];
      return dx1 * dy2 - dy1 * dx2 === 0 && dx1 * dx2 + dy1 * dy2 > 0;
    };
    for (const [ow, g] of graphs) {
      const n = g.ax.length;
      const path = new Path2D();
      for (let i = 0; i < n; i++) {
        if (g.done[i]) continue;
        const startX = g.ax[i], startY = g.ay[i];
        let cur = i, closed = false;
        const pts = [[startX, startY]];
        while (cur >= 0 && !g.done[cur]) {
          g.done[cur] = true;
          const nx = g.bx[cur], ny = g.by[cur];
          const m = pts.length;
          if (m >= 2 && isStraight(pts[m - 2], pts[m - 1], [nx, ny])) pts[m - 1] = [nx, ny];
          else pts.push([nx, ny]);
          if (nx === startX && ny === startY) { closed = true; break; }
          const list = g.out.get(ny * VW + nx);
          cur = -1;
          if (list) {
            for (let k = 0; k < list.length; k++) {
              if (!g.done[list[k]]) { cur = list[k]; break; }
            }
          }
        }
        if (closed) {
          if (pts.length > 1 && pts[0][0] === pts[pts.length - 1][0] && pts[0][1] === pts[pts.length - 1][1]) pts.pop();
          let changed = true;
          while (changed && pts.length >= 3) {
            changed = false;
            const m = pts.length;
            for (let k = 0; k < m; k++) {
              if (isStraight(pts[(k - 1 + m) % m], pts[k], pts[(k + 1) % m])) {
                pts.splice(k, 1); changed = true; break;
              }
            }
          }
        }
        if (pts.length) addSmoothChain(path, pts, closed, vx2s, vy2s);
      }
      borderPaths.set(ow, path);
    }
    const selfPath = selfOwner ? borderPaths.get(selfOwner) : null;
    ctx.save();
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    // dark halo for contrast over bright flags
    ctx.strokeStyle = 'rgba(3, 8, 18, 0.5)';
    ctx.lineWidth = 4.2;
    for (const [ow, path] of borderPaths) {
      if (ow !== selfOwner) ctx.stroke(path);
    }
    for (const [ow, path] of borderPaths) {
      if (ow === selfOwner) continue;
      const pl = players[ow - 1];
      ctx.strokeStyle = countryColor(pl ? pl.country : 'sy');
      ctx.lineWidth = 2.2;
      ctx.stroke(path);
    }
    // own land: continuous pulsing cyan glow + crisp white core
    if (selfPath) {
      const time = scene.time || 0;
      const pulse = 0.5 + 0.5 * Math.sin(time * 3.2);
      ctx.strokeStyle = 'rgba(3, 8, 18, 0.45)';
      ctx.lineWidth = 6;
      ctx.stroke(selfPath);
      ctx.strokeStyle = `rgba(125, 243, 255, ${0.35 + 0.25 * pulse})`;
      ctx.lineWidth = 7.5 + 2.5 * pulse;
      ctx.stroke(selfPath);
      ctx.strokeStyle = 'rgba(205, 251, 255, 0.95)';
      ctx.lineWidth = 4;
      ctx.stroke(selfPath);
      ctx.strokeStyle = '#f4feff';
      ctx.lineWidth = 2;
      ctx.stroke(selfPath);
    }
    ctx.restore();
  }

  /* ---------------------------------------------------------------- camera */
  _computeCamera(scene, opts) {
    const W = this.W, H = this.H;
    const attract = !!opts.attract;
    const R = scene.radius || 900;
    let target = null;
    const selfId = scene.selfId;
    let self = null;
    if (selfId != null && scene.players) self = scene.players.find((p) => String(p.id) === String(selfId));
    const leader = () => {
      let best = null;
      for (const p of scene.players || []) {
        if (!p.alive) continue;
        if (!best || (p.cells || 0) > (best.cells || 0) || ((p.cells || 0) === (best.cells || 0) && (p.energy || 0) > (best.energy || 0))) best = p;
      }
      return best;
    };
    if (attract) target = leader() || { x: 0, y: 0 };
    else if (self && self.alive) target = self;
    else target = leader() || { x: 0, y: 0 };
    let zoom;
    if (attract) {
      zoom = clamp((Math.min(W, H) * 0.5) / Math.max(R * 1.12, 300), 0.07, 0.7);
    } else {
      // Follow the flag closely so the huge world feels explorable, like a big .io map.
      zoom = clamp(Math.min(W, H) / 800, 0.6, 1.1);
      // Zoom in a little as the ring closes, keeping the action readable.
      zoom *= clamp(1150 / Math.max(560, R * 1.32), 0.94, 1.38);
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
    c.zoom += (target.zoom - c.zoom) * (1 - Math.exp(-3.2 * dt));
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
    const shx = (this.shakeAmp ? (Math.random() - 0.5) * 2 * this.shakeAmp : 0);
    const shy = (this.shakeAmp ? (Math.random() - 0.5) * 2 * this.shakeAmp : 0);
    const camX = this.cam.x + shx / z, camY = this.cam.y + shy / z;
    const w2sX = (x) => (x - camX) * z + W / 2;
    const w2sY = (y) => (y - camY) * z + H / 2;
    const t = scene.time || 0;

    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, TH.bg0); bg.addColorStop(1, TH.bg1);
    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);

    const cx = w2sX(0), cy = w2sY(0), ringS = R * z;
    const outerGlow = ctx.createRadialGradient(cx, cy, ringS * 0.55, cx, cy, ringS * 1.6);
    outerGlow.addColorStop(0, hexA(TH.ring, 0.11));
    outerGlow.addColorStop(0.6, hexA(TH.ring, 0.035));
    outerGlow.addColorStop(1, hexA(TH.ring, 0));
    ctx.fillStyle = outerGlow;
    ctx.fillRect(0, 0, W, H);

    // Arena body
    ctx.save();
    ctx.beginPath(); ctx.arc(cx, cy, ringS, 0, TAU);
    const ag = ctx.createRadialGradient(cx, cy, 0, cx, cy, ringS);
    ag.addColorStop(0, TH.arena0); ag.addColorStop(0.62, TH.arena1); ag.addColorStop(1, TH.arena2);
    ctx.fillStyle = ag; ctx.fill();
    ctx.restore();

    // Grid clipped to arena
    ctx.save();
    ctx.beginPath(); ctx.arc(cx, cy, ringS, 0, TAU); ctx.clip();
    const gridStep = GCELL * 4;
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

    // Territory map (inside the ring clip)
    this._drawTerritory(ctx, scene, w2sX, w2sY, z, camX, camY);

    // Soft inner edge warning gradient above land
    const edge = ctx.createRadialGradient(cx, cy, Math.max(0, ringS - 130 * z), cx, cy, ringS);
    edge.addColorStop(0, 'rgba(255, 90, 110, 0)');
    edge.addColorStop(1, 'rgba(255, 90, 110, 0.16)');
    ctx.fillStyle = edge;
    ctx.fillRect(cx - ringS, cy - ringS, ringS * 2, ringS * 2);
    ctx.restore();

    // Dust motes
    ctx.save();
    ctx.fillStyle = hexA(TH.ring2, 0.5);
    for (let i = 0; i < 22; i++) {
      const h = (this.seedHash + i * 7919) >>> 0;
      const a = ((h % 360) / 180) * Math.PI + t * 0.01 * (((h >> 9) % 3) + 1);
      const rad = (0.15 + ((h >> 3) % 75) / 100) * R;
      const px = w2sX(Math.cos(a + (h % 17)) * rad), py = w2sY(Math.sin(a * 1.3 + (h % 23)) * rad);
      if (px < -10 || px > W + 10 || py < -10 || py > H + 10) continue;
      ctx.globalAlpha = (0.1 + 0.22 * (0.5 + 0.5 * Math.sin(t * 1.4 + i))) * z;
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

    // Graphical storm-edge warning for the local player (no text): glowing red wall sector,
    // pulsing danger arcs and inward chevrons appear on the edge long before reaching it.
    if (!attract) {
      const localP = (scene.players || []).find((p) => p.alive && String(p.id) === String(scene.selfId));
      if (localP) this._drawStormWarning(ctx, localP, R, z, cx, cy, t);
    }

    const viewPad = 80;
    const inView = (x, y) => {
      const X = w2sX(x), Y = w2sY(y);
      return X > -viewPad && X < W + viewPad && Y > -viewPad && Y < H + viewPad;
    };

    /* --------------------------------------------------------------- trails */
    const alive = (scene.players || []).filter((p) => p.alive);
    const trailMap = scene.trailMap || null;
    ctx.save();
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    for (const p of alive) {
      let flat = null, pts = null;
      if (trailMap) { const f = trailMap.get(String(p.id)); if (f && f.length >= 2) flat = f; }
      else if (p.trail && p.trail.length) pts = p.trail;
      if (!flat && !pts) continue;
      const col = countryColor(p.country);
      const isSelf = !attract && String(p.id) === String(scene.selfId);
      const tracePath = () => {
        ctx.beginPath();
        if (flat) {
          ctx.moveTo(w2sX(flat[0]), w2sY(flat[1]));
          for (let i = 2; i < flat.length; i += 2) ctx.lineTo(w2sX(flat[i]), w2sY(flat[i + 1]));
        } else {
          ctx.moveTo(w2sX(pts[0].x), w2sY(pts[0].y));
          for (let i = 1; i < pts.length; i++) ctx.lineTo(w2sX(pts[i].x), w2sY(pts[i].y));
        }
        ctx.lineTo(w2sX(p.x), w2sY(p.y));
      };
      ctx.save();
      tracePath();
      ctx.strokeStyle = 'rgba(4, 9, 20, 0.45)'; ctx.lineWidth = (11 + (isSelf ? 3 : 0)) * z; ctx.stroke();
      ctx.strokeStyle = col; ctx.lineWidth = (7.5 + (isSelf ? 1.5 : 0)) * z; ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 2.4 * z; ctx.stroke();
      ctx.restore();
    }
    ctx.restore();

    /* ----------------------------------------------------------------- orbs */
    const orbList = scene.orbs || [];
    for (let i = 0; i < orbList.length; i++) {
      const o = orbList[i];
      if (!inView(o.x, o.y)) continue;
      const gold = o.type === 1 || o.type === 2 || o.temp;
      const base = gold ? 30 : 22;
      const pulse = 1 + 0.14 * Math.sin(t * 2.4 + (o.phase || i * 1.7));
      let size = base * z * pulse;
      if (gold) size *= 1.05;
      if (o.temp && o.life < 2.6) size *= clamp(o.life / 2.6, 0.35, 1);
      ctx.globalAlpha = o.temp && o.life < 1.2 ? 0.55 + 0.45 * Math.abs(Math.sin(t * 12 + i)) : 1;
      const spr = o.type === 2 || o.temp ? this.sprites.tempGold : gold ? this.sprites.gold : this.sprites.orb;
      ctx.drawImage(spr, w2sX(o.x) - size / 2, w2sY(o.y) - size / 2, size, size);
    }
    ctx.globalAlpha = 1;

    /* ------------------------------------------------------------ power-ups */
    for (const pw of scene.powerups || []) {
      if (!inView(pw.x, pw.y)) continue;
      const col = POWER_COLORS[pw.type] || '#fff';
      const bob = Math.sin(t * 3 + pw.id) * 5;
      const X = w2sX(pw.x), Y = w2sY(pw.y + bob * 0.6);
      const core = 68 * z * (1 + 0.05 * Math.sin(t * 4 + pw.id));
      ctx.save();
      ctx.globalAlpha = pw.ttl < 4 ? 0.55 + 0.45 * Math.abs(Math.sin(t * 9)) : 1;
      ctx.strokeStyle = hexA(col, 0.75); ctx.lineWidth = Math.max(1.5, 2.4 * z);
      ctx.setLineDash([10 * z, 8 * z]); ctx.lineDashOffset = -t * 34;
      ctx.beginPath(); ctx.arc(X, Y, 32 * z, 0, TAU); ctx.stroke();
      ctx.setLineDash([]);
      ctx.strokeStyle = hexA(col, 0.95); ctx.lineWidth = Math.max(1.5, 2.6 * z);
      const ttlMax = 19;
      const ratio = clamp((pw.ttl ?? ttlMax) / ttlMax, 0, 1);
      ctx.beginPath(); ctx.arc(X, Y, 27 * z, -Math.PI / 2, -Math.PI / 2 + TAU * ratio); ctx.stroke();
      ctx.drawImage(this.sprites['pw_' + pw.type], X - core / 2, Y - core / 2, core, core);
      ctx.restore();
    }

    /* --------------------------------------------------------------- meteors */
    for (const m of scene.meteors || []) {
      if (!inView(m.x, m.y)) continue;
      const X = w2sX(m.x), Y = w2sY(m.y), mr = m.r * z;
      if (!m.hit) {
        const timer = Math.max(0, m.timer);
        const urgent = timer < 0.7;
        ctx.save();
        ctx.translate(X, Y);
        ctx.fillStyle = `rgba(255, 70, 90, ${0.09 + (urgent ? 0.1 + 0.08 * Math.sin(t * 24) : 0.03)})`;
        ctx.beginPath(); ctx.arc(0, 0, mr, 0, TAU); ctx.fill();
        ctx.save();
        ctx.beginPath(); ctx.arc(0, 0, mr, 0, TAU); ctx.clip();
        ctx.strokeStyle = `rgba(255, 120, 110, ${urgent ? 0.26 : 0.12})`; ctx.lineWidth = Math.max(1, 2 * z);
        const hatchGap = 22 * z;
        ctx.beginPath();
        for (let d = -mr * 2; d < mr * 2; d += hatchGap) {
          ctx.moveTo(d + (t * 14) % hatchGap - mr, -mr); ctx.lineTo(d + (t * 14) % hatchGap + mr, mr);
        }
        ctx.stroke(); ctx.restore();
        ctx.strokeStyle = `rgba(255, 110, 120, ${urgent ? 0.95 : 0.75})`; ctx.lineWidth = Math.max(2, 3 * z);
        ctx.setLineDash([11 * z, 9 * z]); ctx.lineDashOffset = t * 0.9 * 24 * z;
        ctx.beginPath(); ctx.arc(0, 0, mr, 0, TAU); ctx.stroke();
        ctx.setLineDash([]);
        const frac = clamp(timer / 3.2, 0, 1);
        ctx.strokeStyle = 'rgba(255, 205, 160, 0.9)'; ctx.lineWidth = Math.max(1.5, 2 * z);
        ctx.beginPath(); ctx.arc(0, 0, mr * frac, 0, TAU); ctx.stroke();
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

    /* --------------------------------------------------- magnet & self rings */
    for (const p of alive) {
      if (!inView(p.x, p.y)) continue;
      if (p.magnet > 0) {
        ctx.save();
        ctx.strokeStyle = 'rgba(90, 209, 255, 0.22)'; ctx.lineWidth = Math.max(1, 1.6 * z);
        ctx.setLineDash([8 * z, 10 * z]); ctx.lineDashOffset = t * 28 * z;
        ctx.beginPath(); ctx.arc(w2sX(p.x), w2sY(p.y), 175 * z, 0, TAU); ctx.stroke();
        ctx.restore();
      }
    }

    // Dash afterimages
    for (const p of alive) {
      if (p.dashTime > 0.02) {
        const img = FLAG_IMAGES[p.country] || FLAG_IMAGES.sy;
        const w = 58, h = 38;
        for (let k = 1; k <= 4; k++) {
          const back = k * (16 + p.dashTime * 46);
          const px = p.x - p.dashDx * back, py = p.y - p.dashDy * back;
          if (!inView(px, py)) continue;
          ctx.save();
          ctx.globalAlpha = 0.2 * (1 - k / 5) * clamp(p.dashTime / 0.2, 0.3, 1);
          const X = w2sX(px), Y = w2sY(py);
          ctx.drawImage(img, X - w * z / 2, Y - h * z / 2, w * z, h * z);
          ctx.restore();
        }
      }
    }

    /* -------------------------------------------------------- flag heads */
    // Heads: rivals first, the local player's flag always drawn last (on top) and clearly larger.
    const labels = [];
    const headOrder = attract ? alive : alive.slice().sort((a, b) => {
      const sa = String(a.id) === String(scene.selfId) ? 1 : 0;
      const sb = String(b.id) === String(scene.selfId) ? 1 : 0;
      return sa - sb;
    });
    for (const p of headOrder) {
      const X = w2sX(p.x), Y = w2sY(p.y);
      const local = !attract && String(p.id) === String(scene.selfId);
      const selfScale = local ? 1.18 : 1;
      const w = 58 * z * selfScale, h = Math.max(16, 38 * z * selfScale);
      if (X < -w * 2 || X > W + w * 2 || Y < -h * 2 || Y > H + h * 2) continue;
      const img = FLAG_IMAGES[p.country] || FLAG_IMAGES.sy;
      const col = countryColor(p.country);
      const wob = Math.sin(t * 2.4 + (p.x + p.y) * 0.012) * 0.03;
      const tilt = clamp((p.vx || 0) / 380, -1, 1) * 0.055 + wob;
      // Local player beacon: pulsing halo + rotating dashed ring under the flag.
      if (local) {
        const br = (31 + 3.5 * Math.sin(t * 4.2)) * z;
        ctx.save();
        const halo = ctx.createRadialGradient(X, Y, br * 0.35, X, Y, br * 1.55);
        halo.addColorStop(0, 'rgba(160, 247, 255, 0.22)'); halo.addColorStop(0.6, 'rgba(160, 247, 255, 0.1)'); halo.addColorStop(1, 'rgba(160, 247, 255, 0)');
        ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(X, Y, br * 1.55, 0, TAU); ctx.fill();
        ctx.strokeStyle = 'rgba(205, 251, 255, 0.95)'; ctx.lineWidth = Math.max(2, 2.6 * z);
        ctx.beginPath(); ctx.arc(X, Y, br, 0, TAU); ctx.stroke();
        ctx.strokeStyle = 'rgba(125, 243, 255, 0.8)'; ctx.lineWidth = Math.max(1.4, 2 * z);
        ctx.setLineDash([7 * z, 8 * z]); ctx.lineDashOffset = -t * 34 * z;
        ctx.beginPath(); ctx.arc(X, Y, br + 7 * z, 0, TAU); ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      }
      // soft ground shadow
      ctx.save();
      ctx.globalAlpha = 0.35; ctx.fillStyle = '#000';
      ctx.beginPath(); ctx.ellipse(X, Y + h * 0.5 + 4 * z, w * 0.42, 7 * z, 0, 0, TAU); ctx.fill();
      ctx.restore();
      ctx.save();
      ctx.translate(X, Y);
      ctx.rotate(tilt);
      ctx.save();
      ctx.shadowColor = 'rgba(0, 0, 0, 0.6)'; ctx.shadowBlur = 14 * z; ctx.shadowOffsetY = 6 * z;
      roundRectPath(ctx, -w / 2, -h / 2, w, h, Math.max(4, 8 * z));
      ctx.fillStyle = 'rgba(3, 7, 15, 0.85)'; ctx.fill();
      ctx.restore();
      ctx.save();
      roundRectPath(ctx, -w / 2, -h / 2, w, h, Math.max(4, 8 * z));
      ctx.clip();
      ctx.drawImage(img, -w / 2, -h / 2, w, h);
      const gloss = ctx.createLinearGradient(0, -h / 2, 0, h / 2);
      gloss.addColorStop(0, 'rgba(255,255,255,0.2)'); gloss.addColorStop(0.35, 'rgba(255,255,255,0.02)'); gloss.addColorStop(1, 'rgba(0,0,0,0.2)');
      ctx.fillStyle = gloss; ctx.fillRect(-w / 2, -h / 2, w, h);
      if (p.hitFlash > 0) {
        ctx.fillStyle = `rgba(255, 90, 110, ${clamp(p.hitFlash * 1.8, 0, 0.65)})`;
        ctx.fillRect(-w / 2, -h / 2, w, h);
      }
      ctx.restore();
      roundRectPath(ctx, -w / 2, -h / 2, w, h, Math.max(4, 8 * z));
      ctx.strokeStyle = local ? '#b9f7ff' : 'rgba(255, 255, 255, 0.8)';
      ctx.lineWidth = local ? Math.max(2, 2.8 * z) : Math.max(1.4, 1.8 * z);
      ctx.stroke();
      ctx.restore();

      // Owner colour pip under the flag
      ctx.save();
      ctx.fillStyle = col;
      ctx.beginPath(); ctx.arc(X, Y + h * 0.5 + 2 * z, Math.max(2, 3.2 * z), 0, TAU); ctx.fill();
      ctx.restore();

      if (p.overdrive > 0) {
        ctx.save();
        ctx.strokeStyle = 'rgba(255, 159, 67, 0.8)'; ctx.lineWidth = Math.max(1.5, 2.2 * z);
        for (let k = 0; k < 3; k++) {
          const a0 = t * 2.4 + k * (TAU / 3);
          ctx.beginPath(); ctx.arc(X, Y, 42 * z, a0, a0 + 1.15); ctx.stroke();
        }
        ctx.restore();
      }
      if (p.shield > 0 || p.aegis > 0) {
        const gold = p.aegis > 0;
        const shCol = gold ? '#ffd166' : '#63e9ff';
        const rr = (42 + Math.sin(t * 6 + p.x) * 2) * z;
        ctx.save();
        const sg = ctx.createRadialGradient(X, Y, rr * 0.55, X, Y, rr);
        sg.addColorStop(0, hexA(shCol, 0.02)); sg.addColorStop(0.82, hexA(shCol, 0.13)); sg.addColorStop(1, hexA(shCol, 0.32));
        ctx.fillStyle = sg; ctx.beginPath(); ctx.arc(X, Y, rr, 0, TAU); ctx.fill();
        ctx.strokeStyle = hexA(shCol, 0.9); ctx.lineWidth = Math.max(1.8, 2.8 * z);
        ctx.beginPath(); ctx.arc(X, Y, rr, 0, TAU); ctx.stroke();
        ctx.strokeStyle = hexA(shCol, 0.55); ctx.lineWidth = Math.max(1.2, 1.8 * z);
        ctx.setLineDash([12 * z, 14 * z]); ctx.lineDashOffset = -t * 40 * z;
        ctx.beginPath(); ctx.arc(X, Y, rr - 6 * z, 0, TAU); ctx.stroke();
        ctx.setLineDash([]);
        const remain = p.aegis > 0 ? p.aegis / 4.6 : p.shield / 2.8;
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = Math.max(2, 3 * z);
        ctx.beginPath(); ctx.arc(X, Y, rr, -Math.PI / 2, -Math.PI / 2 + TAU * clamp(remain, 0, 1)); ctx.stroke();
        ctx.restore();
      }

      if (!attract) labels.push({ p, X, Y, local, halfH: h / 2, shielded: p.shield > 0 || p.aegis > 0 });
    }

    /* ------------------------------------------------------------- particles */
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

    ctx.save();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (const s of this.texts) {
      const k = clamp(s.life / s.max, 0, 1);
      const X = w2sX(s.x), Y = w2sY(s.y);
      if (X < -90 || X > W + 90 || Y < -40 || Y > H + 40) continue;
      const pop = 1 + 0.25 * Math.max(0, (k - 0.82) / 0.18);
      ctx.globalAlpha = Math.min(1, k * 2.2);
      ctx.font = `800 ${Math.round(s.size * pop)}px "Segoe UI", Tahoma, Arial, sans-serif`;
      ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(3, 8, 18, 0.85)';
      ctx.strokeText(s.str, X, Y);
      ctx.fillStyle = s.color; ctx.fillText(s.str, X, Y);
    }
    ctx.restore();

    /* ------------------------------------------------------------- labels */
    if (!attract) {
      for (const lb of labels) {
        const p = lb.p;
        const name = String(p.name || '');
        const fs = lb.local ? 12.5 : 11.5;
        ctx.font = `700 ${fs}px "Segoe UI", Tahoma, Arial, sans-serif`;
        const tw = ctx.measureText(name).width;
        const pillW = tw + (lb.local ? 22 : 16), pillH = lb.local ? 22 : 20;
        const topY = lb.Y - lb.halfH - (lb.shielded ? 18 * z : 0) - pillH - 9;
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
        const bw = pillW, bh = 3.5, bx = px, by = topY + pillH + 4;
        const ratio = clamp((p.energy || 0) / 180, 0, 1);
        roundRectPath(ctx, bx, by, bw, bh, 2); ctx.fillStyle = 'rgba(2, 8, 18, 0.72)'; ctx.fill();
        roundRectPath(ctx, bx, by, Math.max(2, bw * ratio), bh, 2);
        ctx.fillStyle = ratio > 0.55 ? '#6ff0b4' : ratio > 0.28 ? '#ffd166' : '#ff6b81'; ctx.fill();
        ctx.restore();
      }
    }

    /* ---------------------------------------------- outside-ring arrow */
    const selfP = scene.selfId != null ? (scene.players || []).find((p) => String(p.id) === String(scene.selfId)) : null;
    if (selfP && selfP.alive && !attract) {
      const d = Math.hypot(selfP.x, selfP.y);
      if (d > R + 2) {
        const X = w2sX(selfP.x), Y = w2sY(selfP.y);
        const ang = Math.atan2(-selfP.y, -selfP.x);
        const pulse = 0.6 + 0.4 * Math.sin(t * 10);
        ctx.save();
        ctx.translate(X + Math.cos(ang) * (26 * z + 26), Y + Math.sin(ang) * (26 * z + 26));
        ctx.rotate(ang);
        ctx.fillStyle = `rgba(255, 107, 129, ${0.65 + 0.35 * pulse})`;
        ctx.beginPath(); ctx.moveTo(16, 0); ctx.lineTo(-8, -10); ctx.lineTo(-3, 0); ctx.lineTo(-8, 10); ctx.closePath(); ctx.fill();
        ctx.restore();
      }
    }

    /* --------------------------------------------------- screen-space FX */
    const selfState = selfP && selfP.alive ? selfP : null;
    if (selfState && !attract) {
      const en = Math.max(0, selfState.energy || 0);
      if (en < 30 && scene.state === 'playing') {
        const a = (1 - en / 30) * (0.18 + 0.09 * Math.sin(t * 7));
        const vg = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.32, W / 2, H / 2, Math.max(W, H) * 0.72);
        vg.addColorStop(0, 'rgba(255, 50, 80, 0)'); vg.addColorStop(1, `rgba(255, 50, 80, ${a})`);
        ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
      }
      const dc = Math.hypot(selfState.x, selfState.y);
      const gapToStorm = R - dc;
      if (gapToStorm < 300 && scene.state === 'playing') {
        const kk = clamp(1 - Math.max(0, gapToStorm) / 300, 0, 1);
        const a = (0.05 + 0.24 * kk) * (0.62 + 0.38 * Math.sin(t * (5 + 13 * kk)));
        const vg = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.max(W, H) * 0.72);
        vg.addColorStop(0, 'rgba(255, 40, 70, 0)'); vg.addColorStop(1, `rgba(255, 40, 70, ${a})`);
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

    const vg = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.4, W / 2, H / 2, Math.max(W, H) * 0.78);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.42)');
    ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
  }

  /* ------------------------------------------- storm-edge graphical warning */
  _drawStormWarning(ctx, selfP, R, z, cx, cy, t) {
    const WARN = 300; // world px before the deadly line where the warning visuals start
    const d = Math.hypot(selfP.x, selfP.y);
    const gap = R - d;
    if (gap > WARN) return;
    const k = clamp(1 - gap / WARN, 0, 1); // 0 = entering the warning band, 1 = touching the line
    const ang = Math.atan2(selfP.y, selfP.x);
    const span = clamp(560 / Math.max(R, 200), 0.16, 0.6);
    const ringS = R * z;
    const speed = 5 + 15 * k;
    const pulse = 0.55 + 0.45 * Math.sin(t * speed);
    // 1) translucent energy wall hugging the ring sector next to the player
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, ringS + 26, ang - span, ang + span);
    ctx.closePath();
    ctx.clip();
    const bandW = (150 + 190 * k) * z;
    const wall = ctx.createRadialGradient(cx, cy, Math.max(0, ringS - bandW), cx, cy, ringS + 20);
    wall.addColorStop(0, 'rgba(255, 60, 80, 0)');
    wall.addColorStop(0.55, `rgba(255, 70, 80, ${0.08 + 0.2 * k * pulse})`);
    wall.addColorStop(0.9, `rgba(255, 70, 80, ${0.26 + 0.34 * k * pulse})`);
    wall.addColorStop(1, `rgba(255, 120, 110, ${0.4 + 0.4 * k * pulse})`);
    ctx.fillStyle = wall;
    ctx.fillRect(cx - ringS - 40, cy - ringS - 40, ringS * 2 + 80, ringS * 2 + 80);
    ctx.restore();
    // 2) pulsing arcs right on the edge inside the player's sector
    ctx.save();
    ctx.lineCap = 'round';
    for (let i = 0; i < 3; i++) {
      const rr = ringS - i * (9 + 9 * k) * z;
      const a = clamp((0.34 + 0.46 * pulse + 0.18 * k) * (1 - i * 0.24), 0, 1);
      ctx.strokeStyle = `rgba(255, ${104 - i * 26}, ${112 - i * 26}, ${a})`;
      ctx.lineWidth = Math.max(1.4, (i === 0 ? 5.5 : 2.6) * z);
      if (i > 0) {
        ctx.setLineDash([(13 + 5 * k) * z, (11 + 5 * k) * z]);
        ctx.lineDashOffset = (i === 1 ? 1 : -1) * t * (46 + 160 * k) * z;
      }
      ctx.beginPath(); ctx.arc(cx, cy, rr, ang - span, ang + span); ctx.stroke();
    }
    ctx.setLineDash([]);
    // 3) inward chevrons pointing away from the deadly line
    const chevrons = 5;
    const alpha = clamp((0.3 + 0.5 * pulse) * (0.35 + 0.65 * k), 0, 1);
    ctx.fillStyle = `rgba(255, 96, 104, ${alpha})`;
    ctx.strokeStyle = `rgba(255, 190, 160, ${alpha * 0.8})`;
    ctx.lineWidth = Math.max(1, 1.4 * z);
    const off = (18 + 10 * k) * z;
    for (let c = 0; c < chevrons; c++) {
      const a0 = ang + (c - (chevrons - 1) / 2) * (span * 0.34);
      const x0 = cx + Math.cos(a0) * (ringS - off);
      const y0 = cy + Math.sin(a0) * (ringS - off);
      ctx.save();
      ctx.translate(x0, y0);
      ctx.rotate(a0 + Math.PI); // point inward, away from the edge
      const s = (6 + 4 * k) * z;
      ctx.beginPath(); ctx.moveTo(s, 0); ctx.lineTo(-s * 0.75, -s * 0.8); ctx.lineTo(-s * 0.2, 0); ctx.lineTo(-s * 0.75, s * 0.8); ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.restore();
    }
    // 4) hot white-red edge flash right when the line is very close
    if (k > 0.7) {
      const hot = (k - 0.7) / 0.3;
      ctx.strokeStyle = `rgba(255, 235, 220, ${hot * (0.35 + 0.45 * Math.abs(Math.sin(t * 18)))})`;
      ctx.lineWidth = Math.max(2, 3.2 * z);
      ctx.beginPath(); ctx.arc(cx, cy, ringS, ang - span, ang + span); ctx.stroke();
    }
    ctx.restore();
  }

  /* ------------------------------------------------------------- minimap */
  _syncMinimapTiles(scene, force = false) {
    const terr = this._territoryOf(scene);
    if (!terr) return false;
    const now = (typeof performance !== 'undefined' ? performance.now() : Date.now());
    if (!force && now - this._minimapLast < 180) return true;
    this._minimapLast = now;
    const owner = terr.owner, prev = this._minimapOwner;
    const players = scene.players || [];
    let sig = '';
    for (let i = 0; i < players.length; i++) sig += (players[i].country || '') + ',';
    let changed = sig !== this._minimapSig;
    this._minimapSig = sig;
    const n = Math.min(owner.length, prev.length);
    if (!changed) {
      for (let i = 0; i < n; i++) { if (owner[i] !== prev[i]) { changed = true; break; } }
    }
    if (!changed) return true;
    for (let i = 0; i < n; i++) prev[i] = owner[i];
    // Palette: index 0 = neutral background, k = flag k's accent colour.
    const pal = [[8, 15, 28]];
    for (const p of players) pal.push(countryRgb(p.country));
    const res = this._mmRes, F = this._mmFactor;
    const data = this._minimapImg.data;
    for (let my = 0; my < res; my++) {
      for (let mx = 0; mx < res; mx++) {
        let ow = 0;
        for (let dy = 0; dy < F && !ow; dy++) {
          const gy = my * F + dy;
          if (gy >= GN) break;
          const row = gy * GN;
          for (let dx = 0; dx < F; dx++) {
            const gx = mx * F + dx;
            if (gx >= GN) break;
            const v = owner[row + gx];
            if (v > 0) { ow = v; break; }
          }
        }
        const rgb = pal[ow] || pal[0];
        const o = (my * res + mx) * 4;
        data[o] = rgb[0]; data[o + 1] = rgb[1]; data[o + 2] = rgb[2]; data[o + 3] = 255;
      }
    }
    this._minimapCtx.putImageData(this._minimapImg, 0, 0);
    return true;
  }

  renderMinimap(canvas, scene, selfId) {
    if (!canvas) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const cssW = Math.max(40, canvas.clientWidth || 132);
    const px = Math.round(cssW * dpr);
    if (canvas.width !== px || canvas.height !== px) { canvas.width = px; canvas.height = px; }
    const c = canvas.getContext('2d');
    const S = canvas.width;
    const hasTerr = this._syncMinimapTiles(scene);
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, S, S);
    // Zoom-to-action minimap: shows the settled band around the flags, growing as they explore.
    let far = 700;
    for (const p of scene.players || []) if (p.alive) far = Math.max(far, Math.hypot(p.x, p.y));
    const range = clamp(Math.max(far + 900, 2600), 2200, GHALF);
    const half = S / 2;
    c.save();
    c.beginPath(); c.arc(half, half, half - 1, 0, TAU); c.clip();
    c.fillStyle = '#081120'; c.fillRect(0, 0, S, S);
    if (hasTerr) {
      const F = this._mmFactor;
      const src = (GHALF - range) / GCELL / F;
      const srcSize = (2 * range) / GCELL / F;
      c.imageSmoothingEnabled = true;
      c.drawImage(this._minimapCanvas, src, src, srcSize, srcSize, 0, 0, S, S);
    }
    // storm tint outside the current ring (only when the ring is inside the minimap window)
    const R = scene.radius || 9000;
    const rs = (R / range) * half;
    if (R < range) {
      c.save();
      c.beginPath(); c.rect(0, 0, S, S); c.arc(half, half, rs, 0, TAU, true); c.clip('evenodd');
      c.fillStyle = 'rgba(4, 8, 18, 0.6)'; c.fillRect(0, 0, S, S);
      c.restore();
      c.strokeStyle = 'rgba(255, 120, 130, 0.75)'; c.lineWidth = 1.4; c.beginPath(); c.arc(half, half, rs, 0, TAU); c.stroke();
    }
    // players
    for (const p of scene.players || []) {
      if (!p.alive) continue;
      const x = clamp((p.x / range) * half + half, 3, S - 3), y = clamp((p.y / range) * half + half, 3, S - 3);
      const self = selfId != null && String(p.id) === String(selfId);
      c.beginPath(); c.arc(x, y, self ? 4.4 : 2.6, 0, TAU);
      c.fillStyle = self ? '#ffffff' : countryColor(p.country);
      c.fill();
      if (self) { c.lineWidth = 1.4; c.strokeStyle = '#082033'; c.stroke(); }
    }
    c.restore();
    c.strokeStyle = 'rgba(160, 200, 255, 0.4)'; c.lineWidth = Math.max(1.5, S * 0.012);
    c.beginPath(); c.arc(half, half, half - 1.5, 0, TAU); c.stroke();
  }
}

/* Small helper used by HUD code to render a flag swatch without the canvas scene. */
export function flagSwatchStyle(country) {
  const c = countryColor(country);
  return `background:${c}`;
}
export { flagPath, GRID };
