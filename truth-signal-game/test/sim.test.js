import test from 'node:test';
import assert from 'node:assert/strict';
import { applyCharacterLoadout, applyUpgrade, createPlayer, createRng, formatTime, makeRunSave, normalizeCharacterLoadout, resolveDamage, rollUpgradeChoices, validateRunSave } from '../src/sim.js';

test('seeded random streams are deterministic', () => {
  const a = createRng(4271); const b = createRng(4271);
  assert.deepEqual(Array.from({ length: 8 }, a), Array.from({ length: 8 }, b));
});

test('upgrade choices are unique and deterministic', () => {
  const a = rollUpgradeChoices(createRng(99), [], 3);
  const b = rollUpgradeChoices(createRng(99), [], 3);
  assert.deepEqual(a.map(x => x.id), b.map(x => x.id));
  assert.equal(new Set(a.map(x => x.id)).size, 3);
});

test('upgrades atomically alter player progression', () => {
  const player = createPlayer('peter');
  const before = player.damage;
  applyUpgrade(player, 'razor');
  assert.equal(player.level, 2);
  assert.equal(player.upgrades.at(-1), 'razor');
  assert.ok(player.damage > before);
});

test('character-exclusive loadouts validate compatibility and apply atomically', () => {
  const fallback = normalizeCharacterLoadout('peter', { equipmentId: 'qman-q-core', skinId: 'missing', skillId: 'missing' });
  assert.equal(fallback.equipmentId, 'peter-truth-lantern');
  const player = createPlayer('qman');
  const beforeSpeed = player.speed;
  applyCharacterLoadout(player, { equipmentId: 'qman-question-cape', skinId: 'qman-cyan', skillId: 'qman-why-rush' });
  assert.equal(player.skillId, 'qman-why-rush');
  assert.equal(player.skinId, 'qman-cyan');
  assert.ok(player.speed > beforeSpeed);
});

test('critical damage reports both amount and state', () => {
  assert.deepEqual(resolveDamage(50, 1, 2, () => 0), { amount: 100, critical: true });
  assert.deepEqual(resolveDamage(50, 0, 2, () => 1), { amount: 50, critical: false });
});

test('run saves validate and malformed data is rejected', () => {
  const run = { seed: 7, wave: 2, score: 1200, elapsed: 22, player: createPlayer('guitarman') };
  const save = makeRunSave(run);
  assert.equal(validateRunSave(save)?.archetypeId, 'guitarman');
  assert.equal(save.loadout.skillId, 'guitar-joy-chorus');
  assert.equal(validateRunSave({ ...save, wave: 99 }), null);
  assert.equal(validateRunSave({ ...save, version: -1 }), null);
});

test('time formatting is stable at boundaries', () => {
  assert.equal(formatTime(0), '00:00');
  assert.equal(formatTime(61.9), '01:01');
});
