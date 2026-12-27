/*
 * Territory simulation tests ("Flag Map" rules). Pure Node, deterministic seeds.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  Sim, TUNING, GRID, DIFFICULTY, TWISTS, TWIST_KEYS, POWERUPS, POWERUP_KEYS, COUNTRY_IDS,
} from '../js/sim.js';

const STEP = 1 / 60;
const NN = GRID.N * GRID.N;

function drive(sim, id, x, y, seconds, opts = {}) {
  const n = Math.round(seconds / STEP);
  for (let i = 0; i < n && sim.state === 'playing'; i++) {
    sim.setInput(id, x, y, !!(opts.dash && i === 0), !!(opts.shield && i === 0));
    if (opts.beforeTick) opts.beforeTick(i);
    sim.update(STEP);
  }
}

function run(sim, seconds, each) {
  const n = Math.round(seconds / STEP);
  for (let i = 0; i < n && sim.state === 'playing'; i++) {
    if (each) each(i, sim);
    sim.update(STEP);
  }
}

function ownedBy(sim, code) {
  let n = 0;
  for (let i = 0; i < NN; i++) if (sim.owner[i] === code) n++;
  return n;
}

function duelSim(twistId = 'goldenHour', seed = 11) {
  return new Sim({
    seed, twistId, difficulty: 'normal', botCount: 0,
    humans: [{ id: 'me', name: 'Me', country: 'sy' }, { id: 'other', name: 'Other', country: 'eg' }],
  });
}

/* The standard test loop: leave home to the right, dip down, come back left into home. */
function runStandardLoop(sim, id = 'me') {
  drive(sim, id, 1, 0, 1.6);
  drive(sim, id, 0, 1, 0.4);
  drive(sim, id, -1, 0, 1.35);
}

function cellsInLoopZone(sim, me, filter = () => true) {
  const out = [];
  for (let i = 0; i < NN; i++) {
    if (!filter(sim.owner[i])) continue;
    const gx = i % GRID.N, gy = (i / GRID.N) | 0;
    const cx = (gx + 0.5) * GRID.CELL - GRID.HALF;
    const cy = (gy + 0.5) * GRID.CELL - GRID.HALF;
    const rx = cx - me.x, ry = cy - me.y;
    // One cell row fully inside the standard loop, clear of the trail's raster cells.
    if (rx > 100 && rx < 285 && ry > 30 && ry < 45) out.push(i);
  }
  return out;
}

/* ------------------------------------------------------------------ setup */

test('setup creates unique flags, countries and home territories', () => {
  const sim = new Sim({
    seed: 4242, difficulty: 'normal', twistId: 'goldenHour', botCount: 11,
    human: { id: 'me', name: 'Me', country: 'sy' },
  });
  assert.equal(sim.players.length, 12);
  assert.equal(sim.humanIds.size, 1);
  assert.equal(sim.players[0].id, 'me');
  const names = sim.players.map((p) => p.name.toLowerCase());
  assert.equal(new Set(names).size, 12, 'names are unique');
  const countries = sim.players.map((p) => p.country);
  assert.equal(new Set(countries).size, 12, 'every flag starts on a different country');
  for (const c of countries) assert.ok(COUNTRY_IDS.includes(c));
  assert.equal(sim.players[0].country, 'sy');
  assert.equal(sim.owner.length, NN);
  for (const p of sim.players) {
    assert.equal(p.idx, sim.players.indexOf(p) + 1);
    assert.ok(p.cells >= 30, `${p.name} has a starting plot`);
    assert.equal(sim.counts[p.idx], p.cells);
    assert.equal(ownedBy(sim, p.idx), p.cells / 1, 'cached cell count matches the grid');
    assert.equal(p.maxCells, p.cells);
    assert.equal(sim._ownerAt(p.x, p.y), p.idx, 'flag starts on its own land');
    assert.equal(p.alive, true);
  }
  let owned = 0;
  for (let i = 0; i < NN; i++) {
    assert.ok(sim.owner[i] >= 0 && sim.owner[i] <= sim.players.length);
    if (sim.owner[i] > 0) owned++;
  }
  assert.equal(owned, sim.players.reduce((n, p) => n + p.cells, 0));
  assert.ok(sim.mapCells > 12000 && sim.mapCells <= NN);
  assert.ok(sim.orbs.length >= 100, 'energy orbs seeded');
});

test('simulation is deterministic for the same seed and inputs', () => {
  const script = (seed) => {
    const sim = new Sim({
      seed, twistId: 'energyRush', difficulty: 'normal', botCount: 8,
      human: { id: 'me', name: 'Me', country: 'sy' }, endOnHumanDeath: false,
    });
    const trace = [];
    for (let i = 0; i < 600; i++) {
      const a = i * 0.031;
      sim.setInput('me', Math.cos(a), Math.sin(a * 1.7), i % 140 === 0, i % 230 === 0);
      sim.update(STEP);
      for (const e of sim.drainEvents()) trace.push(e.type + ':' + (e.id || ''));
    }
    let hash = 0;
    for (let i = 0; i < NN; i++) hash = (hash * 33 + sim.owner[i] + i) % 1000000007;
    const players = sim.players.map((p) => [p.x.toFixed(3), p.y.toFixed(3), p.energy.toFixed(3), p.cells, p.alive]);
    return { hash, players, trace, orbs: sim.orbs.map((o) => o.id) };
  };
  const a = script(777), b = script(777), c = script(778);
  assert.deepEqual(a, b);
  assert.notDeepEqual(a, c, 'a different seed produces a different match');
});

