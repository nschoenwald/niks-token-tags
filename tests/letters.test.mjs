import test from 'node:test';
import assert from 'node:assert/strict';
import { buildName, getGroupKey, letterAt, parseTag, planLetters, readTag } from '../scripts/letters.mjs';

const entry = (id, key, letter = null, extra = {}) => ({ id, key, letter, eligible: true, ...extra });
const plan = (entries, options) => {
  const result = planLetters(entries, { uniqueLetters: true, includeSingletons: false, ...options });
  return Array.from(result, ([id, letter]) => `${id}:${letter ?? '-'}`).join(' ');
};

test('letter sequence goes on after Z', () => {
  assert.deepEqual([0, 25, 26, 51, 52].map(letterAt), ['A', 'Z', 'AA', 'AZ', 'BA']);
});

test('names of untagged tokens are not interpreted', () => {
  assert.deepEqual(readTag('Subject [X]', null), { base: 'Subject [X]', letter: null, inName: false });
  assert.equal(buildName('Subject [X]', null, 'A'), 'Subject [X] [A]');
  assert.equal(buildName('Subject [X] [A]', 'A', null), 'Subject [X]');
  assert.equal(parseTag('Goblin'), null);
});

test('renamed tokens', () => {
  assert.equal(buildName('Boss', 'B', 'B'), 'Boss', 'renamed without its tag: stays');
  assert.equal(buildName('Boss [B]', 'B', null), 'Boss');
  assert.equal(readTag('Goblin [C]', 'A').letter, 'C', 'the letter the GM typed counts');
});

test('group key ignores what Foundry adds', () => {
  assert.equal(getGroupKey('Goblin (2)'), 'goblin');
  assert.equal(getGroupKey('Angry Goblin (2)', { name: 'Goblin', prependAdjective: true }), 'goblin');
  assert.equal(getGroupKey('Angry Goblin', { name: 'Goblin' }), 'angry goblin');
  assert.equal(getGroupKey('Goblin Boss', { name: 'Goblin', prependAdjective: true }), 'goblin boss');
});

test('duplicates get letters, group by group', () => {
  const entries = [entry(1, 'goblin'), entry(2, 'orc'), entry(3, 'goblin'), entry(4, 'orc'), entry(5, 'boss')];
  assert.equal(plan(entries), '1:A 2:C 3:B 4:D 5:-');
  assert.equal(plan(entries, { uniqueLetters: false }), '1:A 2:A 3:B 4:B 5:-');
  assert.equal(plan(entries, { includeSingletons: true }), '1:A 2:C 3:B 4:D 5:E');
});

test('a single enemy gets no letter', () => {
  assert.equal(plan([entry(1, 'rat', 'A'), entry(2, 'rat', 'B', { eligible: false })], { includeSingletons: true }), '1:- 2:-');
});

test('letters stay when others leave, and free ones are used again', () => {
  assert.equal(plan([entry(1, 'rat', 'A'), entry(3, 'rat', 'C'), entry(4, 'rat')]), '1:A 3:C 4:B');
  assert.equal(plan([entry(1, 'rat', 'A'), entry(27, 'rat', 'AA'), entry(28, 'rat', 'AB')]), '1:A 27:AA 28:AB');
});

test('a clash gives the later token a new letter, unless another combat decided', () => {
  assert.equal(plan([entry(1, 'rat', 'A'), entry(2, 'rat', 'A')]), '1:A 2:B');
  assert.equal(plan([entry(1, 'rat', 'A'), entry(2, 'rat', 'A', { fixed: true })]), '1:B 2:A');
});
