/*
 * NATIONS.IO — authoritative multiplayer room server + static file host.
 *
 * Run:   node server/server.js        (PORT defaults to 8080)
 * TLS:   terminate TLS at the platform proxy (Render, Fly.io, Cloudflare, nginx);
 *        the server itself speaks plain HTTP + WebSocket on /ws.
 *
 * Trust model: clients only send movement/ability intents. Positions, orbs,
 * steals, eliminations, results and room state are computed here with the
 * shared deterministic simulation (js/sim.js). The server never executes client
 * code and never trusts client-reported scores.
 */
import http from 'node:http';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes, randomInt, createHash } from 'node:crypto';
import { WebSocketServer } from 'ws';
import { Sim, TUNING, TWISTS, COUNTRY_IDS, GRID } from '../js/sim.js';
import { MP, encodePlayer, encodeOrb, encodeTerritoryRLE, normalizeCode, validRoomCode } from '../js/protocol.js';
import { TournamentStore, weekInfo, CUP_POINTS, CUP_MIN_HUMANS } from './tournament.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const STEP = 1 / MP.TICK_HZ;
const SNAP_EVERY = 1 / MP.SNAP_HZ;
// Territory deltas are streamed in bounded chunks so a huge claim/collapse never serialises one
// giant WebSocket frame and stalls the free-tier event loop.
const TERR_CHUNK = 2400;
const MAX_ROOMS = 400;
const MAX_CONNS = 600;
const ACTION_COST = 6;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
};

const BLOCKED_PREFIXES = ['server', 'tests', 'node_modules', '.git'];

