import { MODULE, LETTER_FLAG, GROUP_FLAG, log } from './const.mjs';
import { Settings } from './settings.mjs';
import { buildName, getGroupKey, planLetters, readTag } from './letters.mjs';
import { migrate } from './migration.mjs';

/** Delay before a pass, so everything that changes in one go is handled together. */
const DEBOUNCE_MS = 200;

/** Passes in a row that may write something. Stops an endless loop if another module keeps reverting names. */
const MAX_WRITING_PASSES = 3;

/** Option on our own updates, so they don't request another pass. */
const OWN_UPDATE = 'niksTokenTags';

/**
 * The letter stored on a token.
 * @param {TokenDocument|null} token
 * @returns {string|null}
 */
export function getLetter(token) {
  return token?.flags?.[MODULE]?.[LETTER_FLAG] || null;
}

/** The group stored on a tagged token. */
function getGroup(token) {
  return token.flags?.[MODULE]?.[GROUP_FLAG] || null;
}

/**
 * The update that gives a token a letter, or removes it.
 * @param {TokenDocument} token
 * @param {string|null} letter
 * @param {string} [group] - What it counts as a duplicate of. Only needed with a letter.
 * @returns {object|null} null if nothing changes
 */
export function buildTokenUpdate(token, letter, group) {
  const current = getLetter(token);
  const name = token._source.name;
  const newName = buildName(name, current, letter);
  const update = {};
  if (name !== newName) update.name = newName;
  if (!letter) {
    if (current) update[`flags.${MODULE}`] = new foundry.data.operators.ForcedDeletion();
  } else {
    if (current !== letter) update[`flags.${MODULE}.${LETTER_FLAG}`] = letter;
    if (getGroup(token) !== group) update[`flags.${MODULE}.${GROUP_FLAG}`] = group;
  }
  return foundry.utils.isEmpty(update) ? null : { _id: token.id, ...update };
}

/**
 * Batch operations for token updates, one per scene.
 * @param {Map<TokenDocument, object>} updates
 * @returns {object[]}
 */
export function buildTokenOperations(updates) {
  const byScene = new Map();
  for (const [token, update] of updates) {
    if (!byScene.has(token.parent)) byScene.set(token.parent, []);
    byScene.get(token.parent).push(update);
  }
  return Array.from(byScene, ([parent, list]) => ({
    action: 'update', documentName: 'Token', updates: list, parent, [OWN_UPDATE]: true,
  }));
}

/** All tokens that take part in a combat. */
export function getCombatTokens() {
  return new Set(game.combats.contents.flatMap(combat => combat.combatants.map(c => c.token)).filter(Boolean));
}

/** The key that decides which tokens count as duplicates. */
export function getTokenKey(token, name) {
  const { name: prototypeName, prependAdjective } = token.baseActor?.prototypeToken ?? {};
  return getGroupKey(name, { name: prototypeName, prependAdjective }) || `actor:${token.actorId}`;
}

/**
 * Keeps the letters of all tokens as they should be.
 *
 * Every relevant change only requests a pass. A pass looks at all combats and tokens, works out the letter of each
 * token (`planLetters`) and writes the differences in one batch. Nothing depends on which event caused it, so a missed
 * event (e.g. no GM was connected) is made up for by the next pass, and there's always one on load.
 */
export class Tagger {

  static _timer = null;
  static _running = false;
  static _rerun = false;
  static _writingPasses = 0;

  static registerHooks() {
    const request = () => this.requestPass();
    for (const hook of ['createCombat', 'deleteCombat', 'createCombatant', 'deleteCombatant', 'userConnected']) {
      Hooks.on(hook, request);
    }

    const requestIf = (keys, changes) => {
      if (keys.some(key => foundry.utils.hasProperty(changes, key))) this.requestPass();
    };
    Hooks.on('updateCombatant', (combatant, changes) => {
      requestIf(['hidden', 'tokenId', 'sceneId', 'actorId'], changes);
    });
    Hooks.on('updateActor', (actor, changes) => {
      requestIf(['ownership', 'type', 'prototypeToken.name', 'prototypeToken.prependAdjective'], changes);
    });
    Hooks.on('updateToken', (token, changes, options) => {
      if (options[OWN_UPDATE]) return;
      requestIf(['name', 'disposition', 'hidden', 'actorId', 'actorLink', 'delta.ownership', `flags.${MODULE}`], changes);
    });
    // A copy of a tagged token
    Hooks.on('createToken', token => { if (getLetter(token)) this.requestPass(); });
  }

  /**
   * Whether this client does the writing: only one GM, so nothing is done twice.
   * @returns {boolean}
   */
  static isResponsible() {
    return !!game.users.activeGM?.isSelf;
  }

  /** Check all letters after a short delay. Every new request restarts the delay. */
  static requestPass() {
    if (!game.ready || !this.isResponsible()) return;
    clearTimeout(this._timer);
    this._timer = setTimeout(() => this._run(), DEBOUNCE_MS);
  }

