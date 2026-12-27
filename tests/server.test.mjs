/*
 * Authoritative multiplayer server tests. They start a real HTTP + WebSocket
 * server on an ephemeral local port and talk to it with real WebSocket clients
 * (Node 22 global WebSocket) — no mocks and no network access required.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createGameServer } from '../server/server.js';
import { MP, encodePlayer, encodeOrb, normalizeCode, validRoomCode, decodePlayer, decodeOrb, decodeTerritoryRLE } from '../js/protocol.js';
import { TWIST_KEYS, TWISTS, TUNING, GRID } from '../js/sim.js';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* ------------------------------------------------------------ test client */
class TestClient {
  constructor(url) {
    this.url = url;
    this.msgs = [];
    this.waiters = [];
    this.closed = false;
    this.ws = new WebSocket(url);
    this.opened = new Promise((resolve, reject) => {
      this.ws.addEventListener('open', () => resolve(this));
      this.ws.addEventListener('error', () => reject(new Error('WebSocket failed to connect to ' + url)));
    });
    this.ws.addEventListener('message', (ev) => {
      let msg;
      try { msg = JSON.parse(String(ev.data)); } catch (e) { return; }
      this.msgs.push(msg);
      for (let i = 0; i < this.waiters.length; i++) {
        const w = this.waiters[i];
        if (w.pred(msg)) {
          this.waiters.splice(i, 1);
          clearTimeout(w.timer);
          w.resolve(msg);
          i--;
        }
      }
    });
    this.ws.addEventListener('close', () => {
      this.closed = true;
      for (const w of this.waiters.splice(0)) {
        clearTimeout(w.timer);
        w.reject(new Error(`socket closed while waiting for ${w.label}`));
      }
    });
  }

  static async connect(url) {
    const c = new TestClient(url);
    await c.opened;
    c.welcome = await c.next((m) => m.t === 'welcome', { label: 'welcome' });
    c.id = c.welcome.id;
    return c;
  }

  mark() { return this.msgs.length; }

  async next(pred, { from = 0, timeout = 5000, label = 'message' } = {}) {
    for (let i = from; i < this.msgs.length; i++) if (pred(this.msgs[i])) return this.msgs[i];
    return await new Promise((resolve, reject) => {
      const w = { pred, resolve, reject, label, timer: null };
      w.timer = setTimeout(() => {
        const idx = this.waiters.indexOf(w);
        if (idx >= 0) this.waiters.splice(idx, 1);
        const seen = this.msgs.slice(from).map((m) => m.t + (m.code ? ':' + m.code : '') + (m.room ? ':' + m.room.state : '')).join(', ');
        reject(new Error(`timeout waiting for ${label}; received since mark: [${seen}]`));
      }, timeout);
      this.waiters.push(w);
    });
  }

  send(obj) { this.ws.send(JSON.stringify(obj)); }
  sendRaw(data) { this.ws.send(data); }

  close() { try { this.ws.close(); } catch (e) { /* already closed */ } }

  async waitClose(timeout = 2000) {
    if (this.closed) return true;
    return await new Promise((resolve) => {
      const timer = setTimeout(() => resolve(false), timeout);
      this.ws.addEventListener('close', () => { clearTimeout(timer); resolve(true); }, { once: true });
    });
  }
}

/* ------------------------------------------------------------- test server */
async function startServer(t, opts = {}) {
  const game = createGameServer({ log: process.env.TEST_SERVER_LOG ? (...a) => console.log('[srv]', ...a) : null, ...opts });
  const addr = await game.listen(0, '127.0.0.1');
  const clients = [];
  const env = {
    game, port: addr.port,
    base: `http://127.0.0.1:${addr.port}`,
    ws: `ws://127.0.0.1:${addr.port}/ws`,
    async client() {
      const c = await TestClient.connect(env.ws);
      clients.push(c);
      return c;
    },
  };
  t.after(async () => {
    for (const c of clients) c.close();
    await sleep(60);
    await game.close();
  });
  return env;
}

async function createRoom(c, name, country = 'sy') {
  const from = c.mark();
  c.send({ t: 'create', name, country });
  const msg = await c.next((m) => m.t === 'room' && m.room.state === 'lobby' && m.room.players.some((p) => p.name === name), { from, label: 'room created' });
  return msg.room;
}

async function joinRoom(c, code, name, country = 'eg') {
  const from = c.mark();
  c.send({ t: 'join', code, name, country });
  const msg = await c.next((m) => m.t === 'room' && m.room.code === normalizeCode(code) && m.room.players.some((p) => p.name === name), { from, label: 'room joined' });
  return msg.room;
}

async function expectError(c, fn, code, ctx) {
  const from = c.mark();
  fn();
  const err = await c.next((m) => m.t === 'error' && m.code === code, { from, label: `error ${code}` });
  if (ctx) assert.equal(err.ctx, ctx);
  return err;
}

/* ------------------------------------------------------------------ HTTP */

