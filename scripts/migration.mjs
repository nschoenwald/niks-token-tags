import { MODULE, LETTER_FLAG, GROUP_FLAG, log } from './const.mjs';
import { Settings } from './settings.mjs';
import { parseTag } from './letters.mjs';
import { buildTokenOperations, buildTokenUpdate, getCombatTokens, getLetter, getTokenKey } from './tagger.mjs';

/** Raise this when stored data changes. */
const DATA_VERSION = 1;

/** Flag of versions before 14.7.0, on combatants and on the active effects that showed the letter. */
const OLD_LETTER_FLAG = 'combatLetter';

const isOldEffect = effect => !!effect.flags?.[MODULE]?.[OLD_LETTER_FLAG];

/** All tokens of all scenes. */
function* getAllTokens() {
  for (const scene of game.scenes) yield* scene.tokens;
}

/**
 * Operations that delete the letter effects of older versions.
 * @returns {object[]}
 */
function collectOldEffects() {
  const operations = [];
  const add = (actor, effects = []) => {
    const ids = effects.filter(isOldEffect).map(e => e._id).filter(id => actor?.effects.has(id));
    if (ids.length) operations.push({ action: 'delete', documentName: 'ActiveEffect', ids, parent: actor, animate: false });
  };
  for (const actor of game.actors) add(actor, actor._source.effects);
  for (const token of getAllTokens()) {
    // Reading `token.actor` builds the actor of an unlinked token, so look at the stored data first
    const effects = token._source.delta?.effects;
    if (!token.actorLink && effects?.some(isOldEffect)) add(token.actor, effects);
  }
  return operations;
}

/**
 * Tokens tagged by an older version, with their letter. It was stored on the combatant and in the letter effect.
 * @returns {Map<TokenDocument, { letter: string, base: string }>}
 */
function findOldTags() {
  const tags = new Map();
  for (const combat of game.combats) {
    for (const combatant of combat.combatants) {
      const { [OLD_LETTER_FLAG]: letter, originalName } = combatant.flags?.[MODULE] ?? {};
      const token = combatant.token;
      if (!letter || !token || getLetter(token)) continue;
      const tag = parseTag(token._source.name);
      tags.set(token, { letter: tag?.letter ?? letter, base: originalName ?? tag?.base ?? token._source.name });
    }
  }
  for (const token of getAllTokens()) {
    if (getLetter(token) || tags.has(token)) continue;
    const tag = parseTag(token._source.name);
    if (!tag) continue;
    const effects = token.actorLink ? token.baseActor?._source.effects : token._source.delta?.effects;
    if (effects?.some(isOldEffect)) tags.set(token, tag);
  }
  return tags;
}

/**
 * Operations that remove what older versions stored on combatants: flags, and tags in names of their own.
 * @returns {object[]}
 */
function collectOldCombatants() {
  const operations = [];
  for (const combat of game.combats) {
    const updates = [];
    for (const combatant of combat.combatants) {
      const flags = combatant._source.flags?.[MODULE];
      if (!flags) continue;
      const update = { _id: combatant.id, [`flags.${MODULE}`]: new foundry.data.operators.ForcedDeletion() };
      const tag = parseTag(combatant._source.name);
      if (tag) {
        // A copy of the token's name: clear it, so the tracker shows the token's name again
        const tokenBase = parseTag(combatant.token?._source.name)?.base ?? combatant.token?._source.name;
        update.name = [tokenBase, flags.originalName].includes(tag.base) ? '' : tag.base;
      }
      updates.push(update);
    }
    if (updates.length) operations.push({ action: 'update', documentName: 'Combatant', updates, parent: combat });
  }
  return operations;
}

/**
 * Move the data of versions before 14.7.0 onto the tokens and delete the letter effects. Runs once per world, on the
 * responsible GM.
 * @throws {Error} If the letters couldn't be stored. Nothing else is touched then, and the next pass tries again.
 */
export async function migrate() {
  if (game.settings.get(MODULE, Settings.DATA_VERSION) >= DATA_VERSION) return;

  const updates = new Map();
  for (const [token, { letter, base }] of findOldTags()) {
    updates.set(token, {
      _id: token.id,
      [`flags.${MODULE}.${LETTER_FLAG}`]: letter,
      [`flags.${MODULE}.${GROUP_FLAG}`]: getTokenKey(token, base),
    });
  }
  if (updates.size) {
    await foundry.documents.modifyBatch(buildTokenOperations(updates));
    if (findOldTags().size) throw new Error('Could not move the letters of an older version onto the tokens');
  }

  const operations = [...collectOldCombatants(), ...collectOldEffects()];
  if (operations.length) await foundry.documents.modifyBatch(operations);
  await game.settings.set(MODULE, Settings.DATA_VERSION, DATA_VERSION);
  log(`Migrated ${updates.size} tagged token(s).`);
}

/**
 * Remove the letters of every token that isn't in combat, on all scenes, and the letter effects of older versions.
 * Untagged tokens only count if their name is the one of their prototype token plus a tag.
 * @returns {Promise<number>} The number of tokens cleaned up
 */
export async function cleanUp() {
  await migrate();
  const inCombat = getCombatTokens();
  const updates = new Map();
  for (const token of getAllTokens()) {
    if (inCombat.has(token)) continue;
    if (getLetter(token)) {
      updates.set(token, buildTokenUpdate(token, null));
      continue;
    }
    const tag = parseTag(token._source.name);
    const prototypeName = token.baseActor?.prototypeToken.name;
    if (!tag || !prototypeName || (prototypeName === token._source.name)) continue;
    if (getTokenKey(token, tag.base) === getTokenKey(token, prototypeName)) {
      updates.set(token, { _id: token.id, name: tag.base });
    }
  }
  const operations = [...buildTokenOperations(updates), ...collectOldEffects()];
  if (operations.length) await foundry.documents.modifyBatch(operations);
  return updates.size;
}