export function sanitizeName(raw) {
  const s = String(raw ?? '')
    .replace(/[\u0000-\u001f\u007f<>"'`&]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MP.MAX_NAME);
  return s;
}

function cleanCountry(raw) {
  const c = String(raw ?? '').toLowerCase();
  return COUNTRY_IDS.includes(c) ? c : 'sy';
}

function cleanPid(raw) {
  const s = String(raw ?? '').trim();
  return /^[A-Za-z0-9_-]{10,80}$/.test(s) ? s : '';
}

function playerKeyFor(client, pid) {
  return pid ? createHash('sha256').update(`nations-player:${pid}`).digest('hex').slice(0, 40) : `session:${client.id}`;
}

export function createGameServer(options = {}) {
  const opts = {
    roundTimeLimit: Number(options.roundTimeLimit) > 0 ? Number(options.roundTimeLimit) : TUNING.END_TIME,
    serveStatic: options.serveStatic !== false,
    staticRoot: path.resolve(options.staticRoot || ROOT),
    log: options.log || null,
  };
  const rooms = new Map();
  const clients = new Set();
  let uidCounter = 0;

  const log = (...args) => { if (opts.log) opts.log(...args); };
  const dbUrl = options.databaseUrl !== undefined
    ? options.databaseUrl
    : (process.env.DATABASE_URL || process.env.SUPABASE_DB_URL || process.env.POSTGRES_URL || '');
  const tournament = options.tournamentStore || new TournamentStore({
    connectionString: dbUrl, log, pairLimit: process.env.TOURNAMENT_PAIR_LIMIT,
  });
  if (typeof tournament.init === 'function') tournament.init().catch(() => {});
  const makeUid = () => `p${(++uidCounter).toString(36)}${randomBytes(2).toString('hex')}`;

  /* ------------------------------------------------------------------ HTTP */
  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://localhost');
      let pathname;
      try { pathname = decodeURIComponent(url.pathname); } catch (e) { res.writeHead(400); res.end('Bad request'); return; }

      if (pathname === '/api/tournament') {
        const headers = {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'no-store',
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
          'Access-Control-Allow-Headers': 'Content-Type',
        };
        if (req.method === 'OPTIONS') { res.writeHead(204, headers); res.end(); return; }
        if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405, { ...headers, Allow: 'GET, HEAD, OPTIONS' }); res.end(); return; }
        const countryRaw = String(url.searchParams.get('country') || '').toLowerCase();
        const country = COUNTRY_IDS.includes(countryRaw) ? countryRaw : null;
        let body;
        try {
          body = await tournament.getTournament({ country });
        } catch (err) {
          log('tournament http error', err && err.message);
          const w = weekInfo();
          body = {
            available: false, configured: !!tournament.configured, error: 'db_error',
            weekStart: w.weekStart, weekEnd: w.weekEnd, standings: [], your: null, previousWeek: null,
            rules: { points: CUP_POINTS.slice(), minHumans: CUP_MIN_HUMANS, pairLimit: 3 },
          };
        }
        res.writeHead(200, headers);
        res.end(req.method === 'HEAD' ? undefined : JSON.stringify(body));
        return;
      }

      if (pathname === '/health') {
        res.writeHead(200, {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'no-store',
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
          'Access-Control-Allow-Headers': 'Content-Type',
        });
        if (req.method === 'OPTIONS') { res.end(); return; }
        const body = JSON.stringify({
          ok: true, name: 'nations-io', version: 1,
          rooms: rooms.size, players: clients.size,
          uptime: Math.round(process.uptime()), time: Date.now(),
          snapHz: MP.SNAP_HZ, targetTotal: MP.TARGET_TOTAL,
          tournament: { configured: !!tournament.configured, available: !!tournament.available },
        });
        res.end(req.method === 'HEAD' ? undefined : body);
        return;
      }

      if (!opts.serveStatic) { res.writeHead(404, { 'Content-Type': 'text/plain' }); res.end('Not found'); return; }
      if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405, { Allow: 'GET, HEAD' }); res.end('Method not allowed'); return; }

      let rel = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
      rel = rel.replace(/\\/g, '/');
      let decodedSegments;
      try { decodedSegments = rel.split('/').map((s) => decodeURIComponent(s)); } catch (e) { res.writeHead(400); res.end('Bad path'); return; }
      if (decodedSegments.some((s) => s === '..' || s.startsWith('.'))) { res.writeHead(403); res.end('Forbidden'); return; }
      if (BLOCKED_PREFIXES.includes(decodedSegments[0])) { res.writeHead(404); res.end('Not found'); return; }
      const filePath = path.resolve(opts.staticRoot, decodedSegments.join(path.sep));
      if (filePath !== opts.staticRoot && !filePath.startsWith(opts.staticRoot + path.sep)) { res.writeHead(403); res.end('Forbidden'); return; }

      let stat;
      try { stat = await fsp.stat(filePath); } catch (e) { stat = null; }
      if (!stat || !stat.isFile()) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); res.end('Not found'); return; }

      const ext = path.extname(filePath).toLowerCase();
      const headers = {
        'Content-Type': MIME[ext] || 'application/octet-stream',
        'Content-Length': stat.size,
        'Cache-Control': ext === '.html' || ext === '.js' || ext === '.css' ? 'no-cache' : 'public, max-age=3600',
        'X-Content-Type-Options': 'nosniff',
      };
      res.writeHead(200, headers);
      if (req.method === 'HEAD') { res.end(); return; }
      const data = await fsp.readFile(filePath);
      res.end(data);
    } catch (err) {
      log('http error', err && err.message);
      if (!res.headersSent) res.writeHead(500, { 'Content-Type': 'text/plain' });
      res.end('Server error');
    }
  });

  /* -------------------------------------------------------------- WebSocket */
  const wss = new WebSocketServer({ noServer: true, maxPayload: MP.MAX_MESSAGE_BYTES, perMessageDeflate: false });

  server.on('upgrade', (req, socket, head) => {
    let pathname = '';
    try { pathname = new URL(req.url, 'http://localhost').pathname; } catch (e) { /* ignore */ }
    if (pathname !== '/ws' && pathname !== '/' && pathname !== '/ws/') { socket.destroy(); return; }
    if (clients.size >= MAX_CONNS) { socket.destroy(); return; }
    wss.handleUpgrade(req, socket, head, (ws) => { wss.emit('connection', ws, req); });
  });

  /* `msg` may be an object (serialised here) or an already-stringified frame. Broadcasts build the
   * JSON string once and pass it to every member instead of re-stringifying the snapshot per client. */
  function send(client, msg) {
    if (!client || client.closed) return;
    if (client.ws.readyState !== 1) return;
    try { client.ws.send(typeof msg === 'string' ? msg : JSON.stringify(msg)); } catch (e) { /* socket closing */ }
  }

  function sendErr(client, code, ctx) { send(client, { t: 'error', code, ctx }); }

  function takeToken(client, cost) {
    const now = performance.now();
    const dt = Math.max(0, (now - client.bucketAt) / 1000);
    client.bucketAt = now;
    client.tokens = Math.min(150, client.tokens + dt * 90);
    if (client.tokens < cost) return false;
    client.tokens -= cost;
    return true;
  }

  wss.on('connection', (ws) => {
    const client = { ws, id: makeUid(), room: null, closed: false, tokens: 120, bucketAt: performance.now(), alive: true };
    clients.add(client);
    send(client, { t: 'welcome', id: client.id, snapHz: MP.SNAP_HZ, targetTotal: MP.TARGET_TOTAL, roundTime: opts.roundTimeLimit });

    ws.on('message', (data, isBinary) => {
      if (isBinary || client.closed) return;
      let msg;
      try { msg = JSON.parse(data.toString('utf8')); } catch (e) { return; }
      if (!msg || typeof msg !== 'object' || typeof msg.t !== 'string') return;
      try { handleMessage(client, msg); } catch (err) { log('message error', err && err.stack); }
    });
    ws.on('pong', () => { client.alive = true; });
    ws.on('close', () => { client.closed = true; clients.delete(client); leaveCurrentRoom(client); });
    ws.on('error', () => { try { ws.terminate(); } catch (e) { /* ignore */ } });
  });

  const heartbeat = setInterval(() => {
    for (const client of clients) {
      if (client.alive === false) { try { client.ws.terminate(); } catch (e) { /* ignore */ } continue; }
      client.alive = false;
      try { client.ws.ping(); } catch (e) { /* ignore */ }
    }
  }, 25000);
  heartbeat.unref?.();

  /* ------------------------------------------------------------------ rooms */
  function makeCode() {
    let code = '';
    do {
      code = '';
      for (let i = 0; i < MP.CODE_LEN; i++) code += MP.CODE_ALPHABET[randomInt(0, MP.CODE_ALPHABET.length)];
    } while (rooms.has(code));
    return code;
  }

  function roomView(room) {
    const wins = {};
    for (const id of room.members.keys()) wins[id] = room.wins.get(id) || 0;
    return {
      code: room.code, hostId: room.hostId, state: room.state,
      bots: room.bots, longPlay: !!room.longPlay, targetTotal: room.targetTotal, rounds: room.rounds,
      roundTime: opts.roundTimeLimit,
      players: [...room.members.values()].map((m) => ({ id: m.id, name: m.name, country: m.country })),
      wins,
    };
  }

  function sendRoom(room) {
    const raw = JSON.stringify({ t: 'room', room: roomView(room) });
    for (const m of [...room.members.values()]) send(m.client, raw);
  }

  function createRoom(hostClient, name, country, playerKey) {
    const code = makeCode();
    const room = {
      code, hostId: hostClient.id, state: 'lobby', bots: true, longPlay: false, targetTotal: MP.TARGET_TOTAL,
      members: new Map(), wins: new Map(), sim: null, loop: null, evQueue: [], orbsSent: new Map(), terrSent: null,
      terrPending: new Map(), trailSent: new Map(),
      tickAcc: 0, snapAcc: 0, lastTickAt: 0, rounds: 0, createdAt: Date.now(),
      roundKey: null, roundHumans: [], roundAbandoned: false,
    };
    const member = { id: hostClient.id, name, country, client: hostClient, playerKey };
    room.members.set(member.id, member);
    room.wins.set(member.id, 0);
    hostClient.room = room;
    rooms.set(code, room);
    log(`room ${code} created by ${name} (${hostClient.id})`);
    return room;
  }

  function destroyRoom(room) {
    if (room.loop) { clearInterval(room.loop); room.loop = null; }
    room.sim = null;
    if (room.state !== 'closed') { room.state = 'closed'; }
    for (const m of room.members.values()) { if (m.client) m.client.room = null; }
    room.members.clear();
    if (rooms.get(room.code) === room) rooms.delete(room.code);
    log(`room ${room.code} closed`);
  }

  function leaveCurrentRoom(client) {
    const room = client.room;
    if (!room) return;
    client.room = null;
    if (!room.members.has(client.id)) return;
    room.members.delete(client.id);
    if (room.state === 'playing' && room.sim) {
      // A round a human walked out of is abandoned for World Cup purposes (no points at the end).
      room.roundAbandoned = true;
      // The round goes on: hand the flag over to the AI so the arena stays fair.
      room.sim.setAutoPilot(client.id, true);
      const p = room.sim.getPlayer(client.id);
      if (p && p.input) { p.input.x = 0; p.input.y = 0; p.input.dash = false; p.input.shield = false; }
    }
    if (room.members.size === 0) { destroyRoom(room); return; }
    if (room.hostId === client.id) room.hostId = [...room.members.keys()][0];
    sendRoom(room);
  }

  function startRound(room) {
    const humans = [...room.members.values()].map((m) => ({ id: m.id, name: m.name, country: m.country }));
    const botCount = room.bots ? Math.max(0, room.targetTotal - humans.length) : 0;
    const seed = randomInt(0, 0xffffffff) >>> 0;
    const twistKeys = Object.keys(TWISTS);
    const twistId = twistKeys[randomInt(0, twistKeys.length)];
    const longPlay = !!room.longPlay;
    const sim = new Sim({ seed, humans, botCount, difficulty: 'normal', twistId, endOnHumanDeath: false, longPlay });

    room.sim = sim;
    room.state = 'playing';
    room.rounds++;
    room.roundKey = `cup:${room.code}:${Date.now().toString(36)}:${randomBytes(8).toString('hex')}`;
    room.roundHumans = [...room.members.values()].map((m) => ({ id: m.id, name: m.name, country: m.country, playerKey: m.playerKey || `session:${m.id}` }));
    room.roundAbandoned = false;
    room.evQueue = [];
    room.orbsSent = new Map();
    room.terrSent = sim.owner.slice();
    room.terrPending = new Map();
    room.trailSent = new Map();
    room.capsSent = new Map(sim.players.map((p) => [String(p.id), `${Math.round(p.capX)},${Math.round(p.capY)}`]));
    room.tickAcc = 0; room.snapAcc = 0;
    room.lastTickAt = performance.now();

    const full = buildSnap(room, true);
    const ev = sim.drainEvents();
    if (ev.length) full.ev = ev;
    const rawFull = JSON.stringify(full);
    for (const m of [...room.members.values()]) send(m.client, rawFull);
    sendRoom(room);

    if (room.loop) clearInterval(room.loop);
    room.loop = setInterval(() => tickRoom(room), 16);
    log(`room ${room.code} round ${room.rounds} started (${humans.length} humans, ${botCount} bots, seed ${seed}, twist ${twistId})`);
  }

  function diffOrbs(room, orbsU, orbsR) {
    const sim = room.sim;
    const sent = room.orbsSent;
    const current = new Set();
    for (const o of sim.orbs) {
      current.add(o.id);
      const lifeQ = o.temp ? Math.ceil(o.life * 4) : 0;
      const prev = sent.get(o.id);
      if (!prev || Math.abs(prev.x - o.x) > 0.4 || Math.abs(prev.y - o.y) > 0.4 || prev.lifeQ !== lifeQ || prev.type !== o.type) {
        orbsU.push(encodeOrb(o));
        sent.set(o.id, { x: o.x, y: o.y, lifeQ, type: o.type });
      }
    }
    for (const id of [...sent.keys()]) if (!current.has(id)) { orbsR.push(id); sent.delete(id); }
  }

  /* Territory delta: cells whose owner changed since the last snapshot are coalesced in a pending
   * map (latest owner wins) and streamed in bounded chunks, so a huge claim/collapse never sends a
   * single enormous frame and never stalls the server. */
  function diffTerritory(room, msg) {
    const sim = room.sim, cur = sim.owner, sent = room.terrSent, pending = room.terrPending;
    for (const i of sim.changed) {
      const v = cur[i];
      if (sent[i] !== v) { sent[i] = v; pending.set(i, v); }
    }
    sim.changed.clear();
    if (!pending.size) return;
    const terr = [];
    let n = 0;
    for (const [i, v] of pending) {
      terr.push(i, v);
      pending.delete(i);
      if (++n >= TERR_CHUNK) break;
    }
    if (terr.length) msg.terr = terr;
  }

  /* Full trail sample for a fresh snapshot / joining client: { playerId: [x0,y0,...] } every second
   * point, plus per-player stream cursors for the incremental updates that follow. */
  function encodeTrailsFull(sim) {
    const out = {}, next = new Map();
    for (const p of sim.players) {
      if (!p.alive || p.trail.length === 0) continue;
      const tr = p.trail, flat = [];
      let idx = 0;
      for (; idx < tr.length; idx += 2) flat.push(Math.round(tr[idx].x), Math.round(tr[idx].y));
      const id = String(p.id);
      out[id] = flat;
      next.set(id, { seq: p.trailSeq || 0, next: idx });
    }
    return { out, next };
  }

  /* Incremental trail stream: only newly recorded sampled points are appended each snapshot, and a
   * cleared or restarted trail is flagged in trailR so the client drops its stale buffer. */
  function diffTrails(room, msg) {
    const sim = room.sim, sent = room.trailSent;
    const up = {}, reset = [];
    let hasUp = false;
    for (const p of sim.players) {
      const id = String(p.id);
      const active = p.alive && p.trail.length > 0;
      const prev = sent.get(id);
      if (!active) {
        if (prev) { reset.push(id); sent.delete(id); }
        continue;
      }
      const seq = p.trailSeq || 0, tr = p.trail;
      if (!prev || prev.seq !== seq) {
        if (prev) reset.push(id);
        const flat = [];
        let idx = 0;
        for (; idx < tr.length; idx += 2) flat.push(Math.round(tr[idx].x), Math.round(tr[idx].y));
        up[id] = flat; hasUp = true;
        sent.set(id, { seq, next: idx });
      } else {
        const add = [];
        let idx = prev.next;
        while (idx < tr.length) {
          add.push(Math.round(tr[idx].x), Math.round(tr[idx].y));
          idx += 2;
        }
        if (add.length) { up[id] = add; hasUp = true; prev.next = idx; }
      }
    }
    if (reset.length) msg.trailR = reset;
    if (hasUp) msg.trailU = up;
  }

  function buildSnap(room, full) {
    const sim = room.sim;
    const msg = {
      t: 'snap',
      srvT: Date.now(),
      time: Math.round(sim.time * 1000) / 1000,
      state: sim.state,
      radius: Math.round(sim.radius * 10) / 10,
      players: sim.players.map(encodePlayer),
      powerups: sim.powerups.map((pw) => ({ id: pw.id, type: pw.type, x: Math.round(pw.x), y: Math.round(pw.y), ttl: Math.round(pw.ttl * 10) / 10 })),
      meteors: sim.meteors.map((m) => ({ x: Math.round(m.x), y: Math.round(m.y), r: m.r, timer: Math.round(Math.max(0, m.timer) * 100) / 100, hit: !!m.hit, impactT: Math.round((m.impactT || 0) * 100) / 100 })),
      event: sim.event ? { type: sim.event.type, phase: sim.event.phase, t: Math.round(sim.event.t * 100) / 100, warn: sim.event.warn, dur: sim.event.dur } : null,
      rivalries: sim.players.filter((p) => p.alive && p.rivalry).map((p) => ({
        id: p.id, targetId: p.rivalry.targetId, targetCountry: p.rivalry.targetCountry,
        targetName: p.rivalry.targetName, targetCells: p.rivalry.targetCells,
        progress: p.rivalry.progress || 0, expiresAt: Math.round(p.rivalry.expiresAt * 10) / 10,
      })),
    };
    if (full) {
      msg.full = true;
      msg.seed = sim.seed;
      msg.twistId = sim.twistId;
      msg.difficulty = sim.difficulty;
      msg.mapCells = sim.mapCells;
      msg.longPlay = !!sim.longPlay;
      msg.dominationShare = sim.dominationShare;
      msg.orbs = sim.orbs.map(encodeOrb);
      msg.territory = encodeTerritoryRLE(sim.owner);
      msg.territoryEncoding = 'rle';
      msg.gridN = GRID.N;
      msg.capitals = sim.players.map((p) => [p.id, Math.round(p.capX), Math.round(p.capY)]);
      const trails = encodeTrailsFull(sim);
      msg.trails = trails.out;
      room.trailSent = trails.next;
      room.capsSent = new Map(sim.players.map((p) => [String(p.id), `${Math.round(p.capX)},${Math.round(p.capY)}`]));
      room.orbsSent = new Map(sim.orbs.map((o) => [o.id, { x: o.x, y: o.y, lifeQ: o.temp ? Math.ceil(o.life * 4) : 0, type: o.type }]));
      room.terrSent = sim.owner.slice();
      room.terrPending = new Map();
      sim.changed.clear();
    } else {
      const ev = room.evQueue; room.evQueue = [];
      if (ev.length) msg.ev = ev;
      const orbsU = [], orbsR = [];
      diffOrbs(room, orbsU, orbsR);
      if (orbsU.length) msg.orbsU = orbsU;
      if (orbsR.length) msg.orbsR = orbsR;
      diffTerritory(room, msg);
      // Trail streaming: `trails` stays as a tiny object for wire compatibility while the actual
      // data travels incrementally in trailU (appended points) / trailR (reset flags).
      msg.trails = {};
      msg.trailStream = 1;
      diffTrails(room, msg);
      // Capitals are fixed except for rare natural relocation: only send changed coordinates.
      const caps = [];
      if (!room.capsSent) room.capsSent = new Map();
      for (const p of sim.players) {
        const id = String(p.id), x = Math.round(p.capX), y = Math.round(p.capY), key = `${x},${y}`;
        if (room.capsSent.get(id) !== key) { room.capsSent.set(id, key); caps.push([p.id, x, y]); }
      }
      if (caps.length) msg.capitals = caps;
    }
    return msg;
  }

  function broadcastSnap(room) {
    const msg = buildSnap(room, false);
    let raw;
    try { raw = JSON.stringify(msg); } catch (e) { return; }
    for (const m of [...room.members.values()]) send(m.client, raw);
  }

  function tickRoom(room) {
    if (room.state !== 'playing' || !room.sim) return;
    const sim = room.sim;
    const now = performance.now();
    let elapsed = (now - room.lastTickAt) / 1000;
    room.lastTickAt = now;
    if (!(elapsed > 0)) elapsed = 0;
    if (elapsed > 0.25) elapsed = 0.25;
    room.tickAcc += elapsed;
    let steps = 0;
    while (room.tickAcc >= STEP && steps < 8) {
      room.tickAcc -= STEP; steps++;
      sim.update(STEP);
      let evs = sim.drainEvents();
      if (!room.longPlay && sim.state === 'playing' && sim.time >= opts.roundTimeLimit) {
        sim.finish('time');
        evs = evs.concat(sim.drainEvents());
      }
      if (evs.length) {
        for (const e of evs) room.evQueue.push(e);
        if (room.evQueue.length > 260) room.evQueue.splice(0, room.evQueue.length - 260);
      }
      if (sim.state === 'ended') break;
    }
    room.snapAcc += elapsed;
    const ended = sim.state === 'ended';
    if (ended || room.snapAcc >= SNAP_EVERY) {
      room.snapAcc = 0;
      broadcastSnap(room);
    }
    if (ended) finishRound(room);
  }

  async function finishRound(room) {
    if (room.state !== 'playing' || !room.sim) return;
    const sim = room.sim;
    if (room.loop) { clearInterval(room.loop); room.loop = null; }
    room.sim = null;
    room.state = 'ended';
    room.evQueue = [];
    room.orbsSent = new Map();
    room.terrSent = null;
    room.terrPending = new Map();
    room.trailSent = new Map();
    room.capsSent = null;

    const winnerId = sim.winnerId != null ? String(sim.winnerId) : null;
    const reason = sim.endReason || 'time';
    if (winnerId && room.members.has(winnerId)) {
      room.wins.set(winnerId, (room.wins.get(winnerId) || 0) + 1);
    }
    const players = sim.players.map((p) => ({
      id: p.id, idx: p.idx, name: p.name, country: p.country, isBot: !!p.isBot, alive: !!p.alive,
      place: p.place || 0, energy: Math.round(p.energy), maxEnergy: Math.round(p.maxEnergy || p.energy),
      cells: p.cells || 0, maxCells: p.maxCells || 0, maxShare: Math.round((p.maxShare || 0) * 10000) / 10000,
      cellsClaimed: p.cellsClaimed || 0, cellsStolen: p.cellsStolen || 0,
      cuts: p.cuts || 0, timesCut: p.timesCut || 0, kills: p.kills || 0,
      orbsCollected: p.orbsCollected || 0, shieldBlocks: p.shieldBlocks || 0, dashes: p.dashes || 0,
      aliveTime: Math.round((p.aliveTime || 0) * 10) / 10,
      rivalryWins: p.rivalryWins || 0, biggestClaim: p.biggestClaim || 0, leaderKills: p.leaderKills || 0,
      capitalsCaptured: p.capitalsCaptured || 0, supplyCuts: p.supplyCuts || 0,
      collapsedCells: p.collapsedCells || 0, biggestCollapse: p.biggestCollapse || 0,
      capitalDefenses: p.capitalDefenses || 0, capitalX: Math.round(p.capX || 0), capitalY: Math.round(p.capY || 0),
      stolenFrom: p.stolenFrom || {}, lostTo: p.lostTo || {},
      eliminatedBy: p.eliminatedBy || null, eliminatedByName: p.eliminatedByName || '',
      eliminatedByCountry: p.eliminatedByCountry || '', eliminatedCause: p.eliminatedCause || '',
    })).sort((a, b) => (a.place || 999) - (b.place || 999));

    const roomWins = [...room.members.values()].map((m) => ({ id: m.id, name: m.name, country: m.country, wins: room.wins.get(m.id) || 0 }))
      .sort((a, b) => b.wins - a.wins);

    // World Cup: server-authoritative weekly country points (only for eligible multiplayer rounds).
    let tournamentInfo = { eligible: false, reason: 'unavailable' };
    try {
      if (tournament && typeof tournament.awardRound === 'function') {
        const humans = (room.roundHumans || []).map((h) => {
          const sp = sim.players.find((p) => String(p.id) === String(h.id));
          return { ...h, place: sp ? (sp.place || 0) : 0 };
        });
        const abandoned = !!room.roundAbandoned || (room.roundHumans || []).some((h) => !room.members.has(h.id));
        let timer = null;
        tournamentInfo = await Promise.race([
          tournament.awardRound({
            roundKey: room.roundKey, roomCode: room.code, endedAt: new Date(),
            endReason: reason, abandoned, humans,
          }),
          new Promise((resolve) => { timer = setTimeout(() => resolve({ eligible: false, reason: 'timeout' }), 4000); }),
        ]);
        if (timer) clearTimeout(timer);
      }
    } catch (err) {
      log('tournament award error', err && err.message);
      tournamentInfo = { eligible: false, reason: 'db_error' };
    }

    const msg = { t: 'roundEnd', winnerId, reason, twistId: sim.twistId, players, roomWins, tournament: tournamentInfo };
    const rawEnd = JSON.stringify(msg);
    for (const m of [...room.members.values()]) send(m.client, rawEnd);
    sendRoom(room);
    log(`room ${room.code} round ended (${reason}, winner ${winnerId || 'none'})`);
    if (room.members.size === 0) destroyRoom(room);
  }

  function returnToLobby(room) {
    if (room.loop) { clearInterval(room.loop); room.loop = null; }
    room.sim = null;
    room.state = 'lobby';
    room.evQueue = [];
    room.orbsSent = new Map();
    room.terrSent = null;
    room.terrPending = new Map();
    room.trailSent = new Map();
    room.capsSent = null;
    sendRoom(room);
  }

  /* --------------------------------------------------------- message router */
  function handleMessage(client, msg) {
    const t = msg.t;
    if (t === 'input') {
      if (!takeToken(client, 1)) return;
      const room = client.room;
      if (!room || room.state !== 'playing' || !room.sim) return;
      if (!room.members.has(client.id)) return; // disconnected players are on autopilot
      let x = Number(msg.x), y = Number(msg.y);
      if (!Number.isFinite(x)) x = 0;
      if (!Number.isFinite(y)) y = 0;
      x = Math.max(-1, Math.min(1, x)); y = Math.max(-1, Math.min(1, y));
      const m = Math.hypot(x, y);
      if (m > 1) { x /= m; y /= m; }
      room.sim.setInput(client.id, x, y, !!msg.dash, !!msg.shield);
      return;
    }
    if (!takeToken(client, ACTION_COST)) {
      sendErr(client, 'rate_limited', client.room ? 'lobby' : 'connect');
      return;
    }

    switch (t) {
      case 'create': {
        if (client.room) leaveCurrentRoom(client);
        if (rooms.size >= MAX_ROOMS) { sendErr(client, 'server_full', 'connect'); return; }
        const name = sanitizeName(msg.name);
        if (!name) { sendErr(client, 'invalid_name', 'connect'); return; }
        const room = createRoom(client, name, cleanCountry(msg.country), playerKeyFor(client, cleanPid(msg.pid)));
        sendRoom(room);
        return;
      }
      case 'join': {
        const code = normalizeCode(msg.code);
        if (!validRoomCode(code)) { sendErr(client, 'invalid_code', 'connect'); return; }
        const room = rooms.get(code);
        if (!room) { sendErr(client, 'room_not_found', 'connect'); return; }
        if (room.state !== 'lobby') { sendErr(client, 'room_started', 'connect'); return; }
        if (room.members.size >= MP.MAX_HUMANS) { sendErr(client, 'room_full', 'connect'); return; }
        const name = sanitizeName(msg.name);
        if (!name) { sendErr(client, 'invalid_name', 'connect'); return; }
        const lower = name.toLowerCase();
        for (const m of room.members.values()) {
          if (m.name.toLowerCase() === lower) { sendErr(client, 'name_taken', 'connect'); return; }
        }
        if (client.room) leaveCurrentRoom(client);
        const member = { id: client.id, name, country: cleanCountry(msg.country), client, playerKey: playerKeyFor(client, cleanPid(msg.pid)) };
        room.members.set(member.id, member);
        if (!room.wins.has(member.id)) room.wins.set(member.id, 0);
        client.room = room;
        sendRoom(room);
        return;
      }
      case 'leave': {
        leaveCurrentRoom(client);
        return;
      }
      case 'setBots': {
        const room = client.room;
        if (!room) return;
        if (room.hostId !== client.id) { sendErr(client, 'not_host', 'lobby'); return; }
        if (room.state !== 'lobby') { sendErr(client, 'room_started', 'lobby'); return; }
        room.bots = !!msg.on;
        sendRoom(room);
        return;
      }
      case 'setLongPlay': {
        const room = client.room;
        if (!room) return;
        if (room.hostId !== client.id) { sendErr(client, 'not_host', 'lobby'); return; }
        if (room.state !== 'lobby') { sendErr(client, 'room_started', 'lobby'); return; }
        room.longPlay = !!msg.on;
        sendRoom(room);
        return;
      }
      case 'start': {
        const room = client.room;
        if (!room) return;
        if (room.hostId !== client.id) { sendErr(client, 'not_host', 'lobby'); return; }
        if (room.state !== 'lobby') { sendErr(client, 'room_started', 'lobby'); return; }
        const humans = room.members.size;
        const total = humans + (room.bots ? Math.max(0, room.targetTotal - humans) : 0);
        if (total < 2) { sendErr(client, 'need_players', 'lobby'); return; }
        startRound(room);
        return;
      }
      case 'toLobby': {
        const room = client.room;
        if (!room) return;
        if (room.hostId !== client.id) { sendErr(client, 'not_host', 'lobby'); return; }
        if (room.state !== 'ended') { sendErr(client, 'room_started', 'lobby'); return; }
        returnToLobby(room);
        return;
      }
      default:
        return; // unknown messages are ignored
    }
  }

  /* -------------------------------------------------------------- lifecycle */
  function listen(port = 0, host = '127.0.0.1') {
    return new Promise((resolve, reject) => {
      const onErr = (err) => { server.off('listening', onOk); reject(err); };
      const onOk = () => { server.off('error', onErr); resolve(server.address()); };
      server.once('error', onErr);
      server.once('listening', onOk);
      server.listen(port, host);
    });
  }

  async function close() {
    clearInterval(heartbeat);
    for (const room of [...rooms.values()]) destroyRoom(room);
    for (const c of [...clients]) { try { c.ws.terminate(); } catch (e) { /* ignore */ } }
    clients.clear();
    if (tournament && typeof tournament.close === 'function') { try { await tournament.close(); } catch (e) { /* ignore */ } }
    await new Promise((resolve) => wss.close(() => resolve()));
    if (server.listening) await new Promise((resolve) => server.close(() => resolve()));
  }

  return { server, wss, rooms, clients, listen, close, opts, tournament };
}

/* -------------------------------------------------------------- entrypoint */
const isMain = process.argv[1] && path.resolve(process.argv[1]).toLowerCase() === fileURLToPath(import.meta.url).toLowerCase();
if (isMain) {
  const port = Number(process.env.PORT) || 8080;
  const host = process.env.HOST || '0.0.0.0';
  const game = createGameServer({ log: (...a) => console.log(new Date().toISOString(), ...a) });
  game.listen(port, host).then((addr) => {
    console.log(`NATIONS.IO server listening on http://localhost:${addr.port}`);
    console.log(`  game:   http://localhost:${addr.port}/`);
    console.log(`  socket: ws://localhost:${addr.port}/ws`);
    console.log(`  health: http://localhost:${addr.port}/health`);
  }).catch((err) => { console.error('Failed to start server:', err); process.exit(1); });
  const shutdown = () => { game.close().catch(() => {}).finally(() => process.exit(0)); setTimeout(() => process.exit(0), 1500).unref(); };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}
