/*
 * NATIONS.IO — browser application.
 * Solo play, attract mode, rendering, HUD, controls, audio and the multiplayer
 * WebSocket client. The simulation itself lives in js/sim.js and is shared with
 * the authoritative server in server/server.js.
 */
import { Sim, TUNING, DIFFICULTY, POWERUPS, GRID } from './js/sim.js';
import { COUNTRY_MAP, flagPath, loadFlags, countryName, countryColor } from './js/flags.js';
import { SKINS, SKIN_MAP, BOXES, BOX_MAP, RARITIES, rollBox, normalizeCosmetics, DEFAULT_SKIN_ID } from './js/skins.js';
import { STRINGS, makeT, applyStaticTranslations } from './js/i18n.js';
import { Sfx } from './js/audio.js';
import { Renderer } from './js/render.js';
import { NetClient, defaultServerUrl, normalizeServerUrl } from './js/net.js';
import { MP as NET, normalizeCode, validRoomCode, decodePlayer, decodeOrb, decodeTerritoryRLE } from './js/protocol.js';

/* ------------------------------------------------------------------ helpers */
const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, k) => a + (b - a) * k;
const STEP = 1 / 60;
const ESC_MAP = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ESC_MAP[c]); }
function setText(node, s) { if (node && node.textContent !== s) node.textContent = s; }
function setHidden(node, hidden) { if (node) node.classList.toggle('hidden', !!hidden); }
function fmtTime(sec) { const s = Math.max(0, Math.ceil(sec)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; }
function sanitizeName(raw) {
  return String(raw == null ? '' : raw).replace(/[\u0000-\u001f\u007f<>"'`&]/g, '').replace(/\s+/g, ' ').trim().slice(0, 14);
}
function detectTouch() {
  try {
    return window.matchMedia('(pointer: coarse)').matches || (navigator.maxTouchPoints > 0 && !window.matchMedia('(pointer: fine)').matches);
  } catch (e) { return 'ontouchstart' in window; }
}

/* --------------------------------------------------------------- DOM refs */
const R = {};
[
  ['app', 'app'], ['canvas', 'arena'], ['hud', 'hud'], ['menu', 'menu'],
  ['hudFlag', 'hud-flag'], ['hudName', 'hud-name'], ['hudCountry', 'hud-country'], ['energyBar', 'hud-energy-bar'],
  ['energyFill', 'hud-energy-fill'], ['energyText', 'hud-energy-text'],
  ['hudRank', 'hud-rank'], ['hudKills', 'hud-kills'], ['hudExtra', 'hud-extra'], ['hudGap', 'hud-gap'],
  ['hudCapitalAlert', 'hud-capital-alert'],
  ['hudNotice', 'hud-notice'], ['hudRivalry', 'hud-rivalry'], ['hudRivalryFlag', 'hud-rivalry-flag'],
  ['hudRivalryTitle', 'hud-rivalry-title'], ['hudRivalryTimer', 'hud-rivalry-timer'],
  ['hudRivalryFill', 'hud-rivalry-fill'], ['hudRivalryText', 'hud-rivalry-text'],
  ['hudTime', 'hud-time'], ['hudAlive', 'hud-alive'], ['btnPause', 'btn-pause'],
  ['mapBar', 'map-bar'], ['minimap', 'minimap'],
  ['hudTwist', 'hud-twist'], ['eventBanner', 'event-banner'], ['eventTag', 'event-tag'],
  ['eventTitle', 'event-title'], ['eventDesc', 'event-desc'], ['eventProgress', 'event-progress'],
  ['lbList', 'lb-list'], ['powerChips', 'power-chips'], ['killFeed', 'kill-feed'],
  ['spectate', 'spectate-banner'], ['hudHint', 'hud-hint'],
  ['touchControls', 'touch-controls'], ['joystick', 'joystick'], ['joystickKnob', 'joystick-knob'],
  ['touchShield', 'touch-shield'], ['touchDash', 'touch-dash'],
  ['touchShieldRing', 'touch-shield-ring'], ['touchDashRing', 'touch-dash-ring'],
  ['btnLang', 'btn-lang'], ['langLabel', 'lang-label'], ['btnSound', 'btn-sound'],
  ['btnFullscreen', 'btn-fullscreen'], ['btnHowtoTop', 'btn-howto-top'],
  ['nameInput', 'name-input'], ['selFlag', 'sel-flag'], ['selCountryName', 'sel-country-name'],
  ['countrySearch', 'country-search'], ['countryGrid', 'country-grid'],
  ['countryRecordCard', 'country-record-card'], ['crFlag', 'cr-flag'], ['crTitle', 'cr-title'],
  ['crMatches', 'cr-matches'], ['crWins', 'cr-wins'], ['crBest', 'cr-best'],
  ['crLand', 'cr-land'], ['crShare', 'cr-share'], ['crMedalsCount', 'cr-medals-count'], ['crMedals', 'cr-medals'],
  ['diffRow', 'diff-row'], ['diffDesc', 'diff-desc'],
  ['btnSolo', 'btn-solo'], ['btnFriends', 'btn-friends'], ['btnCup', 'btn-cup'], ['btnShop', 'btn-shop'],
  ['shopBalance', 'shop-balance'], ['modalShop', 'modal-shop'], ['shopCoins', 'shop-coins'],
  ['shopSkinGrid', 'shop-skin-grid'], ['shopBoxRow', 'shop-box-row'], ['shopResult', 'shop-result'],
  ['shopStats', 'shop-stats'],
  ['recWins', 'rec-wins'], ['recBest', 'rec-best'], ['recMatches', 'rec-matches'],
  ['modalHowto', 'modal-howto'], ['screenPause', 'screen-pause'],
  ['pauseTitle', 'pause-title'], ['pauseDesc', 'pause-desc'],
  ['btnResume', 'btn-resume'], ['btnPauseRestart', 'btn-pause-restart'],
  ['btnPauseSound', 'btn-pause-sound'], ['pauseSoundState', 'pause-sound-state'],
  ['btnPauseLang', 'btn-pause-lang'], ['pauseLangState', 'pause-lang-state'],
  ['btnPauseQuit', 'btn-pause-quit'],
  ['screenResult', 'screen-result'], ['resultBadge', 'result-badge'],
  ['resultEyebrow', 'result-eyebrow'], ['resultTitle', 'result-title'], ['resultSub', 'result-sub'],
  ['resultPlace', 'result-place'], ['resultWinnerFlag', 'result-winner-flag'],
  ['resultWinnerName', 'result-winner-name'], ['resultWinnerCountry', 'result-winner-country'], ['resultOf', 'result-of'],
  ['resultWinnerTag', 'result-winner-tag'],
  ['resultTwist', 'result-twist'], ['resultStats', 'result-stats'], ['resultMedals', 'result-medals'],
  ['resultTournament', 'result-tournament'], ['resultElim', 'result-elim'], ['resultLeader', 'result-leader'],
  ['resultMore', 'result-more'], ['resultMoreGrid', 'result-more-grid'],
  ['resultRecord', 'result-record'], ['resultCompare', 'result-compare'], ['resultMotivation', 'result-motivation'],
  ['shareCard', 'share-card'], ['shareCardFlag', 'share-card-flag'], ['shareCardName', 'share-card-name'],
  ['shareCardPlace', 'share-card-place'], ['shareCardCountry', 'share-card-country'],
  ['shareCardShare', 'share-card-share'], ['shareCardUrl', 'share-card-url'],
  ['resultMpNote', 'result-mp-note'], ['btnAgain', 'btn-again'],
  ['btnResultShare', 'btn-result-share'],
  ['btnResultMenu', 'btn-result-menu'], ['btnResultLobby', 'btn-result-lobby'],
  ['btnShare', 'btn-share'],
  ['screenCup', 'screen-cup'], ['cupCountdown', 'cup-countdown'], ['cupWeek', 'cup-week'],
  ['cupPrev', 'cup-prev'], ['cupLoading', 'cup-loading'], ['cupUnavailable', 'cup-unavailable'],
  ['cupContent', 'cup-content'], ['cupYour', 'cup-your'], ['cupPodium', 'cup-podium'], ['cupList', 'cup-list'],
  ['cupEmpty', 'cup-empty'],
  ['screenMp', 'screen-mp'], ['mpConnect', 'mp-connect'], ['mpConnecting', 'mp-connecting'],
  ['mpLobby', 'mp-lobby'], ['mpMyFlag', 'mp-my-flag'], ['mpMyName', 'mp-my-name'],
  ['mpMyCountry', 'mp-my-country'], ['btnCreateRoom', 'btn-create-room'],
  ['mpCodeInput', 'mp-code-input'], ['btnJoinRoom', 'btn-join-room'],
  ['mpServerInput', 'mp-server-input'], ['mpServerStatus', 'mp-server-status'],
  ['mpError', 'mp-error'], ['btnMpCancel', 'btn-mp-cancel'],
  ['lobbyCode', 'lobby-code'], ['btnCopyCode', 'btn-copy-code'], ['btnCopyLink', 'btn-copy-link'],
  ['lobbyInviteLink', 'lobby-invite-link'], ['lobbyCount', 'lobby-count'],
  ['lobbyPlayers', 'lobby-players'], ['lobbyBotsWrap', 'lobby-bots-wrap'],
  ['lobbyBots', 'lobby-bots'],
  ['lobbyLong', 'lobby-long'], ['lobbyLongWrap', 'lobby-long-wrap'], ['lobbyLongHint', 'lobby-long-hint'],
  ['lobbyRoleHint', 'lobby-role-hint'],
  ['lobbyError', 'lobby-error'], ['btnStartMatch', 'btn-start-match'],
  ['btnLeaveRoom', 'btn-leave-room'],
  ['loading', 'loading-screen'], ['loadingText', 'loading-text'], ['toast', 'toast'],
].forEach(([key, id]) => { R[key] = $(id); });

/* ------------------------------------------------------------- profile/lang */
const PROFILE_KEY = 'nations.profile.v1';
const PLAYER_TOKEN_KEY = 'nations.player.v1';
let playerToken = '';
function makePlayerToken() {
  try {
    const a = new Uint8Array(16);
    crypto.getRandomValues(a);
    return [...a].map((b) => b.toString(16).padStart(2, '0')).join('');
  } catch (e) {
    return 'p' + Math.random().toString(36).slice(2) + Date.now().toString(36);
  }
}
function loadPlayerToken() {
  try {
    let v = localStorage.getItem(PLAYER_TOKEN_KEY);
    if (!/^[A-Za-z0-9_-]{10,80}$/.test(v || '')) {
      v = makePlayerToken();
      localStorage.setItem(PLAYER_TOKEN_KEY, v);
    }
    return v;
  } catch (e) { return makePlayerToken(); }
}
const DEFAULT_PROFILE = {
  name: '', country: 'sy', lang: 'ar', sound: true, difficulty: 'normal',
  stats: {
    wins: 0, matches: 0, best: 0, bestEnergy: 0, bestLand: 0,
    capitalsCaptured: 0, supplyCuts: 0, collapsedCells: 0, biggestCollapse: 0, capitalDefenses: 0,
  }, server: '',
  // Cosmetic wallet: coins are earned from rounds and spent on crates that unlock flag-holder skins.
  coins: 180, skin: DEFAULT_SKIN_ID, skins: [DEFAULT_SKIN_ID], boxesOpened: 0,
  countryRecords: {},
};
/* Medal catalog: keys match the medal_* translation strings; icons reuse the result-screen set. */
const MEDAL_DEFS = [
  { key: 'champion', icon: 'M5 16L3 5l5.5 5L12 4l3.5 6L21 5l-2 11H5zm14 3c0 1.66-3.13 3-7 3s-7-1.34-7-3v-1h14v1z' },
  { key: 'expander', icon: 'M3 3h8v8H3V3zm10 0h8v8h-8V3zM3 13h8v8H3v-8zm10 0h8v8h-8v-8z' },
  { key: 'annexer', icon: 'M6.9 3.3l3.2 3.2-2.7 2.7-3.2-3.2A9 9 0 003 9.6l2.9 2.9-1.9 1.9c-.8-.72-1.45-1.58-1.9-2.55v4.36l.95.95 2.05-2.05 1.9 1.9-2.05 2.05.95.95h4.36c-.97-.45-1.83-1.1-2.55-1.9l1.9-1.9 2.9 2.9c1.2-.1 2.35-.34 3.45-.7l-3.2-3.2 2.7-2.7 3.2 3.2c.36-1.1.6-2.25.7-3.45l-2.9-2.9 1.9-1.9c.8.72 1.45 1.58 1.9 2.55V5.24l-.95-.95-2.05 2.05-1.9-1.9 2.05-2.05-.95-.95h-4.36z' },
  { key: 'cutter', icon: 'M13 2L4 14h6l-1 8 9-12h-6z' },
  { key: 'wall', icon: 'M12 2L4 5v6c0 5.25 3.4 9.74 8 11 4.6-1.26 8-5.75 8-11V5l-8-3z' },
  { key: 'survivor', icon: 'M12 2a10 10 0 100 20 10 10 0 000-20zm1 11h5v-2h-4V6h-2v7h1z' },
  { key: 'retaliator', icon: 'M12 2l2.9 6.2 6.8.8-5 4.7 1.3 6.7L12 17.8 6 20.4l1.3-6.7-5-4.7 6.8-.8L12 2z' },
  { key: 'frontier', icon: 'M5 3v18h2v-7h10l-2-5 2-4H7V3H5zm4 4h6l-1 2 1 2H9V7z' },
  { key: 'leaderhunter', icon: 'M12 2a10 10 0 100 20 10 10 0 000-20zm0 4a6 6 0 110 12 6 6 0 010-12zm0 4a2 2 0 100 4 2 2 0 000-4z' },
  { key: 'siege', icon: 'M3 21V9h4V5h4v4h2V5h4v4h4v12H3zm4-8v5h3v-5H7zm7 0v5h3v-5h-3z' },
  { key: 'supplycutter', icon: 'M3 11h6.5l2.2-4.2L14 15l2-4h5v2h-3.8l-3 6-2.3-8.2L10.9 13H3v-2z' },
  { key: 'conqueror', icon: 'M3 8l4.5 3L12 4l4.5 7L21 8l-1.5 10h-15L3 8zm3.6 8h10.8l.5-3.4-3.2 1.7L12 10.2l-2.7 4.1-3.2-1.7.5 3.4z' },
  { key: 'guardian', icon: 'M12 2l8 3v6c0 5.25-3.4 9.74-8 11-4.6-1.26-8-5.75-8-11V5l8-3zm0 5l-1.5 3-3.3.5 2.4 2.3-.6 3.3 3-1.6 3 1.6-.6-3.3 2.4-2.3-3.3-.5L12 7z' },
];
const MEDAL_BY_KEY = Object.fromEntries(MEDAL_DEFS.map((m) => [m.key, m]));
function roundMedals(won, s) {
  const list = [];
  if (won) list.push('champion');
  if ((s.rivalryWins || 0) >= 1) list.push('retaliator');
  if ((s.leaderKills || 0) >= 1) list.push('leaderhunter');
  if ((s.biggestClaim || 0) >= 600) list.push('siege');
  if ((s.cellsClaimed || 0) >= 1000) list.push('frontier');
  if ((s.cellsClaimed || 0) >= 400) list.push('expander');
  if ((s.cellsStolen || 0) >= 150) list.push('annexer');
  if ((s.cuts || 0) >= 2) list.push('cutter');
  if ((s.shieldBlocks || 0) >= 5) list.push('wall');
  if ((s.aliveTime || 0) >= 600) list.push('survivor');
  if ((s.supplyCuts || 0) >= 1) list.push('supplycutter');
  if ((s.capitalsCaptured || 0) >= 1) list.push('conqueror');
  if ((s.capitalDefenses || 0) >= 1) list.push('guardian');
  return list;
}
function normalizeCountryRecord(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const srcMedals = src.medals && typeof src.medals === 'object' && !Array.isArray(src.medals) ? src.medals : {};
  const medals = {};
  for (const m of MEDAL_DEFS) {
    const n = Math.max(0, Math.floor(Number(srcMedals[m.key]) || 0));
    if (n > 0) medals[m.key] = n;
  }
  return {
    matches: Math.max(0, Math.floor(Number(src.matches) || 0)),
    wins: Math.max(0, Math.floor(Number(src.wins) || 0)),
    best: Math.max(0, Math.floor(Number(src.best) || 0)),
    bestLand: Math.max(0, Math.floor(Number(src.bestLand) || 0)),
    bestShare: clamp(Number(src.bestShare) || 0, 0, 1),
    capitalsCaptured: Math.max(0, Math.floor(Number(src.capitalsCaptured) || 0)),
    supplyCuts: Math.max(0, Math.floor(Number(src.supplyCuts) || 0)),
    collapsedCells: Math.max(0, Math.floor(Number(src.collapsedCells) || 0)),
    biggestCollapse: Math.max(0, Math.floor(Number(src.biggestCollapse) || 0)),
    capitalDefenses: Math.max(0, Math.floor(Number(src.capitalDefenses) || 0)),
    medals,
  };
}
function fmtPct(pct) {
  if (!(pct > 0)) return '0%';
  if (pct < 1) return pct.toFixed(2) + '%';
  if (pct < 10) return pct.toFixed(1) + '%';
  return Math.round(pct) + '%';
}
/* Share of all claimed land held by a flag (target is usually the number of cells or a 0..1 share). */
function fmtShare(cells, total) {
  if (!total || !(cells > 0)) return '0%';
  return fmtPct((cells / total) * 100);
}
/* Format an improved percentage pair; add decimals only when the default rounding ties (never 38% → 38%). */
function fmtPctPair(fromPct, toPct) {
  const a0 = Math.max(0, Number(fromPct) || 0), b0 = Math.max(0, Number(toPct) || 0);
  if (!(b0 > a0)) return [fmtPct(a0), fmtPct(b0)];
  const hi = Math.max(a0, b0);
  let digits = hi < 1 ? 2 : hi < 10 ? 1 : 0;
  let a = a0.toFixed(digits) + '%', b = b0.toFixed(digits) + '%';
  while (a === b && digits < 4) {
    digits++;
    a = a0.toFixed(digits) + '%';
    b = b0.toFixed(digits) + '%';
  }
  return [a, b];
}
function loadProfile() {
  let p = {};
  try { p = JSON.parse(localStorage.getItem(PROFILE_KEY) || '{}') || {}; } catch (e) { p = {}; }
  const out = {
    ...DEFAULT_PROFILE, ...p,
    stats: { ...DEFAULT_PROFILE.stats, ...(p.stats || {}) },
    countryRecords: {},
  };
  if (!COUNTRY_MAP[out.country]) out.country = 'sy';
  if (!STRINGS[out.lang]) out.lang = 'ar';
  if (!DIFFICULTY[out.difficulty]) out.difficulty = 'normal';
  out.sound = out.sound !== false;
  out.name = sanitizeName(out.name);
  out.server = typeof out.server === 'string' ? out.server : '';
  // Cosmetics: old saves without a wallet start with the starter balance; saved data is validated.
  const cos = normalizeCosmetics(p.coins === undefined ? DEFAULT_PROFILE.coins : p.coins, p.skins, p.skin, p.boxesOpened);
  out.coins = cos.coins; out.skins = cos.skins; out.skin = cos.skin; out.boxesOpened = cos.boxesOpened;
  out.stats.wins = Math.max(0, Number(out.stats.wins) || 0);
  out.stats.matches = Math.max(0, Number(out.stats.matches) || 0);
  out.stats.best = Math.max(0, Number(out.stats.best) || 0);
  out.stats.bestEnergy = Math.max(0, Number(out.stats.bestEnergy) || 0);
  out.stats.bestLand = Math.max(0, Number(out.stats.bestLand) || 0);
  for (const k of ['capitalsCaptured', 'supplyCuts', 'collapsedCells', 'biggestCollapse', 'capitalDefenses']) {
    out.stats[k] = Math.max(0, Math.floor(Number(out.stats[k]) || 0));
  }
  const rawRecords = p.countryRecords && typeof p.countryRecords === 'object' && !Array.isArray(p.countryRecords) ? p.countryRecords : null;
  // Keep any per-country records that were already saved (including earlier migrated ones).
  // Legacy aggregate stats stay untouched as their own general record; never attribute them
  // to the currently selected country without evidence of where they were earned.
  if (rawRecords) {
    for (const cid of Object.keys(rawRecords)) {
      if (COUNTRY_MAP[cid]) out.countryRecords[cid] = normalizeCountryRecord(rawRecords[cid]);
    }
  }
  return out;
}
function ensureCountryRecord(id) {
  const cid = COUNTRY_MAP[id] ? id : profile.country;
  if (!profile.countryRecords || typeof profile.countryRecords !== 'object') profile.countryRecords = {};
  const rec = normalizeCountryRecord(profile.countryRecords[cid]);
  profile.countryRecords[cid] = rec;
  return rec;
}
function saveProfile() {
  try { localStorage.setItem(PROFILE_KEY, JSON.stringify(profile)); } catch (e) { /* storage unavailable */ }
}
let profile = null;
let lang = 'ar';
let t = makeT('ar');
let sfx = null;
let renderer = null;
let IS_TOUCH = false;
let mode = 'attract'; // 'attract' | 'solo' | 'mp'
let paused = false;

function toast(msg, ms = 2300) {
  if (!R.toast) return;
  R.toast.textContent = msg;
  R.toast.classList.remove('hidden');
  void R.toast.offsetWidth;
  clearTimeout(toast._timer);
  toast._timer = setTimeout(() => R.toast.classList.add('hidden'), ms);
}

function displayName() { return sanitizeName(profile.name) || t('guest'); }

/* ------------------------------------------------------------------ menu UI */
function updateCountryTheme() {
  try {
    document.documentElement.style.setProperty('--country', countryColor(profile.country));
  } catch (e) { /* ignore */ }
  if (R.hudCountry) R.hudCountry.style.borderColor = countryColor(profile.country);
}

function renderCountryGrid() {
  if (!R.countryGrid) return;
  updateCountryTheme();
  const q = String(R.countrySearch.value || '').trim().toLowerCase();
  let html = '';
  let count = 0;
  for (const c of Object.values(COUNTRY_MAP)) {
    const name = lang === 'ar' ? c.ar : c.en;
    if (q && !(name.toLowerCase().includes(q) || c.ar.includes(q) || c.en.toLowerCase().includes(q) || c.id === q)) continue;
    count++;
    const active = c.id === profile.country;
    html += `<button type="button" class="country-item${active ? ' active' : ''}" data-country="${c.id}" role="option" aria-selected="${active}">` +
      `<img src="${flagPath(c.id)}" alt="" draggable="false"><span>${esc(name)}</span></button>`;
  }
  R.countryGrid.innerHTML = count ? html : `<div class="country-empty">${esc(t('noResults'))}</div>`;
  if (R.selFlag) {
    const cid = profile.country;
    R.selFlag.src = flagPath(cid);
    setText(R.selCountryName, countryName(cid, lang));
  }
  renderCountryRecord();
}

function renderDifficulty() {
  if (!R.diffRow) return;
  let html = '';
  for (const key of Object.keys(DIFFICULTY)) {
    const active = key === profile.difficulty;
    html += `<button type="button" class="diff-btn${active ? ' active' : ''}" data-diff="${key}" role="radio" aria-checked="${active}">${esc(t('diff_' + key))}</button>`;
  }
  R.diffRow.innerHTML = html;
  setText(R.diffDesc, t('diffDesc_' + profile.difficulty));
}

function renderCountryRecord() {
  if (!R.crTitle) return;
  const cid = profile.country;
  const rec = ensureCountryRecord(cid);
  const cname = countryName(cid, lang);
  if (R.crFlag) { R.crFlag.src = flagPath(cid); R.crFlag.alt = cname; }
  setText(R.crTitle, t('countryRecordTitle', { country: cname }));
  setText(R.crMatches, String(rec.matches));
  setText(R.crWins, String(rec.wins));
  setText(R.crBest, rec.best ? '#' + rec.best : '—');
  setText(R.crLand, String(rec.bestLand));
  setText(R.crShare, fmtPct(rec.bestShare * 100));
  let medalTotal = 0;
  for (const m of MEDAL_DEFS) medalTotal += rec.medals[m.key] || 0;
  setText(R.crMedalsCount, String(medalTotal));
  if (R.crMedals) {
    const chips = MEDAL_DEFS.filter((m) => (rec.medals[m.key] || 0) > 0).map((m) =>
      `<span class="cr-medal-chip" title="${esc(t('medal_' + m.key))}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${m.icon}"/></svg><span>${esc(t('medal_' + m.key))}</span><b>×${rec.medals[m.key]}</b></span>`
    ).join('');
    R.crMedals.innerHTML = chips || `<span class="cr-medals-empty">${esc(t('noMedalsYet'))}</span>`;
  }
}

function renderRecord() {
  // Existing aggregate stats remain the independent overall record (not tied to any country).
  const s = profile.stats;
  setText(R.recWins, String(Math.max(0, Math.floor(Number(s.wins) || 0))));
  setText(R.recBest, s.best ? '#' + Math.floor(Number(s.best) || 0) : '—');
  setText(R.recMatches, String(Math.max(0, Math.floor(Number(s.matches) || 0))));
  renderCountryRecord();
}

/* ------------------------------------------------- cosmetic vault & crates */
function applyLocalSkin() {
  if (renderer) renderer.setLocalSkin(SKIN_MAP[profile.skin] || SKIN_MAP[DEFAULT_SKIN_ID]);
}
function updateShopBalance() {
  const n = Math.max(0, Math.floor(Number(profile && profile.coins) || 0));
  setText(R.shopCoins, String(n));
  if (R.shopBalance) R.shopBalance.textContent = t('shopBalanceShort', { n });
}
function skinPreviewHtml(skin, extraClass = '') {
  const id = skin && SKIN_MAP[skin.id] ? skin.id : DEFAULT_SKIN_ID;
  const flag = flagPath(profile.country);
  return `<span class="skin-preview${extraClass ? ' ' + extraClass : ''} skin-${id}" aria-hidden="true">` +
    `<span class="skin-pole"></span>` +
    `<span class="skin-flag"><img src="${flag}" alt="" draggable="false"></span>` +
    `<span class="skin-badge"><img src="${flag}" alt="" draggable="false"></span></span>`;
}
const skinColorStyle = (skin) => `--rarity:${(RARITIES[skin.rarity] || RARITIES.common).color};--fa:${skin.frameA};--fb:${skin.frameB};--sa:${skin.bgA};--sb:${skin.bgB};--gl:${skin.glow};`;
function renderShop() {
  if (!R.shopSkinGrid) return;
  applyLocalSkin();
  updateShopBalance();
  const owned = new Set(profile.skins && profile.skins.length ? profile.skins : [DEFAULT_SKIN_ID]);
  let sHtml = '';
  for (const s of SKINS) {
    const has = owned.has(s.id);
    const eq = profile.skin === s.id;
    const r = RARITIES[s.rarity] || RARITIES.common;
    sHtml += `<button type="button" class="skin-card${has ? '' : ' locked'}${eq ? ' equipped' : ''} rarity-${s.rarity}" data-skin="${s.id}" style="${skinColorStyle(s)}" aria-pressed="${eq ? 'true' : 'false'}">` +
      skinPreviewHtml(s) +
      `<span class="skin-meta"><strong>${esc(t('skin_' + s.id))}</strong><small>${esc(t(r.labelKey))}</small></span>` +
      `<span class="skin-state">${has ? esc(eq ? t('shopEquipped') : t('shopEquip')) : '🔒 ' + esc(t('shopLocked'))}</span></button>`;
  }
  R.shopSkinGrid.innerHTML = sHtml;
  if (R.shopBoxRow) {
    let bHtml = '';
    for (const b of BOXES) {
      const poor = (Number(profile.coins) || 0) < b.cost;
      bHtml += `<div class="box-card box-${b.id}" style="--box-a:${b.colors[0]};--box-b:${b.colors[1]};--box-glow:${b.glow}">` +
        `<span class="box-art" aria-hidden="true"><span class="box-lid"></span><span class="box-body"></span></span>` +
        `<strong>${esc(t('box_' + b.id))}</strong><small>${esc(t('boxDesc_' + b.id))}</small>` +
        `<button type="button" class="btn btn-primary btn-wide box-open-btn${poor ? ' poor' : ''}" data-box="${b.id}"${poor ? ' aria-disabled="true"' : ''}>` +
        `<span>${esc(t('shopOpen'))}</span><b>${b.cost} ${esc(t('coinShort'))}</b></button></div>`;
    }
    R.shopBoxRow.innerHTML = bHtml;
  }
  if (R.shopStats) R.shopStats.textContent = t('shopCollection', { n: owned.size, total: SKINS.length, boxes: Math.max(0, Math.floor(Number(profile.boxesOpened) || 0)) });
}
function openShop() {
  if (R.shopResult) setHidden(R.shopResult, true);
  renderShop();
  setHidden(R.modalShop, false);
}
function closeShop() {
  setHidden(R.modalShop, true);
  sfx.play('back');
}
function equipSkin(id) {
  const skin = SKIN_MAP[id];
  if (!skin) return;
  if (!(profile.skins || []).includes(id)) {
    sfx.play('back');
    toast(t('shopEquipLocked'));
    return;
  }
  if (profile.skin === id) return;
  profile.skin = id;
  saveProfile();
  applyLocalSkin();
  renderShop();
  sfx.play('ui');
}
function openBox(boxId) {
  const box = BOX_MAP[boxId];
  if (!box) return;
  const coins = Math.max(0, Math.floor(Number(profile.coins) || 0));
  if (coins < box.cost) {
    sfx.play('back');
    toast(t('shopNotEnough'));
    return;
  }
  const result = rollBox(boxId, new Set(profile.skins || [DEFAULT_SKIN_ID]), Math.random);
  if (!result) return;
  const skin = SKIN_MAP[result.skinId];
  profile.coins = coins - box.cost + (result.refund || 0);
  profile.boxesOpened = Math.max(0, Math.floor(Number(profile.boxesOpened) || 0)) + 1;
  if (!result.duplicate) {
    if (!Array.isArray(profile.skins)) profile.skins = [DEFAULT_SKIN_ID];
    if (!profile.skins.includes(result.skinId)) profile.skins.push(result.skinId);
  }
  saveProfile();
  renderShop();
  const rar = RARITIES[result.rarity] || RARITIES.common;
  if (R.shopResult) {
    const isNew = !result.duplicate;
    R.shopResult.className = 'shop-result rarity-' + result.rarity + (isNew ? ' new' : ' dup');
    R.shopResult.style.setProperty('--rarity', rar.color);
    R.shopResult.setAttribute('style', skinColorStyle(skin));
    R.shopResult.innerHTML = (isNew ? skinPreviewHtml(skin, 'big') : '<span class="shop-dup-coin" aria-hidden="true">🪙</span>') +
      `<div><strong>${esc(isNew ? t('shopUnlocked', { name: t('skin_' + skin.id) }) : t('shopDuplicate', { n: result.refund }))}</strong>` +
      `<small>${esc(isNew ? t('skinDesc_' + skin.id) : t('shopDuplicateDesc'))}</small></div>`;
    setHidden(R.shopResult, false);
    R.shopResult.classList.remove('pop'); void R.shopResult.offsetWidth; R.shopResult.classList.add('pop');
  }
  sfx.play(result.duplicate ? 'gold' : (result.rarity === 'legendary' || result.rarity === 'epic' ? 'rivalryDone' : 'power'));
}

function updateSoundUi() {
  sfx.setEnabled(!!profile.sound);
  R.btnSound.classList.toggle('off', !profile.sound);
  R.btnSound.setAttribute('aria-pressed', profile.sound ? 'true' : 'false');
  setText(R.pauseSoundState, profile.sound ? t('soundOn') : t('soundOff'));
}
function toggleSound() {
  profile.sound = !profile.sound;
  updateSoundUi();
  saveProfile();
  if (profile.sound) sfx.play('ui');
}

function updateFullscreenUi() {
  const fs = !!(document.fullscreenElement || document.webkitFullscreenElement);
  const label = fs ? t('exitFullscreen') : t('fullscreen');
  R.btnFullscreen.title = label;
  R.btnFullscreen.setAttribute('aria-label', label);
  R.btnFullscreen.setAttribute('aria-pressed', fs ? 'true' : 'false');
  R.btnFullscreen.classList.toggle('on', fs);
}
async function toggleFullscreen() {
  try {
    if (document.fullscreenElement || document.webkitFullscreenElement) {
      await (document.exitFullscreen || document.webkitExitFullscreen).call(document);
    } else {
      const root = document.documentElement;
      await (root.requestFullscreen || root.webkitRequestFullscreen).call(root);
    }
  } catch (e) { /* fullscreen can be blocked by the browser */ }
}

function updateHintText() {
  if (R.hudHint) R.hudHint.textContent = IS_TOUCH ? t('hintMobile') : t('hintDesktop');
}

function updateMpIdentity() {
  if (!R.mpMyName) return;
  setText(R.mpMyName, displayName());
  setText(R.mpMyCountry, countryName(profile.country, lang));
  R.mpMyFlag.src = flagPath(profile.country);
}

function refreshPauseTexts() {
  setText(R.pauseTitle, t('paused'));
  setText(R.pauseDesc, mode === 'mp' ? t('pauseNetDesc') : t('pausedDesc'));
  setHidden(R.btnPauseRestart, mode !== 'solo');
}

let lastTwistId = null;
function setTwistPill(twistId) {
  lastTwistId = twistId || 'energyRush';
  R.hudTwist.innerHTML = `<i></i><span>${esc(t('twistLabel'))}: <b>${esc(t('twist_' + lastTwistId))}</b></span>`;
  // The twist reminder is useful at round start but not worth permanent screen space.
  R.hudTwist.classList.remove('fade');
  clearTimeout(setTwistPill._timer);
  setTwistPill._timer = setTimeout(() => { if (R.hudTwist) R.hudTwist.classList.add('fade'); }, 9000);
}

function applyLang(next, initial) {
  lang = STRINGS[next] ? next : 'ar';
  profile.lang = lang;
  t = makeT(lang);
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
  applyStaticTranslations(document, lang);
  setText(R.langLabel, lang === 'ar' ? 'EN' : 'AR');
  setText(R.pauseLangState, lang === 'ar' ? 'AR' : 'EN');
  renderCountryGrid();
  renderDifficulty();
  renderRecord();
  updateMpIdentity();
  updateFullscreenUi();
  updateSoundUi();
  updateHintText();
  refreshPauseTexts();
  resetHudCache();
  updateShopBalance();
  if (R.modalShop && !R.modalShop.classList.contains('hidden')) renderShop();
  if (lastTwistId && (mode === 'solo' || mode === 'mp')) setTwistPill(lastTwistId);
  if (resultCtx && !R.screenResult.classList.contains('hidden')) paintResult(resultCtx);
  if (mp.room && !R.screenMp.classList.contains('hidden') && !R.mpLobby.classList.contains('hidden')) renderLobby(mp.room);
  if (R.screenCup && !R.screenCup.classList.contains('hidden')) renderCup();
  if (!initial) saveProfile();
}
function toggleLang() {
  applyLang(lang === 'ar' ? 'en' : 'ar');
  sfx.play('ui');
}

/* ------------------------------------------------------------------ attract */
let attractSim = null, attractAcc = 0, attractEndsAt = 0;
function newAttractSim() {
  attractSim = new Sim({
    seed: (Math.random() * 0xffffffff) >>> 0, humans: [], botCount: 14,
    difficulty: 'normal', endOnHumanDeath: false,
  });
  attractAcc = 0; attractEndsAt = 0;
  renderer.reset(attractSim.seed);
}
function updateAttract(dt) {
  if (!attractSim || attractSim.state === 'ended') {
    if (!attractEndsAt) attractEndsAt = performance.now() + 1500;
    if (performance.now() >= attractEndsAt) newAttractSim();
  } else {
    attractAcc += dt;
    let steps = 0;
    while (attractAcc >= STEP && steps < 5 && attractSim.state === 'playing') {
      attractAcc -= STEP; steps++;
      attractSim.update(STEP);
      const ev = attractSim.drainEvents();
      if (ev.length) renderer.handleEvents(ev, null, null);
    }
    if (attractSim.state === 'ended') { attractEndsAt = performance.now() + 1500; attractAcc = 0; }
  }
  renderer.stepFx(dt);
  renderer.render(attractSim, { attract: true }, dt);
}

/* -------------------------------------------------------------- HUD helpers */
const hudCache = {};
const chipEls = {};
const POWER_ICONS = {
  overdrive: 'M13 2L4 14h6l-1 8 9-12h-6z',
  aegis: 'M12 2L4 5v6c0 5.25 3.4 9.74 8 11 4.6-1.26 8-5.75 8-11V5l-8-3z',
  magnet: 'M5 3h4v8a3 3 0 006 0V3h4v8a7 7 0 01-14 0z',
};
const feedItems = [];

function resetHudCache() {
  for (const k of Object.keys(hudCache)) delete hudCache[k];
  for (const k of Object.keys(chipEls)) delete chipEls[k];
  R.powerChips.innerHTML = '';
  R.killFeed.innerHTML = '';
  feedItems.length = 0;
  R.eventBanner.className = 'event-banner hidden';
  R.spectate.classList.add('hidden');
  R.lbList.innerHTML = '';
  R.mapBar.innerHTML = '';
  hudCache.lb = ''; hudCache.mapBar = ''; hudCache.lbKey = '';
  R.energyBar.classList.remove('mid', 'low', 'full');
  R.energyFill.style.width = '0%';
  R.hud.classList.remove('final-stretch');
  if (R.hudCapitalAlert) R.hudCapitalAlert.classList.add('hidden');
}

function addFeed(html, cls = '', ttl = 5200) {
  const el = document.createElement('div');
  el.className = 'feed-item' + (cls ? ' ' + cls : '');
  el.innerHTML = html;
  R.killFeed.appendChild(el);
  feedItems.push({ el, until: performance.now() + ttl });
  while (feedItems.length > 5) feedItems.shift().el.remove();
}
function pruneFeed(now) {
  while (feedItems.length && feedItems[0].until <= now) feedItems.shift().el.remove();
}

function rankPlayers(players) {
  const alive = [], dead = [];
  for (const p of players) (p.alive ? alive : dead).push(p);
  alive.sort((a, b) => ((b.cells || 0) - (a.cells || 0)) || ((b.energy || 0) - (a.energy || 0)));
  dead.sort((a, b) => (a.place || 999) - (b.place || 999));
  return alive.concat(dead);
}

function paintEvent(event) {
  const b = R.eventBanner;
  if (!event) {
    if (hudCache.evKey !== '') { hudCache.evKey = ''; b.className = 'event-banner hidden'; }
    return;
  }
  const key = event.type + '|' + event.phase;
  if (hudCache.evKey !== key) {
    hudCache.evKey = key;
    b.className = 'event-banner ' + (event.phase === 'warning' ? 'warning ' : '') + event.type;
    R.eventTag.textContent = t(event.phase === 'warning' ? 'eventWarn' : 'eventLive');
    R.eventTitle.textContent = t('event_' + event.type);
    R.eventDesc.textContent = t('eventDesc_' + event.type);
    void b.offsetWidth;
  }
  const span = event.phase === 'warning' ? (event.warn || 1) : (event.dur || 1);
  const pct = Math.round(clamp((event.t || 0) / span, 0, 1) * 100);
  if (hudCache.evPct !== pct) { hudCache.evPct = pct; R.eventProgress.style.width = pct + '%'; }
}

function paintChips(self) {
  const defs = [
    ['overdrive', self.overdrive || 0, POWERUPS.overdrive.duration],
    ['aegis', self.aegis || 0, POWERUPS.aegis.duration],
    ['magnet', self.magnet || 0, POWERUPS.magnet.duration],
  ].filter((d) => d[1] > 0.02);
  const key = defs.map((d) => d[0]).join(',');
  if (hudCache.chipKey !== key) {
    hudCache.chipKey = key;
    R.powerChips.innerHTML = '';
    for (const k of Object.keys(chipEls)) delete chipEls[k];
    for (const [k] of defs) {
      const el = document.createElement('div');
      el.className = 'power-chip';
      el.style.setProperty('--chip-color', POWERUPS[k].color);
      el.innerHTML = `<svg viewBox="0 0 24 24"><path d="${POWER_ICONS[k]}"/></svg>` +
        `<span>${esc(t('power_' + k))}</span><b></b><i></i>`;
      R.powerChips.appendChild(el);
      chipEls[k] = { b: el.querySelector('b'), i: el.querySelector('i') };
    }
  }
  for (const [k, left, dur] of defs) {
    const c = chipEls[k]; if (!c) continue;
    const sTxt = left.toFixed(1) + 's';
    if (c.lastB !== sTxt) { c.lastB = sTxt; c.b.textContent = sTxt; }
    c.i.style.width = (clamp(left / dur, 0, 1) * 100).toFixed(0) + '%';
  }
}

/* Single-slot HUD notices: one at a time, per-kind cooldowns, never a wall of text. */
const notice = { queue: [], current: null, timer: null, cooldown: {}, lastRank: 0, closeGapShown: false };
function resetRoundNotices() {
  clearTimeout(notice.timer); notice.timer = null;
  notice.queue.length = 0; notice.current = null; notice.cooldown = {};
  notice.lastRank = 0; notice.closeGapShown = false; notice.finalMinuteShown = false;
  if (R.hudNotice) { setHidden(R.hudNotice, true); R.hudNotice.innerHTML = ''; }
  if (R.hudRivalry) setHidden(R.hudRivalry, true);
}
function nextRoundNotice() {
  clearTimeout(notice.timer); notice.timer = null;
  const item = notice.queue.shift();
  if (!item || !R.hudNotice) {
    notice.current = null;
    if (R.hudNotice) setHidden(R.hudNotice, true);
    return;
  }
  notice.current = item;
  R.hudNotice.innerHTML = item.html;
  setHidden(R.hudNotice, false);
  R.hudNotice.classList.remove('pop'); void R.hudNotice.offsetWidth; R.hudNotice.classList.add('pop');
  notice.timer = setTimeout(() => { notice.current = null; nextRoundNotice(); }, item.ttl);
}
function showRoundNotice(kind, html, ttl = 2600, cooldownMs = 7000) {
  if (!R.hudNotice) return;
  const now = performance.now();
  if (notice.cooldown[kind] && now < notice.cooldown[kind]) return;
  notice.cooldown[kind] = now + cooldownMs;
  notice.queue.push({ html, ttl });
  if (notice.queue.length > 3) notice.queue.splice(0, notice.queue.length - 3);
  if (!notice.current) nextRoundNotice();
}
function flagTag(country, cls = '') {
  return `<img class="notice-flag${cls ? ' ' + cls : ''}" src="${flagPath(country)}" alt="" draggable="false">`;
}

function paintRivalryHud(self, ranked, gameTime) {
  if (!R.hudRivalry) return;
  const riv = self && self.alive ? self.rivalry : null;
  if (!riv) {
    if (hudCache.rivKey) { hudCache.rivKey = ''; hudCache.rivPct = -1; hudCache.rivProg = ''; hudCache.rivLeft = ''; }
    setHidden(R.hudRivalry, true); return;
  }
  const target = ranked.find((p) => String(p.id) === String(riv.targetId));
  const countryId = riv.targetCountry || (target && target.country) || 'sy';
  const cname = countryName(countryId, lang);
  const key = countryId + '|' + riv.targetCells;
  if (hudCache.rivKey !== key) {
    hudCache.rivKey = key;
    R.hudRivalryFlag.src = flagPath(countryId);
    R.hudRivalryFlag.alt = cname;
    R.hudRivalryTitle.textContent = t('rivalryTitle', { n: riv.targetCells, country: cname });
  }
  const prog = clamp(Number(riv.progress) || 0, 0, riv.targetCells || 1);
  const pct = Math.round((prog / Math.max(1, riv.targetCells)) * 100);
  if (hudCache.rivPct !== pct) { hudCache.rivPct = pct; R.hudRivalryFill.style.width = pct + '%'; }
  const pTxt = `${Math.floor(prog)} / ${riv.targetCells}`;
  if (hudCache.rivProg !== pTxt) { hudCache.rivProg = pTxt; R.hudRivalryText.textContent = pTxt; }
  const left = Math.max(0, Math.ceil((riv.expiresAt || 0) - (gameTime || 0)));
  const lTxt = left + 's';
  if (hudCache.rivLeft !== lTxt) {
    hudCache.rivLeft = lTxt;
    R.hudRivalryTimer.textContent = lTxt;
    R.hudRivalry.classList.toggle('urgent', left <= 8);
  }
  setHidden(R.hudRivalry, false);
}

/* One HUD painter for both solo and multiplayer scenes. */
function paintHud(s) {
  const self = s.self;
  if (!self) {
    setHidden(R.spectate, !(mode === 'mp' && mp.inGame && !mp.ended));
    return;
  }
  const en = Math.max(0, self.energy || 0);
  const ratio = clamp(en / TUNING.MAX_ENERGY, 0, 1);
  R.energyFill.style.width = (ratio * 100).toFixed(1) + '%';
  const enTxt = String(Math.round(en));
  if (hudCache.enTxt !== enTxt) { hudCache.enTxt = enTxt; R.energyText.textContent = enTxt; }
  const enCls = en >= TUNING.MAX_ENERGY - 0.5 ? 'full' : ratio < 0.28 ? 'low' : ratio < 0.55 ? 'mid' : '';
  if (hudCache.enCls !== enCls) {
    hudCache.enCls = enCls;
    R.energyBar.classList.remove('mid', 'low', 'full');
    if (enCls) R.energyBar.classList.add(enCls);
  }
  if (hudCache.selfCountry !== self.country) {
    hudCache.selfCountry = self.country;
    R.hudFlag.src = flagPath(self.country);
    R.hudFlag.alt = countryName(self.country, lang);
  }
  const selfName = String(self.name || '');
  if (hudCache.selfName !== selfName) { hudCache.selfName = selfName; R.hudName.textContent = selfName; }
  const selfCountryLabel = countryName(self.country, lang);
  if (hudCache.selfCountryLabel !== selfCountryLabel) {
    hudCache.selfCountryLabel = selfCountryLabel;
    if (R.hudCountry) R.hudCountry.textContent = selfCountryLabel;
  }

  const ranked = s.ranked;
  let rank = 0;
  for (let i = 0; i < ranked.length; i++) {
    if (String(ranked[i].id) === String(self.id)) { rank = i + 1; break; }
  }
  if (hudCache.rank !== rank) { hudCache.rank = rank; R.hudRank.textContent = '#' + (rank || '-'); }
  // Shares are measured against all claimed land held by living flags.
  let totalCells = 0;
  for (const p of ranked) if (p.alive) totalCells += p.cells || 0;
  const kills = t('hudLandShort', { n: self.cells || 0, p: self.alive ? fmtShare(self.cells || 0, totalCells) : '—' });
  if (hudCache.kills !== kills) { hudCache.kills = kills; R.hudKills.textContent = kills; }

  // Live gap to the next higher flag + restrained national notices on real rank changes.
  let gapTxt = '';
  if (self.alive && rank > 0) {
    const prevRank = notice.lastRank;
    if (prevRank && rank < prevRank) {
      const myCountry = countryName(self.country, lang);
      if (rank === 1) {
        showRoundNotice('leader', `${flagTag(self.country)}<span>${esc(t('noticeLeader', { country: myCountry }))}</span>`, 3000, 12000);
      } else if (rank <= 3 && ranked[rank - 2]) {
        const above = ranked[rank - 2];
        showRoundNotice('podium', `${flagTag(self.country)}<span>${esc(t('noticeOvertook', { country: myCountry, name: above.name, other: countryName(above.country, lang) }))}</span>`, 2600, 9000);
      }
    }
    notice.lastRank = rank;
    const above = rank > 1 ? ranked[rank - 2] : null;
    if (above) {
      const diff = Math.max(1, (above.cells || 0) - (self.cells || 0) + 1);
      if (rank === 2 && diff <= 150) {
        gapTxt = t('hudCloseGap', { n: diff });
        if (!notice.closeGapShown) {
          notice.closeGapShown = true;
          showRoundNotice('closegap', `${flagTag(self.country)}<span>${esc(gapTxt)}</span>`, 3000, 15000);
        }
      } else {
        gapTxt = t('hudNeedCells', { n: diff, rank: rank - 1 });
      }
    } else {
      gapTxt = t('hudLeading');
    }
  }
  // Long play: replace the generic rank gap with live progress toward the 80% domination goal.
  if (s.longPlay && self.alive) {
    const goal = Math.round((s.dominationShare || 0.8) * 100);
    const myShare = totalCells > 0 ? Math.round(((self.cells || 0) / totalCells) * 100) : 0;
    if (rank === 1) {
      gapTxt = t('hudDominationLead', { p: myShare, goal });
    } else {
      const lead = ranked.find((p) => p.alive && p.cells > 0);
      const topShare = lead && totalCells > 0 ? Math.round(((lead.cells || 0) / totalCells) * 100) : 0;
      gapTxt = t('hudDominationChase', { p: myShare, top: topShare, goal });
    }
  }
  if (hudCache.gap !== gapTxt) { hudCache.gap = gapTxt; if (R.hudGap) R.hudGap.textContent = gapTxt; }

  let extra = '';
  if (self.alive && Math.hypot(self.x, self.y) > (s.radius || 0) + 2) extra = t('hudOutside');
  else if (self.alive && s.drawing) extra = t('hudDrawing');
  else if (self.overdrive > 0) extra = t('power_overdrive') + ' ' + self.overdrive.toFixed(1) + 's';
  else if (self.aegis > 0) extra = t('power_aegis') + ' ' + self.aegis.toFixed(1) + 's';
  if (hudCache.extra !== extra) { hudCache.extra = extra; R.hudExtra.textContent = extra; }
  // Persistent capital-siege chip stays visible the whole time a rival threatens the capital.
  const capAlert = !!(self.alive && s.capitalThreat);
  if (R.hudCapitalAlert && hudCache.capAlert !== capAlert) {
    hudCache.capAlert = capAlert;
    R.hudCapitalAlert.classList.toggle('hidden', !capAlert);
  }
  if (capAlert) {
    showRoundNotice('capthreat', `${flagTag(self.country)}<span>${esc(t('hudCapitalThreat'))}</span>`, 2600, 9000);
  }

  // Long play has no countdown: show elapsed match time; normal rounds keep the remaining time.
  const tm = s.longPlay ? fmtTime(s.time) : fmtTime(s.timeLeft);
  if (hudCache.time !== tm) { hudCache.time = tm; R.hudTime.textContent = tm; }
  const aliveTxt = t('hudAliveShort', { n: s.alive });
  if (hudCache.alive !== aliveTxt) { hudCache.alive = aliveTxt; R.hudAlive.textContent = aliveTxt; }
  const finalStretch = !s.longPlay && s.timeLeft <= 60 && s.timeLeft > 0 && self.alive;
  if (hudCache.finalStretch !== finalStretch) {
    hudCache.finalStretch = finalStretch;
    R.hud.classList.toggle('final-stretch', finalStretch);
    if (finalStretch && !notice.finalMinuteShown) {
      notice.finalMinuteShown = true;
      showRoundNotice('finalminute', `<span>${esc(t('noticeFinalMinute'))}</span>`, 3200, 999999);
    }
  }

  let lb = '';
  const top = ranked.filter((p) => p.alive).slice(0, 5);
  for (let i = 0; i < top.length; i++) {
    const p = top[i];
    const me = String(p.id) === String(self.id);
    const crown = i === 0 ? `<svg class="lb-crown" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7l4.5 4L12 4l4.5 7L21 7l-2 11H5L3 7z"/></svg>` : '';
    lb += `<li class="lb-row${me ? ' me' : ''}${p.alive ? '' : ' dead'}"><span class="lb-rank">${crown}${i + 1}</span>` +
      `<img src="${flagPath(p.country)}" alt="" draggable="false"><span class="lb-name" title="${esc(p.name)}">${esc(countryName(p.country, lang))}<small>${esc(p.name)}</small></span>` +
      `<span class="lb-energy" title="${esc(t('landLabel'))}">${p.alive ? fmtShare(p.cells || 0, totalCells) : '—'}</span></li>`;
  }
  if (hudCache.lb !== lb) { hudCache.lb = lb; R.lbList.innerHTML = lb; }

  // Rivalry challenge card appears only while a challenge is active.
  paintRivalryHud(self, ranked, s.time || 0);

  // Land ownership bar: each flag's share of all claimed land.
  let barKey = '';
  const segs = [];
  for (const p of ranked) {
    if (!p.alive || !(p.cells > 0)) continue;
    segs.push(p);
    if (segs.length >= 8) break;
  }
  for (const p of segs) barKey += (p.country || '') + ':' + (p.cells || 0) + '|';
  barKey += totalCells;
  if (R.mapBar && hudCache.mapBar !== barKey) {
    hudCache.mapBar = barKey;
    let html = '';
    for (const p of segs) {
      const w = totalCells ? clamp(((p.cells || 0) / totalCells) * 100, 0.4, 100) : 0;
      const me = String(p.id) === String(self.id);
      html += `<i class="${me ? 'me' : ''}" style="width:${w.toFixed(2)}%;background:${countryColor(p.country)}"></i>`;
    }
    R.mapBar.innerHTML = html;
    R.mapBar.title = t('mapBarTitle');
  }

  if (s.twistId && hudCache.twist !== s.twistId) { hudCache.twist = s.twistId; setTwistPill(s.twistId); }
  paintEvent(s.event);
  paintChips(self);
  if (R.spectate) {
    const specOn = mode === 'mp' && mp.inGame && !mp.ended && !self.alive;
    setHidden(R.spectate, !specOn);
    const specTxt = (mp.longPlay || s.longPlay) ? t('spectatingRespawn') : t('spectating');
    if (hudCache.specTxt !== specTxt) { hudCache.specTxt = specTxt; R.spectate.textContent = specTxt; }
  }
  pruneFeed(performance.now());
}

/* -------------------------------------------------------- gameplay events */
function decorateEvents(events) {
  for (const e of events) {
    if (e.type === 'block') e._blockText = t('toastBlocked');
    else if (e.type === 'power') e._powerName = t('power_' + e.power);
    else if (e.type === 'shield') e._shieldText = t('toastShield');
    else if (e.type === 'claim') {
      if (e.stolen > 0) e._stolenText = t('toastStolen', { n: e.stolen });
      if (e.cells >= 420) e._hugeText = t('toastHugeClaim');
    }
    else if (e.type === 'rivalry') {
      if (e.action === 'done') e._rivalryDoneText = t('rivalryDoneShort');
      else if (e.action === 'start') e._rivalryStartText = t('rivalryStartShort');
    }
    else if (e.type === 'cut') {
      e._cutByText = e.killed ? t('toastKill') : t('toastCut');
      e._cutText = e.killed
        ? (e.cause === 'self_cut' ? t('toastSelfCut') : t('toastKilled'))
        : e.cause === 'energy' ? t('toastEnergyCut') : t('toastCutYou', { n: e.energy });
    }
  }
}

/* Shared between solo (localId 'me') and multiplayer (localId = server client id). */
function handleGameEvents(events, localId, getPlayer, getPos) {
  for (const e of events) {
    const mine = e.id != null && String(e.id) === String(localId);
    const byMe = e.by != null && String(e.by) === String(localId);
    const victimMe = e.victim != null && String(e.victim) === String(localId);
    switch (e.type) {
      case 'respawn': {
        // Long-play rooms bring eliminated flags back into the same ongoing round.
        if (mine) {
          if (renderer) renderer.cam.snap = true;
          showRoundNotice('respawn', `<span>${esc(t('noticeRespawn'))}</span>`, 2200, 2500);
          sfx.play('shield');
        }
        break;
      }
      case 'orb': if (mine) sfx.play('orb', { combo: e.combo }); break;
      case 'gold': if (mine) sfx.play('gold'); break;
      case 'dash': if (mine) sfx.play('dash'); break;
      case 'shield': if (mine) sfx.play('shield'); break;
      case 'block': if (mine || byMe) sfx.play('block'); break;
      case 'claim': {
        if (!mine) break;
        // Claim pitch/combo scales with area; large claims add a fuller flourish in the synth.
        sfx.play('claim', {
          combo: Math.min(8, 1 + Math.floor((e.cells || 0) / 8)),
          big: (e.cells || 0) >= 160,
          huge: (e.cells || 0) >= 420,
        });
        if ((e.cells || 0) >= 420) {
          showRoundNotice('hugeclaim', `<span>${esc(t('noticeHugeClaim', { n: e.cells }))}</span>`, 2600, 9000);
        }
        const tv = e.topVictim;
        if (tv && tv.country) {
          const other = countryName(tv.country, lang);
          if (tv.reclaimed && tv.cells >= 1) {
            showRoundNotice('reclaim', `${flagTag(tv.country)}<span>${esc(t('noticeReclaimed', { country: other }))}</span>`, 2600, 6500);
          } else if (tv.cells >= 40) {
            showRoundNotice('steal', `${flagTag(tv.country)}<span>${esc(t('noticeSteal', { n: tv.cells, country: other }))}</span>`, 2600, 6500);
          }
        }
        break;
      }
      case 'cut': {
        if (byMe && !mine) {
          sfx.play('cut');
          const victim = getPlayer(e.id);
          if (victim) {
            addFeed(`${flagTag(victim.country)} ${esc(t('feedCutSelf', { name: victim.name, country: countryName(victim.country, lang) }))}`, 'self');
            showRoundNotice('cutkill', `${flagTag(victim.country)}<span>${esc(t('noticeCut', { name: victim.name, country: countryName(victim.country, lang) }))}</span>`, 2600, 1500);
          }
        } else if (mine) {
          sfx.play('hurt');
          if (e.cause === 'self_cut') addFeed(esc(t('feedSelfCut')), 'bad');
          else addFeed(esc(e.cause === 'energy' ? t('feedCutEnergy') : t('feedCutYou')), 'bad');
        }
        break;
      }
      case 'collapse': {
        const victimCountry = e.country || 'sy';
        if (e.cause === 'supply') {
          if (byMe) {
            showRoundNotice('collapseBig', `<span>${esc(t('noticeCollapse', { n: e.cells || 0 }))}</span>`, 2600, 2800);
          } else if (mine) {
            showRoundNotice('collapseOwn', `<span>${esc(t('noticeCollapseOwn', { n: e.cells || 0 }))}</span>`, 3200, 2200);
            addFeed(esc(t('feedCollapseOwn', { n: e.cells || 0 })), 'bad');
          } else if ((e.cells || 0) >= 500) {
            addFeed(`${flagTag(victimCountry)} ${esc(t('feedCollapseOther', { name: e.name || '?', country: countryName(victimCountry, lang), n: e.cells || 0 }))}`, '');
          }
        } else if (mine) {
          showRoundNotice('collapseOwn', `<span>${esc(t('noticeCollapseOwn', { n: e.cells || 0 }))}</span>`, 3000, 5000);
          addFeed(esc(t('feedCollapseOwn', { n: e.cells || 0 })), 'bad');
        } else if ((e.cells || 0) >= 500) {
          addFeed(`${flagTag(victimCountry)} ${esc(t('feedCollapseOther', { name: e.name || '?', country: countryName(victimCountry, lang), n: e.cells || 0 }))}`, '');
        }
        break;
      }
      case 'supplyCut': {
        const victimCountry = e.country || 'sy';
        const victimCountryName = countryName(victimCountry, lang);
        if (byMe) {
          showRoundNotice('supplycut', `${flagTag(victimCountry)}<span>${esc(t('noticeSupplyCut', { country: victimCountryName }))}</span>`, 2800, 3000);
          addFeed(`${flagTag(victimCountry)} ${esc(t('feedSupplyCut', { name: e.name || '?', country: victimCountryName }))}`, 'self');
        }
        break;
      }
      case 'capitalCaptured': {
        const atkCountry = e.byCountry || 'sy';
        const vicCountry = e.country || 'sy';
        const atkName = e.byName || '?';
        const vicName = e.name || '?';
        const atkCName = countryName(atkCountry, lang);
        const vicCName = countryName(vicCountry, lang);
        if (e.by) {
          showRoundNotice('capitaldown', `${flagTag(atkCountry)}<span>${esc(t('noticeCapitalDown', { attacker: atkCName, victim: vicCName }))}</span>`, 3400, 1200);
          addFeed(`${flagTag(vicCountry)} ${esc(t('feedCapitalDown', { attacker: atkName, byCountry: atkCName, victim: vicName, country: vicCName }))}`, byMe ? 'self' : '');
        }
        break;
      }
      case 'capitalDefended': {
        if (mine && e.by) showRoundNotice('capdefend', `<span>${esc(t('noticeCapitalDefended'))}</span>`, 2200, 9000);
        break;
      }
      case 'eliminate': {
        if (e.cause === 'capital_captured') break; // capitalCaptured owns the notice/feed for this fall
        const victimName = String(e.name || '?');
        if (e.cause === 'self_cut') {
          if (mine) { addFeed(esc(t('feedSelfCut')), 'bad'); sfx.play('hurt'); }
          else addFeed(esc(t('botSelfCut', { name: victimName })), '');
          break;
        }
        if (e.cause === 'zone' || e.cause === 'storm') {
          if (mine) { addFeed(esc(t('stormTookYou')), 'bad'); sfx.play('hurt'); }
          else addFeed(esc(t('stormTook', { name: victimName })), '');
          break;
        }
        if (e.cause === 'cut') {
          // Cutting kills are announced by the 'cut' event for the two parties; inform everyone else.
          if (byMe) sfx.play('eliminate');
          else if (!mine) {
            const attacker = e.by != null ? getPlayer(e.by) : null;
            if (attacker) addFeed(esc(t('killFeedCut', { a: attacker.name, b: victimName })), '');
            else addFeed(esc(t('botEliminated', { name: victimName })), '');
          }
          break;
        }
        if (byMe && !mine) {
          addFeed(`${flagTag(e.country || 'sy')} ${esc(t('killFeedSelf', { name: victimName }))}`, 'self');
          sfx.play('eliminate');
          if (e.leaderKill) showRoundNotice('leaderkill', `${flagTag(e.country || profile.country)}<span>${esc(t('noticeLeaderKill', { name: victimName }))}</span>`, 3000, 10000);
        } else if (mine) {
          addFeed(esc(t('botEliminated', { name: victimName })), 'bad');
        } else {
          const attacker = e.by != null ? getPlayer(e.by) : null;
          if (attacker) addFeed(esc(t('killFeedOther', { a: attacker.name, b: victimName })), '');
          else addFeed(esc(t('botEliminated', { name: victimName })), '');
        }
        break;
      }
      case 'rivalry': {
        if (e.action === 'start' && mine) {
          const tc = e.targetCountry || 'sy';
          showRoundNotice('rivalryStart', `${flagTag(tc)}<span>${esc(t('rivalryStartNotice', { country: countryName(tc, lang), n: e.stolen }))}</span>`, 3400, 800);
          sfx.play('rivalry');
        } else if (e.action === 'done' && mine) {
          showRoundNotice('rivalryDone', `${flagTag(e.country || profile.country)}<span>${esc(t('rivalryDoneNotice'))}</span>`, 3200, 800);
          sfx.play('rivalryDone');
        } else if (mine && (e.action === 'expired' || e.action === 'targetGone' || e.action === 'failed')) {
          showRoundNotice('rivalryEnd', `<span>${esc(t('rivalryEnded'))}</span>`, 2200, 4000);
        }
        break;
      }
      case 'power': if (mine) sfx.play('power'); break;
      case 'meteor': {
        const p = getPos();
        if (p && Math.hypot(e.x - p.x, e.y - p.y) < 620) sfx.play('meteorHit');
        break;
      }
      case 'meteorHit': {
        if (mine) sfx.play('hurt');
        else {
          const p = getPos();
          if (p && Math.hypot(e.x - p.x, e.y - p.y) < 150) sfx.play('meteorWarn');
        }
        break;
      }
      case 'meteorBlock': if (mine) sfx.play('shieldBreak'); break;
      case 'eventWarn': sfx.play('eventWarn'); break;
      case 'eventStart': sfx.play('eventStart'); break;
      default: break;
    }
  }
}

/* ------------------------------------------------------------ input state */
const keys = new Set();
const mouse = { x: 0, y: 0, active: false };
const joy = { active: false, id: null, x: 0, y: 0 };
const swipe = { active: false, id: null, x: 0, y: 0, moved: false };
const aim = {
  lastX: 0, lastY: 0, has: false, selfX: 0, selfY: 0,
  pendingX: 0, pendingY: 0, pendingAt: 0, hasPending: false,
};
let dashQueued = false;
let shieldQueued = false;
let dangerSfxAt = 0;
const MOVE_CODES = { KeyW: 1, KeyA: 1, KeyS: 1, KeyD: 1, ArrowUp: 1, ArrowDown: 1, ArrowLeft: 1, ArrowRight: 1 };
// Mouse steering feel: a 24px deadzone around the character prevents accidental side turns, and only
// sharp backward reversals (>~130 degrees) wait a brief 85ms confirmation; normal turns stay instant.
const MOUSE_DEADZONE = 24;
const REVERSE_CONFIRM_MS = 85;
const REVERSE_DOT = Math.cos((130 * Math.PI) / 180);

function clearPendingSteer() {
  aim.hasPending = false; aim.pendingX = 0; aim.pendingY = 0; aim.pendingAt = 0;
}
function resetMoveIntent() {
  aim.lastX = 0; aim.lastY = 0; aim.has = false;
  clearPendingSteer();
}
function applyMoveDir(x, y) {
  const m = Math.hypot(x, y);
  if (m > 0.001) {
    aim.lastX = x / m; aim.lastY = y / m; aim.has = true;
    clearPendingSteer();
  }
}
// Immediate steering paths (keyboard, joystick, touch swipe).
function setMoveDir(x, y) { applyMoveDir(x, y); }
// Mouse steering: normal turns apply immediately; a sharp reversal is remembered and only commits
// if the pointer keeps pointing backward for the short confirmation window.
function requestMouseDir(x, y) {
  const m = Math.hypot(x, y);
  if (m <= 0.001) return;
  const nx = x / m, ny = y / m;
  if (!aim.has || (nx * aim.lastX + ny * aim.lastY) >= REVERSE_DOT) {
    applyMoveDir(nx, ny);
    return;
  }
  if (!aim.hasPending) { aim.hasPending = true; aim.pendingAt = performance.now(); }
  aim.pendingX = nx; aim.pendingY = ny;
}
function pollPendingSteer(now = performance.now()) {
  if (!aim.hasPending) return;
  if (now - aim.pendingAt < REVERSE_CONFIRM_MS) return;
  applyMoveDir(aim.pendingX, aim.pendingY);
}
function isUiTarget(e) {
  const t = e && e.target;
  return !!(t && t.closest && t.closest('button, a, input, select, textarea, .overlay, .modal-card, .menu-screen, .leaderboard, .minimap-wrap, .touch-controls, .power-chips, .kill-feed'));
}

function canControl() {
  if (paused) return false;
  if (mode === 'solo') return !!(sim && sim.state === 'playing');
  if (mode === 'mp') return !!(mp.inGame && !mp.ended);
  return false;
}

function getMoveVector(selfScreen) {
  // Direction-only control: once the player starts moving, the last direction is kept when
  // keys/joystick are released or the mouse stops (constant speed, independent of cursor distance).
  pollPendingSteer();
  if (joy.active && (Math.abs(joy.x) > 0.12 || Math.abs(joy.y) > 0.12)) {
    setMoveDir(joy.x, joy.y);
    return { x: aim.lastX, y: aim.lastY };
  }
  let kx = 0, ky = 0;
  if (keys.has('KeyA') || keys.has('ArrowLeft')) kx -= 1;
  if (keys.has('KeyD') || keys.has('ArrowRight')) kx += 1;
  if (keys.has('KeyW') || keys.has('ArrowUp')) ky -= 1;
  if (keys.has('KeyS') || keys.has('ArrowDown')) ky += 1;
  if (kx || ky) {
    setMoveDir(kx, ky);
    return { x: aim.lastX, y: aim.lastY };
  }
  if (aim.has) return { x: aim.lastX, y: aim.lastY };
  return { x: 0, y: 0 };
}

function worldToScreen(x, y) {
  const c = renderer.cam;
  return { x: (x - c.x) * c.zoom + renderer.W / 2, y: (y - c.y) * c.zoom + renderer.H / 2 };
}

function resetJoystick() {
  joy.active = false; joy.id = null; joy.x = 0; joy.y = 0;
  if (R.joystickKnob) R.joystickKnob.style.transform = '';
}
function clearInputs() {
  keys.clear();
  resetJoystick();
  mouse.active = false;
  swipe.active = false; swipe.id = null; swipe.moved = false;
  clearPendingSteer();
  dashQueued = false; shieldQueued = false;
}

/* -------------------------------------------------------------- pause menu */
function isInGame() { return mode === 'solo' || (mode === 'mp' && mp.inGame); }

function openPause() {
  if (paused) return;
  if (mode === 'solo') { if (!sim || sim.state !== 'playing') return; }
  else if (mode === 'mp') { if (!mp.inGame || mp.ended) return; }
  else return;
  paused = true;
  clearInputs();
  if (mode === 'solo') soloAcc = 0;
  refreshPauseTexts();
  updateSoundUi();
  setText(R.pauseLangState, lang === 'ar' ? 'AR' : 'EN');
  setHidden(R.screenPause, false);
  setHidden(R.touchControls, true);
  sfx.play('back');
}
function resumeFromPause() {
  if (!paused) return;
  paused = false;
  setHidden(R.screenPause, true);
  if (isInGame()) setHidden(R.touchControls, !IS_TOUCH);
  if (mode === 'mp') mp.inputAcc = 1;
  sfx.play('ui');
}
function togglePause() { if (paused) resumeFromPause(); else openPause(); }

/* --------------------------------------------------------------- solo play */
let sim = null;
let soloAcc = 0;
let lastTickSec = -1;
let soloResultRecorded = false;

function setAppScreen(s) { R.app.dataset.screen = s; }
function hideAllOverlays() {
  setHidden(R.modalHowto, true);
  setHidden(R.modalShop, true);
  setHidden(R.screenPause, true);
  setHidden(R.screenResult, true);
  setHidden(R.screenMp, true);
  if (R.screenCup) setHidden(R.screenCup, true);
}
function showHint() {
  setHidden(R.hudHint, false);
  R.hudHint.classList.remove('fade');
  updateHintText();
  clearTimeout(showHint._timer);
  showHint._timer = setTimeout(() => R.hudHint.classList.add('fade'), 7000);
}

function startSolo() {
  const seed = (Math.random() * 0xffffffff) >>> 0;
  const botCount = 14 + Math.floor(Math.random() * 8); // 15–22 flags in the huge arena
  sim = new Sim({
    seed, human: { id: 'me', name: displayName(), country: profile.country },
    botCount, difficulty: profile.difficulty, endOnHumanDeath: true,
  });
  sim.selfId = 'me';
  soloAcc = 0; lastTickSec = -1; paused = false; soloResultRecorded = false;
  resetMoveIntent();
  resetRoundNotices();
  clearInputs();
  hideResult();
  hideAllOverlays();
  mode = 'solo';
  renderer.reset(seed, true);
  setAppScreen('game');
  setHidden(R.menu, true);
  setHidden(R.hud, false);
  setHidden(R.touchControls, !IS_TOUCH);
  setHidden(R.spectate, true);
  resetHudCache();
  setTwistPill(sim.twistId);
  showHint();
  sfx.play('start');
}

function updateSolo(dt) {
  if (!sim || sim.state !== 'playing' || paused) return;
  soloAcc += dt;
  let steps = 0;
  while (soloAcc >= STEP && steps < 5 && sim.state === 'playing') {
    soloAcc -= STEP; steps++;
    const meP = sim.getPlayer('me');
    let scr = null;
    if (meP) { scr = worldToScreen(meP.x, meP.y); aim.selfX = scr.x; aim.selfY = scr.y; }
    const v = getMoveVector(scr);
    sim.setInput('me', v.x, v.y, dashQueued, shieldQueued);
    dashQueued = false; shieldQueued = false;
    sim.update(STEP);
    const ev = sim.drainEvents();
    if (ev.length) {
      decorateEvents(ev);
      renderer.handleEvents(ev, 'me', sfx);
      handleGameEvents(ev, 'me', (id) => sim.getPlayer(id), () => sim.getPlayer('me'));
    }
    if (sim.state === 'ended') { soloAcc = 0; onSoloEnded(); break; }
  }
  if (sim && sim.state === 'playing') {
    const sec = Math.ceil(Math.max(0, TUNING.END_TIME - sim.time));
    if (sec <= 10 && sec > 0 && sec !== lastTickSec) { lastTickSec = sec; sfx.play('tick'); }
  }
}

function paintSoloHud() {
  if (!sim) return;
  const self = sim.getPlayer('me');
  const ranked = sim.getRankings();
  paintHud({
    self, ranked, alive: sim.aliveCount,
    timeLeft: Math.max(0, TUNING.END_TIME - sim.time), time: sim.time,
    twistId: sim.twistId, event: sim.event, radius: sim.radius,
    mapCells: sim.mapCells, drawing: !!(self && self.trail && self.trail.length > 0),
    capitalThreat: renderer ? renderer.capitalThreat : null,
  });
}

function onSoloEnded() {
  if (soloResultRecorded) return;
  const self = sim.getPlayer('me');
  const ranked = sim.getRankings();
  const winner = sim.getPlayer(sim.winnerId) || ranked[0] || self;
  let idx = -1;
  for (let i = 0; i < ranked.length; i++) if (String(ranked[i].id) === 'me') { idx = i; break; }
  const place = (self && self.place) || idx + 1 || 1;
  const total = sim.players.length;
  soloResultRecorded = true;
  const result = {
    mode: 'solo', place, total, reason: sim.endReason || 'time',
    winnerId: sim.winnerId != null ? String(sim.winnerId) : null,
    winnerName: winner ? winner.name : '—', winnerCountry: winner ? winner.country : profile.country,
    twistId: sim.twistId, self, roomWins: null, mapCells: sim.mapCells,
    allPlayers: sim.players.map((p) => ({ idx: p.idx, id: p.id, name: p.name, country: p.country, place: p.place || 0 })),
  };
  result.recordInfo = recordRoundResult(result);
  result.newBest = result.recordInfo.newBestLand;
  sfx.play(place === 1 ? 'win' : 'lose');
  showResult(result);
}

/* Save one completed round into the selected country's own record (called once per round). */
function recordRoundResult(d) {
  const self = d.self || {};
  const countryId = COUNTRY_MAP[self.country] ? self.country : profile.country;
  const rec = ensureCountryRecord(countryId);
  const prev = { matches: rec.matches, wins: rec.wins, best: rec.best, bestLand: rec.bestLand, bestShare: rec.bestShare };
  const peak = Math.max(0, Math.round(Math.max(Number(self.maxCells) || 0, Number(self.cells) || 0)));
  const share = clamp(Number(self.maxShare) || 0, 0, 1);
  const place = Math.max(0, Math.floor(Number(d.place) || 0));
  const won = place === 1;
  const medalsEarned = roundMedals(won, self);
  const first = prev.matches === 0;
  const newBestLand = peak > prev.bestLand;
  const newBestShare = share > prev.bestShare;
  const newBestPlace = place > 0 && (prev.best === 0 || place < prev.best);
  // Coin wallet reward: placement + land + claims + cuts + medals. Coins only buy cosmetic skins.
  let coinsEarned = 25;
  if (won) coinsEarned += 70;
  else if (place === 2) coinsEarned += 45;
  else if (place === 3) coinsEarned += 30;
  else if (place > 0 && place <= Math.max(3, Math.ceil((Number(d.total) || 10) / 2))) coinsEarned += 15;
  coinsEarned += Math.min(55, Math.floor(peak / 22));
  coinsEarned += Math.min(35, Math.floor((Number(self.cellsClaimed) || 0) / 70));
  coinsEarned += Math.min(20, Math.max(0, Math.floor(Number(self.cuts) || 0)) * 6);
  coinsEarned += Math.min(30, Math.max(0, Math.floor(Number(self.capitalsCaptured) || 0)) * 15 + Math.max(0, Math.floor(Number(self.supplyCuts) || 0)) * 8);
  coinsEarned += medalsEarned.length * 6;
  coinsEarned = Math.max(20, Math.round(coinsEarned));
  profile.coins = Math.max(0, Math.floor(Number(profile.coins) || 0)) + coinsEarned;
  rec.matches += 1;
  if (won) rec.wins += 1;
  if (place > 0 && (rec.best === 0 || place < rec.best)) rec.best = place;
  if (peak > rec.bestLand) rec.bestLand = peak;
  if (share > rec.bestShare) rec.bestShare = share;
  for (const key of medalsEarned) rec.medals[key] = (rec.medals[key] || 0) + 1;
  // New capital / supply-line stats merge into the existing country record without touching old data.
  const newStats = {
    capitalsCaptured: Math.max(0, Math.round(Number(self.capitalsCaptured) || 0)),
    supplyCuts: Math.max(0, Math.round(Number(self.supplyCuts) || 0)),
    collapsedCells: Math.max(0, Math.round(Number(self.collapsedCells) || 0)),
    biggestCollapse: Math.max(0, Math.round(Number(self.biggestCollapse) || 0)),
    capitalDefenses: Math.max(0, Math.round(Number(self.capitalDefenses) || 0)),
  };
  rec.capitalsCaptured = (rec.capitalsCaptured || 0) + newStats.capitalsCaptured;
  rec.supplyCuts = (rec.supplyCuts || 0) + newStats.supplyCuts;
  rec.collapsedCells = (rec.collapsedCells || 0) + newStats.collapsedCells;
  rec.biggestCollapse = Math.max(rec.biggestCollapse || 0, newStats.biggestCollapse);
  rec.capitalDefenses = (rec.capitalDefenses || 0) + newStats.capitalDefenses;
  // Keep the old aggregate stats in sync for backward compatibility with existing local saves.
  const gs = profile.stats;
  gs.bestLand = Math.max(Number(gs.bestLand) || 0, peak);
  gs.matches = (Number(gs.matches) || 0) + 1;
  if (won) gs.wins = (Number(gs.wins) || 0) + 1;
  if (place > 0 && (!gs.best || place < gs.best)) gs.best = place;
  gs.capitalsCaptured = (Number(gs.capitalsCaptured) || 0) + newStats.capitalsCaptured;
  gs.supplyCuts = (Number(gs.supplyCuts) || 0) + newStats.supplyCuts;
  gs.collapsedCells = (Number(gs.collapsedCells) || 0) + newStats.collapsedCells;
  gs.biggestCollapse = Math.max(Number(gs.biggestCollapse) || 0, newStats.biggestCollapse);
  gs.capitalDefenses = (Number(gs.capitalDefenses) || 0) + newStats.capitalDefenses;
  saveProfile();
  renderRecord();
  updateShopBalance();
  const notes = [];
  if (first) {
    notes.push({ key: 'recordFirst' });
  } else {
    if (newBestShare && prev.bestShare > 0) {
      const pair = fmtPctPair(prev.bestShare * 100, share * 100);
      notes.push({ key: 'recordShareImproved', from: pair[0], to: pair[1] });
    }
    if (newBestLand && prev.bestLand > 0) notes.push({ key: 'recordLandImproved', from: prev.bestLand, to: peak });
    if (newBestPlace && prev.best > 0) notes.push({ key: 'recordPlaceImproved', from: '#' + prev.best, to: '#' + place });
    if (won && prev.wins === 0) notes.push({ key: 'recordFirstWin' });
  }
  return {
    country: countryId, prev, peak, share, place, total: d.total || 0, won, first,
    medalsEarned, notes, newBestLand, newBestShare, newBestPlace, hasNew: notes.length > 0, coinsEarned,
  };
}

/* ----------------------------------------------------------------- results */
let resultCtx = null;

function paintResult(d) {
  const won = d.place === 1;
  const s = d.self || {};
  const card = R.screenResult.querySelector('.result-card');
  card.classList.toggle('lose', !won);
  R.resultBadge.className = 'result-badge ' + (won ? 'win' : 'lose');
  R.resultEyebrow.textContent = t('roundOver');
  const winnerCountryId = d.winnerCountry || 'sy';
  const winnerCountryName = countryName(winnerCountryId, lang);
  const eliminated = !won && !!s.eliminatedCause;
  const hasEliminator = eliminated && !!s.eliminatedBy;
  const allPlayers = d.allPlayers || [];
  const elimPlayer = hasEliminator ? allPlayers.find((p) => String(p.id) === String(s.eliminatedBy)) : null;
  const elimCountryId = hasEliminator ? (s.eliminatedByCountry || (elimPlayer && elimPlayer.country) || 'sy') : null;
  const elimName = hasEliminator ? (s.eliminatedByName || (elimPlayer && elimPlayer.name) || '?') : '';
  const elimCountryName = elimCountryId ? countryName(elimCountryId, lang) : '';
  const selfCountryId = COUNTRY_MAP[s.country] ? s.country : profile.country;
  let titleKey, sub;
  if (won) {
    titleKey = 'victory';
    sub = t('victoryCountry', { country: winnerCountryName });
  } else if (eliminated) {
    titleKey = 'eliminated';
    if (s.eliminatedCause === 'zone' || s.eliminatedCause === 'storm') sub = t('elimByStorm');
    else if (s.eliminatedCause === 'self_cut') sub = t('elimBySelfCut');
    else if (hasEliminator && s.eliminatedCause === 'capital_captured') sub = t('elimByCapital', { country: elimCountryName });
    else if (hasEliminator && s.eliminatedCause === 'cut') sub = t('elimByCut', { name: elimName, country: elimCountryName });
    else if (hasEliminator) sub = t('elimByAnnexed', { name: elimName, country: elimCountryName });
    else sub = t('eliminatedDesc');
  } else if (d.reason === 'domination') {
    titleKey = 'dominationTitle';
    sub = t('dominationSub', { name: d.winnerName });
  } else if (d.reason === 'time') {
    titleKey = 'timeUp';
    sub = t('winByTime', { name: d.winnerName });
  } else {
    titleKey = 'eliminated';
    sub = t('eliminatedDesc');
  }
  // Main result card: on elimination it features the eliminator (tag "Eliminated you") or the
  // player's own flag for storm/self_cut. The round leader is shown only as a secondary line.
  let mainCountryId, mainName, mainTag, mainSub, mainPlace;
  if (eliminated) {
    if (hasEliminator) {
      mainCountryId = elimCountryId; mainName = elimName;
      mainTag = s.eliminatedCause === 'capital_captured' ? t('capitalCaptorTag') : t('eliminatorTag');
      mainSub = elimCountryName;
      mainPlace = elimPlayer && elimPlayer.place ? elimPlayer.place : null;
    } else {
      mainCountryId = selfCountryId; mainName = s.name || displayName(); mainTag = t('selfElimTag');
      mainSub = countryName(selfCountryId, lang);
      mainPlace = d.place;
    }
  } else {
    mainCountryId = winnerCountryId; mainName = d.winnerName || '—'; mainTag = t('winnerTag');
    mainSub = `${t('winnerFlagLabel')}: ${winnerCountryName}`;
    mainPlace = 1;
  }
  R.resultTitle.textContent = t(titleKey);
  R.resultSub.textContent = sub;
  R.resultPlace.textContent = '#' + d.place;
  R.resultWinnerFlag.src = flagPath(mainCountryId);
  R.resultWinnerFlag.alt = countryName(mainCountryId, lang);
  R.resultWinnerFlag.title = countryName(mainCountryId, lang);
  R.resultWinnerFlag.style.borderColor = countryColor(mainCountryId);
  card.style.setProperty('--winner', countryColor(mainCountryId));
  R.resultWinnerName.textContent = mainName;
  if (R.resultWinnerTag) R.resultWinnerTag.textContent = mainTag;
  if (R.resultWinnerCountry) R.resultWinnerCountry.textContent = mainSub;
  R.resultOf.textContent = (mainPlace ? '#' + mainPlace : '—') + ' • ' + t('ofPlayers', { n: d.total });
  R.resultTwist.innerHTML = `<span>${esc(t('roundTwist'))}:</span> <b>${esc(t('twist_' + d.twistId))}</b>`;
  // Secondary line for early elimination: who actually led the round at the end.
  if (R.resultLeader) {
    let leaderHtml = '';
    if (eliminated && d.winnerName) {
      const leaderId = d.winnerId != null ? String(d.winnerId) : null;
      const sameAsMain = hasEliminator && leaderId && String(s.eliminatedBy) === leaderId;
      const sameAsSelf = !hasEliminator && leaderId && String(s.id) === leaderId;
      if (!sameAsMain && !sameAsSelf) {
        leaderHtml = `${flagTag(winnerCountryId)}<span>${esc(t('roundLeaderLabel'))}: <b>${esc(d.winnerName)}</b> · ${esc(winnerCountryName)}</span>`;
      }
    }
    R.resultLeader.innerHTML = leaderHtml;
    setHidden(R.resultLeader, !leaderHtml);
  }
  // Clear defeat explanation with the actual opponent (flag + name + country) or other cause.
  if (R.resultElim) {
    let elimHtml = '';
    if (!won && s.eliminatedCause) {
      const cause = s.eliminatedCause;
      if (cause === 'zone' || cause === 'storm') {
        elimHtml = `${flagTag(s.country || profile.country)}<span>${esc(t('elimByStorm'))}</span>`;
      } else if (cause === 'self_cut') {
        elimHtml = `${flagTag(s.country || profile.country)}<span>${esc(t('elimBySelfCut'))}</span>`;
      } else if (s.eliminatedBy) {
        const c = s.eliminatedByCountry || 'sy';
        const who = s.eliminatedByName || '?';
        const msg = cause === 'cut'
          ? t('elimByCut', { name: who, country: countryName(c, lang) })
          : cause === 'capital_captured'
            ? t('elimByCapital', { country: countryName(c, lang) })
            : t('elimByAnnexed', { name: who, country: countryName(c, lang) });
        elimHtml = `${flagTag(c)}<span>${esc(msg)}</span>`;
      } else {
        elimHtml = `<span>${esc(t('elimUnknown'))}</span>`;
      }
    }
    R.resultElim.innerHTML = elimHtml;
    setHidden(R.resultElim, !elimHtml);
  }
  const ri = d.recordInfo || null;
  const playerCountryId = ri ? ri.country : (COUNTRY_MAP[s.country] ? s.country : profile.country);
  const playerCountryName = countryName(playerCountryId, lang);
  const roundShare = ri ? ri.share : clamp(Number(s.maxShare) || 0, 0, 1);
  const roundPeak = ri ? ri.peak : Math.max(0, Math.round(Math.max(Number(s.maxCells) || 0, Number(s.cells) || 0)));
  const newLandBest = ri ? ri.newBestLand : !!d.newBest;
  const boxes = [
    { label: t('statMaxLand') + (newLandBest ? ' • ' + t('newBest') : ''), value: roundPeak, cls: 'gold' },
    { label: t('statShare'), value: fmtPct(roundShare * 100), cls: 'cyan' },
    { label: t('statClaimed'), value: s.cellsClaimed || 0, cls: '' },
    { label: t('statStolen'), value: s.cellsStolen || 0, cls: '' },
    { label: t('statCuts'), value: s.cuts || 0, cls: '' },
    { label: t('statCapitalsCaptured'), value: s.capitalsCaptured || 0, cls: 'gold' },
    { label: t('statSupplyCuts'), value: s.supplyCuts || 0, cls: 'cyan' },
    { label: t('statCollapsed'), value: s.collapsedCells || 0, cls: '' },
    { label: t('statTime'), value: fmtTime(s.aliveTime || 0), cls: 'green' },
  ];
  R.resultStats.innerHTML = boxes.map((b) =>
    `<div class="stat-box${b.cls ? ' ' + b.cls : ''}"><span>${esc(String(b.value))}</span><small>${esc(b.label)}</small></div>`
  ).join('');
  // Performance medals earned in this round (also persisted per country in recordRoundResult)
  if (R.resultMedals) {
    const shown = roundMedals(won, s).slice(0, 6).map((k) => MEDAL_BY_KEY[k]).filter(Boolean);
    R.resultMedals.innerHTML = shown.map((m) =>
      `<span class="medal-chip"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${m.icon}"/></svg>${esc(t('medal_' + m.key))}</span>`
    ).join('');
    R.resultMedals.title = t('medalsTitle');
    setHidden(R.resultMedals, shown.length === 0);
  }
  // Expandable extra round details (kept collapsed by default so the result stays clean).
  if (R.resultMoreGrid) {
    const byIdx = new Map((d.allPlayers || []).map((p) => [Number(p.idx), p]));
    const topOf = (obj) => {
      let best = null;
      for (const [k, v] of Object.entries(obj || {})) {
        const n = Number(v) || 0;
        if (n <= 0) continue;
        if (!best || n > best.cells) { const pl = byIdx.get(Number(k)); best = { country: pl ? pl.country : '', cells: n }; }
      }
      return best;
    };
    const stolenTop = topOf(s.stolenFrom);
    const lostTop = topOf(s.lostTo);
    const fmtTop = (e) => e && e.country ? `${countryName(e.country, lang)} · ${e.cells}` : '—';
    const extraItems = [
      { label: t('moreMostStolen'), value: fmtTop(stolenTop), flag: stolenTop && stolenTop.country },
      { label: t('moreMostLost'), value: fmtTop(lostTop), flag: lostTop && lostTop.country },
      { label: t('moreRivalryWins'), value: String(s.rivalryWins || 0) },
      { label: t('moreBiggestClaim'), value: String(Math.round(s.biggestClaim || 0)) },
      { label: t('moreKills'), value: String(s.kills || 0) },
      { label: t('moreLeaderKills'), value: String(s.leaderKills || 0) },
      { label: t('statCapitalsCaptured'), value: String(s.capitalsCaptured || 0) },
      { label: t('statSupplyCuts'), value: String(s.supplyCuts || 0) },
      { label: t('statCollapsed'), value: String(s.collapsedCells || 0) },
      { label: t('statBiggestCollapse'), value: String(s.biggestCollapse || 0) },
      { label: t('statCapitalDefenses'), value: String(s.capitalDefenses || 0) },
    ];
    R.resultMoreGrid.innerHTML = extraItems.map((it) =>
      `<div class="more-stat">${it.flag ? flagTag(it.flag) : ''}<div><span>${esc(it.label)}</span><b>${esc(String(it.value))}</b></div></div>`
    ).join('');
  }
  // World Cup contribution for this multiplayer round (points + country rank movement).
  if (R.resultTournament) {
    const tr = d.mode === 'mp' ? d.tournament : null;
    let cupHtml = '';
    if (tr && tr.eligible) {
      const award = (tr.awards || []).find((a) => String(a.id) === String(s.id));
      if (award) {
        const countryId = award.country;
        const cname = countryName(countryId, lang);
        const earned = t('cupEarned', { points: award.points, country: cname });
        let rankLine = '';
        if (award.newRank) {
          if (award.oldRank && award.newRank < award.oldRank) rankLine = t('cupRankUp', { country: cname, from: '#' + award.oldRank, to: '#' + award.newRank });
          else if (award.oldRank && award.newRank > award.oldRank) rankLine = t('cupRankDown', { country: cname, from: '#' + award.oldRank, to: '#' + award.newRank });
          else if (award.oldRank) rankLine = t('cupRankSame', { country: cname, rank: '#' + award.newRank });
          else rankLine = t('cupRankEnter', { country: cname, rank: '#' + award.newRank });
        }
        cupHtml = `<div class="cup-result-note"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${MEDAL_BY_KEY.champion.icon}"/></svg>` +
          `<div><strong>${esc(earned)}</strong>${rankLine ? `<span>${esc(rankLine)}</span>` : ''}</div></div>`;
      } else {
        cupHtml = `<div class="cup-result-note muted"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${MEDAL_BY_KEY.champion.icon}"/></svg><div><span>${esc(t('cupNoAward'))}</span></div></div>`;
      }
    } else if (tr && tr.reason) {
      const key = 'cupIneligible_' + tr.reason;
      const msg = t(key);
      if (msg !== key) {
        cupHtml = `<div class="cup-result-note muted"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${MEDAL_BY_KEY.champion.icon}"/></svg><div><span>${esc(msg)}</span></div></div>`;
      }
    }
    R.resultTournament.innerHTML = cupHtml;
    setHidden(R.resultTournament, !cupHtml);
  }
  // Personal-record notification for the selected country (shown even after a loss).
  if (R.resultRecord) {
    const notes = ri && ri.notes ? ri.notes : [];
    const shownNotes = notes.slice(0, 2);
    R.resultRecord.innerHTML = shownNotes.map((n) =>
      `<div class="record-note"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${MEDAL_BY_KEY.champion.icon}"/></svg><span>${esc(t(n.key, { country: playerCountryName, from: n.from, to: n.to }))}</span></div>`
    ).join('');
    setHidden(R.resultRecord, shownNotes.length === 0);
  }
  // Compare this round with the previous record for the same country.
  if (R.resultCompare) {
    if (ri) {
      const hasPrev = ri.prev.matches > 0;
      const sharePair = hasPrev ? fmtPctPair((ri.prev.bestShare || 0) * 100, roundShare * 100) : null;
      const items = [
        { label: t('compareShare'), cur: sharePair ? sharePair[1] : fmtPct(roundShare * 100), prev: sharePair ? sharePair[0] : '—', better: hasPrev && ri.newBestShare },
        { label: t('compareLand'), cur: String(roundPeak), prev: hasPrev ? String(ri.prev.bestLand) : '—', better: hasPrev && ri.newBestLand },
        { label: t('comparePlace'), cur: '#' + ri.place, prev: hasPrev && ri.prev.best ? '#' + ri.prev.best : '—', better: hasPrev && ri.newBestPlace },
      ];
      R.resultCompare.innerHTML =
        `<div class="cmp-title">${esc(t('compareTitle', { country: playerCountryName }))}</div>` +
        `<div class="cmp-grid">${items.map((it) =>
          `<div class="cmp-item${it.better ? ' new' : ''}"><span>${esc(it.label)}</span><b>${esc(it.cur)}</b><small>${esc(t('recordPrev'))}: ${esc(it.prev)}</small></div>`
        ).join('')}</div>`;
      setHidden(R.resultCompare, false);
    } else {
      R.resultCompare.innerHTML = '';
      setHidden(R.resultCompare, true);
    }
  }
  if (R.resultMotivation) {
    const motKey = ri && ri.hasNew && !ri.first ? 'recordKeepGoing' : 'recordNextTime';
    const coinNote = ri && ri.coinsEarned ? '  •  ' + t('coinsEarnedNote', { n: ri.coinsEarned }) : '';
    R.resultMotivation.textContent = t(motKey, { country: playerCountryName }) + coinNote;
  }
  // Shareable result card: flag, place, land share and game link.
  if (R.shareCard) {
    R.shareCard.style.setProperty('--country', countryColor(playerCountryId));
    R.shareCardFlag.src = flagPath(playerCountryId);
    R.shareCardFlag.alt = playerCountryName;
    R.shareCardName.textContent = s.name || displayName();
    R.shareCardPlace.textContent = '#' + d.place;
    R.shareCardCountry.textContent = playerCountryName;
    R.shareCardShare.textContent = fmtPct(roundShare * 100);
    R.shareCardShare.title = t('ownedLandShare');
    R.shareCardShare.setAttribute('aria-label', t('ownedLandShare'));
    R.shareCardUrl.textContent = gameUrl();
    R.shareCard.setAttribute('aria-label', t('shareResult'));
    R.shareCard.title = t('shareResult');
    setHidden(R.shareCard, false);
  }
  const isMp = d.mode === 'mp';
  setHidden(R.btnAgain, isMp);
  setHidden(R.btnResultLobby, !isMp);
  setHidden(R.resultMpNote, !isMp);
  if (isMp) {
    const scores = (d.roomWins || []).map((w) => `${w.name} ${w.wins}`).join('  ·  ');
    R.resultMpNote.textContent = scores ? `${t('mpScore')}: ${scores}` : t('mpWaitingResults');
    R.btnResultLobby.disabled = false;
  }
}

function showResult(d) {
  resultCtx = d;
  paused = false;
  clearInputs();
  setHidden(R.screenPause, true);
  setHidden(R.touchControls, true);
  setHidden(R.spectate, true);
  setHidden(R.hud, true);
  if (R.resultMore) R.resultMore.open = false;
  paintResult(d);
  setHidden(R.screenResult, false);
  // A new round always opens the result at the very top (title/victory or defeat visible).
  const resetResultScroll = () => {
    R.screenResult.scrollTop = 0;
    const card = R.screenResult.querySelector('.result-card');
    if (card) card.scrollTop = 0;
  };
  resetResultScroll();
  requestAnimationFrame(resetResultScroll);
}
function hideResult() { setHidden(R.screenResult, true); resultCtx = null; }

function onResultLobby() {
  if (!resultCtx || resultCtx.mode !== 'mp') return;
  if (!netClient || !mp.room) { toMenu(); return; }
  if (mp.room.hostId === mp.selfId && mp.room.state === 'ended') {
    sfx.play('ui');
    netClient.send({ t: 'toLobby' });
  } else {
    toast(t('mpRematchWait'), 2400);
  }
}

function onResultAgain() {
  if (resultCtx && resultCtx.mode === 'mp') { onResultLobby(); return; }
  hideResult();
  sfx.play('ui');
  startSolo();
}

function onResultMenu() {
  sfx.play('back');
  toMenu();
}

function toMenu() {
  paused = false;
  clearInputs();
  clearTimeout(showHint._timer);
  clearInterval(cup.timer); cup.timer = null; cup.reqId++; cup.loading = false;
  mpLeaveRoom();
  mode = 'attract';
  sim = null;
  hideResult();
  hideAllOverlays();
  setHidden(R.hud, true);
  setHidden(R.touchControls, true);
  setHidden(R.spectate, true);
  setHidden(R.menu, false);
  setAppScreen('menu');
  resetHudCache();
  lastTwistId = null;
  if (!attractSim || attractSim.state === 'ended') newAttractSim();
  else renderer.reset(attractSim.seed);
  renderRecord();
  updateShopBalance();
}

/* ------------------------------------------------------------ multiplayer */
let netClient = null;
const mp = {
  room: null, selfId: null, serverUrl: '', localName: '', roundTime: TUNING.END_TIME,
  inGame: false, ended: false,
  seed: 1, twistId: 'energyRush', time: 0, radius: 900, state: 'lobby',
  players: [], playerMap: new Map(), orbs: new Map(), powerups: [], meteors: [], event: null,
  grid: null, gridVersion: 0, trails: new Map(), mapCells: 0, rivalries: [], capitals: new Map(),
  snaps: [], inputAcc: 0, actionTimer: 0, checkTimer: 0, checkSeq: 0, autoJoin: null, roundRecorded: false,
  // Long-play room option, local movement prediction and remote facing cache for multiplayer.
  longPlay: false, dominationShare: 0.8, pred: null, remoteAngles: new Map(),
};

function decodeTrails(obj) {
  const out = new Map();
  if (obj && typeof obj === 'object') {
    for (const key of Object.keys(obj)) {
      const flat = obj[key];
      if (Array.isArray(flat) && flat.length >= 2) out.set(String(key), flat);
    }
  }
  return out;
}

function setMpError(text, where) {
  const node = where === 'lobby' ? R.lobbyError : R.mpError;
  if (!node) return;
  if (text) { node.textContent = text; node.classList.remove('hidden'); }
  else { node.textContent = ''; node.classList.add('hidden'); }
}

function errText(code) {
  const map = { need_players: 'needPlayers', room_closed: 'err_room_closed', server_full: 'err_room_full' };
  const key = map[code] || ('err_' + code);
  const s = t(key);
  return s !== key ? s : t('err_generic');
}

function resolveServerUrl() {
  const typed = String(R.mpServerInput.value || '').trim();
  return normalizeServerUrl(typed || defaultServerUrl());
}

function healthUrlFor(wsUrl) {
  try {
    const u = new URL(wsUrl);
    u.protocol = u.protocol === 'wss:' ? 'https:' : 'http:';
    const base = u.pathname.replace(/\/+ws\/?$/i, '').replace(/\/+$/, '');
    u.pathname = base + '/health';
    u.search = ''; u.hash = '';
    return u.toString();
  } catch (e) { return null; }
}

function setServerStatus(cls, text) {
  R.mpServerStatus.className = 'server-status ' + cls;
  const label = R.mpServerStatus.querySelector('span');
  if (label) label.textContent = text; else R.mpServerStatus.textContent = text;
}

async function runServerCheck() {
  const url = resolveServerUrl();
  const seq = ++mp.checkSeq;
  setServerStatus('checking', t('checkingServer'));
  if (!url) { setServerStatus('offline', t('serverNotSet')); return false; }
  const health = healthUrlFor(url);
  if (!health) { setServerStatus('offline', t('err_bad_url')); return false; }
  let ok = false;
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 4500);
    const res = await fetch(health, { cache: 'no-store', signal: ctrl.signal });
    clearTimeout(timer);
    if (res.ok) { const j = await res.json(); ok = !!(j && j.ok); }
  } catch (e) { ok = false; }
  if (seq !== mp.checkSeq) return ok;
  setServerStatus(ok ? 'online' : 'offline', ok ? t('serverStatusOnline') : t('serverStatusOffline'));
  return ok;
}

function mpShowView(view) {
  setHidden(R.mpConnect, view !== 'connect');
  setHidden(R.mpConnecting, view !== 'connecting');
  setHidden(R.mpLobby, view !== 'lobby');
}

function mpLeaveRoom() {
  clearTimeout(mp.actionTimer);
  mp.actionTimer = 0;
  if (netClient) {
    try { netClient.send({ t: 'leave' }); } catch (e) { /* closing anyway */ }
    netClient.close();
    netClient = null;
  }
  mp.room = null; mp.selfId = null; mp.inGame = false; mp.ended = false; mp.roundRecorded = false; mp.roundTime = TUNING.END_TIME;
  mp.players = []; mp.playerMap = new Map(); mp.orbs = new Map();
  mp.powerups = []; mp.meteors = []; mp.event = null; mp.snaps = []; mp.inputAcc = 0;
  mp.grid = null; mp.trails = new Map(); mp.mapCells = 0; mp.rivalries = []; mp.capitals = new Map();
  mp.longPlay = false; mp.dominationShare = 0.8; mp.pred = null; mp.remoteAngles.clear();
  mp.autoJoin = null;
  setMpError('', 'connect');
  setMpError('', 'lobby');
}

function openMpModal(opts = {}) {
  if (mode === 'solo') return;
  mp.autoJoin = opts.autoJoin || null;
  setHidden(R.menu, true);
  setHidden(R.screenMp, false);
  setAppScreen('mp');
  mpShowView('connect');
  setMpError('', 'connect');
  setMpError('', 'lobby');
  updateMpIdentity();
  let prefill = profile.server || '';
  try {
    const u = new URLSearchParams(location.search);
    if (u.get('server')) prefill = u.get('server');
  } catch (e) { /* ignore */ }
  if (!R.mpServerInput.value) R.mpServerInput.value = prefill;
  if (mp.autoJoin) {
    const code = mp.autoJoin;
    mp.autoJoin = null;
    runServerCheck().then((ok) => {
      if (R.screenMp.classList.contains('hidden') || !R.mpLobby.classList.contains('hidden')) return;
      if (netClient) return;
      if (ok) mpConnect('join', code);
      else setMpError(resolveServerUrl() ? t('err_server_unreachable') : t('serverNotSet'), 'connect');
    });
  } else {
    runServerCheck();
  }
}

async function mpConnect(kind, code) {
  if (netClient) return;
  const name = sanitizeName(profile.name) || t('guest');
  const url = resolveServerUrl();
  if (!url) { mpShowView('connect'); setMpError(t('serverNotSet'), 'connect'); return; }
  setMpError('', 'connect');
  mpShowView('connecting');
  const client = new NetClient({
    onWelcome: (msg) => {
      if (client === netClient) {
        mp.selfId = String(msg.id);
        if (Number(msg.roundTime) > 0) mp.roundTime = Number(msg.roundTime);
      }
    },
    onRoom: (room) => { if (client === netClient) onMpRoom(room); },
    onSnap: (snap) => { if (client === netClient) onMpSnap(snap); },
    onRoundEnd: (msg) => { if (client === netClient) onMpRoundEnd(msg); },
    onError: (errCode) => { if (client === netClient) onMpError(errCode); },
    onClose: (reason) => { if (client === netClient) onMpClose(reason); },
  });
  netClient = client;
  try {
    await client.connect(url, 9000);
  } catch (err) {
    if (netClient === client) { netClient = null; client.close(); }
    mpShowView('connect');
    setMpError(t('err_server_unreachable'), 'connect');
    return;
  }
  if (client !== netClient) return;
  mp.serverUrl = url;
  mp.localName = name;
  const typed = String(R.mpServerInput.value || '').trim();
  if (typed !== (profile.server || '')) { profile.server = typed; saveProfile(); }
  clearTimeout(mp.actionTimer);
  mp.actionTimer = setTimeout(() => {
    if (netClient !== client || mp.room) return;
    netClient = null; client.close();
    mpShowView('connect');
    setMpError(t('err_server_unreachable'), 'connect');
  }, 7000);
  const sent = kind === 'create'
    ? client.send({ t: 'create', name, country: profile.country, pid: playerToken })
    : client.send({ t: 'join', code, name, country: profile.country, pid: playerToken });
  if (!sent) {
    clearTimeout(mp.actionTimer);
    netClient = null; client.close();
    mpShowView('connect');
    setMpError(t('err_server_unreachable'), 'connect');
  }
}

function mpCancelConnect() {
  clearTimeout(mp.actionTimer);
  if (netClient) { const c = netClient; netClient = null; c.close(); }
  mp.room = null; mp.selfId = null;
  mpShowView('connect');
  runServerCheck();
}

function mpCreateRoom() {
  if (netClient) return;
  sfx.play('ui');
  mpConnect('create', null);
}

function mpJoinByCode(raw) {
  if (netClient) return;
  const code = normalizeCode(raw);
  if (!validRoomCode(code)) { setMpError(t('err_invalid_code'), 'connect'); return; }
  setMpError('', 'connect');
  sfx.play('ui');
  mpConnect('join', code);
}

function onMpError(code) {
  const text = errText(code);
  if (!mp.room) {
    clearTimeout(mp.actionTimer);
    if (netClient) { const c = netClient; netClient = null; c.close(); }
    mpShowView('connect');
    setMpError(text, 'connect');
    return;
  }
  if (mp.inGame) { toast(text); return; }
  setMpError(text, 'lobby');
  if (mp.room) renderLobby(mp.room);
}

function onMpClose(reason) {
  const wasInGame = mp.inGame;
  clearTimeout(mp.actionTimer);
  netClient = null;
  mp.room = null; mp.selfId = null; mp.inGame = false; mp.ended = false;
  mp.snaps = []; mp.players = []; mp.playerMap = new Map();
  if (wasInGame) {
    toMenu();
    toast(t('err_connection_lost'), 3400);
    return;
  }
  if (!R.screenMp.classList.contains('hidden') || !R.mpConnecting.classList.contains('hidden') || !R.screenResult.classList.contains('hidden')) {
    paused = false;
    hideResult();
    setHidden(R.screenPause, true);
    setHidden(R.screenResult, true);
    setHidden(R.hud, true);
    setHidden(R.touchControls, true);
    setHidden(R.menu, true);
    setHidden(R.screenMp, false);
    setAppScreen('mp');
    mode = 'attract';
    mpShowView('connect');
    setMpError(t('err_connection_lost'), 'connect');
  }
}

function buildInviteLink(code) {
  try {
    const u = new URL(location.href);
    u.search = ''; u.hash = '';
    u.searchParams.set('room', code);
    const srv = mp.serverUrl || resolveServerUrl();
    if (srv) {
      let sameHost = false;
      try { sameHost = new URL(srv).host === location.host; } catch (e) { sameHost = false; }
      if (!sameHost) u.searchParams.set('server', srv);
    }
    return u.toString();
  } catch (e) { return code; }
}

function renderLobby(room) {
  if (!room) return;
  const me = room.hostId === mp.selfId;
  setText(R.lobbyCode, room.code);
  const invite = buildInviteLink(room.code);
  R.lobbyInviteLink.value = invite;
  R.lobbyInviteLink.title = invite;
  const members = room.players || [];
  setText(R.lobbyCount, String(members.length));
  let html = '';
  for (const m of members) {
    const isHost = m.id === room.hostId;
    const isMe = m.id === mp.selfId;
    const cid = COUNTRY_MAP[m.country] ? m.country : 'sy';
    html += `<li class="lobby-player${isHost ? ' host' : ''}">` +
      `<img src="${flagPath(cid)}" alt="" draggable="false">` +
      `<span class="lp-name">${esc(m.name)}</span>` +
      (isHost ? `<span class="host-pill">${esc(t('hostLabel'))}</span>` : '') +
      (isMe ? `<span class="you-pill">${esc(t('you'))}</span>` : '') + `</li>`;
  }
  R.lobbyPlayers.innerHTML = html || `<li class="lobby-empty">${esc(t('wait'))}</li>`;
  R.lobbyBots.checked = !!room.bots;
  R.lobbyBots.disabled = !me;
  R.lobbyBotsWrap.classList.toggle('disabled', !me);
  R.lobbyLong.checked = !!room.longPlay;
  R.lobbyLong.disabled = !me;
  if (R.lobbyLongWrap) R.lobbyLongWrap.classList.toggle('disabled', !me);
  if (R.lobbyLongHint) setText(R.lobbyLongHint, t(room.longPlay ? 'lobbyLongOnHint' : 'lobbyLongHint'));
  const humans = members.length;
  const bots = room.bots ? Math.max(0, (room.targetTotal || NET.TARGET_TOTAL) - humans) : 0;
  const total = humans + bots;
  const botsTxt = room.bots ? t('lobbyBotsCount', { n: bots }) : t('lobbyBotsOff');
  setText(R.lobbyRoleHint, `${me ? t('lobbyHost') : t('lobbyWaiting')} ${botsTxt}`);
  R.btnStartMatch.disabled = !me || total < 2;
  R.btnStartMatch.title = (me && total < 2) ? t('needPlayers') : '';
}

function onMpRoom(room) {
  clearTimeout(mp.actionTimer);
  mp.room = room;
  mp.longPlay = !!room.longPlay;
  if (Number(room.roundTime) > 0) mp.roundTime = Number(room.roundTime);
  if (room.state !== 'lobby') return; // playing/ended updates are carried by snapshots & roundEnd
  // Entering the lobby for the first time, or coming back from a finished round.
  if (mode === 'mp' || mp.inGame || !R.screenResult.classList.contains('hidden')) {
    hideResult();
    paused = false;
    setHidden(R.screenPause, true);
    setHidden(R.screenResult, true);
    setHidden(R.hud, true);
    setHidden(R.touchControls, true);
    setHidden(R.spectate, true);
    mode = 'attract';
    mp.inGame = false; mp.ended = false; mp.roundRecorded = false; mp.snaps = []; mp.players = []; mp.playerMap = new Map();
    mp.orbs = new Map(); mp.powerups = []; mp.meteors = []; mp.event = null;
    mp.grid = null; mp.trails = new Map(); mp.mapCells = 0; mp.rivalries = []; mp.capitals = new Map();
    mp.pred = null; mp.remoteAngles.clear();
    resetHudCache();
    lastTwistId = null;
    if (!attractSim || attractSim.state === 'ended') newAttractSim(); else renderer.reset(attractSim.seed);
  }
  setHidden(R.modalHowto, true);
  setHidden(R.menu, true);
  setHidden(R.screenMp, false);
  setAppScreen('mp');
  mpShowView('lobby');
  setMpError('', 'lobby');
  setMpError('', 'connect');
  updateMpIdentity();
  renderLobby(room);
}

/* -------------------------------------------------------- snapshots / round */
function applyFullSnap(full, now) {
  mp.seed = full.seed || 1;
  mp.twistId = full.twistId || 'energyRush';
  mp.state = full.state || 'playing';
  mp.time = full.time || 0;
  mp.radius = full.radius || TUNING.START_RADIUS;
  const players = (full.players || []).map((a) => decodePlayer(a));
  mp.players = players;
  mp.playerMap = new Map(players.map((p) => [String(p.id), p]));
  mp.orbs = new Map();
  for (const a of full.orbs || []) { const o = decodeOrb(a); o.lifeAt = now; mp.orbs.set(o.id, o); }
  mp.powerups = full.powerups || [];
  mp.meteors = full.meteors || [];
  mp.event = full.event || null;
  mp.mapCells = full.mapCells || 0;
  mp.longPlay = !!full.longPlay;
  mp.dominationShare = Number(full.dominationShare) || 0.8;
  mp.pred = null;
  mp.remoteAngles.clear();
  if (Array.isArray(full.territory)) {
    const grid = new Int16Array(GRID.N * GRID.N);
    if (full.territoryEncoding === 'rle') decodeTerritoryRLE(full.territory, grid);
    else if (full.territory.length === grid.length) grid.set(full.territory);
    mp.grid = grid;
  } else mp.grid = null;
  mp.gridVersion = (mp.gridVersion || 0) + 1;
  mp.trails = decodeTrails(full.trails);
  mp.rivalries = Array.isArray(full.rivalries) ? full.rivalries : [];
  mp.capitals = new Map();
  for (const a of full.capitals || []) {
    if (Array.isArray(a) && a.length >= 3) mp.capitals.set(String(a[0]), { x: Number(a[1]) || 0, y: Number(a[2]) || 0 });
  }
  const byId = new Map(players.map((p) => [String(p.id), p]));
  mp.snaps = [{ recvAt: now, time: mp.time, radius: mp.radius, players, state: mp.state, byId }];
}

function enterMpGame() {
  mode = 'mp';
  mp.inGame = true; mp.ended = false; mp.roundRecorded = false; paused = false; mp.inputAcc = 1;
  resetMoveIntent();
  resetRoundNotices();
  clearInputs();
  hideResult();
  hideAllOverlays();
  renderer.reset(mp.seed, true);
  resetHudCache();
  setTwistPill(mp.twistId);
  setAppScreen('game');
  setHidden(R.menu, true);
  setHidden(R.hud, false);
  setHidden(R.touchControls, !IS_TOUCH);
  showHint();
  sfx.play('start');
}

function processMpEvents(ev) {
  decorateEvents(ev);
  renderer.handleEvents(ev, mp.selfId, sfx);
  handleGameEvents(
    ev, mp.selfId,
    (id) => mp.playerMap.get(String(id)) || null,
    () => mp.playerMap.get(String(mp.selfId)) || null
  );
}

function onMpSnap(msg) {
  const now = performance.now();
  if (msg.full) {
    applyFullSnap(msg, now);
    enterMpGame();
    if (msg.ev && msg.ev.length) processMpEvents(msg.ev);
    return;
  }
  if (!mp.inGame) return;
  const players = (msg.players || []).map((a) => decodePlayer(a));
  mp.players = players;
  mp.playerMap = new Map(players.map((p) => [String(p.id), p]));
  mp.time = msg.time || 0;
  mp.radius = msg.radius || mp.radius;
  mp.state = msg.state || 'playing';
  if (msg.orbsU) for (const a of msg.orbsU) { const o = decodeOrb(a); o.lifeAt = now; mp.orbs.set(o.id, o); }
  if (msg.orbsR) for (const id of msg.orbsR) mp.orbs.delete(id);
  if (msg.powerups) mp.powerups = msg.powerups;
  if (msg.meteors) mp.meteors = msg.meteors;
  if ('event' in msg) mp.event = msg.event || null;
  if (msg.terr && mp.grid) {
    for (let i = 0; i + 1 < msg.terr.length; i += 2) mp.grid[msg.terr[i]] = msg.terr[i + 1];
    if (msg.terr.length) mp.gridVersion = (mp.gridVersion || 0) + 1;
  }
  // Legacy/full trail snapshots (without the incremental marker) replace the map outright.
  if (msg.trails && !msg.trailStream) mp.trails = decodeTrails(msg.trails);
  // Incremental trail stream: resets first, then append only newly recorded points.
  if (msg.trailR) for (const id of msg.trailR) mp.trails.delete(String(id));
  if (msg.trailU) {
    for (const key of Object.keys(msg.trailU)) {
      const add = msg.trailU[key];
      if (!Array.isArray(add) || add.length < 2) continue;
      const id = String(key), cur = mp.trails.get(id);
      if (cur && Array.isArray(cur)) {
        for (let i = 0; i + 1 < add.length; i += 2) cur.push(add[i], add[i + 1]);
      } else {
        mp.trails.set(id, add.slice());
      }
    }
  }
  if (Array.isArray(msg.rivalries)) mp.rivalries = msg.rivalries;
  if (Array.isArray(msg.capitals)) {
    if (!mp.capitals) mp.capitals = new Map();
    for (const a of msg.capitals) {
      if (Array.isArray(a) && a.length >= 3) mp.capitals.set(String(a[0]), { x: Number(a[1]) || 0, y: Number(a[2]) || 0 });
    }
  }
  const byId = new Map(players.map((p) => [String(p.id), p]));
  mp.snaps.push({ recvAt: now, time: mp.time, radius: mp.radius, players, state: mp.state, byId });
  if (mp.snaps.length > 24) mp.snaps.splice(0, mp.snaps.length - 24);
  // Pull the local prediction gently toward the authoritative position for our own flag.
  if (mp.selfId != null) reconcilePrediction(mp.playerMap.get(String(mp.selfId)), now);
  if (msg.ev && msg.ev.length) processMpEvents(msg.ev);
}

/* ----------------------------------------- local multiplayer prediction */
function localServerPlayer() {
  if (mp.selfId == null) return null;
  return mp.playerMap.get(String(mp.selfId)) || mp.players.find((p) => String(p.id) === String(mp.selfId)) || null;
}
function initPrediction(p) {
  if (!p || !p.alive) { mp.pred = null; return null; }
  const sp = Math.hypot(p.vx || 0, p.vy || 0);
  let angle = sp > 1 ? Math.atan2(p.vy, p.vx) : (mp.pred && Number.isFinite(mp.pred.angle) ? mp.pred.angle : 0);
  if ((p.dashTime || 0) > 0.02 && (p.dashDx || p.dashDy)) angle = Math.atan2(p.dashDy, p.dashDx);
  mp.pred = {
    id: String(p.id), x: p.x, y: p.y,
    vx: sp > 1 ? p.vx : 0, vy: sp > 1 ? p.vy : 0, angle,
    dashTime: p.dashTime || 0, dashPredictAt: 0,
    dashDx: p.dashDx || Math.cos(angle), dashDy: p.dashDy || Math.sin(angle),
    overdrive: p.overdrive || 0, alive: true,
    // Slow baseline of the normal server-vs-prediction offset (mostly network latency), used so
    // reconciliation corrects real prediction errors instead of dragging us back every snapshot.
    baseErrX: 0, baseErrY: 0, baseInit: false,
  };
  return mp.pred;
}
function reconcilePrediction(p, now = performance.now()) {
  if (!p) { mp.pred = null; return; }
  if (!p.alive) { if (mp.pred) mp.pred.alive = false; return; }
  const wasDead = !mp.pred || !mp.pred.alive;
  if (!mp.pred || wasDead) {
    initPrediction(p);
    if (wasDead && renderer) renderer.cam.snap = true;
    return;
  }
  const pred = mp.pred;
  const errX = p.x - pred.x, errY = p.y - pred.y;
  const err = Math.hypot(errX, errY);
  if (err > 190) {
    // Respawn / teleport / heavy packet loss: resync straight to the authoritative position.
    initPrediction(p);
    if (renderer) renderer.cam.snap = true;
    return;
  }
  // A snapshot shows where the server was one network latency ago, so during normal movement
  // the server position legitimately trails our prediction by a fairly steady offset. Pulling the
  // prediction toward that stale position every snapshot caused a visible 20 Hz tug/jitter.
  // Instead, track that baseline offset slowly and correct only the deviation from it.
  if (!pred.baseInit) {
    pred.baseErrX = errX; pred.baseErrY = errY; pred.baseInit = true;
  } else {
    const adapt = err > 90 ? 0.45 : 0.14;
    pred.baseErrX += (errX - pred.baseErrX) * adapt;
    pred.baseErrY += (errY - pred.baseErrY) * adapt;
  }
  const resX = errX - pred.baseErrX, resY = errY - pred.baseErrY;
  const residual = Math.hypot(resX, resY);
  if (residual > 0.35) {
    // Correct only the true prediction error, gently, so turns and collisions settle smoothly.
    const corr = residual > 70 ? 0.45 : 0.2;
    pred.x += resX * corr; pred.y += resY * corr;
  }
  pred.overdrive = p.overdrive || 0;
  const sd = p.dashTime || 0;
  if (sd > 0.02) {
    // Server-confirmed dash. Keep our already predicted timer instead of resetting it back up to
    // the lagged server value (which caused a small speed pulse), but clamp excessive extensions.
    if (pred.dashTime <= 0.02) pred.dashTime = sd;
    else if (pred.dashTime > sd + 0.18) pred.dashTime = sd;
    pred.dashPredictAt = 0;
    if (p.dashDx || p.dashDy) { pred.dashDx = p.dashDx; pred.dashDy = p.dashDy; }
  } else if (pred.dashTime > 0) {
    // A locally predicted dash gets a short grace for the server snapshot to confirm it; only an
    // actually rejected/expired dash is bled out quickly.
    if (!pred.dashPredictAt || now - pred.dashPredictAt > 420) pred.dashTime = Math.min(pred.dashTime, 0.06);
  }
}
function stepPrediction(dt) {
  const pred = mp.pred;
  if (!pred || !pred.alive || !(dt > 0)) return;
  const step = Math.min(dt, 0.05);
  const dx = aim.has ? aim.lastX : 0, dy = aim.has ? aim.lastY : 0;
  const hasInput = Math.hypot(dx, dy) > 0.08;
  if (hasInput) {
    const targetAngle = Math.atan2(dy, dx);
    let da = targetAngle - pred.angle;
    while (da > Math.PI) da -= Math.PI * 2;
    while (da < -Math.PI) da += Math.PI * 2;
    const turnK = 1 - Math.exp(-TUNING.TURN_SMOOTH * step);
    const maxTurn = TUNING.STEER * step * (pred.dashTime > 0 ? 0.65 : 1);
    pred.angle += clamp(da * turnK, -maxTurn, maxTurn);
    if (pred.angle > Math.PI) pred.angle -= Math.PI * 2;
    else if (pred.angle < -Math.PI) pred.angle += Math.PI * 2;
  }
  let speed = 0;
  if (hasInput || pred.dashTime > 0) {
    const maxSpeed = TUNING.SPEED * (pred.overdrive > 0 ? 1.16 : 1);
    const boost = pred.dashTime > 0 ? TUNING.DASH_IMPULSE * (pred.dashTime / TUNING.DASH_TIME) : 0;
    speed = maxSpeed + boost;
  }
  pred.vx = Math.cos(pred.angle) * speed;
  pred.vy = Math.sin(pred.angle) * speed;
  pred.x += pred.vx * step; pred.y += pred.vy * step;
  const LIM = GRID.HALF - 16;
  if (pred.x < -LIM) { pred.x = -LIM; pred.vx = 0; } else if (pred.x > LIM) { pred.x = LIM; pred.vx = 0; }
  if (pred.y < -LIM) { pred.y = -LIM; pred.vy = 0; } else if (pred.y > LIM) { pred.y = LIM; pred.vy = 0; }
  if (pred.dashTime > 0) pred.dashTime = Math.max(0, pred.dashTime - step);
}

function buildMpScene(now) {
  const snaps = mp.snaps;
  let scenePlayers = mp.players, time = mp.time, radius = mp.radius, state = mp.state;
  let newestAt = now;
  if (snaps.length) {
    const first = snaps[0].recvAt, last = snaps[snaps.length - 1].recvAt;
    newestAt = last;
    const rt = clamp(now - NET.INTERP_MS, first, last);
    let ia = 0;
    for (let i = 0; i < snaps.length; i++) { if (snaps[i].recvAt <= rt) ia = i; else break; }
    const a = snaps[ia];
    const b = snaps[Math.min(snaps.length - 1, ia + 1)];
    const alpha = b.recvAt > a.recvAt ? clamp((rt - a.recvAt) / (b.recvAt - a.recvAt), 0, 1) : 1;
    time = lerp(a.time, b.time, alpha);
    radius = lerp(a.radius, b.radius, alpha);
    state = b.state || state;
    scenePlayers = b.players.map((p) => {
      const pa = a.byId.get(String(p.id));
      const merged = (!pa || pa === p) ? p : {
        ...p,
        x: lerp(pa.x, p.x, alpha), y: lerp(pa.y, p.y, alpha),
        vx: lerp(pa.vx || 0, p.vx || 0, alpha), vy: lerp(pa.vy || 0, p.vy || 0, alpha),
      };
      const id = String(p.id);
      const sp = Math.hypot(merged.vx || 0, merged.vy || 0);
      let angle = merged.angle;
      if (sp > 1) angle = Math.atan2(merged.vy, merged.vx);
      else if (angle == null) angle = mp.remoteAngles.get(id) || 0;
      if (angle != null) mp.remoteAngles.set(id, angle);
      return angle == null ? merged : { ...merged, angle };
    });
  }
  const elapsed = state === 'playing' ? clamp((now - newestAt) / 1000, 0, 0.25) : 0;
  const orbs = [];
  for (const o of mp.orbs.values()) {
    if (o.temp) {
      const life = (o.life || 0) - (now - (o.lifeAt || now)) / 1000;
      if (life <= -0.05) continue;
      o.life = Math.max(0.01, life);
    }
    orbs.push(o);
  }
  let event = mp.event;
  let powerups = mp.powerups;
  let meteors = mp.meteors;
  if (elapsed > 0) {
    if (event) { event = { ...event, t: (event.t || 0) + elapsed }; }
    powerups = mp.powerups.map((pw) => ({ ...pw, ttl: Math.max(0, (pw.ttl || 0) - elapsed) }));
    meteors = mp.meteors.map((m) => (m.hit ? m : { ...m, timer: Math.max(0, (m.timer || 0) - elapsed) }));
  }
  const territory = mp.grid ? { owner: mp.grid, version: mp.gridVersion || 0 } : null;
  if (mp.capitals && mp.capitals.size) {
    scenePlayers = scenePlayers.map((p) => {
      const c = mp.capitals.get(String(p.id));
      return c ? { ...p, capitalX: c.x, capitalY: c.y } : p;
    });
  }
  // The local flag uses client-side prediction so steering responds immediately instead of
  // waiting a full round-trip + interpolation window; snapshots keep reconciling it.
  const selfKey = mp.selfId != null ? String(mp.selfId) : null;
  if (selfKey && mp.pred && mp.pred.alive) {
    const pred = mp.pred;
    scenePlayers = scenePlayers.map((p) => {
      if (String(p.id) !== selfKey) return p;
      return {
        ...p,
        x: pred.x, y: pred.y, vx: pred.vx || 0, vy: pred.vy || 0, angle: pred.angle,
        dashTime: pred.dashTime || 0, dashDx: pred.dashDx || p.dashDx, dashDy: pred.dashDy || p.dashDy,
        overdrive: pred.overdrive || 0,
      };
    });
  }
  return { seed: mp.seed, radius, time, state, selfId: mp.selfId, players: scenePlayers, orbs, powerups, meteors, event, territory, trailMap: mp.trails, mapCells: mp.mapCells, rivalries: mp.rivalries, longPlay: mp.longPlay, dominationShare: mp.dominationShare };
}

function updateMp(dt) {
  if (!mp.inGame) return;
  const now = performance.now();
  // Commit any confirmed sharp-turn mouse reversal before predicting this frame.
  pollPendingSteer();
  // 1) Advance local prediction (authoritative snapshots softly reconcile it).
  const authSelf = localServerPlayer();
  if (authSelf && authSelf.alive) {
    if (!mp.pred || !mp.pred.alive) {
      initPrediction(authSelf);
      if (renderer) renderer.cam.snap = true;
    }
    if (!mp.ended && mp.state === 'playing') stepPrediction(dt);
  } else if (mp.pred) {
    mp.pred.alive = false;
  }
  // 2) Build the interpolated/rendered scene with the predicted local flag and render.
  const scene = buildMpScene(now);
  renderer.stepFx(dt);
  renderer.render(scene, { attract: false }, dt);
  const selfScene = scene.players.find((p) => String(p.id) === String(mp.selfId)) || null;
  if (selfScene) {
    selfScene.rivalry = (mp.rivalries || []).find((r) => String(r.id) === String(mp.selfId)) || null;
    const selfScr = worldToScreen(selfScene.x, selfScene.y);
    aim.selfX = selfScr.x; aim.selfY = selfScr.y;
  }
  if (selfScene || mp.players.length) {
    const selfFlat = mp.trails.get(String(mp.selfId));
    paintHud({
      self: selfScene,
      ranked: rankPlayers(scene.players),
      alive: scene.players.reduce((n, p) => n + (p.alive ? 1 : 0), 0),
      timeLeft: Math.max(0, (mp.roundTime || TUNING.END_TIME) - scene.time), time: scene.time,
      twistId: mp.twistId, event: scene.event, radius: scene.radius,
      mapCells: mp.mapCells,
      drawing: !!(selfScene && selfScene.alive && selfFlat && selfFlat.length > 0),
      capitalThreat: renderer ? renderer.capitalThreat : null,
      longPlay: mp.longPlay, dominationShare: mp.dominationShare || 0.8,
    });
  }
  renderer.renderMinimap(R.minimap, scene, mp.selfId);
  if (!netClient || !netClient.connected) return;
  if (paused || mp.ended || scene.state !== 'playing' || !selfScene || !selfScene.alive) {
    mp.inputAcc = 0; dashQueued = false; shieldQueued = false; return;
  }
  // 3) Send direction-only input; local prediction already moves our flag on screen immediately.
  mp.inputAcc = (mp.inputAcc || 0) + dt;
  if (mp.inputAcc >= 0.022 || dashQueued || shieldQueued) {
    const wantDash = dashQueued, wantShield = shieldQueued;
    const v = getMoveVector(worldToScreen(selfScene.x, selfScene.y));
    netClient.send({
      t: 'input',
      x: Math.round(v.x * 1000) / 1000, y: Math.round(v.y * 1000) / 1000,
      dash: wantDash, shield: wantShield,
    });
    // Predict the dash start locally when the latest snapshot says it should be legal.
    if (wantDash && mp.pred && mp.pred.alive && authSelf && authSelf.alive) {
      const canDash = (authSelf.dashCd || 0) <= 0.04 && (authSelf.dashTime || 0) <= 0 && (authSelf.energy || 0) >= TUNING.DASH_COST + 0.5;
      if (canDash) {
        let ddx = v.x, ddy = v.y;
        const dm = Math.hypot(ddx, ddy);
        if (dm < 0.2) { ddx = Math.cos(mp.pred.angle); ddy = Math.sin(mp.pred.angle); }
        else { ddx /= dm; ddy /= dm; }
        mp.pred.angle = Math.atan2(ddy, ddx);
        mp.pred.dashTime = TUNING.DASH_TIME; mp.pred.dashDx = ddx; mp.pred.dashDy = ddy;
        mp.pred.dashPredictAt = performance.now();
      }
    }
    dashQueued = false; shieldQueued = false; mp.inputAcc = 0;
  }
}

function onMpRoundEnd(msg) {
  if (!mp.inGame || mp.roundRecorded) return;
  mp.ended = true;
  paused = false;
  clearInputs();
  const players = (msg.players || []).slice().sort((a, b) => (a.place || 999) - (b.place || 999));
  const me = players.find((p) => String(p.id) === String(mp.selfId));
  const winner = players.find((p) => String(p.id) === String(msg.winnerId)) || players[0];
  if (!me) { mp.roundRecorded = true; toMenu(); toast(t('err_room_closed'), 3000); return; }
  mp.roundRecorded = true; // count each completed round once, even if roundEnd is ever re-sent
  const result = {
    mode: 'mp', place: me.place || players.length, total: players.length, reason: msg.reason || 'time',
    winnerId: msg.winnerId != null ? String(msg.winnerId) : null,
    winnerName: winner ? winner.name : '—', winnerCountry: winner ? winner.country : 'sy',
    twistId: msg.twistId || mp.twistId, self: me, roomWins: msg.roomWins || [], mapCells: mp.mapCells,
    tournament: msg.tournament || null, allPlayers: players,
  };
  result.recordInfo = recordRoundResult(result);
  result.newBest = result.recordInfo.newBestLand;
  sfx.play((me.place || 0) === 1 ? 'win' : 'lose');
  showResult(result);
}

function mpCloseModal() {
  clearTimeout(mp.checkTimer);
  sfx.play('back');
  toMenu();
}

function mpStartMatch() {
  if (!netClient || !mp.room) return;
  if (mp.room.hostId !== mp.selfId) { setMpError(t('err_not_host'), 'lobby'); return; }
  const humans = (mp.room.players || []).length;
  const total = humans + (mp.room.bots ? Math.max(0, mp.room.targetTotal - humans) : 0);
  if (total < 2) { setMpError(t('needPlayers'), 'lobby'); return; }
  setMpError('', 'lobby');
  R.btnStartMatch.disabled = true;
  sfx.play('ui');
  if (!netClient.send({ t: 'start' })) { renderLobby(mp.room); setMpError(t('err_generic'), 'lobby'); }
}

async function copyText(text, okMsg) {
  let ok = false;
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) { await navigator.clipboard.writeText(text); ok = true; }
  } catch (e) { ok = false; }
  if (!ok) {
    try {
      const ta = document.createElement('textarea');
      ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      ok = document.execCommand('copy');
      ta.remove();
    } catch (e) { ok = false; }
  }
  toast(ok ? okMsg : t('copyFailed'), ok ? 1700 : 2800);
  if (ok) sfx.play('ui');
}