/* -------------------------------------------------------------- core rules */

test('movement, dash and shield follow the tuning rules', () => {
  const sim = duelSim();
  const me = sim.getPlayer('me');
  const x0 = me.x, y0 = me.y, e0 = me.energy;
  drive(sim, 'me', 1, 0, 0.35);
  assert.ok(me.x > x0 + 35 && me.x < x0 + 85, `flag moves right promptly (${(me.x - x0).toFixed(1)}px)`);
  assert.ok(Math.abs(me.y - y0) < 10);
  assert.equal(me.trail.length, 0, 'still inside the starting plot');

  const eBeforeDash = me.energy;
  sim.setInput('me', 1, 0, true, false);
  sim.update(STEP);
  assert.ok(me.dashCd > 0 && me.dashTime > 0, 'dash starts a cooldown and burst');
  assert.ok(me.vx > TUNING.SPEED * 1.5, 'dash adds a forward impulse');
  assert.ok(me.energy <= eBeforeDash - (TUNING.DASH_COST - 1), `dash costs energy (${eBeforeDash.toFixed(1)} -> ${me.energy.toFixed(1)})`);
  assert.equal(sim.drainEvents().filter((e) => e.type === 'dash').length, 1);

  // Dash cooldown blocks an immediate second dash request.
  drive(sim, 'me', 0, 0, 0.1);
  const eBefore = me.energy;
  sim.setInput('me', 0, 0, true, false);
  sim.update(STEP);
  assert.ok(me.dashCd > 0.5, 'second dash ignored while on cooldown');
  assert.ok(me.energy > eBefore - 2, 'no energy taken for a rejected dash');

  const eBeforeShield = me.energy;
  sim.setInput('me', 0, 0, false, true);
  sim.update(STEP);
  assert.ok(me.shield > TUNING.SHIELD_TIME - 0.2, 'shield activates for its full duration');
  assert.ok(me.shieldCd > 0);
  assert.ok(me.energy <= eBeforeShield - (TUNING.SHIELD_COST - 1), 'shield costs energy');
  assert.equal(sim.drainEvents().filter((e) => e.type === 'shield').length, 1);
});

test('leaving land draws a trail; closing the loop claims the enclosed cells', () => {
  const sim = duelSim();
  const me = sim.getPlayer('me');
  const startCells = me.cells;
  drive(sim, 'me', 1, 0, 1.6);
  assert.ok(me.trail.length >= 8, 'trail is recorded outside own land');
  assert.ok(me.trailLen > 150);
  assert.ok(sim._ownerAt(me.x, me.y) !== me.idx);

  drive(sim, 'me', 0, 1, 0.4);
  const before = me.cells;
  const evStart = sim.events.length;
  drive(sim, 'me', -1, 0, 1.35);
  const evs = sim.events.slice(evStart);
  assert.equal(me.trail.length, 0, 'trail cleared after closing the loop');
  assert.ok(me.cells > before + 8, `loop claimed cells (${before} -> ${me.cells})`);
  assert.equal(me.cells, sim.counts[me.idx]);
  assert.equal(ownedBy(sim, me.idx), me.cells, 'grid matches the reported cell count');
  assert.equal(me.maxCells, me.cells);
  assert.ok(me.cellsClaimed >= me.cells - startCells);
  const claim = evs.find((e) => e.type === 'claim' && e.id === 'me');
  assert.ok(claim, 'claim event emitted');
  assert.equal(claim.cells, me.cells - before);
  assert.equal(claim.stolen, 0, 'pure neutral claim steals nothing');
  assert.ok(claim.total === me.cells);
  assert.ok(me.energy > 15, 'energy is left after the trip');

  // Walking inside your own territory never starts a trail.
  drive(sim, 'me', -1, 0, 0.08);
  drive(sim, 'me', 0, -1, 0.08);
  drive(sim, 'me', 1, 0, 0.08);
  assert.equal(me.trail.length, 0);
});

