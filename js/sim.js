/*
 * NATIONS.IO — shared deterministic "Flag Map" simulation.
 *
 * Every player owns real territory on a square grid. Leave your land and you
 * draw a glowing trail in your flag's colours; return to your own land to
 * close the loop and paint everything inside with your claim. Touch a rival's
 * trail to cut it and send them back home. The arena shrinks like a storm and
 * erodes land on the rim. Most land when the clock runs out (or last flag
 * standing) wins.
 *
 * This module is pure JavaScript (no DOM) and runs both in the browser
 * (solo rounds, attract mode) and in Node.js (authoritative multiplayer server).
 */

/* All 197 flags (193 UN members + Vatican, Palestine, Taiwan, Kosovo); shared with the server
 * so multiplayer accepts every country in the picker. */
export const COUNTRY_IDS = [
  'sy', 'il', 'sa', 'eg', 'ae', 'qa', 'kw', 'jo', 'lb', 'iq', 'om', 'ma', 'dz', 'tn', 'tr', 'de',
  'fr', 'it', 'es', 'pt', 'gb', 'nl', 'ch', 'at', 'pl', 'ro', 'gr', 'ua', 'ru', 'se', 'no', 'dk',
  'fi', 'us', 'ca', 'br', 'mx', 'ar', 'jp', 'kr', 'cn', 'in', 'pk', 'id', 'ng', 'ke', 'za', 'au',
  'af', 'al', 'ad', 'ao', 'ag', 'am', 'az', 'bs', 'bh', 'bd', 'bb', 'by', 'be', 'bz', 'bj', 'bt',
  'bo', 'ba', 'bw', 'bn', 'bg', 'bf', 'bi', 'kh', 'cm', 'cv', 'cf', 'td', 'cl', 'co', 'km', 'cg',
  'cr', 'hr', 'cu', 'cy', 'cz', 'dj', 'dm', 'do', 'cd', 'ec', 'sv', 'gq', 'er', 'ee', 'sz', 'et',
  'fj', 'ga', 'gm', 'ge', 'gh', 'gd', 'gt', 'gn', 'gw', 'gy', 'ht', 'hn', 'hu', 'is', 'ir', 'ie',
  'ci', 'jm', 'kz', 'ki', 'xk', 'kg', 'la', 'lv', 'ls', 'lr', 'ly', 'li', 'lt', 'lu', 'mg', 'mw',
  'my', 'mv', 'ml', 'mt', 'mh', 'mr', 'mu', 'fm', 'md', 'mc', 'mn', 'me', 'mz', 'mm', 'na', 'nr',
  'np', 'nz', 'ni', 'ne', 'kp', 'mk', 'pw', 'ps', 'pa', 'pg', 'py', 'pe', 'ph', 'rw', 'kn', 'lc',
  'vc', 'ws', 'sm', 'st', 'sn', 'rs', 'sc', 'sl', 'sg', 'sk', 'si', 'sb', 'so', 'ss', 'lk', 'sd',
  'sr', 'tw', 'tj', 'tz', 'th', 'tl', 'tg', 'to', 'tt', 'tm', 'tv', 'ug', 'uy', 'uz', 'vu', 'va',
  've', 'vn', 'ye', 'zm', 'zw',
];

export const BOT_NAMES = [
  'Zayn', 'Lina', 'Omar', 'Yara', 'Sami', 'Hala', 'Faris', 'Maya', 'Tariq', 'Dana', 'Jad', 'Rasha',
  'Bilal', 'Salma', 'Kareem', 'Layla', 'Hamza', 'Reem', 'Nasser', 'Aya', 'Fadi', 'Mona', 'Rami', 'Nour',
  'Idris', 'Sera', 'Adel', 'Lamar', 'Hadi', 'Jana', 'Qasim', 'Dalia', 'Amir', 'Farah', 'Sultan', 'Zina',
];

/* Territory grid: fine 12px cells over a huge 19200×19200 world centred on (0, 0) — 5× wider than v3. */
export const GRID = { N: 1600, CELL: 12, HALF: 9600, SIZE: 19200 };

export const TUNING = {
  MAX_ENERGY: 180,
  START_ENERGY: 60,
  DASH_COST: 12,
  DASH_CD: 1.3,
  DASH_TIME: 0.3,
  DASH_IMPULSE: 560,
  SHIELD_COST: 20,
  SHIELD_CD: 4.5,
  SHIELD_TIME: 2.8,
  SPEED: 222, // slightly faster base movement for a livelier pace (same law for humans and bots)
  STEER: 32, // max turn rate (rad/s): tighter turns in narrow gaps without snapping instantly
  TURN_SMOOTH: 44, // steering response toward the requested direction (near-instant, still damped)
  PLAYER_R: 13,
  TRAIL_STEP: 8,
  TRAIL_WIDTH: 9,
  CUT_DIST: 17,
  SELF_TAIL_EXCLUDE: 115, // baseline own-trail stretch nearest the head ignored by self-collision (world units)
  SELF_TAIL_DASH_BONUS: 22, // extra ignored length while a dash is active (speed scaling applies on top)
  CLAIM_MIN_LEN: 0, // any real trail (even a one-cell bridge across a gap) can close a loop
  CLAIM_ENERGY_PER_CELL: 0.16,
  CLAIM_ENERGY_CAP: 48,
  CELL_DRAIN: 2.2,
  HOME_REGEN: 6.0,
  CUT_PENALTY: 0.18,
  RECALL_LOCK: 0.5,
  HOME_HALF: 8, // starting plot: 16×16 fine cells = 192 px
  HOME_SPREAD: 1700, // every flag starts in the central battle region; the rest is open frontier
  START_RADIUS: 9000,
  MIN_RADIUS: 2200,
  EDGE_WARN: 300, // world px before the storm edge where the warning visuals begin
  SHRINK_START: 480, // the ring stays wide open for the first two thirds of the 12-minute round…
  SHRINK_TIME: 712, // …then closes calmly until this moment (round ends at 720 s = 12 minutes)
  END_TIME: 720,
  METEOR_DAMAGE: 14,
  METEOR_CRATER: 0.7,
  ORB_VALUE: 4,
  GOLD_VALUE: 10,
  ORB_COUNT: 1600,
  COMBO_WINDOW: 3.2,
  BOT_GRACE: 2.4,
  BOT_ESCALATE: 70,
  BOT_DEFENSE_CAUTION: 180,
  CAPITAL_SIEGE_R: 240,
};

export const POWERUPS = {
  overdrive: { name: 'overdrive', duration: 5.5, color: '#ff9f43', icon: 'bolt' },
  aegis: { name: 'aegis', duration: 4.6, color: '#ffd166', icon: 'shield' },
  magnet: { name: 'magnet', duration: 6.5, color: '#5ad1ff', icon: 'magnet' },
  surge: { name: 'surge', duration: 0, color: '#7dffb2', icon: 'plus' },
};
export const POWERUP_KEYS = Object.keys(POWERUPS);

/* Each round gets one twist so no two rounds feel identical. */
export const TWISTS = {
  energyRush: { orbMult: 1.3, density: 1.2, color: '#7dffb2' },
  swiftBlades: { dashCost: 9, dashCd: 0.95, color: '#6ee7ff' },
  fortress: { shieldTime: 3.7, shieldCost: 15, color: '#a5b4fc' },
  goldenHour: { goldChance: 0.22, powerEvery: 0.6, color: '#ffd166' },
  tightArena: { startRadius: 7800, shrinkStart: 450, shrinkTime: 700, color: '#ff8a8a' },
  giants: { startEnergy: 90, color: '#f0abfc' },
  meteorSeason: { eventEvery: 0.62, meteorCount: 2, color: '#ff9f43' },
};
export const TWIST_KEYS = Object.keys(TWISTS);

export const DIFFICULTY = {
  easy: {
    reaction: 0.58, aggression: 0.30, shieldSkill: 0.3, prediction: 0.15, dashSkill: 0.38,
    edgeCare: 0.72, reach: 165, greed: 125, planning: 0.22, discipline: 0.25, mistakeRate: 0.0018, label: 'Easy',
  },
  normal: {
    reaction: 0.30, aggression: 0.55, shieldSkill: 0.62, prediction: 0.45, dashSkill: 0.64,
    edgeCare: 0.88, reach: 225, greed: 168, planning: 0.55, discipline: 0.55, mistakeRate: 0.0006, label: 'Normal',
  },
  hard: {
    reaction: 0.14, aggression: 0.80, shieldSkill: 0.88, prediction: 0.74, dashSkill: 0.86,
    edgeCare: 1.0, reach: 295, greed: 222, planning: 0.82, discipline: 0.80, mistakeRate: 0.00015, label: 'Hard',
  },
  insane: {
    reaction: 0.055, aggression: 0.92, shieldSkill: 0.98, prediction: 0.94, dashSkill: 0.96,
    edgeCare: 1.06, reach: 348, greed: 264, planning: 0.98, discipline: 0.96, mistakeRate: 0, label: 'Insane',
  },
};

/* Six strategic bot personas. Each has its own tendencies (expansion, hunting, defense, baiting,
 * opportunism, corridor/separation play) while physics, collisions, energy, claiming and elimination
 * rules stay exactly the same for every bot and human. */
const BOT_PROFILES = ['imperial', 'hunter', 'guardian', 'trickster', 'opportunist', 'strategist'];
const BOT_STYLES = {
  imperial: {
    reach: 1.14, greed: 1.24, plan: 0.02, disc: 0.06, react: 1.04, aggr: 0.76, pred: 0.98, dash: 0.95,
    hunt: -0.07, weight: 0.44, risk: 0.92, retreat: 1.08, reclaim: 1.22, lurk: 1.0, cap: 0.95, corridor: 1.0,
  },
  hunter: {
    reach: 1.04, greed: 0.94, plan: 0.03, disc: -0.02, react: 0.9, aggr: 1.26, pred: 1.16, dash: 1.14,
    hunt: 0.18, weight: 0.8, risk: 1.08, retreat: 0.96, reclaim: 1.0, lurk: 0.9, cap: 0.95, corridor: 0.9,
  },
  guardian: {
    reach: 0.93, greed: 0.92, plan: 0.06, disc: 0.09, react: 0.98, aggr: 0.86, pred: 0.98, dash: 0.92,
    hunt: -0.02, weight: 0.56, risk: 0.8, retreat: 1.2, reclaim: 1.35, lurk: 1.45, cap: 0.85, corridor: 1.1,
  },
  trickster: {
    reach: 0.97, greed: 0.96, plan: 0.04, disc: 0.02, react: 0.9, aggr: 1.06, pred: 1.14, dash: 1.1,
    hunt: 0.08, weight: 0.86, risk: 1.0, retreat: 0.9, reclaim: 1.05, lurk: 0.65, cap: 1.05, corridor: 1.1,
  },
  opportunist: {
    reach: 1.06, greed: 1.04, plan: 0.05, disc: 0.02, react: 0.94, aggr: 1.08, pred: 1.1, dash: 1.02,
    hunt: 0.1, weight: 0.9, risk: 1.0, retreat: 1.0, reclaim: 1.1, lurk: 0.9, cap: 1.1, corridor: 1.25,
  },
  strategist: {
    reach: 1.08, greed: 1.06, plan: 0.09, disc: 0.05, react: 0.97, aggr: 1.0, pred: 1.06, dash: 0.98,
    hunt: 0.03, weight: 0.82, risk: 0.94, retreat: 1.03, reclaim: 1.15, lurk: 1.0, cap: 1.25, corridor: 2.5,
  },
};
const ORB_TYPES = { normal: 0, gold: 1, tempGold: 2 };

const N = GRID.N;
const CELL = GRID.CELL;
const HALF = GRID.HALF;
const NN = N * N;

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const hypot = Math.hypot;
const cellX = (gx) => (gx + 0.5) * CELL - HALF;
const cellY = (gy) => (gy + 0.5) * CELL - HALF;