test('static file serving, /health and blocked paths', async (t) => {
  const { base } = await startServer(t, { roundTimeLimit: 10 });

  const health = await fetch(base + '/health');
  assert.equal(health.status, 200);
  assert.match(health.headers.get('content-type'), /application\/json/);
  assert.equal(health.headers.get('access-control-allow-origin'), '*');
  const hj = await health.json();
  assert.equal(hj.ok, true);
  assert.equal(hj.name, 'nations-io');
  assert.equal(hj.snapHz, MP.SNAP_HZ);
  assert.equal(hj.targetTotal, MP.TARGET_TOTAL);
  assert.equal(typeof hj.rooms, 'number');

  const index = await fetch(base + '/');
  assert.equal(index.status, 200);
  assert.match(index.headers.get('content-type'), /text\/html/);
  const html = await index.text();
  assert.match(html, /NATIONS\.IO/);
  assert.match(html, /game\.js/);
  assert.match(html, /style\.css/);

  const js = await fetch(base + '/js/sim.js');
  assert.equal(js.status, 200);
  assert.match(js.headers.get('content-type'), /javascript/);
  assert.match(await js.text(), /export class Sim/);

  const flag = await fetch(base + '/flags/sy.svg');
  assert.equal(flag.status, 200);
  assert.match(flag.headers.get('content-type'), /image\/svg\+xml/);
  assert.match(await flag.text(), /<svg/);

  const head = await fetch(base + '/', { method: 'HEAD' });
  assert.equal(head.status, 200);
  assert.equal(await head.text(), '');

  const post = await fetch(base + '/', { method: 'POST' });
  assert.equal(post.status, 405);

  for (const blocked of ['/server/server.js', '/server/', '/tests/server.test.mjs', '/node_modules/ws/package.json', '/.git/config', '/..%2fserver%2fserver.js', '/%2e%2e%2f.env', '/js/../server/server.js', '/.env']) {
    const res = await fetch(base + blocked, { redirect: 'manual' });
    assert.ok([400, 403, 404].includes(res.status), `${blocked} must be blocked, got ${res.status}`);
  }
  const missing = await fetch(base + '/does-not-exist.txt');
  assert.equal(missing.status, 404);
});

test('static server can be disabled for API-only deployments', async (t) => {
  const { base } = await startServer(t, { serveStatic: false });
  const health = await fetch(base + '/health');
  assert.equal(health.status, 200);
  const index = await fetch(base + '/');
  assert.equal(index.status, 404);
});

/* ------------------------------------------------------------- WebSockets */

test('protocol helpers normalize codes and round-trip wire tuples', () => {
  assert.equal(normalizeCode(' ab-c1 23 '), 'ABC123');
  assert.equal(normalizeCode(null), '');
  assert.equal(validRoomCode('ABC234'), true);
  assert.equal(validRoomCode('ABC12'), false);
  assert.equal(validRoomCode('ABC10O'), false, '0/O/1/I are not part of the alphabet');
  assert.equal(validRoomCode('abcdef'), false);
  assert.equal(validRoomCode('ABC 23'), false);

  const player = {
    id: 'p1', name: 'Tester', country: 'sy', x: 12.3456, y: -98.7654, vx: 1.234, vy: -2.345, radius: 13.456,
    energy: 54.321, alive: true, shield: 1.23, shieldCd: 2.34, dashCd: 0.56, dashTime: 0.12, dashDx: 0.7071, dashDy: -0.7071,
    overdrive: 0, aegis: 1.2, magnet: 3.4, hitFlash: 0.25, place: 3, kills: 2, isBot: false, cells: 48,
  };
  const tuple = encodePlayer(player);
  assert.ok(Array.isArray(tuple) && tuple.length === MP.PLAYER_FIELDS && tuple.length === 24);
  const back = decodePlayer(tuple);
  assert.equal(back.id, 'p1');
  assert.equal(back.name, 'Tester');
  assert.equal(back.country, 'sy');
  assert.ok(Math.abs(back.x - 12.35) < 1e-9 && Math.abs(back.y + 98.77) < 1e-9);
  assert.equal(back.alive, true);
  assert.equal(back.place, 3);
  assert.equal(back.kills, 2);
  assert.equal(back.isBot, false);
  assert.equal(back.cells, 48);

  const orbTuple = encodeOrb({ id: 7, x: 1.234, y: 2.345, type: 0, value: 3, temp: true, life: 4.321, phase: 0.5 });
  assert.deepEqual(orbTuple, [7, 1.23, 2.35, 0, 3, 1, 4.32, 0.5]);
  const orb = decodeOrb([42, 100.126, -50.554, 1, 9, 0, 0, 0.1234]);
  assert.deepEqual(orb, { id: 42, x: 100.126, y: -50.554, type: 1, value: 9, temp: false, life: 0, phase: 0.1234 });
});