test('cutting a rival trail kills them and wipes their country; a shield blocks cuts', () => {
  // --- unshielded trail gets cut: lethal
  let sim = duelSim();
  let me = sim.getPlayer('me');
  const other = sim.getPlayer('other');
  const myIdx = me.idx;
  drive(sim, 'me', 1, 0, 1.1);
  assert.ok(me.trail.length >= 6);
  const cellsBefore = me.cells;
  assert.equal(ownedBy(sim, myIdx), cellsBefore);
  const touch = me.trail[Math.min(me.trail.length - 1, 4)];
  other.x = touch.x; other.y = touch.y; other.vx = 0; other.vy = 0;
  const evStart = sim.events.length;
  sim.update(STEP);
  const evs = sim.events.slice(evStart);
  const cut = evs.find((e) => e.type === 'cut' && e.id === 'me');
  assert.ok(cut, 'cut event emitted for the trail owner');
  assert.equal(cut.by, 'other');
  assert.equal(cut.cause, 'cut');
  assert.equal(cut.killed, true, 'the cut is lethal');
  assert.equal(cut.cells, cellsBefore, 'the event reports the lost country size');
  const elim = evs.find((e) => e.type === 'eliminate' && e.id === 'me');
  assert.ok(elim, 'elimination event follows the cut');
  assert.equal(elim.by, 'other');
  assert.equal(elim.cause, 'cut');
  assert.equal(elim.place, 2);
  assert.equal(me.alive, false, 'victim flag falls');
  assert.equal(me.trail.length, 0);
  assert.equal(me.cells, 0);
  assert.equal(sim.counts[myIdx], 0);
  assert.equal(ownedBy(sim, myIdx), 0, 'the whole country is wiped from the map');
  assert.equal(ownedBy(sim, other.idx), other.maxCells, 'the cutter does not inherit the land, it returns to neutral');
  assert.equal(other.cuts, 1);
  assert.equal(other.kills, 1);
  assert.ok(other.energy > TUNING.START_ENERGY, 'cutter earns energy for the knockout');
  // With only one flag left the round ends immediately.
  assert.equal(sim.state, 'ended');
  assert.equal(sim.endReason, 'last-flag');
  assert.equal(sim.winnerId, 'other');
  assert.equal(other.place, 1);

  // --- shielded trail cannot be cut (and its owner stays alive)
  sim = duelSim();
  me = sim.getPlayer('me');
  const o2 = sim.getPlayer('other');
  drive(sim, 'me', 1, 0, 1.1);
  sim.setInput('me', 1, 0, false, true);
  sim.update(STEP);
  assert.ok(me.shield > 0);
  const shieldEnergy = me.energy;
  const shieldCells = me.cells;
  const point = me.trail[Math.min(me.trail.length - 1, 3)];
  o2.x = point.x; o2.y = point.y; o2.vx = 0; o2.vy = 0;
  const ev2 = sim.events.length;
  sim.update(STEP);
  const evs2 = sim.events.slice(ev2);
  const blocked = evs2.find((e) => e.type === 'block' && e.id === 'me');
  assert.ok(blocked, 'touching a shielded trail emits a block');
  assert.equal(blocked.by, 'other');
  assert.ok(me.trail.length > 0, 'shielded trail survives');
  assert.equal(me.timesCut, 0);
  assert.equal(me.alive, true);
  assert.equal(me.cells, shieldCells);
  assert.ok(me.shieldBlocks >= 1);
  assert.ok(me.energy >= shieldEnergy * 0.9, 'no cut penalty while shielded');
  assert.equal(evs2.some((e) => e.type === 'cut' || e.type === 'eliminate'), false);
});

test('annexing enemy land converts cells and wipes out a flag that loses its last plot', () => {
  // --- steal part of a rival's land
  let sim = duelSim();
  let me = sim.getPlayer('me');
  let other = sim.getPlayer('other');
  const targets = cellsInLoopZone(sim, me, (ow) => ow === 0);
  assert.ok(targets.length >= 5, 'found test cells inside the planned loop');
  for (const i of targets) { sim.owner[i] = other.idx; sim.counts[other.idx]++; }
  other.cells = sim.counts[other.idx]; other.maxCells = other.cells;
  const otherBefore = other.cells;
  const startCells = me.cells;
  runStandardLoop(sim);
  const claim = sim.events.find((e) => e.type === 'claim' && e.id === 'me');
  assert.ok(claim, 'claim event emitted');
  assert.ok(claim.cells >= 10, `loop claimed a solid area (${claim.cells} cells)`);
  assert.equal(me.cells, startCells + claim.cells, 'loop claims the same cells whether they were neutral or enemy-held');
  assert.equal(me.cellsStolen, targets.length, 'all painted enemy cells were annexed');
  assert.equal(other.cells, otherBefore - targets.length);
  assert.equal(ownedBy(sim, other.idx), other.cells);
  assert.equal(claim.stolen, targets.length);
  assert.equal(other.alive, true, 'a flag with land left survives');

  // --- take everything: the victim is eliminated and credited to the attacker
  sim = duelSim();
  me = sim.getPlayer('me');
  const victim = sim.getPlayer('other');
  for (let i = 0; i < NN; i++) if (sim.owner[i] === victim.idx) sim.owner[i] = 0;
  sim.counts[victim.idx] = 0;
  const only = cellsInLoopZone(sim, me, (ow) => ow === 0);
  assert.ok(only.length >= 5);
  for (const i of only) { sim.owner[i] = victim.idx; sim.counts[victim.idx]++; }
  victim.cells = sim.counts[victim.idx]; victim.x = me.x + 190; victim.y = me.y + 48;
  runStandardLoop(sim);
  const elim = sim.events.find((e) => e.type === 'eliminate' && e.id === 'other');
  assert.ok(elim, 'elimination event emitted');
  assert.equal(elim.by, 'me');
  assert.equal(elim.cause, 'annexed');
  assert.equal(elim.place, 2);
  assert.equal(victim.alive, false);
  assert.equal(victim.cells, 0);
  assert.equal(sim.counts[victim.idx], 0);
  assert.equal(me.kills, 1);
  assert.equal(me.cellsStolen, only.length);
  assert.equal(ownedBy(sim, victim.idx), 0);
});

