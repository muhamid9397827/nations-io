/* Cosmetic flag-holder skins and loot crates.
 * Everything here is purely visual: no skin changes speed, collision, energy, land or scoring. */

export const RARITIES = {
  starter: { id: 'starter', weight: 0, color: '#9fb6d4', refund: 0, labelKey: 'rarity_starter' },
  common: { id: 'common', weight: 60, color: '#8fd3ff', refund: 25, labelKey: 'rarity_common' },
  rare: { id: 'rare', weight: 28, color: '#6ff0b8', refund: 55, labelKey: 'rarity_rare' },
  epic: { id: 'epic', weight: 10, color: '#c79bff', refund: 120, labelKey: 'rarity_epic' },
  legendary: { id: 'legendary', weight: 2, color: '#ffd166', refund: 240, labelKey: 'rarity_legendary' },
};

export const SKINS = [
  {
    id: 'classic', rarity: 'starter',
    frameA: '#e6fbff', frameB: '#63d9ff', glow: 'rgba(125, 243, 255, 0.78)',
    trail: '#eafcff', trailGlow: '#7df3ff', accent: '#7df3ff', bgA: '#16324c', bgB: '#08172c',
  },
  {
    id: 'sand', rarity: 'common',
    frameA: '#ffe3a8', frameB: '#d99a3c', glow: 'rgba(255, 209, 102, 0.75)',
    trail: '#ffe4a8', trailGlow: '#ffbf58', accent: '#ffcf70', bgA: '#4a3317', bgB: '#1b1208',
  },
  {
    id: 'ocean', rarity: 'common',
    frameA: '#c4f0ff', frameB: '#49b8f5', glow: 'rgba(79, 209, 255, 0.75)',
    trail: '#cdf3ff', trailGlow: '#4fd1ff', accent: '#4fd1ff', bgA: '#0f3550', bgB: '#071827',
  },
  {
    id: 'forest', rarity: 'common',
    frameA: '#c9ffd9', frameB: '#52cf7e', glow: 'rgba(91, 224, 143, 0.75)',
    trail: '#d4ffe0', trailGlow: '#5be08f', accent: '#5be08f', bgA: '#123a26', bgB: '#07190f',
  },
  {
    id: 'neon', rarity: 'rare',
    frameA: '#ff9df7', frameB: '#5ef2ff', glow: 'rgba(255, 92, 244, 0.8)',
    trail: '#ffd3fb', trailGlow: '#ff5cf4', accent: '#ff7df2', bgA: '#33134a', bgB: '#0a0c22',
  },
  {
    id: 'flame', rarity: 'rare',
    frameA: '#ffd0a1', frameB: '#ff7a36', glow: 'rgba(255, 138, 61, 0.8)',
    trail: '#ffe0b8', trailGlow: '#ff8a3d', accent: '#ffb05a', bgA: '#4a1a0e', bgB: '#1d0906',
  },
  {
    id: 'frost', rarity: 'rare',
    frameA: '#f2fdff', frameB: '#8ed8ff', glow: 'rgba(191, 233, 255, 0.8)',
    trail: '#f4fdff', trailGlow: '#a9e6ff', accent: '#bfe9ff', bgA: '#1a3a54', bgB: '#0a1726',
  },
  {
    id: 'shadow', rarity: 'epic',
    frameA: '#d8c8ff', frameB: '#7a55e0', glow: 'rgba(155, 123, 255, 0.82)',
    trail: '#e2d8ff', trailGlow: '#9b7bff', accent: '#b79bff', bgA: '#22163f', bgB: '#07060f',
  },
  {
    id: 'royal', rarity: 'epic',
    frameA: '#ffe7a3', frameB: '#3f6dff', glow: 'rgba(255, 209, 102, 0.85)',
    trail: '#fff0c2', trailGlow: '#ffd166', accent: '#ffd166', bgA: '#1a2a6a', bgB: '#0a0f2a',
  },
  {
    id: 'aurora', rarity: 'legendary', rainbow: true,
    frameA: '#a8ffe4', frameB: '#c08bff', glow: 'rgba(141, 255, 210, 0.85)',
    trail: '#d8fff2', trailGlow: '#b07dff', accent: '#8dffd2', bgA: '#132a4c', bgB: '#160a2e',
  },
  {
    id: 'champion', rarity: 'legendary', crowned: true,
    frameA: '#fff4c9', frameB: '#ffb03a', glow: 'rgba(255, 214, 120, 0.9)',
    trail: '#fff6d8', trailGlow: '#ffc85a', accent: '#ffe08a', bgA: '#4a2f0c', bgB: '#1a0e04',
  },
];

