import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import * as w from './world.mjs';
import { Tagger, getLetter } from '../scripts/tagger.mjs';
import { cleanUp } from '../scripts/migration.mjs';

let scene, combat;
const { MODULE } = w;
const run = async () => { await Tagger._run(); clearTimeout(Tagger._timer); };
const add = (name, options, combatantOptions) => {
  const token = w.addToken(scene, name, options);
  return { token, combatant: w.addCombatant(combat, token, combatantOptions) };
};
const letters = () => scene.tokens.contents.map(t => getLetter(t) ?? '-').join('');

beforeEach(() => {
  w.reset();
  Tagger._writingPasses = 0;
  scene = w.addScene();
  combat = w.addCombat();
});

test('writes everything in one operation, then nothing', async () => {
  for (let i = 0; i < 10; i++) add('Rat');
  await run();
  assert.equal(letters(), 'ABCDEFGHIJ');
  await run();
  assert.deepEqual(w.writes, ['update Token ×10']);
});

test('numbered and linked tokens of one actor', async () => {
  const goblin = w.addActor('Goblin');
  const wolf = w.addActor('Wolf');
  for (let i = 1; i < 3; i++) add(`Goblin (${i})`, { actor: goblin });
  for (let i = 1; i < 3; i++) add('Wolf', { actor: wolf, actorLink: true });
  await run();
  assert.equal(w.names(scene), 'Goblin (1) [A], Goblin (2) [B], Wolf [C], Wolf [D]');
  await run();
  assert.equal(w.writes.length, 1);
});

test('30 enemies keep their letters when one leaves', async () => {
  const rats = Array.from({ length: 30 }, () => add('Rat'));
  await run();
  assert.equal(rats[29].token._source.name, 'Rat [AD]');
  combat.combatants.delete(rats[1].combatant.id);
  await run();
  assert.equal(rats[1].token._source.name, 'Rat');
  assert.equal(rats[29].token._source.name, 'Rat [AD]');
  assert.equal(w.writes.at(-1), 'update Token ×1');
});

test('an enemy that turns friendly loses its letter', async () => {
  add('Orc'); const second = add('Orc'); add('Orc');
  await run();
  second.token.disposition = 1;
  add('Orc');
  await run();
  assert.equal(w.names(scene), 'Orc [A], Orc, Orc [C], Orc [B]');
});

test('renamed tokens keep their letter', async () => {
  const [first, second] = [add('Goblin'), add('Goblin')];
  await run();
  first.token._source.name = 'Boss';
  second.token._source.name = 'Chief [B]';
  await run();
  assert.equal(w.names(scene), 'Boss, Chief [B]');
  assert.equal(letters(), 'AB');
  game.combats.delete(combat.id);
  await run();
  assert.equal(w.names(scene), 'Boss, Chief');
  assert.deepEqual(first.token.flags, {});
});

test('neutral and hidden creatures follow their settings', async () => {
  add('Rat'); add('Rat'); add('Rat', { disposition: 0 });
  const hidden = add('Rat', { hidden: true }, { hidden: true });
  Object.assign(w.settings, { includeNeutral: false, includeHidden: false });
  await run();
  assert.equal(letters(), 'AB--');
  hidden.token.hidden = false;
  await run();
  assert.equal(letters(), 'AB-C');
  hidden.token.hidden = true;
  await run();
  assert.equal(letters(), 'AB-C', 'players know its letter already');
});

test('ending combat restores names, also on other scenes and after a missed event', async () => {
  add('Subject [X]'); add('Rat'); add('Rat');
  w.addCombatant(combat, w.addToken(w.addScene(), 'Rat'));
  await run();
  assert.equal(w.names(scene), 'Subject [X], Rat [A], Rat [B]');
  game.combats.delete(combat.id);
  await run();
  assert.equal(w.names(scene), 'Subject [X], Rat, Rat');
  assert.equal(letters(), '---');
  assert.equal(w.names(game.scenes.contents[1]), 'Rat');
});

test('without restoring, letters stay until the cleanup', async () => {
  w.settings.restoreOnCombatEnd = false;
  add('Rat'); add('Rat');
  w.addToken(scene, 'Goblin [B]', { actor: w.addActor('Goblin') });
  w.addToken(scene, 'Subject [X]', { actor: w.addActor('Subject [X]') });
  await run();
  game.combats.delete(combat.id);
  await run();
  assert.equal(w.names(scene), 'Rat [A], Rat [B], Goblin [B], Subject [X]');
  assert.equal(await cleanUp(), 3);
  assert.equal(w.names(scene), 'Rat, Rat, Goblin, Subject [X]');
});

test('turning the module off clears running combats only if names are restored', async () => {
  add('Rat'); add('Rat');
  await run();
  Object.assign(w.settings, { enabled: false, restoreOnCombatEnd: false });
  await run();
  assert.equal(letters(), 'AB');
  w.settings.restoreOnCombatEnd = true;
  await run();
  assert.equal(w.names(scene), 'Rat, Rat');
});

test('a failed write is tried again', async () => {
  add('Rat'); add('Rat');
  w.failNext.token = true;
  await run();
  assert.equal(letters(), '--');
  await run();
  assert.equal(letters(), 'AB');
});

test('migrates tags of older versions', async () => {
  w.settings.dataVersion = 0;
  const effect = (letter, i) => ({ _id: `e${i}${letter}`, flags: { [MODULE]: { combatLetter: letter } } });
  const flags = letter => ({ [MODULE]: { combatLetter: letter, originalName: 'Rat' } });
  add('Rat [A]', { effects: [effect('A', 1)] }, { flags: flags('A'), name: 'Rat [A]' });
  add('Rat [C]', { effects: [effect('C', 2)] }, { flags: flags('C'), name: 'Captain [C]' });
  add('Boss', { effects: [effect('D', 3)], actor: w.addActor('Rat') }, { flags: flags('D') });
  w.addToken(scene, 'Rat [B]', { effects: [effect('B', 4)] });
  const wolf = w.addActor('Wolf', { effects: [effect('B', 5)] });
  w.addToken(scene, 'Wolf [A]', { actor: wolf, actorLink: true });
  add('Subject [X]');
  await run();
  assert.equal(w.names(scene), 'Rat [A], Rat [C], Boss, Rat, Wolf, Subject [X]');
  assert.equal(letters(), 'ACD---');
  assert.deepEqual(combat.combatants.contents.map(c => c._source.name), ['', 'Captain', '', '']);
  assert.ok(combat.combatants.contents.every(c => !c.flags[MODULE]));
  assert.ok(scene.tokens.contents.every(t => !t._source.delta.effects.length));
  assert.equal(wolf.effects.size, 0);
  assert.equal(w.settings.dataVersion, 1);
});

test('a failed migration touches nothing else', async t => {
  t.mock.method(console, 'error', () => {});
  w.settings.dataVersion = 0;
  for (const l of 'AB') add(`Rat [${l}]`, {}, { flags: { [MODULE]: { combatLetter: l } } });
  w.failNext.token = true;
  await run();
  assert.equal(w.names(scene), 'Rat [A], Rat [B]');
  assert.equal(w.settings.dataVersion, 0);
  await run();
  assert.equal(letters(), 'AB');
});
