/*
 * NATIONS.IO canvas renderer: flag-territory map, trails, waving flag heads,
 * orbs, power-ups, meteors and FX. Works with a Sim instance (solo / attract)
 * or a snapshot-backed scene (multiplayer).
 */
import { FLAG_IMAGES, flagPath, countryColor, countryRgb } from './flags.js';
import { GRID, TUNING } from './sim.js';

const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;

const GN = GRID.N, GCELL = GRID.CELL, GHALF = GRID.HALF, GSIZE = GRID.SIZE;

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
  const R = 0.6; // corner radius in grid cells (~7.2 px in world space)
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
function rgbCss(rgb, a = 1) {
  return `rgba(${rgb[0] | 0}, ${rgb[1] | 0}, ${rgb[2] | 0}, ${a})`;
}
function mixRgb(a, b, k) {
  return [Math.round(a[0] + (b[0] - a[0]) * k), Math.round(a[1] + (b[1] - a[1]) * k), Math.round(a[2] + (b[2] - a[2]) * k)];
}

/* Fixed world-space terrain tile: soft relief shading + very fine organic contour lines.
 * Periodic integer-frequency waves keep the texture seamless and stable under camera motion. */
function makeTerrainTile(seed) {
  const S = 384;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const x = c.getContext('2d');
  const img = x.createImageData(S, S), data = img.data;
  let st = ((seed >>> 0) ^ 0x9e3779b9) >>> 0 || 1;
  const rnd = () => {
    st ^= st << 13; st >>>= 0; st ^= st >>> 17; st ^= st >>> 5; st >>>= 0;
    return st / 4294967296;
  };
  const freqs = [[1, 1], [2, -1], [1, 2], [3, 1], [-2, 3], [4, -2], [3, -4], [5, 2], [2, 5], [-4, 3], [6, -1], [1, -5]];
  const waves = [];
  let ampSum = 0;
  for (const [fx, fy] of freqs) {
    const amp = 0.55 + rnd() * 0.7, phase = rnd() * TAU;
    waves.push({ fx, fy, amp, phase });
    ampSum += amp;
  }
  for (let py = 0; py < S; py++) {
    const v = py / S;
    for (let px = 0; px < S; px++) {
      const u = px / S;
      let h = 0;
      for (let k = 0; k < waves.length; k++) {
        const w = waves[k];
        h += w.amp * Math.cos(TAU * (w.fx * u + w.fy * v) + w.phase);
      }
      const val = clamp(0.5 + 0.5 * h / ampSum, 0, 1);
      const bands = val * 8.5;
      const frac = bands - Math.floor(bands);
      const edge = Math.min(frac, 1 - frac);
      const line = clamp(1 - edge / 0.06, 0, 1);
      let rr, gg, bb, aa;
      if (line > 0.08) {
        const l = line * line * (3 - 2 * line);
        rr = 222; gg = 236; bb = 246;
        aa = l * 19 + (val - 0.5) * 7;
      } else if (val >= 0.5) {
        rr = 255; gg = 255; bb = 255;
        aa = (val - 0.5) * 2 * 26;
      } else {
        rr = 0; gg = 0; bb = 0;
        aa = (0.5 - val) * 2 * 36;
      }
      aa = aa < 0 ? 0 : aa > 72 ? 72 : aa;
      const o = (py * S + px) * 4;
      data[o] = rr; data[o + 1] = gg; data[o + 2] = bb; data[o + 3] = aa;
    }
  }
  x.putImageData(img, 0, 0);
  return c;
}

/* Rasterise each loaded SVG flag once into a 270×180 canvas (aspect ratio preserved, centred)
 * so the waving-strip renderer and the collapsing-flag effect always sample a stable bitmap. */