function mulberry32(seed) {
  let a = seed >>> 0;
  return function rng() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* Segment geometry used for trail cuts and self-collisions (swept movement aware). */
function pointSegDist2(px, py, ax, ay, bx, by) {
  const vx = bx - ax, vy = by - ay;
  const len2 = vx * vx + vy * vy;
  let t = len2 > 1e-12 ? ((px - ax) * vx + (py - ay) * vy) / len2 : 0;
  if (t < 0) t = 0; else if (t > 1) t = 1;
  const dx = px - (ax + vx * t), dy = py - (ay + vy * t);
  return dx * dx + dy * dy;
}
function orient2(ax, ay, bx, by, cx, cy) {
  return (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
}
function segsIntersect(ax, ay, bx, by, cx, cy, dx, dy) {
  const o1 = orient2(ax, ay, bx, by, cx, cy);
  const o2 = orient2(ax, ay, bx, by, dx, dy);
  const o3 = orient2(cx, cy, dx, dy, ax, ay);
  const o4 = orient2(cx, cy, dx, dy, bx, by);
  return ((o1 > 0 && o2 < 0) || (o1 < 0 && o2 > 0)) && ((o3 > 0 && o4 < 0) || (o3 < 0 && o4 > 0));
}
function segSegDist2(ax, ay, bx, by, cx, cy, dx, dy) {
  if (segsIntersect(ax, ay, bx, by, cx, cy, dx, dy)) return 0;
  return Math.min(
    pointSegDist2(ax, ay, cx, cy, dx, dy),
    pointSegDist2(bx, by, cx, cy, dx, dy),
    pointSegDist2(cx, cy, ax, ay, bx, by),
    pointSegDist2(dx, dy, ax, ay, bx, by)
  );
}

/* Even-odd point-in-polygon test used to see whether a rival's live trail + natural return
 * to their own land already encloses a capital (a real siege, not merely a nearby line). */
function pointInPolygon(px, py, pts) {
  let inside = false;
  const n = pts.length;
  if (n < 3) return false;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const xi = pts[i].x, yi = pts[i].y, xj = pts[j].x, yj = pts[j].y;
    if ((yi > py) !== (yj > py) && px < (xj - xi) * (py - yi) / (yj - yi || 1e-9) + xi) inside = !inside;
  }
  return inside;
}

export class Sim {
  constructor(opts = {}) {
    this.seed = (opts.seed ?? (Math.random() * 0xffffffff)) >>> 0;
    this.rng = mulberry32(this.seed);
    this.difficulty = DIFFICULTY[opts.difficulty] ? opts.difficulty : 'normal';
    this.diff = DIFFICULTY[this.difficulty];
    const twistKey = opts.twistId && TWISTS[opts.twistId]
      ? opts.twistId
      : TWIST_KEYS[Math.floor(this.rng() * TWIST_KEYS.length)];
    this.twistId = twistKey;
    this.twist = TWISTS[twistKey];

    this.humans = (opts.humans || (opts.human ? [opts.human] : [])).map((h) => ({ ...h }));
    this.botCount = Math.max(0, opts.botCount ?? 0);
    // Long-play / domination rooms: no timer or last-flag ending; the round ends only when one flag
    // controls dominationShare (80% by default) of all claimed land, and eliminated flags respawn
    // into the same ongoing round after a short delay.
    this.longPlay = !!opts.longPlay;
    this.dominationShare = clamp(Number(opts.dominationShare) || 0.8, 0.5, 0.95);
    this.respawnDelay = 3;
    this.endOnHumanDeath = this.longPlay ? false : (opts.endOnHumanDeath ?? (this.humans.length === 1 && this.botCount > 0));

    this.startRadius = this.twist.startRadius || TUNING.START_RADIUS;
    this.shrinkStart = this.twist.shrinkStart ?? TUNING.SHRINK_START;
    this.shrinkTime = this.twist.shrinkTime || TUNING.SHRINK_TIME;
    this.time = 0;
    this.extraShrink = 0;
    this.state = 'playing';
    this.endedAt = 0;
    this.endReason = null;
    this.winnerId = null;
    this.events = [];
    this.players = [];
    this.orbs = [];
    this.powerups = [];
    this.meteors = [];
    this.event = null;
    this.nextEventAt = 16 + this.rng() * 8;
    this.nextPowerAt = 5 + this.rng() * 4;
    this.nextOrbId = 1;
    this.nextPowerId = 1;
    this.lastEventType = null;
    this.aliveCount = 0;
    this.totalHumans = this.humans.length;
    this.humanIds = new Set(this.humans.map((h) => String(h.id)));

    // Territory state: owner[i] = player.idx (1-based) or 0 for neutral.
    this.owner = new Int16Array(NN);
    this.counts = new Int32Array(this.humans.length + this.botCount + 1);
    // Claim stamps (16-bit, wrap-reset) and an on-demand BFS queue — no per-claim clearing of huge arrays.
    this._seenStamp = new Uint16Array(NN);
    this._trailStamp = new Uint16Array(NN);
    this._edgeSeen = new Uint8Array(NN);
    this._stamp = 0;
    this._queue = null;
    this._supplySeen = new Uint16Array(NN);
    this._collapseSeen = new Uint16Array(NN);
    this._supplyStamp = 0;
    this._collapseStamp = 0;
    this._supplyQueue = new Int32Array(8192);
    this._threatT = 0;
    this._erodeT = 0;
    this._erodeR = this.startRadius;
    this.mapCells = 0;
    // Cells whose owner changed since the last network snapshot (drained by the server).
    this.changed = new Set();
    // Monotonic ownership revision so renderers can cache border/fill geometry and minimap tiles.
    this.territoryVersion = 0;

    this._createPlayers();
    this._placeHomes();
    this.territoryVersion = 1;
    const r0 = this.startRadius, r0sq = r0 * r0;
    let mapCells = 0;
    for (let gy = 0; gy < N; gy++) {
      const y = cellY(gy), y2 = y * y;
      if (y2 > r0sq) continue;
      for (let gx = 0; gx < N; gx++) {
        const x = cellX(gx);
        if (x * x + y2 <= r0sq) mapCells++;
      }
    }
    this.mapCells = mapCells;
    this._refreshShares();
    this._seedOrbs();
    this._setupBots();
    this.aliveCount = this.players.filter((p) => p.alive).length;
  }

  /* ------------------------------------------------------------------ setup */

  _newPlayer(fields) {
    return {
      ...fields,
      energy: TUNING.START_ENERGY, alive: true, x: 0, y: 0, vx: 0, vy: 0, angle: 0, radius: TUNING.PLAYER_R,
      shield: 0, shieldCd: 0, dashCd: 0, dashTime: 0, dashDx: 1, dashDy: 0,
      overdrive: 0, aegis: 0, magnet: 0, hitFlash: 0, place: 0,
      cells: 0, maxCells: 0, cellsClaimed: 0, cellsStolen: 0, cuts: 0, timesCut: 0, kills: 0,
      share: 0, maxShare: 0,
      rivalry: null, rivalryCd: 0, rivalryWins: 0, biggestClaim: 0, leaderKills: 0,
      stolenFrom: {}, lostTo: {}, eliminatedBy: null, eliminatedByName: '', eliminatedByCountry: '', eliminatedCause: '',
      _grudgeIdx: 0, _grudgeT: 0,
      capGx: 0, capGy: 0, capX: 0, capY: 0,
      capitalGx: 0, capitalGy: 0, capitalX: 0, capitalY: 0,
      capitalsCaptured: 0, supplyCuts: 0, collapsedCells: 0, biggestCollapse: 0, capitalDefenses: 0,
      _capThreatBy: 0, _capThreatStart: 0, _capThreatUntil: 0, _capThreatConfirmed: false,
      _lostSpots: [],
      orbsCollected: 0, energyLost: 0, dashes: 0, shieldBlocks: 0, combo: 0, comboT: 0,
      aliveTime: 0, maxEnergy: TUNING.START_ENERGY,
      trail: [], trailLen: 0, trailT: 0, trailMinX: 0, trailMaxX: 0, trailMinY: 0, trailMaxY: 0,
      trailSeq: 0, respawnAt: 0, respawns: 0,
      _exitX: 0, _exitY: 0, _hasExit: false, _landX: 0, _landY: 0, _landKnown: false, _offLand: false,
      _prevX: 0, _prevY: 0,
      recallT: 0, _cutBlockCd: 0, autoPilot: false, _idleX: 0, _idleY: 0,
      input: { x: 0, y: 0, dash: false, shield: false },
      bot: null,
    };
  }

  _createPlayers() {
    const usedNames = new Set();
    const usedCountries = new Set();
    let idx = 0;
    const humans = this.humans.map((h, i) => {
      const name = this._cleanName(h.name, `Player ${i + 1}`);
      usedNames.add(name.toLowerCase());
      const country = this._cleanCountry(h.country, usedCountries);
      usedCountries.add(country);
      return this._newPlayer({
        id: String(h.id ?? `h${i + 1}`), name, country, isBot: false, isHuman: true, idx: ++idx,
      });
    });

    const bots = [];
    for (let i = 0; i < this.botCount; i++) {
      const rawName = BOT_NAMES[(i + Math.floor(this.rng() * BOT_NAMES.length)) % BOT_NAMES.length];
      let name = rawName;
      let guard = 1;
      while (usedNames.has(name.toLowerCase())) {
        guard++;
        name = `${rawName}${guard}`;
      }
      usedNames.add(name.toLowerCase());
      const country = this._cleanCountry(null, usedCountries);
      usedCountries.add(country);
      bots.push(this._newPlayer({
        id: `b${i + 1}`, name, country, isBot: true, isHuman: false, idx: ++idx,
      }));
    }

    this.players = [...humans, ...bots];
    const startEnergy = this.twist.startEnergy || TUNING.START_ENERGY;
    for (const p of this.players) {
      p.energy = startEnergy;
      p.maxEnergy = Math.max(startEnergy, TUNING.START_ENERGY);
    }
  }

  _placeHomes() {
    const n = this.players.length;
    if (!n) return;
    const placed = [];
    const half = TUNING.HOME_HALF;
    // Every flag starts in the central battle region; the huge outer world is neutral frontier.
    const homeSpread = Math.min(this.startRadius * 0.86, TUNING.HOME_SPREAD);
    const spacing = Math.min(390, Math.max(200, homeSpread * 0.235));
    const maxCenter = Math.max(60, homeSpread - CELL * half);
    const claimSquare = (p, gx0, gy0) => {
      const square = half * 2;
      let sx = 0, sy = 0, count = 0;
      for (let dy = 0; dy < square; dy++) {
        for (let dx = 0; dx < square; dx++) {
          this.owner[(gy0 + dy) * N + (gx0 + dx)] = p.idx;
          sx += cellX(gx0 + dx); sy += cellY(gy0 + dy); count++;
        }
      }
      this.counts[p.idx] = count;
      p.x = sx / count; p.y = sy / count;
      p.angle = Math.atan2(-p.y, -p.x) || 0;
      p.cells = count; p.maxCells = count;
      // The capital is fixed at the centre cell of the player's original home plot.
      this._setCapitalCell(p, gx0 + half - 1, gy0 + half - 1);
      p._idleX = p.x; p._idleY = p.y;
      p._landX = p.x; p._landY = p.y; p._landKnown = true;
      placed.push({ x: p.x, y: p.y });
    };
    const squareFits = (gx0, gy0) => {
      const square = half * 2;
      if (gx0 < 1 || gy0 < 1 || gx0 + square >= N || gy0 + square >= N) return false;
      const maxD = this.startRadius - 2;
      for (let dy = 0; dy < square; dy++) {
        const y = cellY(gy0 + dy);
        for (let dx = 0; dx < square; dx++) {
          const i = (gy0 + dy) * N + (gx0 + dx);
          if (this.owner[i] !== 0) return false;
          const x = cellX(gx0 + dx);
          if (Math.sqrt(x * x + y * y) > maxD) return false;
        }
      }
      return true;
    };
    for (let pi = 0; pi < n; pi++) {
      const p = this.players[pi];
      let ok = false;
      for (let attempt = 0; attempt < 320 && !ok; attempt++) {
        let hx, hy;
        if (attempt < 200) {
          const a = this.rng() * Math.PI * 2;
          const rr = Math.sqrt(0.02 + this.rng() * 0.68) * maxCenter;
          hx = Math.cos(a) * rr; hy = Math.sin(a) * rr;
        } else {
          const a = pi * 2.399963 + attempt * 0.57;
          const rr = Math.sqrt(((pi + 0.5 + (attempt - 200) * 0.41) / (n + 80))) * maxCenter;
          hx = Math.cos(a) * rr; hy = Math.sin(a) * rr;
        }
        if (placed.some((q) => hypot(q.x - hx, q.y - hy) < spacing)) continue;
        const gx0 = Math.floor((hx + HALF) / CELL) - half;
        const gy0 = Math.floor((hy + HALF) / CELL) - half;
        if (!squareFits(gx0, gy0)) continue;
        claimSquare(p, gx0, gy0);
        ok = true;
      }
      if (!ok) {
        // Extremely crowded / heavily twisted arena: take the free square closest to the centre.
        let best = null, bestD = 1e18;
        for (let gy0 = half + 1; gy0 < N - half * 2 - 1; gy0 += 2) {
          for (let gx0 = half + 1; gx0 < N - half * 2 - 1; gx0 += 2) {
            if (!squareFits(gx0, gy0)) continue;
            const cx = (gx0 + half) * CELL - HALF, cy = (gy0 + half) * CELL - HALF;
            const d = cx * cx + cy * cy;
            if (d < bestD) { bestD = d; best = { gx0, gy0 }; }
          }
        }
        if (best) claimSquare(p, best.gx0, best.gy0);
        else {
          p.x = 0; p.y = 0; placed.push({ x: 0, y: 0 });
          this._setCapitalCell(p, Math.floor((HALF) / CELL), Math.floor((HALF) / CELL));
        }
      }
    }
  }

  /* ---------------------------------------------------- capital & supply lines */

  _setCapitalCell(p, gx, gy) {
    p.capGx = p.capitalGx = clamp(gx, 0, N - 1);
    p.capGy = p.capitalGy = clamp(gy, 0, N - 1);
    p.capX = p.capitalX = cellX(p.capGx);
    p.capY = p.capitalY = cellY(p.capGy);
  }

  _capitalCell(p) {
    return p.capGy * N + p.capGx;
  }

  _nextSupplyStamp() {
    let s = ++this._supplyStamp;
    if (s > 65534) { this._supplySeen.fill(0); this._supplyStamp = 1; s = 1; }
    return s;
  }

  _nextCollapseStamp() {
    let s = ++this._collapseStamp;
    if (s > 65534) { this._collapseSeen.fill(0); this._collapseStamp = 1; s = 1; }
    return s;
  }

  /* Compact row-run encoding of a list of cell indices for collapse/fade effects. */
  _encodeRuns(cells) {
    const n = cells ? cells.length : 0;
    if (!n) return { runs: [], cells: 0, x: 0, y: 0, r: 0 };
    const arr = cells.slice().sort((a, b) => a - b);
    const runs = [];
    let total = 0, sumGX = 0, sumGY = 0;
    let minX = N, maxX = -1, minY = N, maxY = -1;
    let prevRow = -1, startCol = 0, prevCol = -2;
    for (let k = 0; k < n; k++) {
      const idx = arr[k], gy = (idx / N) | 0, gx = idx % N;
      total++;
      sumGX += gx; sumGY += gy;
      if (gx < minX) minX = gx; if (gx > maxX) maxX = gx;
      if (gy < minY) minY = gy; if (gy > maxY) maxY = gy;
      if (gy === prevRow && gx === prevCol + 1) {
        prevCol = gx;
      } else {
        if (prevRow >= 0) runs.push(prevRow, startCol, prevCol - startCol + 1);
        prevRow = gy; startCol = gx; prevCol = gx;
      }
    }
    if (prevRow >= 0) runs.push(prevRow, startCol, prevCol - startCol + 1);
    const x = (sumGX / total + 0.5) * CELL - HALF;
    const y = (sumGY / total + 0.5) * CELL - HALF;
    const rx = Math.max(Math.abs(x - (minX * CELL - HALF)), Math.abs(x - ((maxX + 1) * CELL - HALF)));
    const ry = Math.max(Math.abs(y - (minY * CELL - HALF)), Math.abs(y - ((maxY + 1) * CELL - HALF)));
    return { runs, cells: total, x, y, r: Math.hypot(rx, ry) };
  }

  /* After a natural event destroys the capital cell, move the capital to a cell inside the
   * largest remaining 4-connected region (no manual relocation exists). */
  _relocateCapital(v, cause = 'meteor', removedCells = null) {
    const o = this.owner, idx = v.idx, total = this.counts[idx];
    if (!v.alive || total <= 0) return false;
    let q = this._supplyQueue;
    if (!q || q.length < 8192) q = this._supplyQueue = new Int32Array(8192);
    const grow = () => { const nq = new Int32Array(q.length * 2); nq.set(q); this._supplyQueue = q = nq; };
    const seen = this._collapseSeen;
    let stamp = this._nextCollapseStamp();
    let bestSeed = -1, bestSize = 0, visitedTotal = 0;
    const scanComponent = (seed) => {
      let head = 0, tail = 0;
      seen[seed] = stamp; q[tail++] = seed;
      let cnt = 0;
      while (head < tail) {
        const i = q[head++]; cnt++;
        const gx = i % N, gy = (i / N) | 0;
        if (gx > 0) { const ni = i - 1; if (o[ni] === idx && seen[ni] !== stamp) { seen[ni] = stamp; if (tail >= q.length) grow(); q[tail++] = ni; } }
        if (gx + 1 < N) { const ni = i + 1; if (o[ni] === idx && seen[ni] !== stamp) { seen[ni] = stamp; if (tail >= q.length) grow(); q[tail++] = ni; } }
        if (gy > 0) { const ni = i - N; if (o[ni] === idx && seen[ni] !== stamp) { seen[ni] = stamp; if (tail >= q.length) grow(); q[tail++] = ni; } }
        if (gy + 1 < N) { const ni = i + N; if (o[ni] === idx && seen[ni] !== stamp) { seen[ni] = stamp; if (tail >= q.length) grow(); q[tail++] = ni; } }
      }
      visitedTotal += cnt;
      if (cnt > bestSize) { bestSize = cnt; bestSeed = seed; }
    };
    if (removedCells) {
      for (let k = 0; k < removedCells.length; k++) {
        const i = removedCells[k], gx = i % N, gy = (i / N) | 0;
        if (gx > 0) { const ni = i - 1; if (o[ni] === idx && seen[ni] !== stamp) scanComponent(ni); }
        if (gx + 1 < N) { const ni = i + 1; if (o[ni] === idx && seen[ni] !== stamp) scanComponent(ni); }
        if (gy > 0) { const ni = i - N; if (o[ni] === idx && seen[ni] !== stamp) scanComponent(ni); }
        if (gy + 1 < N) { const ni = i + N; if (o[ni] === idx && seen[ni] !== stamp) scanComponent(ni); }
      }
    }
    if (visitedTotal < total) {
      // Safety fallback for unusual externally injected states: seed every remaining component.
      for (let i = 0; i < NN; i++) if (o[i] === idx && seen[i] !== stamp) scanComponent(i);
    }
    if (bestSeed < 0) return false;
    // Walk the largest region once more to pick the cell nearest its centroid.
    stamp = this._nextCollapseStamp();
    let head = 0, tail = 0;
    seen[bestSeed] = stamp; q[tail++] = bestSeed;
    const comp = [];
    let sumGX = 0, sumGY = 0;
    while (head < tail) {
      const i = q[head++]; comp.push(i);
      const gx = i % N, gy = (i / N) | 0;
      sumGX += gx; sumGY += gy;
      if (gx > 0) { const ni = i - 1; if (o[ni] === idx && seen[ni] !== stamp) { seen[ni] = stamp; if (tail >= q.length) grow(); q[tail++] = ni; } }
      if (gx + 1 < N) { const ni = i + 1; if (o[ni] === idx && seen[ni] !== stamp) { seen[ni] = stamp; if (tail >= q.length) grow(); q[tail++] = ni; } }
      if (gy > 0) { const ni = i - N; if (o[ni] === idx && seen[ni] !== stamp) { seen[ni] = stamp; if (tail >= q.length) grow(); q[tail++] = ni; } }
      if (gy + 1 < N) { const ni = i + N; if (o[ni] === idx && seen[ni] !== stamp) { seen[ni] = stamp; if (tail >= q.length) grow(); q[tail++] = ni; } }
    }
    const cx = sumGX / comp.length, cy = sumGY / comp.length;
    let chosen = comp[0], bestD = Infinity;
    for (let k = 0; k < comp.length; k++) {
      const i = comp[k], gx = i % N, gy = (i / N) | 0;
      const d = (gx - cx) * (gx - cx) + (gy - cy) * (gy - cy);
      if (d < bestD) { bestD = d; chosen = i; }
    }
    const oldX = v.capX, oldY = v.capY;
    this._setCapitalCell(v, chosen % N, (chosen / N) | 0);
    this.emit({ type: 'capitalMoved', id: v.id, x: v.capX, y: v.capY, oldX, oldY, cause, country: v.country, name: v.name });
    return true;
  }

  /* Enforce 4-connected supply from the capital for one damaged country. Only this player's
   * cells are searched; disconnected regions (not touching the capital through own cells) collapse
   * to neutral. Removed cells are this operation's stolen/eroded cells and seed the search for
   * severed regions without scanning the whole map. */
  _enforceSupply(vIdx, attacker, cause, removedCells = null) {
    const v = this.players[vIdx - 1];
    if (!v || !v.alive || this.counts[vIdx] <= 0) return 0;
    const o = this.owner;
    let capIdx = this._capitalCell(v);
    if (o[capIdx] !== vIdx) {
      if (!this._relocateCapital(v, cause, removedCells)) return 0;
      capIdx = this._capitalCell(v);
    }
    let q = this._supplyQueue;
    if (!q || q.length < 8192) q = this._supplyQueue = new Int32Array(8192);
    let tail = 0;
    const enqueue = (i) => {
      if (tail >= q.length) { const nq = new Int32Array(q.length * 2); nq.set(q); this._supplyQueue = q = nq; }
      q[tail++] = i;
    };
    const seen = this._supplySeen;
    const stamp = this._nextSupplyStamp();
    let head = 0, connected = 0;
    seen[capIdx] = stamp; tail = 0; enqueue(capIdx);
    while (head < tail) {
      const i = q[head++]; connected++;
      const gx = i % N, gy = (i / N) | 0;
      if (gx > 0) { const ni = i - 1; if (o[ni] === vIdx && seen[ni] !== stamp) { seen[ni] = stamp; enqueue(ni); } }
      if (gx + 1 < N) { const ni = i + 1; if (o[ni] === vIdx && seen[ni] !== stamp) { seen[ni] = stamp; enqueue(ni); } }
      if (gy > 0) { const ni = i - N; if (o[ni] === vIdx && seen[ni] !== stamp) { seen[ni] = stamp; enqueue(ni); } }
      if (gy + 1 < N) { const ni = i + N; if (o[ni] === vIdx && seen[ni] !== stamp) { seen[ni] = stamp; enqueue(ni); } }
    }
    const total = this.counts[vIdx];
    if (connected >= total) return 0;
    const cseen = this._collapseSeen;
    const cstamp = this._nextCollapseStamp();
    const collapsed = [];
    const explore = (seed) => {
      if (o[seed] !== vIdx || seen[seed] === stamp || cseen[seed] === cstamp) return;
      cseen[seed] = cstamp; tail = 0; enqueue(seed);
      let h = 0;
      while (h < tail) {
        const i = q[h++]; collapsed.push(i);
        const gx = i % N, gy = (i / N) | 0;
        if (gx > 0) { const ni = i - 1; if (o[ni] === vIdx && seen[ni] !== stamp && cseen[ni] !== cstamp) { cseen[ni] = cstamp; enqueue(ni); } }
        if (gx + 1 < N) { const ni = i + 1; if (o[ni] === vIdx && seen[ni] !== stamp && cseen[ni] !== cstamp) { cseen[ni] = cstamp; enqueue(ni); } }
        if (gy > 0) { const ni = i - N; if (o[ni] === vIdx && seen[ni] !== stamp && cseen[ni] !== cstamp) { cseen[ni] = cstamp; enqueue(ni); } }
        if (gy + 1 < N) { const ni = i + N; if (o[ni] === vIdx && seen[ni] !== stamp && cseen[ni] !== cstamp) { cseen[ni] = cstamp; enqueue(ni); } }
      }
    };
    if (removedCells) {
      for (let k = 0; k < removedCells.length; k++) {
        const i = removedCells[k], gx = i % N, gy = (i / N) | 0;
        if (gx > 0) explore(i - 1);
        if (gx + 1 < N) explore(i + 1);
        if (gy > 0) explore(i - N);
        if (gy + 1 < N) explore(i + N);
      }
    }
    if (collapsed.length < total - connected) {
      // Fallback when a severed region is not adjacent to removedCells (should not happen under
      // the invariant, but keeps externally mutated/test states consistent).
      for (let i = 0; i < NN; i++) if (o[i] === vIdx && seen[i] !== stamp && cseen[i] !== cstamp) explore(i);
    }
    const cells = collapsed.length;
    if (!cells) return 0;
    this.territoryVersion++;
    const changed = this.changed;
    for (let k = 0; k < cells; k++) {
      const i = collapsed[k];
      if (o[i] === vIdx) { o[i] = 0; changed.add(i); this.counts[vIdx]--; }
    }
    v.cells = this.counts[vIdx];
    const pack = this._encodeRuns(collapsed);
    if (attacker && cause === 'supply') {
      attacker.supplyCuts = (attacker.supplyCuts || 0) + 1;
      attacker.collapsedCells = (attacker.collapsedCells || 0) + cells;
      attacker.biggestCollapse = Math.max(attacker.biggestCollapse || 0, cells);
      this.emit({
        type: 'supplyCut', id: v.id, by: attacker.id, cells, x: pack.x, y: pack.y,
        country: v.country, name: v.name, byCountry: attacker.country, byName: attacker.name, total: v.cells,
      });
    }
    this.emit({
      type: 'collapse', id: v.id, by: attacker ? attacker.id : null, cause,
      cells, runs: pack.runs, x: pack.x, y: pack.y, r: pack.r,
      country: v.country, name: v.name, total: v.cells,
      byCountry: attacker ? attacker.country : '', byName: attacker ? attacker.name : '',
    });
    return cells;
  }

  _cleanName(raw, fallback) {
    let s = String(raw ?? '').replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, 14);
    if (!s) s = fallback;
    return s;
  }

  _cleanCountry(raw, used) {
    let c = String(raw ?? '').toLowerCase();
    if (!COUNTRY_IDS.includes(c) || used.has(c)) {
      const free = COUNTRY_IDS.filter((id) => !used.has(id));
      c = free.length ? free[Math.floor(this.rng() * free.length)] : COUNTRY_IDS[0];
    }
    return c;
  }

  /* Orbs, power-ups and events live in the active play band (near the flags), not the whole frontier. */
  _orbSpread(R = this.radius) {
    return Math.max(320, Math.min(R * 0.92, 3200));
  }

  _seedOrbs() {
    const count = Math.round(TUNING.ORB_COUNT * (this.twist.density || 1));
    const spread = this._orbSpread(this.startRadius);
    for (let i = 0; i < count; i++) this._spawnOrb(spread, false, false);
  }

  _orbPoint(maxR) {
    const ang = this.rng() * Math.PI * 2;
    const rr = Math.sqrt(this.rng()) * Math.max(70, maxR);
    return { x: Math.cos(ang) * rr, y: Math.sin(ang) * rr };
  }

  _spawnOrb(maxR, temp = false, forceGold = false) {
    const goldChance = this.twist.goldChance ?? 0.09;
    const isGold = forceGold || this.rng() < goldChance;
    const type = temp ? ORB_TYPES.tempGold : isGold ? ORB_TYPES.gold : ORB_TYPES.normal;
    let pt = null;
    for (let attempt = 0; attempt < 7; attempt++) {
      const cand = this._orbPoint(maxR);
      if (Math.hypot(cand.x, cand.y) > this.radius) continue;
      const ow = this._ownerAt(cand.x, cand.y);
      if (ow === 0 || attempt >= 4) { pt = cand; if (ow === 0) break; }
    }
    if (!pt) pt = this._orbPoint(maxR);
    let value = isGold || temp ? TUNING.GOLD_VALUE : TUNING.ORB_VALUE;
    if (!temp && (this.twist.orbMult || 1) !== 1) value = Math.round(value * this.twist.orbMult);
    const orb = {
      id: this.nextOrbId++, x: pt.x, y: pt.y, type, value, temp,
      life: temp ? 10.5 : 0, phase: this.rng() * Math.PI * 2,
    };
    this.orbs.push(orb);
    return orb;
  }

  /* --------------------------------------------------------------- grid API */

  _ownerAt(x, y) {
    const gx = Math.floor((x + HALF) / CELL);
    const gy = Math.floor((y + HALF) / CELL);
    if (gx < 0 || gy < 0 || gx >= N || gy >= N) return -1;
    return this.owner[gy * N + gx];
  }

  _cellAt(x, y) {
    const gx = Math.floor((x + HALF) / CELL);
    const gy = Math.floor((y + HALF) / CELL);
    if (gx < 0 || gy < 0 || gx >= N || gy >= N) return -1;
    return gy * N + gx;
  }

  _clampCell(x, y) {
    const gx = clamp(Math.floor((x + HALF) / CELL), 0, N - 1);
    const gy = clamp(Math.floor((y + HALF) / CELL), 0, N - 1);
    return gy * N + gx;
  }

  /* -------------------------------------------------------------------- bots */

  _setupBots() {
    const bots = this.players.filter((p) => p.isBot);
    // Balanced, shuffled roster: every match with 6+ bots contains all six strategic personas;
    // lower counts get a random mix. This only sets behaviour, never results or protection.
    const pool = [];
    while (pool.length < bots.length) pool.push(...BOT_PROFILES);
    const roster = pool.slice(0, bots.length);
    for (let i = roster.length - 1; i > 0; i--) {
      const j = Math.floor(this.rng() * (i + 1));
      const tmp = roster[i]; roster[i] = roster[j]; roster[j] = tmp;
    }
    for (let i = 0; i < bots.length; i++) bots[i].bot = this._createBotAI(roster[i]);
  }

  _createBotAI(profile = null) {
    const pick = BOT_PROFILES.includes(profile) ? profile : BOT_PROFILES[Math.floor(this.rng() * BOT_PROFILES.length)];
    const st = BOT_STYLES[pick] || BOT_STYLES.imperial;
    const d = this.diff;
    const q = 0.86 + this.rng() * 0.28;
    // Per-bot target preferences diversify hunting/planning targets so bots do not all pile on the
    // same rival (especially the human) without any artificial coalition against the leader.
    const targetBias = new Float32Array(this.players.length + 2);
    for (let i = 1; i < targetBias.length; i++) targetBias[i] = 0.78 + this.rng() * 0.5;
    return {
      profile: pick,
      targetBias,
      reaction: d.reaction * (0.82 + this.rng() * 0.42) * st.react,
      aggression: clamp(d.aggression * q * st.aggr, 0.15, 1),
      shieldSkill: clamp(d.shieldSkill * q * (pick === 'guardian' ? 1.18 : pick === 'hunter' ? 0.95 : 1), 0.08, 1),
      prediction: clamp(d.prediction * st.pred, 0, 0.97),
      dashSkill: clamp(d.dashSkill * q * st.dash, 0.15, 1),
      edgeCare: d.edgeCare,
      reach: d.reach * st.reach * (0.9 + this.rng() * 0.2),
      greed: d.greed * st.greed * (0.9 + this.rng() * 0.2),
      planning: clamp((d.planning ?? 0.55) + st.plan, 0.10, 0.995),
      discipline: clamp((d.discipline ?? 0.55) + st.disc, 0.10, 0.995),
      mistakeRate: d.mistakeRate ?? 0,
      mode: 'rest',
      planActive: false,
      wasTrail: false,
      wps: null,
      wp: 0,
      home: null,
      homeT: 0,
      trailBudget: 1000,
      maxTrailT: 6,
      nextHuntT: 0,
      thinkT: this.rng() * 0.25,
      emgT: this.rng() * 0.1,
      dashTryT: 0,
      dodge: null,
      wantShield: false,
      shieldReason: null,
      cutId: null,
      cutT: 0,
      cautionUntil: 0,
      postLandUntil: 0,
      route: null,
      routeRetryT: 0,
      cutMaxT: 1.5,
      cutBudget: 600,
      cutRange: 360,
      safeTrailLen: 1000,
      planLen: 0,
      lapseCheckT: 0,
      lapseUntil: 0,
      defT: this.rng() * 0.15,
      guardX: 0,
      guardY: 0,
      guardDefend: false,
      guardUntil: 0,
      guardCoolT: 0,
      stallX: 0, stallY: 0, stallT: 0, stallInit: false,
      lurkUntil: 0, lurkHoldT: 0, lurkSeen: false, lurkSeenT: 0,
      planFail: 0, planCellMark: 0, planClaimedMark: 0, planKillsMark: 0, needReposition: false,
      // Anti-stagnation: high-water marks for land/claims/kills plus anchor/time tracking.
      progInit: false, progCells: 0, progClaimed: 0, progKills: 0, lastProgressT: 0,
      anchorX: 0, anchorY: 0, anchorT: 0, stagnantBreaks: 0, stallBreakCoolT: 0,
      defendCut: false,
      defendRetryT: 0,
    };
  }

  /* Early rounds are for calm, safe expansion; hunting and aggressive separation ramp up
   * gradually over ~70s without ever changing movement, energy, collision or elimination rules. */
  _botTempo() {
    // Three natural competition phases: calm state-building (0-3m), rising land/supply
    // competition (3-8m), then decisive late aggression and capital pressure (8-12m).
    const t = this.time - TUNING.BOT_GRACE;
    if (t <= 0) return 0.28;
    if (t < 180) {
      let u = t / 180;
      u = u * u * (3 - 2 * u);
      return 0.28 + 0.28 * u;
    }
    if (t < 480) {
      let u = (t - 180) / 300;
      u = u * u * (3 - 2 * u);
      return 0.56 + 0.28 * u;
    }
    let u = clamp((t - 480) / 240, 0, 1);
    return 0.84 + 0.16 * u;
  }

  /* Final-phase intensity ramps across minutes 8–10, making the closing stretch the fiercest. */
  _botLatePhase() {
    return clamp((this.time - 480) / 120, 0, 1);
  }

  /* Extra defensive caution during the first three minutes; decays smoothly to zero. */
  _botDefenseCaution() {
    const span = TUNING.BOT_DEFENSE_CAUTION || 180;
    return clamp(1 - (this.time - TUNING.BOT_GRACE) / Math.max(1, span), 0, 1);
  }

  /* Radial defensive buffer around the capital (8 directions): distance to the nearest non-owned
   * cell per direction, plus a weighted vector pointing toward the weakest exposed sides. */
  _botCapitalBuffer(b) {
    const dirs = [[1, 0], [0.707, 0.707], [0, 1], [-0.707, 0.707], [-1, 0], [-0.707, -0.707], [0, -1], [0.707, -0.707]];
    let sum = 0, minD = 999, wx = 0, wy = 0, weakSum = 0;
    const MAXD = 420;
    for (let k = 0; k < 8; k++) {
      const dx = dirs[k][0], dy = dirs[k][1];
      let d = 0;
      for (let s = CELL * 2; s <= MAXD; s += CELL * 2) {
        if (this._ownerAt(b.capX + dx * s, b.capY + dy * s) !== b.idx) { d = s; break; }
        d = s;
      }
      sum += d;
      if (d < minD) minD = d;
      const w = Math.max(0, MAXD - d);
      wx += dx * w; wy += dy * w; weakSum += w;
    }
    return { min: minD, avg: sum / 8, weakX: wx, weakY: wy, weakSum };
  }

  /* Furthest point along b→(tx,ty) that stays on owned land (no exposed trail while consolidating). */
  _botOwnAdvance(b, tx, ty) {
    const dx = tx - b.x, dy = ty - b.y;
    const d = hypot(dx, dy);
    if (d < 6) return null;
    const n = Math.max(1, Math.ceil(d / 8));
    let bestF = 0;
    for (let i = 1; i <= n; i++) {
      const f = i / n;
      if (this._ownerAt(b.x + dx * f, b.y + dy * f) === b.idx) bestF = f; else break;
    }
    if (bestF <= 0) return null;
    const x = b.x + dx * bestF, y = b.y + dy * bestF;
    return hypot(x - b.x, y - b.y) >= 6 ? { x, y } : null;
  }

  /* Pick a reachable owned cell away from a lurking rival / toward useful frontier space.
   * `varied` adds randomized scoring and extra radii so repeated repositions pick fresh headings. */
  _botRepositionPoint(b, avoidEnemy = null, varied = false) {
    if (!b.alive) return null;
    const dirs = [[1, 0], [0.707, 0.707], [0, 1], [-0.707, 0.707], [-1, 0], [-0.707, -0.707], [0, -1], [0.707, -0.707]];
    const radii = varied ? [95, 140, 190, 245] : [85, 130, 185];
    let best = null, bestScore = -1e9;
    for (let ri = 0; ri < radii.length; ri++) {
      const r = radii[ri];
      for (let k = 0; k < 8; k++) {
        const dx = dirs[k][0], dy = dirs[k][1];
        const tx = b.x + dx * r, ty = b.y + dy * r;
        if (this._ownerAt(tx, ty) !== b.idx) continue;
        const target = this._botOwnAdvance(b, tx, ty);
        if (!target) continue;
        const moved = hypot(target.x - b.x, target.y - b.y);
        if (moved < 28) continue;
        let score = moved * 0.04 + (varied ? this.rng() * 18 : 0);
        if (avoidEnemy && avoidEnemy.alive) {
          score += Math.min(280, hypot(target.x - avoidEnemy.x, target.y - avoidEnemy.y)) * 0.13;
        }
        let open = 0;
        for (let q = 0; q < 8; q++) {
          const ox = target.x + dirs[q][0] * CELL * 2.4, oy = target.y + dirs[q][1] * CELL * 2.4;
          if (this._ownerAt(ox, oy) !== b.idx) open++;
        }
        score += open * 4.2;
        // Prefer staying in the defensive neighborhood of the capital rather than drifting far.
        score -= Math.abs(hypot(target.x - b.capX, target.y - b.capY) - 190) * 0.02;
        if (score > bestScore) { bestScore = score; best = { x: target.x, y: target.y }; }
      }
    }
    if (!best) {
      const target = this._botOwnAdvance(b, b.capX, b.capY);
      if (target) best = { x: target.x, y: target.y };
    }
    return best;
  }

  /* Break any unexplained stationary state: retreat back to the route planner on a trail, or
   * reposition over owned land and resume planning without teleporting or granting protection. */
  _botUnstick(b, R, trailOn) {
    const ai = b.bot;
    if (!ai) return;
    const planning = ai.planning ?? 0.55;
    ai.lurkUntil = 0; ai.lurkHoldT = this.time + 1.5 + planning * 0.7;
    ai.cautionUntil = 0; ai.postLandUntil = 0;
    if (trailOn) {
      ai.mode = 'home'; ai.planActive = false; ai.wps = null; ai.cutId = null; ai.home = null; ai.homeT = 0;
      ai.route = null; ai.routeRetryT = 0; ai.defendCut = false; ai.guardDefend = false;
      return;
    }
    let near = null, nd = 1e9;
    for (const e of this.players) {
      if (!e.alive || e === b) continue;
      const d = hypot(e.x - b.x, e.y - b.y);
      if (d < nd) { nd = d; near = e; }
    }
    const pt = this._botRepositionPoint(b, nd < 360 ? near : null, true);
    ai.planActive = false; ai.wps = null; ai.route = null; ai.home = null; ai.homeT = 0;
    ai.cutId = null; ai.defendCut = false; ai.guardDefend = false; ai.needReposition = false;
    if (pt) {
      ai.mode = 'guard'; ai.guardX = pt.x; ai.guardY = pt.y; ai.guardDefend = false;
    } else {
      ai.mode = 'land';
    }
    ai.thinkT = 0;
  }

  /* Hard decision reset used by the stagnation watchdogs: clears stuck plans/timers and chooses a
   * fresh route home or a different owned staging cell. Physics, speed, collision and protection
   * rules are never touched. */
  _botBreakStall(b, R, trailOn) {
    const ai = b.bot;
    if (!ai) return;
    const planning = ai.planning ?? 0.55;
    ai.lurkUntil = 0; ai.lurkSeen = false; ai.lurkHoldT = this.time + 1.1 + planning * 0.45;
    ai.cautionUntil = 0; ai.postLandUntil = 0;
    ai.guardDefend = false; ai.guardCoolT = 0; ai.defendCut = false; ai.defendRetryT = 0;
    ai.planActive = false; ai.wps = null; ai.wp = 0; ai.home = null; ai.homeT = 0;
    ai.route = null; ai.routeRetryT = 0; ai.cutId = null; ai.cutT = 0;
    ai.needReposition = false; ai.planFail = 0; ai.thinkT = 0;
    if (trailOn) {
      // Fresh return attempt: a brand-new route plan is forced on the next movement pass.
      ai.mode = 'home';
      return;
    }
    // On land: move to a different owned staging cell before planning again.
    const pt = this._botRepositionPoint(b, null, true);
    if (pt) {
      ai.mode = 'guard'; ai.guardX = pt.x; ai.guardY = pt.y; ai.guardDefend = false; ai.guardUntil = 0;
    } else {
      ai.mode = 'land';
    }
    ai.thinkT = 0.12;
  }

  /* Nearest safe point on a rival's exposed trail: prefers short travel but avoids the rival's
   * moving head and other enemies. Higher planning weighs safety more accurately. */
  _botInterceptPoint(b, e) {
    const trail = e ? e.trail : null;
    const n = trail ? trail.length : 0;
    if (!n) return null;
    const planning = b.bot && Number.isFinite(b.bot.planning) ? b.bot.planning : 0.55;
    const maxR = Math.max(120, this.radius - 50);
    const cand = [];
    const add = (x, y) => {
      if (!Number.isFinite(x) || !Number.isFinite(y)) return;
      if (x * x + y * y > maxR * maxR) return;
      cand.push({ x, y });
    };
    if (n === 1) add(trail[0].x, trail[0].y);
    else {
      const samples = 11;
      for (let si = 0; si <= samples; si++) {
        const idx = Math.round(si / samples * (n - 1));
        add(trail[idx].x, trail[idx].y);
      }
      const nt = this._nearestOnTrail(b.x, b.y, trail, e);
      if (nt) add(nt.x, nt.y);
    }
    if (!cand.length) return null;
    const riskW = 0.55 + planning * 0.55;
    let best = null, bestScore = 1e9;
    for (let i = 0; i < cand.length; i++) {
      const p = cand[i];
      const d = hypot(p.x - b.x, p.y - b.y);
      if (d > 720) continue;
      let risk = 0;
      const dh = hypot(p.x - e.x, p.y - e.y);
      if (dh < 100) risk += (1 - dh / 100) * 0.9;
      for (const q of this.players) {
        if (!q.alive || q === b || q === e) continue;
        const qx = q.x + (q.vx || 0) * 0.22, qy = q.y + (q.vy || 0) * 0.22;
        const dq = hypot(p.x - qx, p.y - qy);
        const rr = 105 + (q.trail.length > 0 ? 35 : 0) + (q.dashTime > 0 ? 20 : 0);
        if (dq < rr) risk += (1 - dq / rr) * (q.trail.length > 0 ? 1 : 0.45) * (q.dashTime > 0 ? 1.2 : 1);
      }
      const score = d + risk * riskW * 170;
      if (score < bestScore) { bestScore = score; best = { x: p.x, y: p.y, d, risk, nearHead: dh < 60 }; }
    }
    return best;
  }

  /* Real siege detection: build the polygon formed by a rival's live trail plus the natural
   * straight return to their own land/exit point. Only if that loop already encloses our capital
   * (not merely a line passing nearby) do we estimate closure time and intercept options. */
  _botCapitalDanger(b) {
    if (!b || !b.alive) return null;
    const ai = b.bot;
    const planning = ai && Number.isFinite(ai.planning) ? ai.planning : 0.55;
    const mySpeed = TUNING.SPEED * (b.overdrive > 0 ? 1.16 : 1);
    let best = null, bestScore = 1e9;
    for (const e of this.players) {
      if (!e.alive || e === b || e.trail.length < 2) continue;
      const n = e.trail.length;
      const exitX = e._hasExit ? e._exitX : e.trail[0].x;
      const exitY = e._hasExit ? e._exitY : e.trail[0].y;
      // Quick bounding-box rejection before constructing the polygon.
      let minX = Math.min(exitX, e.trailMinX, e.x), maxX = Math.max(exitX, e.trailMaxX, e.x);
      let minY = Math.min(exitY, e.trailMinY, e.y), maxY = Math.max(exitY, e.trailMaxY, e.y);
      if (b.capX < minX || b.capX > maxX || b.capY < minY || b.capY > maxY) continue;
      const stride = Math.max(1, Math.ceil(n / 56));
      const poly = [{ x: exitX, y: exitY }];
      let dTrail = hypot(b.capX - exitX, b.capY - exitY);
      for (let i = 0; i < n; i += stride) {
        const p = e.trail[i];
        poly.push(p);
        const d = hypot(b.capX - p.x, b.capY - p.y);
        if (d < dTrail) dTrail = d;
      }
      const last = e.trail[n - 1];
      if (poly[poly.length - 1] !== last) poly.push(last);
      poly.push({ x: e.x, y: e.y });
      const dh = hypot(b.capX - e.x, b.capY - e.y);
      if (dh < dTrail) dTrail = dh;
      if (poly.length < 4 || !pointInPolygon(b.capX, b.capY, poly)) continue;
      // Closure geometry: the attacker can finish by returning to their exit OR to the nearest
      // own-land cell, whichever is closer. Weight the estimate by whether they are actually
      // heading back (direction), loop shape (capital depth), and remaining energy.
      const eSpeed = TUNING.SPEED * (e.overdrive > 0 ? 1.16 : 1) + (e.dashTime > 0 ? TUNING.DASH_IMPULSE * 0.45 : 0);
      let rx = exitX, ry = exitY;
      let dReturn = hypot(exitX - e.x, exitY - e.y);
      const eHome = this._nearestOwnCell(e, e.x, e.y, 30);
      if (eHome && eHome.found && eHome.d < dReturn) { rx = eHome.x; ry = eHome.y; dReturn = eHome.d; }
      let towardHome = 0;
      if (dReturn > 1) {
        const vx = e.vx || 0, vy = e.vy || 0;
        const vm = hypot(vx, vy);
        if (vm > 1) towardHome = (vx * (rx - e.x) + vy * (ry - e.y)) / (vm * dReturn);
      }
      // Heading home yields a shorter estimate; moving away delays closure.
      const etaClose = (dReturn / Math.max(120, eSpeed)) * (1.16 - 0.16 * clamp(towardHome, -1, 1)) + 0.08;
      // Closure probability: returning toward home with the capital well inside is a real siege;
      // a trail drifting away, barely enclosing, or lacking energy to finish is far less likely.
      const span = Math.max(1, hypot(maxX - minX, maxY - minY));
      const depth = clamp(1 - dTrail / span, 0, 1);
      const energyForRun = etaClose * TUNING.CELL_DRAIN;
      const fuelFactor = e.energy > energyForRun * 0.9 ? 1 : clamp(e.energy / Math.max(1, energyForRun), 0, 1);
      const closureProb = clamp(0.46 + 0.32 * towardHome + 0.24 * depth - 0.36 * (1 - fuelFactor) - (e.trailLen > 2600 ? 0.08 : 0), 0, 1);
      if (closureProb < 0.2) continue;
      const intercept = this._botInterceptPoint(b, e);
      const etaIntercept = intercept
        ? (intercept.d / Math.max(120, mySpeed) + 0.10 + (b.trail.length > 0 ? 0.12 : 0.0))
        : 999;
      // Urgency: short closure ETA and deep encirclement first; unlikely loops are less pressing.
      const score = etaClose * 1.35 - depth * 0.35 - closureProb * 0.55 + (1 - planning * 0.5) * 0.1;
      if (score < bestScore) {
        bestScore = score;
        best = { enemy: e, dTrail, etaClose, intercept, etaIntercept, towardExit: towardHome, closureProb, depth };
      }
    }
    return best;
  }

  /* Hold a defensive position on owned land between the capital and the attacker (never outside). */
  _botSetGuard(b, danger) {
    const ai = b.bot;
    if (!ai) return;
    const planning = ai.planning ?? 0.55;
    const e = danger ? danger.enemy : null;
    ai.mode = 'guard'; ai.planActive = false; ai.wps = null; ai.home = null; ai.homeT = 0;
    ai.route = null; ai.cutId = null; ai.guardDefend = true; ai.defendCut = false;
    ai.guardUntil = this.time + (ai.profile === 'guardian' ? 0.62 : 0.45) + planning * 0.35;
    let gx = b.capX, gy = b.capY;
    if (e && e.alive) {
      const dx = e.x - b.capX, dy = e.y - b.capY;
      const d = hypot(dx, dy);
      if (d > 1) {
        const gr = 55 + planning * 55;
        gx = b.capX + dx / d * gr;
        gy = b.capY + dy / d * gr;
      }
    }
    // Move along owned land toward that defensive point (clamped to our own territory).
    let target = this._botOwnAdvance(b, gx, gy);
    if (!target) target = this._botOwnAdvance(b, b.capX, b.capY);
    if (target) { ai.guardX = target.x; ai.guardY = target.y; }
    else { ai.guardX = b.x; ai.guardY = b.y; }
  }

  /* Start the best legal defense for an active capital threat: intercept the attacker trail on a
   * safe point (time-to-intercept vs attacker close ETA), otherwise guard/recover on owned land. */
  _botPrepareCapitalDefense(b, danger) {
    const ai = b.bot;
    if (!ai || !danger) return false;
    const e = danger.enemy;
    const planning = ai.planning ?? 0.55;
    const discipline = ai.discipline ?? 0.55;
    const speed = TUNING.SPEED * (b.overdrive > 0 ? 1.16 : 1);
    const onTrail = b.trail.length > 0;
    const ip = danger.intercept || (e && e.alive && e.trail.length >= 2 ? this._botInterceptPoint(b, e) : null);
    const energyNeed = 7 + discipline * 5;
    const guardCooling = this.time < (ai.guardCoolT || 0);
    const prob = danger.closureProb != null ? danger.closureProb : 0.6;
    if (!onTrail && e && e.alive && e.trail.length >= 2 && ip && b.energy > energyNeed && this.time >= (ai.defendRetryT || 0)) {
      const eta = ip.d / Math.max(120, speed) + 0.03;
      // Tight time margin so only genuinely interceptable sieges are chased (defense is not perfect).
      // A more certain closure (heading home, deep encirclement) buys a slightly wider response window.
      const margin = planning * 0.24 - 0.04 + (prob - 0.5) * 0.10;
      // Evaluate the risk of leaving our land before chasing: other rivals near the route or the
      // capital make a blind intercept suicidal; prefer defensive positioning in that case.
      const rawRisk = (ip.risk || 0) * 0.55 + this._botCutRisk(b, ip.x, ip.y, e.id) * 0.9;
      const perceived = rawRisk * (0.5 + planning * 0.6);
      const maxDefRisk = 0.68 + planning * 0.27;
      if (eta <= danger.etaClose + margin && perceived <= maxDefRisk) {
        ai.mode = 'cut'; ai.cutId = e.id; ai.cutT = 0; ai.planActive = true; ai.wps = null;
        ai.planCellMark = b.cells; ai.planClaimedMark = b.cellsClaimed; ai.planKillsMark = b.kills;
        ai.cutMaxT = Math.min(2.6, eta + 0.55 + planning * 0.45);
        ai.cutBudget = Math.min(3000, b.trailLen + ip.d + 200 + planning * 220 + Math.min(120, b.energy * 1.4));
        ai.cutRange = Math.max(330, ip.d + 140);
        ai.defendCut = true; ai.guardDefend = false;
        ai.route = null; ai.home = null; ai.homeT = 0;
        return true;
      }
    }
    if (onTrail) {
      // Not enough time/room for a clean intercept from an exposed trail: return through the planner.
      if (ai.mode !== 'home') {
        ai.mode = 'home'; ai.planActive = false; ai.wps = null; ai.home = null; ai.homeT = 0;
        ai.route = null; ai.cutId = null; ai.defendCut = false;
      }
      return true;
    }
    // Recently timed-out guard: allow only an actual feasible cut (above), not another idle guard.
    if (guardCooling) return false;
    // Already guarding: keep the existing guard deadline instead of resetting it every check.
    if (ai.mode === 'guard' && ai.guardDefend) return true;
    // Low-probability loops or a long way from closing: keep expanding and re-check next tick
    // instead of parking on guard. Only an imminent, likely closure earns standing defense.
    const guardMin = ai.profile === 'guardian' ? 0.28 : 0.34;
    if (prob < guardMin || danger.etaClose > 2.4 + planning * 0.9) return false;
    this._botSetGuard(b, danger);
    return true;
  }

  /* Distance from a point to the polyline (segments, not just vertices). An optional live tip
   * extends the final recorded point to the player's current head position. */
  _distToTrail(x, y, trail, tip = null) {
    const n = trail ? trail.length : 0;
    if (!n) return 1e9;
    let best = 1e18;
    if (n === 1) {
      const dx = trail[0].x - x, dy = trail[0].y - y;
      best = dx * dx + dy * dy;
    } else {
      for (let i = 0; i < n - 1; i++) {
        const a = trail[i], b = trail[i + 1];
        const d = pointSegDist2(x, y, a.x, a.y, b.x, b.y);
        if (d < best) best = d;
      }
    }
    if (tip) {
      const a = trail[n - 1];
      const d = pointSegDist2(x, y, a.x, a.y, tip.x, tip.y);
      if (d < best) best = d;
    }
    return Math.sqrt(best);
  }

  _nearestOnTrail(x, y, trail, tip = null) {
    const n = trail ? trail.length : 0;
    if (!n) return { x, y, d: 1e9 };
    let best = 1e18, bx = trail[0].x, by = trail[0].y;
    const consider = (ax, ay, cx, cy) => {
      const vx = cx - ax, vy = cy - ay;
      const len2 = vx * vx + vy * vy;
      let t = len2 > 1e-12 ? ((x - ax) * vx + (y - ay) * vy) / len2 : 0;
      if (t < 0) t = 0; else if (t > 1) t = 1;
      const px = ax + vx * t, py = ay + vy * t;
      const dx = px - x, dy = py - y;
      const d = dx * dx + dy * dy;
      if (d < best) { best = d; bx = px; by = py; }
    };
    if (n === 1) consider(trail[0].x, trail[0].y, trail[0].x, trail[0].y);
    else for (let i = 0; i < n - 1; i++) consider(trail[i].x, trail[i].y, trail[i + 1].x, trail[i + 1].y);
    if (tip) consider(trail[n - 1].x, trail[n - 1].y, tip.x, tip.y);
    return { x: bx, y: by, d: Math.sqrt(best) };
  }

  /* Swept segment (ax,ay)->(bx,by) vs a victim's live trail polyline (including tip to head). */
  _segmentHitsTrail(ax, ay, bx, by, trail, tip, dist) {
    const n = trail ? trail.length : 0;
    if (!n) return false;
    const d2 = dist * dist;
    if (n === 1) {
      if (pointSegDist2(trail[0].x, trail[0].y, ax, ay, bx, by) <= d2) return true;
      if (tip) return segSegDist2(ax, ay, bx, by, trail[0].x, trail[0].y, tip.x, tip.y) <= d2;
      return false;
    }
    for (let i = 0; i < n - 1; i++) {
      const a = trail[i], b = trail[i + 1];
      if (segSegDist2(ax, ay, bx, by, a.x, a.y, b.x, b.y) <= d2) return true;
    }
    if (tip) {
      const a = trail[n - 1];
      if (segSegDist2(ax, ay, bx, by, a.x, a.y, tip.x, tip.y) <= d2) return true;
    }
    return false;
  }

  /* Self-collision grace near the head: recent own trail is ignored (SELF_TAIL_EXCLUDE, 115 units
   * by default) so sharp turns and brief backtracking do not self-cut. Scales gently with speed
   * (overdrive/dash sweeps cover more ground per tick) and adds a small cushion while dashing. */
  _selfTailExclude(p, speed = 0, dashing = false) {
    const base = TUNING.SELF_TAIL_EXCLUDE || 115;
    const baseSpeed = TUNING.SPEED * (p && p.overdrive > 0 ? 1.16 : 1);
    const spd = Number.isFinite(speed) && speed > 0 ? speed : baseSpeed;
    const speedScale = clamp(spd / Math.max(1, TUNING.SPEED), 0.85, 1.35);
    return base * speedScale + (dashing ? (TUNING.SELF_TAIL_DASH_BONUS || 0) : 0);
  }

  /* Self-collision check: ignore the most recent stretch of our own trail near the head
   * (`selfTail` units of trail length; defaults to the collision radius when omitted), then test
   * the full swept movement segment against the older exposed trail. Enemy trail cuts never use
   * this grace — they still use the exact CUT_DIST rule. */
  _trailHitFromMove(trail, headX, headY, ax, ay, bx, by, dist, extra = 4, tailMove = null, selfTail = null) {
    const n = trail ? trail.length : 0;
    if (n < 2) return false;
    const sweptLen = tailMove == null ? hypot(bx - ax, by - ay) : tailMove;
    const limit = (selfTail != null ? selfTail : dist) + sweptLen + extra;
    const d2 = dist * dist;
    let path = hypot(headX - trail[n - 1].x, headY - trail[n - 1].y);
    for (let i = n - 1; i >= 1; i--) {
      const A = trail[i - 1], B = trail[i];
      const segLen = hypot(B.x - A.x, B.y - A.y);
      const sB = path, sA = path + segLen;
      if (sA > limit && segLen > 1e-6) {
        let p1x = A.x, p1y = A.y, p2x = B.x, p2y = B.y;
        if (sB < limit) {
          const f = clamp((limit - sB) / segLen, 0, 1);
          p2x = B.x + (A.x - B.x) * f;
          p2y = B.y + (A.y - B.y) * f;
        }
        if (segSegDist2(ax, ay, bx, by, p1x, p1y, p2x, p2y) <= d2) return true;
      }
      path = sA;
    }
    return false;
  }

  /* Distance from a point to a victim's live trail at one instant (recorded segments + tip to head). */
  _pointNearTrailLive(x, y, trail, tipX, tipY, dist) {
    const n = trail ? trail.length : 0;
    if (!n) return false;
    const d2 = dist * dist;
    if (n === 1) return pointSegDist2(x, y, trail[0].x, trail[0].y, tipX, tipY) <= d2;
    for (let i = 0; i < n - 1; i++) {
      const a = trail[i], b = trail[i + 1];
      if (pointSegDist2(x, y, a.x, a.y, b.x, b.y) <= d2) return true;
    }
    const a = trail[n - 1];
    return pointSegDist2(x, y, a.x, a.y, tipX, tipY) <= d2;
  }

  /* Earliest fraction t in [0,1] at which the moving head first enters owned land. */
  _landTime(p0, p1, idx) {
    if (this._ownerAt(p0.x, p0.y) === idx) return 0;
    const dx = p1.x - p0.x, dy = p1.y - p0.y;
    const len = hypot(dx, dy);
    if (len < 1e-6) return Infinity;
    const steps = Math.max(1, Math.ceil(len / 0.5));
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      if (this._ownerAt(p0.x + dx * t, p0.y + dy * t) === idx) return t;
    }
    return Infinity;
  }

  /* Earliest fraction t in [0,1] at which this player's moving head touches its own older exposed trail. */
  _selfCutTime(trail, p0, p1, selfTail = TUNING.SELF_TAIL_EXCLUDE) {
    const hitAt = (t) => {
      const x = p0.x + (p1.x - p0.x) * t, y = p0.y + (p1.y - p0.y) * t;
      return this._trailHitFromMove(trail, x, y, x, y, x, y, TUNING.CUT_DIST, 4, 0, selfTail);
    };
    if (hitAt(0)) return 0;
    const N = 8;
    let lo = 0;
    for (let i = 1; i <= N; i++) {
      const t = i / N;
      if (hitAt(t)) {
        let hi = t;
        for (let j = 0; j < 4; j++) {
          const mid = (lo + hi) / 2;
          if (hitAt(mid)) hi = mid; else lo = mid;
        }
        return hi;
      }
      lo = t;
    }
    return Infinity;
  }

  /* Earliest fraction t in [0,1] at which a moving cutter reaches the victim's live trail. */
  _cutTimeBetween(e0, e1, p0, p1, trail) {
    const hitAt = (t) => {
      const ex = e0.x + (e1.x - e0.x) * t, ey = e0.y + (e1.y - e0.y) * t;
      const px = p0.x + (p1.x - p0.x) * t, py = p0.y + (p1.y - p0.y) * t;
      return this._pointNearTrailLive(ex, ey, trail, px, py, TUNING.CUT_DIST);
    };
    if (hitAt(0)) return 0;
    const N = 8;
    let lo = 0;
    for (let i = 1; i <= N; i++) {
      const t = i / N;
      if (hitAt(t)) {
        let hi = t;
        for (let j = 0; j < 4; j++) {
          const mid = (lo + hi) / 2;
          if (hitAt(mid)) hi = mid; else lo = mid;
        }
        return hi;
      }
      lo = t;
    }
    return Infinity;
  }

  /* Resolve self-cuts, cuts and land returns in true chronological order within this step. */
  _resolveChronological() {
    const alive = this.players.filter((p) => p.alive);
    const active = alive.filter((p) => p.trail.length > 0);
    if (!active.length) return null;
    const prev = new Map();
    for (const p of active) {
      prev.set(p, {
        x: Number.isFinite(p._prevX) ? p._prevX : p.x,
        y: Number.isFinite(p._prevY) ? p._prevY : p.y,
      });
    }
    const events = [];
    for (const p of active) {
      const p0 = prev.get(p), p1 = { x: p.x, y: p.y };
      if (this._ownerAt(p1.x, p1.y) === p.idx) {
        const tl = this._landTime(p0, p1, p.idx);
        if (tl <= 1) events.push({ t: tl, kind: 'claim', p, ord: 0 });
      }
      const selfTail = this._selfTailExclude(p, hypot(p.vx || 0, p.vy || 0), p.dashTime > 0)
        + hypot(p1.x - p0.x, p1.y - p0.y);
      const ts = this._selfCutTime(p.trail, p0, p1, selfTail);
      if (ts <= 1) events.push({ t: ts, kind: 'self', p, ord: 2 });
    }
    for (const e of alive) {
      const e0 = { x: Number.isFinite(e._prevX) ? e._prevX : e.x, y: Number.isFinite(e._prevY) ? e._prevY : e.y };
      const e1 = { x: e.x, y: e.y };
      const eMinX = Math.min(e0.x, e1.x) - TUNING.CUT_DIST, eMaxX = Math.max(e0.x, e1.x) + TUNING.CUT_DIST;
      const eMinY = Math.min(e0.y, e1.y) - TUNING.CUT_DIST, eMaxY = Math.max(e0.y, e1.y) + TUNING.CUT_DIST;
      for (const p of active) {
        if (p === e) continue;
        const p0 = prev.get(p), p1 = { x: p.x, y: p.y };
        const pMinX = Math.min(p.trailMinX, p0.x, p1.x) - TUNING.CUT_DIST;
        const pMaxX = Math.max(p.trailMaxX, p0.x, p1.x) + TUNING.CUT_DIST;
        const pMinY = Math.min(p.trailMinY, p0.y, p1.y) - TUNING.CUT_DIST;
        const pMaxY = Math.max(p.trailMaxY, p0.y, p1.y) + TUNING.CUT_DIST;
        if (pMaxX < eMinX || pMinX > eMaxX || pMaxY < eMinY || pMinY > eMaxY) continue;
        const tc = this._cutTimeBetween(e0, e1, p0, p1, p.trail);
        if (tc <= 1) events.push({ t: tc, kind: 'cut', cutter: e, victim: p, ord: 1 });
      }
    }
    const resolved = new Set(active);
    if (!events.length) return resolved;
    events.sort((a, b) => (a.t - b.t) || (a.ord - b.ord));
    for (const ev of events) {
      if (ev.kind === 'claim') {
        const p = ev.p;
        if (!p.alive || p.trail.length === 0) continue;
        // If an earlier event this step severed the landing land from the capital, the return
        // no longer closes a legal loop on owned land.
        if (this._ownerAt(p.x, p.y) !== p.idx) continue;
        this._claim(p);
        p._claimedThisTick = true;
      } else if (ev.kind === 'self') {
        const p = ev.p;
        if (!p.alive || p.trail.length === 0) continue;
        this._killBySelfCut(p);
      } else {
        const p = ev.victim, e = ev.cutter;
        if (!p.alive || !e.alive || p.trail.length === 0) continue;
        this._killByCut(p, e);
      }
    }
    return resolved;
  }

  _nearestOwnCell(b, x, y, maxRing = 72) {
    const cx = clamp(Math.floor((x + HALF) / CELL), 0, N - 1);
    const cy = clamp(Math.floor((y + HALF) / CELL), 0, N - 1);
    for (let r = 0; r <= maxRing; r++) {
      let best = -1, bd = 1e18;
      for (let dy = -r; dy <= r; dy++) {
        const gy = cy + dy;
        if (gy < 0 || gy >= N) continue;
        const yy = cellY(gy) - y;
        for (let dx = -r; dx <= r; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
          const gx = cx + dx;
          if (gx < 0 || gx >= N) continue;
          const i = gy * N + gx;
          if (this.owner[i] !== b.idx) continue;
          const xx = cellX(gx) - x;
          const d = xx * xx + yy * yy;
          if (d < bd) { bd = d; best = i; }
        }
      }
      if (best >= 0) return { x: cellX(best % N), y: cellY((best / N) | 0), found: true, d: Math.sqrt(bd) };
    }
    return { x: 0, y: 0, found: false, d: 1e9 };
  }

  _botPlanLoop(b, R) {
    const ai = b.bot;
    const planning = ai.planning ?? 0.55;
    const discipline = ai.discipline ?? 0.55;
    const tempo = this._botTempo();
    const early = this._botDefenseCaution();
    const late = this._botLatePhase();
    const style = BOT_STYLES[ai.profile] || BOT_STYLES.imperial;
    // Early game is safer (less enemy greed, more caution); late game is visibly more aggressive.
    const attackTempo = (0.30 + 0.70 * tempo) * (1 - 0.30 * early) * (1 + 0.10 * late);
    const capTempo = clamp(clamp((tempo - 0.30) / 0.70, 0, 1) * (1 + 0.12 * late), 0, 1);
    const buffer = this._botCapitalBuffer(b);
    const weakLen = hypot(buffer.weakX, buffer.weakY);
    const weakX = weakLen > 1e-6 ? buffer.weakX / weakLen : 0;
    const weakY = weakLen > 1e-6 ? buffer.weakY / weakLen : 0;
    // Local openness around the bot: low open fraction means a narrow corridor worth widening.
    let localOwn = 0, localTot = 0;
    for (let dy = -3; dy <= 3; dy++) {
      for (let dx = -3; dx <= 3; dx++) {
        if (dx === 0 && dy === 0) continue;
        localTot++;
        if (this._ownerAt(b.x + dx * CELL * 2, b.y + dy * CELL * 2) === b.idx) localOwn++;
      }
    }
    const localNarrow = localOwn / Math.max(1, localTot) < 0.42;
    // Early loops are deliberately shorter/safer (quick state-building); later loops grow bolder.
    const sizeTempo = 0.86 + 0.14 * tempo;
    const depthMax = ai.reach * sizeTempo * (0.82 + this.rng() * 0.4);
    const widthMax = ai.greed * sizeTempo * (0.82 + this.rng() * 0.4);
    const energyScale = clamp(b.energy / 48, 0.6, 1.2);
    // Stronger flags are greedier about carving enemy land; weaker ones prefer safe neutral ground.
    let sumCells = 0, rivals = 0, leaderIdx = 0, leaderCells = -1, nearCap = Infinity;
    for (const e of this.players) if (e.alive && e !== b) {
      sumCells += e.cells; rivals++;
      if (e.cells > leaderCells) { leaderCells = e.cells; leaderIdx = e.idx; }
      const dc = hypot(e.x - b.capX, e.y - b.capY);
      if (dc < nearCap) nearCap = dc;
    }
    const avgRival = rivals ? sumCells / rivals : b.cells;
    const leaderGap = rivals ? clamp(leaderCells / Math.max(1, avgRival) - 1, 0, 1.5) : 0;
    const capPressure = Number.isFinite(nearCap) ? clamp(1 - (nearCap - 160) / 520, 0, 1) : 0;
    const strength = clamp(0.65 + (b.cells - avgRival) / 2500, 0.35, 1.55);
    const underdog = clamp(1 - b.cells / Math.max(1, avgRival), 0, 1);
    const profileWeight = style.weight;
    // Higher skill/planning makes profitable attacks more accurate instead of blindly aggressive.
    const enemyWeight = profileWeight * (0.62 + ai.aggression * 0.28 + planning * 0.30) * strength * (1 + 0.10 * late);
    const NPTS = 5;
    const PHIS = [Math.PI / 6, Math.PI / 3, Math.PI / 2, (2 * Math.PI) / 3, (5 * Math.PI) / 6];
    let best = null, bestScore = -1e9;
    const baseA = this.rng() * Math.PI * 2;
    const CAND = 12;
    for (let k = 0; k < CAND; k++) {
      const a = baseA + (k / CAND) * Math.PI * 2;
      const dirX = Math.cos(a), dirY = Math.sin(a);
      const perpX = -dirY, perpY = dirX;
      // Distance from the bot to the edge of its own land along this direction.
      let bd = 0;
      for (let s = 0; s <= 560; s += 20) {
        const px = b.x + dirX * s, py = b.y + dirY * s;
        if (this._ownerAt(px, py) !== b.idx) { bd = s; break; }
        bd = s;
      }
      if (bd >= 560) bd = 90;
      const D = depthMax * energyScale * (0.82 + this.rng() * 0.3);
      const W = widthMax * energyScale * (0.82 + this.rng() * 0.3);
      const side = k % 2 === 0 ? 1 : -1;
      // A rounded arc (half-ellipse sweep) instead of a sharp triangle: bots paint curved shapes.
      const arcPoint = (phi, rho = 1) => {
        const fwd = bd + D * Math.sin(phi) * 0.92 * rho;
        const lat = W * (1 - Math.cos(phi)) * 0.5 * rho * side;
        return { x: b.x + dirX * fwd + perpX * lat, y: b.y + dirY * fwd + perpY * lat };
      };
      const wps = [];
      let ok = true;
      const edgePad = 44 + planning * 18 + (1 - tempo) * 14;
      for (let i = 1; i <= NPTS; i++) {
        const wp = arcPoint(i * Math.PI / NPTS);
        if (hypot(wp.x, wp.y) > R - edgePad || Math.abs(wp.x) > HALF - 26 || Math.abs(wp.y) > HALF - 26) { ok = false; break; }
        wps.push(wp);
      }
      if (!ok) continue;
      // Estimated outbound trail length: used to reserve enough energy/time for a planned return.
      let pathLen = hypot(wps[0].x - b.x, wps[0].y - b.y);
      for (let wi = 1; wi < wps.length; wi++) pathLen += hypot(wps[wi].x - wps[wi - 1].x, wps[wi].y - wps[wi - 1].y);
      const energyNeed = 12 + pathLen * (TUNING.CELL_DRAIN / TUNING.SPEED) + (1 - tempo) * 3 + discipline * 7;
      if (b.energy < energyNeed) continue;
      const M = arcPoint(Math.PI / 2), E = wps[wps.length - 1];
      const insideArc = (px, py) => {
        const rx = px - b.x, ry = py - b.y;
        const fwd = rx * dirX + ry * dirY;
        const lat = (rx * perpX + ry * perpY) * side;
        if (lat < -4 || lat > W * 1.02 || fwd < bd - 18) return false;
        const t = clamp(lat / Math.max(1, W), 0, 1);
        const phi = Math.acos(1 - 2 * t);
        return fwd <= bd + D * 0.92 * Math.sin(phi) + 16;
      };
      let neutral = 0, own = 0, enemy = 0, enemyScore = 0, outside = 0;
      for (let ri = 0; ri < 3; ri++) {
        const rho = (ri + 1) / 3;
        for (const phi of PHIS) {
          const px = arcPoint(phi, rho);
          if (hypot(px.x, px.y) > R - 26) { outside++; continue; }
          const ow = this._ownerAt(px.x, px.y);
          if (ow === b.idx) own++;
          else if (ow > 0) {
            enemy++;
            const evictim = this.players[ow - 1];
            let w = enemyWeight * (1 + Math.min(0.35, ((evictim ? evictim.cells : 0) / 6000) * (0.5 + ai.aggression)));
            if (ai.targetBias && ai.targetBias[ow]) w *= ai.targetBias[ow];
            if (evictim) {
              const ratio = (evictim.cells + 1) / (b.cells + 1);
              const busy = evictim.trail.length > 0;
              const weak = evictim.energy < 48;
              // Safe, valuable targets: weaker neighbours when the opportunity is good; caution
              // against overextending into much bigger flags unless they are visibly busy/exposed.
              if (ratio < 0.72) w *= 1 + 0.12 * planning + 0.10 * tempo;
              else if (ratio > 1.35) w *= (busy || weak) ? 0.94 : 1 - Math.min(0.20, 0.10 * discipline + 0.05);
              if (busy && evictim.energy < 42) w *= 1 + 0.08 + 0.10 * planning;
              if (busy && (ai.profile === 'opportunist' || ai.profile === 'trickster')) w *= 1.12 + 0.08 * planning;
              // Small flags can recover through real openings (a busy/exposed or weak rival),
              // never through suicidal frontal pushes against a fortified giant.
              if (underdog > 0.2 && (busy || weak)) w *= 1 + 0.10 + underdog * (0.12 + 0.08 * planning);
              // Natural, opportunity-gated pressure on a clearly leading flag: each bot decides
              // independently; a dug-in leader is much less attractive than an exposed one.
              if (ow === leaderIdx && leaderGap > 0.08) {
                const exposed = busy || evictim.energy < 55;
                const lp = (0.12 + ai.aggression * 0.18 + planning * 0.12) * clamp(leaderGap, 0, 1.2)
                  * (0.35 + 0.65 * tempo) * (exposed ? 1.25 : 0.55);
                w *= 1 + Math.min(0.36, lp);
              }
              if (ai.profile === 'opportunist' && (ow === leaderIdx || busy || weak)) w *= 1.14;
              if (ai.profile === 'strategist' && evictim.cells > b.cells * 1.15) w *= 1.05;
            }
            if (b._grudgeT > this.time && ow === b._grudgeIdx) w *= 1.30;
            enemyScore += w;
          } else neutral++;
        }
      }
      const gain = neutral + enemyScore * attackTempo;
      if (gain < 4) continue;
      // Preflight risk: roaming rival heads/trails close to the planned loop path.
      let risk = 0;
      const riskR = 115 + planning * 55;
      const scanMax = hypot(D, W) + riskR + 140;
      for (const e of this.players) {
        if (!e.alive || e === b) continue;
        const ex = e.x + (e.vx || 0) * 0.24, ey = e.y + (e.vy || 0) * 0.24;
        if (Math.abs(ex - b.x) > scanMax || Math.abs(ey - b.y) > scanMax) continue;
        const rr = riskR + (e.trail.length > 0 ? 45 : 0) + (e.dashTime > 0 ? 25 : 0);
        let minD = hypot(ex - b.x, ey - b.y);
        for (let wi = 0; wi < wps.length; wi++) {
          const d = hypot(ex - wps[wi].x, ey - wps[wi].y);
          if (d < minD) minD = d;
        }
        if (minD < rr) risk += (1 - minD / rr) * (e.trail.length > 0 ? 1 : 0.5) * (e.dashTime > 0 ? 1.25 : 1);
      }
      // Rival exposed trails crossing the planned area: more careful (and early-phase) bots steer
      // clear of accidental mass cuts; hunters still engage deliberately through the hunt planner.
      let trailRisk = 0;
      for (const e of this.players) {
        if (!e.alive || e === b || e.trail.length < 4) continue;
        const rr = riskR * 0.85 + (e.trailLen > 160 ? 20 : 0);
        for (let wi = 0; wi < wps.length && trailRisk < 1.6; wi++) {
          const px = wps[wi].x, py = wps[wi].y;
          if (px < e.trailMinX - rr || px > e.trailMaxX + rr || py < e.trailMinY - rr || py > e.trailMaxY + rr) continue;
          const d = this._distToTrail(px, py, e.trail, e);
          if (d < rr) trailRisk += (1 - d / rr) * (e.trailLen > 140 ? 1 : 0.6);
        }
        for (let wi = 1; wi < wps.length && trailRisk < 1.6; wi++) {
          const px = (wps[wi - 1].x + wps[wi].x) * 0.5, py = (wps[wi - 1].y + wps[wi].y) * 0.5;
          if (px < e.trailMinX - rr || px > e.trailMaxX + rr || py < e.trailMinY - rr || py > e.trailMaxY + rr) continue;
          const d = this._distToTrail(px, py, e.trail, e);
          if (d < rr) trailRisk += (1 - d / rr) * 0.55;
        }
      }
      const totalRisk = risk + trailRisk * (1.15 - 0.45 * tempo);
      const riskPenalty = totalRisk * (0.45 + planning * 0.55) * (0.8 + discipline * 0.8) * (1.05 + (1 - tempo) * 0.45 + early * 0.78);
      // Strategic value: enclosing a rival capital can topple the whole country, and carving
      // into enemy land can sever large regions from their capital (supply collapse).
      let capitalBonus = 0, capRisk = 0;
      const capCaution = clamp(Math.max(1 - capTempo / 0.65, early * 0.8), 0, 1);
      for (const e of this.players) {
        if (!e.alive || e === b) continue;
        if (!insideArc(e.capX, e.capY)) continue;
        if (capCaution > 0) capRisk = Math.max(capRisk, capCaution * (1.4 + planning * 1.2 + discipline * 0.6));
        let cb = (3.8 + planning * 4.2 + ai.aggression * 3.2) * (0.15 + 0.85 * capTempo) * style.cap * (1 + 0.30 * late);
        cb += Math.min(4.2, (e.cells || 0) / 900) * (0.3 + 0.7 * tempo);
        const ratio = (b.cells + 1) / ((e.cells || 0) + 1);
        if (ratio < 0.72) cb *= 0.55 + 0.45 * ratio;
        else if (ratio > 1.25) cb *= 1.12;
        if (e.energy < 32) cb *= 1.12;
        if (e.trail.length > 0) cb *= 1.05; // busy expanding/returning: capital is more exposed
        if (cb > capitalBonus) capitalBonus = cb;
      }
      // Reclaim important lost cells (near our capital / choke area) when the opportunity is safe.
      let reclaimBonus = 0;
      if (b._lostSpots && b._lostSpots.length) {
        for (let si = 0; si < b._lostSpots.length; si++) {
          const s = b._lostSpots[si];
          const age = this.time - s.t;
          if (age > 82 || this._ownerAt(s.x, s.y) === b.idx) continue;
          if (!insideArc(s.x, s.y)) continue;
          const rb = (0.9 + planning * 1.2 + discipline * 0.5) * style.reclaim * (1 - clamp(age / 95, 0, 1) * 0.45);
          if (rb > reclaimBonus) reclaimBonus = rb;
        }
      }
      // Balanced defense around the capital: favor loops that widen the weakest exposed sides,
      // widen narrow corridors near the bot, and stay compact instead of drifting far away.
      let sumX = 0, sumY = 0;
      for (let wi = 0; wi < wps.length; wi++) { sumX += wps[wi].x; sumY += wps[wi].y; }
      const cenX = sumX / wps.length, cenY = sumY / wps.length;
      const capDist = hypot(cenX - b.capX, cenY - b.capY);
      let defenseBonus = 0;
      if (weakLen > 1e-6) {
        const cdx = cenX - b.capX, cdy = cenY - b.capY, cd = capDist || 1;
        const align = (cdx * weakX + cdy * weakY) / cd;
        if (align > 0) defenseBonus += align * (0.7 + planning * 1.1 + discipline * 0.5) * (0.55 + 0.45 * early);
      }
      if (localNarrow) defenseBonus += (1.2 + planning * 1.0 + discipline * 0.5) * clamp(1 - pathLen / 950, 0, 1);
      // When rivals are close to our capital, prefer compact defensive expansion over drifting.
      if (capPressure > 0.05) defenseBonus += capPressure * (0.8 + planning * 0.8) * clamp(1 - capDist / 680, 0, 1);
      const compactPenalty = capDist * (0.002 + planning * 0.0012) * (1 + early * 0.9 + capPressure * 1.2);
      // A loop whose interior is mostly enemy cells is slicing a narrow enemy strip/corridor —
      // exactly the kind of cut that severs a large region from the rival capital.
      const corridorCut = enemy >= 2 && enemy >= own * (ai.profile === 'strategist' ? 1.15 : 1.35);
      const corridorBonus = corridorCut
        ? (0.9 + planning * 1.5 + ai.aggression * 1.1) * (0.25 + 0.75 * tempo) * style.corridor * (1 + 0.20 * late) : 0;
      // Persona-specific strategic preferences (behaviour flavour only; rules stay identical).
      let personaBonus = 0;
      if (ai.profile === 'imperial') {
        personaBonus += neutral * 0.13 + Math.max(0, 1 - capDist / 560) * (0.5 + 0.5 * planning);
      } else if (ai.profile === 'guardian') {
        personaBonus += defenseBonus * 0.42 + reclaimBonus * 0.32 + Math.max(0, 1 - capDist / 420) * (0.8 + 0.7 * planning);
      } else if (ai.profile === 'trickster') {
        if (enemy > 0 && capDist < 480) personaBonus += 1.3 + planning * 1.1 + 0.5 * late;
        personaBonus += Math.max(0, 1 - capDist / 380) * 0.55;
      } else if (ai.profile === 'strategist') {
        if (enemy >= 2 && enemy >= own * 1.15) personaBonus += 0.9 + planning * 1.3 + 0.7 * late;
        if (capitalBonus > 0) personaBonus += 0.8 + planning * 0.7;
      } else if (ai.profile === 'hunter') {
        if (enemy > 0) personaBonus += Math.min(2.0, enemy * 0.14 + ai.aggression * 0.6);
      } else if (ai.profile === 'opportunist') {
        if (enemy > 0) personaBonus += Math.min(1.8, enemy * 0.10 + planning * 0.7);
      }
      // Small flags get a modest comeback incentive when valuable neutral/reclaim ground is nearby.
      if (underdog > 0.25) personaBonus += (reclaimBonus > 0 ? 0.5 : 0) + neutral * 0.03 * underdog;
      const supplyBonus = (enemy * (0.10 + ai.aggression * 0.18 + planning * 0.14) + capitalBonus + corridorBonus) * attackTempo;
      let score = gain + supplyBonus + defenseBonus + reclaimBonus + personaBonus - own * 0.55 - outside * 6 + (D * 0.8 + W * 0.5) * 0.012 - riskPenalty - capRisk - compactPenalty;
      if (enemy > neutral && b.energy < 44 + discipline * 10) score -= 3 + (1 - tempo) * 3;
      // Never throw a bot's life away for a tiny gain through heavy risk.
      if (totalRisk > 0.72 && gain < 9) score -= (totalRisk - 0.72) * 16;
      // Mild preference for loops nearer the middle (land on the rim gets eroded).
      score -= (hypot(b.x, b.y) + hypot(M.x, M.y) + hypot(E.x, E.y)) / (R * 14);
      if (score > bestScore) { bestScore = score; best = { wps, D, W, gain, pathLen }; }
    }
    if (!best) return null;
    // Pre-plan the return envelope: when the trail exceeds the planned loop (+small detour
    // allowance) the bot immediately heads home through the route planner instead of wandering.
    // Tricksters favour quick bait loops; imperial bots commit a little longer; guardians stay tighter.
    const budgetStyle = ai.profile === 'trickster' ? 0.9 : ai.profile === 'guardian' ? 0.95 : ai.profile === 'imperial' ? 1.05 : 1;
    const safeTrailLen = Math.min(3000, (best.pathLen * (1.06 + planning * 0.08) + 45 + (1 - tempo) * 25) * budgetStyle);
    const maxTrailT = Math.min(12, (best.pathLen / TUNING.SPEED * (1.35 + planning * 0.18) + 1.0 + (1 - tempo) * 0.5) * budgetStyle);
    return { wps: best.wps, budget: safeTrailLen, maxTrailT, pathLen: best.pathLen, safeTrailLen };
  }

  /* Any rival's live exposed trail close to our capital is a real siege/supply threat. */
  _botCapitalThreat(b) {
    const planning = b.bot && Number.isFinite(b.bot.planning) ? b.bot.planning : 0.55;
    const radius = TUNING.CAPITAL_SIEGE_R + 20 + planning * 35;
    let best = null, bestD = radius + 1;
    for (const e of this.players) {
      if (!e.alive || e === b || e.trail.length < 2) continue;
      if (b.capX < e.trailMinX - radius || b.capX > e.trailMaxX + radius ||
        b.capY < e.trailMinY - radius || b.capY > e.trailMaxY + radius) continue;
      const d = this._distToTrail(b.capX, b.capY, e.trail, e);
      if (d <= radius && d < bestD) { bestD = d; best = e; }
    }
    return best;
  }

  /* Raw risk (0..+) of an attack path from the bot to (tx,ty): other rivals close to the
   * corridor or about to dash through it. Caller scales it by the bot's planning accuracy. */
  _botCutRisk(b, tx, ty, ignoreId) {
    const sx = tx - b.x, sy = ty - b.y;
    const sl2 = sx * sx + sy * sy || 1;
    let risk = 0;
    for (const q of this.players) {
      if (!q.alive || q === b || q.id === ignoreId) continue;
      const qx = q.x + (q.vx || 0) * 0.24, qy = q.y + (q.vy || 0) * 0.24;
      let t = ((qx - b.x) * sx + (qy - b.y) * sy) / sl2;
      if (t < 0) t = 0; else if (t > 1) t = 1;
      const dx = qx - (b.x + sx * t), dy = qy - (b.y + sy * t);
      const d = hypot(dx, dy);
      const rr = 105 + (q.trail.length > 0 ? 42 : 0) + (q.dashTime > 0 ? 22 : 0);
      if (d < rr) risk += (1 - d / rr) * (q.trail.length > 0 ? 1 : 0.45) * (q.dashTime > 0 ? 1.2 : 1);
    }
    return risk;
  }

  _botThink(b, R) {
    const ai = b.bot;
    const onLand = this._ownerAt(b.x, b.y) === b.idx;
    const planning = ai.planning ?? 0.55;
    const discipline = ai.discipline ?? 0.55;
    const tempo = this._botTempo();
    const early = this._botDefenseCaution();
    const late = this._botLatePhase();
    const style = BOT_STYLES[ai.profile] || BOT_STYLES.imperial;

    // 1. Meteor dodge target.
    ai.dodge = null;
    for (const m of this.meteors) {
      if (m.hit) continue;
      const dd = hypot(m.x - b.x, m.y - b.y);
      if (dd < m.r + 48 && m.timer < 2.5) {
        const ux = dd > 1 ? (b.x - m.x) / dd : 1, uy = dd > 1 ? (b.y - m.y) / dd : 0;
        ai.dodge = { x: b.x + ux * 230, y: b.y + uy * 230 };
        break;
      }
    }

    // 2. Shield planning.
    ai.wantShield = false;
    ai.shieldReason = null;
    const cost = this._shieldCost();
    if (b.shield <= 0 && b.aegis <= 0 && b.shieldCd <= 0 && b.energy >= cost + 2) {
      let reason = null;
      if (ai.dodge && this.rng() < ai.shieldSkill * 0.92) reason = 'meteor';
      // Shields no longer block trail cuts; bots only spend energy on shields for meteor protection.
      if (reason && b.energy >= cost + 8) {
        ai.wantShield = true; ai.shieldReason = reason;
      }
    }

    // 3. No trail: pick a plan. While an expansion is already on its way, keep it.
    if (b.trail.length === 0) {
      if (ai.planActive && ai.mode === 'expand') return;
      if (ai.planActive && ai.mode === 'cut') {
        const e = this.players.find((p) => p.id === ai.cutId);
        const cutMax = ai.cutMaxT || (1.0 + planning * 1.2);
        const minCutEnergy = ai.defendCut ? 4 : 14;
        if (e && e.alive && e.trail.length >= 2 && ai.cutT < cutMax && !ai.dodge && b.energy > minCutEnergy) return;
        if (ai.defendCut) ai.defendRetryT = this.time + 0.65;
        ai.planActive = false; ai.mode = 'land'; ai.wps = null; ai.cutId = null; ai.defendCut = false;
      }
      if (!onLand) { ai.mode = 'home'; ai.planActive = false; return; }
      if (this.time < TUNING.BOT_GRACE) { ai.mode = 'rest'; ai.planActive = false; ai.home = null; ai.homeT = 0; return; }
      // Assess capital danger before leaving land or lingering: active siege trail near home.
      if (ai.mode === 'guard' && ai.guardDefend && this.time >= (ai.guardUntil || 0)) {
        ai.mode = 'rest'; ai.guardDefend = false; ai.thinkT = 0;
        ai.guardCoolT = this.time + 1.6 + planning * 0.8;
      }
      if (this.time >= (ai.guardCoolT || 0)) {
        const capDanger = this._botCapitalDanger(b);
        if (capDanger && this._botPrepareCapitalDefense(b, capDanger)) return;
      }
      if (this.time < ai.cautionUntil) { ai.mode = 'rest'; ai.planActive = false; ai.wps = null; return; }
      // Just closed a loop: pause briefly on our own land so the next trail starts from a calm,
      // clear heading instead of curling straight back over itself after the claim.
      if (this.time < ai.postLandUntil) { ai.mode = 'rest'; ai.planActive = false; ai.wps = null; return; }
      // Rally back over owned land toward the capital when we drifted too far away; this keeps a
      // balanced defensive blob around the capital and shortens the return lane if attacked.
      const distCap = hypot(b.x - b.capX, b.y - b.capY);
      let nearCap = Infinity;
      for (const q of this.players) {
        if (!q.alive || q === b) continue;
        const dq = hypot(q.x - b.capX, q.y - b.capY);
        if (dq < nearCap) nearCap = dq;
      }
      const enemyPressure = Number.isFinite(nearCap) ? clamp(1 - (nearCap - 160) / 520, 0, 1) : 0;
      const stageR = (700 + planning * 220 + Math.sqrt(Math.max(1, b.cells)) * 36) * (1 - 0.10 * early) * (1 - 0.08 * enemyPressure);
      if (distCap > stageR) {
        const tx = b.capX + (b.x - b.capX) / distCap * stageR * 0.88;
        const ty = b.capY + (b.y - b.capY) / distCap * stageR * 0.88;
        const adv = this._botOwnAdvance(b, tx, ty);
        if (adv) {
          ai.mode = 'guard'; ai.guardX = adv.x; ai.guardY = adv.y; ai.guardDefend = false; ai.defendCut = false;
          ai.planActive = false; ai.wps = null; ai.home = null; ai.homeT = 0; ai.cutId = null;
          return;
        }
      }
      // A rival near our land: only the first notice gets a short bounded pause. After that the bot
      // always steps to a fresh owned staging cell on another heading instead of waiting in a loop.
      const lurkR = ai.profile === 'guardian' ? 150 : ai.profile === 'trickster' ? 62 : 90;
      if (this.time >= (ai.lurkHoldT || 0)) {
        let lurker = null, lurkD = 1e9;
        for (const e of this.players) {
          if (!e.alive || e === b) continue;
          const d = hypot(e.x - b.x, e.y - b.y);
          if (d < lurkR && d < lurkD) { lurkD = d; lurker = e; }
        }
        if (lurker) {
          const fresh = !ai.lurkSeen || this.time - (ai.lurkSeenT || 0) > 7;
          ai.lurkSeen = true; ai.lurkSeenT = this.time;
          if (fresh && (!ai.lurkUntil || this.time > ai.lurkUntil + 0.25)) {
            ai.lurkUntil = this.time + 0.35 + planning * 0.25;
          }
          if (this.time < ai.lurkUntil) {
            ai.mode = 'rest'; ai.planActive = false; ai.home = null; ai.homeT = 0; return;
          }
          ai.lurkUntil = 0;
          ai.lurkHoldT = this.time + 1.1 + planning * 0.45;
          const rp = this._botRepositionPoint(b, lurker, true);
          if (rp) {
            ai.mode = 'guard'; ai.guardX = rp.x; ai.guardY = rp.y; ai.guardDefend = false; ai.defendCut = false;
            ai.planActive = false; ai.wps = null; ai.home = null; ai.homeT = 0; ai.cutId = null; ai.thinkT = 0;
            return;
          }
          // No alternate staging cell exists: keep moving/expanding on a fresh plan instead of waiting.
        } else {
          ai.lurkUntil = 0; ai.lurkSeen = false;
        }
      }
      // Repeated failed plans trigger a fresh staging position instead of retrying the same pocket.
      if (ai.needReposition) {
        ai.needReposition = false;
        const rp = this._botRepositionPoint(b, null, true);
        if (rp) {
          ai.mode = 'guard'; ai.guardX = rp.x; ai.guardY = rp.y; ai.guardDefend = false; ai.defendCut = false;
          ai.planActive = false; ai.wps = null; ai.home = null; ai.homeT = 0; ai.cutId = null;
          ai.lurkHoldT = this.time + 1.2;
          return;
        }
      }
      // Too drained to draw safely: recover energy on home land before planning again. Early game
      // keeps a larger emergency reserve so short mistakes do not snowball into elimination.
      const restEnergy = 24 + planning * 6 + (1 - tempo) * 6 + early * 4;
      if (b.energy < restEnergy) { ai.mode = 'rest'; ai.planActive = false; ai.home = null; ai.homeT = 0; return; }

      // Hunt a rival's exposed trail when a real opportunity exists; frequency ramps naturally
      // from rare early openings to full late-game pressure.
      const huntTempo = 0.05 + 0.95 * clamp((tempo - 0.28) / 0.72, 0, 1);
      const huntChance = (0.16 + ai.aggression * 0.42 + style.hunt)
        * huntTempo * (1 + 0.35 * late);
      if (this.time >= ai.nextHuntT && b.energy > restEnergy + 6) {
        // Early game stays calm, except for a genuine opening: an exposed, low-energy rival trail
        // right beside our land while its owner is far enough away that they cannot cut us first.
        let earlyOpening = 0;
        if (early > 0.15) {
          for (const e of this.players) {
            if (!e.alive || e === b || e.trail.length < 4 || e.trailLen < 72) continue;
            if (hypot(e.x - b.x, e.y - b.y) < 85) continue;
            if (e.energy > 96) continue;
            const dtr = this._distToTrail(b.x, b.y, e.trail, e);
            if (dtr > 60 && dtr < 130 + planning * 45) { earlyOpening = 0.45 + ai.aggression * 0.3; break; }
          }
        }
        if (this.rng() < Math.max(huntChance, earlyOpening)) {
        let leaderCells = -1, sumCells = 0, rivals = 0;
        for (const q of this.players) if (q.alive && q !== b) {
          leaderCells = Math.max(leaderCells, q.cells || 0);
          sumCells += q.cells || 0; rivals++;
        }
        const avgRival = rivals ? sumCells / rivals : b.cells;
        const leaderGap = leaderCells > 0 ? clamp(leaderCells / Math.max(1, avgRival) - 1, 0, 1.5) : 0;
        const underdog = clamp(1 - b.cells / Math.max(1, avgRival), 0, 1);
        const cutRange = (165 + ai.reach * 0.55 + planning * 75) * (0.82 + 0.18 * tempo)
          * (ai.profile === 'hunter' ? 1.12 : ai.profile === 'guardian' ? 0.92 : 1);
        // Risk tolerance: calm early, rising mid-game, boldest in the final minutes; persona-scaled.
        const maxRisk = (0.52 + 0.17 * tempo - 0.10 * early + 0.10 * late) * style.risk;
        let target = null, bestS = 1e9;
        for (const e of this.players) {
          if (!e.alive || e === b || e.trail.length < 3 || e.trailLen < 42) continue;
          const dd = hypot(e.x - b.x, e.y - b.y);
          if (dd > cutRange + 70) continue;
          const ip = this._botInterceptPoint(b, e);
          if (!ip || ip.d > cutRange * 1.12) continue;
          const ntDist = ip.d;
          const pathEst = Math.max(ntDist, dd * 0.75);
          const energyNeed = 22 + pathEst * 2 * (TUNING.CELL_DRAIN / TUNING.SPEED) * 1.35 + discipline * 10 + 6 + early * 5;
          if (b.energy < energyNeed) continue;
          const enemyBusy = e.trailLen > 140 || e.energy < 58;
          let score = dd * 0.55 + ntDist * 0.5 - Math.min(130, e.trailLen * 0.1) - (ip.nearHead ? 8 : 0);
          // Each bot has its own target preferences: no shared fixation on the human or one rival.
          if (ai.targetBias && ai.targetBias[e.idx]) score -= (ai.targetBias[e.idx] - 1) * 26;
          score -= (e.cells > b.cells * 1.25 && !enemyBusy ? 24 : 0) + (e.cells < b.cells * 0.6 ? 42 + planning * 14 : 0);
          // Persona hunting tendencies (same cut rules for everyone; only target choice differs).
          if (ai.profile === 'hunter') score -= 38 + planning * 12;
          else if (ai.profile === 'opportunist') {
            score -= 12 + planning * 8;
            if (enemyBusy) score -= 14 + planning * 6; // exploit busy or drained rivals
          } else if (ai.profile === 'imperial') score += 14;
          else if (ai.profile === 'guardian') {
            const dGuard = this._distToTrail(b.capX, b.capY, e.trail, e);
            if (dGuard < 420) score -= 26 + planning * 10; else score += 24;
          } else if (ai.profile === 'trickster') {
            if (e.trailLen > 0) score -= 10;
            const dB = this._distToTrail(b.capX, b.capY, e.trail, e);
            if (dB < 380) score -= 20 + planning * 12; // turn a baiting rival's line into a counter-cut
          } else if (ai.profile === 'strategist') {
            if (e.trailLen > 180) score -= 10 + planning * 8;
            if (leaderCells > 0 && e.cells >= leaderCells * 0.8) score -= 8;
          }
          if (b._grudgeT > this.time && e.idx === b._grudgeIdx) score -= 85;
          // Opportunity-gated leader pressure (independent per bot; never a fixed coalition):
          // strike a leader who is expanding/exposed or low on energy, not a dug-in fortress.
          if (e.cells >= leaderCells && leaderGap > 0.08) {
            score -= (6 + ai.aggression * 8 + planning * 6) * clamp(leaderGap, 0, 1.2)
              * (0.30 + 0.70 * tempo) * (enemyBusy ? 1.35 : 0.65);
          }
          // Exploit a rival's mistake: long exposed trail, low energy, or a trail near our capital.
          const exposure = clamp(e.trailLen / 420, 0, 1) * clamp(1 - e.energy / 110, 0, 1);
          score -= exposure * (32 + planning * 38);
          if (e.energy < 28) score -= 10 + planning * 14;
          if (hypot(e.capX - b.x, e.capY - b.y) < cutRange * 1.25) score -= 12 + planning * 18;
          const nearOwnCap = this._distToTrail(b.capX, b.capY, e.trail, e) < TUNING.CAPITAL_SIEGE_R + 60;
          if (nearOwnCap) score -= 50 + planning * 22;
          // Smaller flags can climb back by punishing a real opening (busy/exposed rival), not by
          // suicidal pushes against healthy giants.
          if (underdog > 0.18 && enemyBusy) score -= 8 + underdog * 16 + planning * 6;
          if (ai.profile === 'strategist' && late > 0) score -= late * 6;
          // Evaluate risk before attacking; lower-skill bots underestimate it (human-like error).
          const rawRisk = (ip.risk || 0) * 0.55 + this._botCutRisk(b, ip.x, ip.y, e.id) * 0.9;
          const perceived = rawRisk * (0.5 + planning * 0.6);
          if (perceived > maxRisk) continue;
          score += perceived * (70 + discipline * 45);
          if (score < bestS) { bestS = score; target = e; }
        }
        if (target) {
          ai.mode = 'cut'; ai.cutId = target.id; ai.cutT = 0; ai.planActive = true; ai.wps = null;
          ai.planCellMark = b.cells; ai.planClaimedMark = b.cellsClaimed; ai.planKillsMark = b.kills;
          ai.cutMaxT = (1.0 + planning * 1.2 + (1 - tempo) * 0.15) * (ai.profile === 'trickster' ? 0.86 : 1);
          ai.cutBudget = Math.min(2000, 300 + planning * 520 + Math.min(160, b.energy * 2.8) + (ai.profile === 'hunter' ? 120 : 0));
          ai.cutRange = cutRange;
          ai.defendCut = false;
          ai.nextHuntT = this.time + (ai.profile === 'hunter' ? 1.8 : ai.profile === 'trickster' ? 2.0 : 2.4)
            + this.rng() * 2.2 + (1 - tempo) * 5.0 - late * 0.9;
          return;
        }
        ai.nextHuntT = this.time + 0.65 + (1 - tempo) * 2.2;
        }
      }

      const plan = this._botPlanLoop(b, R);
      if (plan) {
        ai.mode = 'expand'; ai.wps = plan.wps; ai.wp = 0; ai.planActive = true;
        ai.trailBudget = plan.budget; ai.maxTrailT = plan.maxTrailT;
        ai.planLen = plan.pathLen; ai.safeTrailLen = plan.safeTrailLen; ai.cutId = null;
        ai.planCellMark = b.cells; ai.planClaimedMark = b.cellsClaimed; ai.planKillsMark = b.kills;
        ai.defendCut = false; ai.guardDefend = false;
      } else {
        // No safe expansion pocket found: recover briefly, then re-evaluate from a fresh angle.
        ai.mode = 'rest'; ai.planActive = false; ai.home = null; ai.homeT = 0;
        ai.thinkT = Math.min(ai.thinkT, 0.22);
        ai.lurkHoldT = Math.max(ai.lurkHoldT || 0, this.time + 0.6);
      }
    }
  }

  /* Simulate the real steering arc at the current/dash speed against the bot's own exposed trail.
   * New trail points are recorded along the simulated arc, so tight U-turns cannot pass by predicting
   * safe while the trail they are drawing catches up with them. Clear only if the whole horizon is safe. */
  _botArcClear(b, ux, uy, useDash, horizon, margin = 1) {
    const maxSpeed = TUNING.SPEED * (b.overdrive > 0 ? 1.16 : 1);
    const sub = 1 / 60;
    const target = Math.atan2(uy, ux);
    let x = b.x, y = b.y;
    let ang = useDash ? target : b.angle;
    let dashT = useDash ? TUNING.DASH_TIME : (b.dashTime || 0);
    const trail = b.trail.slice();
    let last = trail.length ? trail[trail.length - 1] : null;
    let traveled = 0;
    for (let step = 0; step < 80 && traveled < horizon; step++) {
      if (step > 0) dashT = Math.max(0, dashT - sub);
      let da = target - ang;
      while (da > Math.PI) da -= Math.PI * 2;
      while (da < -Math.PI) da += Math.PI * 2;
      const turnK = 1 - Math.exp(-TUNING.TURN_SMOOTH * sub);
      const maxTurn = TUNING.STEER * sub * (dashT > 0 ? 0.65 : 1);
      ang += clamp(da * turnK, -maxTurn, maxTurn);
      const boost = dashT > 0 ? TUNING.DASH_IMPULSE * (dashT / TUNING.DASH_TIME) : 0;
      const speed = maxSpeed + boost;
      const nx = x + Math.cos(ang) * speed * sub;
      const ny = y + Math.sin(ang) * speed * sub;
      // Match the real self-collision rule: ignore our most recent 115-unit trail stretch (speed and
      // dash aware) plus this step's travel, keep the radial threshold 1px stricter than the real
      // 17px rule, and keep the same 1px margin on the tail exclusion (selfTail + step + 4 - margin).
      const stepLen = hypot(nx - x, ny - y);
      const selfTail = this._selfTailExclude(b, speed, dashT > 0);
      if (this._trailHitFromMove(trail, x, y, x, y, nx, ny, TUNING.CUT_DIST + margin, 4 - margin, stepLen, selfTail)) {
        return { dist: traveled, clear: false, landed: false };
      }
      traveled += stepLen;
      x = nx; y = ny;
      // Returning to owned land closes and clears the trail; nothing after that can self-cut.
      if (this._ownerAt(x, y) === b.idx) return { dist: traveled, clear: true, landed: true };
      if (!last) trail.push({ x, y });
      else if (hypot(x - last.x, y - last.y) >= TUNING.TRAIL_STEP) trail.push({ x, y });
      if (trail.length) last = trail[trail.length - 1];
    }
    return { dist: traveled, clear: true, landed: false };
  }

  /* Pick a look-ahead steering direction that is safe for this bot's own exposed trail.
   * Simulates the real turning-rate arc and current/dash speed (turning radius aware). */
  _botSafeDir(b, dx, dy, trailOn, wantDash = false) {
    if (!trailOn || b.trail.length < 1) return { x: dx, y: dy, dash: wantDash };
    const planning = b.bot && Number.isFinite(b.bot.planning) ? b.bot.planning : 0.55;
    const base = Math.atan2(dy, dx);
    const dirs = [[dx, dy]];
    // Higher skill checks wider look-ahead arcs and finer steering offsets; lower skill glimpses
    // a shorter arc like a human who notices a self-trap later (collision rules stay identical).
    const offs = planning >= 0.75
      ? [0.12, -0.12, 0.3, -0.3, 0.5, -0.5, 0.72, -0.72, 0.96, -0.96, 1.22, -1.22, 1.5, -1.5, 1.82, -1.82, 2.16, -2.16, 2.55, -2.55, Math.PI]
      : [0.22, -0.22, 0.45, -0.45, 0.7, -0.7, 1.0, -1.0, 1.35, -1.35, 1.75, -1.75, 2.2, -2.2, 2.7, -2.7, Math.PI];
    for (const o of offs) dirs.push([Math.cos(base + o), Math.sin(base + o)]);
    const baseHorizon = Math.round(52 + planning * 84);
    const horizon = wantDash || (b.dashTime || 0) > 0 ? Math.max(150, baseHorizon + 32) : baseHorizon;
    if (wantDash && this._botArcClear(b, dirs[0][0], dirs[0][1], true, horizon).clear) {
      return { x: dirs[0][0], y: dirs[0][1], dash: true };
    }
    // Dash is only allowed when the actual arc with dash speed is safe; otherwise steer without it.
    for (const [ux, uy] of dirs) {
      if (this._botArcClear(b, ux, uy, false, horizon).clear) return { x: ux, y: uy, dash: false };
    }
    return null;
  }

  /* When no full-horizon arc is safe, choose the direction that survives the furthest before touching
   * the trail. This only buys room to turn/replan; it never ignores a collision or moves the bot. */
  _botEscapeDir(b, dx, dy, trailOn) {
    if (!trailOn || b.trail.length < 1) return { x: dx, y: dy };
    const base = Math.atan2(dy, dx);
    const cand = [[dx, dy]];
    for (let k = 0; k < 24; k++) {
      const a = b.angle + (k * Math.PI) / 12;
      cand.push([Math.cos(a), Math.sin(a)]);
    }
    let best = null, bestScore = -1e9;
    for (const [ux, uy] of cand) {
      // Emergency arcs use the exact collision distance (no extra bonus) but no ignored hits.
      const info = this._botArcClear(b, ux, uy, false, 56, 0);
      if (info.dist <= 0.25) continue;
      const align = Math.cos(Math.atan2(uy, ux) - base);
      // Survival comes first, but among safe arcs strongly prefer the one that actually heads toward
      // the goal (home/target) so a bot cannot orbit forever while staying "safe".
      const score = info.dist * 100 + align * (info.clear ? 240 : 42) + (info.clear ? 10000 : 0);
      if (score > bestScore) { bestScore = score; best = { x: ux, y: uy, dash: false }; }
    }
    return best;
  }

  /* Plan a collision-free return route around the bot's own exposed trail on a local grid.
   * Only the older part of the trail is an obstacle (the adjacent tail is exempt in the real self-cut
   * rule); owned land is the goal. The returned polyline is in real world coordinates. */
  _botPlanReturn(b, R) {
    if (b.trail.length < 1) return null;
    const target = this._nearestOwnCell(b, b.x, b.y, 128);
    if (!target.found) return null;
    const planning = b.bot && Number.isFinite(b.bot.planning) ? b.bot.planning : 0.55;
    // Match the real self-cut rule: the most recent trail stretch (speed/dash aware) is not an obstacle.
    const tailFree = this._selfTailExclude(b, hypot(b.vx || 0, b.vy || 0), b.dashTime > 0) + 4;
    const tr = b.trail, n = tr.length;
    const obs = [];
    let obsMinX = b.x, obsMaxX = b.x, obsMinY = b.y, obsMaxY = b.y;
    let pathD = hypot(b.x - tr[n - 1].x, b.y - tr[n - 1].y);
    for (let i = n - 1; i >= 1; i--) {
      const A = tr[i - 1], B = tr[i];
      const segLen = hypot(B.x - A.x, B.y - A.y);
      const sA = pathD + segLen, sB = pathD;
      if (sA > tailFree && segLen > 1e-6) {
        let bx = B.x, by = B.y;
        if (sB < tailFree) {
          const f = clamp((tailFree - sB) / segLen, 0, 1);
          bx = B.x + (A.x - B.x) * f; by = B.y + (A.y - B.y) * f;
        }
        obs.push([A.x, A.y, bx, by]);
        if (A.x < obsMinX) obsMinX = A.x; else if (A.x > obsMaxX) obsMaxX = A.x;
        if (A.y < obsMinY) obsMinY = A.y; else if (A.y > obsMaxY) obsMaxY = A.y;
        if (bx < obsMinX) obsMinX = bx; else if (bx > obsMaxX) obsMaxX = bx;
        if (by < obsMinY) obsMinY = by; else if (by > obsMaxY) obsMaxY = by;
      }
      pathD = sA;
    }
    let minX = Math.min(obsMinX, target.x) - 150;
    let maxX = Math.max(obsMaxX, target.x) + 150;
    let minY = Math.min(obsMinY, target.y) - 150;
    let maxY = Math.max(obsMaxY, target.y) + 150;
    const spanX = maxX - minX, spanY = maxY - minY;
    let cell = 14;
    const maxSpan = Math.max(spanX, spanY);
    if (maxSpan / cell > 96) cell = Math.ceil(maxSpan / 96);
    if (cell > 48) cell = 48;
    const cols = Math.ceil(spanX / cell) + 1, rows = Math.ceil(spanY / cell) + 1;
    if (cols < 3 || rows < 3 || cols * rows > 12000) return null;
    const total = cols * rows;
    const cellCX = (gx) => minX + (gx + 0.5) * cell;
    const cellCY = (gy) => minY + (gy + 0.5) * cell;
    const clr = TUNING.CUT_DIST + 6 + planning * 5 + cell * 0.35;
    const clr2 = clr * clr;
    const limR = Math.max(40, R - 10), limR2 = limR * limR;
    const blocked = new Uint8Array(total);
    const goal = new Uint8Array(total);
    const startGX = clamp(Math.floor((b.x - minX) / cell), 0, cols - 1);
    const startGY = clamp(Math.floor((b.y - minY) / cell), 0, rows - 1);
    const startIdx = startGY * cols + startGX;
    for (let gy = 0; gy < rows; gy++) {
      const cy = cellCY(gy);
      const row = gy * cols;
      for (let gx = 0; gx < cols; gx++) {
        const cx = cellCX(gx), i = row + gx;
        if (this._ownerAt(cx, cy) === b.idx) goal[i] = 1;
        else if (cx * cx + cy * cy > limR2) blocked[i] = 1;
      }
    }
    if (goal[startIdx]) return null;
    // Block cells that come within a safe clearance of older exposed trail segments.
    for (let oi = 0; oi < obs.length; oi++) {
      const o = obs[oi];
      const ax = o[0], ay = o[1], bx = o[2], by = o[3];
      const len = hypot(bx - ax, by - ay);
      const steps = Math.max(1, Math.ceil(len / (cell * 0.5)));
      for (let s = 0; s <= steps; s++) {
        const px = ax + (bx - ax) * s / steps, py = ay + (by - ay) * s / steps;
        const gx0 = Math.max(0, Math.floor((px - clr - minX) / cell));
        const gx1 = Math.min(cols - 1, Math.floor((px + clr - minX) / cell));
        const gy0 = Math.max(0, Math.floor((py - clr - minY) / cell));
        const gy1 = Math.min(rows - 1, Math.floor((py + clr - minY) / cell));
        for (let gy = gy0; gy <= gy1; gy++) {
          const cy = cellCY(gy), row = gy * cols;
          for (let gx = gx0; gx <= gx1; gx++) {
            const i = row + gx;
            if (goal[i] || blocked[i]) continue;
            const cx = cellCX(gx);
            if (pointSegDist2(cx, cy, ax, ay, bx, by) <= clr2) blocked[i] = 1;
          }
        }
      }
    }
    // The immediate tail zone around the head is exempt in the real self-cut test: let the bot leave it.
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const gx = startGX + dx, gy = startGY + dy;
        if (gx < 0 || gy < 0 || gx >= cols || gy >= rows) continue;
        const i = gy * cols + gx;
        if (goal[i]) continue;
        if (hypot(cellCX(gx) - b.x, cellCY(gy) - b.y) <= tailFree + cell * 1.25) blocked[i] = 0;
      }
    }
    blocked[startIdx] = 0;
    const tgx = clamp(Math.floor((target.x - minX) / cell), 0, cols - 1);
    const tgy = clamp(Math.floor((target.y - minY) / cell), 0, rows - 1);
    const tcx = cellCX(tgx), tcy = cellCY(tgy);
    // A* over 8-connected grid cells.
    const gScore = new Float32Array(total); gScore.fill(Infinity);
    const fScore = new Float32Array(total); fScore.fill(Infinity);
    const came = new Int32Array(total); came.fill(-1);
    const closed = new Uint8Array(total);
    const heap = [];
    const less = (a, c) => fScore[a] < fScore[c] || (fScore[a] === fScore[c] && a < c);
    const push = (i) => {
      let k = heap.length;
      heap.push(i);
      while (k > 0) {
        const p = (k - 1) >> 1;
        if (!less(heap[k], heap[p])) break;
        const tmp = heap[p]; heap[p] = heap[k]; heap[k] = tmp; k = p;
      }
    };
    const pop = () => {
      const top = heap[0], last = heap.pop();
      if (heap.length) {
        heap[0] = last;
        let k = 0;
        for (;;) {
          const l = k * 2 + 1, r = l + 1;
          let m = k;
          if (l < heap.length && less(heap[l], heap[m])) m = l;
          if (r < heap.length && less(heap[r], heap[m])) m = r;
          if (m === k) break;
          const tmp = heap[m]; heap[m] = heap[k]; heap[k] = tmp; k = m;
        }
      }
      return top;
    };
    gScore[startIdx] = 0;
    fScore[startIdx] = hypot(cellCX(startGX) - tcx, cellCY(startGY) - tcy) / cell;
    push(startIdx);
    const NDX = [1, -1, 0, 0, 1, 1, -1, -1], NDY = [0, 0, 1, -1, 1, -1, 1, -1];
    let found = -1, expanded = 0;
    while (heap.length && expanded < total) {
      const cur = pop();
      if (closed[cur]) continue;
      closed[cur] = 1; expanded++;
      if (goal[cur]) { found = cur; break; }
      const cgx = cur % cols, cgy = (cur / cols) | 0;
      for (let k = 0; k < 8; k++) {
        const nx = cgx + NDX[k], ny = cgy + NDY[k];
        if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
        const ni = ny * cols + nx;
        if (closed[ni] || blocked[ni]) continue;
        if (k >= 4 && (blocked[cgy * cols + nx] || blocked[ny * cols + cgx])) continue;
        const ng = gScore[cur] + (k >= 4 ? 1.41421356 : 1);
        if (ng < gScore[ni]) {
          gScore[ni] = ng; came[ni] = cur;
          fScore[ni] = ng + hypot(cellCX(nx) - tcx, cellCY(ny) - tcy) / cell;
          push(ni);
        }
      }
    }
    if (found < 0) return null;
    const cells = [];
    for (let i = found; i !== -1; i = came[i]) {
      cells.push(i);
      if (i === startIdx) break;
      if (cells.length > total) return null;
    }
    cells.reverse();
    if (cells.length < 2 || cells[0] !== startIdx) return null;
    const pts = [];
    for (let i = 1; i < cells.length; i++) {
      pts.push({ x: cellCX(cells[i] % cols), y: cellCY((cells[i] / cols) | 0) });
    }
    // Smooth the grid steps into a few line-of-sight waypoints with real-trail clearance.
    const lineClear = Math.max(TUNING.CUT_DIST + 4 + planning * 3, clr - cell * 0.45);
    const ld2 = lineClear * lineClear;
    const clearLine = (x1, y1, x2, y2) => {
      for (let oi = 0; oi < obs.length; oi++) {
        const o = obs[oi];
        if (segSegDist2(x1, y1, x2, y2, o[0], o[1], o[2], o[3]) <= ld2) return false;
      }
      return true;
    };
    const simple = [];
    let ax = b.x, ay = b.y, idx = 0;
    while (idx < pts.length) {
      let pick = idx;
      for (let j = pts.length - 1; j > idx; j--) {
        if (clearLine(ax, ay, pts[j].x, pts[j].y)) { pick = j; break; }
      }
      const p = pts[pick];
      simple.push(p);
      ax = p.x; ay = p.y; idx = pick + 1;
    }
    if (!simple.length) return null;
    const end = simple[simple.length - 1];
    return { pts: simple, i: 0, t: this.time, gx: end.x, gy: end.y };
  }

  /* Follow the current return route when valid; otherwise plan a fresh one around the exposed trail. */
  _botReturnGoal(b, R, forcePlan = false) {
    const ai = b.bot;
    const rt = ai.route;
    if (rt) {
      const stale = this.time - rt.t > 2.2 || this._ownerAt(rt.gx, rt.gy) !== b.idx;
      if (stale || !rt.pts || !rt.pts.length) {
        ai.route = null;
      } else {
        while (rt.i < rt.pts.length - 1 && hypot(rt.pts[rt.i].x - b.x, rt.pts[rt.i].y - b.y) < 16) rt.i++;
        const wp = rt.pts[rt.i];
        const atFinal = rt.i === rt.pts.length - 1 && hypot(wp.x - b.x, wp.y - b.y) < 16;
        if (atFinal) ai.route = null;
        else return { x: wp.x, y: wp.y };
      }
    }
    if (!forcePlan && this.time < (ai.routeRetryT || 0)) return null;
    const planned = this._botPlanReturn(b, R);
    if (planned) {
      ai.route = planned; ai.routeRetryT = 0;
      return { x: planned.pts[0].x, y: planned.pts[0].y };
    }
    ai.routeRetryT = this.time + 0.12;
    return null;
  }

  _botControl(b, dt, R) {
    if (!b.bot) b.bot = this._createBotAI();
    const ai = b.bot;
    const inp = b.input;
    inp.x = 0; inp.y = 0; inp.dash = false; inp.shield = false;
    // Opening grace: bots (and disconnected autoPilot flags) stay completely still inside home land.
    const onHomeNow = this._ownerAt(b.x, b.y) === b.idx;
    if (this.time < TUNING.BOT_GRACE && b.trail.length === 0 && onHomeNow) {
      b.vx = 0; b.vy = 0;
      ai.mode = 'rest'; ai.planActive = false; ai.wps = null; ai.home = null; ai.homeT = 0;
      ai.wantShield = false; ai.thinkT = 0; ai.route = null; ai.routeRetryT = 0;
      ai.stallX = b.x; ai.stallY = b.y; ai.stallT = this.time; ai.stallInit = true;
      return;
    }
    ai.thinkT -= dt;
    if (ai.thinkT <= 0) {
      ai.thinkT = Math.max(0.08, ai.reaction * (0.82 + this.rng() * 0.46));
      this._botThink(b, R);
      if (ai.thinkT < 0.09) ai.thinkT = 0.09;
    }

    const trailOn = b.trail.length > 0;
    if (trailOn) ai.wasTrail = true;
    else if (ai.wasTrail) {
      // The loop closed or the trail was recalled: reset, settle briefly on own land, then plan again.
      const planProgress = b.cells > (ai.planCellMark || 0) || b.cellsClaimed > (ai.planClaimedMark || 0) || b.kills > (ai.planKillsMark || 0);
      if (planProgress) ai.planFail = 0;
      else {
        ai.planFail = (ai.planFail || 0) + 1;
        if (ai.planFail >= 2) { ai.needReposition = true; ai.planFail = 0; }
      }
      ai.wasTrail = false; ai.planActive = false; ai.mode = onHomeNow ? 'rest' : 'land';
      ai.wps = null; ai.home = null; ai.route = null; ai.lapseUntil = 0; ai.lapseCheckT = 0;
      ai.postLandUntil = this.time + 0.32;
      ai.stallX = b.x; ai.stallY = b.y; ai.stallT = this.time; ai.stallInit = true;
    }
    if (!trailOn) ai.route = null;
    if (ai.mode === 'rest' && !onHomeNow) ai.mode = 'home';
    if (trailOn && ai.mode === 'guard') {
      ai.mode = 'home'; ai.guardDefend = false; ai.route = null; ai.home = null; ai.homeT = 0;
    }
    const planning = ai.planning ?? 0.55;
    const discipline = ai.discipline ?? 0.55;
    const bstyle = BOT_STYLES[ai.profile] || BOT_STYLES.imperial;
    // Fast defensive assessment while on owned land, scaled by difficulty: do not wait idle while
    // an active siege trail can still be intercepted. (Insane reacts fastest, easy slowest.)
    ai.defT -= dt;
    if (ai.defT <= 0) {
      ai.defT = 0.16 + (1 - planning) * 0.18;
      if (!ai.dodge && !trailOn && onHomeNow && this.time >= TUNING.BOT_GRACE) {
        if (ai.mode === 'guard' && ai.guardDefend && this.time >= (ai.guardUntil || 0)) {
          // Guard timeout: resume expansion after a short defensive stand instead of freezing idle.
          ai.mode = 'rest'; ai.guardDefend = false; ai.thinkT = 0;
          ai.guardCoolT = this.time + 1.6 + planning * 0.8;
        }
        if (this.time >= (ai.guardCoolT || 0)) {
          const capDanger = this._botCapitalDanger(b);
          if (capDanger) this._botPrepareCapitalDefense(b, capDanger);
          else if (ai.mode === 'guard' && ai.guardDefend) {
            ai.mode = 'rest'; ai.guardDefend = false; ai.thinkT = 0;
          }
        }
      }
    }
    // Anti-freeze watchdog: no bot may stand still indefinitely (mutual lurk standoffs, rest loops,
    // or a stalled return). Unstick repositions over owned land or restarts the return planner.
    if (!ai.stallInit) { ai.stallX = b.x; ai.stallY = b.y; ai.stallT = this.time; ai.stallInit = true; }
    if (hypot(b.x - ai.stallX, b.y - ai.stallY) > 36) {
      ai.stallX = b.x; ai.stallY = b.y; ai.stallT = this.time;
    } else {
      const stallLimit = trailOn ? 1.5 : 1.9 + (1 - planning) * 0.35;
      if (this.time - (ai.stallT || 0) > stallLimit) {
        // Legitimate energy recovery on home land is not a freeze: keep the timer fresh while charging.
        const restEnergyNow = 24 + planning * 6 + (1 - this._botTempo()) * 6 + this._botDefenseCaution() * 4;
        if (!trailOn && onHomeNow && b.energy < restEnergyNow - 0.5 && ai.mode === 'rest') {
          ai.stallT = this.time;
        } else {
          this._botUnstick(b, R, trailOn);
          ai.stallX = b.x; ai.stallY = b.y; ai.stallT = this.time;
        }
      }
    }
    // Stagnation watchdog: catches bots that keep twitching/orbiting in a small pocket or repeat a
    // failed plan for seconds. It only resets decisions (route/plan/staging); physics stay shared.
    if (this.time >= TUNING.BOT_GRACE) {
      if (!ai.progInit) {
        ai.progInit = true; ai.progCells = b.cells; ai.progClaimed = b.cellsClaimed; ai.progKills = b.kills;
        ai.lastProgressT = this.time; ai.anchorX = b.x; ai.anchorY = b.y; ai.anchorT = this.time;
      }
      if (b.cells > ai.progCells || b.cellsClaimed > ai.progClaimed || b.kills > ai.progKills) {
        ai.progCells = Math.max(ai.progCells, b.cells);
        ai.progClaimed = Math.max(ai.progClaimed, b.cellsClaimed);
        ai.progKills = Math.max(ai.progKills, b.kills);
        ai.lastProgressT = this.time; ai.stagnantBreaks = 0;
        ai.anchorX = b.x; ai.anchorY = b.y; ai.anchorT = this.time;
      }
      const restEnergyGuard = 24 + planning * 6 + (1 - this._botTempo()) * 6 + this._botDefenseCaution() * 4;
      const legitRest = !trailOn && onHomeNow && ai.mode === 'rest' && b.energy < restEnergyGuard - 0.5;
      if (legitRest) { ai.lastProgressT = this.time; ai.anchorX = b.x; ai.anchorY = b.y; ai.anchorT = this.time; }
      if (!legitRest && !ai.dodge && this.time >= (ai.stallBreakCoolT || 0)) {
        const stagnantFor = this.time - (ai.lastProgressT || 0);
        if (stagnantFor > 3.5) {
          let allowed = trailOn ? Math.max(7, Math.min(14, (ai.maxTrailT || 6) + 3.2)) : 4.0;
          if (trailOn && ai.mode === 'home') {
            // Estimate a realistic return time to the nearest owned cell (long returns are legitimate).
            // Cached for 0.5s so this spatial query is never run every frame for every returning bot.
            if (!ai.homeEta || this.time >= (ai.homeEtaAt || 0)) {
              const hc = this._nearestOwnCell(b, b.x, b.y, 26);
              ai.homeEta = clamp((hc.found ? hc.d / TUNING.SPEED * 1.7 : 8) + 3.0, 4.0, 13.0);
              ai.homeEtaAt = this.time + 0.5;
            }
            allowed = ai.homeEta;
          }
          if (stagnantFor > allowed) {
            this._botBreakStall(b, R, trailOn);
            ai.stallBreakCoolT = this.time + 3.5;
            ai.stagnantBreaks = (ai.stagnantBreaks || 0) + 1;
            ai.lastProgressT = this.time; ai.anchorX = b.x; ai.anchorY = b.y; ai.anchorT = this.time;
            ai.homeEta = 0; ai.homeEtaAt = 0;
          }
        }
      }
    }
    // Rare human-like lapse for lower difficulties: briefly commits to the steering goal without
    // re-checking the self-trail arc. Physics/collision laws are unchanged; smart bots never lapse.
    if (trailOn && ai.mistakeRate > 0 && this.time >= ai.lapseUntil) {
      ai.lapseCheckT -= dt;
      if (ai.lapseCheckT <= 0) {
        ai.lapseCheckT = 0.1;
        if (!ai.dodge && this.time > TUNING.BOT_GRACE + 1 && this.rng() < ai.mistakeRate * 0.1) {
          ai.lapseUntil = this.time + 0.22 + this.rng() * 0.18;
        }
      }
    }

    // Emergency retreat between thinks when an enemy closes in on our exposed trail.
    const cost = this._shieldCost();
    ai.emgT -= dt;
    if (ai.emgT <= 0) {
      ai.emgT = 0.1;
      if (trailOn) {
        const look = 0.10 + ai.prediction * 0.18 + planning * 0.08;
        // Earlier retreat while young (fewer early deaths); guardians retreat sooner, risk-takers later.
        const baseR = (64 + ai.prediction * 36 + planning * 42) * bstyle.retreat
          * (1 + 0.16 * this._botDefenseCaution()) * (1 - 0.05 * this._botLatePhase());
        let trailDanger = false;
        for (const e of this.players) {
          if (!e.alive || e === b) continue;
          const ex = e.x + (e.vx || 0) * look, ey = e.y + (e.vy || 0) * look;
          const rr = baseR + (e.dashTime > 0 ? 24 : 0) + (e.trail.length > 0 ? 6 : 0);
          if (ex < b.trailMinX - rr || ex > b.trailMaxX + rr || ey < b.trailMinY - rr || ey > b.trailMaxY + rr) continue;
          if (this._distToTrail(ex, ey, b.trail, b) < rr) { trailDanger = true; break; }
        }
        // Active siege trail near our capital: compare time needed to return / intercept against
        // the attacker's estimated time to close the loop. Return if timely, otherwise intercept.
        const capDanger = this._botCapitalDanger(b);
        const capActive = !!(capDanger && capDanger.enemy && capDanger.enemy.trail.length >= 2
          && (capDanger.closureProb == null || capDanger.closureProb >= 0.3));
        const alreadyDefending = !!(capActive && ai.mode === 'cut' && ai.defendCut && ai.cutId === capDanger.enemy.id);
        if (capActive && !alreadyDefending) {
          const ip = capDanger.intercept;
          const speed = TUNING.SPEED * (b.overdrive > 0 ? 1.16 : 1);
          const etaInt = ip ? (ip.d / Math.max(120, speed) + 0.14) : 999;
          const homeCell = this._nearestOwnCell(b, b.x, b.y);
          const etaHome = homeCell.found ? homeCell.d / Math.max(120, speed) : 2.5;
          const interceptRisk = ip
            ? ((ip.risk || 0) * 0.55 + this._botCutRisk(b, ip.x, ip.y, capDanger.enemy.id) * 0.9) * (0.5 + planning * 0.6)
            : 9;
          const canIntercept = !!(ip && b.energy > 8 + discipline * 4 && this.time >= (ai.defendRetryT || 0)
            && interceptRisk <= 0.78 + planning * 0.25 && etaInt <= capDanger.etaClose + 0.05 + planning * 0.20);
          const directNeeded = etaHome > Math.max(0.2, capDanger.etaClose - 0.15) || etaInt + 0.25 < etaHome;
          if (canIntercept && directNeeded) {
            ai.mode = 'cut'; ai.cutId = capDanger.enemy.id; ai.cutT = 0; ai.planActive = true; ai.wps = null;
            ai.planCellMark = b.cells; ai.planClaimedMark = b.cellsClaimed; ai.planKillsMark = b.kills;
            ai.cutMaxT = Math.min(2.8, etaInt + 0.7 + planning * 0.55);
            ai.cutBudget = Math.min(3200, b.trailLen + ip.d + 260 + planning * 300 + Math.min(160, b.energy * 1.5));
            ai.cutRange = Math.max(380, ip.d + 180);
            ai.defendCut = true; ai.route = null; ai.home = null; ai.homeT = 0; ai.guardDefend = false;
            trailDanger = false; // saving the capital takes priority over generic retreat
          } else if (ai.mode !== 'home' && ai.mode !== 'rest') {
            ai.mode = 'home'; ai.planActive = false; ai.wps = null; ai.home = null; ai.homeT = 0;
            ai.route = null; ai.cutId = null; ai.defendCut = false;
          }
        }
        // Trickster: bait pursuers toward home land, then turn the tables with a safe counter-cut
        // on a nearby exposed rival trail. The usual risk filter still applies; otherwise it flees.
        if (ai.profile === 'trickster' && trailDanger && ai.mode !== 'cut') {
          const nearHome = this._nearestOwnCell(b, b.x, b.y, 24);
          if (nearHome.found && nearHome.d < 300) {
            let cand = null, candD = 150;
            for (const e of this.players) {
              if (!e.alive || e === b || e.trail.length < 3 || e.trailLen < 50) continue;
              if (hypot(e.x - b.x, e.y - b.y) > 240) continue;
              if (this._distToTrail(b.capX, b.capY, e.trail, e) > 430) continue;
              const ip = this._botInterceptPoint(b, e);
              if (!ip || ip.d >= candD) continue;
              const risk = ((ip.risk || 0) * 0.55 + this._botCutRisk(b, ip.x, ip.y, e.id) * 0.9) * (0.5 + planning * 0.6);
              if (risk > 0.48 + planning * 0.25 || b.energy < 16) continue;
              candD = ip.d; cand = { e, ip };
            }
            if (cand) {
              ai.mode = 'cut'; ai.cutId = cand.e.id; ai.cutT = 0; ai.planActive = true; ai.wps = null;
              ai.planCellMark = b.cells; ai.planClaimedMark = b.cellsClaimed; ai.planKillsMark = b.kills;
              ai.cutMaxT = Math.min(2.2, 0.85 + planning * 1.1);
              ai.cutBudget = Math.min(2200, b.trailLen + cand.ip.d + 240 + planning * 220 + Math.min(120, b.energy * 1.3));
              ai.cutRange = Math.max(320, cand.ip.d + 130);
              ai.defendCut = false; ai.route = null; ai.home = null; ai.homeT = 0;
              trailDanger = false; // committed counter-cut: the normal cut timeout/budget bounds it
            }
          }
        }
        if (trailDanger && !(ai.mode === 'cut' && (ai.defendCut || ai.profile === 'trickster'))) {
          // No shield can save an exposed trail now: abort the loop and sprint home immediately.
          if (ai.mode !== 'home' && ai.mode !== 'rest') {
            ai.mode = 'home'; ai.planActive = false; ai.wps = null; ai.home = null; ai.homeT = 0;
            ai.route = null; ai.cutId = null; ai.defendCut = false;
          }
        }
      }
    }
    if (ai.wantShield) {
      ai.wantShield = false;
      if (b.shield <= 0 && b.aegis <= 0 && b.shieldCd <= 0 && b.energy >= cost) inp.shield = true;
    }

    // Advance / validate cut mode once per tick.
    if (ai.mode === 'cut') {
      if (!ai.dodge) ai.cutT += dt;
      const e = this.players.find((p) => p.id === ai.cutId);
      const cutMax = ai.cutMaxT || (1.0 + planning * 1.2);
      const tooFar = e && hypot(e.x - b.x, e.y - b.y) > (ai.cutRange || 360) * 1.4;
      if (!e || !e.alive || e.trail.length < 2 || ai.cutT > cutMax || tooFar) {
        if (ai.defendCut) ai.defendRetryT = this.time + 0.65;
        ai.mode = trailOn ? 'home' : 'land';
        ai.planActive = false; ai.wps = null; ai.home = null; ai.homeT = 0; ai.cutId = null; ai.route = null; ai.defendCut = false;
      }
    }

    // Abort expansion/cut before the exposed trail exceeds its pre-planned return envelope.
    if (!ai.dodge && ai.mode !== 'cut') {
      const abortEnergy = 12 + discipline * 5;
      const budgetLimit = Math.min(ai.trailBudget || 1000, ai.safeTrailLen || ai.trailBudget || 1000);
      if (trailOn && (b.energy < abortEnergy || b.trailLen > budgetLimit || b.trailT > ai.maxTrailT)) {
        if (ai.mode !== 'home') {
          ai.mode = 'home'; ai.planActive = false; ai.wps = null; ai.home = null; ai.homeT = 0; ai.route = null;
        }
      }
      if (ai.mode === 'expand') {
        if (ai.wps && ai.wp < ai.wps.length) {
          const w = ai.wps[ai.wp];
          if (hypot(w.x - b.x, w.y - b.y) < 22) {
            ai.wp++;
            if (ai.wp >= ai.wps.length) {
              ai.mode = 'home'; ai.planActive = false; ai.wps = null; ai.home = null; ai.homeT = 0; ai.route = null;
            }
          }
        } else {
          ai.mode = 'home'; ai.planActive = false; ai.wps = null; ai.home = null; ai.homeT = 0; ai.route = null;
        }
      }
    } else if (!ai.dodge && ai.mode === 'cut' && trailOn) {
      const minCutEnergy = ai.defendCut ? 4 : 14;
      if (b.energy < minCutEnergy || b.trailLen > (ai.cutBudget || 600) || ai.cutT > (ai.cutMaxT || (1.0 + planning * 1.2))) {
        if (ai.defendCut) ai.defendRetryT = this.time + 0.65;
        ai.mode = 'home'; ai.planActive = false; ai.wps = null; ai.home = null; ai.homeT = 0;
        ai.cutId = null; ai.route = null; ai.defendCut = false;
      }
    }

    // Rest = complete standstill on owned land during grace, caution, lurking and recovery.
    const restStop = ai.mode === 'rest' && !ai.dodge;
    ai.dashTryT -= dt;
    if (restStop) return;

    let routeRetries = 0, routeBlocked = false;
    for (let attempt = 0; attempt < 4; attempt++) {
      let gx = b.x, gy = b.y, hasGoal = false, usingRoute = false;
      if (ai.dodge) {
        gx = ai.dodge.x; gy = ai.dodge.y; hasGoal = true;
      } else if (ai.mode === 'cut') {
        const e = this.players.find((p) => p.id === ai.cutId);
        if (e && e.alive && e.trail.length >= 2) {
          // Aim at the nearest safe point on the rival's exposed trail (static recorded point,
          // away from their head/other enemies where possible) instead of chasing their moving head.
          const ip = this._botInterceptPoint(b, e);
          if (ip) { gx = ip.x; gy = ip.y; }
          else { const nt = this._nearestOnTrail(b.x, b.y, e.trail, e); gx = nt.x; gy = nt.y; }
          hasGoal = true;
        }
      } else if (ai.mode === 'guard') {
        const gd = hypot(ai.guardX - b.x, ai.guardY - b.y);
        if (gd < 20) {
          if (!ai.guardDefend) { ai.mode = onHomeNow ? 'rest' : 'land'; ai.thinkT = 0; }
          inp.x = 0; inp.y = 0; inp.dash = false; break;
        }
        gx = ai.guardX; gy = ai.guardY; hasGoal = true;
      } else if (ai.mode === 'expand') {
        if (ai.wps && ai.wp < ai.wps.length) {
          const w = ai.wps[ai.wp];
          gx = w.x; gy = w.y; hasGoal = true;
        }
      } else if (ai.mode === 'home' || ai.mode === 'land') {
        ai.mode = 'home';
        if (trailOn) {
          // Replan a collision-free return route around our own exposed trail whenever needed.
          const rg = this._botReturnGoal(b, R, routeBlocked);
          routeBlocked = false;
          if (rg) { gx = rg.x; gy = rg.y; hasGoal = true; usingRoute = true; }
        } else if (onHomeNow) {
          // On owned land with no trail there is nothing to route back from: hand over to the
          // planner immediately instead of standing in "home" with a zero-length goal.
          ai.mode = 'rest'; ai.planActive = false; ai.thinkT = 0;
          inp.x = 0; inp.y = 0; inp.dash = false;
          break;
        }
        if (!hasGoal) {
          ai.homeT -= dt;
          if (ai.homeT <= 0 || !ai.home) { ai.homeT = 0.14; ai.home = this._nearestOwnCell(b, b.x, b.y, 128); }
          if (ai.home && ai.home.found) { gx = ai.home.x; gy = ai.home.y; hasGoal = true; }
          else { gx = b.capX; gy = b.capY; hasGoal = true; } // capital is always our own land while alive
        }
      }
      if (!hasGoal) break;

      let dx = gx - b.x, dy = gy - b.y;
      const dl = hypot(dx, dy);
      if (dl > 0.5) { dx /= dl; dy /= dl; } else { dx = 0; dy = 0; }
      const distC = hypot(b.x, b.y);
      // Crossing the storm edge is lethal, so bots keep a generous safety buffer and steer inward early.
      // Planned routes already avoid the boundary, so do not bend them off their safe corridor.
      if (!usingRoute) {
        const edge = R - 160;
        if (distC > edge) {
          const w = clamp((distC - edge) / 110, 0, 1) * 3.4;
          dx += (-b.x / (distC || 1)) * w; dy += (-b.y / (distC || 1)) * w;
        }
      }
      const l = hypot(dx, dy);
      if (l <= 0.001) break;

      let wantDash = false;
      if (b.dashCd <= 0 && b.dashTime <= 0 && ai.dashTryT <= 0) {
        const dcost = this._dashCost();
        if (ai.mode === 'cut' && dl > 42 && dl < 300 && b.energy >= dcost + 8 + discipline * 5 && this.rng() < 0.32 + ai.dashSkill * 0.58) wantDash = true;
        else if (trailOn && ai.mode === 'home' && dl > 150 && b.energy >= dcost + 20 && this.rng() < ai.dashSkill * 0.5) wantDash = true;
        else if (ai.dodge && b.energy >= dcost + 12 && this.rng() < 0.35 + ai.dashSkill * 0.4) wantDash = true;
        if (!wantDash) ai.dashTryT = 0.14;
      }
      let ux = dx / l, uy = dy / l;
      let allowDash = wantDash;
      if (trailOn) {
        const lapse = ai.lapseUntil > this.time && !ai.dodge;
        if (lapse) {
          // Brief human-like lapse on lower difficulties: no dash, no safety re-check.
          allowDash = false;
        } else {
          // Turning-radius and dash-speed aware self-trail avoidance; dash only if its arc is safe.
          let safe = this._botSafeDir(b, ux, uy, trailOn, wantDash);
          if (!safe && ai.mode === 'home') {
            if (usingRoute) {
              // The route arc is blocked: discard it and plan an alternative return route.
              ai.route = null;
              ai.routeRetryT = this.time + 0.12;
              ai.home = null; ai.homeT = 0;
              routeBlocked = true;
              if (routeRetries < 1) { routeRetries++; continue; }
            } else if (routeRetries < 1) {
              // Direct home arc blocked: plan a route around the exposed trail.
              routeBlocked = true; routeRetries++;
              continue;
            }
          } else if (!safe) {
            // Expansion / cut path blocked: abandon it and replan a safe route home immediately.
            ai.mode = 'home'; ai.planActive = false; ai.wps = null; ai.home = null; ai.homeT = 0;
            ai.cutId = null; ai.route = null; ai.routeRetryT = 0; routeBlocked = true;
            if (routeRetries < 1) { routeRetries++; continue; }
          }
          if (!safe) {
            // No full look-ahead arc is safe: keep moving along the arc that survives furthest while
            // the route planner finds a way out, instead of freezing outside with an exposed trail.
            const esc = this._botEscapeDir(b, ux, uy, trailOn);
            if (esc) { ux = esc.x; uy = esc.y; allowDash = false; }
            else { inp.x = 0; inp.y = 0; inp.dash = false; break; }
          } else {
            ux = safe.x; uy = safe.y; allowDash = safe.dash;
          }
        }
      }
      inp.x = ux; inp.y = uy;
      if (allowDash) { inp.dash = true; ai.dashTryT = 0.35; }
      else if (wantDash) ai.dashTryT = Math.max(ai.dashTryT, 0.25);
      break;
    }
  }

  _dashCost() { return this.twist.dashCost || TUNING.DASH_COST; }
  _dashCd() { return this.twist.dashCd || TUNING.DASH_CD; }
  _shieldCost() { return this.twist.shieldCost || TUNING.SHIELD_COST; }
  _shieldTime() { return this.twist.shieldTime || TUNING.SHIELD_TIME; }

  /* --------------------------------------------------------------- public API */

  setInput(id, x = 0, y = 0, dash = false, shield = false) {
    const p = this.players.find((q) => q.id === String(id));
    if (!p || !p.isHuman || !p.alive) return;
    const m = hypot(x, y);
    if (m > 1) { x /= m; y /= m; }
    p.input.x = x; p.input.y = y;
    if (dash) p.input.dash = true;
    if (shield) p.input.shield = true;
  }

  setAutoPilot(id, on) {
    const p = this.players.find((q) => q.id === String(id));
    if (p) p.autoPilot = !!on;
  }

  /* The ring stays wide open for the first two thirds of the round, then closes calmly to MIN_RADIUS. */
  radiusAt(t = this.time) {
    const span = Math.max(1, this.shrinkTime - this.shrinkStart);
    const f = clamp(1 - (t - this.shrinkStart) / span, 0, 1);
    return Math.max(TUNING.MIN_RADIUS * 0.7, TUNING.MIN_RADIUS + (this.startRadius - TUNING.MIN_RADIUS) * Math.pow(f, 1.18) - this.extraShrink);
  }

  /* Share of all claimed land held by each flag; maxShare remembers the best moment. */
  _refreshShares() {
    let total = 0;
    for (const p of this.players) if (p.alive) total += this.counts[p.idx];
    for (const p of this.players) {
      p.share = p.alive && total > 0 ? this.counts[p.idx] / total : 0;
      if (p.alive && p.share > p.maxShare) p.maxShare = p.share;
    }
  }

  get radius() { return this.radiusAt(this.time); }

  emit(ev) { this.events.push(ev); }

  drainEvents() { const e = this.events; this.events = []; return e; }

  getPlayer(id) { return this.players.find((p) => p.id === String(id)); }

  _cmpAlive(a, b) {
    return (b.cells - a.cells) || (b.energy - a.energy) || (a.idx - b.idx);
  }

  getLeaderboard() {
    return this.players.slice().sort((a, b) => {
      if (a.alive !== b.alive) return a.alive ? -1 : 1;
      if (a.alive) return this._cmpAlive(a, b);
      return (a.place || 999) - (b.place || 999);
    });
  }

  getRankings() {
    const alive = this.players.filter((p) => p.alive).sort((a, b) => this._cmpAlive(a, b));
    const dead = this.players.filter((p) => !p.alive).sort((a, b) => (a.place || 999) - (b.place || 999));
    return [...alive, ...dead].map((p, i) => ({ ...p, rank: i + 1 }));
  }

  /* ------------------------------------------------------------------- update */

  update(dt) {
    if (this.state !== 'playing') return;
    dt = clamp(dt, 0, 0.05);
    if (dt <= 0) return;
    this.time += dt;
    const R = this.radius;

    // Timers.
    for (const p of this.players) {
      if (!p.alive) continue;
      p.aliveTime += dt;
      p.comboT = Math.max(0, p.comboT - dt);
      if (p.comboT <= 0) p.combo = 0;
      p.shield = Math.max(0, p.shield - dt);
      p.shieldCd = Math.max(0, p.shieldCd - dt);
      p.dashCd = Math.max(0, p.dashCd - dt);
      p.dashTime = Math.max(0, p.dashTime - dt);
      p.overdrive = Math.max(0, p.overdrive - dt);
      p.aegis = Math.max(0, p.aegis - dt);
      p.magnet = Math.max(0, p.magnet - dt);
      p.hitFlash = Math.max(0, p.hitFlash - dt);
      p.recallT = Math.max(0, p.recallT - dt);
      p._cutBlockCd = Math.max(0, p._cutBlockCd - dt);
    }
    // Rivalry challenges expire harmlessly after their 30-second window.
    for (const p of this.players) {
      if (p.alive && p.rivalry && this.time >= p.rivalry.expiresAt) this._endRivalry(p, 'expired');
    }

    // Events (telegraphs, meteors, craters) run before movement.
    this._updateEvent(dt);

    // Steering, input abilities and movement.
    for (const p of this.players) {
      if (!p.alive) continue;
      p._prevX = p.x; p._prevY = p.y; // needed for swept trail/cut collision detection
      if (p.isBot || p.autoPilot) this._botControl(p, dt, R);
      const inp = p.input;
      if (inp.shield) {
        inp.shield = false;
        if (p.shield <= 0 && p.aegis <= 0 && p.shieldCd <= 0 && p.energy >= this._shieldCost()) {
          p.energy -= this._shieldCost();
          p.shield = this._shieldTime();
          p.shieldCd = TUNING.SHIELD_CD;
          this.emit({ type: 'shield', id: p.id, x: p.x, y: p.y });
        }
      }
      if (inp.dash) {
        inp.dash = false;
        const cost = p.overdrive > 0 ? this._dashCost() * 0.5 : this._dashCost();
        if (p.dashCd <= 0 && p.dashTime <= 0 && p.energy >= cost) {
          let dx = inp.x, dy = inp.y;
          if (hypot(dx, dy) < 0.2) { dx = Math.cos(p.angle); dy = Math.sin(p.angle); }
          const m = hypot(dx, dy) || 1;
          dx /= m; dy /= m;
          p.energy -= cost;
          p.dashCd = p.overdrive > 0 ? this._dashCd() * 0.55 : this._dashCd();
          p.dashTime = TUNING.DASH_TIME;
          p.dashDx = dx; p.dashDy = dy;
          p.dashes++;
          p.angle = Math.atan2(dy, dx); // a dash snaps the heading for an immediate, responsive burst
          this.emit({ type: 'dash', id: p.id, x: p.x, y: p.y, dx, dy });
        }
      }
      const maxSpeed = TUNING.SPEED * (p.overdrive > 0 ? 1.16 : 1);
      const mag = hypot(inp.x, inp.y);
      const hasInput = mag > 0.08;
      if (hasInput) {
        const targetAngle = Math.atan2(inp.y, inp.x);
        let da = targetAngle - p.angle;
        while (da > Math.PI) da -= Math.PI * 2;
        while (da < -Math.PI) da += Math.PI * 2;
        // Constant-speed heading steering: quick, smooth turns with no acceleration slide.
        const turnK = 1 - Math.exp(-TUNING.TURN_SMOOTH * dt);
        const maxTurn = TUNING.STEER * dt * (p.dashTime > 0 ? 0.65 : 1);
        p.angle += clamp(da * turnK, -maxTurn, maxTurn);
        if (p.angle > Math.PI) p.angle -= Math.PI * 2;
        else if (p.angle < -Math.PI) p.angle += Math.PI * 2;
      }
      const dashBoost = p.dashTime > 0 ? TUNING.DASH_IMPULSE * (p.dashTime / TUNING.DASH_TIME) : 0;
      let speed;
      if (hasInput || p.dashTime > 0) {
        speed = maxSpeed + dashBoost;
      } else {
        // No live input: hold position (the client keeps the last direction once movement starts).
        speed = 0;
      }
      if (speed > 0) {
        p.vx = Math.cos(p.angle) * speed;
        p.vy = Math.sin(p.angle) * speed;
      } else {
        p.vx = 0; p.vy = 0;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      const LIM = HALF - 16;
      if (p.x < -LIM) { p.x = -LIM; p.vx = 0; } else if (p.x > LIM) { p.x = LIM; p.vx = 0; }
      if (p.y < -LIM) { p.y = -LIM; p.vy = 0; } else if (p.y > LIM) { p.y = LIM; p.vy = 0; }
      p.radius = TUNING.PLAYER_R;
    }

    const resolvedTrail = this._resolveChronological();
    this._updateTrails(dt, R, resolvedTrail);

    // Power-up expiry.
    for (let i = this.powerups.length - 1; i >= 0; i--) {
      this.powerups[i].ttl -= dt;
      if (this.powerups[i].ttl <= 0) this.powerups.splice(i, 1);
    }

    this._updateOrbsAndPickups(dt, R);
    this._resolveCollisions();

    // Storm edge: crossing the ring is lethal. No text needed — the renderer shows a graphical
    // warning wall before the line, and stepping over it eliminates the flag.
    for (const p of this.players) {
      if (!p.alive) continue;
      if (hypot(p.x, p.y) > R + 1) {
        this.emit({ type: 'zone', id: p.id, x: p.x, y: p.y });
        this._eliminate(p, null, 'zone');
      }
    }

    // The storm eats land on the rim.
    this._erodeT += dt;
    if (this._erodeT >= 0.2) {
      this._erodeT = 0;
      this._erodeStorm(R);
    }
    // Solo/local runs never drain the network change set; keep its memory bounded.
    if (this.changed.size > 30000) this.changed.clear();

    // Measurable capital-siege tracking (used for the defence stat/medal).
    this._updateCapitalThreats(dt);

    // Long play: bring eliminated flags back into the same ongoing round after their delay.
    if (this.longPlay) this._updateRespawns();

    // Alive count and round end.
    const alive = this.players.filter((p) => p.alive);
    this.aliveCount = alive.length;
    if (this.longPlay) {
      // Domination only: no timer, no last-flag ending. The round ends the moment one flag holds
      // at least dominationShare (80% by default) of all claimed land in the arena.
      let total = 0, top = null;
      for (const p of alive) total += this.counts[p.idx] || 0;
      for (const p of alive) {
        const c = this.counts[p.idx] || 0;
        p.share = total > 0 ? c / total : 0;
        if (c > (top ? (this.counts[top.idx] || 0) : -1)) top = p;
      }
      if (top && total > 0 && (this.counts[top.idx] || 0) / total >= this.dominationShare) {
        this._endRound('domination', top.id);
      }
    } else {
      const human = this.players.find((p) => p.isHuman);
      if (this.humans.length > 0 && this.endOnHumanDeath && human && !human.alive) {
        const top = alive.slice().sort((a, b) => this._cmpAlive(a, b))[0];
        this._endRound('eliminated', top ? top.id : null);
      } else if (alive.length <= 1) {
        this._endRound('last-flag', alive[0] ? alive[0].id : null);
      } else if (this.time >= TUNING.END_TIME) {
        const top = alive.slice().sort((a, b) => this._cmpAlive(a, b))[0];
        this._endRound('time', top ? top.id : null);
      }
    }
  }

  /* ------------------------------------------------------------------ trails */

  _clearTrail(p) {
    p.trail.length = 0; p.trailLen = 0; p.trailT = 0;
    p.trailSeq = (p.trailSeq || 0) + 1; // lets multiplayer trail streaming detect a fresh trail
    p._hasExit = false; p._landKnown = false;
  }

  _updateTrails(dt, R, resolved = null) {
    for (const p of this.players) {
      if (!p.alive) continue;
      if (p._claimedThisTick) {
        // Already claimed at its exact land-return time in _resolveChronological.
        p._claimedThisTick = false;
        p._landX = p.x; p._landY = p.y; p._landKnown = true; p._offLand = false;
        p._idleX = p.x; p._idleY = p.y;
        continue;
      }
      const own = this._ownerAt(p.x, p.y) === p.idx;
      if (!own) p._offLand = true;
      if (own) {
        const prevLandX = p._landX, prevLandY = p._landY, prevLandKnown = p._landKnown, wasOff = p._offLand;
        p._landX = p.x; p._landY = p.y; p._landKnown = true; p._offLand = false;
        if (p.trail.length === 0) {
          // A dash can jump straight across a tiny gap between two parts of our land before a
          // regular trail point is recorded. Detect that crossing and bridge it so the gap seals.
          const jump = hypot(p.x - prevLandX, p.y - prevLandY);
          let crossedGap = wasOff;
          if (!crossedGap && prevLandKnown && p.recallT <= 0 && jump >= CELL * 0.75) {
            const n = Math.max(1, Math.ceil(jump / (CELL * 0.5)));
            for (let s = 1; s < n; s++) {
              const gx = Math.floor((prevLandX + (p.x - prevLandX) * s / n + HALF) / CELL);
              const gy = Math.floor((prevLandY + (p.y - prevLandY) * s / n + HALF) / CELL);
              if (gx >= 0 && gy >= 0 && gx < N && gy < N && this.owner[gy * N + gx] !== p.idx) { crossedGap = true; break; }
            }
          }
          if (crossedGap && prevLandKnown && p.recallT <= 0 && jump >= CELL * 0.75) {
            p.trail.push({ x: p.x, y: p.y });
            p.trailLen = 0; p.trailT = 0;
            p.trailMinX = p.trailMaxX = p.x; p.trailMinY = p.trailMaxY = p.y;
            p._hasExit = true; p._exitX = prevLandX; p._exitY = prevLandY;
            this._claim(p);
            continue;
          }
          p._idleX = p.x; p._idleY = p.y; continue;
        }
      }
      if (p.trail.length === 0) {
        // Only start drawing once the flag actually steps away from where it stood,
        // so waiting near your border after a recall never drains energy in place.
        if (p.recallT <= 0 && p.energy > 0.5 && hypot(p.x - p._idleX, p.y - p._idleY) >= 7) {
          p.trail.push({ x: p.x, y: p.y });
          p.trailLen = 0; p.trailT = 0;
          p.trailMinX = p.trailMaxX = p.x; p.trailMinY = p.trailMaxY = p.y;
          // Remember the point we actually stepped off our land so the rasterised trail can be
          // bridged to it (even after a dash), sealing the loop with no corner/timing gap.
          p._hasExit = p._landKnown;
          if (p._hasExit) { p._exitX = p._landX; p._exitY = p._landY; }
        }
        continue;
      }
      // Touching any previously exposed part of your own trail is lethal (self_cut);
      // only returning to actually owned land closes and claims a loop.
      // Trails active at the start of the step were already resolved chronologically.
      if ((!resolved || !resolved.has(p))) {
        const selfTail = this._selfTailExclude(p, hypot(p.vx || 0, p.vy || 0), p.dashTime > 0);
        if (this._trailHitFromMove(p.trail, p.x, p.y, p._prevX, p._prevY, p.x, p.y, TUNING.CUT_DIST, 4, null, selfTail)) {
          this._killBySelfCut(p);
          continue;
        }
      }
      if (own) { this._claim(p); continue; }
      p.trailT += dt;
      const drain = TUNING.CELL_DRAIN * dt;
      p.energy = Math.max(0, p.energy - drain);
      p.energyLost += drain;
      if (p.energy <= 0) { this._recall(p, null, 'energy'); continue; }
      const last = p.trail[p.trail.length - 1];
      const dx = p.x - last.x, dy = p.y - last.y;
      const d2 = dx * dx + dy * dy;
      if (d2 >= TUNING.TRAIL_STEP * TUNING.TRAIL_STEP) {
        p.trail.push({ x: p.x, y: p.y });
        p.trailLen += Math.sqrt(d2);
        if (p.x < p.trailMinX) p.trailMinX = p.x; else if (p.x > p.trailMaxX) p.trailMaxX = p.x;
        if (p.y < p.trailMinY) p.trailMinY = p.y; else if (p.y > p.trailMaxY) p.trailMaxY = p.y;
      }
    }
    // Recover energy while standing on your own land (not while drawing).
    for (const p of this.players) {
      if (!p.alive || p.trail.length > 0) continue;
      if (p.energy >= TUNING.MAX_ENERGY) continue;
      if (this._ownerAt(p.x, p.y) !== p.idx) continue;
      p.energy = Math.min(TUNING.MAX_ENERGY, p.energy + TUNING.HOME_REGEN * dt);
      if (p.energy > p.maxEnergy) p.maxEnergy = p.energy;
    }
  }

  _startRivalry(victim, attacker, stolen) {
    if (!victim || !victim.alive || victim.rivalry || this.time < (victim.rivalryCd || 0)) return;
    if (!attacker || !attacker.alive || attacker === victim || stolen < 80) return;
    if (this.counts[victim.idx] <= 0) return;
    const targetCells = Math.min(120, Math.max(1, Math.ceil(stolen / 2)));
    victim.rivalry = {
      targetIdx: attacker.idx, targetId: attacker.id, targetCountry: attacker.country,
      targetName: attacker.name, targetCells, progress: 0, startedAt: this.time, expiresAt: this.time + 30, stolen,
    };
    this.emit({
      type: 'rivalry', action: 'start', id: victim.id, targetId: attacker.id,
      targetCountry: attacker.country, targetName: attacker.name, country: victim.country,
      stolen, targetCells, x: victim.x, y: victim.y,
    });
  }

  _progressRivalry(p, victimIdx, gained) {
    const r = p && p.rivalry;
    if (!r || gained <= 0 || r.targetIdx !== victimIdx) return;
    if (this.time > r.expiresAt) { this._endRivalry(p, 'expired'); return; }
    r.progress = Math.min(r.targetCells, (r.progress || 0) + gained);
    if (r.progress >= r.targetCells) this._completeRivalry(p, 'steal');
    else this.emit({
      type: 'rivalry', action: 'progress', id: p.id, targetId: r.targetId,
      targetCountry: r.targetCountry, targetName: r.targetName,
      progress: r.progress, targetCells: r.targetCells, country: p.country,
    });
  }

  _completeRivalry(p, how = 'steal') {
    const r = p && p.rivalry;
    if (!r) return;
    p.rivalry = null;
    p.rivalryCd = this.time + 45;
    p.rivalryWins = (p.rivalryWins || 0) + 1;
    const reward = 15;
    p.energy = Math.min(TUNING.MAX_ENERGY, p.energy + reward);
    if (p.energy > p.maxEnergy) p.maxEnergy = p.energy;
    this.emit({
      type: 'rivalry', action: 'done', id: p.id, targetId: r.targetId,
      targetCountry: r.targetCountry, targetName: r.targetName, country: p.country,
      reward, how, x: p.x, y: p.y,
    });
  }

  _endRivalry(p, action = 'failed') {
    const r = p && p.rivalry;
    if (!r) return;
    p.rivalry = null;
    p.rivalryCd = this.time + 45;
    this.emit({
      type: 'rivalry', action, id: p.id, targetId: r.targetId,
      targetCountry: r.targetCountry, targetName: r.targetName, country: p.country,
      x: p.x, y: p.y,
    });
  }

  _claim(p) {
    const trail = p.trail;
    if (trail.length < 1) { this._clearTrail(p); return; }
    const o = this.owner, my = p.idx, R = this.radius, Rlim2 = (R - 2) * (R - 2);
    let stamp = ++this._stamp;
    if (stamp > 65534) { this._seenStamp.fill(0); this._trailStamp.fill(0); this._stamp = 1; stamp = 1; }
    const seen = this._seenStamp, tmark = this._trailStamp, edgeSeen = this._edgeSeen;

    // Rasterise our trail onto the fine grid, bridging the ends to the land we stepped from and
    // the head (or the touched trail point on a self-close) so no dash/corner gap can leak.
    const trailCells = [];
    const mark = (x, y) => {
      const gx = Math.floor((x + HALF) / CELL), gy = Math.floor((y + HALF) / CELL);
      if (gx < 0 || gy < 0 || gx >= N || gy >= N) return;
      const i = gy * N + gx;
      if (tmark[i] !== stamp) { tmark[i] = stamp; trailCells.push(i); }
    };
    const markSeg = (x1, y1, x2, y2) => {
      mark(x1, y1);
      const dx = x2 - x1, dy = y2 - y1;
      const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) / (CELL * 0.4)));
      for (let s = 1; s <= steps; s++) mark(x1 + dx * s / steps, y1 + dy * s / steps);
    };
    let prev = trail[0];
    mark(prev.x, prev.y);
    for (let i = 1; i < trail.length; i++) {
      const cur = trail[i];
      markSeg(prev.x, prev.y, cur.x, cur.y);
      prev = cur;
    }
    if (p._hasExit) markSeg(p._exitX, p._exitY, trail[0].x, trail[0].y);
    markSeg(prev.x, prev.y, p.x, p.y);

    // Walls are ONLY our old land plus the new trail. Rival land is passable, so enclosures
    // can annex neutral and enemy territory alike. Free cells use 4-connectivity, while
    // diagonally touching wall cells still seal a corner (8-connected barrier).
    const edgeExists = (wx, wy, side) => {
      if (wx < 0 || wy < 0 || wx >= N || wy >= N) return false;
      const idx = wy * N + wx;
      if (o[idx] !== my && tmark[idx] !== stamp) return false;
      let nx = wx, ny = wy;
      if (side === 0) ny--; else if (side === 1) nx++; else if (side === 2) ny++; else nx--;
      if (nx < 0 || ny < 0 || nx >= N || ny >= N) return false;
      const ni = ny * N + nx;
      return o[ni] !== my && tmark[ni] !== stamp;
    };

    // Enclosed regions are exactly the holes of the wall union. Trace the boundary cycles that
    // touch the trail (turning left at diagonal pinches to keep 4-connected free regions apart);
    // clockwise outer cycles have positive area, hole cycles have negative area. This finds any
    // enclosed size/position, even huge areas bounded mostly by old land far outside the trail.
    const touchedEdges = [];
    const holeSeeds = [];
    for (let ti = 0; ti < trailCells.length; ti++) {
      const tcell = trailCells[ti];
      const twx = tcell % N, twy = (tcell / N) | 0;
      for (let side = 0; side < 4; side++) {
        if ((edgeSeen[tcell] & (1 << side)) || !edgeExists(twx, twy, side)) continue;
        let wx = twx, wy = twy, sd = side;
        let area2 = 0, closed = false, startFree = -1, steps = 0;
        while (steps <= 4 * N * N) {
          const cell = wy * N + wx;
          const bit = 1 << sd;
          if (edgeSeen[cell] & bit) break;
          if (!edgeSeen[cell]) touchedEdges.push(cell);
          edgeSeen[cell] |= bit;
          if (steps === 0) {
            let fx = wx, fy = wy;
            if (sd === 0) fy--; else if (sd === 1) fx++; else if (sd === 2) fy++; else fx--;
            if (fx >= 0 && fy >= 0 && fx < N && fy < N) startFree = fy * N + fx;
          }
          if (sd === 0) area2 -= wy;
          else if (sd === 1) area2 += wx + 1;
          else if (sd === 2) area2 += wy + 1;
          else area2 -= wx;
          let vx, vy;
          if (sd === 0) { vx = wx + 1; vy = wy; }
          else if (sd === 1) { vx = wx + 1; vy = wy + 1; }
          else if (sd === 2) { vx = wx; vy = wy + 1; }
          else { vx = wx; vy = wy; }
          const cand = [(sd + 3) & 3, sd, (sd + 1) & 3, (sd + 2) & 3];
          let nwx = -1, nwy = -1, nsd = -1;
          for (let k = 0; k < 4; k++) {
            const nd = cand[k];
            let cwx, cwy;
            if (nd === 0) { cwx = vx; cwy = vy; }
            else if (nd === 1) { cwx = vx - 1; cwy = vy; }
            else if (nd === 2) { cwx = vx - 1; cwy = vy - 1; }
            else { cwx = vx; cwy = vy - 1; }
            if (edgeExists(cwx, cwy, nd)) { nwx = cwx; nwy = cwy; nsd = nd; break; }
          }
          if (nwx < 0) break;
          steps++;
          if (nwx === twx && nwy === twy && nsd === side) { closed = true; break; }
          wx = nwx; wy = nwy; sd = nsd;
        }
        if (closed && area2 < 0 && startFree >= 0) holeSeeds.push(startFree);
      }
    }
    for (let i = 0; i < touchedEdges.length; i++) edgeSeen[touchedEdges[i]] = 0;

    // Flood each enclosed hole (inside the storm ring) to claim every cell it contains.
    const gained = [];
    const lostBy = new Map();
    const lostCellsBy = new Map();
    const addGain = (i) => {
      if (o[i] === my) return;
      const gx = i % N, gy = (i / N) | 0;
      const x = cellX(gx), y = cellY(gy);
      if (x * x + y * y > Rlim2) return;
      gained.push(i);
      const ow = o[i];
      if (ow > 0) {
        lostBy.set(ow, (lostBy.get(ow) || 0) + 1);
        let arr = lostCellsBy.get(ow);
        if (!arr) { arr = []; lostCellsBy.set(ow, arr); }
        arr.push(i);
      }
    };
    if (!this._queue || this._queue.length < 8192) this._queue = new Int32Array(8192);
    let q = this._queue;
    let tail = 0;
    const enqueue = (i) => {
      seen[i] = stamp;
      if (tail >= q.length) {
        const nq = new Int32Array(q.length * 2);
        nq.set(q);
        this._queue = q = nq;
      }
      q[tail++] = i;
    };
    for (let h = 0; h < holeSeeds.length; h++) {
      const seed = holeSeeds[h];
      if (seen[seed] === stamp || o[seed] === my || tmark[seed] === stamp) continue;
      let head = 0;
      tail = 0;
      enqueue(seed);
      while (head < tail) {
        const i = q[head++];
        addGain(i);
        const gx = i % N, gy = (i / N) | 0;
        if (gx > 0) {
          const ni = i - 1;
          if (seen[ni] !== stamp && o[ni] !== my && tmark[ni] !== stamp) enqueue(ni);
        }
        if (gx + 1 < N) {
          const ni = i + 1;
          if (seen[ni] !== stamp && o[ni] !== my && tmark[ni] !== stamp) enqueue(ni);
        }
        if (gy > 0) {
          const ni = i - N;
          if (seen[ni] !== stamp && o[ni] !== my && tmark[ni] !== stamp) enqueue(ni);
        }
        if (gy + 1 < N) {
          const ni = i + N;
          if (seen[ni] !== stamp && o[ni] !== my && tmark[ni] !== stamp) enqueue(ni);
        }
      }
    }
    // The trail itself always becomes land: the new shape follows the drawn path exactly,
    // and a self-closing circle stays connected to the old country through this corridor.
    for (let t = 0; t < trailCells.length; t++) addGain(trailCells[t]);

    const cells = gained.length;
    if (cells === 0) { this._clearTrail(p); return; }
    let stolen = 0;
    const changed = this.changed;
    const capturedCaps = new Set();
    for (let g = 0; g < gained.length; g++) {
      const i = gained[g];
      const prevOwner = o[i];
      if (prevOwner > 0) {
        this.counts[prevOwner]--;
        stolen++;
        const pv = this.players[prevOwner - 1];
        if (pv && i === this._capitalCell(pv)) capturedCaps.add(prevOwner);
      }
      o[i] = my;
      this.counts[my]++;
      changed.add(i);
    }
    this.territoryVersion++;
    p.cells = this.counts[my];
    p.cellsClaimed += cells;
    p.cellsStolen += stolen;
    p.biggestClaim = Math.max(p.biggestClaim || 0, cells);
    if (p.cells > p.maxCells) p.maxCells = p.cells;
    let topVictim = null;
    for (const [vIdx, cnt] of lostBy) {
      const v = this.players[vIdx - 1];
      p.stolenFrom[vIdx] = (p.stolenFrom[vIdx] || 0) + cnt;
      const reclaimed = !!(p.lostTo[vIdx] > 0);
      if (v) {
        v.lostTo[my] = (v.lostTo[my] || 0) + cnt;
        v._grudgeIdx = my; v._grudgeT = this.time + 30;
        // Remember important lost cells near our capital so the bot can reclaim them safely later.
        const lostArr = lostCellsBy.get(vIdx);
        if (v.alive && lostArr && lostArr.length) {
          const stride = Math.max(1, Math.floor(lostArr.length / 48));
          for (let k = 0; k < lostArr.length; k += stride) {
            const gi = lostArr[k], gx = gi % N, gy = (gi / N) | 0;
            const sx = cellX(gx), sy = cellY(gy);
            if (hypot(sx - v.capX, sy - v.capY) <= 420) {
              v._lostSpots.push({ x: sx, y: sy, t: this.time });
              if (v._lostSpots.length > 12) v._lostSpots.shift();
            }
          }
        }
      }
      if (!topVictim || cnt > topVictim.cells) {
        topVictim = { id: v ? v.id : null, name: v ? v.name : '', country: v ? v.country : '', cells: cnt, reclaimed };
      }
      // Stealing from the marked rival advances an active Rivalry challenge.
      this._progressRivalry(p, vIdx, cnt);
      // A rival that loses 80+ cells in one claim can trigger a 30-second Rivalry against us.
      if (v && v.alive && cnt >= 80 && !v.rivalry && this.time >= (v.rivalryCd || 0) && this.counts[vIdx] > 0) {
        this._startRivalry(v, p, cnt);
      }
    }
    for (const vIdx of lostBy.keys()) {
      const v = this.players[vIdx - 1];
      if (v) v.cells = this.counts[vIdx];
    }
    if (p._lostSpots && p._lostSpots.length) {
      p._lostSpots = p._lostSpots.filter((s) => this.time - s.t <= 60 && this._ownerAt(s.x, s.y) !== p.idx);
    }
    const gain = Math.min(TUNING.CLAIM_ENERGY_CAP, cells * TUNING.CLAIM_ENERGY_PER_CELL * (p.overdrive > 0 ? 1.2 : 1));
    p.energy = Math.min(TUNING.MAX_ENERGY, p.energy + gain);
    if (p.energy > p.maxEnergy) p.maxEnergy = p.energy;
    const ns = Math.min(48, cells);
    let cx = 0, cy = 0;
    for (let i = 0; i < ns; i++) { const gi = gained[i]; cx += cellX(gi % N); cy += cellY((gi / N) | 0); }
    const claimRuns = this._encodeRuns(gained).runs;
    this.emit({
      type: 'claim', id: p.id, cells, stolen, total: p.cells, x: cx / ns, y: cy / ns,
      px: p.x, py: p.y, runs: claimRuns,
      topVictim, country: p.country, name: p.name,
    });
    p._idleX = p.x; p._idleY = p.y;
    this._clearTrail(p);
    // Resolve every damaged country after the ownership transfer is complete. A captured capital
    // falls and its remaining land becomes neutral; otherwise severed regions collapse to neutral
    // without being counted as stolen cells or energy for the attacker.
    for (const vIdx of lostBy.keys()) {
      const v = this.players[vIdx - 1];
      if (!v) continue;
      if (capturedCaps.has(vIdx)) {
        if (v.alive) this._captureCapital(v, p);
        continue;
      }
      if (!v.alive) continue;
      if (this.counts[vIdx] <= 0) { this._eliminate(v, p, 'annexed'); continue; }
      this._enforceSupply(vIdx, p, 'supply', lostCellsBy.get(vIdx) || null);
    }
    this._refreshShares();
  }

  _recall(p, by, cause = 'cut') {
    if (!p.alive || p.trail.length === 0) return;
    const sx = p.trail[0].x, sy = p.trail[0].y;
    this._clearTrail(p);
    p.timesCut++;
    if (by && by.alive) by.cuts++;
    let pen = 0;
    if (cause === 'cut') {
      pen = p.energy * TUNING.CUT_PENALTY;
      p.energy -= pen;
    }
    p.energyLost += pen;
    p.hitFlash = 0.4;
    const LIM = HALF - 16;
    p.x = clamp(sx, -LIM, LIM); p.y = clamp(sy, -LIM, LIM);
    p.vx = 0; p.vy = 0; p.recallT = TUNING.RECALL_LOCK;
    p._prevX = p.x; p._prevY = p.y; // teleport must not count as a swept movement path
    p._idleX = p.x; p._idleY = p.y;
    if (p.isBot && p.bot) {
      // Let a recalled bot regroup defensively before risking another loop (no suicide loops).
      p.bot.cautionUntil = this.time + 2.4;
      p.bot.mode = 'home'; p.bot.planActive = false; p.bot.wps = null; p.bot.home = null; p.bot.homeT = 0;
      p.bot.defendCut = false; p.bot.guardDefend = false;
    }
    this.emit({
      type: 'cut', id: p.id, by: by ? by.id : null, x: p.x, y: p.y, cause, energy: Math.round(pen),
      country: p.country, byCountry: by ? by.country : '', byName: by ? by.name : '', cut: TUNING.CUT_DIST,
    });
  }

  /* Touching your own exposed older trail is lethal and never claims land. */
  _killBySelfCut(victim) {
    if (!victim.alive) return;
    const x = victim.x, y = victim.y, cells = victim.cells;
    this._clearTrail(victim);
    victim.timesCut++;
    const alive = this.players.filter((p) => p.alive).length;
    victim.place = Math.max(1, alive);
    this.emit({
      type: 'cut', id: victim.id, by: null, x, y, cause: 'self_cut', killed: true, energy: 0,
      cells, place: alive, country: victim.country, byCountry: '', byName: '',
    });
    this._eliminate(victim, null, 'self_cut');
  }

  _checkCuts() {
    const alive = this.players.filter((p) => p.alive);
    for (const e of alive) {
      if (!e.alive) continue;
      const ax = Number.isFinite(e._prevX) ? e._prevX : e.x;
      const ay = Number.isFinite(e._prevY) ? e._prevY : e.y;
      const ex = e.x, ey = e.y;
      const minX = Math.min(ax, ex) - TUNING.CUT_DIST, maxX = Math.max(ax, ex) + TUNING.CUT_DIST;
      const minY = Math.min(ay, ey) - TUNING.CUT_DIST, maxY = Math.max(ay, ey) + TUNING.CUT_DIST;
      for (const p of alive) {
        if (p === e || !p.alive || p.trail.length === 0) continue;
        const pminX = Math.min(p.trailMinX, p.x), pmaxX = Math.max(p.trailMaxX, p.x);
        const pminY = Math.min(p.trailMinY, p.y), pmaxY = Math.max(p.trailMaxY, p.y);
        if (pmaxX < minX || pminX > maxX || pmaxY < minY || pminY > maxY) continue;
        // Swept movement segment (including dash jumps) vs the full victim trail polyline.
        if (this._segmentHitsTrail(ax, ay, ex, ey, p.trail, p, TUNING.CUT_DIST)) {
          this._killByCut(p, e);
        }
      }
    }
  }

  /* Lethal cut: the victim is eliminated and their whole territory becomes neutral.
   * The cutter earns the kill and a small energy reward. Shields do not protect trails. */
  _killByCut(victim, cutter) {
    if (!victim.alive) return;
    this._clearTrail(victim);
    victim.timesCut++;
    const ex = victim.x, ey = victim.y;
    const alive = this.players.filter((p) => p.alive).length;
    if (cutter && cutter.alive) {
      cutter.cuts++;
      cutter.combo = Math.min(9, cutter.combo + 1);
      cutter.comboT = TUNING.COMBO_WINDOW;
      const bonus = 14;
      cutter.energy = Math.min(TUNING.MAX_ENERGY, cutter.energy + bonus);
      if (cutter.energy > cutter.maxEnergy) cutter.maxEnergy = cutter.energy;
    }
    this.emit({
      type: 'cut', id: victim.id, by: cutter ? cutter.id : null,
      x: ex, y: ey, cause: 'cut', killed: true, energy: 0, cells: victim.cells, place: alive,
      country: victim.country, byCountry: cutter ? cutter.country : '', byName: cutter ? cutter.name : '',
    });
    victim.place = Math.max(1, alive);
    this._eliminate(victim, cutter, 'cut');
  }

  /* ------------------------------------------------------------------ events */

  _updateEvent(dt) {
    const R = this.radius;
    // Spawn / expire temp gold rush orbs.
    for (let i = this.orbs.length - 1; i >= 0; i--) {
      const o = this.orbs[i];
      if (o.temp) {
        o.life -= dt;
        if (o.life <= 0) this.orbs.splice(i, 1);
      }
    }
    // Meteors.
    for (const m of this.meteors) {
      if (!m.hit) {
        m.timer -= dt;
        if (m.timer <= 0) {
          m.hit = true; m.impactT = 0;
          const r = m.r;
          for (const p of this.players) {
            if (!p.alive) continue;
            const dd = hypot(p.x - m.x, p.y - m.y);
            if (dd < r + TUNING.PLAYER_R * 0.4) {
              if (p.shield > 0 || p.aegis > 0) {
                p.shieldBlocks++;
                this.emit({ type: 'meteorBlock', id: p.id, x: m.x, y: m.y });
              } else {
                const dmg = TUNING.METEOR_DAMAGE * (this.event && this.event.type === 'meteor' ? 1 : 0.8);
                p.hitFlash = 0.35;
                const ux = dd > 1 ? (p.x - m.x) / dd : 1, uy = dd > 1 ? (p.y - m.y) / dd : 0;
                p.vx += ux * 260; p.vy += uy * 260;
                this._damage(p, dmg, null, 'meteor');
                this.emit({ type: 'meteorHit', id: p.id, x: p.x, y: p.y, amount: Math.round(dmg) });
                if (p.alive && p.trail.length > 0 && p.energy <= 0) this._recall(p, null, 'energy');
              }
            }
          }
          // The impact punches a neutral crater through any land.
          this._blast(m.x, m.y, r * TUNING.METEOR_CRATER, null, 'meteor');
          this.emit({ type: 'meteor', x: m.x, y: m.y, r });
        }
      } else {
        m.impactT += dt;
      }
    }
    for (let i = this.meteors.length - 1; i >= 0; i--) {
      if (this.meteors[i].hit && this.meteors[i].impactT > 0.6) this.meteors.splice(i, 1);
    }

    if (!this.event) {
      if (this.time >= this.nextEventAt) this._startEvent();
      return;
    }
    const ev = this.event;
    ev.t += dt;
    if (ev.phase === 'warning') {
      if (ev.t >= ev.warn) {
        ev.phase = 'active'; ev.t = 0;
        this.emit({ type: 'eventStart', event: ev.type });
        if (ev.type === 'goldRush') {
          const n = 28 + Math.floor(this.rng() * 10);
          for (let i = 0; i < n; i++) {
            const o = this._spawnOrb(Math.min(this.radius * 0.86, 2600), true, true);
            o.life = ev.dur;
            o.value = Math.round(TUNING.GOLD_VALUE * (this.twist.orbMult || 1) * 1.15);
          }
        } else if (ev.type === 'resupply') {
          for (let i = 0; i < 3; i++) this._spawnPowerup();
        }
      }
      return;
    }
    if (ev.type === 'collapse') {
      if (this.radiusAt(this.time) > 1700) {
        this.extraShrink = Math.min(this.startRadius * 0.82, this.extraShrink + 34 * dt);
      }
    }
    if (ev.t >= ev.dur) {
      if (ev.type === 'goldRush') this.orbs = this.orbs.filter((o) => !o.temp);
      this.emit({ type: 'eventEnd', event: ev.type });
      this.event = null;
      this.meteors = [];
      const every = (20 + this.rng() * 8) * (this.twist.eventEvery || 1);
      this.nextEventAt = this.time + every;
    }
  }

  _startEvent() {
    const R = this.radius;
    const choices = ['goldRush', 'meteor', 'resupply', 'collapse'].filter((t) => t !== this.lastEventType);
    const type = choices[Math.floor(this.rng() * choices.length)];
    this.lastEventType = type;
    const alive = this.players.filter((p) => p.alive);
    const ev = { type, phase: 'warning', t: 0, warn: type === 'meteor' ? 2.8 : 3.0, dur: 0, countdown: 0 };
    if (type === 'goldRush') ev.dur = 9.5;
    else if (type === 'resupply') ev.dur = 8;
    else if (type === 'collapse') ev.dur = 8;
    else if (type === 'meteor') {
      const base = 5 + Math.min(4, Math.floor(alive.length / 3)) + (this.twist.meteorCount || 0);
      let maxTimer = 0;
      for (let i = 0; i < base; i++) {
        let x, y;
        if (i < Math.min(2, alive.length) && this.rng() < 0.72) {
          const tgt = alive[Math.floor(this.rng() * alive.length)];
          const a = this.rng() * Math.PI * 2, rr = 30 + this.rng() * 95;
          x = tgt.x + Math.cos(a) * rr; y = tgt.y + Math.sin(a) * rr;
        } else {
          const ang = this.rng() * Math.PI * 2, rr = Math.sqrt(this.rng()) * Math.max(60, Math.min(R * 0.82, 2400));
          x = Math.cos(ang) * rr; y = Math.sin(ang) * rr;
        }
        const timer = ev.warn + 0.35 + i * 0.3 + this.rng() * 0.5;
        maxTimer = Math.max(maxTimer, timer);
        this.meteors.push({ x, y, r: 86 + Math.floor(this.rng() * 22), timer, hit: false, impactT: 0 });
      }
      ev.dur = Math.max(ev.warn + 0.6, maxTimer + 0.5);
    }
    this.event = ev;
    this.emit({ type: 'eventWarn', event: type });
  }

  _spawnPowerup(type) {
    if (this.powerups.length >= 4) return;
    const R = this.radius;
    const keys = type ? [type] : POWERUP_KEYS;
    const t = keys[Math.floor(this.rng() * keys.length)];
    const pt = this._orbPoint(Math.max(160, Math.min(R * 0.72, 2200)));
    if (this.players.some((p) => p.alive && hypot(p.x - pt.x, p.y - pt.y) < 140)) {
      pt.x = -pt.x * 0.7; pt.y = -pt.y * 0.7;
    }
    this.powerups.push({ id: this.nextPowerId++, x: pt.x, y: pt.y, type: t, ttl: 19 });
  }

  _updateOrbsAndPickups(dt, R) {
    const spread = this._orbSpread(R);
    const areaFrac = clamp(spread / 3200, 0.05, 1);
    const wantOrbs = Math.max(40, Math.round(TUNING.ORB_COUNT * Math.pow(areaFrac, 1.25) * (this.twist.density || 1)));
    const regular = this.orbs.reduce((n, o) => n + (o.temp ? 0 : 1), 0);
    const missing = wantOrbs - regular;
    if (missing > 0) {
      const n = Math.min(3, Math.ceil(missing * dt * 1.4));
      for (let i = 0; i < n; i++) this._spawnOrb(spread, false, false);
    } else if (missing < -6) {
      let remove = Math.min(3, Math.ceil(-missing * dt * 1.4));
      while (remove-- > 0 && this.orbs.length > 0) {
        let idx = -1, far = -1;
        for (let k = 0; k < 8; k++) {
          const j = Math.floor(this.rng() * this.orbs.length);
          if (this.orbs[j].temp) continue;
          const d = hypot(this.orbs[j].x, this.orbs[j].y);
          if (d > far) { far = d; idx = j; }
        }
        if (idx < 0) break;
        this.orbs.splice(idx, 1);
      }
    }

    const powerEvery = (9.5 + this.rng() * 3.2) * (this.twist.powerEvery || 1);
    if (this.time >= this.nextPowerAt) {
      this._spawnPowerup();
      this.nextPowerAt = this.time + powerEvery * (this.event && this.event.type === 'resupply' ? 0.6 : 1);
    }

    // Orbs: magnet pull and pickups.
    const collected = new Set();
    const players = this.players.filter((p) => p.alive);
    for (const p of players) {
      const magnetR = p.magnet > 0 ? 175 : 0;
      if (magnetR > 0) {
        for (const o of this.orbs) {
          if (collected.has(o.id)) continue;
          const dx = p.x - o.x, dy = p.y - o.y;
          const dd = hypot(dx, dy);
          if (dd > magnetR || dd < 1) continue;
          const cwo = this.owner[this._clampCell(o.x, o.y)];
          if (cwo > 0 && cwo !== p.idx) continue; // don't steal orbs from inside walled land
          const pull = (1 - dd / magnetR) * 330 * dt;
          const nx = o.x + (dx / dd) * pull, ny = o.y + (dy / dd) * pull;
          if (Math.hypot(nx, ny) <= R) { o.x = nx; o.y = ny; }
        }
      }
    }
    for (const o of this.orbs) {
      if (collected.has(o.id)) continue;
      for (const p of players) {
        if (!p.alive) continue;
        if (p.energy >= TUNING.MAX_ENERGY - 0.5) continue;
        const reach = TUNING.PLAYER_R + 11 + (p.magnet > 0 ? 6 : 0);
        if (Math.abs(p.x - o.x) > reach || Math.abs(p.y - o.y) > reach) continue;
        if (hypot(p.x - o.x, p.y - o.y) > reach) continue;
        collected.add(o.id);
        const before = p.energy;
        p.energy = Math.min(TUNING.MAX_ENERGY, p.energy + o.value);
        if (p.energy > p.maxEnergy) p.maxEnergy = p.energy;
        p.orbsCollected++;
        p.comboT = TUNING.COMBO_WINDOW;
        p.combo = Math.min(9, p.combo + 1);
        this.emit({ type: o.type === ORB_TYPES.normal ? 'orb' : 'gold', id: p.id, x: o.x, y: o.y, amount: Math.round(p.energy - before), combo: p.combo });
      }
    }
    if (collected.size) {
      const respawn = this.orbs.reduce((n, o) => n + (collected.has(o.id) && !o.temp ? 1 : 0), 0);
      this.orbs = this.orbs.filter((o) => !collected.has(o.id));
      for (let i = 0; i < respawn; i++) this._spawnOrb(spread, false, false);
    }

    // Power-up pickups.
    for (let i = this.powerups.length - 1; i >= 0; i--) {
      const pw = this.powerups[i];
      for (const p of players) {
        if (!p.alive) continue;
        if (hypot(p.x - pw.x, p.y - pw.y) < TUNING.PLAYER_R + 18) {
          this._applyPowerup(p, pw);
          this.powerups.splice(i, 1);
          break;
        }
      }
    }
  }

  _applyPowerup(p, pw) {
    const conf = POWERUPS[pw.type];
    if (pw.type === 'overdrive') p.overdrive = conf.duration;
    else if (pw.type === 'aegis') { p.aegis = conf.duration; p.shield = Math.max(p.shield, conf.duration); }
    else if (pw.type === 'magnet') p.magnet = conf.duration;
    else if (pw.type === 'surge') {
      const gain = Math.min(36, TUNING.MAX_ENERGY - p.energy);
      p.energy += gain;
      if (p.energy > p.maxEnergy) p.maxEnergy = p.energy;
    }
    this.emit({ type: 'power', id: p.id, power: pw.type, x: pw.x, y: pw.y });
  }

  _resolveCollisions() {
    const alive = this.players.filter((p) => p.alive);
    const minD = TUNING.PLAYER_R * 2 + 2;
    for (let i = 0; i < alive.length; i++) {
      const a = alive[i];
      for (let j = i + 1; j < alive.length; j++) {
        const b = alive[j];
        let dx = b.x - a.x, dy = b.y - a.y;
        const d2 = dx * dx + dy * dy;
        if (d2 >= minD * minD) continue;
        let d = Math.sqrt(d2);
        if (d < 0.01) { dx = 1; dy = 0; d = 1; }
        const nx = dx / d, ny = dy / d;
        const overlap = (minD - d) * 0.5;
        a.x -= nx * overlap; a.y -= ny * overlap;
        b.x += nx * overlap; b.y += ny * overlap;
        // The dashing flag shoves the other one aside a little.
        if (a.dashTime > 0 && b.dashTime <= 0) { b.vx += nx * 90; b.vy += ny * 90; }
        else if (b.dashTime > 0 && a.dashTime <= 0) { a.vx -= nx * 90; a.vy -= ny * 90; }
      }
    }
  }

  /* Storm erosion: the radius only ever shrinks, so only the newly exposed annulus is scanned
   * instead of the full 1600×1600 grid. Lost rim cells feed the same supply-line rule. */
  _erodeStorm(R) {
    const o = this.owner, changed = this.changed;
    const prevR = Math.max(R, Number.isFinite(this._erodeR) ? this._erodeR : R);
    this._erodeR = R;
    if (prevR <= 0 || R >= prevR) return;
    const lost = new Map();
    const lostCellsBy = new Map();
    const R2 = R * R, outer2 = prevR * prevR;
    const step = CELL;
    const gy0 = clamp(Math.floor((-prevR + HALF) / step), 0, N - 1);
    const gy1 = clamp(Math.ceil((prevR + HALF) / step), 0, N - 1);
    for (let gy = gy0; gy <= gy1; gy++) {
      const y = cellY(gy), y2 = y * y;
      if (y2 > outer2) continue;
      const xo = Math.sqrt(Math.max(0, outer2 - y2));
      const xi = y2 < R2 ? Math.sqrt(Math.max(0, R2 - y2)) : 0;
      const row = gy * N;
      // Right side then left side of the annulus.
      let gx0 = clamp(Math.floor((xi + HALF) / step), 0, N - 1);
      let gx1 = clamp(Math.ceil((xo + HALF) / step), 0, N - 1);
      for (let gx = gx0; gx <= gx1; gx++) {
        const i = row + gx, ow = o[i];
        if (ow === 0) continue;
        const x = cellX(gx);
        if (x * x + y2 > R2) {
          o[i] = 0; this.counts[ow]--; changed.add(i);
          lost.set(ow, (lost.get(ow) || 0) + 1);
          let arr = lostCellsBy.get(ow); if (!arr) { arr = []; lostCellsBy.set(ow, arr); } arr.push(i);
        }
      }
      gx0 = clamp(Math.floor((-xo + HALF) / step), 0, N - 1);
      gx1 = clamp(Math.ceil((-xi + HALF) / step), 0, N - 1);
      for (let gx = gx0; gx <= gx1; gx++) {
        const i = row + gx, ow = o[i];
        if (ow === 0) continue;
        const x = cellX(gx);
        if (x * x + y2 > R2) {
          o[i] = 0; this.counts[ow]--; changed.add(i);
          lost.set(ow, (lost.get(ow) || 0) + 1);
          let arr = lostCellsBy.get(ow); if (!arr) { arr = []; lostCellsBy.set(ow, arr); } arr.push(i);
        }
      }
    }
    if (!lost.size) return;
    this.territoryVersion++;
    for (const vIdx of lost.keys()) {
      const v = this.players[vIdx - 1];
      if (!v) continue;
      v.cells = this.counts[vIdx];
    }
    for (const vIdx of lost.keys()) {
      const v = this.players[vIdx - 1];
      if (!v || !v.alive) continue;
      if (this.counts[vIdx] <= 0) { this._eliminate(v, null, 'storm'); continue; }
      this._enforceSupply(vIdx, null, 'storm', lostCellsBy.get(vIdx) || null);
    }
    this._refreshShares();
  }

  _blast(x, y, r, attacker, cause = 'meteor') {
    const o = this.owner, changed = this.changed;
    const r2 = r * r;
    const lost = new Map();
    const lostCellsBy = new Map();
    const gy0 = clamp(Math.floor((y - r + HALF) / CELL), 0, N - 1);
    const gy1 = clamp(Math.ceil((y + r + HALF) / CELL), 0, N - 1);
    for (let gy = gy0; gy <= gy1; gy++) {
      const dy = cellY(gy) - y, dy2 = dy * dy;
      if (dy2 > r2) continue;
      const xo = Math.sqrt(Math.max(0, r2 - dy2));
      const gx0 = clamp(Math.floor((x - xo + HALF) / CELL), 0, N - 1);
      const gx1 = clamp(Math.ceil((x + xo + HALF) / CELL), 0, N - 1);
      const row = gy * N;
      for (let gx = gx0; gx <= gx1; gx++) {
        const i = row + gx;
        const ow = o[i];
        if (ow === 0) continue;
        const dx = cellX(gx) - x;
        if (dx * dx + dy2 > r2) continue;
        o[i] = 0;
        this.counts[ow]--;
        lost.set(ow, (lost.get(ow) || 0) + 1);
        let arr = lostCellsBy.get(ow); if (!arr) { arr = []; lostCellsBy.set(ow, arr); } arr.push(i);
        changed.add(i);
      }
    }
    if (!lost.size) return;
    this.territoryVersion++;
    for (const vIdx of lost.keys()) {
      const v = this.players[vIdx - 1];
      if (!v) continue;
      v.cells = this.counts[vIdx];
    }
    for (const vIdx of lost.keys()) {
      const v = this.players[vIdx - 1];
      if (!v || !v.alive) continue;
      if (this.counts[vIdx] <= 0) { this._eliminate(v, attacker, cause); continue; }
      this._enforceSupply(vIdx, null, cause, lostCellsBy.get(vIdx) || null);
    }
    this._refreshShares();
  }

  _damage(p, amount, attacker, cause) {
    if (!p.alive) return;
    p.energy = Math.max(0, p.energy - amount);
    p.energyLost += amount;
  }

  /* Wipe every remaining cell of an eliminated flag to neutral, returning compact row-runs
   * (used for fade effects and never counted as stolen land or claim energy). */
  _neutralizeLand(victim) {
    const o = this.owner, changed = this.changed, idx = victim.idx;
    const runs = [];
    let cells = 0, sumGX = 0, sumGY = 0;
    let minX = N, maxX = -1, minY = N, maxY = -1;
    for (let gy = 0; gy < N; gy++) {
      const row = gy * N;
      let runStart = -1;
      for (let gx = 0; gx < N; gx++) {
        const i = row + gx;
        if (o[i] === idx) {
          o[i] = 0; changed.add(i);
          if (runStart < 0) runStart = gx;
        } else if (runStart >= 0) {
          const len = gx - runStart;
          runs.push(gy, runStart, len);
          cells += len; sumGX += (runStart + (len - 1) * 0.5) * len; sumGY += gy * len;
          if (runStart < minX) minX = runStart; if (gx - 1 > maxX) maxX = gx - 1;
          if (gy < minY) minY = gy; if (gy > maxY) maxY = gy;
          runStart = -1;
        }
      }
      if (runStart >= 0) {
        const len = N - runStart;
        runs.push(gy, runStart, len);
        cells += len; sumGX += (runStart + (len - 1) * 0.5) * len; sumGY += gy * len;
        if (runStart < minX) minX = runStart; if (N - 1 > maxX) maxX = N - 1;
        if (gy < minY) minY = gy; if (gy > maxY) maxY = gy;
      }
    }
    if (!cells) return { runs: [], cells: 0, x: victim.capX, y: victim.capY, r: 0 };
    this.territoryVersion++;
    const cx = (sumGX / cells + 0.5) * CELL - HALF;
    const cy = (sumGY / cells + 0.5) * CELL - HALF;
    const rx = Math.max(Math.abs(cx - (minX * CELL - HALF)), Math.abs(cx - ((maxX + 1) * CELL - HALF)));
    const ry = Math.max(Math.abs(cy - (minY * CELL - HALF)), Math.abs(cy - ((maxY + 1) * CELL - HALF)));
    return { runs, cells, x: cx, y: cy, r: Math.hypot(rx, ry) };
  }

  /* A legal claim that encloses the capital cell topples the country: the attacker keeps only
   * the enclosed area they actually claimed, while all remaining land of the victim turns neutral. */
  _captureCapital(victim, attacker) {
    if (!victim.alive) return 0;
    const capX = victim.capX, capY = victim.capY;
    const oldCountry = victim.country, oldName = victim.name;
    if (attacker && attacker.alive) attacker.capitalsCaptured = (attacker.capitalsCaptured || 0) + 1;
    const rest = this._eliminate(victim, attacker, 'capital_captured');
    this.emit({
      type: 'capitalCaptured', id: victim.id,
      by: attacker ? attacker.id : null,
      x: capX, y: capY, oldX: capX, oldY: capY,
      runs: rest ? rest.runs : [], cells: rest ? rest.cells : 0, place: victim.place,
      country: oldCountry, name: oldName,
      byCountry: attacker ? attacker.country : '', byName: attacker ? attacker.name : '',
    });
    return rest ? rest.cells : 0;
  }

  _eliminate(victim, attacker, cause) {
    if (!victim.alive) return null;
    const aliveBefore = this.players.filter((p) => p.alive).length;
    const killer = attacker && attacker !== victim ? attacker : null;
    victim.eliminatedBy = killer ? killer.id : null;
    victim.eliminatedByName = killer ? killer.name : '';
    victim.eliminatedByCountry = killer ? killer.country : '';
    victim.eliminatedCause = cause || (killer ? 'annexed' : 'zone');
    victim._capThreatBy = 0; victim._capThreatStart = 0; victim._capThreatUntil = 0; victim._capThreatConfirmed = false;
    let wasLeader = true;
    for (const q of this.players) {
      if (q !== victim && q.alive && q.cells > victim.cells) { wasLeader = false; break; }
    }
    if (killer && killer.alive) {
      killer.kills++;
      if (wasLeader) killer.leaderKills = (killer.leaderKills || 0) + 1;
    }
    // Resolve Rivalry challenges aimed at this victim: direct cut/annex/capital capture by the
    // challenger completes it; elimination by anyone else ends it with no penalty.
    for (const q of this.players) {
      if (!q.alive || !q.rivalry || q.rivalry.targetId !== victim.id) continue;
      if (q === killer && (cause === 'cut' || cause === 'annexed' || cause === 'capital_captured')) this._completeRivalry(q, cause);
      else this._endRivalry(q, 'targetGone');
    }
    if (victim.rivalry) this._endRivalry(victim, 'failed');
    victim.alive = false;
    victim.energy = 0;
    if (this.longPlay) {
      // Long play: elimination is temporary. Keep the flag in the same room and bring it back
      // shortly on a fresh plot; no immunity or protection is granted on respawn.
      victim.place = 0;
      victim.respawnAt = this.time + this.respawnDelay;
    } else {
      victim.place = Math.max(1, aliveBefore);
    }
    victim.eliminatedAt = this.time;
    victim.dashTime = 0; victim.shield = 0; victim.aegis = 0;
    this._clearTrail(victim);
    // Any land still registered to the victim becomes neutral.
    const neutral = this._neutralizeLand(victim);
    this.counts[victim.idx] = 0;
    victim.cells = 0;
    this._refreshShares();
    victim.share = 0;
    this.emit({
      type: 'eliminate', id: victim.id, by: killer ? killer.id : null, cause,
      byName: killer ? killer.name : '', byCountry: killer ? killer.country : '',
      wasLeader, leaderKill: !!(killer && wasLeader),
      x: victim.x, y: victim.y, place: victim.place, country: victim.country, name: victim.name,
    });
    return neutral;
  }

  /* Measurable capital defence: an enemy trail lingers near our capital, then disappears without
   * the capital falling. Tracked with the same public state every player already sees. */
  _updateCapitalThreats(dt) {
    this._threatT -= dt;
    if (this._threatT > 0) return;
    this._threatT = 0.2;
    const now = this.time, radius = TUNING.CAPITAL_SIEGE_R;
    for (const v of this.players) {
      if (!v.alive) continue;
      if (v._capThreatBy) {
        const by = this.players[v._capThreatBy - 1];
        let still = false;
        if (by && by.alive && by.trail.length >= 2 &&
          v.capX >= by.trailMinX - radius && v.capX <= by.trailMaxX + radius &&
          v.capY >= by.trailMinY - radius && v.capY <= by.trailMaxY + radius) {
          if (this._distToTrail(v.capX, v.capY, by.trail, by) <= radius) still = true;
        }
        if (still) {
          v._capThreatConfirmed = true;
          v._capThreatUntil = now + 0.45;
          continue;
        }
        // Keep the episode alive briefly so a flickering trail does not split one siege into many.
        if (now < (v._capThreatUntil || 0)) continue;
        const dur = now - (v._capThreatStart || now);
        if (v._capThreatConfirmed && dur >= 0.3 && this.owner[v.capGy * N + v.capGx] === v.idx) {
          v.capitalDefenses = (v.capitalDefenses || 0) + 1;
          this.emit({
            type: 'capitalDefended', id: v.id, by: by ? by.id : null, x: v.capX, y: v.capY,
            country: v.country, byCountry: by ? by.country : '', byName: by ? by.name : '',
          });
        }
        v._capThreatBy = 0; v._capThreatStart = 0; v._capThreatUntil = 0; v._capThreatConfirmed = false;
      }
      let threat = null, td = radius + 1;
      for (const e of this.players) {
        if (!e.alive || e === v || e.trail.length < 2) continue;
        if (v.capX < e.trailMinX - radius || v.capX > e.trailMaxX + radius ||
          v.capY < e.trailMinY - radius || v.capY > e.trailMaxY + radius) continue;
        const d = this._distToTrail(v.capX, v.capY, e.trail, e);
        if (d <= radius && d < td) { td = d; threat = e; }
      }
      if (threat) {
        v._capThreatBy = threat.idx;
        v._capThreatStart = now;
        v._capThreatUntil = now + 0.45;
        v._capThreatConfirmed = false;
      }
    }
  }

  /* Long play: pick a fair free plot inside the current ring for a returning flag. Prefers an
   * unowned square away from rivals; shrinks the plot if the arena is crowded and only as a last
   * resort (fully crowded arena) takes a small plot with the fewest existing cells, never a capital. */
  _respawnSquare(p) {
    const R = this.radius;
    const rMax = Math.max(160, R - 70);
    const caps = new Set();
    for (const e of this.players) if (e !== p && e.alive) caps.add((e.capGy || 0) * N + (e.capGx || 0));
    const halves = [TUNING.HOME_HALF, 5, 4];
    let fallback = null, fallbackScore = -1e9;
    const limit2 = (R - 34) * (R - 34);
    for (const half of halves) {
      const sq = half * 2;
      let best = null, bestScore = -1e9;
      for (let attempt = 0; attempt < 120; attempt++) {
        const a = this.rng() * Math.PI * 2;
        const rr = Math.sqrt(this.rng()) * Math.max(70, rMax - CELL * half * 1.6);
        const hx = Math.cos(a) * rr, hy = Math.sin(a) * rr;
        const gx0 = Math.floor((hx + HALF) / CELL) - half;
        const gy0 = Math.floor((hy + HALF) / CELL) - half;
        if (gx0 < 1 || gy0 < 1 || gx0 + sq >= N || gy0 + sq >= N) continue;
        let occupied = 0, blocked = false;
        for (let dy = 0; dy < sq && !blocked; dy++) {
          const gy = gy0 + dy;
          for (let dx = 0; dx < sq; dx++) {
            const gx = gx0 + dx, i = gy * N + gx;
            if (caps.has(i)) { blocked = true; break; }
            const x = cellX(gx), y = cellY(gy);
            if (x * x + y * y > limit2) { blocked = true; break; }
            if (this.owner[i] !== 0) occupied++;
          }
        }
        if (blocked) continue;
        const cx = (gx0 + half) * CELL - HALF, cy = (gy0 + half) * CELL - HALF;
        let far = 1e9;
        for (const e of this.players) {
          if (e === p || !e.alive) continue;
          far = Math.min(far, hypot(cx - e.x, cy - e.y), hypot(cx - e.capX, cy - e.capY));
        }
        const centrality = 1 - clamp(rr / Math.max(1, rMax), 0, 1);
        const sc = Math.min(far, 760) + centrality * 80 + this.rng() * 55 - occupied * 900;
        if (occupied === 0) {
          if (sc > bestScore) { bestScore = sc; best = { gx0, gy0, half }; }
        } else if (half === 4 && sc > fallbackScore) {
          fallbackScore = sc; fallback = { gx0, gy0, half };
        }
      }
      if (best) return best;
    }
    return fallback;
  }

  _respawnPlayer(p) {
    if (!p || p.alive || this.state !== 'playing') return false;
    const spot = this._respawnSquare(p);
    if (!spot) return false;
    const half = spot.half, sq = half * 2, gx0 = spot.gx0, gy0 = spot.gy0;
    let sx = 0, sy = 0, count = 0;
    for (let dy = 0; dy < sq; dy++) {
      for (let dx = 0; dx < sq; dx++) {
        const gx = gx0 + dx, gy = gy0 + dy, i = gy * N + gx;
        const prev = this.owner[i];
        if (prev !== p.idx) {
          if (prev > 0) {
            this.counts[prev] = Math.max(0, this.counts[prev] - 1);
            const pv = this.players[prev - 1];
            if (pv) pv.cells = this.counts[prev];
          }
          this.counts[p.idx]++;
          this.owner[i] = p.idx;
          this.changed.add(i);
        }
        sx += cellX(gx); sy += cellY(gy); count++;
      }
    }
    this.counts[p.idx] = count;
    this.territoryVersion++;
    p.cells = count;
    if (count > (p.maxCells || 0)) p.maxCells = count;
    p.x = sx / count; p.y = sy / count;
    p.angle = (Math.atan2(-p.y, -p.x) || 0) + (this.rng() - 0.5) * 0.6;
    p._prevX = p.x; p._prevY = p.y;
    p._idleX = p.x; p._idleY = p.y;
    p._landX = p.x; p._landY = p.y; p._landKnown = true; p._offLand = false;
    p._hasExit = false; p._exitX = 0; p._exitY = 0;
    p.trail.length = 0; p.trailLen = 0; p.trailT = 0;
    p.trailMinX = p.trailMaxX = p.x; p.trailMinY = p.trailMaxY = p.y;
    p.trailSeq = (p.trailSeq || 0) + 1;
    this._setCapitalCell(p, gx0 + half - 1, gy0 + half - 1);
    const startEnergy = Math.max(TUNING.START_ENERGY, this.twist.startEnergy || TUNING.START_ENERGY);
    p.alive = true; p.place = 0; p.respawnAt = 0; p.respawns = (p.respawns || 0) + 1;
    p.energy = startEnergy; p.maxEnergy = Math.max(p.maxEnergy || 0, p.energy);
    p.eliminatedAt = 0; p.eliminatedBy = null; p.eliminatedByName = ''; p.eliminatedByCountry = ''; p.eliminatedCause = '';
    p.shield = 0; p.shieldCd = 0; p.dashCd = 0; p.dashTime = 0; p.dashDx = 1; p.dashDy = 0;
    p.overdrive = 0; p.aegis = 0; p.magnet = 0; p.hitFlash = 0; p.recallT = 0; p._cutBlockCd = 0;
    p.vx = 0; p.vy = 0;
    p._capThreatBy = 0; p._capThreatStart = 0; p._capThreatUntil = 0; p._capThreatConfirmed = false;
    p._grudgeIdx = 0; p._grudgeT = 0;
    p._lostSpots = [];
    p.rivalry = null; p.rivalryCd = 0;
    p.input.x = 0; p.input.y = 0; p.input.dash = false; p.input.shield = false;
    // Bots (and autopilot humans) get fresh AI state with the same persona and shared rules.
    if (p.isBot || p.autoPilot) p.bot = this._createBotAI(p.bot && p.bot.profile ? p.bot.profile : null);
    else p.bot = null;
    this._refreshShares();
    this.emit({ type: 'respawn', id: p.id, x: p.x, y: p.y, country: p.country, name: p.name, respawns: p.respawns, cells: count });
    return true;
  }

  _updateRespawns() {
    if (!this.longPlay) return;
    for (const p of this.players) {
      if (p.alive || !(p.respawnAt > 0) || this.time < p.respawnAt) continue;
      if (!this._respawnPlayer(p)) p.respawnAt = this.time + 0.35; // arena momentarily packed; retry shortly
    }
  }

  _endRound(reason, winnerId) {
    if (this.state !== 'playing') return;
    this.state = 'ended';
    this.endReason = reason;
    this.endedAt = this.time;
    this.winnerId = winnerId;
    const alive = this.players.filter((p) => p.alive).sort((a, b) => this._cmpAlive(a, b));
    alive.forEach((p, i) => { p.place = i + 1; });
    // Flags waiting to respawn in long play have no place yet: rank them after the survivors.
    let nextPlace = alive.length + 1;
    for (const p of this.players) if (!p.alive && !(p.place > 0)) p.place = nextPlace++;
    this.emit({ type: 'end', reason, winnerId });
  }

  /* For tests: finish immediately. */
  finish(reason = 'time') {
    const alive = this.players.filter((p) => p.alive).sort((a, b) => this._cmpAlive(a, b));
    alive.forEach((p, i) => { p.place = i + 1; });
    const dead = this.players.filter((p) => !p.alive).sort((a, b) => (a.place || 999) - (b.place || 999));
    const winner = alive[0] || dead[0];
    this._endRound(reason, winner ? winner.id : null);
  }
}
