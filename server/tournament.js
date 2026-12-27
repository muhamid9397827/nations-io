/*
 * NATIONS.IO — weekly World Cup persistence (PostgreSQL / Supabase).
 *
 * The tournament is server-authoritative: only completed multiplayer rounds with at
 * least two distinct human players are awarded, and only the server talks to the
 * database. No database URL is ever exposed to clients or bundled into the front end.
 */
import fsp from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { COUNTRY_IDS } from '../js/sim.js';

export const CUP_POINTS = [10, 5, 3];
export const CUP_MIN_HUMANS = 2;
export const CUP_PAIR_LIMIT = 3;
const VALID_COUNTRIES = new Set(COUNTRY_IDS);
const DAY_MS = 86400000;

export function weekInfo(now = new Date()) {
  const d = now instanceof Date ? now : new Date(now);
  const day = d.getUTCDay(); // 0 Sun .. 6 Sat
  const diff = (day + 6) % 7; // days since Monday
  const startMs = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - diff, 0, 0, 0, 0);
  const endMs = startMs + 7 * DAY_MS;
  return {
    weekStart: new Date(startMs).toISOString().slice(0, 10),
    weekEnd: new Date(endMs).toISOString(),
    startMs, endMs,
  };
}
export function weekKey(now = new Date()) { return weekInfo(now).weekStart; }
function addDaysKey(key, days) {
  return new Date(Date.parse(`${key}T00:00:00.000Z`) + days * DAY_MS).toISOString().slice(0, 10);
}
function ts(v) {
  if (v instanceof Date) return v.getTime();
  const t = Date.parse(String(v || ''));
  return Number.isFinite(t) ? t : 0;
}
function sortStandings(rows) {
  return (rows || []).filter((r) => Number(r.points) > 0).slice().sort((a, b) =>
    (Number(b.points) || 0) - (Number(a.points) || 0) ||
    ts(a.updated_at) - ts(b.updated_at) ||
    String(a.country).localeCompare(String(b.country))
  ).map((r, i) => ({ rank: i + 1, country: String(r.country), points: Number(r.points) || 0 }));
}
function rankMap(rows) {
  const map = {};
  for (const s of sortStandings(rows)) map[s.country] = s.rank;
  return map;
}
function pairKey(a, b) {
  const parts = [String(a), String(b)].sort();
  return createHash('sha256').update(`match:${parts[0]}|${parts[1]}`).digest('hex').slice(0, 40);
}
function buildYour(standings, country) {
  if (!country) return null;
  const idx = standings.findIndex((s) => s.country === country);
  if (idx >= 0) {
    const entry = standings[idx];
    const next = idx > 0 ? standings[idx - 1] : null;
    return {
      country, rank: entry.rank, points: entry.points,
      nextCountry: next ? next.country : null,
      nextPoints: next ? next.points : null,
      needed: next ? Math.max(1, next.points - entry.points + 1) : 0,
    };
  }
  const next = standings.length ? standings[standings.length - 1] : null;
  return {
    country, rank: null, points: 0,
    nextCountry: next ? next.country : null,
    nextPoints: next ? next.points : null,
    needed: next ? next.points + 1 : 0,
  };
}

export class TournamentStore {
  constructor(options = {}) {
    this.connectionString = String(options.connectionString || '').trim();
    this.log = typeof options.log === 'function' ? options.log : () => {};
    const limit = Number(options.pairLimit);
    this.pairLimit = Number.isFinite(limit) && limit > 0 ? Math.max(1, Math.min(20, Math.floor(limit))) : CUP_PAIR_LIMIT;
    this.pool = null;
    this.ready = false;
    this.lastError = null;
    this._initPromise = null;
    this._lastAttempt = 0;
  }

  get configured() { return !!this.connectionString; }
  get available() { return !!(this.ready && this.pool); }