test('the ring stays wide open early, then shrinks only in the last third; rim land erodes and crossing the edge is lethal', () => {
  const sim = duelSim();
  sim.drainEvents();
  let prev = sim.radiusAt(0);
  assert.equal(prev, sim.startRadius);
  assert.ok(sim.shrinkStart > sim.shrinkTime * 0.5, 'the shrink starts in the second half of the round');
  for (let t = 0; t <= sim.shrinkStart; t += 6) {
    assert.equal(sim.radiusAt(t), sim.startRadius, `ring is fully open at t=${t}s`);
  }
  for (let t = 2; t <= sim.shrinkTime; t += 2) {
    const r = sim.radiusAt(t);
    assert.ok(r <= prev, `radius never grows (t=${t})`);
    prev = r;
  }
  assert.ok(sim.radiusAt(sim.shrinkTime - 10) > TUNING.MIN_RADIUS + 100, 'the ring is still closing calmly near the end');
  assert.ok(Math.abs(sim.radiusAt(sim.shrinkTime) - TUNING.MIN_RADIUS) < 0.01);
  assert.equal(sim.radiusAt(sim.shrinkTime + 30), TUNING.MIN_RADIUS);

  const me = sim.getPlayer('me');
  const other = sim.getPlayer('other');
  // (a) Rim land outside the ring is eroded while its owner stays safely inside.
  let rim = -1;
  for (let i = 0; i < NN; i++) {
    const gx = i % GRID.N, gy = (i / GRID.N) | 0;
    const d = Math.hypot((gx + 0.5) * GRID.CELL - GRID.HALF, (gy + 0.5) * GRID.CELL - GRID.HALF);
    if (d > 8700 && d < 8760) { rim = i; break; }
  }
  assert.ok(rim >= 0);
  sim.owner[rim] = other.idx; sim.counts[other.idx]++; other.cells = sim.counts[other.idx];
  const homeCells = other.cells - 1;
  sim.time = sim.shrinkTime - 0.5; // the ring is now ≈ MIN_RADIUS, far inside the rim cell
  sim.drainEvents();
  run(sim, 0.6);
  assert.equal(sim.owner[rim], 0, 'rim land beyond the ring is eroded by the storm');
  assert.equal(other.cells, homeCells);
  assert.equal(other.alive, true, 'a flag whose home is inside the ring survives');
  assert.equal(sim.events.some((e) => e.type === 'eliminate' && e.id === 'other'), false);

  // (b) Stepping over the storm edge is instant death — the whole country is wiped out.
  assert.ok(me.alive && Math.hypot(me.x, me.y) < sim.radius);
  const R = sim.radius;
  other.x = R + 20; other.y = 0; other.vx = 0; other.vy = 0;
  sim.drainEvents();
  sim.update(STEP);
  const evs = sim.drainEvents();
  const zone = evs.find((e) => e.type === 'zone' && e.id === 'other');
  assert.ok(zone, 'crossing the edge emits a storm-death event');
  const elim = evs.find((e) => e.type === 'eliminate' && e.id === 'other');
  assert.ok(elim, 'crossing the edge eliminates the flag');
  assert.equal(elim.cause, 'zone');
  assert.equal(other.alive, false);
  assert.equal(other.cells, 0);
  assert.equal(ownedBy(sim, other.idx), 0, 'the country is wiped from the map');
  // With only one flag left the round ends immediately.
  assert.equal(sim.state, 'ended');
  assert.equal(sim.endReason, 'last-flag');
  assert.equal(sim.winnerId, 'me');
});

