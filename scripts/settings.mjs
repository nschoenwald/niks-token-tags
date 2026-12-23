import { MODULE, setDebug } from './const.mjs';

/**
 * Default color palette for letters A–Z.
 * Each entry has a background hex and text hex chosen for high contrast and visual distinction.
 */
export const DEFAULT_COLORS = {
  A: { bg: '#E53935', text: '#FFFFFF' },
  B: { bg: '#1E88E5', text: '#FFFFFF' },
  C: { bg: '#43A047', text: '#FFFFFF' },
  D: { bg: '#FB8C00', text: '#FFFFFF' },
  E: { bg: '#8E24AA', text: '#FFFFFF' },
  F: { bg: '#00ACC1', text: '#FFFFFF' },
  G: { bg: '#FFB300', text: '#000000' },
  H: { bg: '#D81B60', text: '#FFFFFF' },
  I: { bg: '#3949AB', text: '#FFFFFF' },
  J: { bg: '#7CB342', text: '#000000' },
  K: { bg: '#6D4C41', text: '#FFFFFF' },
  L: { bg: '#00897B', text: '#FFFFFF' },
  M: { bg: '#C0CA33', text: '#000000' },
  N: { bg: '#5E35B1', text: '#FFFFFF' },
  O: { bg: '#F4511E', text: '#FFFFFF' },
  P: { bg: '#039BE5', text: '#FFFFFF' },
  Q: { bg: '#757575', text: '#FFFFFF' },
  R: { bg: '#E91E63', text: '#FFFFFF' },
  S: { bg: '#00BCD4', text: '#000000' },
  T: { bg: '#FF7043', text: '#FFFFFF' },
  U: { bg: '#5C6BC0', text: '#FFFFFF' },
  V: { bg: '#66BB6A', text: '#000000' },
  W: { bg: '#AB47BC', text: '#FFFFFF' },
  X: { bg: '#26A69A', text: '#FFFFFF' },
  Y: { bg: '#FFCA28', text: '#000000' },
  Z: { bg: '#78909C', text: '#FFFFFF' },
};

/** Places for the badge on a token, as [x, y] fractions of the free space. */
export const TOKEN_POSITIONS = {
  topLeft: [0, 0],
  top: [0.5, 0],
  topRight: [1, 0],
  left: [0, 0.5],
  center: [0.5, 0.5],
  right: [1, 0.5],
  bottomLeft: [0, 1],
  bottom: [0.5, 1],
  bottomRight: [1, 1],
};

export class Settings {
  static ENABLED = 'enabled';
  static UNIQUE_LETTERS = 'uniqueLetters';
  static INCLUDE_SINGLETONS = 'includeSingletons';
  static INCLUDE_NEUTRAL = 'includeNeutral';
  static INCLUDE_HIDDEN = 'includeHidden';
  static RESTORE_ON_COMBAT_END = 'restoreOnCombatEnd';
  static TOKEN_BADGE = 'tokenBadge';
  static TRACKER_BADGE = 'trackerBadge';
  static COLORS = 'colors';
  static DATA_VERSION = 'dataVersion';
  static DEBUG = 'debug';

  /**
   * Register all module settings.
   * @param {object} config
   * @param {Function} config.ColorConfig - Application of the color menu
   * @param {Function} config.CleanupMenu - Application of the cleanup menu
   * @param {Function} config.onTaggingChange - Called when a setting that decides which tokens are tagged changes
   * @param {Function} config.onBadgeChange - Called when the look or place of the badges changes
   */
  static registerSettings({ ColorConfig, CleanupMenu, onTaggingChange, onBadgeChange }) {
    const registerTagging = (key, defaultValue) => game.settings.register(MODULE, key, {
      name: `${MODULE}.settings.${key}.Name`,
      hint: `${MODULE}.settings.${key}.Hint`,
      scope: 'world',
      config: true,
      type: Boolean,
      default: defaultValue,
      onChange: () => onTaggingChange(),
    });
    registerTagging(this.ENABLED, true);
    registerTagging(this.UNIQUE_LETTERS, true);
    registerTagging(this.INCLUDE_SINGLETONS, false);
    registerTagging(this.INCLUDE_NEUTRAL, true);
    registerTagging(this.INCLUDE_HIDDEN, true);
    registerTagging(this.RESTORE_ON_COMBAT_END, true);

    const registerPlace = (key, defaultValue, places) => game.settings.register(MODULE, key, {
      name: `${MODULE}.settings.${key}.Name`,
      hint: `${MODULE}.settings.${key}.Hint`,
      scope: 'world',
      config: true,
      type: String,
      choices: Object.fromEntries(places.map(place => [place, `${MODULE}.settings.${key}.Choices.${place}`])),
      default: defaultValue,
      onChange: () => onBadgeChange(),
    });
    registerPlace(this.TOKEN_BADGE, 'topRight', [...Object.keys(TOKEN_POSITIONS), 'none']);
    registerPlace(this.TRACKER_BADGE, 'effects', ['name', 'effects', 'none']);

    game.settings.register(MODULE, this.DEBUG, {
      name: `${MODULE}.settings.debug.Name`,
      hint: `${MODULE}.settings.debug.Hint`,
      scope: 'client',
      config: true,
      type: Boolean,
      default: false,
      onChange: setDebug,
    });
    setDebug(game.settings.get(MODULE, this.DEBUG));

    game.settings.register(MODULE, this.COLORS, {
      scope: 'world',
      config: false,
      type: Object,
      default: DEFAULT_COLORS,
      onChange: () => onBadgeChange(),
    });

    game.settings.register(MODULE, this.DATA_VERSION, {
      scope: 'world',
      config: false,
      type: Number,
      default: 0,
    });

    game.settings.registerMenu(MODULE, 'color-config-menu', {
      name: `${MODULE}.settings.colorConfigMenu.Name`,
      label: `${MODULE}.settings.colorConfigMenu.Label`,
      hint: `${MODULE}.settings.colorConfigMenu.Hint`,
      icon: 'fas fa-palette',
      type: ColorConfig,
      restricted: true,
    });

    game.settings.registerMenu(MODULE, 'cleanup-menu', {
      name: `${MODULE}.settings.cleanupMenu.Name`,
      label: `${MODULE}.settings.cleanupMenu.Label`,
      hint: `${MODULE}.settings.cleanupMenu.Hint`,
      icon: 'fa-solid fa-broom',
      type: CleanupMenu,
      restricted: true,
    });
  }

  /**
   * The colors of a letter. Tags with two letters (more than 26 enemies) use the color of the last one.
   * @param {string} letter
   * @returns {{ bg: string, text: string }}
   */
  static getLetterColor(letter) {
    const key = letter.at(-1);
    return this.getColors()[key] ?? DEFAULT_COLORS[key];
  }

  /**
   * Get the full color map.
   * @returns {Object}
   */
  static getColors() {
    return game.settings.get(MODULE, this.COLORS);
  }
}