test('lobby lifecycle: create, join, validation, host-only controls, bots toggle', async (t) => {
  const env = await startServer(t, { roundTimeLimit: 20 });
  const c1 = await env.client();
  assert.ok(c1.welcome.id);
  assert.equal(c1.welcome.snapHz, MP.SNAP_HZ);
  assert.equal(c1.welcome.targetTotal, MP.TARGET_TOTAL);
  assert.equal(c1.welcome.roundTime, 20, 'server tells clients the real round time limit');

  // Invalid name is rejected before any room exists.
  await expectError(c1, () => c1.send({ t: 'create', name: '  <>  ', country: 'sy' }), 'invalid_name', 'connect');
  await expectError(c1, () => c1.send({ t: 'create', name: '   ', country: 'sy' }), 'invalid_name', 'connect');
  assert.equal(env.game.rooms.size, 0);

  const room = await createRoom(c1, 'Alice', 'sy');
  assert.equal(validRoomCode(room.code), true);
  assert.equal(room.code.length, MP.CODE_LEN);
  assert.equal(room.hostId, c1.id);
  assert.equal(room.state, 'lobby');
  assert.equal(room.bots, true);
  assert.equal(room.targetTotal, MP.TARGET_TOTAL);
  assert.equal(room.roundTime, 20);
  assert.deepEqual(room.players, [{ id: c1.id, name: 'Alice', country: 'sy' }]);
  assert.equal(room.rounds, 0);
  assert.equal(room.wins[c1.id], 0);

  const c2 = await env.client();
  const room2 = await joinRoom(c2, room.code.toLowerCase(), 'Bob', 'eg');
  assert.equal(room2.players.length, 2);
  assert.deepEqual(room2.players.map((p) => p.name), ['Alice', 'Bob']);
  assert.equal(room2.players[1].country, 'eg');
  // The host also gets the updated room broadcast.
  const hostRoom = await c1.next((m) => m.t === 'room' && m.room.players.length === 2 && m.room.state === 'lobby', { label: 'host sees Bob' });
  assert.equal(hostRoom.room.code, room.code);

  // Duplicate names (case-insensitive) and unknown/invalid codes are rejected.
  const c3 = await env.client();
  await expectError(c3, () => c3.send({ t: 'join', code: room.code, name: 'bob', country: 'fr' }), 'name_taken', 'connect');
  await expectError(c3, () => c3.send({ t: 'join', code: 'ZZZZZZ', name: 'Cara', country: 'fr' }), 'room_not_found', 'connect');
  await expectError(c3, () => c3.send({ t: 'join', code: 'abc', name: 'Cara', country: 'fr' }), 'invalid_code', 'connect');
  await expectError(c3, () => c3.send({ t: 'join', code: 'ABC10O', name: 'Cara', country: 'fr' }), 'invalid_code', 'connect');
  // Invalid country falls back to the default flag.
  const room3 = await joinRoom(c3, room.code, 'Cara', 'not-a-country');
  assert.equal(room3.players.length, 3);
  assert.equal(room3.players.find((p) => p.id === c3.id).country, 'sy');

  // Only the host can toggle bots or start.
  await expectError(c2, () => c2.send({ t: 'setBots', on: false }), 'not_host', 'lobby');
  await expectError(c2, () => c2.send({ t: 'start' }), 'not_host', 'lobby');

  // Toggle bots off: three humans can still start (>= 2 participants).
  const botsOffFrom = c1.mark();
  c1.send({ t: 'setBots', on: false });
  const updated = await c1.next((m) => m.t === 'room' && m.room.bots === false, { from: botsOffFrom, label: 'bots off' });
  assert.equal(updated.room.bots, false);

  // A fresh solo room with 1 human and bots off is refused with need_players.
  const solo = await env.client();
  const soloRoom = await createRoom(solo, 'Solo', 'eg');
  const soloOffFrom = solo.mark();
  solo.send({ t: 'setBots', on: false });
  await solo.next((m) => m.t === 'room' && m.room.bots === false, { from: soloOffFrom, label: 'solo bots off' });
  await expectError(solo, () => solo.send({ t: 'start' }), 'need_players', 'lobby');
  assert.equal(env.game.rooms.get(soloRoom.code).state, 'lobby');

  // Unknown message types and junk are ignored without killing the socket.
  c1.send({ t: 'does-not-exist' });
  c1.send({});
  const botsOnFrom = c1.mark();
  c1.send({ t: 'setBots', on: true }); // back on
  const onAgain = await c1.next((m) => m.t === 'room' && m.room.bots === true, { from: botsOnFrom, label: 'bots on again' });
  assert.equal(onAgain.room.state, 'lobby');
  assert.equal(c1.closed, false);
});