const FLAG_WAVE_CACHE = new Map();
function flagSourceSize(src) {
  if (!src) return null;
  if (typeof src.getContext === 'function') {
    const w = Number(src.width) || 0, h = Number(src.height) || 0;
    return w > 0 && h > 0 ? { w, h } : null;
  }
  if (src.complete && src.naturalWidth > 0 && src.naturalHeight > 0) {
    return { w: src.naturalWidth, h: src.naturalHeight };
  }
  return null;
}
function flagWaveCanvas(country) {
  const key = FLAG_IMAGES[country] ? country : 'sy';
  if (FLAG_WAVE_CACHE.has(key)) return FLAG_WAVE_CACHE.get(key);
  const img = FLAG_IMAGES[key];
  const dims = flagSourceSize(img);
  if (!dims) return null;
  const W = 270, H = 180;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const x = c.getContext('2d');
  if (!x) return null;
  x.imageSmoothingEnabled = true;
  x.imageSmoothingQuality = 'high';
  x.fillStyle = '#0a1626';
  x.fillRect(0, 0, W, H);
  const k = Math.min(W / dims.w, H / dims.h);
  const dw = dims.w * k, dh = dims.h * k;
  x.drawImage(img, (W - dw) / 2, (H - dh) / 2, dw, dh);
  FLAG_WAVE_CACHE.set(key, c);
  return c;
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
    this._claimFx = [];
    this._collapseFx = [];
    this._cracks = [];
    this._castleFx = [];
    this.capitalThreat = null;
    this.trailDanger = 0;
    this._perfAvg = 1 / 60;
    this.lowFx = false;
    this.flashColor = '#ffffff';
    this.flashAlpha = 0;
    this.shakeAmp = 0;
    this.cam = { x: 0, y: 0, zoom: 0.85, snap: true };
    this.theme = THEMES[1];
    this.seedHash = 1;
    this.time = 0;
    this.attract = true;

    // World-anchored terrain texture + tiny sampled minimap image rebuilt only when ownership changes.
    this._terrainTile = null;
    this._terrainPatternCache = null;
    // Cached visible-region geometry (fills, smooth contours, inner shadows). Rebuilt only when the
    // ownership version changes or the camera crosses a chunk boundary — never every frame.
    this._geo = { key: '', fills: new Map(), borderPaths: new Map(), innerPaths: new Map(), selfOwner: 0 };
    this._minimapVersion = null;
    this._breaks = [];
    this._anglePrev = new Map();
    this._leadX = 0; this._leadY = 0;
    this.trailCritical = false;
    this.trailThreat = null;
    // Active cosmetic skin for the local player's flag-bearer (purely visual).
    this.localSkin = null;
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
    this._claimFx.length = 0; this._collapseFx.length = 0; this._cracks.length = 0; this._castleFx.length = 0;
    this._breaks.length = 0; this._anglePrev.clear();
    this.capitalThreat = null; this.trailDanger = 0; this.trailCritical = false; this.trailThreat = null;
    this.flashAlpha = 0; this.shakeAmp = 0;
    this._minimapOwner.fill(-1);
    this._minimapLast = -1e9;
    this._minimapSig = '';
    this._minimapVersion = null;
    this._terrainTile = null;
    this._terrainPatternCache = null;
    this._geo = { key: '', fills: new Map(), borderPaths: new Map(), innerPaths: new Map(), selfOwner: 0 };
    this._leadX = 0; this._leadY = 0;
    if (snap) this.cam.snap = true;
  }

  setLocalSkin(skin) { this.localSkin = skin && skin.id ? skin : null; }
  // Keep feedback tactile but never dizzying: short, soft shake scaled well below the old peaks.
  shake(amount) { this.shakeAmp = Math.min(12, Math.max(this.shakeAmp, amount * 0.58)); }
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
            // Keep pickup feedback quiet: tiny burst only for combos, no confetti on every orb.
            if (e.combo >= 2) this.burst(e.x, e.y, '#8dffe0', 2, 110, 1.8, 0.3);
            if (e.combo >= 2) this.text(e.x, e.y - 14, `+${e.amount}`, '#a9ffe8', 12 + Math.min(4, e.combo), 0.6);
            if (e.combo >= 3 && !localSound) localSound = { name: 'combo', combo: e.combo };
          }
          break;
        }
        case 'gold': {
          if (isLocal(e.id)) {
            this.burst(e.x, e.y, '#ffe08a', 7, 190, 2.6, 0.5);
            this.ring(e.x, e.y, 10, 50, '#ffd166', 0.42, 2.6);
            this.text(e.x, e.y - 18, `+${e.amount}`, '#ffe08a', 17, 0.85);
          }
          break;
        }
        case 'claim': {
          const mine = isLocal(e.id);
          const cells = Math.max(1, e.cells || 1);
          const big = cells >= 160;
          const huge = cells >= 420;
          const n = this.lowFx ? Math.min(14, 6 + cells * 0.2) : Math.min(big ? 32 : 26, 8 + cells * 0.42);
          // Colour wave starts at the closure point where the trail met own land (fallback: centroid).
          const ox = Number.isFinite(e.px) ? e.px : e.x;
          const oy = Number.isFinite(e.py) ? e.py : e.y;
          let runPath = null, maxD = 0;
          if (e.runs && e.runs.length) {
            runPath = new Path2D();
            for (let r = 0; r + 2 < e.runs.length; r += 3) {
              const gy = e.runs[r], gx = e.runs[r + 1], len = e.runs[r + 2];
              // Stored in world-local coordinates (same space the territory layer is drawn in).
              const rx = gx * GCELL, ry = gy * GCELL, rw = len * GCELL, rh = GCELL;
              runPath.rect(rx, ry, rw + 0.3, rh + 0.3);
              const nx = clamp(ox + GHALF, rx, rx + rw), ny = clamp(oy + GHALF, ry, ry + rh);
              const d = Math.hypot(ox + GHALF - nx, oy + GHALF - ny);
              if (d > maxD) maxD = d;
            }
          }
          const waveR = clamp(Math.max(maxD + 40, Math.sqrt(cells) * GCELL * 0.85), 70, 1900);
          this.ring(e.x, e.y, 16, Math.min(190 + (big ? 40 : 0), 46 + cells * 1.5), mine ? '#9dffe6' : '#ffffff', big ? 0.66 : 0.55, mine ? (big ? 5 : 4) : 2.5);
          if (big) this.ring(ox, oy, 10, mine ? 120 : 84, mine ? '#d6fff5' : '#ffffff', 0.5, 2.6);
          if (huge) {
            this.ring(e.x, e.y, 34, 320, '#b6ffe9', 0.9, 6);
            this.ring(e.x, e.y, 20, 200, '#ffe08a', 0.75, 3.2);
          }
          // Smooth colour wave spreading from the closure point over the freshly painted region.
          this._claimFx.push({
            id: e.id, x: ox, y: oy,
            r: waveR, runPath, ownerCode: 0,
            life: big ? 0.46 : 0.34, max: big ? 0.46 : 0.34,
          });
          if (this._claimFx.length > 18) this._claimFx.splice(0, this._claimFx.length - 18);
          if (mine) {
            // Subtle "home again" ripple where the trail rejoined own land.
            this.ring(ox, oy, 8, big ? 64 : 48, '#e6fffb', 0.42, 2.2);
            this.burst(e.x, e.y, '#a8ffe2', Math.round(n), big ? 340 : 300, 3.2, 0.7);
            if (e.stolen > 0) this.burst(e.x, e.y, '#ffd166', Math.round(Math.min(18, 6 + e.stolen * 0.45)), 260, 3, 0.65);
            this.text(e.x, e.y - 26, `+${cells}`, '#b6ffe9', big ? 24 : 20, 1.05);
            if (e.stolen > 0) this.text(e.x, e.y - (big ? 56 : 52), e._stolenText || '', '#ffe08a', big ? 16 : 14, 1.05);
            if (huge) this.text(e.x, e.y - 82, e._hugeText || '', '#ffe9a8', 17, 1.25);
            this.flash('#7dffcf', huge ? 0.14 : big ? 0.1 : 0.07);
            this.shake(clamp(3 + Math.min(7, cells * 0.07) + (huge ? 5 : 0), 0, 15));
          }
          break;
        }
        case 'cut': {
          const mine = isLocal(e.id), byMe = isLocal(e.by);
          const col = byMe ? '#8dffd2' : '#ff9aa8';
          this.burst(e.x, e.y, col, mine ? 22 : 9, 330, 3.4, 0.6);
          this.ring(e.x, e.y, 10, mine ? 120 : 60, col, 0.46, 3.5);
          // Clear break mark exactly where the trail was severed.
          this._breaks.push({ x: e.x, y: e.y, color: col, life: mine ? 0.62 : 0.42, max: mine ? 0.62 : 0.42, big: mine || byMe });
          if (this._breaks.length > 10) this._breaks.splice(0, this._breaks.length - 10);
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
          this.ring(e.x, e.y, 16, 96, '#9fefff', 0.48, 5);
          this.ring(e.x, e.y, 10, 62, '#ffffff', 0.36, 2.5);
          this.burst(e.x, e.y, '#c7f7ff', 16, 280, 2.8, 0.5);
          this.burst(e.x, e.y, '#ffd166', 6, 180, 2.2, 0.42);
          if (isLocal(e.id) || isLocal(e.by)) {
            this.text(e.x, e.y - 34, e._blockText || '', '#c7f7ff', 14, 0.75);
            this.flash('#9fefff', 0.06); this.shake(3);
          }
          break;
        }
        case 'collapse': {
          if (e.runs && e.runs.length) {
            this._collapseFx.push({
              runs: e.runs, country: e.country || 'sy', cells: e.cells || 0,
              life: 0.5, max: 0.5, x: e.x || 0, y: e.y || 0,
            });
            if (this._collapseFx.length > 10) this._collapseFx.splice(0, this._collapseFx.length - 10);
          }
          if (e.cause === 'supply' && (isLocal(e.by) || isLocal(e.id))) {
            if (sfx && e.cells >= 80) sfx.play('collapse');
          }
          break;
        }
        case 'supplyCut': {
          const col = countryColor(e.byCountry || 'sy');
          this._cracks.push({
            x: e.x || 0, y: e.y || 0, color: col, seed: Math.random() * 6.28,
            life: 0.48, max: 0.48, size: clamp(34 + Math.sqrt(Math.max(1, e.cells || 1)) * 4.5, 42, 170),
          });
          if (this._cracks.length > 12) this._cracks.splice(0, this._cracks.length - 12);
          this.ring(e.x || 0, e.y || 0, 12, 86, col, 0.42, 2.4);
          if (isLocal(e.by) || isLocal(e.id)) {
            const d = Math.hypot((e.x || 0) - this.cam.x, (e.y || 0) - this.cam.y);
            this.shake(clamp(9 - d / 120, 1, 8));
            if (sfx) sfx.play('supplyCut');
          }
          break;
        }
        case 'capitalCaptured': {
          const col = countryColor(e.byCountry || 'sy');
          const oldCol = countryColor(e.country || 'sy');
          this.ring(e.x, e.y, 26, 240, col, 0.7, 5);
          this.ring(e.x, e.y, 14, 150, '#ffffff', 0.55, 3);
          this.ring(e.x, e.y, 20, 110, oldCol, 0.6, 4);
          this.burst(e.x, e.y, '#ffffff', 24, 360, 3.6, 0.75);
          this.burst(e.x, e.y, col, 26, 300, 3.4, 0.8);
          this.burst(e.x, e.y, '#ffd166', 14, 230, 3, 0.65);
          if (e.runs && e.runs.length) {
            this._collapseFx.push({ runs: e.runs, country: e.country || 'sy', cells: e.cells || 0, life: 0.5, max: 0.5, x: e.x, y: e.y });
            if (this._collapseFx.length > 10) this._collapseFx.splice(0, this._collapseFx.length - 10);
          }
          this._castleFx.push({ x: e.x, y: e.y, country: e.country || 'sy', byCountry: e.byCountry || 'sy', life: 1.25, max: 1.25 });
          if (this._castleFx.length > 6) this._castleFx.splice(0, this._castleFx.length - 6);
          const d = Math.hypot(e.x - this.cam.x, e.y - this.cam.y);
          this.shake(clamp(22 - d / 70, 3, 19));
          this.flash(col, 0.1);
          if (sfx) sfx.play('capitalDown');
          break;
        }
        case 'capitalMoved': {
          const col = countryColor(e.country || 'sy');
          this.ring(e.x, e.y, 10, 110, col, 0.55, 3.2);
          this.ring(e.x, e.y, 6, 64, '#ffffff', 0.45, 2);
          this.burst(e.x, e.y, col, 14, 220, 2.8, 0.55);
          break;
        }
        case 'capitalDefended': {
          if (isLocal(e.id)) {
            this.ring(e.x, e.y, 18, 128, '#9dffe6', 0.6, 3.4);
            this.ring(e.x, e.y, 10, 78, '#ffffff', 0.45, 2);
          }
          break;
        }
        case 'eliminate': {
          if (e.cause === 'capital_captured') break; // capitalCaptured owns this collapse effect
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
        case 'rivalry': {
          if (e.action === 'done' && isLocal(e.id)) {
            const col = countryColor(e.country || 'sy');
            this.ring(e.x, e.y, 16, 168, col, 0.72, 5);
            this.ring(e.x, e.y, 8, 96, '#ffffff', 0.5, 3);
            this.burst(e.x, e.y, col, 24, 360, 3.4, 0.75);
            this.burst(e.x, e.y, '#ffd166', 10, 240, 2.8, 0.6);
            this.flash(col, 0.17);
            this.shake(5);
            this.text(e.x, e.y - 38, e._rivalryDoneText || '', '#ffffff', 18, 1.05);
          } else if (e.action === 'start' && isLocal(e.id)) {
            this.ring(e.x, e.y, 10, 64, '#ffd166', 0.45, 3);
            this.flash('#ffd166', 0.06);
            this.shake(2);
          }
          break;
        }
        case 'end': break;
        default: break;
      }
    }
    if (localSound && sfx) sfx.play(localSound.name, { combo: localSound.combo });
  }

  /* ---------------------------------------------------------- territory map */

  _flagCanvas(country) {
    return flagWaveCanvas(country);
  }

  _terrainPattern() {
    if (this._terrainPatternCache) return this._terrainPatternCache;
    if (!this._terrainTile) this._terrainTile = makeTerrainTile(this.seedHash);
    try {
      this._terrainPatternCache = this.ctx.createPattern(this._terrainTile, 'repeat');
    } catch (e) {
      this._terrainPatternCache = null;
    }
    return this._terrainPatternCache;
  }

  _territoryOf(scene) {
    if (scene.territory && scene.territory.owner) return scene.territory;
    if (scene.owner) return { owner: scene.owner, version: scene.territoryVersion };
    return null;
  }

  /* Cheap fallback signature when a scene provides no ownership version. */
  _regionHash(owner, gx0, gx1, gy0, gy1) {
    let h = 2166136261;
    for (let gy = gy0; gy <= gy1; gy++) {
      const row = gy * GN;
      for (let gx = gx0; gx <= gx1; gx++) {
        h ^= owner[row + gx];
        h = Math.imul(h, 16777619);
      }
    }
    return h >>> 0;
  }

  /* Build cached visible-region geometry: per-owner land fills, deduplicated smooth border
   * contours and full inner perimeters. All paths are stored in world-local coordinates
   * (grid cell * GCELL) so they can be reused across frames without rebuilding. */
  _buildGeo(owner, gx0, gx1, gy0, gy1, selfOwner, key) {
    const fills = new Map();
    for (let gy = gy0; gy <= gy1; gy++) {
      const row = gy * GN;
      let gx = gx0;
      while (gx <= gx1) {
        const ow = owner[row + gx];
        if (ow <= 0) { gx++; continue; }
        let end = gx + 1;
        while (end <= gx1 && owner[row + end] === ow) end++;
        let path = fills.get(ow);
        if (!path) { path = new Path2D(); fills.set(ow, path); }
        // Overlap rows slightly so no grid seams show through; ownership grid stays exact.
        path.rect(gx * GCELL, gy * GCELL, (end - gx) * GCELL, GCELL + 0.35);
        gx = end;
      }
    }
    const VW = GN + 1;
    const graphs = new Map();
    const innerGraphs = new Map();
    const addEdge = (collection, ow, ax, ay, bx, by) => {
      let g = collection.get(ow);
      if (!g) { g = { ax: [], ay: [], bx: [], by: [], out: new Map(), done: [] }; collection.set(ow, g); }
      const idx = g.ax.length;
      g.ax.push(ax); g.ay.push(ay); g.bx.push(bx); g.by.push(by); g.done.push(false);
      const k = ay * VW + ax;
      let list = g.out.get(k);
      if (!list) { list = []; g.out.set(k, list); }
      list.push(idx);
    };
    for (let gy = gy0; gy <= gy1; gy++) {
      const row = gy * GN;
      for (let gx = gx0; gx <= gx1; gx++) {
        const i = row + gx;
        const ow = owner[i];
        if (ow <= 0) continue;
        const up = gy > 0 ? owner[i - GN] : 0;
        const down = gy + 1 < GN ? owner[i + GN] : 0;
        const left = gx > 0 ? owner[i - 1] : 0;
        const right = gx + 1 < GN ? owner[i + 1] : 0;
        const mine = ow === selfOwner;
        if (up !== ow && (mine || up === 0 || ow < up)) addEdge(graphs, ow, gx, gy, gx + 1, gy);
        if (right !== ow && (mine || right === 0 || ow < right)) addEdge(graphs, ow, gx + 1, gy, gx + 1, gy + 1);
        if (down !== ow && (mine || down === 0 || ow < down)) addEdge(graphs, ow, gx + 1, gy + 1, gx, gy + 1);
        if (left !== ow && (mine || left === 0 || ow < left)) addEdge(graphs, ow, gx, gy + 1, gx, gy);
        if (up !== ow) addEdge(innerGraphs, ow, gx, gy, gx + 1, gy);
        if (right !== ow) addEdge(innerGraphs, ow, gx + 1, gy, gx + 1, gy + 1);
        if (down !== ow) addEdge(innerGraphs, ow, gx + 1, gy + 1, gx, gy + 1);
        if (left !== ow) addEdge(innerGraphs, ow, gx, gy + 1, gx, gy);
      }
    }
    const isStraight = (a, b, c) => {
      const dx1 = b[0] - a[0], dy1 = b[1] - a[1], dx2 = c[0] - b[0], dy2 = c[1] - b[1];
      return dx1 * dy2 - dy1 * dx2 === 0 && dx1 * dx2 + dy1 * dy2 > 0;
    };
    const toLocal = (v) => v * GCELL;
    const traceLocal = (collection) => {
      const out = new Map();
      for (const [ow, g] of collection) {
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
          if (pts.length) addSmoothChain(path, pts, closed, toLocal, toLocal);
        }
        out.set(ow, path);
      }
      return out;
    };
    const borderPaths = traceLocal(graphs);
    const innerPaths = traceLocal(innerGraphs);
    return { key, fills, borderPaths, innerPaths, selfOwner };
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

    let selfOwner = 0;
    if (selfId != null) {
      for (let k = 0; k < players.length; k++) {
        if (players[k] && String(players[k].id) === selfId) { selfOwner = k + 1; break; }
      }
    }

    // Padded, chunk-aligned cell region so small camera moves reuse cached geometry.
    const CH = 4;
    const gx0 = Math.max(0, Math.floor(x0 / CH) * CH - CH);
    const gx1 = Math.min(GN - 1, Math.ceil((x1 + 1) / CH) * CH + CH);
    const gy0 = Math.max(0, Math.floor(y0 / CH) * CH - CH);
    const gy1 = Math.min(GN - 1, Math.ceil((y1 + 1) / CH) * CH + CH);
    const version = terr.version != null ? terr.version : (scene.territoryVersion != null ? scene.territoryVersion : null);
    let psig = '';
    for (let k = 0; k < players.length; k++) { const p = players[k]; psig += p ? (p.country || '') + ';' : '-;'; }
    const vkey = version != null ? String(version) : 'h' + this._regionHash(owner, gx0, gx1, gy0, gy1);
    const key = vkey + '|' + gx0 + ',' + gx1 + ',' + gy0 + ',' + gy1 + '|' + selfOwner + '|' + psig;
    // Geometry is rebuilt only when ownership changes or the padded viewport enters new chunks.
    if (this._geo.key !== key) this._geo = this._buildGeo(owner, gx0, gx1, gy0, gy1, selfOwner, key);
    const fills = this._geo.fills, borderPaths = this._geo.borderPaths, innerPaths = this._geo.innerPaths;

    // Everything below is drawn in world-local coordinates (local = world + GHALF).
    ctx.save();
    ctx.translate(w2sX(-GHALF), w2sY(-GHALF));
    ctx.scale(z, z);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    // 1) Topographic land fills (world-anchored texture stays fixed while the camera moves).
    const pat = this._terrainPattern();
    for (const [ow, path] of fills) {
      const pl = players[ow - 1];
      const country = pl ? pl.country : 'sy';
      const rgb = countryRgb(country);
      const light = mixRgb(rgb, [255, 255, 255], 0.2);
      const dark = mixRgb(rgb, [4, 10, 22], 0.38);
      let style = rgbCss(rgb);
      const capX = pl ? Number(pl.capitalX) : NaN, capY = pl ? Number(pl.capitalY) : NaN;
      if (Number.isFinite(capX) && Number.isFinite(capY)) {
        const lx = capX + GHALF, ly = capY + GHALF;
        const span = clamp(Math.sqrt(Math.max(1, pl.cells || 300)) * GCELL * 0.62, 260, 1600);
        const grad = ctx.createRadialGradient(lx, ly, 0, lx, ly, span);
        grad.addColorStop(0, rgbCss(light));
        grad.addColorStop(0.42, rgbCss(rgb));
        grad.addColorStop(1, rgbCss(dark));
        style = grad;
      } else {
        const grad = ctx.createLinearGradient(0, 0, 0, GSIZE);
        grad.addColorStop(0, rgbCss(light));
        grad.addColorStop(0.5, rgbCss(rgb));
        grad.addColorStop(1, rgbCss(dark));
        style = grad;
      }
      ctx.fillStyle = style;
      ctx.fill(path);
      if (pat) { ctx.fillStyle = pat; ctx.fill(path); }
    }

    // 2) Calm inner lighting near borders + subtle inner shadow, clipped to each country's land.
    if (innerPaths.size) {
      ctx.save();
      ctx.lineJoin = 'round'; ctx.lineCap = 'round';
      for (const [ow, ipath] of innerPaths) {
        const fp = fills.get(ow);
        if (!fp) continue;
        ctx.save();
        ctx.clip(fp);
        ctx.strokeStyle = 'rgba(255,255,255,0.07)';
        ctx.lineWidth = 26;
        ctx.stroke(ipath);
        ctx.strokeStyle = 'rgba(2,8,18,0.2)';
        ctx.lineWidth = 7;
        ctx.stroke(ipath);
        ctx.restore();
      }
      ctx.restore();
    }

    // 3) Smooth colour wave from the closure point over freshly claimed cells.
    if (this._claimFx.length) {
      const pad = 48;
      const vx = camX - W / (2 * z) - pad, vy = camY - H / (2 * z) - pad;
      const vw = W / z + pad * 2, vh = H / z + pad * 2;
      const ownerById = new Map();
      for (let k = 0; k < players.length; k++) if (players[k]) ownerById.set(String(players[k].id), k + 1);
      for (const fx of this._claimFx) {
        if (fx.x + fx.r < vx || fx.x - fx.r > vx + vw || fx.y + fx.r < vy || fx.y - fx.r > vy + vh) continue;
        const ownerCode = ownerById.get(String(fx.id)) || 0;
        const path = ownerCode > 0 ? fills.get(ownerCode) : null;
        const pl = ownerCode > 0 ? players[ownerCode - 1] : null;
        const rgb = countryRgb(pl ? pl.country : 'sy');
        const pr = clamp(1 - fx.life / fx.max, 0, 1);
        // Immediate ownership tint over the exact new cells (fades as the wave crosses them).
        if (fx.runPath) {
          const flashA = 0.42 * Math.pow(1 - pr, 1.8);
          if (flashA > 0.015) {
            ctx.save();
            ctx.globalAlpha = flashA;
            ctx.fillStyle = rgbCss(mixRgb(rgb, [255, 255, 255], 0.62));
            ctx.fill(fx.runPath);
            ctx.restore();
          }
        }
        if (!path) continue;
        const ease = 1 - Math.pow(1 - pr, 2.3);
        const wave = Math.max(0, fx.r * ease);
        const soft = Math.max(20, fx.r * 0.15);
        const px = fx.x + GHALF, py = fx.y + GHALF;
        ctx.save();
        ctx.clip(path);
        const veil = 0.38 * (1 - clamp((pr - 0.72) / 0.28, 0, 1));
        const g = ctx.createRadialGradient(px, py, Math.max(0, wave - soft), px, py, wave + soft);
        g.addColorStop(0, 'rgba(4, 10, 20, 0)');
        g.addColorStop(0.55, 'rgba(4, 10, 20, 0.03)');
        g.addColorStop(0.8, 'rgba(4, 10, 20, ' + (veil * 0.55) + ')');
        g.addColorStop(1, 'rgba(4, 10, 20, ' + veil + ')');
        ctx.fillStyle = g;
        ctx.fillRect(vx + GHALF, vy + GHALF, vw, vh);
        if (wave > 2) {
          const band = Math.max(10, fx.r * 0.045);
          const ring = ctx.createRadialGradient(px, py, Math.max(0, wave - band), px, py, wave + band);
          ring.addColorStop(0, 'rgba(255,255,255,0)');
          ring.addColorStop(0.5, 'rgba(255,255,255,' + (0.42 * (1 - pr)) + ')');
          ring.addColorStop(1, 'rgba(255,255,255,0)');
          ctx.fillStyle = ring;
          const rr = wave + band + 2;
          ctx.fillRect(px - rr, py - rr, rr * 2, rr * 2);
        }
        ctx.restore();
      }
    }

    // 4) Collapse fade: the severed region keeps its old colour briefly (~0.5s) then turns neutral.
    if (this._collapseFx.length) {
      const pad = 60;
      const vx = camX - W / (2 * z) - pad, vy = camY - H / (2 * z) - pad;
      const vw = W / z + pad * 2, vh = H / z + pad * 2;
      for (const fx of this._collapseFx) {
        if (!fx.runs || !fx.runs.length) continue;
        const k = clamp(fx.life / fx.max, 0, 1);
        const alpha = Math.pow(k, 1.35) * 0.94;
        if (alpha <= 0.01) continue;
        const rgb = countryRgb(fx.country || 'sy');
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = rgbCss(mixRgb(rgb, [255, 255, 255], 0.06));
        for (let r = 0; r + 2 < fx.runs.length; r += 3) {
          const gy = fx.runs[r], gx = fx.runs[r + 1], len = fx.runs[r + 2];
          const rx = gx * GCELL, ry = gy * GCELL;
          const rw = len * GCELL, rh = GCELL + 0.35;
          if (rx + rw < vx + GHALF || rx > vx + GHALF + vw || ry + rh < vy + GHALF || ry > vy + GHALF + vh) continue;
          ctx.fillRect(rx, ry, rw + 0.25, rh);
        }
        ctx.restore();
      }
    }

    // 5) Borders: continuous smooth contours. Rivals get dim country-coloured lines; the local
    // country gets a subtle connected glow so it stands out without heavy neon.
    const selfPath = selfOwner ? borderPaths.get(selfOwner) : null;
    ctx.save();
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    const px = 1 / z; // one screen pixel in local units (keeps border weight constant while zooming)
    for (const [ow, path] of borderPaths) {
      if (ow === selfOwner) continue;
      ctx.strokeStyle = 'rgba(3, 8, 18, 0.42)';
      ctx.lineWidth = 3.4 * px;
      ctx.stroke(path);
    }
    for (const [ow, path] of borderPaths) {
      if (ow === selfOwner) continue;
      const pl = players[ow - 1];
      const rgb = countryRgb(pl ? pl.country : 'sy');
      ctx.strokeStyle = rgbCss(mixRgb(rgb, [255, 255, 255], 0.34), 0.8);
      ctx.lineWidth = 1.7 * px;
      ctx.stroke(path);
    }
    if (selfPath) {
      const time = scene.time || 0;
      const pulse = 0.5 + 0.5 * Math.sin(time * 3.2);
      ctx.strokeStyle = 'rgba(3, 8, 18, 0.45)';
      ctx.lineWidth = 5.5 * px;
      ctx.stroke(selfPath);
      ctx.strokeStyle = 'rgba(125, 243, 255, ' + (0.14 + 0.08 * pulse).toFixed(3) + ')';
      ctx.lineWidth = (11 + 3 * pulse) * px;
      ctx.stroke(selfPath);
      ctx.strokeStyle = 'rgba(125, 243, 255, ' + (0.32 + 0.2 * pulse).toFixed(3) + ')';
      ctx.lineWidth = (6.5 + 2 * pulse) * px;
      ctx.stroke(selfPath);
      ctx.strokeStyle = 'rgba(205, 251, 255, 0.95)';
      ctx.lineWidth = 3.2 * px;
      ctx.stroke(selfPath);
      ctx.strokeStyle = '#f4feff';
      ctx.lineWidth = 1.6 * px;
      ctx.stroke(selfPath);
    }
    ctx.restore();
    ctx.restore();
  }

  /* ----------------------------------------------------------- capitals */

  _drawWavingFlag(ctx, src, x, y, w, h, t, phase, alpha = 1) {
    const dims = flagSourceSize(src);
    if (!dims) return false;
    const n = 9;
    const iw = dims.w, ih = dims.h;
    ctx.save();
    ctx.globalAlpha *= alpha;
    for (let k = 0; k < n; k++) {
      const u0 = k / n, u1 = (k + 1) / n, um = (u0 + u1) * 0.5;
      const wave = Math.sin(t * 4.3 + phase + um * 5.1) * h * 0.16;
      const lift = Math.cos(t * 3.2 + phase + um * 4.2) * h * 0.06;
      const sx = u0 * iw, sw = Math.max(1, (u1 - u0) * iw);
      const dx = x + u0 * w + Math.sin(t * 2.3 + phase + um * 3.1) * w * 0.018;
      const dy = y + wave + lift + um * um * h * 0.05;
      ctx.drawImage(src, sx, 0, sw, ih, dx, dy, w / n + 0.8, h);
    }
    ctx.restore();
    return true;
  }

  /* Miniature pseudo-3D castle: glowing circular base, battered curtain walls, corner towers
   * and keep with battlements, soft directional lighting, gate arch, then the real waving flag. */
  _drawCastle(ctx, X, Y, s, country, t, opts = {}) {
    const rgb = countryRgb(country);
    const cTop = rgbCss(mixRgb(rgb, [236, 243, 252], 0.7));
    const cLeft = rgbCss(mixRgb(rgb, [188, 202, 222], 0.52));
    const cRight = rgbCss(mixRgb(rgb, [72, 88, 112], 0.48));
    const accent = rgbCss(rgb);
    const accentLight = rgbCss(mixRgb(rgb, [255, 255, 255], 0.45));
    const img = this._flagCanvas(country);
    const phase = opts.phase || 0;
    ctx.save();
    ctx.translate(X, Y);
    ctx.scale(s, s);

    // Ground glow + circular base in the country colour.
    const pot = 0.5 + 0.5 * Math.sin(t * 2.8 + phase);
    const glow = ctx.createRadialGradient(0, 7, 2, 0, 7, 48);
    glow.addColorStop(0, rgbCss(rgb, 0.34 + 0.06 * pot));
    glow.addColorStop(0.55, rgbCss(rgb, 0.14));
    glow.addColorStop(1, rgbCss(rgb, 0));
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.ellipse(0, 7, 48, 23, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(6,12,24,0.78)';
    ctx.beginPath(); ctx.ellipse(0, 8, 29, 10.5, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = rgbCss(rgb, 0.92); ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(0, 8, 29, 10.5, 0, 0, TAU); ctx.stroke();
    ctx.strokeStyle = rgbCss(mixRgb(rgb, [255, 255, 255], 0.55), 0.72); ctx.lineWidth = 1;
    ctx.beginPath(); ctx.ellipse(0, 8, 23, 7.7, 0, 0, TAU); ctx.stroke();
    if (opts.local) {
      ctx.strokeStyle = `rgba(190, 250, 255, ${0.55 + 0.3 * pot})`;
      ctx.lineWidth = 1.6;
      ctx.setLineDash([5, 4]); ctx.lineDashOffset = -t * 16;
      ctx.beginPath(); ctx.ellipse(0, 8, 34, 12.6, 0, 0, TAU); ctx.stroke();
      ctx.setLineDash([]);
    }
    if (opts.threat > 0) {
      const a = 0.45 + 0.38 * Math.abs(Math.sin(t * 9));
      ctx.strokeStyle = `rgba(255, 92, 108, ${a})`; ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.ellipse(0, 8, 37 + 3 * pot, 14 + 1.4 * pot, 0, 0, TAU); ctx.stroke();
      ctx.strokeStyle = `rgba(255, 190, 180, ${a * 0.8})`; ctx.lineWidth = 1.1;
      ctx.setLineDash([4, 5]); ctx.lineDashOffset = t * 20;
      ctx.beginPath(); ctx.ellipse(0, 8, 42, 16, 0, 0, TAU); ctx.stroke();
      ctx.setLineDash([]);
    }

    // Soft contact shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.34)';
    ctx.beginPath(); ctx.ellipse(0, 10.5, 25, 8, 0, 0, TAU); ctx.fill();

    const poly = (pts, fill, stroke = 'rgba(8,14,26,0.35)', lw = 0.7) => {
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
      ctx.closePath();
      ctx.fillStyle = fill; ctx.fill();
      if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
    };
    const crenel = (A, Bp, f, col, hw) => {
      const px = A[0] + (Bp[0] - A[0]) * f, py = A[1] + (Bp[1] - A[1]) * f;
      const w = hw, mh = Math.max(2.6, hw * 1.35);
      ctx.beginPath();
      ctx.moveTo(px - w, py); ctx.lineTo(px - w, py - mh); ctx.lineTo(px + w, py - mh); ctx.lineTo(px + w, py);
      ctx.closePath(); ctx.fillStyle = col; ctx.fill();
      ctx.strokeStyle = 'rgba(8,14,26,0.32)'; ctx.lineWidth = 0.6; ctx.stroke();
    };
    const tower = (cx, cy, hw, h, banner) => {
      const hd = hw * 0.62, ty = cy - h;
      const L = [cx - hw, ty], T = [cx, ty - hd], R = [cx + hw, ty], B = [cx, ty + hd];
      const Lb = [cx - hw, cy], Rb = [cx + hw, cy], Bb = [cx, cy + hd];
      poly([L, B, Bb, Lb], cLeft);
      poly([B, R, Rb, Bb], cRight);
      poly([L, T, R, B], cTop, 'rgba(255,255,255,0.35)', 0.6);
      crenel(L, B, 0.3, cLeft, hw * 0.34); crenel(L, B, 0.76, cLeft, hw * 0.34);
      crenel(B, R, 0.3, cRight, hw * 0.34); crenel(B, R, 0.76, cRight, hw * 0.34);
      if (banner) {
        ctx.fillStyle = accent;
        ctx.beginPath();
        ctx.moveTo(cx - 2.4, ty + hd * 0.35); ctx.lineTo(cx + 2.4, ty + hd * 0.35);
        ctx.lineTo(cx + 2.4, ty + hd * 0.35 + 8); ctx.lineTo(cx, ty + hd * 0.35 + 6); ctx.lineTo(cx - 2.4, ty + hd * 0.35 + 8);
        ctx.closePath(); ctx.fill();
        ctx.strokeStyle = accentLight; ctx.lineWidth = 0.7; ctx.stroke();
      }
    };

    // Central keep (behind the curtain wall).
    tower(0, -10, 8.6, 21, true);
    // Main curtain wall block.
    const wL = [-22, -6], wB = [0, -14], wR = [22, -6], wF = [0, 2];
    const wLb = [-22, 3], wFb = [0, 11], wRb = [22, 3];
    poly([wL, wF, wFb, wLb], cLeft);
    poly([wF, wR, wRb, wFb], cRight);
    poly([wL, wB, wR, wF], cTop, 'rgba(255,255,255,0.35)', 0.6);
    // Battlements along both front wall edges.
    for (const f of [0.2, 0.5, 0.8]) {
      crenel(wL, wF, f, cLeft, 2.7);
      crenel(wF, wR, f, cRight, 2.7);
    }
    // Gate arch at the front centre.
    ctx.beginPath();
    ctx.moveTo(-4.4, 10.4); ctx.lineTo(-4.4, 6.1);
    ctx.quadraticCurveTo(-4.4, 3.0, 0, 2.4);
    ctx.quadraticCurveTo(4.4, 3.0, 4.4, 6.1);
    ctx.lineTo(4.4, 10.4); ctx.closePath();
    ctx.fillStyle = 'rgba(7,12,24,0.86)'; ctx.fill();
    ctx.strokeStyle = accentLight; ctx.lineWidth = 0.9; ctx.stroke();
    // Front corner towers.
    tower(-19, 4, 6.3, 19, false);
    tower(19, 4, 6.3, 19, false);

    // Flag pole + real waving country flag above the keep.
    if (!opts.noFlag) {
      const poleX = 0, poleTop = -57;
      ctx.strokeStyle = 'rgba(6,10,20,0.65)'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(poleX, -33); ctx.lineTo(poleX, poleTop + 2); ctx.stroke();
      ctx.strokeStyle = '#e6eef8'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(poleX, -33); ctx.lineTo(poleX, poleTop + 2); ctx.stroke();
      ctx.fillStyle = '#f6fbff'; ctx.beginPath(); ctx.arc(poleX, poleTop, 2.1, 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(4,9,18,0.22)';
      ctx.fillRect(poleX + 1.5, poleTop - 2, 28, 18);
      this._drawWavingFlag(ctx, img, poleX + 2.2, poleTop - 1, 26, 16.5, t, phase + (opts.flagPhase || 0), 1);
    }

    ctx.restore();
  }

  _drawCapitals(ctx, scene, w2sX, w2sY, z, t, attract, W, H, selfP, threat) {
    const players = scene.players || [];
    const alive = players.filter((p) => p.alive && Number.isFinite(Number(p.capitalX)) && Number.isFinite(Number(p.capitalY)));
    if (!alive.length && !this._castleFx.length) return;
    const ordered = attract ? alive : alive.slice().sort((a, b) => {
      const sa = String(a.id) === String(scene.selfId) ? 1 : 0;
      const sb = String(b.id) === String(scene.selfId) ? 1 : 0;
      return sa - sb;
    });
    const baseS = attract ? Math.max(0.2, Math.min(0.52, z * 1.1)) : clamp(z * 1.12, 0.68, 1.3);
    for (const p of ordered) {
      const cx = Number(p.capitalX), cy = Number(p.capitalY);
      const X = w2sX(cx), Y = w2sY(cy);
      const pad = 64 * baseS;
      if (X < -pad || X > W + pad || Y < -pad - 46 || Y > H + pad + 42) continue;
      const local = !attract && String(p.id) === String(scene.selfId);
      const s = baseS * (local ? 1.05 : 1);
      this._drawCastle(ctx, X, Y, s, p.country, t, {
        local,
        phase: (Number(p.idx) || 0) * 1.7 + (p.x || 0) * 0.003,
        threat: local && threat ? threat.level : 0,
        flagPhase: (cx || 0) * 0.01,
      });
    }
    // Collapsing capitals: sinking/fading miniature castle + falling tumbling real flag.
    for (const fx of this._castleFx) {
      const X = w2sX(fx.x), Y = w2sY(fx.y);
      const k = clamp(1 - fx.life / fx.max, 0, 1);
      const alpha = clamp(fx.life / fx.max, 0, 1);
      const s = attract ? Math.max(0.2, Math.min(0.52, z * 1.1)) : clamp(z * 1.12, 0.68, 1.3);
      ctx.save();
      ctx.globalAlpha = alpha * 0.8;
      this._drawCastle(ctx, X, Y + k * k * 14 * s, s * (1 - k * 0.18), fx.country, t, { phase: k * 4, noFlag: true });
      ctx.restore();
      const img = this._flagCanvas(fx.country);
      const fw = 27 * s, fh = 17 * s;
      const fxX = X + Math.sin(k * 4.2) * 16 * s + k * 8 * s;
      const fyY = Y - 58 * s + k * k * 78 * s;
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - k) * 0.95;
      ctx.translate(fxX, fyY);
      ctx.rotate(k * 2.1);
      this._drawWavingFlag(ctx, img, 0, 0, fw, fh, t, fx.x * 0.01 + k * 3, 1);
      ctx.restore();
    }
  }

  _computeCapitalThreat(scene, selfP) {
    if (!selfP || !selfP.alive) return null;
    const cx = Number(selfP.capitalX), cy = Number(selfP.capitalY);
    if (!Number.isFinite(cx) || !Number.isFinite(cy)) return null;
    const radius = (TUNING.CAPITAL_SIEGE_R || 240) + 20;
    let best = null, bestD = radius + 1;
    for (const e of scene.players || []) {
      if (!e.alive || e === selfP) continue;
      const flat = scene.trailMap ? scene.trailMap.get(String(e.id)) : null;
      const pts = (!flat && e.trail && e.trail.length >= 2) ? e.trail : null;
      if (!flat && !pts) continue;
      const n = flat ? flat.length / 2 : pts.length;
      if (n < 2) continue;
      let near = 1e18;
      const step = n > 72 ? Math.ceil(n / 72) : 1;
      for (let i = 0; i < n; i += step) {
        const tx = flat ? flat[i * 2] : pts[i].x, ty = flat ? flat[i * 2 + 1] : pts[i].y;
        const d2 = (tx - cx) * (tx - cx) + (ty - cy) * (ty - cy);
        if (d2 < near) near = d2;
      }
      const hd2 = (e.x - cx) * (e.x - cx) + (e.y - cy) * (e.y - cy);
      if (hd2 < near) near = hd2;
      const d = Math.sqrt(near);
      if (d <= radius && d < bestD) { bestD = d; best = e; }
    }
    if (!best) return null;
    return { level: clamp(1 - bestD / radius, 0.25, 1), x: cx, y: cy, byId: best.id, byCountry: best.country };
  }

  /* Direction indicator at the screen edge when the local player's capital is off-screen. */
  _drawCapitalIndicator(ctx, selfP, w2sX, w2sY, z, W, H, t) {
    const cx = Number(selfP.capitalX), cy = Number(selfP.capitalY);
    if (!Number.isFinite(cx) || !Number.isFinite(cy)) return;
    const X = w2sX(cx), Y = w2sY(cy);
    const m = 38;
    if (X >= m && X <= W - m && Y >= m && Y <= H - m) return;
    const ox = W / 2, oy = H / 2;
    let dx = X - ox, dy = Y - oy;
    const len = Math.hypot(dx, dy) || 1;
    dx /= len; dy /= len;
    const maxX = Math.max(10, W / 2 - 34), maxY = Math.max(10, H / 2 - 34);
    const tx = Math.abs(dx) > 1e-5 ? maxX / Math.abs(dx) : 1e9;
    const ty = Math.abs(dy) > 1e-5 ? maxY / Math.abs(dy) : 1e9;
    const kk = Math.min(tx, ty);
    const px = ox + dx * kk, py = oy + dy * kk;
    const ang = Math.atan2(dy, dx);
    const pulse = 0.65 + 0.35 * Math.sin(t * 5.5);
    const col = countryColor(selfP.country);
    const rgb = countryRgb(selfP.country);
    ctx.save();
    ctx.translate(px, py);
    // Arrow pointing outward toward the off-screen capital.
    ctx.save();
    ctx.rotate(ang);
    ctx.fillStyle = 'rgba(6,14,28,0.86)';
    ctx.strokeStyle = 'rgba(210, 248, 255, 0.92)';
    ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(31, 0); ctx.lineTo(12, -8.5); ctx.lineTo(15.5, 0); ctx.lineTo(12, 8.5); ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.restore();
    // Circular badge with a miniature castle/crown glyph.
    const r = 15 + pulse * 1.2;
    const g = ctx.createRadialGradient(0, 0, 2, 0, 0, r + 8);
    g.addColorStop(0, rgbCss(rgb, 0.28)); g.addColorStop(1, rgbCss(rgb, 0));
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, r + 8, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(6,14,28,0.92)'; ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill();
    ctx.strokeStyle = col; ctx.lineWidth = 2.6; ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.stroke();
    ctx.strokeStyle = `rgba(255,255,255,${0.55 + 0.35 * pulse})`; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.arc(0, 0, r + 3.2, 0, TAU); ctx.stroke();
    ctx.fillStyle = '#f2fbff';
    ctx.beginPath();
    ctx.moveTo(-7, 5.5); ctx.lineTo(-7, -1); ctx.lineTo(-3.8, -1); ctx.lineTo(-3.8, 1.5);
    ctx.lineTo(-1.6, 1.5); ctx.lineTo(-1.6, -4.5); ctx.lineTo(1.6, -4.5); ctx.lineTo(1.6, 1.5);
    ctx.lineTo(3.8, 1.5); ctx.lineTo(3.8, -1); ctx.lineTo(7, -1); ctx.lineTo(7, 5.5); ctx.closePath();
    ctx.fill();
    ctx.fillStyle = col;
    ctx.beginPath(); ctx.moveTo(-1.1, 5.5); ctx.lineTo(-1.1, 2.8);
    ctx.quadraticCurveTo(0, 1.2, 1.1, 2.8); ctx.lineTo(1.1, 5.5); ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  /* Screen-space crack effect at a supply-cut separation point. */
  _drawCracks(ctx, w2sX, w2sY, z) {
    for (const f of this._cracks) {
      const k = clamp(f.life / f.max, 0, 1);
      const X = w2sX(f.x), Y = w2sY(f.y);
      const sz = Math.max(18, f.size * Math.min(1.2, z * 1.2));
      ctx.save();
      ctx.translate(X, Y);
      ctx.globalAlpha = Math.min(1, k * 1.6) * 0.9;
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      for (let pass = 0; pass < 2; pass++) {
        ctx.strokeStyle = pass === 0 ? 'rgba(255,255,255,0.85)' : f.color;
        ctx.lineWidth = pass === 0 ? Math.max(1.2, 2.4 * z) * (0.5 + k * 0.5) : Math.max(1.8, 3.6 * z) * (0.4 + k * 0.6);
        for (let b = 0; b < 6; b++) {
          const a = f.seed + b * (TAU / 6) + (pass ? 0 : 0.12);
          ctx.beginPath();
          let x = Math.cos(a) * sz * 0.12, y = Math.sin(a) * sz * 0.12;
          ctx.moveTo(x, y);
          for (let s = 1; s <= 4; s++) {
            const len = sz * (0.26 + s * 0.19) * (0.55 + 0.45 * k);
            const wob = Math.sin(f.seed * 3 + b * 2.3 + s * 1.7) * sz * 0.13 * (s / 4);
            x = Math.cos(a + wob / Math.max(8, len)) * len;
            y = Math.sin(a + wob / Math.max(8, len)) * len;
            ctx.lineTo(x, y);
          }
          ctx.stroke();
        }
      }
      ctx.restore();
    }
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
    if (attract) {
      target = leader() || { x: 0, y: 0 };
      const zoom = clamp((Math.min(W, H) * 0.5) / Math.max(R * 1.12, 300), 0.07, 0.7);
      return { tx: target.x, ty: target.y, zoom, attract };
    }
    const local = self && self.alive ? self : null;
    target = local || leader() || { x: 0, y: 0 };
    // Closer, more readable field of view: zoomed in ~20-25% versus the old very wide camera.
    let base = clamp(Math.min(W, H) / 780, 0.62, 1.15);
    if (W / H > 2.0) base *= 0.95; // ultrawide: a touch more horizontal context
    // Gradually widen a little as the player's country grows (capped so it stays fair).
    const owned = Math.max(0, Number(target.cells) || 0);
    const sizeWiden = clamp(1 - Math.log10(Math.max(1, owned / 256)) * 0.045, 0.88, 1);
    // Long exposed trails pull the view back just enough to keep both the flag and its route readable.
    let trailWiden = 1;
    if (local) {
      let tl = Number(local.trailLen) || 0;
      if (!tl && scene.trailMap && scene.selfId != null) {
        const f = scene.trailMap.get(String(scene.selfId));
        if (f && f.length >= 4) tl = (f.length >> 1) * 16;
      }
      trailWiden = 1 - 0.055 * clamp(tl / 1100, 0, 1);
    }
    // Late round stays readable and tense without abrupt jumps.
    const ringT = clamp((9000 - R) / Math.max(1, 9000 - 2200), 0, 1);
    const zoom = clamp(base * sizeWiden * trailWiden * (1 - 0.05 * ringT), 0.48, 1.3);
    // Show slightly more space ahead in the direction of travel.
    let leadX = 0, leadY = 0;
    if (local) {
      const sp = Math.hypot(local.vx || 0, local.vy || 0);
      if (sp > 20) {
        const lead = Math.min(48, 16 + sp * 0.095);
        leadX = (local.vx / sp) * lead;
        leadY = (local.vy / sp) * lead;
      }
    }
    return { bx: target.x, by: target.y, leadX, leadY, tx: target.x + leadX, ty: target.y + leadY, zoom, attract };
  }

  _updateCamera(target, dt, instant = false) {
    const c = this.cam;
    if (instant || c.snap) {
      this._leadX = target.leadX || 0; this._leadY = target.leadY || 0;
      c.x = target.tx; c.y = target.ty; c.zoom = target.zoom; c.snap = false;
      return;
    }
    const step = Math.min(dt, 0.05);
    // Smooth the velocity lookahead separately so sharp turns never jerk the view sideways.
    const lk = 1 - Math.exp(-4.5 * step);
    this._leadX += ((target.leadX || 0) - this._leadX) * lk;
    this._leadY += ((target.leadY || 0) - this._leadY) * lk;
    const tx = (target.bx != null ? target.bx : target.tx) + this._leadX;
    const ty = (target.by != null ? target.by : target.ty) + this._leadY;
    // Responsive, lag-free follow; zoom eases slowly so field-of-view growth is never distracting.
    const k = 1 - Math.exp(-13 * step);
    c.x += (tx - c.x) * k;
    c.y += (ty - c.y) * k;
    c.zoom += (target.zoom - c.zoom) * (1 - Math.exp(-2.2 * step));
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
    for (let i = this._claimFx.length - 1; i >= 0; i--) {
      const f = this._claimFx[i]; f.life -= dt; if (f.life <= 0) this._claimFx.splice(i, 1);
    }
    for (let i = this._collapseFx.length - 1; i >= 0; i--) {
      const f = this._collapseFx[i]; f.life -= dt; if (f.life <= 0) this._collapseFx.splice(i, 1);
    }
    for (let i = this._cracks.length - 1; i >= 0; i--) {
      const f = this._cracks[i]; f.life -= dt; if (f.life <= 0) this._cracks.splice(i, 1);
    }
    for (let i = this._castleFx.length - 1; i >= 0; i--) {
      const f = this._castleFx[i]; f.life -= dt; if (f.life <= 0) this._castleFx.splice(i, 1);
    }
    for (let i = this._breaks.length - 1; i >= 0; i--) {
      const f = this._breaks[i]; f.life -= dt; if (f.life <= 0) this._breaks.splice(i, 1);
    }
  }

  /* ----------------------------------------------------------------- render */
  /* How close is the nearest rival to a point of our live trail that they can actually reach?
   * 0 = safe, 1 = touching/cutting. Also remembers the threatened trail point for the warning UI. */
  _trailDanger(scene, selfP) {
    this.trailThreat = null;
    this.trailCritical = false;
    let pts = null, flat = false;
    if (selfP.trail && selfP.trail.length >= 2) pts = selfP.trail;
    else if (scene.trailMap) {
      const f = scene.trailMap.get(String(selfP.id));
      if (f && f.length >= 4) { pts = f; flat = true; }
    }
    if (!pts) return 0;
    const n = flat ? pts.length / 2 : pts.length;
    let best2 = 1e18, bx = 0, by = 0;
    for (const e of scene.players || []) {
      if (!e.alive || e === selfP) continue;
      const ex = e.x, ey = e.y;
      // Rivals near the perimeter of our trail are the only realistic cut threats; skip far ones.
      const stepN = n > 40 ? 2 : 1;
      for (let i = 0; i < n; i += stepN) {
        const tx = flat ? pts[i * 2] : pts[i].x, ty = flat ? pts[i * 2 + 1] : pts[i].y;
        const dx = tx - ex, dy = ty - ey;
        const d2 = dx * dx + dy * dy;
        if (d2 < best2) { best2 = d2; bx = tx; by = ty; }
      }
    }
    const d = Math.sqrt(best2);
    // Progressive bands: gentle notice beyond 130px, stronger under ~70px, critical inside cut range (~30px).
    const level = d >= 150 ? 0 : clamp(1 - d / 150, 0, 1);
    if (level > 0) {
      this.trailThreat = { x: bx, y: by, d };
      this.trailCritical = d < 34;
    }
    return level;
  }

  /* Clear break mark when a trail is severed: a glowing gap with two recoiling slash strokes. */
  _drawBreaks(ctx, w2sX, w2sY, z) {
    if (!this._breaks.length) return;
    ctx.save();
    ctx.lineCap = 'round';
    for (const f of this._breaks) {
      const k = clamp(1 - f.life / f.max, 0, 1); // 0 → 1 over its lifetime
      const a = 1 - k;
      const X = w2sX(f.x), Y = w2sY(f.y);
      const R = Math.max(14, (f.big ? 44 : 28) * Math.min(1.6, Math.max(0.7, z)) * (0.55 + k * 0.75));
      ctx.save();
      ctx.translate(X, Y);
      ctx.globalAlpha = a;
      // Dark gap core so the line visibly snaps rather than just sparkles.
      ctx.fillStyle = 'rgba(4, 9, 20, ' + (0.72 * a).toFixed(3) + ')';
      ctx.beginPath(); ctx.arc(0, 0, R * 0.34, 0, TAU); ctx.fill();
      // Two diagonal slash strokes crossing at the cut point.
      ctx.strokeStyle = f.color;
      ctx.lineWidth = Math.max(2, (f.big ? 5.5 : 3.5) * Math.min(1.4, z + 0.3));
      ctx.beginPath();
      ctx.moveTo(-R * 0.7, -R * 0.52); ctx.lineTo(R * 0.7, R * 0.52);
      ctx.moveTo(R * 0.62, -R * 0.64); ctx.lineTo(-R * 0.62, R * 0.64);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,' + (0.85 * a).toFixed(3) + ')';
      ctx.lineWidth = Math.max(1.2, 2 * Math.min(1.3, z + 0.25));
      ctx.beginPath();
      ctx.moveTo(-R * 0.42, -R * 0.3); ctx.lineTo(R * 0.42, R * 0.3);
      ctx.moveTo(R * 0.36, -R * 0.38); ctx.lineTo(-R * 0.36, R * 0.38);
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }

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
    if (dt > 0 && dt < 0.25) {
      this._perfAvg = this._perfAvg * 0.94 + dt * 0.06;
      this.lowFx = this._perfAvg > 1 / 44;
    }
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

    // Subtle neutral topographic background (only shows where no country owns land).
    const bgPat = this._terrainPattern();
    if (bgPat) {
      ctx.save();
      ctx.translate(w2sX(-GHALF), w2sY(-GHALF));
      ctx.scale(z, z);
      ctx.globalAlpha = 0.5;
      ctx.fillStyle = bgPat;
      const bx = camX - W / (2 * z) + GHALF - 10, by = camY - H / (2 * z) + GHALF - 10;
      ctx.fillRect(bx, by, W / z + 20, H / z + 20);
      ctx.restore();
    }

    // Territory map (inside the ring clip)
    this._drawTerritory(ctx, scene, w2sX, w2sY, z, camX, camY);

    // Soft inner edge warning gradient above land
    const edge = ctx.createRadialGradient(cx, cy, Math.max(0, ringS - 130 * z), cx, cy, ringS);
    edge.addColorStop(0, 'rgba(255, 90, 110, 0)');
    edge.addColorStop(1, 'rgba(255, 90, 110, 0.16)');
    ctx.fillStyle = edge;
    ctx.fillRect(cx - ringS, cy - ringS, ringS * 2, ringS * 2);
    ctx.restore();

    // Dust motes (kept sparse so they never distract from flags and trails)
    ctx.save();
    ctx.fillStyle = hexA(TH.ring2, 0.5);
    for (let i = 0; i < (this.lowFx ? 8 : 12); i++) {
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
    const selfState = (!attract && scene.selfId != null) ? (alive.find((p) => String(p.id) === String(scene.selfId)) || null) : null;
    const trailDangerNow = (selfState && scene.state === 'playing') ? this._trailDanger(scene, selfState) : 0;
    const critNow = this.trailCritical;
    const alertPulse = 0.5 + 0.5 * Math.sin(t * (critNow ? 13 : 7));
    ctx.save();
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    for (const p of alive) {
      let flat = null, pts = null;
      if (trailMap) { const f = trailMap.get(String(p.id)); if (f && f.length >= 2) flat = f; }
      else if (p.trail && p.trail.length) pts = p.trail;
      if (!flat && !pts) continue;
      const col = countryColor(p.country);
      const isSelf = !attract && String(p.id) === String(scene.selfId);
      const skin = isSelf ? this.localSkin : null;
      const skinGlow = skin
        ? (skin.rainbow ? 'hsl(' + ((t * 90) % 360).toFixed(0) + ', 92%, 70%)' : skin.trailGlow)
        : col;
      const nPts = flat ? (flat.length >> 1) : pts.length;
      if (!nPts) continue;
      const pxAt = (i) => (flat ? flat[i * 2] : pts[i].x);
      const pyAt = (i) => (flat ? flat[i * 2 + 1] : pts[i].y);
      // Continuous smooth line (quadratic chain through midpoints) flowing naturally into the head.
      const tracePath = () => {
        ctx.beginPath();
        ctx.moveTo(w2sX(pxAt(0)), w2sY(pyAt(0)));
        const headX = w2sX(p.x), headY = w2sY(p.y);
        if (nPts >= 3) {
          for (let i = 1; i < nPts - 1; i++) {
            const ax = w2sX(pxAt(i)), ay = w2sY(pyAt(i));
            const bx = w2sX(pxAt(i + 1)), by = w2sY(pyAt(i + 1));
            ctx.quadraticCurveTo(ax, ay, (ax + bx) * 0.5, (ay + by) * 0.5);
          }
          const lx = w2sX(pxAt(nPts - 1)), ly = w2sY(pyAt(nPts - 1));
          ctx.quadraticCurveTo(lx, ly, (lx + headX) * 0.5, (ly + headY) * 0.5);
        } else if (nPts === 2) {
          ctx.lineTo(w2sX(pxAt(1)), w2sY(pyAt(1)));
        }
        ctx.lineTo(headX, headY);
      };
      // Progressive warning tint on our own trail as a rival closes into cut range.
      const alert = isSelf ? trailDangerNow : 0;
      ctx.save();
      tracePath();
      // Soft outer glow.
      ctx.save();
      ctx.globalAlpha = (isSelf ? 0.34 : 0.22) + (alert > 0.4 ? 0.12 * alertPulse : 0) + (skin ? 0.06 : 0);
      ctx.strokeStyle = alert > 0.4 ? (critNow ? '#ff6b7f' : '#ffc95c') : skinGlow;
      ctx.lineWidth = (14 + (isSelf ? 3 : 0)) * z;
      ctx.stroke();
      ctx.restore();
      // Dark under-stroke keeps the line readable over any land colour.
      ctx.strokeStyle = 'rgba(4, 9, 20, 0.42)';
      ctx.lineWidth = (10 + (isSelf ? 2 : 0)) * z;
      ctx.stroke();
      // Body.
      ctx.strokeStyle = col;
      ctx.lineWidth = (7.4 + (isSelf ? 1.4 : 0)) * z;
      ctx.stroke();
      // Warning overlay on body (amber ? red as the threat tightens).
      if (alert > 0.42) {
        ctx.save();
        ctx.strokeStyle = critNow ? '#ff7a8d' : '#ffd166';
        ctx.globalAlpha = clamp((alert - 0.42) / 0.4, 0, 1) * (0.55 + 0.35 * alertPulse);
        ctx.lineWidth = (7.4 + 1.4) * z;
        ctx.stroke();
        ctx.restore();
      }
      // Bright inner core (skin-tinted for the local player).
      ctx.save();
      if (skin) { ctx.strokeStyle = skin.trail; ctx.globalAlpha = 0.72; }
      else ctx.strokeStyle = 'rgba(255,255,255,0.5)';
      ctx.lineWidth = 2.2 * z;
      ctx.stroke();
      ctx.restore();
      // Moving shimmer travelling toward the character (subtle; skipped on low-end devices).
      if (!this.lowFx) {
        ctx.save();
        ctx.setLineDash([10 * z, 22 * z]);
        ctx.lineDashOffset = -t * 92 * z - (isSelf ? 0 : 17);
        ctx.strokeStyle = alert > 0.42
          ? 'rgba(255, 246, 222, ' + (0.5 + 0.35 * alertPulse).toFixed(3) + ')'
          : (skin ? skin.trail : (isSelf ? 'rgba(255,255,255,0.8)' : 'rgba(255,255,255,0.34)'));
        ctx.lineWidth = (isSelf ? 2.6 : 2) * z;
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();
      // Soft land-start junction: the trail grows out of the country's land instead of starting abruptly.
      {
        const jx = w2sX(pxAt(0)), jy = w2sY(pyAt(0));
        const jr = (isSelf ? 17 : 12) * z;
        const jg = ctx.createRadialGradient(jx, jy, 0, jx, jy, jr);
        jg.addColorStop(0, hexA(col, isSelf ? 0.55 : 0.4));
        jg.addColorStop(0.55, hexA(col, 0.2));
        jg.addColorStop(1, hexA(col, 0));
        ctx.save();
        ctx.fillStyle = jg; ctx.beginPath(); ctx.arc(jx, jy, jr, 0, TAU); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.72)'; ctx.beginPath(); ctx.arc(jx, jy, Math.max(1.2, 2.1 * z), 0, TAU); ctx.fill();
        ctx.restore();
      }
    }
    ctx.restore();
    // Break marks rendered above trails, below the flags.
    this._drawBreaks(ctx, w2sX, w2sY, z);
    // Clearly marks the threatened point on our trail; pulses harder once inside cut range.
    if (selfState && this.trailThreat) {
      const th = this.trailThreat;
      const X = w2sX(th.x), Y = w2sY(th.y);
      const pr = (26 + 10 * alertPulse + (critNow ? 7 : 0)) * Math.max(0.55, Math.min(1.3, z));
      ctx.save();
      ctx.strokeStyle = critNow
        ? 'rgba(255, 96, 118, ' + (0.55 + 0.4 * alertPulse).toFixed(3) + ')'
        : 'rgba(255, 190, 90, ' + (0.28 + 0.32 * alertPulse).toFixed(3) + ')';
      ctx.lineWidth = Math.max(1.6, (critNow ? 3.4 : 2.4) * Math.max(0.6, z));
      if (!critNow) ctx.setLineDash([6, 5]);
      ctx.beginPath(); ctx.arc(X, Y, pr, 0, TAU); ctx.stroke();
      if (critNow) {
        ctx.setLineDash([]);
        ctx.strokeStyle = 'rgba(255, 220, 220, ' + (0.32 + 0.3 * alertPulse).toFixed(3) + ')';
        ctx.lineWidth = Math.max(1, 1.6 * z);
        ctx.beginPath(); ctx.arc(X, Y, pr + 7, 0, TAU); ctx.stroke();
      }
      ctx.restore();
    }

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

    /* ------------------------------------------------------------- capitals */
    const capSelf = !attract && scene.selfId != null
      ? (scene.players || []).find((p) => String(p.id) === String(scene.selfId)) || null
      : null;
    const capThreat = capSelf && capSelf.alive ? this._computeCapitalThreat(scene, capSelf) : null;
    this.capitalThreat = capThreat;
    this._drawCapitals(ctx, scene, w2sX, w2sY, z, t, attract, W, H, capSelf, capThreat);
    this._drawCracks(ctx, w2sX, w2sY, z);

    // Dash afterimages
    for (const p of alive) {
      if (p.dashTime > 0.02) {
        const img = FLAG_IMAGES[p.country] || FLAG_IMAGES.sy;
        const w = 31, h = 20.7;
        for (let k = 1; k <= (this.lowFx ? 2 : 4); k++) {
          const back = k * (15 + p.dashTime * 46);
          const px = p.x - p.dashDx * back, py = p.y - p.dashDy * back;
          if (!inView(px, py)) continue;
          ctx.save();
          ctx.globalAlpha = 0.22 * (1 - k / 5) * clamp(p.dashTime / 0.2, 0.3, 1);
          const X = w2sX(px), Y = w2sY(py) - 8 * z;
          if (flagSourceSize(img)) ctx.drawImage(img, X - w * z / 2, Y - h * z / 2, w * z, h * z);
          ctx.restore();
        }
      }
    }

    /* -------------------------------------------------------- flag heads */
    // Flag-bearer characters: rivals first, the local player always drawn last on top. Each
    // character is a round country-flag badge (skinned for the local player) carrying a full
    // waving national flag on a small pole, so every rival's country is obvious at a glance.
    const labels = [];
    const headOrder = attract ? alive : alive.slice().sort((a, b) => {
      const sa = String(a.id) === String(scene.selfId) ? 1 : 0;
      const sb = String(b.id) === String(scene.selfId) ? 1 : 0;
      return sa - sb;
    });
    let leaderP = null;
    for (const p of alive) if (!leaderP || (p.cells || 0) > (leaderP.cells || 0)) leaderP = p;
    const selfPlayer = !attract ? alive.find((p) => String(p.id) === String(scene.selfId)) : null;
    const activeRiv = selfPlayer && selfPlayer.rivalry ? selfPlayer.rivalry
      : (scene.rivalries ? scene.rivalries.find((r) => String(r.id) === String(scene.selfId)) : null);
    const rivTargetId = activeRiv && activeRiv.targetId != null ? String(activeRiv.targetId) : null;
    const auraZ = Math.max(0.72, z);
    if (!this._leanMap) this._leanMap = new Map();
    for (const p of headOrder) {
      const local = !attract && String(p.id) === String(scene.selfId);
      const skin = local ? this.localSkin : null;
      const flagScale = local ? Math.max(0.94, z * 1.08) : Math.max(0.8, z * 0.99);
      const X = w2sX(p.x), Y = w2sY(p.y);
      const img = FLAG_IMAGES[p.country] || FLAG_IMAGES.sy;
      const dims = flagSourceSize(img);
      const aspect = dims && dims.h > 0 ? clamp(dims.w / dims.h, 1.15, 1.8) : 1.5;
      const badgeR = 17.4 * flagScale * (local ? 1.06 : 1);
      const fw = 32 * flagScale, fh = fw / aspect;
      const poleH = badgeR * 2.56 + Math.max(0, fh - 20.7 * flagScale) * 0.5;
      const poleX = X + badgeR * 0.84;
      const topOff = poleH + 2 * flagScale;
      if (X < -100 * flagScale || X > W + 140 * flagScale || Y < -130 * flagScale || Y > H + 100 * flagScale) continue;
      const col = countryColor(p.country);
      const rgb = countryRgb(p.country);
      const pid = String(p.id);
      // Lean into turns: smooth the heading's angular velocity so direction changes tilt the flag.
      const ang = Number.isFinite(p.angle) ? p.angle : 0;
      let prevA = this._anglePrev.get(pid);
      if (prevA == null) prevA = ang;
      let da = ang - prevA;
      while (da > Math.PI) da -= TAU;
      while (da < -Math.PI) da += TAU;
      this._anglePrev.set(pid, ang);
      if (this._anglePrev.size > 96) this._anglePrev.clear();
      const turnRate = (dt > 0.001 && dt < 0.2) ? clamp(da / dt, -10, 10) : 0;
      const prevLean = this._leanMap.get(pid) || 0;
      const leanTarget = clamp(turnRate * 0.042, -0.2, 0.2);
      const tiltLean = prevLean + (leanTarget - prevLean) * (1 - Math.exp(-13 * Math.max(0.001, Math.min(dt, 0.05))));
      this._leanMap.set(pid, tiltLean);
      if (this._leanMap.size > 96) this._leanMap.clear();
      const speedNow = Math.hypot(p.vx || 0, p.vy || 0);
      const wob = Math.sin(t * (2.5 + Math.min(2, speedNow / 280)) + (p.x + p.y) * 0.012) * 0.03;
      const tilt = tiltLean + wob;

      // Local player: light halo, crisp skin ring and heading chevron (never heavy glow).
      if (local) {
        const ringCol = skin ? skin.frameA : '#d7fcff';
        const ring2 = skin && skin.rainbow ? 'hsl(' + ((t * 80 + 120) % 360).toFixed(0) + ', 92%, 72%)' : (skin ? skin.frameB : '#7df3ff');
        const br = badgeR + 11.5 * auraZ + 1.6 * Math.sin(t * 4.2);
        ctx.save();
        const halo = ctx.createRadialGradient(X, Y, badgeR * 0.7, X, Y, br + 16 * auraZ);
        halo.addColorStop(0, skin ? skin.glow : 'rgba(150, 244, 255, 0.55)');
        halo.addColorStop(0.4, 'rgba(150, 244, 255, 0.14)');
        halo.addColorStop(1, 'rgba(150, 244, 255, 0)');
        ctx.globalAlpha = 0.5;
        ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(X, Y, br + 16 * auraZ, 0, TAU); ctx.fill();
        ctx.globalAlpha = 1;
        ctx.strokeStyle = ringCol; ctx.lineWidth = Math.max(1.8, 2.3 * auraZ);
        ctx.beginPath(); ctx.arc(X, Y, br, 0, TAU); ctx.stroke();
        ctx.strokeStyle = ring2; ctx.lineWidth = Math.max(1.2, 1.7 * auraZ);
        ctx.setLineDash([6 * auraZ, 9 * auraZ]); ctx.lineDashOffset = -t * 26 * auraZ;
        ctx.beginPath(); ctx.arc(X, Y, br + 6.5 * auraZ, 0, TAU); ctx.stroke();
        ctx.setLineDash([]);
        // Heading chevron riding on the ring, pointing where movement input is steering.
        ctx.translate(X + Math.cos(ang) * (br + 6.5 * auraZ), Y + Math.sin(ang) * (br + 6.5 * auraZ));
        ctx.rotate(ang);
        const cs = 5.2 * auraZ;
        ctx.fillStyle = ringCol;
        ctx.beginPath(); ctx.moveTo(cs, 0); ctx.lineTo(-cs * 0.7, -cs * 0.78); ctx.lineTo(-cs * 0.25, 0); ctx.lineTo(-cs * 0.7, cs * 0.78); ctx.closePath(); ctx.fill();
        ctx.restore();
      }

      // Soft elevation shadow beneath the character (never a hard disc).
      {
        const shR = badgeR * 1.95, shY = Y + badgeR * 0.98;
        const sg = ctx.createRadialGradient(X, shY, 0, X, shY, shR);
        sg.addColorStop(0, local ? 'rgba(0,0,0,0.46)' : 'rgba(0,0,0,0.38)');
        sg.addColorStop(0.55, 'rgba(0,0,0,0.2)');
        sg.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.save();
        ctx.translate(X, shY); ctx.scale(1, 0.4); ctx.translate(-X, -shY);
        ctx.fillStyle = sg; ctx.beginPath(); ctx.arc(X, shY, shR, 0, TAU); ctx.fill();
        ctx.restore();
      }

      // Round country-flag badge (the character body) with skin frame for the local player.
      const frameA = skin ? skin.frameA : hexA(col, 0.95);
      const frameB = skin ? skin.frameB : 'rgba(255,255,255,0.55)';
      ctx.save();
      ctx.translate(X, Y);
      const bodyGrad = ctx.createRadialGradient(0, -badgeR * 0.35, badgeR * 0.15, 0, badgeR * 0.2, badgeR * 1.15);
      bodyGrad.addColorStop(0, skin ? skin.bgA : rgbCss(mixRgb(rgb, [10, 18, 34], 0.3)));
      bodyGrad.addColorStop(1, skin ? skin.bgB : 'rgba(5, 11, 24, 0.96)');
      ctx.beginPath(); ctx.arc(0, 0, badgeR, 0, TAU);
      ctx.fillStyle = bodyGrad; ctx.fill();
      ctx.save();
      ctx.beginPath(); ctx.arc(0, 0, Math.max(1, badgeR - 2.4 * flagScale), 0, TAU); ctx.clip();
      // Full country flag inside the badge (kept at its natural proportions, never cropped).
      const mw = badgeR * (aspect < 1.45 ? 1.32 : 1.4), mh = mw / aspect;
      ctx.fillStyle = 'rgba(4, 9, 18, 0.55)';
      ctx.fillRect(-mw / 2 - 1.5, -mh / 2 - 1.5, mw + 3, mh + 3);
      if (img && img.complete !== false) ctx.drawImage(img, -mw / 2, -mh / 2, mw, mh);
      const sheen = ctx.createLinearGradient(0, -badgeR, 0, badgeR);
      sheen.addColorStop(0, 'rgba(255,255,255,0.22)'); sheen.addColorStop(0.45, 'rgba(255,255,255,0)'); sheen.addColorStop(1, 'rgba(0,0,0,0.26)');
      ctx.fillStyle = sheen; ctx.fillRect(-badgeR, -badgeR, badgeR * 2, badgeR * 2);
      if (p.hitFlash > 0) {
        ctx.fillStyle = 'rgba(255, 90, 110, ' + clamp(p.hitFlash * 1.8, 0, 0.65).toFixed(3) + ')';
        ctx.beginPath(); ctx.arc(0, 0, badgeR, 0, TAU); ctx.fill();
      }
      ctx.restore();
      // Outer + inner frame rings.
      const frameCol = skin && skin.rainbow ? 'hsl(' + ((t * 80) % 360).toFixed(0) + ', 92%, 72%)' : frameA;
      ctx.strokeStyle = frameCol;
      ctx.lineWidth = Math.max(2, (local ? 3.1 : 2.3) * flagScale);
      ctx.beginPath(); ctx.arc(0, 0, badgeR, 0, TAU); ctx.stroke();
      ctx.strokeStyle = frameB;
      ctx.lineWidth = Math.max(1, 1.4 * flagScale);
      ctx.globalAlpha = 0.85;
      ctx.beginPath(); ctx.arc(0, 0, badgeR - 3.4 * flagScale, 0, TAU); ctx.stroke();
      ctx.globalAlpha = 1;
      if (local) {
        ctx.fillStyle = frameB;
        for (let q = 0; q < 4; q++) {
          const qa = Math.PI / 4 + q * Math.PI / 2;
          ctx.beginPath(); ctx.arc(Math.cos(qa) * badgeR * 0.985, Math.sin(qa) * badgeR * 0.985, Math.max(1.2, 1.8 * flagScale), 0, TAU); ctx.fill();
        }
      }
      ctx.restore();

      // Full waving national flag on a pole rising from the badge (leans slightly with turns).
      ctx.save();
      ctx.translate(poleX, Y + badgeR * 0.16);
      ctx.rotate(tilt * 0.6);
      ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(4, 8, 16, 0.55)'; ctx.lineWidth = Math.max(3, 4.2 * flagScale);
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -poleH); ctx.stroke();
      ctx.strokeStyle = skin && skin.crowned ? '#ffe08a' : '#eef6ff'; ctx.lineWidth = Math.max(1.6, 2.1 * flagScale);
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -poleH); ctx.stroke();
      ctx.fillStyle = skin && skin.crowned ? '#ffe08a' : frameA;
      ctx.beginPath(); ctx.arc(0, -poleH, Math.max(2.1, 2.8 * flagScale), 0, TAU); ctx.fill();
      const fx = 2.2 * flagScale, fy = -poleH + 3.6 * flagScale;
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.42)'; ctx.shadowBlur = 7 * flagScale; ctx.shadowOffsetY = 3 * flagScale;
      roundRectPath(ctx, fx - 1, fy - 1, fw + 2, fh + 2, 3.2 * flagScale);
      ctx.fillStyle = 'rgba(4, 9, 18, 0.82)'; ctx.fill();
      ctx.restore();
      const waved = this._drawWavingFlag(ctx, img, fx, fy, fw, fh, t, p.x * 0.012 + p.y * 0.007 + (Number(p.idx) || 0) * 1.7, 1);
      if (!waved) {
        ctx.fillStyle = hexA(col, 0.85);
        roundRectPath(ctx, fx, fy, fw, fh, 2.5 * flagScale); ctx.fill();
        if (img && img.complete !== false) ctx.drawImage(img, fx, fy, fw, fh);
      }
      roundRectPath(ctx, fx - 0.6, fy - 0.6, fw + 1.2, fh + 1.2, 3.2 * flagScale);
      ctx.strokeStyle = local ? hexA(col, 0.95) : 'rgba(255,255,255,0.72)';
      ctx.lineWidth = Math.max(1.1, 1.5 * flagScale);
      ctx.stroke();
      ctx.restore();

      // Rivalry target marker beside the flag bearer (kept clear of the name pill above).
      if (rivTargetId && String(p.id) === rivTargetId) {
        const mScale = Math.max(0.72, z);
        const pulse = 0.6 + 0.4 * Math.sin(t * 7);
        ctx.save();
        ctx.translate(X - badgeR * 1.75, Y - badgeR * 1.1);
        ctx.rotate(t * 0.8);
        ctx.strokeStyle = 'rgba(255, 209, 102, ' + (0.75 + 0.25 * pulse).toFixed(3) + ')';
        ctx.lineWidth = Math.max(1.6, 2.2 * mScale);
        ctx.beginPath(); ctx.moveTo(0, -7); ctx.lineTo(7, 0); ctx.lineTo(0, 7); ctx.lineTo(-7, 0); ctx.closePath(); ctx.stroke();
        ctx.fillStyle = 'rgba(255, 107, 129, ' + (0.5 + 0.4 * pulse).toFixed(3) + ')';
        ctx.beginPath(); ctx.arc(0, 0, 2.6, 0, TAU); ctx.fill();
        ctx.restore();
      }

      if (p.overdrive > 0) {
        ctx.save();
        ctx.strokeStyle = 'rgba(255, 159, 67, 0.8)'; ctx.lineWidth = Math.max(1.5, 2.2 * auraZ);
        for (let k = 0; k < 3; k++) {
          const a0 = t * 2.4 + k * (TAU / 3);
          ctx.beginPath(); ctx.arc(X, Y, badgeR + 17 * auraZ, a0, a0 + 1.15); ctx.stroke();
        }
        ctx.restore();
      }
      if (p.shield > 0 || p.aegis > 0) {
        const gold = p.aegis > 0;
        const shCol = gold ? '#ffd166' : '#63e9ff';
        const rr = badgeR + 20 * auraZ + Math.sin(t * 6 + p.x) * 2;
        ctx.save();
        const sg = ctx.createRadialGradient(X, Y, rr * 0.55, X, Y, rr);
        sg.addColorStop(0, hexA(shCol, 0.02)); sg.addColorStop(0.82, hexA(shCol, 0.13)); sg.addColorStop(1, hexA(shCol, 0.32));
        ctx.fillStyle = sg; ctx.beginPath(); ctx.arc(X, Y, rr, 0, TAU); ctx.fill();
        ctx.strokeStyle = hexA(shCol, 0.9); ctx.lineWidth = Math.max(1.8, 2.8 * auraZ);
        ctx.beginPath(); ctx.arc(X, Y, rr, 0, TAU); ctx.stroke();
        ctx.strokeStyle = hexA(shCol, 0.55); ctx.lineWidth = Math.max(1.2, 1.8 * auraZ);
        ctx.setLineDash([12 * auraZ, 14 * auraZ]); ctx.lineDashOffset = -t * 40 * auraZ;
        ctx.beginPath(); ctx.arc(X, Y, rr - 6 * auraZ, 0, TAU); ctx.stroke();
        ctx.setLineDash([]);
        const remain = p.aegis > 0 ? p.aegis / 4.6 : p.shield / 2.8;
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = Math.max(2, 3 * auraZ);
        ctx.beginPath(); ctx.arc(X, Y, rr, -Math.PI / 2, -Math.PI / 2 + TAU * clamp(remain, 0, 1)); ctx.stroke();
        ctx.restore();
      }

      if (!attract) labels.push({ p, X, Y, local, topOff, shielded: p.shield > 0 || p.aegis > 0, leader: leaderP === p });
    }

    /* ------------------------------------------------------------- particles */
    const fxCount = Math.min(this.fx.length, this.lowFx ? 120 : this.fx.length);
    for (let fi = 0; fi < fxCount; fi++) {
      const pt = this.fx[fi];
      const X = w2sX(pt.x), Y = w2sY(pt.y);
      if (X < -20 || X > W + 20 || Y < -20 || Y > H + 20) continue;
      const a = clamp(pt.life / pt.max, 0, 1);
      ctx.globalAlpha = a;
      ctx.fillStyle = pt.color;
      const s = Math.max(1, pt.size * z * (0.5 + a * 0.6));
      ctx.beginPath(); ctx.arc(X, Y, s, 0, TAU); ctx.fill();
    }
    ctx.globalAlpha = 1;

    const ringCount = Math.min(this.rings.length, this.lowFx ? 24 : this.rings.length);
    for (let ri = 0; ri < ringCount; ri++) {
      const r = this.rings[ri];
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
        const fs = lb.local ? 12.5 : 10.5;
        const ratio = clamp((p.energy || 0) / 180, 0, 1);
        ctx.font = (lb.local ? '800 ' : '600 ') + fs + 'px "Segoe UI", Tahoma, Arial, sans-serif';
        const tw = ctx.measureText(name).width;
        const crownW = lb.leader ? 13 : 0;
        const pillW = tw + crownW + (lb.local ? 22 : 14), pillH = lb.local ? 22 : 18;
        const topY = lb.Y - (lb.topOff || 44) - (lb.shielded ? 18 * z : 0) - pillH - 8;
        const px = lb.X - pillW / 2;
        ctx.save();
        // Rivals: light, quiet labels. Local player: one crisp, bright pill that always reads first.
        ctx.globalAlpha = lb.local ? 0.96 : 0.84;
        roundRectPath(ctx, px, topY, pillW, pillH, pillH / 2);
        ctx.fillStyle = lb.local ? 'rgba(6, 25, 42, 0.86)' : 'rgba(5, 11, 24, 0.5)';
        ctx.fill();
        if (lb.local) {
          ctx.strokeStyle = 'rgba(125, 243, 255, 0.72)';
          ctx.lineWidth = 1.2; ctx.stroke();
        }
        let tx = px + (lb.local ? 11 : 7);
        // Small golden crown inside the pill marks the current round leader.
        if (lb.leader) {
          const cw = 10;
          ctx.save();
          ctx.translate(tx + cw / 2, topY + pillH / 2);
          ctx.fillStyle = '#ffd166'; ctx.strokeStyle = 'rgba(45, 25, 0, 0.65)'; ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(-cw * 0.5, cw * 0.32); ctx.lineTo(-cw * 0.56, -cw * 0.2); ctx.lineTo(-cw * 0.22, cw * 0.04);
          ctx.lineTo(0, -cw * 0.34); ctx.lineTo(cw * 0.22, cw * 0.04); ctx.lineTo(cw * 0.56, -cw * 0.2);
          ctx.lineTo(cw * 0.5, cw * 0.32); ctx.closePath(); ctx.fill(); ctx.stroke();
          ctx.restore();
          tx += crownW;
        }
        ctx.fillStyle = lb.local ? '#dcfbff' : 'rgba(232, 241, 255, 0.92)';
        ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
        ctx.fillText(name, tx, topY + pillH / 2 + 0.5);
        // Energy meter: always for the local player, rivals only when visibly low so the map stays clean.
        if (lb.local || ratio < 0.5) {
          const bw = pillW, bh = lb.local ? 3.5 : 2.5, bx = px, by = topY + pillH + (lb.local ? 4 : 3);
          ctx.globalAlpha = lb.local ? 0.95 : 0.7;
          roundRectPath(ctx, bx, by, bw, bh, 2); ctx.fillStyle = 'rgba(2, 8, 18, 0.72)'; ctx.fill();
          roundRectPath(ctx, bx, by, Math.max(2, bw * ratio), bh, 2);
          ctx.fillStyle = ratio > 0.55 ? '#6ff0b4' : ratio > 0.28 ? '#ffd166' : '#ff6b81'; ctx.fill();
        }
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
      // Off-screen capital direction indicator (only when the capital is outside the viewport).
      this._drawCapitalIndicator(ctx, selfP, w2sX, w2sY, z, W, H, t);
    }

    /* --------------------------------------------------- screen-space FX */
    const danger = trailDangerNow;
    this.trailDanger = danger;
    if (selfState && !attract) {
      const en = Math.max(0, selfState.energy || 0);
      if (danger > 0.05) {
        // Calm amber wash when a rival is closing, hotter and faster pulse at true cut range.
        const a = (0.04 + 0.19 * danger + (critNow ? 0.08 * alertPulse : 0)) * (0.68 + 0.32 * Math.sin(t * (critNow ? 11 : 5 + 5 * danger)));
        const dg = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.34, W / 2, H / 2, Math.max(W, H) * 0.72);
        dg.addColorStop(0, 'rgba(255, 170, 60, 0)');
        dg.addColorStop(0.72, critNow ? `rgba(255, 96, 84, ${a * 0.45})` : `rgba(255, 150, 50, ${a * 0.4})`);
        dg.addColorStop(1, critNow ? `rgba(255, 70, 86, ${a})` : `rgba(255, 100, 80, ${a})`);
        ctx.fillStyle = dg; ctx.fillRect(0, 0, W, H);
      }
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
    const version = terr.version != null ? terr.version : (scene.territoryVersion != null ? scene.territoryVersion : null);
    // Same ownership revision and countries: nothing on the minimap can have changed.
    if (!force && version != null && version === this._minimapVersion && sig === this._minimapSig) return true;
    this._minimapVersion = version;
    let changed = sig !== this._minimapSig || version != null;
    this._minimapSig = sig;
    const n = Math.min(owner.length, prev.length);
    if (!changed && version == null) {
      for (let i = 0; i < n; i++) { if (owner[i] !== prev[i]) { changed = true; break; } }
    }
    if (!changed) return true;
    // Shadow copy is only needed by the unversioned fallback diff; skip the 2.5M-cell copy otherwise.
    if (version == null) for (let i = 0; i < n; i++) prev[i] = owner[i];
    // Palette: index 0 = neutral background, k = flag k's bright accent colour.
    const pal = [[10, 19, 36]];
    for (const p of players) {
      const rgb = countryRgb(p.country);
      pal.push([Math.min(255, Math.round(rgb[0] * 1.12 + 8)), Math.min(255, Math.round(rgb[1] * 1.12 + 8)), Math.min(255, Math.round(rgb[2] * 1.12 + 8))]);
    }
    const res = this._mmRes, F = this._mmFactor;
    const data = this._minimapImg.data;
    const stepS = Math.max(1, F >> 1);
    for (let my = 0; my < res; my++) {
      const yBase = my * F;
      for (let mx = 0; mx < res; mx++) {
        let ow = 0;
        // Sparse 2x2 sampling per minimap pixel keeps rebuilds cheap even during huge claims.
        for (let dy = 0; dy < F && !ow; dy += stepS) {
          const gy = yBase + dy;
          if (gy >= GN) break;
          const row = gy * GN;
          for (let dx = 0; dx < F; dx += stepS) {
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
    // Current camera viewport outline so the minimap shows exactly what part of the arena is on screen.
    const zc = Math.max(0.2, this.cam.zoom || 0.8);
    const vw = (this.W / zc / range) * half, vh = (this.H / zc / range) * half;
    const vx = (this.cam.x / range) * half + half, vy = (this.cam.y / range) * half + half;
    c.save();
    c.strokeStyle = 'rgba(235, 248, 255, 0.42)';
    c.lineWidth = Math.max(1, S * 0.009);
    c.strokeRect(vx - vw, vy - vh, vw * 2, vh * 2);
    c.restore();
    // players: local glow, nearby rivals outlined, Rivalry target ringed in gold
    const selfP = selfId != null ? (scene.players || []).find((p) => p.alive && String(p.id) === String(selfId)) : null;
    const activeRiv = selfP && selfP.rivalry ? selfP.rivalry
      : (scene.rivalries ? scene.rivalries.find((r) => String(r.id) === String(selfId)) : null);
    const targetId = activeRiv && activeRiv.targetId != null ? String(activeRiv.targetId) : null;
    // Capitals on the minimap: rotated diamond markers in country colour with a bright rim.
    for (const p of scene.players || []) {
      if (!p.alive) continue;
      const cx = Number(p.capitalX), cy = Number(p.capitalY);
      if (!Number.isFinite(cx) || !Number.isFinite(cy)) continue;
      const x = clamp((cx / range) * half + half, 5, S - 5), y = clamp((cy / range) * half + half, 5, S - 5);
      const self = selfId != null && String(p.id) === String(selfId);
      const u = S / 132;
      const size = (self ? 5.4 + 0.5 * Math.sin(this.time * 5) : 4.2) * u;
      c.save();
      c.translate(x, y);
      c.rotate(Math.PI / 4);
      if (self) {
        c.fillStyle = 'rgba(255,255,255,0.22)';
        c.fillRect(-size * 1.55, -size * 1.55, size * 3.1, size * 3.1);
      }
      c.fillStyle = countryColor(p.country);
      c.strokeStyle = self ? '#ffffff' : 'rgba(6,14,26,0.88)';
      c.lineWidth = Math.max(1, size * 0.5);
      c.fillRect(-size * 0.78, -size * 0.78, size * 1.56, size * 1.56);
      c.strokeRect(-size * 0.78, -size * 0.78, size * 1.56, size * 1.56);
      c.restore();
    }
    for (const p of scene.players || []) {
      if (!p.alive) continue;
      const x = clamp((p.x / range) * half + half, 4, S - 4), y = clamp((p.y / range) * half + half, 4, S - 4);
      const self = selfId != null && String(p.id) === String(selfId);
      const isTarget = targetId && String(p.id) === targetId;
      const near = selfP && !self && Math.hypot(p.x - selfP.x, p.y - selfP.y) < 1200;
      if (self) {
        const pr = (4.6 + 1.5 * Math.sin(this.time * 5)) * (S / 132);
        c.beginPath(); c.arc(x, y, Math.max(4, pr + 2), 0, TAU);
        c.fillStyle = 'rgba(255,255,255,0.18)'; c.fill();
      }
      if (isTarget) {
        const pr = (6.2 + 1.4 * Math.sin(this.time * 7)) * (S / 132);
        c.beginPath(); c.arc(x, y, Math.max(4.5, pr), 0, TAU);
        c.strokeStyle = 'rgba(255, 209, 102, 0.95)'; c.lineWidth = Math.max(1.4, 1.7 * (S / 132)); c.stroke();
      }
      c.beginPath(); c.arc(x, y, self ? Math.max(3.4, 4.8 * (S / 132)) : (near ? Math.max(2.2, 3.2 * (S / 132)) : Math.max(1.8, 2.6 * (S / 132))), 0, TAU);
      c.fillStyle = self ? '#ffffff' : countryColor(p.country);
      c.fill();
      c.lineWidth = Math.max(1, (self ? 1.5 : 0.9) * (S / 132));
      c.strokeStyle = self ? '#082033' : (near ? 'rgba(255,255,255,0.85)' : 'rgba(4,9,18,0.7)');
      c.stroke();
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
