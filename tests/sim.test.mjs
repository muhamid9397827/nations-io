/*
 * Simulation tests. The Sim class is shared by solo play in the browser and the
 * authoritative multiplayer server, so these cover determinism, combat rules,
 * AI, twists, events and round endings.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  Sim, TUNING, POWERUPS, TWISTS, TWIST_KEYS, DIFFICULTY, COUNTRY_IDS, radiusForEnergy,
} from '../js/sim.js';

const STEP = 1 / 60;

function runFor(sim, seconds, each) {
  const events = [];
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps && sim.state === 'playing'; i++) {
    if (each) each(sim, i);
    sim.update(STEP);
    events.push(...sim.drainEvents());
  }
  return events;
}

function runUntilEnd(sim, maxSeconds = 200) {
  const events = [];
  let guard = 0;
  while (sim.state === 'playing' && sim.time < maxSeconds && guard < 60000) {
    guard++;
    sim.update(STEP);
    events.push(...sim.drainEvents());
  }
  return events;
}

function count(events, type) {
  return events.reduce((n, e) => n + (e.type === type ? 1 : 0), 0);
}

function snapshotState(sim) {
  return {
    state: sim.state, time: Math.round(sim.time * 1e6), alive: sim.aliveCount,
    winnerId: sim.winnerId, endReason: sim.endReason,
    players: sim.players.map((p) => [
      p.id, Math.round(p.x * 1000), Math.round(p.y * 1000), Math.round(p.energy * 1000),
      p.alive, p.kills, p.kills + p.place, Math.round(p.radius * 1000),
      Math.round(p.shield * 1000), Math.round(p.overdrive * 1000), Math.round(p.aegis * 1000),
      p.orbsCollected, Math.round(p.energyStolen * 1000),
    ]),
    orbs: sim.orbs.map((o) => [o.id, Math.round(o.x * 1000), Math.round(o.y * 1000), o.type]),
    powerups: sim.powerups.map((p) => [p.id, p.type]),
    radius: Math.round(sim.radius * 1000),
  };
}

/* ---------------------------------------------------------------- setup */

test('setup creates unique flags and countries from the real country list', () => {
  for (const seed of [1, 2, 3]) {
    const sim = new Sim({ seed, human: { id: 'me', name: 'Tester', country: 'sy' }, botCount: 14 });
    assert.equal(sim.players.length, 15);
    const names = new Set(), countries = new Set();
    for (const p of sim.players) {
      assert.ok(names.add(p.name.toLowerCase()), 'duplicate name ' + p.name);
      assert.ok(COUNTRY_IDS.includes(p.country), 'invalid country ' + p.country);
      assert.ok(countries.add(p.country), 'duplicate country ' + p.country);
      assert.ok(p.alive && p.energy > 0);
      assert.ok(Math.hypot(p.x, p.y) < sim.startRadius);
    }
    assert.equal(sim.getPlayer('me').country, 'sy');
    assert.equal(sim.getPlayer('me').isHuman, true);
    assert.equal(sim.players.filter((p) => p.country === 'sy').length, 1);
  }
});

test('simulation is deterministic for the same seed and inputs', () => {
  const opts = {
    seed: 424242, human: { id: 'me', name: 'Tester', country: 'eg' },
    botCount: 11, difficulty: 'hard', twistId: 'swiftBlades', endOnHumanDeath: false,
  };
  const a = new Sim(opts), b = new Sim(opts);
  const eventsA = runFor(a, 18, (sim, i) => {
    const t = i * STEP;
    sim.setInput('me', Math.cos(t * 1.3), Math.sin(t * 1.3), i % 70 === 10, i % 110 === 40);
  });
  const eventsB = runFor(b, 18, (sim, i) => {
    const t = i * STEP;
    sim.setInput('me', Math.cos(t * 1.3), Math.sin(t * 1.3), i % 70 === 10, i % 110 === 40);
  });
  a.drainEvents(); b.drainEvents();
  assert.deepEqual(snapshotState(a), snapshotState(b));
  assert.deepEqual(eventsA.map((e) => e.type), eventsB.map((e) => e.type));
  // And its internal event sequence is non-trivial.
  assert.ok(eventsA.length > 100);
});

/* ------------------------------------------------------------- controls */