test('energy fuels drawing and abilities; own land recharges it and empty energy recalls the trail', () => {
  let sim = duelSim();
  sim._spawnOrb = () => null; // isolate energy accounting from pickups and respawns
  sim.orbs.length = 0;
  const me = sim.getPlayer('me');
  me.energy = 40;
  let guard = 0;
  while (me.trail.length === 0 && guard++ < 200) { sim.setInput('me', 1, 0, false, false); sim.update(STEP); }
  assert.ok(me.trail.length > 0, 'trail started after leaving home');
  const eStartTrail = me.energy;
  drive(sim, 'me', 1, 0, 0.4);
  const eAfter = me.energy;
  const drop = eStartTrail - eAfter;
  assert.ok(drop > 0.6 && drop < 4, `drawing slowly drains energy (${drop.toFixed(2)})`);

  // Stop moving while still outside: trail stays active and keeps draining.
  drive(sim, 'me', 0, 0, 0.4);
  assert.ok(me.trail.length > 0);
  assert.ok(me.energy < eAfter - 0.6, 'standing outside with an open trail still drains energy');

  // Go home around a corner: the loop closes, claims a strip and standing on own land recharges.
  const before = me.cells;
  drive(sim, 'me', 0, 1, 0.4);
  drive(sim, 'me', -1, 0, 0.7);
  assert.ok(me.trail.length === 0);
  assert.ok(me.cells > before, 'returned home and closed the loop');
  const eHome = me.energy;
  drive(sim, 'me', 0, 0, 1.0);
  assert.ok(me.energy > eHome + 3, `own land recharges energy (${eHome.toFixed(1)} -> ${me.energy.toFixed(1)})`);

  // Empty energy while drawing triggers a free recall (no energy penalty to lose).
  sim = duelSim();
  sim._spawnOrb = () => null;
  sim.orbs.length = 0;
  const me2 = sim.getPlayer('me');
  drive(sim, 'me', 1, 0, 1.0);
  assert.ok(me2.trail.length > 0);
  const start = { x: me2.trail[0].x, y: me2.trail[0].y };
  me2.energy = 0.08;
  const mark = sim.events.length;
  drive(sim, 'me', 1, 0, 0.2);
  const cut = sim.events.slice(mark).find((e) => e.type === 'cut' && e.id === 'me');
  assert.ok(cut, 'energy recall emits a cut event');
  assert.equal(cut.cause, 'energy');
  assert.equal(cut.by, null);
  assert.equal(me2.trail.length, 0);
  assert.equal(me2.energy, 0);
  assert.ok(Math.hypot(cut.x - start.x, cut.y - start.y) < 3, 'recalled to the trail start');
  assert.equal(me2.alive, true);
  // Waiting outside after the recall must not silently start a trail and keep draining.
  drive(sim, 'me', 0, 0, 1.0);
  assert.equal(me2.trail.length, 0);
  assert.equal(me2.energy, 0);
});

/* ------------------------------------------------------------- AI & rounds */

test('disconnected humans are piloted by the AI while idle flags stay put', () => {
  const mk = () => new Sim({
    seed: 31415, twistId: 'goldenHour', difficulty: 'easy', botCount: 8, endOnHumanDeath: false,
    human: { id: 'me', name: 'Me', country: 'sy' },
  });
  const pilot = mk();
  pilot.setAutoPilot('me', true);
  const idle = mk();
  const idleStart = { x: idle.getPlayer('me').x, y: idle.getPlayer('me').y };
  for (let i = 0; i < Math.round(14 / STEP) && pilot.state === 'playing' && idle.state === 'playing'; i++) {
    pilot.update(STEP); idle.update(STEP);
    pilot.drainEvents(); idle.drainEvents();
  }
  const me = pilot.getPlayer('me');
  assert.ok(Math.hypot(me.x - idle.getPlayer('me').x, me.y - idle.getPlayer('me').y) > 60, 'autopilot moved the flag');
  const H0 = TUNING.HOME_HALF * 2 * TUNING.HOME_HALF * 2;
  assert.ok(me.cells > H0 && me.maxCells > H0, `autopilot claimed land (${me.cells} cells, peak ${me.maxCells})`);
  assert.ok(me.cellsClaimed > 0);
  const idleMe = idle.getPlayer('me');
  assert.ok(Math.hypot(idleMe.x - idleStart.x, idleMe.y - idleStart.y) < 1, 'an idle human does not move');
  assert.equal(idleMe.cells, H0);
});

test('solo round ends as soon as the human is eliminated', () => {
  const sim = new Sim({
    seed: 2025, twistId: 'goldenHour', difficulty: 'normal', botCount: 3, endOnHumanDeath: true,
    human: { id: 'me', name: 'Me', country: 'sy' },
  });
  const me = sim.getPlayer('me');
  run(sim, 0.4);
  assert.equal(sim.state, 'playing');
  // An unlucky meteor crater wipes the human's plot through a real rule path.
  sim._blast(me.x, me.y, 420, null, 'meteor');
  assert.equal(me.alive, false);
  assert.equal(me.place, 4);
  sim.drainEvents();
  sim.update(STEP);
  assert.equal(sim.state, 'ended');
  assert.equal(sim.endReason, 'eliminated');
  const winner = sim.getPlayer(sim.winnerId);
  assert.ok(winner && winner.alive && winner.place === 1);
  const end = sim.events.find((e) => e.type === 'end');
  assert.ok(end);
  // Further updates are ignored after the round ended.
  const t = sim.time;
  sim.update(STEP);
  assert.equal(sim.time, t);
});

test('finish() ranks flags by land and breaks ties with energy', () => {
  const sim = duelSim();
  const mk = (id) => sim.getPlayer(id);
  const [a, b] = [mk('me'), mk('other')];
  // Give "other" clearly more land by repainting neutral cells.
  let need = 320 - b.cells;
  for (let i = 0; i < NN && need > 0; i++) {
    if (sim.owner[i] !== 0) continue;
    const gx = i % GRID.N, gy = (i / GRID.N) | 0;
    const cx = (gx + 0.5) * GRID.CELL - GRID.HALF, cy = (gy + 0.5) * GRID.CELL - GRID.HALF;
    if (Math.hypot(cx - b.x, cy - b.y) > 600) continue;
    sim.owner[i] = b.idx; sim.counts[b.idx]++; b.cells++; need--;
  }
  assert.equal(need, 0);
  a.energy = 120; b.energy = 40;
  sim.finish('time');
  assert.equal(sim.state, 'ended');
  assert.equal(sim.winnerId, 'other');
  assert.equal(b.place, 1);
  assert.equal(a.place, 2);
  const end = sim.events.find((e) => e.type === 'end');
  assert.equal(end.reason, 'time');

  // Equal land: higher energy wins.
  const sim2 = duelSim();
  const x = sim2.getPlayer('me'), y = sim2.getPlayer('other');
  assert.equal(x.cells, y.cells);
  x.energy = 55; y.energy = 90;
  sim2.finish('time');
  assert.equal(sim2.winnerId, 'other');
  assert.equal(y.place, 1);
  assert.equal(x.place, 2);
});

