/*
 * NATIONS.IO — shared deterministic arena simulation.
 * This module is pure JavaScript (no DOM) and runs both in the browser
 * (solo rounds, prediction) and in Node.js (authoritative multiplayer server).
 */

export const COUNTRY_IDS = [
  'sy', 'sa', 'eg', 'ae', 'qa', 'kw', 'jo', 'lb', 'iq', 'om', 'ma', 'dz', 'tn',
  'tr', 'de', 'fr', 'it', 'es', 'pt', 'gb', 'nl', 'ch', 'at', 'pl', 'ro', 'gr', 'ua', 'ru',
  'se', 'no', 'dk', 'fi', 'us', 'ca', 'br', 'mx', 'ar',
  'jp', 'kr', 'cn', 'in', 'pk', 'id', 'ng', 'ke', 'za', 'au',
];

export const BOT_NAMES = [
  'Zayn', 'Lina', 'Omar', 'Yara', 'Sami', 'Hala', 'Faris', 'Maya', 'Tariq', 'Dana', 'Jad', 'Rasha',
  'Bilal', 'Salma', 'Kareem', 'Layla', 'Hamza', 'Reem', 'Nasser', 'Aya', 'Fadi', 'Mona', 'Rami', 'Nour',
  'Idris', 'Sera', 'Adel', 'Lamar', 'Hadi', 'Jana', 'Qasim', 'Dalia', 'Amir', 'Farah', 'Sultan', 'Zina',
];

export const TUNING = {
  MAX_ENERGY: 180,
  START_ENERGY: 44,
  DASH_COST: 11,
  DASH_CD: 1.25,
  DASH_TIME: 0.3,
  DASH_IMPULSE: 660,
  SHIELD_COST: 18,
  SHIELD_CD: 4.2,
  SHIELD_TIME: 2.6,
  ACCEL: 2650,
  DRAG: 6.6,
  ORB_VALUE: 3,
  GOLD_VALUE: 9,
  START_RADIUS: 900,
  MIN_RADIUS: 135,
  SHRINK_TIME: 162,
  END_TIME: 172,
  OUT_DRAIN: 7,
  METEOR_DAMAGE: 15,
  COMBO_WINDOW: 3.2,
  PLAYER_BASE_R: 20,
  PLAYER_R_SCALE: 2.42,
  FLAG_RATIO: 0.64,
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
  energyRush: { orbMult: 1.25, density: 1.22, color: '#7dffb2' },
  swiftBlades: { dashCost: 9, dashCd: 0.96, stealMult: 1.1, color: '#6ee7ff' },
  fortress: { shieldTime: 3.5, shieldCost: 15, color: '#a5b4fc' },
  goldenHour: { goldChance: 0.2, powerEvery: 0.62, color: '#ffd166' },
  tightArena: { startRadius: 790, shrinkTime: 140, color: '#ff8a8a' },
  giants: { startEnergy: 62, color: '#f0abfc' },
  meteorSeason: { eventEvery: 0.64, meteorCount: 2, color: '#ff9f43' },
};
export const TWIST_KEYS = Object.keys(TWISTS);

export const DIFFICULTY = {
  easy: { reaction: 0.52, aggression: 0.4, shieldSkill: 0.28, prediction: 0.12, dashSkill: 0.42, edgeCare: 0.7, label: 'Easy' },
  normal: { reaction: 0.3, aggression: 0.62, shieldSkill: 0.58, prediction: 0.38, dashSkill: 0.62, edgeCare: 0.85, label: 'Normal' },
  hard: { reaction: 0.15, aggression: 0.82, shieldSkill: 0.84, prediction: 0.68, dashSkill: 0.82, edgeCare: 1, label: 'Hard' },
  insane: { reaction: 0.065, aggression: 0.93, shieldSkill: 0.96, prediction: 0.9, dashSkill: 0.94, edgeCare: 1, label: 'Insane' },
};

const BOT_PROFILES = ['raider', 'tactician', 'forager', 'survivor', 'trickster'];
const BOT_GRACE = 4.0; // opening seconds during which bots only defend, never hunt players
const ORB_TYPES = { normal: 0, gold: 1, tempGold: 2 };

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const hypot = Math.hypot;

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