test('movement, dash and shield follow the tuning rules', () => {
  const sim = new Sim({
    seed: 7, humans: [{ id: 'me', name: 'Tester', country: 'sy' }, { id: 'dummy', name: 'Dummy', country: 'eg' }], botCount: 0,
  });
  sim.orbs = [];
  const dummy = sim.getPlayer('dummy');
  dummy.x = 600; dummy.y = 600; // parked far away so the round keeps running
  const p = sim.getPlayer('me');
  const x0 = p.x, y0 = p.y;
  runFor(sim, 1, (s) => s.setInput('me', 1, 0));
  assert.ok(p.x > x0 + 150, 'human should move right quickly');
  assert.ok(Math.abs(p.y - y0) < 1);

  // Turn around and release input: drag should slow the flag down smoothly.
  runFor(sim, 0.8, (s) => s.setInput('me', 0, 0));
  assert.ok(Math.hypot(p.vx, p.vy) < 60, 'flag glides to a stop');

  const beforeDash = p.energy;
  let events = runFor(sim, STEP, (s) => s.setInput('me', 1, 0, true));
  assert.equal(count(events, 'dash'), 1);
  assert.equal(Math.round(beforeDash - p.energy), TUNING.DASH_COST);
  assert.equal(p.dashes, 1);
  assert.ok(p.dashCd > 0 && p.dashTime > 0);

  // Cooldown: a second dash immediately is ignored without extra cost.
  const afterDash = p.energy;
  events = runFor(sim, STEP, (s) => s.setInput('me', 1, 0, true));
  assert.equal(count(events, 'dash'), 0);
  assert.equal(p.energy, afterDash);

  // Shield costs energy and raises the protective bubble.
  const beforeShield = p.energy;
  events = runFor(sim, STEP, (s) => s.setInput('me', 0, 0, false, true));
  assert.equal(count(events, 'shield'), 1);
  assert.equal(Math.round(beforeShield - p.energy), TUNING.SHIELD_COST);
  assert.ok(p.shield > TUNING.SHIELD_TIME - 0.1);
  assert.ok(p.shieldCd > TUNING.SHIELD_CD - 0.1);
  // Not enough energy -> no free shield.
  p.energy = 2; p.shield = 0; p.shieldCd = 0;
  events = runFor(sim, STEP, (s) => s.setInput('me', 0, 0, false, true));
  assert.equal(count(events, 'shield'), 0);
  assert.equal(p.shield, 0);
});