test('difficulty changes how hard bots compete for land', () => {
  const measure = (difficulty) => {
    let claimed = 0, cells = 0, stolen = 0, blocks = 0, runs = 3;
    for (let k = 0; k < runs; k++) {
      const sim = new Sim({
        seed: 5000 + k * 101, twistId: 'goldenHour', difficulty, botCount: 12,
        human: { id: 'obs', name: 'Obs', country: 'sy' }, endOnHumanDeath: false,
      });
      sim.setAutoPilot('obs', true);
      run(sim, 95);
      sim.drainEvents();
      const bots = sim.players.filter((p) => p.isBot);
      claimed += bots.reduce((n, p) => n + p.cellsClaimed, 0);
      cells += bots.reduce((n, p) => n + p.cells, 0);
      stolen += bots.reduce((n, p) => n + p.cellsStolen, 0);
      blocks += bots.reduce((n, p) => n + p.shieldBlocks, 0);
    }
    return { claimed: claimed / runs, cells: cells / runs, stolen: stolen / runs, blocks: blocks / runs };
  };
  const easy = measure('easy'), normal = measure('normal'), hard = measure('hard'), insane = measure('insane');
  assert.ok(normal.claimed > easy.claimed, `normal beats easy (${normal.claimed} vs ${easy.claimed})`);
  assert.ok(hard.claimed > normal.claimed, `hard beats normal (${hard.claimed} vs ${normal.claimed})`);
  assert.ok(insane.claimed > hard.claimed, `insane beats hard (${insane.claimed} vs ${hard.claimed})`);
  assert.ok(insane.stolen > easy.stolen * 1.5, 'harder bots annex more enemy land');
  assert.ok(insane.blocks > easy.blocks, 'harder bots use shields to protect trails');
  assert.ok(DIFFICULTY.easy.reaction > DIFFICULTY.insane.reaction);
  assert.ok(DIFFICULTY.easy.reach < DIFFICULTY.insane.reach);
});

test('bots claim land, cut trails, shield, dash and pick up power-ups in a full round', () => {
  const sim = new Sim({ seed: 12345, twistId: 'goldenHour', difficulty: 'normal', botCount: 10, humans: [] });
  const counts = {};
  let powerups = 0;
  while (sim.state === 'playing') {
    sim.update(STEP);
    for (const e of sim.drainEvents()) counts[e.type] = (counts[e.type] || 0) + 1;
  }
  sim.drainEvents();
  assert.equal(sim.state, 'ended');
  assert.ok(['time', 'last-flag'].includes(sim.endReason));
  assert.ok(sim.winnerId && sim.getPlayer(sim.winnerId));
  const places = sim.players.map((p) => p.place).sort((a, b) => a - b);
  assert.deepEqual(places, Array.from({ length: 10 }, (_, i) => i + 1), 'places are a unique 1..N permutation');
  const sorted = sim.getRankings();
  assert.ok(sorted[0].alive && sorted[0].place === 1, 'the winner tops the final ranking');
  assert.ok((counts.claim || 0) > 100, `bots claimed land (${counts.claim})`);
  assert.ok((counts.cut || 0) >= 1, `bots cut trails (${counts.cut})`);
  assert.ok((counts.shield || 0) > 0, 'bots used shields');
  assert.ok((counts.dash || 0) > 0, 'bots dashed');
  assert.ok((counts.orb || 0) + (counts.gold || 0) > 50, 'bots collected energy orbs');
  assert.ok(Object.keys(counts).includes('power'), 'power-ups were picked up');
  assert.ok((counts.eliminate || 0) >= 1, 'a flag was wiped out');
  const bots = sim.players;
  assert.ok(bots.some((p) => p.cellsClaimed > 60 && p.maxCells > 60), 'a bot grew a real territory');
  assert.ok(bots.some((p) => p.cuts > 0));
  assert.ok(bots.some((p) => p.cellsStolen > 0));
  for (const p of bots) {
    assert.equal(p.cells, sim.counts[p.idx]);
    assert.equal(ownedBy(sim, p.idx), p.cells);
    if (!p.alive) assert.equal(p.cells, 0);
  }
  const owned = bots.reduce((n, p) => n + p.cells, 0);
  assert.equal(owned, bots.reduce((n, p) => n + ownedBy(sim, p.idx), 0), 'final grid matches every surviving flag');
  assert.ok(owned > 15, `some land remains inside the final ring (${owned} cells)`);
  const claimedTotal = bots.reduce((n, p) => n + p.cellsClaimed, 0);
  assert.ok(claimedTotal > 700, `the map was reshaped heavily during the round (${claimedTotal} cells claimed)`);
  assert.ok(bots.reduce((n, p) => n + p.maxCells, 0) > 700, 'flags reached large peaks');
  // Powers were applied to whoever grabbed them.
  assert.ok(bots.some((p) => p.maxEnergy > TUNING.START_ENERGY + 1 || p.energy !== TUNING.START_ENERGY));
});