test('starting a round sends authoritative snapshots, applies inputs and rejects late joins', async (t) => {
  const env = await startServer(t, { roundTimeLimit: 30 });
  const c1 = await env.client();
  const c2 = await env.client();
  const room = await createRoom(c1, 'Alice', 'sy');
  await joinRoom(c2, room.code, 'Bob', 'eg');

  const f1 = c1.mark(), f2 = c2.mark();
  c1.send({ t: 'start' });
  const full1 = await c1.next((m) => m.t === 'snap' && m.full === true, { from: f1, label: 'Alice full snapshot' });
  const full2 = await c2.next((m) => m.t === 'snap' && m.full === true, { from: f2, label: 'Bob full snapshot' });
  assert.deepEqual(full1, full2, 'both players start from the same authoritative snapshot');
  assert.equal(full1.state, 'playing');
  assert.equal(full1.time, 0);
  assert.ok(Number.isInteger(full1.seed) && full1.seed >= 0);
  assert.ok(TWIST_KEYS.includes(full1.twistId));
  assert.equal(full1.players.length, MP.TARGET_TOTAL);
  assert.ok(Array.isArray(full1.orbs) && full1.orbs.length >= 80, 'fuel orbs are spawned');
  assert.equal(full1.difficulty, 'normal');
  const NN = GRID.N * GRID.N;
  assert.equal(full1.territoryEncoding, 'rle', 'full snapshot carries the grid as run-length pairs');
  assert.ok(Array.isArray(full1.territory) && full1.territory.length % 2 === 0 && full1.territory.length < NN, 'RLE is compact');
  const grid = new Int16Array(NN);
  assert.equal(decodeTerritoryRLE(full1.territory, grid), NN, 'RLE covers the whole grid');
  assert.ok(grid.every((v) => Number.isInteger(v) && v >= 0 && v <= MP.TARGET_TOTAL));
  assert.ok(full1.territory.reduce((n, v, i) => n + (i % 2 === 0 ? v : 0), 0) === NN, 'run lengths sum to the grid size');
  assert.ok(full1.mapCells > 300000 && full1.mapCells <= NN);
  assert.ok(full1.trails && typeof full1.trails === 'object');
  assert.equal(full1.gridN, GRID.N);

  const players = full1.players.map(decodePlayer);
  const alice = players.find((p) => p.id === c1.id);
  const bob = players.find((p) => p.id === c2.id);
  assert.equal(alice.name, 'Alice'); assert.equal(alice.country, 'sy'); assert.equal(alice.isBot, false); assert.equal(alice.alive, true);
  assert.equal(bob.name, 'Bob'); assert.equal(bob.country, 'eg'); assert.equal(bob.isBot, false);
  assert.equal(players.filter((p) => p.isBot).length, MP.TARGET_TOTAL - 2);
  assert.equal(players.filter((p) => !p.isBot).length, 2);
  const ownedByCode = new Array(MP.TARGET_TOTAL + 1).fill(0);
  for (const v of grid) if (v > 0) ownedByCode[v]++;
  const ownedCells = ownedByCode.reduce((a, b) => a + b, 0);
  assert.ok(ownedCells >= MP.TARGET_TOTAL * 30, `every flag starts with real land (${ownedCells} cells)`);
  for (let k = 1; k <= MP.TARGET_TOTAL; k++) {
    assert.ok(ownedByCode[k] >= 30, `flag #${k} owns a home plot`);
    assert.equal(ownedByCode[k], players[k - 1].cells, `player #${k} cell count matches the grid`);
  }
  for (const p of players) {
    assert.ok(Math.abs(p.x) <= GRID.HALF && Math.abs(p.y) <= GRID.HALF);
    assert.ok(p.energy > 0 && p.radius > 0);
    assert.ok(p.cells >= 30, `${p.name} owns a home plot`);
  }
  const aliceHome = { x: alice.x, y: alice.y };
  const orbs = full1.orbs.map(decodeOrb);
  assert.equal(new Set(orbs.map((o) => o.id)).size, orbs.length, 'orb ids are unique');
  const orbMult = TWISTS[full1.twistId].orbMult || 1;
  const orbValues = [TUNING.ORB_VALUE, TUNING.GOLD_VALUE].map((v) => Math.round(v * orbMult));
  assert.ok(orbs.every((o) => [0, 1].includes(o.type) && orbValues.includes(o.value)), `orb values match twist ${full1.twistId}`);
  assert.ok(orbs.some((o) => o.type === 0) && orbs.some((o) => o.type === 1));

  // The room is now playing; the host gets the room state too.
  const playingRoom = await c1.next((m) => m.t === 'room' && m.room.state === 'playing', { from: f1 });
  assert.equal(playingRoom.room.rounds, 1);

  // A late joiner is refused with room_started.
  const late = await env.client();
  await expectError(late, () => late.send({ t: 'join', code: room.code, name: 'Late', country: 'fr' }), 'room_started', 'connect');

  // Delta snapshots arrive at ~20 Hz.
  const snapFrom = c1.mark();
  await sleep(420);
  const deltas = c1.msgs.slice(snapFrom).filter((m) => m.t === 'snap');
  assert.ok(deltas.length >= 5, `expected regular snapshots, got ${deltas.length}`);
  assert.ok(deltas.length <= 14, `snapshots must not flood (got ${deltas.length})`);
  for (const d of deltas) {
    assert.equal(d.full, undefined);
    assert.equal(d.t, 'snap');
    assert.equal(d.state, 'playing');
    assert.equal(d.players.length, MP.TARGET_TOTAL);
    assert.equal(typeof d.time, 'number');
    assert.equal(typeof d.radius, 'number');
    assert.equal(typeof d.srvT, 'number');
  }
  const orbMap = new Map(full1.orbs.map((o) => [o[0], decodeOrb(o)]));
  for (const d of deltas) {
    assert.equal(d.full, undefined);
    assert.equal(d.t, 'snap');
    assert.equal(d.state, 'playing');
    assert.equal(d.players.length, MP.TARGET_TOTAL);
    assert.ok(d.players.every((a) => a.length === MP.PLAYER_FIELDS));
    assert.equal(typeof d.time, 'number');
    assert.equal(typeof d.radius, 'number');
    assert.equal(typeof d.srvT, 'number');
    assert.ok(d.trails && typeof d.trails === 'object', 'each snapshot carries live trails');
    if (d.terr) {
      assert.ok(Array.isArray(d.terr) && d.terr.length % 2 === 0);
      for (let k = 0; k < d.terr.length; k += 2) {
        assert.ok(Number.isInteger(d.terr[k]) && d.terr[k] >= 0 && d.terr[k] < NN);
        assert.ok(Number.isInteger(d.terr[k + 1]) && d.terr[k + 1] >= 0 && d.terr[k + 1] <= MP.TARGET_TOTAL);
      }
    }
    if (d.orbsU) for (const a of d.orbsU) { assert.equal(a.length, 8); const o = decodeOrb(a); orbMap.set(o.id, o); }
    if (d.orbsR) for (const id of d.orbsR) orbMap.delete(id);
  }
  assert.ok(deltas[0].time >= 0);
  assert.ok(orbMap.size >= 800 && orbMap.size <= 2400, 'delta orbs reconstruct a sane arena');
  const dPlayers = deltas[0].players.map(decodePlayer);
  assert.equal(dPlayers.length, MP.TARGET_TOTAL);
  assert.ok(dPlayers.some((p) => p.id === c1.id) && dPlayers.some((p) => p.id === c2.id));

  // Player inputs drive movement on the server (all kept inside the bots' opening grace period).
  const beforeSnap = c1.msgs.slice(snapFrom).filter((m) => m.t === 'snap').pop();
  const beforeAlice = decodePlayer(beforeSnap.players.find((a) => a[0] === c1.id));
  const moveFrom = c1.mark();
  for (let i = 0; i < 34; i++) {
    c1.send({ t: 'input', x: 1, y: 0, dash: false, shield: false });
    await sleep(24);
  }
  const tAfter = beforeSnap.time + 0.5;
  const later = await c1.next((m) => m.t === 'snap' && !m.full && m.time >= tAfter, { from: moveFrom, label: 'snapshot after movement' });
  const movedAlice = decodePlayer(later.players.find((a) => a[0] === c1.id));
  assert.ok(movedAlice.x > beforeAlice.x + 40, `Alice should move right (x ${beforeAlice.x} -> ${movedAlice.x})`);
  assert.equal(movedAlice.alive, true);
  // Walking off her plot forced her to draw a server-authoritative trail.
  const trailSnaps = c1.msgs.slice(moveFrom).filter((m) => m.t === 'snap' && m.trails && Array.isArray(m.trails[c1.id]) && m.trails[c1.id].length >= 4);
  assert.ok(trailSnaps.length >= 1, 'the server streams the trail of a player who left their land');
  const trailFlat = trailSnaps[trailSnaps.length - 1].trails[c1.id];
  assert.ok(trailFlat.length % 2 === 0 && trailFlat.every((v) => Number.isFinite(v)));
  assert.ok(trailFlat.some((v, i) => i % 2 === 0 && v > beforeAlice.x + 60), 'trail covers the distance walked outside');

  // Stop input (repeat to flush any inputs still in flight): the flag comes to rest
  // and stays put — the server never teleports or extrapolates client state.
  for (let i = 0; i < 4; i++) c1.send({ t: 'input', x: 0, y: 0, dash: false, shield: false });
  await sleep(380);
  const settled1 = decodePlayer(c1.msgs.filter((m) => m.t === 'snap').pop().players.find((a) => a[0] === c1.id));
  await sleep(200);
  const settled2 = decodePlayer(c1.msgs.filter((m) => m.t === 'snap').pop().players.find((a) => a[0] === c1.id));
  assert.ok(Math.hypot(settled2.x - settled1.x, settled2.y - settled1.y) < 12, `flag at rest stays put (${settled1.x},${settled1.y} -> ${settled2.x},${settled2.y})`);
  assert.ok(settled2.energy <= TUNING.MAX_ENERGY + 0.01);

  // Dash is validated and executed server-side: a cooldown appears in the next snaps.
  const dashFrom = c1.mark();
  c1.send({ t: 'input', x: 1, y: 0, dash: true, shield: false });
  c1.send({ t: 'input', x: 0, y: 0, dash: false, shield: false });
  const dashed = await c1.next((m) => m.t === 'snap' && !m.full && decodePlayer(m.players.find((a) => a[0] === c1.id)).dashCd > 0, { from: dashFrom, label: 'dash cooldown in snapshot' });
  assert.ok(dashed.time > 0);

  // Shield costs energy and activates the shield flag in snapshots.
  const shieldFrom = c1.mark();
  c1.send({ t: 'input', x: 0, y: 0, dash: false, shield: true });
  const shielded = await c1.next((m) => m.t === 'snap' && !m.full && decodePlayer(m.players.find((a) => a[0] === c1.id)).shield > 0, { from: shieldFrom, label: 'shield active in snapshot' });
  const shAlice = decodePlayer(shielded.players.find((a) => a[0] === c1.id));
  assert.ok(shAlice.shield > 0);
  assert.ok(shAlice.shieldCd > 0);

  // A client cannot inject its own state: extra fields in input are ignored, no cheat surface.
  const cheatFrom = c1.mark();
  c1.send({ t: 'input', x: 0, y: 0, dash: false, shield: false, energy: 99999, kills: 50, alive: true, cells: 9999 });
  await sleep(100);
  const afterCheat = c1.msgs.slice(cheatFrom).filter((m) => m.t === 'snap').pop();
  const cheatAlice = decodePlayer(afterCheat.players.find((a) => a[0] === c1.id));
  assert.ok(cheatAlice.energy <= TUNING.MAX_ENERGY);
  assert.equal(cheatAlice.kills, 0);
  assert.ok(cheatAlice.cells < 9999, 'cell count is computed by the server, not accepted from input');

  // Territory changes stream as compact cell deltas. Replaying them on top of the
  // full snapshot must reproduce every flag's live cell count on every snapshot.
  const terrMark = c1.mark();
  const terrSnap = await c1.next((m) => m.t === 'snap' && !m.full && Array.isArray(m.terr) && m.terr.length >= 2, { from: terrMark, timeout: 15000, label: 'territory delta from a bot claim' });
  const replay = Int16Array.from(grid);
  let replayed = 0;
  const checkCounts = (snap) => {
    const cnt = new Array(MP.TARGET_TOTAL + 1).fill(0);
    for (let i = 0; i < NN; i++) if (replay[i] > 0) cnt[replay[i]]++;
    const decoded = snap.players.map(decodePlayer);
    for (let k = 1; k <= MP.TARGET_TOTAL; k++) {
      assert.equal(cnt[k], decoded[k - 1].cells, `replayed territory matches live cell count of flag #${k} at t=${snap.time}`);
    }
  };
  for (const m of c1.msgs.slice(f1)) {
    if (m.t !== 'snap' || m.full) continue;
    if (m.terr) for (let i = 0; i < m.terr.length; i += 2) replay[m.terr[i]] = m.terr[i + 1];
    replayed++;
    checkCounts(m);
    if (m === terrSnap) break;
  }
  assert.ok(replayed >= 2);
  let changedCells = 0;
  for (let i = 0; i < NN; i++) if (replay[i] !== grid[i]) changedCells++;
  assert.ok(changedCells > 0, `territory changed on the live server (${changedCells} cells differ from the opening map)`);
  assert.ok(terrSnap.players.some((a) => a[MP.PLAYER_FIELDS - 1] > 0), 'cell counts are part of every player tuple');
});

