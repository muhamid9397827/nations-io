/*
 * Shared multiplayer protocol helpers used by the browser client and the
 * authoritative Node.js room server. Keeping the wire format in one module
 * prevents client/server drift.
 */

export const MP = {
  TARGET_TOTAL: 16, // humans + bots per arena (when bots are enabled)
  MAX_HUMANS: 12,
  SNAP_HZ: 20,
  TICK_HZ: 60,
  INTERP_MS: 90, // client-side interpolation delay
  INPUT_HZ: 30,
  CODE_LEN: 6,
  CODE_ALPHABET: 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789',
  MAX_NAME: 14,
  MAX_MESSAGE_BYTES: 4096,
  PLAYER_FIELDS: 24,
};

const r2 = (v) => Math.round((Number(v) || 0) * 100) / 100;
const r3 = (v) => Math.round((Number(v) || 0) * 1000) / 1000;

/* Compact player tuple for snapshots (sent ~20 times per second). */
export function encodePlayer(p) {
  return [
    p.id, p.name, p.country,
    r2(p.x), r2(p.y), r2(p.vx), r2(p.vy), r2(p.radius),
    r2(p.energy), p.alive ? 1 : 0,
    r2(p.shield), r2(p.shieldCd), r2(p.dashCd), r2(p.dashTime), r3(p.dashDx), r3(p.dashDy),
    r2(p.overdrive), r2(p.aegis), r2(p.magnet), r3(p.hitFlash),
    p.place || 0, p.kills || 0, p.isBot ? 1 : 0,
    p.cells || 0,
  ];
}

export function decodePlayer(a) {
  return {
    id: a[0], name: a[1], country: a[2],
    x: a[3], y: a[4], vx: a[5], vy: a[6], radius: a[7],
    energy: a[8], alive: !!a[9],
    shield: a[10], shieldCd: a[11], dashCd: a[12], dashTime: a[13], dashDx: a[14], dashDy: a[15],
    overdrive: a[16], aegis: a[17], magnet: a[18], hitFlash: a[19],
    place: a[20], kills: a[21], isBot: !!a[22], cells: a[23] || 0,
  };
}

export function encodeOrb(o) {
  return [o.id, r2(o.x), r2(o.y), o.type, o.value, o.temp ? 1 : 0, r2(o.life || 0), r3(o.phase || 0)];
}

export function decodeOrb(a) {
  return { id: a[0], x: a[1], y: a[2], type: a[3], value: a[4], temp: !!a[5], life: a[6], phase: a[7] };
}

/* Full territory grid as compact run-length pairs [count, ownerCode, ...]. */
export function encodeTerritoryRLE(owner) {
  const out = [];
  let cur = owner.length ? owner[0] : 0, cnt = 0;
  for (let i = 0; i < owner.length; i++) {
    const v = owner[i];
    if (v === cur) cnt++;
    else { out.push(cnt, cur); cur = v; cnt = 1; }
  }
  if (cnt) out.push(cnt, cur);
  return out;
}

export function decodeTerritoryRLE(rle, out) {
  let idx = 0;
  for (let k = 0; k + 1 < rle.length && idx < out.length; k += 2) {
    const cnt = rle[k], v = rle[k + 1];
    const end = Math.min(out.length, idx + cnt);
    for (; idx < end; idx++) out[idx] = v;
  }
  return idx;
}

export function normalizeCode(raw) {
  return String(raw || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, MP.CODE_LEN);
}

export function validRoomCode(code) {
  return typeof code === 'string' && /^[A-Z2-9]{6}$/.test(code) && [...code].every((c) => MP.CODE_ALPHABET.includes(c));
}