function gameUrl() {
  try { const u = new URL(location.href); u.search = ''; u.hash = ''; return u.toString(); } catch (e) { return location.href; }
}
function flagEmoji(code) {
  const cc = String(code || '').toUpperCase();
  if (!/^[A-Z]{2}$/.test(cc)) return '';
  return String.fromCodePoint(0x1F1E6 + cc.charCodeAt(0) - 65, 0x1F1E6 + cc.charCodeAt(1) - 65);
}
async function shareResult() {
  const d = resultCtx;
  if (!d) { await shareGame(); return; }
  const s = d.self || {};
  const ri = d.recordInfo || null;
  const countryId = ri ? ri.country : (COUNTRY_MAP[s.country] ? s.country : profile.country);
  const share = ri ? ri.share : clamp(Number(s.maxShare) || 0, 0, 1);
  const url = gameUrl();
  const text = t('shareResultText', {
    flag: flagEmoji(countryId), name: s.name || displayName(), place: d.place, total: d.total || 0,
    share: fmtPct(share * 100), country: countryName(countryId, lang), url,
  });
  sfx.play('ui');
  if (navigator.share) {
    try {
      await navigator.share({ title: 'NATIONS.IO', text, url });
      return;
    } catch (e) {
      if (e && e.name === 'AbortError') return;
      /* fall through to clipboard copy */
    }
  }
  await copyText(text, t('resultCopied'));
}