export function radiusForEnergy(energy) {
  return TUNING.PLAYER_BASE_R + Math.sqrt(Math.max(0, energy)) * TUNING.PLAYER_R_SCALE;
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
    this.endOnHumanDeath = opts.endOnHumanDeath ?? (this.humans.length === 1 && this.botCount > 0);
    this.cheatDebug = false;

    this.startRadius = this.twist.startRadius || TUNING.START_RADIUS;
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
    this.nextEventAt = 11 + this.rng() * 6;
    this.nextPowerAt = 4 + this.rng() * 3;
    this.nextOrbId = 1;
    this.nextPowerId = 1;
    this.lastEventType = null;
    this.aliveCount = 0;
    this.totalHumans = this.humans.length;
    this.humanIds = new Set(this.humans.map((h) => String(h.id)));

    this._createPlayers();
    this._seedOrbs();
    this._setupBots();
    this.aliveCount = this.players.filter((p) => p.alive).length;
  }

  /* ------------------------------------------------------------------ setup */

  _createPlayers() {
    const usedNames = new Set();
    const usedCountries = new Set();
    const humans = this.humans.map((h, i) => {
      const name = this._cleanName(h.name, `Player ${i + 1}`);
      usedNames.add(name.toLowerCase());
      const country = this._cleanCountry(h.country, usedCountries);
      usedCountries.add(country);
      return {
        id: String(h.id ?? `h${i + 1}`), name, country,
        isBot: false, isHuman: true,
        energy: TUNING.START_ENERGY, alive: true, x: 0, y: 0, vx: 0, vy: 0, angle: 0,
        shield: 0, shieldCd: 0, dashCd: 0, dashTime: 0, dashDx: 1, dashDy: 0,
        overdrive: 0, aegis: 0, magnet: 0, hitFlash: 0, place: 0,
        kills: 0, orbsCollected: 0, energyStolen: 0, energyLost: 0, dashes: 0, dashHits: 0,
        shieldBlocks: 0, combo: 0, comboT: 0, aliveTime: 0, maxEnergy: TUNING.START_ENERGY,
        input: { x: 0, y: 0, dash: false, shield: false },
        bot: null,
      };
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
      bots.push({
        id: `b${i + 1}`, name, country, isBot: true, isHuman: false,
        energy: TUNING.START_ENERGY, alive: true, x: 0, y: 0, vx: 0, vy: 0, angle: 0,
        shield: 0, shieldCd: 0, dashCd: 0, dashTime: 0, dashDx: 1, dashDy: 0,
        overdrive: 0, aegis: 0, magnet: 0, hitFlash: 0, place: 0,
        kills: 0, orbsCollected: 0, energyStolen: 0, energyLost: 0, dashes: 0, dashHits: 0,
        shieldBlocks: 0, combo: 0, comboT: 0, aliveTime: 0, maxEnergy: TUNING.START_ENERGY,
        input: { x: 0, y: 0, dash: false, shield: false },
        bot: null,
      });
    }

    this.players = [...humans, ...bots];
    const startEnergy = (this.twist.startEnergy || TUNING.START_ENERGY);
    const n = this.players.length;
    const golden = Math.PI * (3 - Math.sqrt(5));
    this.players.forEach((p, i) => {
      p.energy = startEnergy;
      p.maxEnergy = Math.max(p.energy, TUNING.START_ENERGY);
      p.radius = radiusForEnergy(p.energy);
      let placed = false;
      for (let attempt = 0; attempt < 40 && !placed; attempt++) {
        const a = i * golden + this.rng() * 0.9 + attempt * 0.7;
        const rr = Math.sqrt(0.12 + this.rng() * 0.55) * this.startRadius * 0.82;
        const x = Math.cos(a) * rr;
        const y = Math.sin(a) * rr;
        const clash = this.players.some((o) => o !== p && o.x === 0 && o.y === 0);
        if (!clash && this.players.every((o) => o === p || hypot(o.x - x, o.y - y) > 190)) {
          p.x = x; p.y = y; placed = true;
        }
      }
      if (!placed) {
        const a = i * golden;
        p.x = Math.cos(a) * this.startRadius * 0.55;
        p.y = Math.sin(a) * this.startRadius * 0.55;
      }
      p.angle = Math.atan2(-p.y, -p.x) + Math.PI;
    });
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

  _seedOrbs() {
    const count = Math.round((250 + (this.players.length - 2) * 2) * (this.twist.density || 1));
    for (let i = 0; i < count; i++) this._spawnOrb(this.startRadius * 0.93, false, false);
  }

  _spawnOrb(maxR, temp = false, forceGold = false) {
    const ang = this.rng() * Math.PI * 2;
    const rr = Math.sqrt(this.rng()) * Math.max(80, maxR);
    const goldChance = this.twist.goldChance || 0.085;
    const isGold = forceGold || this.rng() < goldChance;
    const type = temp ? ORB_TYPES.tempGold : isGold ? ORB_TYPES.gold : ORB_TYPES.normal;
    const orb = {
      id: this.nextOrbId++, x: Math.cos(ang) * rr, y: Math.sin(ang) * rr, type,
      value: isGold || temp ? TUNING.GOLD_VALUE : TUNING.ORB_VALUE,
      temp, life: temp ? 10.5 : 0, phase: this.rng() * Math.PI * 2,
    };
    if (!temp && (this.twist.orbMult || 1) !== 1) orb.value = Math.round(orb.value * this.twist.orbMult);
    this.orbs.push(orb);
    return orb;
  }

  _orbPoint(maxR) {
    const ang = this.rng() * Math.PI * 2;
    const rr = Math.sqrt(this.rng()) * Math.max(70, maxR);
    return { x: Math.cos(ang) * rr, y: Math.sin(ang) * rr };
  }

  /* -------------------------------------------------------------------- bots */

  _setupBots() {
    for (const p of this.players) {
      if (p.isBot) p.bot = this._createBotAI();
    }
  }

  _createBotAI() {
    const profile = BOT_PROFILES[Math.floor(this.rng() * BOT_PROFILES.length)];
    const d = this.diff;
    const quality = 0.82 + this.rng() * 0.36;
    return {
      profile,
      reaction: d.reaction * (0.8 + this.rng() * 0.45),
      aggression: clamp(d.aggression * quality * (profile === 'raider' ? 1.18 : profile === 'survivor' ? 0.82 : 1), 0.2, 1),
      shieldSkill: clamp(d.shieldSkill * quality * (profile === 'tactician' ? 1.1 : 1), 0.1, 1),
      prediction: clamp(d.prediction * quality, 0, 0.98),
      dashSkill: clamp(d.dashSkill * quality, 0.15, 1),
      edgeCare: d.edgeCare,
      thinkT: this.rng() * 0.25,
      intent: { type: 'orb', x: 0, y: 0, enemyId: null },
      targetOrbId: null,
      orbitSide: this.rng() < 0.5 ? 1 : -1,
      strafeT: 0,
      wantShield: false,
      shieldReason: null,
      lastThreatId: null,
      dashDelay: 0,
      roamT: 0,
      roamX: 0,
      roamY: 0,
      afterDashT: 0,
    };
  }

  _botThink(b, R) {
    const ai = b.bot;
    const d = this.diff;
    const distC = hypot(b.x, b.y);
    const shielded = (o) => o.shield > 0 || o.aegis > 0;
    const enemies = this.players.filter((o) => o.alive && o !== b);
    let threat = null;
    let threatD = 1e9;
    let dangerDash = false;
    for (const e of enemies) {
      const dx = b.x - e.x, dy = b.y - e.y;
      const dd = hypot(dx, dy) || 1;
      const dashReach = e.dashTime > 0 ? 320 : 210;
      if (dd < dashReach * ai.edgeCare) {
        // A dashing enemy heading towards us is the most urgent threat.
        if (e.dashTime > 0) {
          const dot = (e.dashDx * -dx + e.dashDy * -dy) / dd;
          if (dot > 0.35 && dd < 300) { dangerDash = true; if (!threat || dd < threatD) { threat = e; threatD = dd; } }
        }
        if (dd < threatD) { threat = e; threatD = dd; }
      }
    }
    ai.wantShield = false;
    ai.shieldReason = null;

    // Shield decisions: block incoming dash, avoid a meteor, or protect low energy.
    if (dangerDash && b.shield <= 0 && b.aegis <= 0 && b.shieldCd <= 0 && b.energy >= this._shieldCost() && this.rng() < ai.shieldSkill) {
      ai.wantShield = true; ai.shieldReason = 'dash';
    }
    for (const m of this.meteors) {
      if (m.hit) continue;
      const dm = hypot(m.x - b.x, m.y - b.y);
      if (dm < m.r + 30 && m.timer < 1.25 && b.shield <= 0 && b.aegis <= 0 && b.shieldCd <= 0 && b.energy >= this._shieldCost() + 6 && this.rng() < ai.shieldSkill * 0.95) {
        ai.wantShield = true; ai.shieldReason = 'meteor';
      }
    }
    if (threat && threat.energy > b.energy * 1.15 && threatD < 150 && b.energy < 26 && b.shieldCd <= 0 && b.shield <= 0 && b.energy >= this._shieldCost() && this.rng() < ai.shieldSkill) {
      ai.wantShield = true; ai.shieldReason = 'low';
    }
    // Skilled bots sometimes pre-shield while hunting a dangerous target in range.
    if (!ai.wantShield && threat && ai.lastThreatId === threat.id && threatD < 165 && threat.energy > b.energy * 0.8 && b.shield <= 0 && b.shieldCd <= 0 && b.energy >= this._shieldCost() + 22 && this.rng() < (ai.shieldSkill - 0.45) * 0.6) {
      ai.wantShield = true; ai.shieldReason = 'duel';
    }
    ai.lastThreatId = threat ? threat.id : null;

    // Safety first: arena edge and meteor zones.
    if (distC > R - 62 * ai.edgeCare) {
      const ux = -b.x / (distC || 1), uy = -b.y / (distC || 1);
      const urgent = distC > R - 22;
      ai.intent = { type: 'safe', x: ux * 200 + b.x, y: uy * 200 + b.y, enemyId: null };
      if (urgent && b.shieldCd <= 0 && b.shield <= 0 && b.energy >= this._shieldCost() + 14 && b.energy > 30 && this.rng() < ai.shieldSkill * 0.55) ai.wantShield = true;
      return;
    }
    for (const m of this.meteors) {
      if (m.hit) continue;
      const dx = b.x - m.x, dy = b.y - m.y;
      const dd = hypot(dx, dy);
      if (dd < m.r + b.radius + 16 && m.timer < 2.4) {
        const ux = dd > 1 ? dx / dd : 1, uy = dd > 1 ? dy / dd : 0;
        ai.intent = { type: 'safe', x: b.x + ux * 250, y: b.y + uy * 250, enemyId: null };
        return;
      }
    }

    const lowEnergy = b.energy < (ai.profile === 'survivor' ? 44 : 34);
    let bestOrb = null, bestOrbScore = -1e9;
    const magnetic = b.magnet > 0;
    for (const o of this.orbs) {
      const dd = hypot(o.x - b.x, o.y - b.y);
      if (dd > 700 + b.magnet * 20) continue;
      let score = -dd;
      if (o.type === ORB_TYPES.gold) score += 150 + (this.event && this.event.type === 'goldRush' ? 120 : 0);
      if (o.temp) score += 70;
      if (lowEnergy) score += dd * -0.08;
      // Avoid orbs deep inside the zone where a stronger enemy is camping.
      if (threat && threat.energy > b.energy * 1.15 && dd < threatD + 160) score -= 90;
      if (magnetic) score += 40;
      if (score > bestOrbScore) { bestOrbScore = score; bestOrb = o; }
    }

    let bestPower = null, bestPowerD = 1e9;
    for (const pw of this.powerups) {
      const dd = hypot(pw.x - b.x, pw.y - b.y);
      let gain = 520;
      if (pw.type === 'surge' && b.energy > 160) gain = 140;
      if (pw.type === 'aegis' && b.shieldCd < 1) gain = 380;
      if (dd - gain < bestPowerD) { bestPowerD = dd - gain; bestPower = pw; }
    }
    if (bestPower && bestPowerD < (threat ? 110 : 260) && !lowEnergy) {
      ai.intent = { type: 'power', powerId: bestPower.id, x: bestPower.x, y: bestPower.y, enemyId: null };
      return;
    }

    // Pick a fight only when it makes sense. Bots hold their fire for the
    // opening seconds so nobody loses a flag to spawn luck before they can react.
    let target = null, targetScore = -1e9;
    const wantFight = this.time >= BOT_GRACE && b.energy > (lowEnergy ? 999 : 30) && !(ai.profile === 'forager' && b.energy < 70);
    if (wantFight) {
      for (const e of enemies) {
        const dd = hypot(e.x - b.x, e.y - b.y) || 1;
        if (dd > 560) continue;
        // Predicted closing distance
        const relSpeed = hypot(b.vx - e.vx, b.vy - e.vy);
        let score = (b.energy - e.energy) * 1.25 + (e.energy * 0.35) - dd * 0.82;
        if (shielded(e)) score -= 130 + e.shield * 25;
        if (e.overdrive > 0) score -= 70;
        if (e.dashTime > 0) score -= 60;
        if (dd < 230 && b.dashCd <= 0.05) score += 95;
        const ed = hypot(e.x, e.y);
        if (ed > R - 80) score += 80; // cornered prey
        if (e.energy < 20) score += 140;
        score *= ai.aggression;
        if (dd > 460) score -= 90;
        score -= relSpeed * 0.02;
        if (score > targetScore) { targetScore = score; target = e; }
      }
    }

    const threshold = 58 + (1 - ai.aggression) * 80;
    if (target && targetScore > threshold) {
      // Circle at a comfortable distance, then strike when dash is ready.
      const dx = target.x - b.x, dy = target.y - b.y;
      const dd = hypot(dx, dy) || 1;
      const ux = dx / dd, uy = dy / dd;
      const wantRange = target.dashCd > 0.2 ? 82 : 118;
      let tx, ty;
      if (dd > wantRange + 26) {
        tx = target.x - ux * wantRange * 0.5 + -uy * ai.orbitSide * 24;
        ty = target.y - uy * wantRange * 0.5 + ux * ai.orbitSide * 24;
      } else {
        tx = target.x - uy * ai.orbitSide * 70 - ux * wantRange * 0.55;
        ty = target.y + ux * ai.orbitSide * 70 - uy * wantRange * 0.55;
      }
      ai.intent = { type: 'enemy', enemyId: target.id, x: tx, y: ty };
      return;
    }

    // Low or threatened -> run to a safer, orb-rich area.
    if (threat && (lowEnergy || threat.energy > b.energy * 1.25) && threatD < 200) {
      const awayX = (b.x - threat.x) / (threatD || 1);
      const awayY = (b.y - threat.y) / (threatD || 1);
      const cx = -b.x, cy = -b.y;
      const cxD = hypot(cx, cy) || 1;
      const mix = 0.72;
      ai.intent = { type: 'retreat', x: b.x + awayX * 260 + (cx / cxD) * 140 * mix, y: b.y + awayY * 260 + (cy / cxD) * 140 * mix, enemyId: null };
      return;
    }

    if (bestOrb) {
      // If we can reach it with a snap dash, skilled bots occasionally do it.
      ai.intent = { type: 'orb', orbId: bestOrb.id, x: bestOrb.x, y: bestOrb.y, enemyId: null };
      return;
    }

    // Roam toward the center, where fresh orbs and action live.
    if (ai.roamT <= 0 || hypot(ai.roamX - b.x, ai.roamY - b.y) < 60) {
      ai.roamT = 1.5 + this.rng() * 1.5;
      const pt = this._orbPoint(R * 0.55);
      ai.roamX = pt.x; ai.roamY = pt.y;
    }
    ai.intent = { type: 'roam', x: ai.roamX, y: ai.roamY, enemyId: null };
  }

  _botControl(b, dt, R) {
    if (!b.bot) b.bot = this._createBotAI();
    const ai = b.bot;
    ai.thinkT -= dt;
    ai.roamT -= dt;
    ai.strafeT -= dt;
    const inp = b.input;
    inp.x = 0; inp.y = 0; inp.dash = false; inp.shield = false;
    if (ai.thinkT <= 0) {
      ai.thinkT = Math.max(0.04, ai.reaction * (0.72 + this.rng() * 0.62));
      this._botThink(b, R);
      if (ai.thinkT < 0.1) ai.thinkT = 0.1; // human-like reaction floor
    }
    const intent = ai.intent;
    let tx = intent.x, ty = intent.y;
    if (intent.type === 'enemy') {
      const e = this.players.find((p) => p.id === intent.enemyId);
      if (!e || !e.alive) {
        ai.thinkT = 0; return;
      }
      tx = intent.x; ty = intent.y;
    } else if (intent.type === 'orb') {
      const o = this.orbs.find((q) => q.id === intent.orbId);
      if (o) { tx = o.x; ty = o.y; } else ai.thinkT = 0;
    } else if (intent.type === 'power') {
      const pw = this.powerups.find((q) => q.id === intent.powerId);
      if (pw) { tx = pw.x; ty = pw.y; } else ai.thinkT = 0;
    }
    let dx = tx - b.x, dy = ty - b.y;
    const dl = hypot(dx, dy);
    if (dl > 0.5) { dx /= dl; dy /= dl; } else { dx = 0; dy = 0; }

    // Soft edge avoidance every frame.
    const distC = hypot(b.x, b.y);
    const edge = R - 26;
    if (distC > edge - 55) {
      const w = clamp((distC - (edge - 55)) / 55, 0, 1) * 1.8;
      const inwardX = -b.x / (distC || 1), inwardY = -b.y / (distC || 1);
      dx += inwardX * w; dy += inwardY * w;
    }
    const l = hypot(dx, dy);
    if (l > 0) { inp.x = dx / l; inp.y = dy / l; } else { inp.x = 0; inp.y = 0; }

    // Shield pulse
    if (ai.wantShield) {
      ai.wantShield = false;
      if (b.shield <= 0 && b.aegis <= 0 && b.shieldCd <= 0 && b.energy >= this._shieldCost()) {
        inp.shield = true;
      }
    }

    // Dash logic against players.
    if (intent.type === 'enemy' && this.time >= BOT_GRACE) {
      const e = this.players.find((p) => p.id === intent.enemyId);
      if (e && e.alive) {
        const lead = ai.prediction * 0.34;
        const px = e.x + e.vx * lead, py = e.y + e.vy * lead;
        const ex = px - b.x, ey = py - b.y;
        const ed = hypot(ex, ey) || 1;
        const reach = 104 + b.radius + e.radius * 0.5 + ai.dashSkill * 52;
        const canPay = b.energy >= this._dashCost() + 9 || e.energy < 14;
        const enemyOpen = !(e.shield > 0 || e.aegis > 0);
        const favorable = e.energy <= b.energy * 1.08 || b.overdrive > 0 || e.energy < 16 || e.energy < b.energy * 1.35 && ai.aggression > 0.8;
        if (b.dashCd <= 0 && b.dashTime <= 0 && canPay && enemyOpen && favorable && ed < reach) {
          // Require a minimum success roll scaled by dashSkill; failed rolls wait and try again next think.
          if (this.rng() < 0.35 + ai.dashSkill * 0.65) {
            const aim = clamp((reach - ed) / 90, 0, 1);
            const ax = ex / ed, ay = ey / ed;
            inp.x = ax; inp.y = ay; inp.dash = true;
            ai.afterDashT = 0.36;
            ai.thinkT = Math.min(ai.thinkT, Math.max(0.08, ai.reaction * 0.6));
            return;
          }
        }
      }
    } else if (intent.type === 'orb' || intent.type === 'roam' || intent.type === 'power') {
      // Fast rotations: use a dash to a far target only when it is safe and energy is healthy.
      ai.dashDelay -= dt;
      if (ai.dashDelay <= 0 && b.dashCd <= 0 && b.dashTime <= 0 && b.energy > 62 && dl > 330 && dl < 560 && ai.dashSkill > 0.5) {
        const hasEnemyNear = this.players.some((o) => o.alive && o !== b && hypot(o.x - b.x, o.y - b.y) < 230);
        if (!hasEnemyNear && this.rng() < 0.45) {
          inp.x = dx; inp.y = dy; inp.dash = true;
          ai.dashDelay = 1.2 + this.rng() * 1.8;
        }
      }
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

  /* Compatibility helper used by tests: treat a human as bot-controlled. */
  setAutoPilot(id, on) {
    const p = this.players.find((q) => q.id === String(id));
    if (p) p.autoPilot = !!on;
  }

  radiusAt(t = this.time) {
    const f = clamp(1 - t / this.shrinkTime, 0, 1);
    return Math.max(105, TUNING.MIN_RADIUS + (this.startRadius - TUNING.MIN_RADIUS) * Math.pow(f, 1.15) - this.extraShrink);
  }

  get radius() { return this.radiusAt(this.time); }

  emit(ev) { this.events.push(ev); }

  drainEvents() { const e = this.events; this.events = []; return e; }

  getPlayer(id) { return this.players.find((p) => p.id === String(id)); }

  getLeaderboard() {
    return this.players.slice().sort((a, b) => {
      if (a.alive !== b.alive) return a.alive ? -1 : 1;
      if (a.alive) return b.energy - a.energy;
      return a.place - b.place;
    });
  }

  getRankings() {
    const alive = this.players.filter((p) => p.alive).sort((a, b) => b.energy - a.energy);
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

    // Timers and input-driven abilities.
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
    }

    // Event lifecycle (handled before movement so telegraphs appear in time).
    this._updateEvent(dt);

    // Bots decide; humans use the inputs supplied by the controller.
    for (const p of this.players) {
      if (!p.alive) continue;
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
        const cost = p.overdrive > 0 ? this._dashCost() * 0.55 : this._dashCost();
        if (p.dashCd <= 0 && p.dashTime <= 0 && p.energy >= cost) {
          let dx = inp.x, dy = inp.y;
          if (hypot(dx, dy) < 0.2) {
            const sp = hypot(p.vx, p.vy);
            if (sp > 8) { dx = p.vx / sp; dy = p.vy / sp; } else { dx = Math.cos(p.angle); dy = Math.sin(p.angle); }
          }
          const m = hypot(dx, dy) || 1;
          dx /= m; dy /= m;
          p.energy -= cost;
          p.dashCd = p.overdrive > 0 ? this._dashCd() * 0.52 : this._dashCd();
          p.dashTime = TUNING.DASH_TIME;
          p.dashDx = dx; p.dashDy = dy;
          p.dashHits = [];
          p.vx += dx * TUNING.DASH_IMPULSE;
          p.vy += dy * TUNING.DASH_IMPULSE;
          p.dashes++;
          p.angle = Math.atan2(dy, dx);
          this.emit({ type: 'dash', id: p.id, x: p.x, y: p.y, dx, dy });
        }
      }

      // Steering: fast, responsive, slightly slower for giant flags.
      const sizeT = clamp((p.radius - 34) / 26, 0, 1);
      const maxSpeed = 300 * (1 - 0.14 * sizeT) * (p.overdrive > 0 ? 1.12 : 1);
      const dashFactor = p.dashTime > 0 ? 0.25 : 1;
      const ax = inp.x * maxSpeed;
      const ay = inp.y * maxSpeed;
      p.vx += (ax - p.vx) * Math.min(1, 7.2 * dt * dashFactor);
      p.vy += (ay - p.vy) * Math.min(1, 7.2 * dt * dashFactor);
      if (p.dashTime > 0) {
        const drag = Math.exp(-3.3 * dt);
        p.vx *= drag; p.vy *= drag;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (hypot(p.vx, p.vy) > 45) p.angle = Math.atan2(p.vy, p.vx);
      p.radius = radiusForEnergy(p.energy);
    }

    // Orbs: magnet pull, temp expiry, spatial hash collision.
    this._updateOrbsAndPickups(dt, R);

    // Power-up expiry.
    for (let i = this.powerups.length - 1; i >= 0; i--) {
      this.powerups[i].ttl -= dt;
      if (this.powerups[i].ttl <= 0) this.powerups.splice(i, 1);
    }

    // Collisions between flags.
    this._resolveCollisions(R);

    // Arena drain for players outside the circle.
    for (const p of this.players) {
      if (!p.alive) continue;
      const d = hypot(p.x, p.y);
      if (d > R) {
        const over = d - R;
        const base = TUNING.OUT_DRAIN + (1 - clamp(this.time / this.shrinkTime, 0, 1)) * 11 + Math.min(12, over * 0.035);
        let drain = base;
        if (p.shield > 0 || p.aegis > 0) drain *= 0.35;
        this._damage(p, drain * dt, null, 'zone');
      }
      if (!p.alive) continue;
      if (p.energy <= 0) this._eliminate(p, null, 'drained');
    }

    // Alive count & win condition.
    const alive = this.players.filter((p) => p.alive);
    this.aliveCount = alive.length;
    const human = this.players.find((p) => p.isHuman);
    if (this.humans.length > 0 && this.endOnHumanDeath && human && !human.alive) {
      this._endRound('eliminated', alive.length ? alive.slice().sort((a, b) => b.energy - a.energy)[0].id : null);
    } else if (alive.length <= 1) {
      this._endRound('last-flag', alive[0] ? alive[0].id : null);
    } else if (this.time >= TUNING.END_TIME) {
      const top = alive.slice().sort((a, b) => b.energy - a.energy)[0];
      this._endRound('time', top ? top.id : null);
    }
  }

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
    // Meteors tick even during event.
    for (const m of this.meteors) {
      if (!m.hit) {
        m.timer -= dt;
        if (m.timer <= 0) {
          m.hit = true; m.impactT = 0;
          const r = m.r;
          for (const p of this.players) {
            if (!p.alive) continue;
            const dd = hypot(p.x - m.x, p.y - m.y);
            if (dd < r + p.radius * 0.4) {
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
                if (p.energy <= 0) this._eliminate(p, null, 'meteor');
              }
            }
          }
          this.emit({ type: 'meteor', x: m.x, y: m.y, r });
        }
      } else {
        m.impactT += dt;
      }
    }
    // Remove expired meteor visuals.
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
          const n = 30 + Math.floor(this.rng() * 10);
          for (let i = 0; i < n; i++) {
            const o = this._spawnOrb(this.radius * 0.86, true, true);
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
      // Shrink the arena steadily while the collapse is active.
      if (this.radiusAt(this.time) > 115) {
        this.extraShrink = Math.min(this.startRadius * 0.82, this.extraShrink + 7.4 * dt);
        this._shrinkDirty = true;
      }
    }
    if (ev.t >= ev.dur) {
      if (ev.type === 'goldRush') {
        this.orbs = this.orbs.filter((o) => !o.temp);
      }
      this.emit({ type: 'eventEnd', event: ev.type });
      this.event = null;
      this.meteors = [];
      const every = (15 + this.rng() * 6) * (this.twist.eventEvery || 1);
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
          // Aim near a random player, with spread so it is always dodgeable.
          const tgt = alive[Math.floor(this.rng() * alive.length)];
          const a = this.rng() * Math.PI * 2, rr = 30 + this.rng() * 95;
          x = tgt.x + Math.cos(a) * rr; y = tgt.y + Math.sin(a) * rr;
        } else {
          const ang = this.rng() * Math.PI * 2, rr = Math.sqrt(this.rng()) * Math.max(60, R * 0.82);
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
    const pt = this._orbPoint(Math.max(80, R * 0.74));
    // Avoid dropping directly on a player.
    if (this.players.some((p) => p.alive && hypot(p.x - pt.x, p.y - pt.y) < 140)) {
      pt.x = -pt.x * 0.7; pt.y = -pt.y * 0.7;
    }
    this.powerups.push({ id: this.nextPowerId++, x: pt.x, y: pt.y, type: t, ttl: 19 });
  }

  _updateOrbsAndPickups(dt, R) {
    // Periodic spawning.
    // Keep density stable around the current safe area. As the arena closes in,
    // the total number of orbs falls with its area so every mote matters.
    const alive = this.aliveCount;
    const areaFrac = clamp(R / this.startRadius, 0.05, 1);
    const wantOrbs = Math.max(20, Math.round((250 + (this.players.length - 2) * 2) * Math.pow(areaFrac, 1.3) * (this.twist.density || 1)));
    const missing = wantOrbs - this.orbs.length;
    if (missing > 0) {
      const n = Math.min(2, Math.ceil(missing * dt * 1.4));
      for (let i = 0; i < n; i++) this._spawnOrb(Math.min(R * 0.92, this.startRadius * 0.92), false, false);
    } else if (missing < -6) {
      // Trim excess orbs gradually from the edge most of all.
      let remove = Math.min(3, Math.ceil(-missing * dt * 1.4));
      while (remove-- > 0 && this.orbs.length > 0) {
        let idx = Math.floor(this.rng() * this.orbs.length);
        for (let k = 0; k < 8; k++) {
          const j = Math.floor(this.rng() * this.orbs.length);
          if (hypot(this.orbs[j].x, this.orbs[j].y) > hypot(this.orbs[idx].x, this.orbs[idx].y)) idx = j;
        }
        if (this.orbs[idx].temp) break;
        this.orbs.splice(idx, 1);
      }
    }

    const powerEvery = (9.5 + this.rng() * 3.2) * (this.twist.powerEvery || 1);
    if (this.time >= this.nextPowerAt) {
      this._spawnPowerup();
      this.nextPowerAt = this.time + powerEvery * (this.event && this.event.type === 'resupply' ? 0.6 : 1);
    }

    // Build spatial hash (cells 96px) for cheap player-orb queries.
    const CELL = 96;
    const grid = new Map();
    for (const o of this.orbs) {
      const k = Math.floor(o.x / CELL) + ':' + Math.floor(o.y / CELL);
      let arr = grid.get(k);
      if (!arr) { arr = []; grid.set(k, arr); }
      arr.push(o);
    }
    const deadOrbs = new Set();
    for (const p of this.players) {
      if (!p.alive) continue;
      // Magnet effect: pull nearby orbs in.
      const magnetR = p.magnet > 0 ? 165 : 0;
      const cx = Math.floor(p.x / CELL), cy = Math.floor(p.y / CELL);
      const span = magnetR > 0 ? 2 : 1;
      for (let gx = cx - span; gx <= cx + span; gx++) {
        for (let gy = cy - span; gy <= cy + span; gy++) {
          const arr = grid.get(gx + ':' + gy);
          if (!arr) continue;
          for (const o of arr) {
            if (deadOrbs.has(o.id)) continue;
            const dx = p.x - o.x, dy = p.y - o.y;
            const dd = hypot(dx, dy);
            if (magnetR > 0 && dd < magnetR && dd > p.radius) {
              const pull = (1 - dd / magnetR) * 300 * dt;
              o.x += (dx / dd) * pull; o.y += (dy / dd) * pull;
            }
            const reach = p.radius + 8;
            if (dd < reach) {
              if (p.energy >= TUNING.MAX_ENERGY - 0.5) continue;
              deadOrbs.add(o.id);
              const before = p.energy;
              p.energy = Math.min(TUNING.MAX_ENERGY, p.energy + o.value);
              if (p.energy > p.maxEnergy) p.maxEnergy = p.energy;
              p.orbsCollected++;
              p.comboT = TUNING.COMBO_WINDOW;
              p.combo = Math.min(9, p.combo + 1);
              this.emit({ type: o.type === ORB_TYPES.normal ? 'orb' : 'gold', id: p.id, x: o.x, y: o.y, amount: Math.round(p.energy - before), combo: p.combo });
            }
          }
        }
      }
    }
    // Remove collected orbs in one pass and respawn to keep density stable.
    if (deadOrbs.size) {
      let respawn = 0;
      for (const o of this.orbs) {
        if (deadOrbs.has(o.id)) { if (!o.temp) respawn++; }
      }
      this.orbs = this.orbs.filter((o) => !deadOrbs.has(o.id));
      for (let i = 0; i < respawn; i++) this._spawnOrb(Math.min(R * 0.9, this.startRadius * 0.9), false, false);
    }

    // Power-up pickups.
    for (let i = this.powerups.length - 1; i >= 0; i--) {
      const pw = this.powerups[i];
      for (const p of this.players) {
        if (!p.alive) continue;
        if (hypot(p.x - pw.x, p.y - pw.y) < p.radius + 18) {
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
      const gain = Math.min(34, TUNING.MAX_ENERGY - p.energy);
      p.energy += gain;
      if (p.energy > p.maxEnergy) p.maxEnergy = p.energy;
    }
    this.emit({ type: 'power', id: p.id, power: pw.type, x: pw.x, y: pw.y });
  }

  _resolveCollisions(R) {
    const alive = this.players.filter((p) => p.alive);
    for (let i = 0; i < alive.length; i++) {
      const a = alive[i];
      for (let j = i + 1; j < alive.length; j++) {
        if (!a.alive) break;
        const b = alive[j];
        if (!b.alive) continue;
        let dx = b.x - a.x, dy = b.y - a.y;
        let d = hypot(dx, dy);
        const minD = a.radius + b.radius + 4;
        if (d >= minD) continue;
        if (d < 0.01) { dx = 1; dy = 0; d = 1; }
        const nx = dx / d, ny = dy / d;
        const overlap = minD - d;
        // Push both out proportionally; edge cases with giant flags remain stable.
        a.x -= nx * overlap * 0.5; a.y -= ny * overlap * 0.5;
        b.x += nx * overlap * 0.5; b.y += ny * overlap * 0.5;
        // Damping bounce only when moving toward each other.
        const rvx = b.vx - a.vx, rvy = b.vy - a.vy;
        const vn = rvx * nx + rvy * ny;
        if (vn < 0) {
          const imp = -vn * 0.72;
          a.vx -= nx * imp; a.vy -= ny * imp;
          b.vx += nx * imp; b.vy += ny * imp;
        }
        const aDash = a.dashTime > 0, bDash = b.dashTime > 0;
        if (!aDash && !bDash) continue;

        // Clash: both dashing -> bounce, no steal.
        if (aDash && bDash) {
          if (a.dashHits && a.dashHits.includes(b.id)) continue;
          if (a.dashHits) a.dashHits.push(b.id);
          if (b.dashHits) b.dashHits.push(a.id);
          a.vx -= nx * 240; a.vy -= ny * 240;
          b.vx += nx * 240; b.vy += ny * 240;
          a.dashTime = Math.min(a.dashTime, 0.09); b.dashTime = Math.min(b.dashTime, 0.09);
          this.emit({ type: 'clash', x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
          continue;
        }
        const attacker = aDash ? a : b;
        const victim = aDash ? b : a;
        const dirX = aDash ? nx : -nx, dirY = aDash ? ny : -ny; // attacker -> victim
        if (!attacker.dashHits) attacker.dashHits = [];
        if (attacker.dashHits.includes(victim.id)) continue;
        attacker.dashHits.push(victim.id);

        if (victim.shield > 0 || victim.aegis > 0) {
          // Blocked: attacker bounces off, victim loses no energy.
          victim.shieldBlocks++;
          attacker.vx -= dirX * 340; attacker.vy -= dirY * 340;
          victim.vx += dirX * 120; victim.vy += dirY * 120;
          attacker.dashTime = Math.min(attacker.dashTime, 0.06);
          victim.hitFlash = 0.18;
          this.emit({ type: 'block', id: victim.id, by: attacker.id, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
          continue;
        }
        // Successful energy steal.
        const mult = (this.twist.stealMult || 1) * (attacker.overdrive > 0 ? 1.5 : 1);
        const raw = (10 + victim.energy * 0.2) * mult;
        let amount = clamp(Math.round(raw), 8, Math.round(42 * (attacker.overdrive > 0 ? 1.35 : 1)));
        amount = Math.min(amount, Math.max(0, Math.floor(victim.energy)));
        if (amount <= 0) continue;
        victim.energy -= amount;
        attacker.energy = Math.min(TUNING.MAX_ENERGY, attacker.energy + amount);
        if (attacker.energy > attacker.maxEnergy) attacker.maxEnergy = attacker.energy;
        attacker.energyStolen += amount;
        victim.energyLost += amount;
        attacker.kills += 0;
        attacker.dashHits = attacker.dashHits || [];
        attacker.combo = Math.min(9, attacker.combo + 1);
        attacker.comboT = TUNING.COMBO_WINDOW;
        victim.hitFlash = 0.4;
        victim.vx += dirX * 300; victim.vy += dirY * 300;
        attacker.vx -= dirX * 120; attacker.vy -= dirY * 120;
        attacker.dashTime = Math.min(attacker.dashTime, 0.12);
        this.emit({ type: 'steal', id: attacker.id, victim: victim.id, amount, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
        if (victim.energy <= 0) this._eliminate(victim, attacker, 'steal');
      }
    }
  }

  _damage(p, amount, attacker, cause) {
    if (!p.alive) return;
    p.energy = Math.max(0, p.energy - amount);
    p.energyLost += amount;
    if (p.energy <= 0) this._eliminate(p, attacker, cause);
  }

  _eliminate(victim, attacker, cause) {
    if (!victim.alive) return;
    const aliveBefore = this.players.filter((p) => p.alive).length;
    victim.alive = false;
    victim.energy = 0;
    victim.place = Math.max(1, aliveBefore);
    victim.eliminatedAt = this.time;
    victim.dashTime = 0; victim.shield = 0;
    if (attacker && attacker.alive) attacker.kills++;
    this.emit({
      type: 'eliminate', id: victim.id, by: attacker ? attacker.id : null, cause,
      x: victim.x, y: victim.y, place: victim.place, country: victim.country, name: victim.name,
    });
  }

  _endRound(reason, winnerId) {
    if (this.state !== 'playing') return;
    this.state = 'ended';
    this.endReason = reason;
    this.endedAt = this.time;
    this.winnerId = winnerId;
    // Assign remaining places by energy.
    const alive = this.players.filter((p) => p.alive).sort((a, b) => b.energy - a.energy);
    alive.forEach((p, i) => { p.place = i + 1; });
    this.emit({ type: 'end', reason, winnerId });
  }

  /* For tests: finish immediately. */
  finish(reason = 'time') {
    const alive = this.players.filter((p) => p.alive).sort((a, b) => b.energy - a.energy);
    this._endRound(reason, alive[0] ? alive[0].id : null);
  }
}