test('dash steals energy; a shielded flag blocks the steal and bounces the attacker', () => {
  const makeDuel = () => {
    const sim = new Sim({
      seed: 11, humans: [{ id: 'a', name: 'Attacker', country: 'sy' }, { id: 'b', name: 'Defender', country: 'eg' }],
      botCount: 0, twistId: 'energyRush', endOnHumanDeath: false,
    });
    sim.orbs = []; sim.powerups = [];
    sim._spawnOrb = () => null; // keep the duel isolated from respawning orbs
    const a = sim.getPlayer('a'), b = sim.getPlayer('b');
    a.x = -34; a.y = 0; b.x = 34; b.y = 0;
    a.vx = a.vy = b.vx = b.vy = 0;
    for (const p of [a, b]) { p.energy = 80; p.maxEnergy = 80; p.radius = radiusForEnergy(80); }
    return { sim, a, b };
  };

  // Open defender: steal happens once per dash and both energies move.
  {
    const { sim, a, b } = makeDuel();
    const events = runFor(sim, 0.5, (s, i) => s.setInput('a', 1, 0, i === 0));
    const steal = events.filter((e) => e.type === 'steal');
    assert.equal(steal.length, 1);
    assert.equal(steal[0].id, 'a');
    assert.equal(steal[0].victim, 'b');
    assert.ok(steal[0].amount >= 8 && steal[0].amount <= 42);
    assert.equal(a.energy, 80 - TUNING.DASH_COST + steal[0].amount, 'attacker pays the dash cost and gains the stolen energy');
    assert.equal(b.energy, 80 - steal[0].amount);
    assert.equal(a.energyStolen, steal[0].amount);
    const victimSteal = sim.players.find((p) => p.id === 'b');
    assert.equal(victimSteal.energyLost, steal[0].amount);
  }

  // Shielded defender: no steal, no damage, attacker is penalised and marked blocked.
  {
    const { sim, a, b } = makeDuel();
    b.shield = 2.5;
    const events = runFor(sim, 0.5, (s, i) => s.setInput('a', 1, 0, i === 0));
    assert.equal(count(events, 'steal'), 0);
    assert.equal(count(events, 'block'), 1);
    assert.equal(a.energy, 80 - TUNING.DASH_COST, 'dash energy is wasted on a shield');
    assert.equal(b.energy, 80, 'shielded flag loses nothing');
    assert.equal(b.shieldBlocks, 1);
    assert.equal(a.energyStolen, 0);
  }

  // Two dashes clashing: neither steals.
  {
    const { sim, a, b } = makeDuel();
    const events = runFor(sim, 0.5, (s, i) => { s.setInput('a', 1, 0, i === 0); s.setInput('b', -1, 0, i === 0); });
    assert.equal(count(events, 'steal'), 0);
    assert.equal(count(events, 'clash'), 1);
    assert.equal(a.energy, 80 - TUNING.DASH_COST);
    assert.equal(b.energy, 80 - TUNING.DASH_COST);
  }

  // A drained victim is eliminated and credited to the attacker.
  {
    const { sim, a, b } = makeDuel();
    b.energy = 6; b.maxEnergy = 80;
    const events = runFor(sim, 0.5, (s, i) => s.setInput('a', 1, 0, i === 0));
    assert.equal(count(events, 'eliminate'), 1);
    assert.equal(b.alive, false);
    assert.equal(b.place, 2);
    assert.equal(a.kills, 1);
    assert.equal(sim.state, 'ended', 'last flag standing ends the duel');
    assert.equal(sim.endReason, 'last-flag');
    assert.equal(sim.winnerId, 'a');
    assert.equal(a.place, 1);
  }
});

/* -------------------------------------------------------- arena & rules */

test('the arena shrinks monotonically and ends near the minimum radius', () => {
  const sim = new Sim({ seed: 5, humans: [], botCount: 2, twistId: 'energyRush' });
  let prev = sim.radius;
  assert.equal(prev, TUNING.START_RADIUS);
  for (let t = 0; t <= TUNING.SHRINK_TIME + 5; t += 2) {
    const r = sim.radiusAt(t);
    assert.ok(r <= prev + 1e-9, 'radius must never grow');
    prev = r;
  }
  assert.ok(Math.abs(sim.radiusAt(TUNING.SHRINK_TIME) - TUNING.MIN_RADIUS) < 0.01);
  assert.ok(Math.abs(sim.radiusAt(TUNING.SHRINK_TIME + 20) - TUNING.MIN_RADIUS) < 0.01);
  assert.ok(sim.radiusAt(60) < TUNING.START_RADIUS * 0.75);

  const tight = new Sim({ seed: 5, humans: [], botCount: 2, twistId: 'tightArena' });
  assert.equal(tight.startRadius, TWISTS.tightArena.startRadius);
  assert.equal(tight.shrinkTime, TWISTS.tightArena.shrinkTime);
  assert.ok(tight.startRadius < TUNING.START_RADIUS);
});

test('standing outside the shrinking ring drains energy', () => {
  const sim = new Sim({
    seed: 9, humans: [{ id: 'me', name: 'Tester', country: 'sy' }, { id: 'dummy', name: 'Dummy', country: 'eg' }],
    botCount: 0, endOnHumanDeath: false,
  });
  sim.orbs = [];
  const dummy = sim.getPlayer('dummy');
  dummy.x = -500; dummy.y = -500;
  const p = sim.getPlayer('me');
  p.x = sim.radius + 150; p.y = 0;
  const before = p.energy;
  runFor(sim, 1.5, (s) => s.setInput('me', 0, 0));
  const expectedMin = before - 20;
  assert.ok(p.energy < expectedMin, 'outside drain should be clearly felt');
  // Moving back inside stops the drain.
  p.x = 0; p.y = 0; const t = p.energy;
  runFor(sim, 1, (s) => s.setInput('me', 0, 0));
  assert.equal(p.energy, t);
});