test('random events warn before they strike and meteor season adds strikes', () => {
  const sim = new Sim({ seed: 12345, twistId: 'goldenHour', difficulty: 'normal', botCount: 10, humans: [] });
  const seq = [];
  let strikes = 0;
  while (sim.state === 'playing') {
    sim.update(STEP);
    for (const e of sim.drainEvents()) {
      if (e.type === 'eventWarn') seq.push({ type: 'warn', ev: e.event });
      else if (e.type === 'eventStart') seq.push({ type: 'start', ev: e.event });
      else if (e.type === 'eventEnd') seq.push({ type: 'end', ev: e.event });
      else if (e.type === 'meteor') strikes++;
    }
  }
  const events = seq.filter((s) => s.type === 'warn').map((s) => s.ev);
  assert.ok(events.length >= 4, `several events fired (${events.length})`);
  assert.ok(new Set(events).size >= 2, 'more than one kind of event appeared');
  const open = new Set();
  for (const step of seq) {
    if (step.type === 'warn') { assert.equal(open.has(step.ev), false, 'no double warning'); open.add(step.ev); }
    else if (step.type === 'start') { assert.ok(open.has(step.ev), `event ${step.ev} starts only after warning`); open.delete(step.ev); }
    else if (step.type === 'end') { /* event ended */ }
  }
  assert.equal(strikes > 0, events.includes('meteor'), 'meteor events produce live strikes');

  // Meteor Season: across several full rounds it throws far more meteor strikes than a calm twist.
  const runStrikes = (twistId, seed) => {
    const s = new Sim({ seed, twistId, difficulty: 'normal', botCount: 8, humans: [] });
    let n = 0;
    while (s.state === 'playing') {
      s.update(STEP);
      for (const e of s.drainEvents()) if (e.type === 'meteor') n++;
    }
    return n;
  };
  let stormStrikes = 0, calmStrikes = 0;
  for (const seed of [21, 22, 23, 24, 25, 26, 27, 28]) { stormStrikes += runStrikes('meteorSeason', seed); calmStrikes += runStrikes('goldenHour', seed); }
  assert.ok(stormStrikes > calmStrikes * 1.5, `meteor season strikes more often (${stormStrikes} vs ${calmStrikes})`);
});

test('every twist applies its own rules to the round', () => {
  const mk = (twistId) => new Sim({
    seed: 2024, twistId, difficulty: 'normal', botCount: 0,
    humans: [{ id: 'me', name: 'Me', country: 'sy' }, { id: 'other', name: 'Other', country: 'eg' }],
  });
  for (const key of TWIST_KEYS) {
    const sim = mk(key);
    assert.equal(sim.twistId, key);
    assert.equal(sim.twist, TWISTS[key]);
  }
  // energyRush: orbs are worth +30% and there are more of them.
  const rush = mk('energyRush');
  assert.ok(rush.orbs.some((o) => o.type === 0 && o.value === Math.round(TUNING.ORB_VALUE * 1.3)));
  assert.ok(rush.orbs.some((o) => o.type === 1 && o.value === Math.round(TUNING.GOLD_VALUE * 1.3)));
  assert.ok(rush.orbs.length > mk('goldenHour').orbs.length, 'energyRush spawns denser orbs');

  // swiftBlades: the opening dash costs 9 instead of 12.
  const swift = mk('swiftBlades');
  const swiftMe = swift.getPlayer('me');
  const s0 = swiftMe.energy;
  swift.setInput('me', 0, 0, true, false);
  swift.update(STEP);
  assert.ok(swiftMe.dashCd > 0, 'dash fired');
  assert.ok(swiftMe.energy >= s0 - 9.5 && swiftMe.energy <= s0 - 8.5, `swift dash cost (${(s0 - swiftMe.energy).toFixed(2)})`);
  const norm = mk('goldenHour');
  const normMe = norm.getPlayer('me');
  const n0 = normMe.energy;
  norm.setInput('me', 0, 0, true, false);
  norm.update(STEP);
  assert.ok(normMe.energy < n0 - 10, 'standard dash costs 12');

  // fortress: shield lasts longer and costs less.
  const fort = mk('fortress');
  const fortMe = fort.getPlayer('me');
  const f0 = fortMe.energy;
  fort.setInput('me', 0, 0, false, true);
  fort.update(STEP);
  assert.ok(fortMe.shield > 3.4, 'fortress shield duration');
  assert.ok(f0 - fortMe.energy <= 15.2, 'fortress shield cost');

  // goldenHour: far more golden orbs.
  const golden = mk('goldenHour');
  const goldFrac = golden.orbs.filter((o) => o.type === 1).length / golden.orbs.length;
  assert.ok(goldFrac > 0.15, `goldenHour gold fraction ${goldFrac.toFixed(2)}`);

  // tightArena: smaller start ring and faster storm.
  const tight = mk('tightArena');
  assert.equal(tight.radiusAt(0), 7800);
  assert.ok(tight.radiusAt(100) < mk('goldenHour').radiusAt(100), 'tight arena closes faster');

  // giants: bigger starting energy reserve.
  const giants = mk('giants');
  assert.equal(giants.getPlayer('me').energy, 90);

  // meteorSeason: events come sooner / more often and a meteor event carries extra meteors.
  const storm = mk('meteorSeason');
  assert.ok(storm.twist.eventEvery < 0.7 && storm.twist.meteorCount >= 2);
  let sawMeteor = false;
  for (let i = 0; i < 40 && !sawMeteor; i++) {
    storm.lastEventType = null;
    storm.meteors.length = 0;
    storm._startEvent();
    if (storm.event && storm.event.type === 'meteor') {
      sawMeteor = true;
      const base = 5 + Math.min(4, Math.floor(2 / 3));
      assert.ok(storm.meteors.length >= base + 2, 'meteor season adds extra meteors to every storm');
    }
  }
  assert.ok(sawMeteor);
});

