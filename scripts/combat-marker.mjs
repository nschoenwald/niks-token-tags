import { MODULE, LETTERS, FLAGS, log } from './const.mjs';
import { Settings } from './settings.mjs';
import { IconGenerator } from './icon-generator.mjs';

const SUFFIX_PATTERN = /^(.*) \[([A-Z])\]$/;

/** Delay before processing a combat, so combatants added in one go are handled in a single pass. */
const DEBOUNCE_MS = 200;

/**
 * Core logic for automatically renaming NPC tokens in combat with
 * alphabetical suffixes and applying color-coded active effects.
 *
 * All document writes for a processing pass are collected into a "plan" and committed
 * in as few database operations as possible (one Token update per scene, one Combatant
 * update per combat, and parallel per-actor effect writes). This avoids a long chain of
 * sequential round trips, each of which re-renders the combat tracker and refreshes tokens
 * on every connected client.
 */
export class CombatMarker {

  /** Pending debounce timers per combat ID. */
  static _pendingCombats = new Map();

  /** Processing lock — prevents re-entrant processing for the same combat. */
  static _processingLock = new Set();

  /** Combats that were requested again while being processed, and need another pass. */
  static _rerunRequested = new Set();

  /**
   * Register all combat-related hooks.
   */
  static registerHooks() {
    Hooks.on('createCombatant', this._onCreateCombatant.bind(this));
    Hooks.on('deleteCombatant', this._onDeleteCombatant.bind(this));
    Hooks.on('deleteCombat', this._onDeleteCombat.bind(this));
    log('Combat hooks registered.');
  }

  /**
   * Re-evaluate every combat in the world, e.g. after a tagging setting changed.
   * Runs only on the responsible GM; the setting's onChange fires on every client.
   */
  static reprocessAll() {
    if (!game.ready || !this._isResponsibleGM()) return;
    for (const combat of game.combats) this._scheduleProcessing(combat);
  }

  // ---------------------------------------------------------------------------
  // Hook Handlers
  // ---------------------------------------------------------------------------

  /**
   * When a combatant is added, debounce processing to avoid race conditions
   * when multiple combatants are added simultaneously.
   * @param {Combatant} combatant
   */
  static _onCreateCombatant(combatant) {
    if (!this._isResponsibleGM()) return;
    if (!game.settings.get(MODULE, Settings.ENABLED)) return;
    if (!this._isNPC(combatant)) return;
    if (combatant.combat) this._scheduleProcessing(combatant.combat);
  }

  /**
   * When a combatant is removed, restore its token (if names are restored at combat end), then
   * re-evaluate the remaining combatants. Remaining letters are kept (stable ordering); a group that
   * shrinks to a single token, or a combat with a single enemy left, loses its tags.
   * @param {Combatant} combatant
   */
  static async _onDeleteCombatant(combatant) {
    if (!this._isResponsibleGM()) return;
    if (!this._isNPC(combatant)) return;

    const combat = combatant.combat;
    if (!combat) return;

    if (game.settings.get(MODULE, Settings.RESTORE_ON_COMBAT_END)) {
      const plan = this._createPlan();
      const remainingActors = new Set(combat.combatants.filter(c => c.id !== combatant.id).map(c => c.actor));
      this._planRestoreToken(plan, combatant, remainingActors);
      await this._commitPlan(null, plan);
    }

    if (game.settings.get(MODULE, Settings.ENABLED)) this._scheduleProcessing(combat);
  }

  /**
   * When combat is deleted, optionally restore all original token names and remove effects.
   * The combat and its combatants are already deleted from the DB at this point,
   * so we only update tokens and actors directly (not the combatant documents).
   * Runs even if tagging is disabled, so tokens tagged before it was turned off are cleaned up.
   * @param {Combat} combat
   */
  static async _onDeleteCombat(combat) {
    clearTimeout(this._pendingCombats.get(combat.id));
    this._pendingCombats.delete(combat.id);
    this._rerunRequested.delete(combat.id);

    if (!this._isResponsibleGM()) return;
    if (!game.settings.get(MODULE, Settings.RESTORE_ON_COMBAT_END)) return;

    const plan = this._createPlan();
    for (const combatant of combat.combatants) {
      if (!this._isNPC(combatant)) continue;
      this._planRestoreToken(plan, combatant);
    }

    await this._commitPlan(null, plan);
    log('Combat ended — restored original token names.');
  }