  init() {
    if (!this.connectionString) return Promise.resolve(false);
    if (this.ready) return Promise.resolve(true);
    if (this._initPromise) return this._initPromise;
    this._lastAttempt = Date.now();
    this._initPromise = this._connect().finally(() => { this._initPromise = null; });
    return this._initPromise;
  }

  async _connect() {
    let newPool = null;
    try {
      const mod = await import('pg');
      const Pool = mod.Pool || (mod.default && mod.default.Pool);
      if (!Pool) throw new Error('pg module is not installed');
      const cs = this.connectionString;
      const local = /@(localhost|127\.0\.0\.1|\[::1\])(:|\/|$)/i.test(cs);
      const cfg = { connectionString: cs, max: 4, idleTimeoutMillis: 30000, connectionTimeoutMillis: 8000 };
      if (!local) cfg.ssl = { rejectUnauthorized: false };
      newPool = new Pool(cfg);
      newPool.on('error', (err) => { this.log('tournament pg pool error', err && err.message); });
      const schema = await fsp.readFile(new URL('./db/schema.sql', import.meta.url), 'utf8');
      await newPool.query(schema);
      if (this.pool && this.pool !== newPool) { try { await this.pool.end(); } catch (e) { /* ignore */ } }
      this.pool = newPool;
      this.ready = true;
      this.lastError = null;
      this.log('tournament postgres connected (weekly World Cup enabled)');
      return true;
    } catch (err) {
      if (newPool) { try { await newPool.end(); } catch (e) { /* ignore */ } }
      this.ready = false;
      this.lastError = err && err.message ? err.message : String(err);
      this.log('tournament postgres unavailable:', this.lastError);
      return false;
    }
  }

  async waitReady(timeoutMs = 1800) {
    if (!this.connectionString) return false;
    if (this.ready) return true;
    if (!this._initPromise && Date.now() - this._lastAttempt > 15000) this.init();
    if (!this._initPromise) return false;
    await Promise.race([
      this._initPromise,
      new Promise((resolve) => setTimeout(() => resolve(false), timeoutMs)),
    ]);
    return this.ready;
  }

  _basePayload(now, country) {
    const w = weekInfo(now);
    return {
      available: false,
      configured: this.configured,
      weekStart: w.weekStart,
      weekEnd: w.weekEnd,
      generatedAt: new Date().toISOString(),
      standings: [],
      your: buildYour([], country),
      previousWeek: null,
      rules: { points: CUP_POINTS.slice(), minHumans: CUP_MIN_HUMANS, pairLimit: this.pairLimit },
    };
  }

  async _finalizePastWeeks(client, now) {
    const cur = weekKey(now);
    const { rows: pending } = await client.query(
      `SELECT DISTINCT c.week_start
         FROM tournament_countries c
         LEFT JOIN tournament_weeks w ON w.week_start = c.week_start
        WHERE c.week_start < $1 AND w.week_start IS NULL
        ORDER BY c.week_start`, [cur]
    );
    for (const row of pending) {
      const { rows } = await client.query(
        'SELECT country, points, updated_at FROM tournament_countries WHERE week_start = $1 AND points > 0',
        [row.week_start]
      );
      const standings = sortStandings(rows);
      if (!standings.length) continue;
      const winner = standings[0];
      await client.query(
        `INSERT INTO tournament_weeks (week_start, week_end, winner_country, winner_points, standings, finalized_at)
         VALUES ($1, $2, $3, $4, $5::jsonb, NOW())
         ON CONFLICT (week_start) DO NOTHING`,
        [row.week_start, addDaysKey(row.week_start, 7), winner.country, winner.points, JSON.stringify(standings)]
      );
    }
  }