test('a self-crossing loop closes on its own and turns the drawn shape into land', () => {
  const sim = duelSim();
  const me = sim.getPlayer('me');
  const start = me.cells;
  const hx = me.x, hy = me.y;
  // Leave home to the right, dip down, head left, then turn up and cross our own outbound trail.
  drive(sim, 'me', 1, 0, 1.35);
  drive(sim, 'me', 0, 1, 0.5);
  drive(sim, 'me', -1, 0, 0.8);
  assert.ok(me.trail.length > 0, 'still drawing before the self-crossing');
  drive(sim, 'me', 0, -1, 0.55);
  const evs = sim.drainEvents();
  const claim = evs.find((e) => e.type === 'claim' && e.id === 'me');
  assert.ok(claim, 'crossing our own trail closes the loop automatically');
  assert.equal(claim.self, 1);
  assert.equal(claim.stolen, 0);
  assert.ok(claim.cells >= 20, `the drawn circle plus corridor became land (${claim.cells} cells)`);
  assert.equal(me.cells, start + claim.cells);
  assert.equal(sim.counts[me.idx], me.cells);
  assert.equal(ownedBy(sim, me.idx), me.cells);
  assert.equal(me.trail.length, 0, 'trail is cleared after the automatic claim');
  assert.equal(me.alive, true);
  assert.ok(Math.abs(me.y - hy) < 30, 'flag finished on the exit corridor after crossing its trail');
  // The corridor along the outbound trail is ours, keeping the new circle attached to the old country.
  assert.equal(sim._ownerAt(hx + 180, hy + 6), me.idx, 'outbound trail cell belongs to the flag');
  assert.equal(sim._ownerAt(hx + 150, hy + 30), me.idx, 'enclosed circle interior belongs to the flag');
  // Walking around on the freshly claimed land does not start a new trail.
  drive(sim, 'me', 0, 0, 0.2);
  assert.equal(me.trail.length, 0);
});

test('power-ups apply their documented effects', () => {
  assert.deepEqual(POWERUP_KEYS.slice().sort(), ['aegis', 'magnet', 'overdrive', 'surge']);
  const sim = duelSim();
  sim.orbs.length = 0;
  const me = sim.getPlayer('me');
  me.energy = 50;
  sim._applyPowerup(me, { type: 'surge' });
  assert.equal(me.energy, 50 + 36);
  assert.ok(me.maxEnergy >= 86);
  sim._applyPowerup(me, { type: 'overdrive' });
  assert.equal(me.overdrive, POWERUPS.overdrive.duration);
  sim._applyPowerup(me, { type: 'aegis' });
  assert.equal(me.aegis, POWERUPS.aegis.duration);
  assert.equal(me.shield, POWERUPS.aegis.duration);
  sim._applyPowerup(me, { type: 'magnet' });
  assert.equal(me.magnet, POWERUPS.magnet.duration);
  const powers = sim.events.filter((e) => e.type === 'power').map((e) => e.power);
  assert.deepEqual(powers, ['surge', 'overdrive', 'aegis', 'magnet']);

  // Overdrive makes dashing cheaper; surge caps at MAX_ENERGY.
  me.energy = TUNING.MAX_ENERGY - 2;
  sim._applyPowerup(me, { type: 'surge' });
  assert.equal(me.energy, TUNING.MAX_ENERGY);
  // Magnet pulls a nearby orb in and collects it without touching it.
  sim.orbs.length = 0;
  me.overdrive = 0; me.magnet = POWERUPS.magnet.duration; me.energy = 20;
  sim.orbs.push({ id: 999, x: me.x + 110, y: me.y, type: 0, value: TUNING.ORB_VALUE, temp: false, life: 0, phase: 0 });
  drive(sim, 'me', 0, 0, 1.0);
  assert.ok(me.orbsCollected >= 1, 'magnet pulled the orb in');
  assert.ok(me.energy > 20, 'collected orb restored energy');
  assert.ok((sim.events.find((e) => e.type === 'power') || {}).power);
});