test('round end, placements, room wins, rematch and second round', async (t) => {
  const env = await startServer(t, { roundTimeLimit: 1.8 });
  const c1 = await env.client();
  const c2 = await env.client();
  const room = await createRoom(c1, 'Alice', 'sy');
  await joinRoom(c2, room.code, 'Bob', 'eg');

  const f1 = c1.mark(), f2 = c2.mark();
  c1.send({ t: 'start' });
  const full = await c1.next((m) => m.t === 'snap' && m.full, { from: f1, label: 'first full snapshot' });
  await c2.next((m) => m.t === 'snap' && m.full, { from: f2, label: 'Bob full snapshot' });

  const e1 = await c1.next((m) => m.t === 'roundEnd', { from: f1, timeout: 6000, label: 'roundEnd (host)' });
  const e2 = await c2.next((m) => m.t === 'roundEnd', { from: f2, timeout: 6000, label: 'roundEnd (guest)' });
  assert.deepEqual(e1, e2);
  assert.equal(e1.reason, 'time');
  assert.ok(TWIST_KEYS.includes(e1.twistId));
  assert.equal(e1.players.length, MP.TARGET_TOTAL);
  assert.equal(e1.players[0].place, 1);
  assert.deepEqual(e1.players.map((p) => p.place), Array.from({ length: MP.TARGET_TOTAL }, (_, i) => i + 1));
  const sorted = e1.players.every((p, i, arr) => i === 0 || (arr[i - 1].cells > p.cells) || (arr[i - 1].cells === p.cells));
  assert.ok(sorted, 'roundEnd players are sorted by placement (land at time expiry)');
  const winner = e1.players.find((p) => p.id === e1.winnerId);
  assert.ok(winner && winner.place === 1, 'winnerId is the first-place flag');
  assert.equal(winner.country, e1.players[0].country);
  for (const p of e1.players) {
    for (const key of ['id', 'name', 'country', 'place', 'energy', 'maxEnergy', 'cells', 'maxCells', 'maxShare', 'cellsClaimed', 'cellsStolen', 'cuts', 'timesCut', 'kills', 'orbsCollected', 'shieldBlocks', 'dashes', 'aliveTime']) {
      assert.ok(key in p, `roundEnd player is missing ${key}`);
    }
    assert.ok(p.cells >= 30, 'no flag could lose land during the 1.8 s test round');
    assert.equal(p.maxCells, p.cells);
    assert.ok(typeof p.maxShare === 'number' && p.maxShare > 0 && p.maxShare <= 1, 'best land share is reported');
    assert.equal(typeof p.isBot, 'boolean');
    assert.ok(p.place >= 1 && p.place <= MP.TARGET_TOTAL);
  }
  const humanIds = e1.players.filter((p) => !p.isBot).map((p) => p.id).sort();
  assert.deepEqual(humanIds, [c1.id, c2.id].sort());

  // Room standings: both humans listed; the winner (if human) has exactly one win.
  assert.equal(e1.roomWins.length, 2);
  const humanWinner = e1.winnerId === c1.id || e1.winnerId === c2.id;
  for (const w of e1.roomWins) {
    assert.equal(w.wins, humanWinner && w.id === e1.winnerId ? 1 : 0);
    assert.ok('name' in w && 'country' in w);
  }
  const endedRoom = await c1.next((m) => m.t === 'room' && m.room.state === 'ended', { from: f1 });
  assert.equal(endedRoom.room.rounds, 1);
  assert.equal(endedRoom.room.wins[e1.winnerId] || 0, humanWinner ? 1 : 0);

  // The final snapshot before roundEnd is marked ended (state: 'ended').
  const lastSnap = c1.msgs.slice(f1).filter((m) => m.t === 'snap').pop();
  assert.equal(lastSnap.state, 'ended');

  // Only the host can return everyone to the lobby.
  await expectError(c2, () => c2.send({ t: 'toLobby' }), 'not_host', 'lobby');

  const lobbyFrom1 = c1.mark(), lobbyFrom2 = c2.mark();
  c1.send({ t: 'toLobby' });
  const lobby1 = await c1.next((m) => m.t === 'room' && m.room.state === 'lobby', { from: lobbyFrom1, label: 'lobby (host)' });
  const lobby2 = await c2.next((m) => m.t === 'room' && m.room.state === 'lobby', { from: lobbyFrom2, label: 'lobby (guest)' });
  assert.equal(lobby1.room.rounds, 1);
  assert.equal(lobby2.room.players.length, 2);
  assert.equal(lobby2.room.wins[e1.winnerId] || 0, humanWinner ? 1 : 0, 'room wins carry into the rematch lobby');

  // Host starts the rematch: a fresh seed and a fresh round counter.
  const r1 = c1.mark(), r2 = c2.mark();
  c1.send({ t: 'start' });
  const fullB1 = await c1.next((m) => m.t === 'snap' && m.full, { from: r1, label: 'rematch snapshot (host)' });
  const fullB2 = await c2.next((m) => m.t === 'snap' && m.full, { from: r2, label: 'rematch snapshot (guest)' });
  assert.equal(fullB1.time, 0);
  assert.equal(fullB1.state, 'playing');
  assert.notEqual(fullB1.seed, full.seed, 'rematch uses a new seed');
  assert.deepEqual(fullB1, fullB2);
  const playingB = await c1.next((m) => m.t === 'room' && m.room.state === 'playing', { from: r1 });
  assert.equal(playingB.room.rounds, 2);

  // Second round also completes; room wins accumulate across rounds (only humans are listed).
  const e3 = await c1.next((m) => m.t === 'roundEnd', { from: r1, timeout: 6000, label: 'second roundEnd' });
  assert.equal(e3.players.length, MP.TARGET_TOTAL);
  const humanIds2 = new Set([c1.id, c2.id]);
  const secondHumanWin = humanIds2.has(e3.winnerId) ? 1 : 0;
  const totalWins = e3.roomWins.reduce((n, w) => n + w.wins, 0);
  assert.equal(totalWins, (humanWinner ? 1 : 0) + secondHumanWin, 'room wins accumulate across rounds');
  assert.ok(e3.roomWins.every((w) => humanIds2.has(w.id)), 'only room members hold room wins');
  const prior = humanWinner && e3.winnerId === e1.winnerId ? 1 : 0;
  assert.equal(e3.roomWins.find((w) => w.id === e3.winnerId)?.wins || 0, prior + secondHumanWin);
});

