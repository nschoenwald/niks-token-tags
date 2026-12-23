import { getLetter } from './tagger.mjs';

/**
 * Tell Nik's Hide NPC Names the letters, so players see "Unknown Creature [A]". It keeps a tag in the token's name by
 * itself and only asks for creatures without one, i.e. tagged tokens the GM renamed.
 */
export function registerHideNames() {
  const hideNames = game.modules.get('niks-hide-npc-names');
  if (hideNames?.active) hideNames.api?.registerTagProvider?.(getActorLetter);
}

/**
 * The letter of exactly this creature.
 * @param {Actor} actor
 * @returns {string|null}
 */
function getActorLetter(actor) {
  if (actor.isToken) return getLetter(actor.token);
  // A linked actor doesn't know its token. An unlinked token's letter must not be used for its world actor.
  const combatant = game.combat?.combatants.find(c => (c.actorId === actor.id) && c.token?.actorLink && getLetter(c.token));
  return getLetter(combatant?.token);
}