async function shareGame() {
  const url = gameUrl();
  const text = t('shareGameText');
  sfx.play('ui');
  if (navigator.share) {
    try {
      await navigator.share({ title: 'NATIONS.IO', text, url });
      return;
    } catch (e) {
      if (e && e.name === 'AbortError') return;
      /* fall through to clipboard copy */
    }
  }
  await copyText(url, t('linkCopied'));
}

/* ------------------------------------------------------- weekly World Cup */
const cup = { data: null, loading: false, error: null, reqId: 0, timer: null, lastRollover: 0 };

function apiBaseUrl() {
  let s = '';
  try { s = normalizeServerUrl(String(profile.server || '').trim() || defaultServerUrl()); } catch (e) { s = ''; }
  if (!s) return '';
  if (s.startsWith('wss://')) s = 'https://' + s.slice(6);
  else if (s.startsWith('ws://')) s = 'http://' + s.slice(5);
  try { return new URL(s).origin; } catch (e) { return ''; }
}

function cupWeekLocal(nowMs = Date.now()) {
  const d = new Date(nowMs);
  const diff = (d.getUTCDay() + 6) % 7;
  const start = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - diff, 0, 0, 0, 0);
  const end = start + 7 * 86400000;
  return { weekStart: new Date(start).toISOString().slice(0, 10), weekEndMs: end, weekEnd: new Date(end).toISOString() };
}

