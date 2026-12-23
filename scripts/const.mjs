export const MODULE = 'niks-token-tags';

/** Token flag holding the letter of a tagged token. The token flags are the only place the module stores its state. */
export const LETTER_FLAG = 'letter';

/** Token flag holding what the token counted as a duplicate of, so renaming it doesn't cost it its letter. */
export const GROUP_FLAG = 'group';

/** Cached value of the debug setting, kept current by the setting's onChange. */
let debugEnabled = false;

/**
 * Update the cached debug flag.
 * @param {boolean} enabled
 */
export function setDebug(enabled) {
  debugEnabled = !!enabled;
}

/**
 * Log a message to the console, prefixed with the module name.
 * @param  {...any} args
 */
export function log(...args) {
  if (!debugEnabled) return;
  console.log(`${MODULE} |`, ...args);
}