test('humans become AI-controlled on autopilot (used for disconnected multiplayer players)', () => {
  const sim = new Sim({ seed: 6, human: { id: 'me', name: 'Tester', country: 'sy' }, botCount: 5, endOnHumanDeath: false });
  const p = sim.getPlayer('me');
  const x0 = p.x, y0 = p.y;
  runFor(sim, 1.5);
  assert.ok(Math.hypot(p.x - x0, p.y - y0) < 1, 'idle human stays put without input');
  sim.setAutoPilot('me', true);
  runFor(sim, 8);
  assert.ok(Math.hypot(p.x - x0, p.y - y0) > 40, 'autopilot human moves around');
  assert.ok(p.orbsCollected + p.energyStolen > 0, 'autopilot human collects or plays');
});

test('solo round ends when the human is eliminated', () => {
  const sim = new Sim({ seed: 3, human: { id: 'me', name: 'Tester', country: 'sy' }, botCount: 4, endOnHumanDeath: true });
  sim.orbs = [];
  const me = sim.getPlayer('me');
  me.energy = 0; me.x = 50000;
  const events = runFor(sim, 0.2);
  assert.equal(sim.state, 'ended');
  assert.equal(sim.endReason, 'eliminated');
  assert.equal(me.alive, false);
  assert.equal(me.place, 5);
  assert.ok(sim.players.some((p) => p.id === sim.winnerId && p.alive && p.isBot), 'an alive bot is credited as winner');
  assert.equal(count(events, 'end'), 1);

  // With endOnHumanDeath:false (multiplayer) the same elimination does not end the round.
  const mp = new Sim({
    seed: 3, humans: [{ id: 'me', name: 'Tester', country: 'sy' }, { id: 'p2', name: 'Friend', country: 'eg' }],
    botCount: 3, endOnHumanDeath: false,
  });
  mp.orbs = [];
  const me2 = mp.getPlayer('me');
  me2.energy = 0; me2.x = 50000;
  runFor(mp, 0.2);
  assert.equal(mp.state, 'playing');
  assert.equal(me2.alive, false);
  assert.equal(mp.aliveCount, 4);
});

test('finish() assigns places and the highest-energy alive flag wins on time', () => {
  const sim = new Sim({
    seed: 21, humans: [{ id: 'me', name: 'Tester', country: 'sy' }, { id: 'p2', name: 'Friend', country: 'eg' }],
    botCount: 3, endOnHumanDeath: false,
  });
  for (const p of sim.players) p.energy = 20;
  const me = sim.getPlayer('me'); me.energy = 123;
  sim.getPlayer('b2').energy = 99;
  sim.getPlayer('p2').energy = 5;
  sim.finish('time');
  assert.equal(sim.state, 'ended');
  assert.equal(sim.endReason, 'time');
  assert.equal(sim.winnerId, 'me');
  assert.equal(me.place, 1);
  assert.equal(sim.getPlayer('b2').place, 2);
  const places = sim.players.map((p) => p.place).sort((a, b) => a - b);
  assert.deepEqual(places, [1, 2, 3, 4, 5]);
  // Updating an ended sim is a no-op.
  const before = snapshotState(sim);
  sim.update(STEP);
  assert.deepEqual(snapshotState(sim), before);
});

/* --------------------------------------------------- AI, twists & events */

test('difficulty changes how hard bots punish an idle player', () => {
  const seeds = [11, 22, 33, 44];
  let easyTotal = 0, insaneTotal = 0;
  for (const seed of seeds) {
    const run = (difficulty) => {
      const sim = new Sim({
        seed, human: { id: 'me', name: 'Tester', country: 'sy' }, botCount: 11,
        difficulty, endOnHumanDeath: true,
      });
      runUntilEnd(sim, 180);
      return sim.time;
    };
    const easy = run('easy'), insane = run('insane');
    assert.ok(easy > 10, `easy bot should not rush an idle human in ${seed}s (got ${easy})`);
    assert.ok(insane < 30, `insane bots should punish an idle human quickly (got ${insane})`);
    assert.ok(easy > insane * 2, `easy (${easy}) should clearly outlast insane (${insane})`);
    // Opening grace: bots never eliminate anyone in the first seconds of the round.
    const sim = new Sim({ seed, human: { id: 'me', name: 'Tester', country: 'sy' }, botCount: 11, difficulty: 'insane', endOnHumanDeath: true });
    let earlyKill = false;
    runFor(sim, 3.5, (s) => { /* idle */ });
    for (const e of sim.drainEvents()) if (e.type === 'eliminate') earlyKill = true;
    assert.equal(earlyKill, false, 'no bot elimination during the opening grace window');
    easyTotal += easy; insaneTotal += insane;
  }
  assert.ok(easyTotal / seeds.length > (insaneTotal / seeds.length) * 2.5);
  assert.ok(Object.keys(DIFFICULTY).length === 4);
});