  // ---------------------------------------------------------------------------
  // Group Processing
  // ---------------------------------------------------------------------------

  /**
   * Process a combat after a short delay, restarting the delay on every new request.
   * @param {Combat} combat
   */
  static _scheduleProcessing(combat) {
    clearTimeout(this._pendingCombats.get(combat.id));
    this._pendingCombats.set(combat.id, setTimeout(() => {
      this._pendingCombats.delete(combat.id);
      this._processAllGroups(combat);
    }, DEBOUNCE_MS));
  }

  /**
   * Process all NPC groups in a combat, assigning suffixes where needed.
   * Uses a processing lock to prevent re-entrant execution. A request that arrives while
   * the combat is being processed schedules one more pass once the current one finishes.
   * @param {Combat} combat
   */
  static async _processAllGroups(combat) {
    if (!game.combats.has(combat.id)) return;
    if (this._processingLock.has(combat.id)) {
      log(`Already processing combat ${combat.id} — queuing another pass.`);
      this._rerunRequested.add(combat.id);
      return;
    }
    this._processingLock.add(combat.id);

    try {
      // Effects reference the icon files, so wait until they exist
      await IconGenerator.ready;

      const plan = this._createPlan();

      // Tagging was turned off: clear tags if names are meant to be restored, otherwise leave them
      if (!game.settings.get(MODULE, Settings.ENABLED)) {
        if (game.settings.get(MODULE, Settings.RESTORE_ON_COMBAT_END)) {
          this._planClearAll(plan, combat);
          await this._commitPlan(combat, plan);
        }
        return;
      }

      const isGlobal = game.settings.get(MODULE, Settings.UNIQUE_LETTERS);
      const includeSingletons = game.settings.get(MODULE, Settings.INCLUDE_SINGLETONS);
      const enemyNPCs = this._getEnemyNPCs(combat);

      // When there is only one (or zero) enemy NPC token in the combat, don't assign tags
      if (enemyNPCs.length <= 1) {
        log(`Only ${enemyNPCs.length} enemy NPC token(s) in combat — skipping tag assignment and clearing existing tags.`);
        this._planClearAll(plan, combat);
        await this._commitPlan(combat, plan);
        return;
      }

      // Group enemy NPCs by the name they show without a tag. Grouping by actor would miss duplicates:
      // every drop from a compendium creates its own world actor.
      const groups = new Map();
      for (const combatant of enemyNPCs) {
        const key = this._getGroupKey(combatant);
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(combatant);
      }

      const groupsToProcess = [];
      for (const group of groups.values()) {
        if ((group.length === 1) && !includeSingletons) this._planRemoveSuffix(plan, group[0]);
        else groupsToProcess.push(group);
      }

      if (isGlobal) {
        const all = groupsToProcess.flat();
        if (all.length > 0) this._planGroupSuffixes(plan, all);
      } else {
        for (const group of groupsToProcess) this._planGroupSuffixes(plan, group);
      }

      await this._commitPlan(combat, plan);
    } catch (error) {
      console.error(`${MODULE} | Error processing combat groups:`, error);
    } finally {
      this._processingLock.delete(combat.id);
      if (this._rerunRequested.delete(combat.id) && game.combats.has(combat.id)) {
        this._processAllGroups(combat);
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Suffix Management
  // ---------------------------------------------------------------------------

  /**
   * Plan suffix assignment for a group of combatants sharing a letter sequence.
   * Existing letters are kept. If two tokens carry the same letter (e.g. a tagged token was copied),
   * the one the letter was assigned to keeps it and the other gets a new letter.
   * New letters follow the order the combatants were added in.
   * @param {object} plan
   * @param {Combatant[]} group
   */
  static _planGroupSuffixes(plan, group) {
    const usedLetters = new Set();
    const unassigned = [];
    const lettered = [];

    for (const combatant of group) {
      const tokenDoc = combatant.token;
      if (!tokenDoc) continue;

      const flagLetter = combatant.getFlag(MODULE, FLAGS.COMBAT_LETTER);
      const nameMatch = tokenDoc._source.name?.match(SUFFIX_PATTERN);
      if (nameMatch) {
        lettered.push({ combatant, baseName: nameMatch[1], letter: nameMatch[2], fromName: true, owner: flagLetter === nameMatch[2] });
      } else if (flagLetter) {
        // The token was renamed without its tag: keep its letter reserved, but don't rename it
        lettered.push({ combatant, baseName: tokenDoc._source.name, letter: flagLetter, fromName: false, owner: true });
      } else {
        unassigned.push({ combatant, baseName: combatant.getFlag(MODULE, FLAGS.ORIGINAL_NAME) ?? tokenDoc._source.name });
      }
    }

    // Combatants the letter was assigned to win a clash over copies that only carry it in their name
    lettered.sort((a, b) => Number(b.owner) - Number(a.owner));

    for (const entry of lettered) {
      const { combatant, baseName, letter } = entry;
      if (usedLetters.has(letter)) {
        log(`Letter "${letter}" is already taken — assigning a new letter to "${combatant.token.name}".`);
        unassigned.push({ combatant, baseName });
        continue;
      }
      usedLetters.add(letter);
      if (!entry.fromName) continue;

      // Update flags if they don't match the current name suffix
      const flagLetter = combatant.getFlag(MODULE, FLAGS.COMBAT_LETTER);
      const originalName = combatant.getFlag(MODULE, FLAGS.ORIGINAL_NAME);
      if (flagLetter !== letter || originalName !== baseName) {
        plan.combatantUpdates.push({
          _id: combatant.id,
          [`flags.${MODULE}.${FLAGS.ORIGINAL_NAME}`]: baseName,
          [`flags.${MODULE}.${FLAGS.COMBAT_LETTER}`]: letter,
        });
      }

      // Check that the actor has the correct, current effect and no mismatched ones
      const actor = combatant.actor;
      if (actor) {
        const effects = this._getLetterEffects(actor);
        const isCurrent = (effects.length === 1) && this._isEffectCurrent(effects[0], letter);
        if (!isCurrent) this._planEffect(plan, actor, letter);
      }
    }

    if (unassigned.length === 0) return;

    // Assign the first free letter; once all 26 are taken, reuse them in order from A
    let overflow = 0;
    for (const { combatant, baseName } of unassigned) {
      let letter = LETTERS.find(l => !usedLetters.has(l));
      if (letter) usedLetters.add(letter);
      else letter = LETTERS[overflow++ % LETTERS.length];
      this._planAssignSuffix(plan, combatant, letter, baseName);
    }
  }

  /**
   * Plan assigning a letter suffix to a combatant: rename the token and apply the effect.
   * The combatant shows the token's name; it is only renamed if it has a name of its own.
   * @param {object} plan
   * @param {Combatant} combatant
   * @param {string} letter
   * @param {string} baseName - Name without a tag
   */
  static _planAssignSuffix(plan, combatant, letter, baseName) {
    const tokenDoc = combatant.token;
    if (!tokenDoc) return;

    const newName = `${baseName} [${letter}]`;
    log(`Assigning suffix "${letter}" to "${baseName}" → "${newName}"`);

    this._planTokenUpdate(plan, tokenDoc, { name: newName });
    const update = {
      _id: combatant.id,
      [`flags.${MODULE}.${FLAGS.ORIGINAL_NAME}`]: baseName,
      [`flags.${MODULE}.${FLAGS.COMBAT_LETTER}`]: letter,
    };
    const ownName = combatant._source.name;
    if (ownName) update.name = `${ownName.match(SUFFIX_PATTERN)?.[1] ?? ownName} [${letter}]`;
    plan.combatantUpdates.push(update);
    this._planEffect(plan, combatant.actor, letter);
  }

  /**
   * Plan removing the letter suffix from a combatant that stays in combat.
   * @param {object} plan
   * @param {Combatant} combatant
   */
  static _planRemoveSuffix(plan, combatant) {
    const tokenName = combatant.token?._source.name;
    const tokenMatch = tokenName?.match(SUFFIX_PATTERN);
    if (tokenMatch) {
      log(`Removing suffix from "${tokenName}" → "${tokenMatch[1]}"`);
      this._planTokenUpdate(plan, combatant.token, { name: tokenMatch[1] });
    }

    const hasFlags = combatant.getFlag(MODULE, FLAGS.ORIGINAL_NAME) || combatant.getFlag(MODULE, FLAGS.COMBAT_LETTER);
    const update = { _id: combatant.id };
    if (hasFlags) this._planFlagDeletion(update, [FLAGS.ORIGINAL_NAME, FLAGS.COMBAT_LETTER]);

    // A name of the combatant's own: drop the tag. Older versions copied the tagged token name onto the
    // combatant; clear that copy so the tracker follows the token's name again.
    const ownMatch = combatant._source.name?.match(SUFFIX_PATTERN);
    if (ownMatch) {
      const restoredTokenName = tokenMatch?.[1] ?? tokenName;
      const isCopy = (ownMatch[1] === restoredTokenName) || (ownMatch[1] === combatant.getFlag(MODULE, FLAGS.ORIGINAL_NAME));
      update.name = isCopy ? '' : ownMatch[1];
    }
    if (Object.keys(update).length > 1) plan.combatantUpdates.push(update);

    // Remove the active effect (no-op if the actor has none)
    if (combatant.actor && this._getLetterEffects(combatant.actor).length > 0) {
      this._planEffect(plan, combatant.actor, null);
    }
  }

  /**
   * Plan clearing the tags of every tagged combatant in a combat.
   * @param {object} plan
   * @param {Combat} combat
   */
  static _planClearAll(plan, combat) {
    for (const combatant of combat.combatants) {
      if (combatant.getFlag(MODULE, FLAGS.ORIGINAL_NAME) || combatant.getFlag(MODULE, FLAGS.COMBAT_LETTER)) {
        this._planRemoveSuffix(plan, combatant);
      }
    }
  }

  /**
   * Plan restoring the token of a combatant that left combat (removed, or its combat was deleted):
   * strip the tag from the token name and remove the letter effect. Only touches combatants this
   * module tagged. The combatant itself is gone, so it isn't updated.
   * @param {object} plan
   * @param {Combatant} combatant
   * @param {Set<Actor>} [keepActors] - Actors still in combat through another combatant; their effect stays
   */
  static _planRestoreToken(plan, combatant, keepActors = new Set()) {
    if (!combatant.getFlag(MODULE, FLAGS.ORIGINAL_NAME) && !combatant.getFlag(MODULE, FLAGS.COMBAT_LETTER)) return;

    const tokenDoc = combatant.token;
    const match = tokenDoc?._source.name?.match(SUFFIX_PATTERN);
    if (match) this._planTokenUpdate(plan, tokenDoc, { name: match[1] });

    const actor = combatant.actor;
    if (actor && !keepActors.has(actor) && this._getLetterEffects(actor).length > 0) {
      this._planEffect(plan, actor, null);
    }
  }

  // ---------------------------------------------------------------------------
  // Batched Writes
  // ---------------------------------------------------------------------------

  /**
   * Create an empty write plan.
   * @returns {{ tokenUpdates: Map<Scene, object[]>, combatantUpdates: object[], effects: Map<string, {actor: Actor, letter: string|null}> }}
   */
  static _createPlan() {
    return {
      tokenUpdates: new Map(),
      combatantUpdates: [],
      effects: new Map(),
    };
  }

  /**
   * Queue a token update, grouped by parent scene. Skips tokens that no longer exist.
   * @param {object} plan
   * @param {TokenDocument} tokenDoc
   * @param {object} changes
   */
  static _planTokenUpdate(plan, tokenDoc, changes) {
    const scene = tokenDoc?.parent;
    if (!scene?.tokens.has(tokenDoc.id)) return;
    if (!plan.tokenUpdates.has(scene)) plan.tokenUpdates.set(scene, []);
    plan.tokenUpdates.get(scene).push({ _id: tokenDoc.id, ...changes });
  }

  /**
   * Add flag deletions to an update object.
   * V14 deprecates the `-=key` syntax in favour of the ForcedDeletion operator, which V13 doesn't have.
   * @param {object} update
   * @param {string[]} keys
   */
  static _planFlagDeletion(update, keys) {
    const ForcedDeletion = foundry.data.operators?.ForcedDeletion;
    for (const key of keys) {
      if (ForcedDeletion) update[`flags.${MODULE}.${key}`] = new ForcedDeletion();
      else update[`flags.${MODULE}.-=${key}`] = null;
    }
  }

  /**
   * Queue the desired letter effect for an actor (null removes it).
   * Keyed by actor UUID so a linked actor shared by several tokens gets a single write.
   * @param {object} plan
   * @param {Actor} actor
   * @param {string|null} letter
   */
  static _planEffect(plan, actor, letter) {
    if (!actor) return;
    plan.effects.set(actor.uuid, { actor, letter });
  }

  /**
   * Commit a plan: token and combatant updates as single batched operations,
   * followed by per-actor effect writes in parallel.
   * @param {Combat|null} combat - Combat owning the combatant updates (null if none)
   * @param {object} plan
   */
  static async _commitPlan(combat, plan) {
    const writes = [];
    for (const [scene, updates] of plan.tokenUpdates) {
      writes.push(scene.updateEmbeddedDocuments('Token', updates).catch(e => {
        console.warn(`${MODULE} | Could not update token names:`, e);
      }));
    }
    if (combat && plan.combatantUpdates.length > 0) {
      writes.push(combat.updateEmbeddedDocuments('Combatant', plan.combatantUpdates).catch(e => {
        console.warn(`${MODULE} | Could not update combatants:`, e);
      }));
    }
    await Promise.all(writes);

    await Promise.all(Array.from(plan.effects.values(), ({ actor, letter }) => this._syncLetterEffect(actor, letter)));
  }

  // ---------------------------------------------------------------------------
  // Active Effect Management
  // ---------------------------------------------------------------------------

  /**
   * Get the token tag letter effects on an actor.
   * @param {Actor} actor
   * @returns {ActiveEffect[]}
   */
  static _getLetterEffects(actor) {
    return actor.effects.filter(e => e.getFlag(MODULE, FLAGS.COMBAT_LETTER));
  }

  /**
   * Whether a letter effect shows the given letter with the current icon and name.
   * @param {ActiveEffect} effect
   * @param {string} letter
   * @returns {boolean}
   */
  static _isEffectCurrent(effect, letter) {
    const data = this._buildEffectData(letter);
    return (effect.getFlag(MODULE, FLAGS.COMBAT_LETTER) === letter) && (effect.img === data.img) && (effect.name === data.name);
  }

  /**
   * Ensure an actor carries exactly the letter effect for `letter` (or none if null).
   * An existing letter effect is updated in place rather than deleted and re-created.
   * Effects are written directly (not via toggleStatusEffect) so we can pass { animate: false }
   * and correctly suppress the scrolling text.
   * @param {Actor} actor
   * @param {string|null} letter
   */
  static async _syncLetterEffect(actor, letter) {
    const [existing, ...extra] = this._getLetterEffects(actor);

    try {
      if (!letter) {
        if (existing) {
          await actor.deleteEmbeddedDocuments('ActiveEffect', [existing.id, ...extra.map(e => e.id)], { animate: false });
        }
        return;
      }

      if (extra.length > 0) {
        await actor.deleteEmbeddedDocuments('ActiveEffect', extra.map(e => e.id), { animate: false });
      }

      const effectData = this._buildEffectData(letter);
      if (existing) {
        await existing.update(effectData, { animate: false });
      } else {
        await actor.createEmbeddedDocuments('ActiveEffect', [effectData], { animate: false });
      }
      log(`Applied letter effect "${letter}" to actor "${actor.name}" with icon "${effectData.img}"`);
    } catch (error) {
      console.error(`${MODULE} | Failed to sync status effect for letter "${letter}":`, error);
    }
  }

  /**
   * Update the icon and name of every letter effect that is out of date, e.g. after a color change.
   * Covers actors in combats, world actors and the tokens of the viewed scene.
   */
  static async refreshLetterEffects() {
    if (!game.user.isGM) return;
    const actors = new Set();
    for (const combat of game.combats) {
      for (const combatant of combat.combatants) if (combatant.actor) actors.add(combatant.actor);
    }
    for (const actor of game.actors) actors.add(actor);
    for (const tokenDoc of canvas?.scene?.tokens ?? []) if (tokenDoc.actor) actors.add(tokenDoc.actor);

    const writes = [];
    for (const actor of actors) {
      const updates = this._getLetterEffects(actor)
        .map(effect => [effect, effect.getFlag(MODULE, FLAGS.COMBAT_LETTER)])
        .filter(([effect, letter]) => !this._isEffectCurrent(effect, letter))
        .map(([effect, letter]) => {
          const { img, name } = this._buildEffectData(letter);
          return { _id: effect.id, img, name };
        });
      if (updates.length === 0) continue;
      writes.push(actor.updateEmbeddedDocuments('ActiveEffect', updates, { animate: false }).catch(e => {
        console.warn(`${MODULE} | Could not update letter effects of "${actor.name}":`, e);
      }));
    }
    await Promise.all(writes);
    log(`Refreshed ${writes.length} actor(s) with outdated letter effects.`);
  }

  /**
   * Build the ActiveEffect data for a letter.
   * @param {string} letter
   * @returns {object}
   */
  static _buildEffectData(letter) {
    const effectData = {
      name: game.i18n.format(`${MODULE}.effectName`, { letter }),
      img: IconGenerator.getEffectIconPath(letter),
      statuses: [`${MODULE}.${letter}`],
      flags: {
        [MODULE]: {
          [FLAGS.COMBAT_LETTER]: letter
        }
      }
    };

    // V14+: Ensure the effect always displays on the token HUD even without a duration
    if (globalThis.CONST?.ACTIVE_EFFECT_SHOW_ICON) {
      effectData.showIcon = globalThis.CONST.ACTIVE_EFFECT_SHOW_ICON.ALWAYS ?? 2;
    }
    return effectData;
  }

  // ---------------------------------------------------------------------------
  // Utility
  // ---------------------------------------------------------------------------

  /**
   * Whether this client should perform document writes. With multiple GMs connected,
   * only the designated active GM processes combats so work isn't duplicated.
   * @returns {boolean}
   */
  static _isResponsibleGM() {
    if (!game.user.isGM) return false;
    const activeGM = game.users.activeGM;
    return activeGM ? activeGM.isSelf : true;
  }

  /**
   * The name a combatant's token has without a tag.
   * @param {Combatant} combatant
   * @returns {string}
   */
  static _getBaseName(combatant) {
    const flag = combatant.getFlag(MODULE, FLAGS.ORIGINAL_NAME);
    if (flag) return flag;
    const name = combatant.token?._source.name ?? combatant.actor?.name ?? '';
    return name.match(SUFFIX_PATTERN)?.[1] ?? name;
  }

  /**
   * The key that decides which combatants count as duplicates: their untagged name.
   * @param {Combatant} combatant
   * @returns {string}
   */
  static _getGroupKey(combatant) {
    const base = this._getBaseName(combatant).trim().toLocaleLowerCase();
    return base ? `name:${base}` : `actor:${combatant.actorId}`;
  }

  /**
   * Check if a combatant is an NPC.
   * Uses DnD5e-specific check first, falls back to system-agnostic check.
   * @param {Combatant} combatant
   * @returns {boolean}
   */
  static _isNPC(combatant) {
    const actor = combatant.actor;
    if (!actor) return false;

    // DnD5e
    if (game.system.id === 'dnd5e') {
      return actor.type === 'npc';
    }

    // PF2e
    if (game.system.id === 'pf2e') {
      return ['npc', 'hazard', 'vehicle'].includes(actor.type);
    }

    // Shadowdark
    if (game.system.id === 'shadowdark') {
      return ['npc', 'monster'].includes(actor.type?.toLowerCase());
    }

    // System-agnostic fallback: not player-owned
    return !combatant.hasPlayerOwner;
  }

  /**
   * Check if a combatant is an enemy NPC token.
   * Considers NPC status, ownership, and disposition.
   * @param {Combatant} combatant
   * @returns {boolean}
   */
  static _isEnemyNPC(combatant) {
    if (!this._isNPC(combatant)) return false;
    if (combatant.hasPlayerOwner) return false;
    const disposition = combatant.token?.disposition ?? combatant.actor?.prototypeToken?.disposition;
    const friendly = globalThis.CONST?.TOKEN_DISPOSITIONS?.FRIENDLY ?? 1;
    if (disposition === friendly) return false;
    return true;
  }

  /**
   * Get all enemy NPC combatants in a combat, in the order they were added.
   * @param {Combat} combat
   * @returns {Combatant[]}
   */
  static _getEnemyNPCs(combat) {
    return combat.combatants.filter(c => this._isEnemyNPC(c));
  }
}