  async getTournament(options = {}) {
    const now = options.now instanceof Date ? options.now : new Date(options.now || Date.now());
    const country = /^[a-z]{2}$/.test(String(options.country || '')) ? String(options.country) : null;
    const base = this._basePayload(now, country);
    if (!this.configured) return { ...base, error: 'not_configured' };
    if (!(await this.waitReady(1800)) || !this.pool) return { ...base, error: 'db_unavailable' };
    try {
      await this._finalizePastWeeks(this.pool, now);
      const { rows } = await this.pool.query(
        `SELECT country, points, updated_at FROM tournament_countries
          WHERE week_start = $1 AND points > 0
          ORDER BY points DESC, updated_at ASC, country ASC`, [base.weekStart]
      );
      const standings = sortStandings(rows);
      const { rows: prevRows } = await this.pool.query(
        `SELECT week_start, week_end, winner_country, winner_points, standings
           FROM tournament_weeks WHERE week_start < $1
          ORDER BY week_start DESC LIMIT 1`, [base.weekStart]
      );
      let previousWeek = null;
      if (prevRows.length) {
        const p = prevRows[0];
        previousWeek = {
          weekStart: p.week_start,
          weekEnd: `${p.week_end}T00:00:00.000Z`,
          winner: p.winner_country ? { country: p.winner_country, points: Number(p.winner_points) || 0 } : null,
          standings: Array.isArray(p.standings) ? p.standings.slice(0, 3) : [],
        };
      }
      return {
        ...base, available: true, error: null,
        generatedAt: new Date().toISOString(),
        standings,
        your: country ? buildYour(standings, country) : null,
        previousWeek,
      };
    } catch (err) {
      this.log('tournament read failed:', err && err.message);
      return { ...base, error: 'db_error' };
    }
  }