test('bots fight, steal, shield, collect orbs and pick up power-ups during a full round', () => {
  const sim = new Sim({ seed: 1, humans: [], botCount: 10, difficulty: 'normal', twistId: 'energyRush', endOnHumanDeath: false });
  const events = runUntilEnd(sim, 175);
  assert.equal(sim.state, 'ended');
  assert.equal(sim.endReason, 'time');
  assert.ok(sim.time >= TUNING.END_TIME - 0.05 && sim.time <= TUNING.END_TIME + 0.2);
  assert.ok(count(events, 'orb') > 500, 'orbs are collected');
  assert.ok(count(events, 'gold') > 20, 'golden orbs are collected');
  assert.ok(count(events, 'dash') > 20, 'bots use dashes');
  assert.ok(count(events, 'steal') > 20, 'bots steal energy');
  assert.ok(count(events, 'block') > 5, 'bots use shields to block');
  assert.ok(count(events, 'shield') > 20, 'bots raise shields');
  assert.ok(count(events, 'power') > 3, 'power-ups are picked up');
  assert.ok(count(events, 'eliminate') >= 1, 'flags get eliminated');
  assert.ok(sim.aliveCount >= 1 && sim.aliveCount < 11);
  assert.ok(sim.getPlayer(sim.winnerId).alive);
  const places = sim.players.map((p) => p.place).sort((a, b) => a - b);
  assert.deepEqual(places, Array.from({ length: 10 }, (_, i) => i + 1));
  // Winner is always the top-energy flag still alive.
  const topEnergy = Math.max(...sim.players.filter((p) => p.alive).map((p) => p.energy));
  assert.ok(Math.abs(sim.getPlayer(sim.winnerId).energy - topEnergy) < 1e-6);
  // Stats are tracked for every player.
  for (const p of sim.players) {
    assert.ok(p.aliveTime > 0);
    assert.ok(p.maxEnergy >= p.energy - 1e-6);
  }
});

test('random battle events fire and complete during a round', () => {
  const sim = new Sim({ seed: 4, humans: [], botCount: 9, difficulty: 'normal', twistId: 'energyRush', endOnHumanDeath: false });
  const events = runUntilEnd(sim, 175);
  assert.ok(count(events, 'eventWarn') >= 3, 'events are announced');
  assert.ok(count(events, 'eventStart') >= 3, 'events start');
  assert.ok(count(events, 'eventEnd') >= 2, 'events finish');
  const kinds = new Set(events.filter((e) => e.type === 'eventStart').map((e) => e.event));
  assert.ok(kinds.size >= 2, 'a round should not repeat only one event type');
  for (const k of kinds) assert.ok(['goldRush', 'meteor', 'resupply', 'collapse'].includes(k));
  assert.ok(count(events, 'meteor') >= 1, 'meteor strikes resolve');
  assert.ok(count(events, 'meteorHit') + count(events, 'meteorBlock') >= 1, 'meteors affect flags');
});

test('the meteor twist produces more strikes than the default twist', () => {
  const strikes = (twistId, seed) => {
    const sim = new Sim({ seed, humans: [], botCount: 9, difficulty: 'normal', twistId, endOnHumanDeath: false });
    return count(runUntilEnd(sim, 175), 'meteor');
  };
  let a = 0, b = 0;
  for (const seed of [2, 3, 4]) { a += strikes('energyRush', seed); b += strikes('meteorSeason', seed); }
  assert.ok(b > a, `meteorSeason (${b}) should create more strikes than energyRush (${a})`);
});