  /** Run a pass. A request that arrives meanwhile is handled in one more pass afterwards. */
  static async _run() {
    if (this._running) {
      this._rerun = true;
      return;
    }
    this._running = true;
    let wrote = false;
    try {
      // Without it, the tags of older versions would be taken for part of the name
      await migrate();
      const operations = this.collectOperations();
      wrote = operations.length > 0;
      if (wrote) await foundry.documents.modifyBatch(operations);
    } catch (error) {
      console.error(`${MODULE} | Failed to update the letters:`, error);
    } finally {
      this._running = false;
    }

    // Check once more what was written: a token deleted in the meantime can make an update fail
    this._writingPasses = wrote ? this._writingPasses + 1 : 0;
    const verify = wrote && (this._writingPasses < MAX_WRITING_PASSES);
    if (wrote && !verify) this._writingPasses = 0;
    if (verify || this._rerun) {
      this._rerun = false;
      this.requestPass();
    }
  }

  /**
   * Compare the letters of all tokens with what they should be.
   * @returns {object[]} Batch operations for the differences
   */
  static collectOperations() {
    const get = key => game.settings.get(MODULE, key);
    const enabled = get(Settings.ENABLED);
    const restore = get(Settings.RESTORE_ON_COMBAT_END);
    if (!enabled && !restore) return [];

    /** @type {Map<TokenDocument, string|null>} */
    const letters = new Map();
    /** @type {Map<TokenDocument, string>} */
    const groups = new Map();
    if (enabled) {
      const options = {
        uniqueLetters: get(Settings.UNIQUE_LETTERS),
        includeSingletons: get(Settings.INCLUDE_SINGLETONS),
      };
      for (const combat of game.combats) {
        const tokens = new Map();
        for (const combatant of combat.combatants) {
          if (combatant.token) tokens.set(combatant.token, combatant);
        }
        const entries = Array.from(tokens, ([token, combatant]) => {
          const entry = this._buildEntry(token, combatant, letters.get(token));
          groups.set(token, entry.key);
          return entry;
        });
        const plan = planLetters(entries, options);
        // A token in two combats keeps the letter if either wants it
        for (const token of tokens.keys()) letters.set(token, plan.get(token.uuid) ?? letters.get(token) ?? null);
      }
    }

    // Tokens that left combat
    if (restore) {
      for (const scene of game.scenes) {
        for (const token of scene.tokens) if (getLetter(token) && !letters.has(token)) letters.set(token, null);
      }
    }

    const updates = new Map();
    for (const [token, letter] of letters) {
      const update = buildTokenUpdate(token, letter, groups.get(token));
      if (!update) continue;
      log(`"${token._source.name}": ${getLetter(token) ?? '–'} → ${letter ?? '–'}`);
      updates.set(token, update);
    }
    return buildTokenOperations(updates);
  }

  /**
   * Describe a token for `planLetters`.
   * @param {TokenDocument} token
   * @param {Combatant} combatant
   * @param {string|null} [decided] - The letter another combat gave it
   * @returns {object}
   */
  static _buildEntry(token, combatant, decided) {
    const tag = readTag(token._source.name, getLetter(token));
    const letter = decided ?? tag.letter;
    return {
      id: token.uuid,
      key: (letter && getGroup(token)) || getTokenKey(token, tag.base),
      letter,
      fixed: !!decided,
      eligible: this._isEnemy(token, combatant) && (!!letter || !this._isKeptSecret(token, combatant)),
    };
  }

  /**
   * Whether a letter would tell players about a creature they don't know of yet.
   * @param {TokenDocument} token
   * @param {Combatant} combatant
   * @returns {boolean}
   */
  static _isKeptSecret(token, combatant) {
    return token.hidden && combatant.hidden && !game.settings.get(MODULE, Settings.INCLUDE_HIDDEN);
  }

  /**
   * Whether a token is an enemy: an NPC without a player owner that isn't friendly.
   * @param {TokenDocument} token
   * @param {Combatant} combatant
   * @returns {boolean}
   */
  static _isEnemy(token, combatant) {
    if (!this._isNPC(combatant) || combatant.hasPlayerOwner) return false;
    const { FRIENDLY, NEUTRAL } = CONST.TOKEN_DISPOSITIONS;
    if (token.disposition === FRIENDLY) return false;
    return (token.disposition !== NEUTRAL) || game.settings.get(MODULE, Settings.INCLUDE_NEUTRAL);
  }

  /**
   * Whether a combatant is an NPC. Systems without a check of their own count everything not owned by a player.
   * @param {Combatant} combatant
   * @returns {boolean}
   */
  static _isNPC(combatant) {
    const type = combatant.actor?.type;
    if (!type) return false;
    switch (game.system.id) {
      case 'dnd5e': return type === 'npc';
      case 'pf2e': return ['npc', 'hazard', 'vehicle'].includes(type);
      case 'shadowdark': return ['npc', 'monster'].includes(type.toLowerCase());
      default: return !combatant.hasPlayerOwner;
    }
  }
}