export const SKIN_MAP = Object.fromEntries(SKINS.map((s) => [s.id, s]));
export const DEFAULT_SKIN_ID = 'classic';

export const BOXES = [
  {
    id: 'bronze', cost: 60, odds: { common: 70, rare: 25, epic: 5, legendary: 0 },
    colors: ['#d99a5b', '#8a5a2e'], glow: 'rgba(217, 154, 91, 0.45)', guaranteeNew: false,
  },
  {
    id: 'silver', cost: 160, odds: { common: 20, rare: 55, epic: 22, legendary: 3 },
    colors: ['#dfeaf7', '#8ea4c2'], glow: 'rgba(200, 225, 255, 0.5)', guaranteeNew: false,
  },
  {
    id: 'gold', cost: 340, odds: { common: 0, rare: 28, epic: 52, legendary: 20 },
    colors: ['#ffe08a', '#ff9f43'], glow: 'rgba(255, 209, 102, 0.6)', guaranteeNew: true,
  },
];
export const BOX_MAP = Object.fromEntries(BOXES.map((b) => [b.id, b]));

/* Pick one crate reward. Duplicates convert into coins; the gold crate guarantees a new skin
 * whenever any eligible skin is still locked. `rng` is injectable for deterministic behaviour. */
export function rollBox(boxId, ownedIds, rng = Math.random) {
  const box = BOX_MAP[boxId];
  if (!box) return null;
  const owned = ownedIds instanceof Set ? ownedIds : new Set(ownedIds || []);
  const rarities = Object.keys(box.odds).filter((r) => box.odds[r] > 0);
  const pickRarity = () => {
    const total = rarities.reduce((n, r) => n + box.odds[r], 0);
    let roll = rng() * total;
    for (const r of rarities) { roll -= box.odds[r]; if (roll <= 0) return r; }
    return rarities[rarities.length - 1];
  };
  const rollSkinOfRarity = (rarity) => {
    const pool = SKINS.filter((s) => s.rarity === rarity);
    return pool[Math.min(pool.length - 1, Math.floor(rng() * pool.length))];
  };
  let rarity = pickRarity();
  let skin = rollSkinOfRarity(rarity);
  const isDup = owned.has(skin.id);
  if (isDup && box.guaranteeNew) {
    // Gold crate: prefer any still-locked skin from the crate's eligible rarities.
    const locked = SKINS.filter((s) => rarities.includes(s.rarity) && !owned.has(s.id));
    if (locked.length) {
      skin = locked[Math.min(locked.length - 1, Math.floor(rng() * locked.length))];
      return { skinId: skin.id, rarity: skin.rarity, duplicate: false, refund: 0 };
    }
  }
  const duplicate = owned.has(skin.id);
  return {
    skinId: skin.id,
    rarity: skin.rarity,
    duplicate,
    refund: duplicate ? (RARITIES[skin.rarity] ? RARITIES[skin.rarity].refund : 0) : 0,
  };
}

/* Normalise saved profile cosmetic data (used by loadProfile). */
export function normalizeCosmetics(rawCoins, rawSkins, rawSkin, rawBoxes) {
  const owned = [DEFAULT_SKIN_ID];
  if (Array.isArray(rawSkins)) {
    for (const id of rawSkins) if (SKIN_MAP[id] && !owned.includes(id)) owned.push(id);
  }
  const skin = SKIN_MAP[rawSkin] && owned.includes(rawSkin) ? rawSkin : DEFAULT_SKIN_ID;
  return {
    coins: Math.max(0, Math.floor(Number(rawCoins) || 0)),
    skins: owned,
    skin,
    boxesOpened: Math.max(0, Math.floor(Number(rawBoxes) || 0)),
  };
}
