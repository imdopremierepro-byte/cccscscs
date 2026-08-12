import { ARCHETYPES, CHARACTER_LOADOUTS, DEFAULT_LOADOUTS, SAVE_VERSION, UPGRADES } from './content.js';

export function createRng(seed = 1) {
  let state = (Number(seed) || 1) >>> 0;
  return () => {
    state += 0x6d2b79f5;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function normalizeCharacterLoadout(archetypeId, selection = {}) {
  const options = CHARACTER_LOADOUTS[archetypeId] ?? CHARACTER_LOADOUTS.peter;
  const defaults = DEFAULT_LOADOUTS[archetypeId] ?? DEFAULT_LOADOUTS.peter;
  return {
    equipmentId: options.equipment.some(item => item.id === selection?.equipmentId) ? selection.equipmentId : defaults.equipmentId,
    skinId: options.skins.some(item => item.id === selection?.skinId) ? selection.skinId : defaults.skinId,
    skillId: options.skills.some(item => item.id === selection?.skillId) ? selection.skillId : defaults.skillId,
  };
}

export function applyCharacterLoadout(player, selection = {}) {
  const options = CHARACTER_LOADOUTS[player.archetypeId] ?? CHARACTER_LOADOUTS.peter;
  const normalized = normalizeCharacterLoadout(player.archetypeId, selection);
  const equipment = options.equipment.find(item => item.id === normalized.equipmentId);
  const skin = options.skins.find(item => item.id === normalized.skinId);
  const skill = options.skills.find(item => item.id === normalized.skillId);
  if (!equipment || !skin || !skill) throw new Error('Invalid character loadout');

  const next = { ...player, ...normalized, skinFilter: skin.filter, auraColor: skin.aura, specialCooldown: skill.cooldown };
  const mods = equipment.mods ?? {};
  if (mods.maxHpAdd) { next.maxHp += mods.maxHpAdd; next.hp += mods.maxHpAdd; }
  if (mods.damageMul) next.damage *= mods.damageMul;
  if (mods.speedMul) next.speed *= mods.speedMul;
  if (mods.attackRateMul) next.attackRate *= mods.attackRateMul;
  if (mods.specialCooldownMul) next.specialCooldown *= mods.specialCooldownMul;
  if (mods.dashCooldownMul) next.dashCooldown *= mods.dashCooldownMul;
  if (mods.areaMul) next.area *= mods.areaMul;
  if (mods.critAdd) next.crit = Math.min(.75, next.crit + mods.critAdd);
  Object.assign(next, equipment.traits ?? {});
  Object.assign(player, next);
  return player;
}

export function createPlayer(archetypeId = 'peter', loadout = null) {
  const base = ARCHETYPES[archetypeId] ?? ARCHETYPES.peter;
  const player = {
    archetypeId: base.id,
    x: 0, y: 0, vx: 0, vy: 0,
    hp: base.hp, maxHp: base.hp, speed: base.speed,
    attackRate: base.attackRate, damage: base.damage, range: base.range,
    specialCooldown: base.specialCooldown, dashCooldown: base.dashCooldown,
    crit: 0.08, critDamage: 1.8, multishot: 0, leech: 0, area: 1,
    dashAmp: false, upgrades: [], level: 1,
  };
  return applyCharacterLoadout(player, loadout ?? DEFAULT_LOADOUTS[base.id]);
}

export function applyUpgrade(player, upgradeId) {
  const upgrade = UPGRADES.find(item => item.id === upgradeId);
  if (!upgrade) throw new Error(`Unknown upgrade: ${upgradeId}`);
  upgrade.apply(player);
  player.upgrades.push(upgradeId);
  player.level += 1;
  return player;
}

export function rollUpgradeChoices(rng, owned = [], count = 3) {
  const weighted = UPGRADES.flatMap(item => {
    const weight = item.rarity === 'COMMON' ? 5 : item.rarity === 'RARE' ? 3 : 1;
    const repeatPenalty = owned.filter(id => id === item.id).length;
    return Array(Math.max(1, weight - repeatPenalty)).fill(item);
  });
  const result = [];
  while (result.length < count && result.length < UPGRADES.length) {
    const candidate = weighted[Math.floor(rng() * weighted.length)];
    if (!result.some(item => item.id === candidate.id)) result.push(candidate);
  }
  return result;
}

export function resolveDamage(base, critChance, critMultiplier, rng) {
  const critical = rng() < critChance;
  return { amount: Math.round(base * (critical ? critMultiplier : 1)), critical };
}

export function makeRunSave(run) {
  return {
    version: SAVE_VERSION,
    savedAt: Date.now(),
    seed: run.seed,
    wave: run.wave,
    waveTime: run.waveTime,
    score: run.score,
    elapsed: run.elapsed,
    truthSignal: run.truthSignal?.value ?? 8,
    archetypeId: run.player.archetypeId,
    loadout: {
      equipmentId: run.player.equipmentId,
      skinId: run.player.skinId,
      skillId: run.player.skillId,
    },
    player: {
      hp: run.player.hp,
      maxHp: run.player.maxHp,
      speed: run.player.speed,
      attackRate: run.player.attackRate,
      damage: run.player.damage,
      range: run.player.range,
      specialCooldown: run.player.specialCooldown,
      dashCooldown: run.player.dashCooldown,
      crit: run.player.crit,
      critDamage: run.player.critDamage,
      multishot: run.player.multishot,
      leech: run.player.leech,
      area: run.player.area,
      dashAmp: run.player.dashAmp,
      barrier: run.player.barrier ?? 0,
      upgrades: [...run.player.upgrades],
      level: run.player.level,
    },
  };
}

export function validateRunSave(value) {
  if (!value || value.version !== SAVE_VERSION || !ARCHETYPES[value.archetypeId]) return null;
  if (!Number.isFinite(value.wave) || value.wave < 1 || value.wave > 3) return null;
  if (!value.player || !Number.isFinite(value.player.hp) || !Array.isArray(value.player.upgrades)) return null;
  return value;
}

export function formatTime(seconds) {
  const safe = Math.max(0, Math.floor(seconds));
  return `${String(Math.floor(safe / 60)).padStart(2, '0')}:${String(safe % 60).padStart(2, '0')}`;
}
