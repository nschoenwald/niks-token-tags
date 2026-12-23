/**
 * Decides who gets which letter. Nothing in this file touches Foundry, so it can be tested with plain Node
 * (`node --test tests/`).
 */

export const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');

const TAG_PATTERN = /^(.*) \[([A-Z]{1,2})\]$/;

/**
 * The letter at a position of the sequence A…Z, AA…AZ, BA…
 * @param {number} index
 * @returns {string}
 */
export function letterAt(index) {
  const last = LETTERS[index % 26];
  return index < 26 ? last : letterAt(Math.floor(index / 26) - 1) + last;
}

/**
 * Split a name that ends in a tag, e.g. "Goblin [A]".
 * @param {string} name
 * @returns {{ base: string, letter: string }|null}
 */
export function parseTag(name) {
  const match = name?.match(TAG_PATTERN);
  return match ? { base: match[1], letter: match[2] } : null;
}

/**
 * Read the tag of a token. Names of untagged tokens are never interpreted, so "Subject [X]" stays as it is.
 * If the GM edited the letter in the name of a tagged token, the edited letter counts.
 * @param {string} name
 * @param {string|null} flagLetter - The letter stored on the token
 * @returns {{ base: string, letter: string|null, inName: boolean }}
 */
export function readTag(name, flagLetter) {
  const tag = flagLetter ? parseTag(name) : null;
  if (tag) return { ...tag, inName: true };
  return { base: name, letter: flagLetter || null, inName: false };
}

/**
 * The name a token should have with a letter. A tagged token the GM renamed without its tag keeps that name.
 * @param {string} name
 * @param {string|null} flagLetter
 * @param {string|null} letter - The letter it should have
 * @returns {string}
 */
export function buildName(name, flagLetter, letter) {
  const { base, inName } = readTag(name, flagLetter);
  if (!letter) return base;
  return inName || !flagLetter ? `${base} [${letter}]` : base;
}

/**
 * The key that decides which tokens count as duplicates: the name without what Foundry adds to it
 * ("Goblin (2)" with "Append Number", "Angry Goblin" with "Prepend Adjective").
 * @param {string} name - Name without a tag
 * @param {object} [prototype]
 * @param {string} [prototype.name] - Name of the prototype token
 * @param {boolean} [prototype.prependAdjective]
 * @returns {string}
 */
export function getGroupKey(name, { name: prototypeName, prependAdjective = false } = {}) {
  const normalize = value => (value ?? '').replace(/ \(\d+\)$/, '').trim().toLocaleLowerCase();
  const key = normalize(name);
  const prototypeKey = normalize(prototypeName);
  if (prependAdjective && prototypeKey && key.endsWith(` ${prototypeKey}`)) return prototypeKey;
  return key;
}

/**
 * Assign letters to the tokens of one combat. Existing letters are kept; if two tokens have the same one, the first
 * keeps it. New letters are the first free ones, so they never depend on how many tokens left the combat.
 * @param {object[]} entries - In the order the tokens were added to combat
 * @param {string} entries[].id
 * @param {string} entries[].key - Tokens with the same key count as duplicates
 * @param {string|null} entries[].letter - The letter it has now
 * @param {boolean} entries[].eligible - Whether it may have a letter at all
 * @param {boolean} [entries[].fixed] - Its letter was already decided by another combat and wins a clash
 * @param {{ uniqueLetters: boolean, includeSingletons: boolean }} options
 * @returns {Map<string, string|null>} The letter of every entry
 */
export function planLetters(entries, { uniqueLetters, includeSingletons }) {
  const result = new Map(entries.map(entry => [entry.id, null]));
  const eligible = entries.filter(entry => entry.eligible);
  if (eligible.length <= 1) return result;

  const groups = new Map();
  for (const entry of eligible) {
    if (!groups.has(entry.key)) groups.set(entry.key, []);
    groups.get(entry.key).push(entry);
  }
  const tagged = Array.from(groups.values()).filter(group => (group.length > 1) || includeSingletons);

  for (const sequence of uniqueLetters ? [tagged.flat()] : tagged) {
    const used = new Set();
    const keep = entry => {
      if (!entry.letter || used.has(entry.letter)) return;
      used.add(entry.letter);
      result.set(entry.id, entry.letter);
    };
    sequence.filter(entry => entry.fixed).forEach(keep);
    sequence.filter(entry => !entry.fixed).forEach(keep);

    let index = 0;
    for (const entry of sequence) {
      if (result.get(entry.id)) continue;
      while (used.has(letterAt(index))) index++;
      used.add(letterAt(index));
      result.set(entry.id, letterAt(index));
    }
  }
  return result;
}