test('every twist applies its own rules to a round', () => {
  assert.equal(TWIST_KEYS.length, 7);
  const energy = new Sim({ seed: 7, humans: [], botCount: 5, twistId: 'energyRush' });
  const giants = new Sim({ seed: 7, humans: [], botCount: 5, twistId: 'giants' });
  assert.ok(giants.players.every((p) => p.energy === TWISTS.giants.startEnergy));
  assert.ok(energy.players.every((p) => p.energy === TUNING.START_ENERGY));
  assert.ok(giants.players[0].radius > energy.players[0].radius);

  const goldCount = (sim) => sim.orbs.filter((o) => o.type === 1).length;
  const golden = new Sim({ seed: 7, humans: [], botCount: 5, twistId: 'goldenHour' });
  assert.ok(goldCount(golden) > goldCount(energy), 'goldenHour spawns more golden orbs');

  // Fortress shields cost less and last longer; Swift Blades dashes cost less.
  const shieldTest = (twistId) => {
    const sim = new Sim({
      seed: 13, humans: [{ id: 'me', name: 'Tester', country: 'sy' }, { id: 'd', name: 'Dummy', country: 'eg' }],
      botCount: 0, twistId,
    });
    sim.orbs = [];
    const p = sim.getPlayer('me'); p.energy = 100;
    runFor(sim, STEP, (s) => s.setInput('me', 0, 0, false, true));
    return { cost: 100 - p.energy, dur: p.shield };
  };
  const baseShield = shieldTest('energyRush'), fortressShield = shieldTest('fortress');
  assert.equal(baseShield.cost, TUNING.SHIELD_COST);
  assert.equal(fortressShield.cost, TWISTS.fortress.shieldCost);
  assert.ok(fortressShield.dur > baseShield.dur + 0.5);

  const dashTest = (twistId) => {
    const sim = new Sim({
      seed: 13, humans: [{ id: 'me', name: 'Tester', country: 'sy' }, { id: 'd', name: 'Dummy', country: 'eg' }],
      botCount: 0, twistId,
    });
    sim.orbs = [];
    const p = sim.getPlayer('me'); p.energy = 100;
    runFor(sim, STEP, (s) => s.setInput('me', 1, 0, true));
    return { cost: 100 - p.energy, cd: p.dashCd };
  };
  const baseDash = dashTest('energyRush'), swiftDash = dashTest('swiftBlades');
  assert.equal(baseDash.cost, TUNING.DASH_COST);
  assert.equal(swiftDash.cost, TWISTS.swiftBlades.dashCost);
  assert.ok(swiftDash.cd < baseDash.cd - 0.2);

  // Energy Rush makes orbs worth more.
  assert.ok(Math.max(...energy.orbs.map((o) => o.value)) > Math.max(...new Sim({ seed: 7, humans: [], botCount: 5, twistId: 'giants' }).orbs.map((o) => o.value)));
  // Every power-up definition has a duration and colour.
  for (const [key, def] of Object.entries(POWERUPS)) {
    assert.equal(def.name, key);
    assert.ok(typeof def.color === 'string' && def.color.startsWith('#'));
    assert.ok(def.duration >= 0);
  }
});

test('power-ups apply their documented effects', () => {
  const sim = new Sim({ seed: 8, human: { id: 'me', name: 'Tester', country: 'sy' }, botCount: 3, endOnHumanDeath: false });
  const p = sim.getPlayer('me');
  p.energy = 40; p.maxEnergy = 40;
  sim.powerups.push({ id: 9001, type: 'surge', x: p.x, y: p.y, ttl: 10 });
  sim.update(STEP);
  assert.equal(Math.round(p.energy), 74, 'surge grants +34 energy');

  sim.orbs = [];
  sim.powerups.push({ id: 9002, type: 'overdrive', x: p.x, y: p.y, ttl: 10 });
  sim.update(STEP);
  assert.ok(p.overdrive > POWERUPS.overdrive.duration - 0.1);

  sim.powerups.push({ id: 9003, type: 'aegis', x: p.x, y: p.y, ttl: 10 });
  sim.update(STEP);
  assert.ok(p.aegis > POWERUPS.aegis.duration - 0.1 && p.shield > POWERUPS.aegis.duration - 0.1);

  sim.powerups.push({ id: 9004, type: 'magnet', x: p.x, y: p.y, ttl: 10 });
  sim.update(STEP);
  assert.ok(p.magnet > POWERUPS.magnet.duration - 0.1);
});