function fmtCupDate(value) {
  const s = String(value || '');
  const d = /^\d{4}-\d{2}-\d{2}$/.test(s) ? new Date(s + 'T00:00:00.000Z') : new Date(s);
  if (Number.isNaN(d.getTime())) return s;
  try {
    return new Intl.DateTimeFormat(lang === 'ar' ? 'ar-u-nu-latn' : 'en-US', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(d);
  } catch (e) { return d.toISOString().slice(0, 10); }
}

function renderCupWeek() {
  if (!R.cupWeek) return;
  const local = cupWeekLocal();
  const ws = (cup.data && cup.data.weekStart) || local.weekStart;
  const we = (cup.data && cup.data.weekEnd) || local.weekEnd;
  R.cupWeek.textContent = t('cupWeekRange', { start: fmtCupDate(ws), end: fmtCupDate(we) });
}

function updateCupCountdown() {
  if (!R.cupCountdown) return;
  let endMs = cup.data && cup.data.weekEnd ? Date.parse(cup.data.weekEnd) : NaN;
  if (!Number.isFinite(endMs)) endMs = cupWeekLocal().weekEndMs;
  const diff = Math.max(0, endMs - Date.now());
  const total = Math.floor(diff / 1000);
  const d = Math.floor(total / 86400), h = Math.floor((total % 86400) / 3600);
  const m = Math.floor((total % 3600) / 60), s = total % 60;
  const pad = (n) => String(n).padStart(2, '0');
  R.cupCountdown.textContent = `${d}${t('cupDayShort')} ${pad(h)}:${pad(m)}:${pad(s)}`;
  if (diff <= 0 && R.screenCup && !R.screenCup.classList.contains('hidden') && Date.now() - cup.lastRollover > 15000) {
    cup.lastRollover = Date.now();
    loadCup();
  }
}

function renderCupPrev() {
  if (!R.cupPrev) return;
  const prev = cup.data && cup.data.previousWeek;
  if (!prev) { setHidden(R.cupPrev, true); R.cupPrev.innerHTML = ''; return; }
  if (prev.winner) {
    const name = countryName(prev.winner.country, lang);
    R.cupPrev.innerHTML = `<span class="cup-prev-label">${esc(t('cupLastWinner'))}</span>` +
      `<img src="${flagPath(prev.winner.country)}" alt="${esc(name)}" draggable="false">` +
      `<strong>${esc(name)}</strong><b>${esc(String(prev.winner.points))} ${esc(t('cupPts'))}</b>`;
  } else {
    R.cupPrev.innerHTML = `<span class="cup-prev-label">${esc(t('cupLastWinner'))}</span><span class="cup-prev-none">${esc(t('cupNoLastWinner'))}</span>`;
  }
  setHidden(R.cupPrev, false);
}

function renderCupYour() {
  if (!R.cupYour) return;
  const y = cup.data && cup.data.your;
  if (!y) { R.cupYour.innerHTML = ''; return; }
  const cname = countryName(y.country, lang);
  const rankTxt = y.rank ? '#' + y.rank : t('cupUnranked');
  const standings = (cup.data && cup.data.standings) || [];
  let msg;
  if (!standings.length) msg = t('cupYourFirst', { country: cname });
  else if (y.rank === 1) msg = t('cupYourLeader', { country: cname });
  else if (y.nextCountry) msg = t('cupYourNeed', { country: cname, gap: y.needed, next: countryName(y.nextCountry, lang) });
  else msg = t('cupYourFirst', { country: cname });
  R.cupYour.innerHTML =
    `<div class="cup-your-head"><img src="${flagPath(y.country)}" alt="" draggable="false">` +
    `<div class="cup-your-id"><span>${esc(t('cupYourCountry'))}</span><strong>${esc(cname)}</strong></div>` +
    `<span class="cup-your-rank">${esc(rankTxt)}</span><span class="cup-your-pts"><b>${esc(String(y.points || 0))}</b> ${esc(t('cupPts'))}</span></div>` +
    `<p class="cup-your-msg">${esc(msg)}</p>`;
}

function renderCupStandings() {
  const rows = (cup.data && cup.data.standings) || [];
  if (R.cupPodium) {
    const top = rows.slice(0, 3);
    const slots = [];
    if (top[1]) slots.push({ s: top[1], col: 1, cls: 'second' });
    if (top[0]) slots.push({ s: top[0], col: 2, cls: 'first' });
    if (top[2]) slots.push({ s: top[2], col: 3, cls: 'third' });
    R.cupPodium.innerHTML = top.length ? slots.map(({ s, col, cls }) => {
      const name = countryName(s.country, lang);
      return `<div class="podium-item ${cls}${s.country === profile.country ? ' me' : ''}" style="grid-column:${col}">` +
        `<span class="podium-medal">${s.rank}</span><img src="${flagPath(s.country)}" alt="${esc(name)}" draggable="false">` +
        `<strong>${esc(name)}</strong><b>${s.points}</b><small>${esc(t('cupPts'))}</small></div>`;
    }).join('') : '';
  }
  if (R.cupList) {
    R.cupList.innerHTML = rows.map((s) => {
      const name = countryName(s.country, lang);
      const me = s.country === profile.country;
      return `<div class="cup-row${me ? ' me' : ''}"><span class="cup-rank">#${s.rank}</span>` +
        `<img src="${flagPath(s.country)}" alt="" draggable="false">` +
        `<span class="cup-country">${esc(name)}${me ? ` <em>${esc(t('cupYouTag'))}</em>` : ''}</span>` +
        `<b class="cup-pts">${s.points}</b></div>`;
    }).join('');
  }
  setHidden(R.cupEmpty, rows.length > 0);
  setHidden(R.cupPodium, rows.length === 0);
}

function renderCup() {
  if (!R.screenCup) return;
  renderCupWeek();
  updateCupCountdown();
  const data = cup.data;
  const loading = !!cup.loading && !data;
  setHidden(R.cupLoading, !loading);
  if (loading) {
    setHidden(R.cupUnavailable, true); setHidden(R.cupContent, true); setHidden(R.cupPrev, true);
    return;
  }
  if (!data || !data.available) {
    setHidden(R.cupContent, true); setHidden(R.cupPrev, true); setHidden(R.cupUnavailable, false);
    let msgKey = 'cupNotConfigured';
    if (cup.error === 'network') msgKey = 'cupNetworkError';
    else if (data && data.error && data.error !== 'not_configured') msgKey = 'cupDbOffline';
    R.cupUnavailable.innerHTML = `<strong>${esc(t('cupUnavailableTitle'))}</strong><p>${esc(t(msgKey))}</p>`;
    return;
  }
  setHidden(R.cupUnavailable, true);
  setHidden(R.cupContent, false);
  renderCupPrev();
  renderCupYour();
  renderCupStandings();
}

async function loadCup() {
  if (!R.screenCup || R.screenCup.classList.contains('hidden')) return;
  const req = ++cup.reqId;
  cup.loading = true; cup.error = null; cup.data = null;
  renderCup();
  const base = apiBaseUrl();
  if (!base) {
    if (req === cup.reqId) { cup.loading = false; cup.error = 'network'; renderCup(); }
    return;
  }
  try {
    const ctrl = new AbortController();
    const to = setTimeout(() => { try { ctrl.abort(); } catch (e) { /* ignore */ } }, 9000);
    let res;
    try {
      res = await fetch(`${base}/api/tournament?country=${encodeURIComponent(profile.country)}`, { method: 'GET', cache: 'no-store', signal: ctrl.signal });
    } finally { clearTimeout(to); }
    if (!res.ok) throw new Error('http ' + res.status);
    const data = await res.json();
    if (req !== cup.reqId) return;
    cup.data = data && typeof data === 'object' ? data : null;
    cup.error = null;
  } catch (e) {
    if (req !== cup.reqId) return;
    cup.data = null; cup.error = 'network';
  } finally {
    if (req === cup.reqId) {
      cup.loading = false;
      if (R.screenCup && !R.screenCup.classList.contains('hidden')) renderCup();
    }
  }
}

function openCup() {
  if (mode === 'solo') return;
  sfx.play('ui');
  cup.data = null; cup.loading = true; cup.error = null; cup.lastRollover = 0;
  setHidden(R.menu, true);
  setHidden(R.screenCup, false);
  setAppScreen('menu');
  renderCup();
  loadCup();
  clearInterval(cup.timer);
  cup.timer = setInterval(updateCupCountdown, 1000);
}

function closeCup() {
  clearInterval(cup.timer); cup.timer = null;
  cup.reqId++;
  cup.loading = false;
  setHidden(R.screenCup, true);
  if (mode === 'attract') {
    setHidden(R.menu, false);
    setAppScreen('menu');
  }
  sfx.play('back');
}

/* ----------------------------------------------------------- UI bindings */
function on(node, event, fn, opts) { if (node) node.addEventListener(event, fn, opts); }
function closeHowto() { setHidden(R.modalHowto, true); sfx.play('back'); }

function selectCountry(id) {
  if (!COUNTRY_MAP[id] || profile.country === id) return;
  profile.country = id;
  saveProfile();
  sfx.play('ui');
  R.countryGrid.querySelectorAll('.country-item').forEach((el) => {
    const active = el.getAttribute('data-country') === id;
    el.classList.toggle('active', active);
    el.setAttribute('aria-selected', active ? 'true' : 'false');
  });
  R.selFlag.src = flagPath(id);
  setText(R.selCountryName, countryName(id, lang));
  updateCountryTheme();
  renderRecord();
  updateMpIdentity();
}

function bindUi() {
  on(R.btnLang, 'click', () => toggleLang());
  on(R.btnSound, 'click', () => toggleSound());
  on(R.btnFullscreen, 'click', () => { sfx.play('ui'); toggleFullscreen(); });
  on(document, 'fullscreenchange', updateFullscreenUi);
  on(document, 'webkitfullscreenchange', updateFullscreenUi);

  on(R.btnHowtoTop, 'click', () => { sfx.play('ui'); setHidden(R.modalHowto, false); });
  on(R.modalHowto, 'click', (e) => { if (e.target === R.modalHowto) closeHowto(); });
  on(R.btnShop, 'click', () => { sfx.play('ui'); openShop(); });
  on(R.modalShop, 'click', (e) => { if (e.target === R.modalShop) closeShop(); });
  on(R.shopSkinGrid, 'click', (e) => {
    const card = e.target && e.target.closest ? e.target.closest('[data-skin]') : null;
    if (card) equipSkin(card.getAttribute('data-skin'));
  });
  on(R.shopBoxRow, 'click', (e) => {
    const btn = e.target && e.target.closest ? e.target.closest('[data-box]') : null;
    if (btn) openBox(btn.getAttribute('data-box'));
  });
  document.querySelectorAll('[data-close]').forEach((btn) => {
    on(btn, 'click', () => {
      const id = btn.getAttribute('data-close');
      if (id === 'modal-howto') closeHowto();
      else if (id === 'modal-shop') closeShop();
      else if (id === 'screen-mp') mpCloseModal();
      else if (id === 'screen-cup') closeCup();
    });
  });

  /* main menu */
  on(R.nameInput, 'input', () => {
    const clean = sanitizeName(R.nameInput.value);
    if (profile.name !== clean) { profile.name = clean; saveProfile(); updateMpIdentity(); }
  });
  on(R.nameInput, 'change', () => { R.nameInput.value = profile.name; });
  on(R.nameInput, 'keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); R.nameInput.blur(); startSolo(); }
  });
  on(R.countrySearch, 'input', renderCountryGrid);
  on(R.countryGrid, 'click', (e) => {
    const item = e.target.closest ? e.target.closest('.country-item') : null;
    if (item) selectCountry(item.getAttribute('data-country'));
  });
  on(R.diffRow, 'click', (e) => {
    const btn = e.target.closest ? e.target.closest('.diff-btn') : null;
    if (!btn) return;
    const key = btn.getAttribute('data-diff');
    if (!DIFFICULTY[key] || profile.difficulty === key) return;
    profile.difficulty = key;
    saveProfile();
    sfx.play('ui');
    renderDifficulty();
  });
  on(R.btnSolo, 'click', () => { if (sfx) sfx.unlock(); startSolo(); });
  on(R.btnFriends, 'click', () => { sfx.play('ui'); openMpModal(); });
  on(R.btnCup, 'click', openCup);
  on(R.btnShare, 'click', shareGame);
  on(R.btnResultShare, 'click', () => { if (resultCtx) shareResult(); else shareGame(); });
  on(R.shareCard, 'click', () => { if (resultCtx) shareResult(); });
  on(R.shareCard, 'keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (resultCtx) shareResult(); }
  });

  /* pause overlay */
  on(R.btnPause, 'click', (e) => { e.stopPropagation(); togglePause(); });
  on(R.btnResume, 'click', resumeFromPause);
  on(R.btnPauseRestart, 'click', () => { paused = false; setHidden(R.screenPause, true); sfx.play('ui'); startSolo(); });
  on(R.btnPauseSound, 'click', toggleSound);
  on(R.btnPauseLang, 'click', toggleLang);
  on(R.btnPauseQuit, 'click', () => { sfx.play('back'); toMenu(); });

  /* result overlay */
  on(R.btnAgain, 'click', onResultAgain);
  on(R.btnResultMenu, 'click', onResultMenu);
  on(R.btnResultLobby, 'click', onResultLobby);

  /* multiplayer modal */
  on(R.btnCreateRoom, 'click', mpCreateRoom);
  on(R.btnJoinRoom, 'click', () => mpJoinByCode(R.mpCodeInput.value));
  on(R.mpCodeInput, 'input', () => {
    const v = normalizeCode(R.mpCodeInput.value);
    if (R.mpCodeInput.value !== v) R.mpCodeInput.value = v;
  });
  on(R.mpCodeInput, 'keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); mpJoinByCode(R.mpCodeInput.value); }
  });
  on(R.btnMpCancel, 'click', mpCancelConnect);
  on(R.screenMp, 'click', (e) => { if (e.target === R.screenMp) mpCloseModal(); });
  on(R.screenCup, 'click', (e) => { if (e.target === R.screenCup) closeCup(); });
  on(R.mpServerInput, 'input', () => {
    clearTimeout(mp.checkTimer);
    mp.checkTimer = setTimeout(() => {
      profile.server = String(R.mpServerInput.value || '').trim();
      saveProfile();
      runServerCheck();
    }, 520);
  });
  on(R.mpServerInput, 'keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); runServerCheck(); } });
  on(R.lobbyBots, 'change', () => {
    if (!netClient || !mp.room) return;
    if (mp.room.hostId !== mp.selfId) { renderLobby(mp.room); return; }
    sfx.play('ui');
    netClient.send({ t: 'setBots', on: R.lobbyBots.checked });
  });
  on(R.lobbyLong, 'change', () => {
    if (!netClient || !mp.room) return;
    if (mp.room.hostId !== mp.selfId) { renderLobby(mp.room); return; }
    sfx.play('ui');
    netClient.send({ t: 'setLongPlay', on: R.lobbyLong.checked });
  });
  on(R.btnStartMatch, 'click', mpStartMatch);
  on(R.btnLeaveRoom, 'click', () => { sfx.play('back'); toMenu(); });
  on(R.btnCopyCode, 'click', () => { if (mp.room) copyText(mp.room.code, t('copied')); });
  on(R.btnCopyLink, 'click', () => { if (mp.room) copyText(buildInviteLink(mp.room.code), t('copied')); });
  on(R.lobbyInviteLink, 'focus', () => { try { R.lobbyInviteLink.select(); } catch (e) { /* ignore */ } });
}

