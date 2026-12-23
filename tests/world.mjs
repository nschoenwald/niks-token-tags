/** A minimal fake of the parts of Foundry that tagging uses. Only for tests. */

export const MODULE = 'niks-token-tags';
export const settings = {};
export const hooks = {};
export const writes = [];
const collection = () => Object.assign(new Map(), { [Symbol.iterator]() { return this.values(); } });
Object.defineProperty(Map.prototype, 'contents', { get() { return Array.from(this.values()); } });

class ForcedDeletion {}
let nextId = 0;
const id = prefix => `${prefix}${++nextId}`;

globalThis.Hooks = { on: (name, fn) => (hooks[name] ??= []).push(fn) };
globalThis.CONST = { TOKEN_DISPOSITIONS: { SECRET: -2, HOSTILE: -1, NEUTRAL: 0, FRIENDLY: 1 } };
export const callHook = (name, ...args) => hooks[name]?.forEach(fn => fn(...args));

function setPath(target, path, value) {
  const keys = path.split('.');
  const last = keys.pop();
  for (const key of keys) target = target[key] ??= {};
  if (value instanceof ForcedDeletion) delete target[last];
  else target[last] = value;
}
export const failNext = { token: false };

globalThis.foundry = {
  data: { operators: { ForcedDeletion } },
  utils: { isEmpty: object => !Object.keys(object).length, hasProperty: (object, path) => path.split('.').every(key => (object = object?.[key]) !== undefined) },
  documents: {
    async modifyBatch(operations) {
      for (const { action, documentName, parent, updates, ids } of operations) {
        writes.push(`${action} ${documentName} ×${(updates ?? ids).length}`);
        if (documentName === 'Token' && failNext.token) { failNext.token = false; continue; }
        if (action === 'delete') {
          parent._source.effects = parent._source.effects.filter(e => !ids.includes(e._id));
          if (parent.token) parent.token._source.delta.effects = parent._source.effects;
          for (const i of ids) parent.effects.delete(i);
          continue;
        }
        const documents = documentName === 'Token' ? parent.tokens : parent.combatants;
        for (const { _id, ...changes } of updates) {
          const document = documents.get(_id);
          for (const [path, value] of Object.entries(changes)) setPath(document._source, path, value);
        }
      }
    },
  },
};

export function reset() {
  Object.assign(settings, {
    enabled: true, uniqueLetters: true, includeSingletons: false, includeNeutral: true, includeHidden: true,
    restoreOnCombatEnd: true, dataVersion: 1, debug: false,
  });
  writes.length = 0;
  globalThis.game = {
    ready: true, system: { id: 'dnd5e' }, users: { activeGM: { isSelf: true } },
    combats: collection(), scenes: collection(), actors: collection(),
    settings: { get: (m, key) => settings[key], set: async (m, key, value) => { settings[key] = value; } },
  };
}

export function addActor(name, { effects = [], ...prototypeToken } = {}) {
  const actor = { id: id('actor'), name, type: 'npc', prototypeToken: { name, ...prototypeToken }, _source: { effects } };
  actor.effects = new Map(effects.map(e => [e._id, e]));
  game.actors.set(actor.id, actor);
  return actor;
}

export function addScene() {
  const scene = { id: id('scene'), tokens: collection() };
  game.scenes.set(scene.id, scene);
  return scene;
}

export function addToken(scene, name, { actor = addActor(name), disposition = -1, hidden = false, actorLink = false, effects = [], flags = {} } = {}) {
  const token = {
    id: id('token'), parent: scene, actorId: actor.id, baseActor: actor, disposition, hidden, actorLink,
    _source: { name, flags, delta: { effects } }, get flags() { return this._source.flags; },
  };
  token.uuid = `Scene.${scene.id}.Token.${token.id}`;
  token.actor = actorLink ? actor
    : { type: 'npc', token, isToken: true, _source: { effects }, effects: new Map(effects.map(e => [e._id, e])) };
  scene.tokens.set(token.id, token);
  return token;
}

export function addCombat() {
  const combat = { id: id('combat'), combatants: collection() };
  combat.combatants.map = fn => combat.combatants.contents.map(fn);
  game.combats.set(combat.id, combat);
  return combat;
}

export function addCombatant(combat, token, { flags = {}, name = '', hidden = false } = {}) {
  const combatant = {
    id: id('combatant'), token, actor: token.actor, hidden, hasPlayerOwner: false,
    _source: { name, flags }, get flags() { return this._source.flags; },
  };
  combat.combatants.set(combatant.id, combatant);
  return combatant;
}

export const names = scene => scene.tokens.contents.map(t => t._source.name).join(', ');