  async awardRound(input = {}) {
    const { roundKey, roomCode = '', endedAt = new Date(), endReason = 'time', abandoned = false, humans = [] } = input;
    const unavailable = { eligible: false, reason: 'unavailable' };
    if (!this.configured) return unavailable;
    if (!(await this.waitReady(2200)) || !this.pool) return { eligible: false, reason: 'db_unavailable' };
    if (!roundKey) return { eligible: false, reason: 'duplicate' };
    if (abandoned) return { eligible: false, reason: 'abandoned' };
    const ended = endedAt instanceof Date ? endedAt : new Date(endedAt);
    const w = weekInfo(ended);
    const cleanHumans = (Array.isArray(humans) ? humans : []).map((h) => ({
      id: String(h.id || ''),
      playerKey: String(h.playerKey || h.id || ''),
      country: VALID_COUNTRIES.has(String(h.country || '').toLowerCase()) ? String(h.country).toLowerCase() : 'sy',
      place: Math.max(0, Math.floor(Number(h.place) || 0)),
    })).filter((h) => h.id && h.playerKey);
    if (cleanHumans.length < CUP_MIN_HUMANS) return { eligible: false, reason: 'need_two_humans' };
    const uniqueKeys = new Set(cleanHumans.map((h) => h.playerKey));
    if (uniqueKeys.size !== cleanHumans.length) return { eligible: false, reason: 'duplicate_players' };
    const sorted = cleanHumans.slice().sort((a, b) => (a.place || 999) - (b.place || 999) || a.id.localeCompare(b.id));
    const top = sorted.slice(0, CUP_POINTS.length);
    const awardsPlan = top.map((h, i) => ({ id: h.id, playerKey: h.playerKey, country: h.country, place: h.place, points: CUP_POINTS[i] }));
    const keys = [...uniqueKeys].sort();
    const pairs = [];
    for (let i = 0; i < keys.length; i++) for (let j = i + 1; j < keys.length; j++) pairs.push(pairKey(keys[i], keys[j]));
    const playersJson = JSON.stringify(cleanHumans.map((h) => ({ key: h.playerKey, country: h.country, place: h.place })));

    let client = null;
    try {
      await this._finalizePastWeeks(this.pool, ended).catch(() => {});
      client = await this.pool.connect();
      await client.query('BEGIN');
      await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`nations-cup:${w.weekStart}`]);
      const dup = await client.query('SELECT eligible, note FROM tournament_rounds WHERE round_key = $1', [roundKey]);
      if (dup.rows.length) {
        await client.query('COMMIT');
        return { eligible: false, reason: 'duplicate', weekStart: w.weekStart, weekEnd: w.weekEnd };
      }
      if (pairs.length) {
        const { rows: used } = await client.query(
          'SELECT pair_key, rounds FROM tournament_matchups WHERE week_start = $1 AND pair_key = ANY($2::text[])',
          [w.weekStart, pairs]
        );
        if (used.some((r) => Number(r.rounds) >= this.pairLimit)) {
          await client.query(
            `INSERT INTO tournament_rounds (round_key, week_start, room_code, end_reason, eligible, note, human_count, players, ended_at)
             VALUES ($1, $2, $3, $4, FALSE, 'matchup_limit', $5, $6::jsonb, $7)
             ON CONFLICT (round_key) DO NOTHING`,
            [roundKey, w.weekStart, String(roomCode), String(endReason), cleanHumans.length, playersJson, ended]
          );
          await client.query('COMMIT');
          return { eligible: false, reason: 'matchup_limit', weekStart: w.weekStart, weekEnd: w.weekEnd };
        }
      }
      const { rows: oldRows } = await client.query('SELECT country, points, updated_at FROM tournament_countries WHERE week_start = $1', [w.weekStart]);
      const oldRanks = rankMap(oldRows);
      await client.query(
        `INSERT INTO tournament_rounds (round_key, week_start, room_code, end_reason, eligible, note, human_count, players, ended_at)
         VALUES ($1, $2, $3, $4, TRUE, NULL, $5, $6::jsonb, $7)`,
        [roundKey, w.weekStart, String(roomCode), String(endReason), cleanHumans.length, playersJson, ended]
      );
      for (const pk of pairs) {
        await client.query(
          `INSERT INTO tournament_matchups (week_start, pair_key, rounds, updated_at)
           VALUES ($1, $2, 1, NOW())
           ON CONFLICT (week_start, pair_key) DO UPDATE
           SET rounds = tournament_matchups.rounds + 1, updated_at = NOW()`,
          [w.weekStart, pk]
        );
      }
      const byCountry = new Map();
      for (const a of awardsPlan) byCountry.set(a.country, (byCountry.get(a.country) || 0) + a.points);
      for (const [country, points] of byCountry) {
        await client.query(
          `INSERT INTO tournament_countries (week_start, country, points, updated_at)
           VALUES ($1, $2, $3, NOW())
           ON CONFLICT (week_start, country) DO UPDATE
           SET points = tournament_countries.points + EXCLUDED.points, updated_at = NOW()`,
          [w.weekStart, country, points]
        );
      }
      for (const a of awardsPlan) {
        await client.query(
          'INSERT INTO tournament_awards (round_key, player_key, country, place, points) VALUES ($1, $2, $3, $4, $5)',
          [roundKey, a.playerKey, a.country, a.place, a.points]
        );
      }
      const { rows: newRows } = await client.query('SELECT country, points, updated_at FROM tournament_countries WHERE week_start = $1', [w.weekStart]);
      const newRanks = rankMap(newRows);
      await client.query('COMMIT');
      return {
        eligible: true,
        weekStart: w.weekStart,
        weekEnd: w.weekEnd,
        awards: awardsPlan.map((a) => ({
          id: a.id, country: a.country, place: a.place, points: a.points,
          oldRank: oldRanks[a.country] || null, newRank: newRanks[a.country] || null,
        })),
      };
    } catch (err) {
      if (client) { try { await client.query('ROLLBACK'); } catch (e) { /* ignore */ } }
      this.log('tournament award failed:', err && err.message);
      return { eligible: false, reason: 'db_error', weekStart: w.weekStart, weekEnd: w.weekEnd };
    } finally {
      if (client) client.release();
    }
  }

  async close() {
    this.ready = false;
    const pool = this.pool;
    this.pool = null;
    if (pool) { try { await pool.end(); } catch (e) { /* ignore */ } }
  }
}