/* ------------------------------------------------------- controls (input) */
let joyPid = null;
function updateJoyFromEvent(e) {
  const rect = R.joystick.getBoundingClientRect();
  const cx = rect.left + rect.width / 2, cy = rect.top + rect.height / 2;
  let dx = e.clientX - cx, dy = e.clientY - cy;
  const maxR = Math.max(24, rect.width * 0.36);
  const d = Math.hypot(dx, dy);
  if (d > maxR) { dx = (dx / d) * maxR; dy = (dy / d) * maxR; }
  joy.x = dx / maxR; joy.y = dy / maxR;
  if (Math.hypot(joy.x, joy.y) > 0.12) setMoveDir(joy.x, joy.y);
  R.joystickKnob.style.transform = `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px)`;
}

function bindActionButton(btn, onDown) {
  if (!btn) return;
  on(btn, 'pointerdown', (e) => {
    e.preventDefault(); e.stopPropagation();
    btn.classList.add('pressed');
    try { btn.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    onDown();
  });
  const up = () => btn.classList.remove('pressed');
  on(btn, 'pointerup', up); on(btn, 'pointercancel', up); on(btn, 'lostpointercapture', up);
  on(btn, 'contextmenu', (e) => e.preventDefault());
}

function onKeyDown(e) {
  if (R.modalShop && !R.modalShop.classList.contains('hidden')) {
    if (e.code === 'Escape') { closeShop(); e.preventDefault(); }
    return;
  }
  if (!R.modalHowto.classList.contains('hidden')) {
    if (e.code === 'Escape') { closeHowto(); e.preventDefault(); }
    return;
  }
  if (R.screenCup && !R.screenCup.classList.contains('hidden')) {
    if (e.code === 'Escape') { closeCup(); e.preventDefault(); }
    return;
  }
  if (!R.screenMp.classList.contains('hidden')) {
    if (e.code === 'Escape') {
      if (!R.mpConnecting.classList.contains('hidden')) mpCancelConnect(); else mpCloseModal();
      e.preventDefault();
    }
    return;
  }
  if (e.code === 'Escape' || e.code === 'KeyP') {
    if (paused) { resumeFromPause(); e.preventDefault(); return; }
    if (canControl()) { togglePause(); e.preventDefault(); return; }
  }
  const tag = e.target && e.target.tagName;
  const typing = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
  if (typing || paused || !canControl()) return;
  if (MOVE_CODES[e.code]) { keys.add(e.code); e.preventDefault(); return; }
  if (e.code === 'Space') { if (!e.repeat) dashQueued = true; e.preventDefault(); return; }
  if (e.code === 'KeyE' || e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
    if (!e.repeat) shieldQueued = true;
    e.preventDefault();
  }
}

function bindControls() {
  on(window, 'pointermove', (e) => {
    if (swipe.active && e.pointerId === swipe.id) {
      const dx = e.clientX - swipe.x, dy = e.clientY - swipe.y;
      if (Math.hypot(dx, dy) > 12) { swipe.moved = true; setMoveDir(dx, dy); }
      return;
    }
    if ((e.pointerType === 'mouse' || !e.pointerType) && canControl() && !paused && !isUiTarget(e)) {
      mouse.x = e.clientX; mouse.y = e.clientY; mouse.active = true;
      // Direction-only mouse steering: updates while the mouse moves, keeps the last heading when it stops.
      // Inside the 24px deadzone nothing changes; sharp backward flips use requestMouseDir's short confirm.
      const dx = mouse.x - aim.selfX, dy = mouse.y - aim.selfY;
      if (Math.hypot(dx, dy) >= MOUSE_DEADZONE) requestMouseDir(dx, dy);
      else clearPendingSteer();
    }
  }, { passive: true });
  on(R.canvas, 'pointerdown', (e) => {
    if (!canControl()) return;
    if (e.pointerType === 'touch' || e.pointerType === 'pen') {
      e.preventDefault();
      swipe.active = true; swipe.id = e.pointerId; swipe.x = e.clientX; swipe.y = e.clientY; swipe.moved = false;
      try { R.canvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      return;
    }
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    dashQueued = true;
  });
  const endSwipe = (e) => {
    if (!swipe.active || (e && e.pointerId !== swipe.id)) return;
    const wasMoved = swipe.moved;
    swipe.active = false; swipe.id = null; swipe.moved = false;
    if (!wasMoved && canControl()) dashQueued = true;
  };
  on(R.canvas, 'pointerup', endSwipe);
  on(R.canvas, 'pointercancel', endSwipe);
  on(R.canvas, 'lostpointercapture', endSwipe);
  on(R.canvas, 'contextmenu', (e) => e.preventDefault());

  on(window, 'keydown', onKeyDown);
  on(window, 'keyup', (e) => { keys.delete(e.code); });
  on(window, 'blur', () => { keys.clear(); resetJoystick(); swipe.active = false; swipe.id = null; });

  on(R.joystick, 'pointerdown', (e) => {
    if (paused) return;
    e.preventDefault(); e.stopPropagation();
    joy.active = true; joy.id = e.pointerId; joyPid = e.pointerId;
    try { R.joystick.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    updateJoyFromEvent(e);
  });
  on(R.joystick, 'pointermove', (e) => {
    if (!joy.active || e.pointerId !== joyPid) return;
    e.preventDefault();
    updateJoyFromEvent(e);
  });
  const endJoy = (e) => {
    if (e && joyPid != null && e.pointerId !== joyPid) return;
    joyPid = null;
    resetJoystick();
  };
  on(R.joystick, 'pointerup', endJoy);
  on(R.joystick, 'pointercancel', endJoy);
  on(R.joystick, 'lostpointercapture', endJoy);
  on(R.joystick, 'contextmenu', (e) => e.preventDefault());

  bindActionButton(R.touchDash, () => { if (canControl()) dashQueued = true; });
  bindActionButton(R.touchShield, () => { if (canControl()) shieldQueued = true; });
}

function bindAudioUnlock() {
  const unlock = () => { if (sfx) sfx.unlock(); };
  on(window, 'pointerdown', unlock, { passive: true });
  on(window, 'keydown', unlock, { passive: true });
  on(window, 'touchstart', unlock, { passive: true });
}

/* ------------------------------------------------------------------- loop */
let lastFrame = 0;
function frame(now) {
  requestAnimationFrame(frame);
  if (!renderer) return;
  if (!lastFrame) lastFrame = now;
  let dt = (now - lastFrame) / 1000;
  lastFrame = now;
  if (!(dt > 0)) dt = 0;
  if (dt > 0.1) dt = 0.1;

  if (mode === 'attract') {
    updateAttract(dt);
  } else if (mode === 'solo') {
    if (sim) {
      if (!paused && sim.state === 'playing') updateSolo(dt);
      const adt = paused ? 0 : dt;
      renderer.stepFx(adt);
      renderer.render(sim, { attract: false }, adt);
      renderer.renderMinimap(R.minimap, sim, 'me');
      if (!paused && sim.state === 'playing') paintSoloHud();
    }
  } else if (mode === 'mp') {
    updateMp(dt);
  }
  // Soft, throttled warning tone when a rival closes on our live trail; tighter when inside cut range.
  if ((mode === 'solo' || mode === 'mp') && canControl() && !paused) {
    const crit = !!renderer.trailCritical;
    const near = renderer.trailDanger > 0.5;
    const gap = crit ? 1250 : 2600;
    if ((crit || near) && now - dangerSfxAt > gap) {
      dangerSfxAt = now;
      sfx.play('danger', { critical: crit });
    }
  }
}

/* -------------------------------------------------------------------- boot */
async function boot() {
  profile = loadProfile();
  playerToken = loadPlayerToken();
  IS_TOUCH = detectTouch();
  if (IS_TOUCH) R.app.classList.add('touch');
  sfx = new Sfx();
  renderer = new Renderer(R.canvas);
  applyLocalSkin();
  updateShopBalance();
  bindUi();
  bindControls();
  bindAudioUnlock();

  R.loadingText.textContent = makeT(profile.lang)('loadingFlags');
  setHidden(R.loading, false);
  await loadFlags();
  setHidden(R.loading, true);

  R.nameInput.value = profile.name;
  mpShowView('connect');
  applyLang(profile.lang, true);
  newAttractSim();
  requestAnimationFrame(frame);

  // Invite links: ?room=CODE (and optionally &server=wss://…)
  let auto = null;
  try {
    const p = new URLSearchParams(location.search);
    const code = normalizeCode(p.get('room'));
    if (validRoomCode(code)) auto = code;
  } catch (e) { auto = null; }
  if (auto) openMpModal({ autoJoin: auto });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { clearInputs(); keys.clear(); lastFrame = 0; }
  });
}

boot().catch((err) => {
  console.error('NATIONS.IO failed to start:', err);
  if (R.loadingText) R.loadingText.textContent = String((err && err.message) || err);
});