test('disconnect during a round hands the flag to autopilot, migrates host, and last leave closes the room', async (t) => {
  const env = await startServer(t, { roundTimeLimit: 60 });
  const c1 = await env.client();
  const c2 = await env.client();
  const room = await createRoom(c1, 'Alice', 'sy');
  await joinRoom(c2, room.code, 'Bob', 'eg');

  const f1 = c1.mark(), f2 = c2.mark();
  c1.send({ t: 'start' });
  const full = await c1.next((m) => m.t === 'snap' && m.full, { from: f1 });
  await c2.next((m) => m.t === 'snap' && m.full, { from: f2 });
  const aliceStart = decodePlayer(full.players.find((a) => a[0] === c1.id));

  // Host leaves mid-round.
  const leaveFrom = c2.mark();
  c1.close();
  const migrated = await c2.next((m) => m.t === 'room' && m.room.hostId === c2.id, { from: leaveFrom, label: 'host migration' });
  assert.equal(migrated.room.state, 'playing');
  assert.deepEqual(migrated.room.players.map((p) => p.id), [c2.id]);
  assert.equal(migrated.room.code, room.code);

  // The round keeps running and Alice is piloted by the AI: her flag keeps moving
  // (it circles its plot during the opening grace, then starts claiming land).
  await sleep(1000);
  const snaps = c2.msgs.slice(leaveFrom).filter((m) => m.t === 'snap');
  assert.ok(snaps.length >= 8, 'snapshots keep flowing after the host leaves');
  const last = snaps[snaps.length - 1];
  assert.equal(last.state, 'playing');
  const aliceLater = decodePlayer(last.players.find((a) => a[0] === c1.id));
  assert.ok(aliceLater, 'disconnected human flag remains in the arena');
  const moved = snaps
    .map((m) => decodePlayer(m.players.find((a) => a[0] === c1.id)))
    .some((p) => Math.hypot(p.x - aliceStart.x, p.y - aliceStart.y) > 20 || Math.hypot(p.x - aliceLater.x, p.y - aliceLater.y) > 20);
  assert.ok(moved, 'autopilot moved the disconnected flag');
  assert.ok(snaps.every((m) => m.players.length === MP.TARGET_TOTAL));
  assert.ok(snaps.every((m) => m.trails && typeof m.trails === 'object'));

  // The new host can toggle bots only in the lobby (rejected while playing).
  await expectError(c2, () => c2.send({ t: 'setBots', on: false }), 'room_started', 'lobby');
  await expectError(c2, () => c2.send({ t: 'toLobby' }), 'room_started', 'lobby');

  // Last member leaves: the room is destroyed.
  c2.close();
  await c2.waitClose();
  await sleep(120);
  assert.equal(env.game.rooms.has(room.code), false);
  assert.equal(env.game.rooms.size, 0);
});

test('rate limiting, malformed frames and oversized messages are handled safely', async (t) => {
  const env = await startServer(t, { roundTimeLimit: 20 });
  const c = await env.client();

  // Junk frames before joining must not crash the server or break the socket.
  c.sendRaw('this is not json');
  c.sendRaw('null');
  c.sendRaw('[1,2,3]');
  c.send({ t: 42 });
  c.send({ hello: 'world' });
  c.sendRaw(new Uint8Array([0, 1, 2, 3, 255]));
  await sleep(80);
  assert.equal(c.closed, false);
  const room = await createRoom(c, 'Flood', 'sy');
  assert.equal(room.state, 'lobby');

  // Action messages cost tokens: a tight burst of 45 toggles exhausts the bucket.
  for (let i = 0; i < 45; i++) c.send({ t: 'setBots', on: i % 2 === 0 });
  const limited = await c.next((m) => m.t === 'error' && m.code === 'rate_limited', { timeout: 3000, label: 'rate_limited error' });
  assert.equal(limited.ctx, 'lobby');
  // The socket survives and recovers once tokens refill.
  await sleep(350);
  const from = c.mark();
  c.send({ t: 'setBots', on: true });
  const recovered = await c.next((m) => m.t === 'room' && m.room.bots === true, { from, label: 'room update after refill' });
  assert.equal(recovered.room.state, 'lobby');

  // Input messages cost only 1 token and are silently ignored outside a round.
  for (let i = 0; i < 12; i++) c.send({ t: 'input', x: 1, y: 0 });
  assert.equal(c.closed, false);
  await sleep(60);

  // Oversized frames exceed ws maxPayload and close the offending socket only.
  const big = await env.client();
  const closed = big.waitClose(3000);
  big.sendRaw(JSON.stringify({ t: 'create', name: 'x'.repeat(MP.MAX_MESSAGE_BYTES + 200), country: 'sy' }));
  assert.equal(await closed, true);
  // Server and other players are unaffected.
  const health = await (await fetch(env.base + '/health')).json();
  assert.equal(health.ok, true);
  assert.equal(c.closed, false);
});

test('health endpoint reports live room and player counts', async (t) => {
  const env = await startServer(t, { roundTimeLimit: 20 });
  const h0 = await (await fetch(env.base + '/health')).json();
  assert.equal(h0.rooms, 0);
  assert.equal(h0.players, 0);
  const c1 = await env.client();
  const c2 = await env.client();
  const room = await createRoom(c1, 'Alice', 'sy');
  await joinRoom(c2, room.code, 'Bob', 'eg');
  const h1 = await (await fetch(env.base + '/health')).json();
  assert.equal(h1.rooms, 1);
  assert.equal(h1.players, 2);
  c1.close();
  await c1.waitClose();
  await sleep(80);
  const h2 = await (await fetch(env.base + '/health')).json();
  assert.equal(h2.players, 1);
  assert.equal(h2.rooms, 1);
});
