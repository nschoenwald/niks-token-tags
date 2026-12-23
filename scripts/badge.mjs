import { MODULE } from './const.mjs';
import { Settings, TOKEN_POSITIONS } from './settings.mjs';
import { getLetter } from './tagger.mjs';

const FONT = 'Arial, Helvetica, sans-serif';

/** Badge of each token on the canvas: `{ container, key }`. The key tells what it was drawn for. */
const badges = new WeakMap();

/**
 * Shows the letters as colored badges on tokens and in the combat tracker. Every client draws them from the token's
 * flag, so nothing is stored for them.
 */
export class Badge {

  static registerHooks() {
    Hooks.on('drawToken', token => this._drawOnToken(token));
    Hooks.on('refreshToken', (token, flags) => {
      if (flags.refreshSize) this._drawOnToken(token);
      else if (flags.refreshState) this._refreshVisibility(token);
    });
    Hooks.on('updateToken', (token, changes) => this._onUpdateToken(token, changes));
    Hooks.on('renderCombatTracker', (app, html) => this._drawInTracker(html, app.viewed));
  }

  /** Redraw everything, e.g. after a changed color or place. */
  static refreshAll() {
    for (const token of canvas.tokens?.placeables ?? []) this._drawOnToken(token);
    ui.combat?.render();
  }

  /**
   * An HTML badge.
   * @param {string} letter
   * @returns {HTMLElement}
   */
  static createElement(letter) {
    const { bg, text } = Settings.getLetterColor(letter);
    const element = document.createElement('span');
    element.className = 'niks-tt-badge';
    element.textContent = letter;
    element.style.setProperty('--niks-tt-bg', bg);
    element.style.setProperty('--niks-tt-text', text);
    return element;
  }

  // ---------------------------------------------------------------------------
  // Canvas
  // ---------------------------------------------------------------------------

  /**
   * Draw, update or remove the badge at its place on a token.
   * @param {Token} token
   */
  static _drawOnToken(token) {
    if (token.destroyed) return;
    const letter = getLetter(token.document);
    let badge = this._getBadge(token);
    const position = TOKEN_POSITIONS[game.settings.get(MODULE, Settings.TOKEN_BADGE)];
    if (!letter || !position) {
      badge?.container.destroy({ children: true });
      badges.delete(token);
      return;
    }

    const { width, height } = token.document.getSize();
    const scale = canvas.dimensions.uiScale;
    const size = Math.round(Math.clamp(Math.min(width, height) * 0.3, 20 * scale, 44 * scale));
    const { bg, text } = Settings.getLetterColor(letter);

    const key = [letter, bg, text, size].join('|');
    if (badge?.key !== key) {
      badge?.container.destroy({ children: true });
      const container = token.addChild(new PIXI.Container());
      container.eventMode = 'none';
      const shape = container.addChild(new PIXI.Graphics());
      shape.lineStyle({ width: Math.max(1, size * 0.05), color: 0x000000, alpha: 0.6, alignment: 0 });
      shape.beginFill(bg).drawRoundedRect(0, 0, size, size, size * 0.3).endFill();
      const label = container.addChild(new foundry.canvas.containers.PreciseText(letter, new PIXI.TextStyle({
        fontFamily: FONT, fontWeight: 'bold', fontSize: size * (letter.length > 1 ? 0.55 : 0.75), fill: text,
      })));
      label.anchor.set(0.5);
      label.position.set(size / 2);
      badge = { container, key };
      badges.set(token, badge);
    }
    badge.container.position.set((width - size) * position[0], (height - size) * position[1]);
    this._refreshVisibility(token);
  }

  /** The badge of a token, unless a redraw of the token destroyed it. */
  static _getBadge(token) {
    const badge = badges.get(token);
    return badge?.container.destroyed ? undefined : badge;
  }

  /** Like the effect icons, badges of secret tokens aren't shown. */
  static _refreshVisibility(token) {
    const badge = this._getBadge(token);
    if (badge) badge.container.visible = !token.document.isSecret;
  }

  // ---------------------------------------------------------------------------
  // Combat Tracker
  // ---------------------------------------------------------------------------

  /**
   * Show a changed letter or name.
   * @param {TokenDocument} token
   * @param {object} changes
   */
  static _onUpdateToken(token, changes) {
    // Also true for a deleted flag
    const letterChanged = foundry.utils.hasProperty(changes, `flags.${MODULE}`);
    if (letterChanged && token.object) this._drawOnToken(token.object);
    if (!letterChanged && !('name' in changes)) return;

    // Foundry copies the token's name onto the combatant when that is prepared, but doesn't redo it after a rename
    for (const combat of game.combats) {
      const combatants = combat.combatants.filter(c => (c.tokenId === token.id) && (c.token === token));
      for (const combatant of combatants) combatant.reset();
      if (combatants.length && (ui.combat?.viewed === combat)) this._renderTracker();
    }
  }

  /** Render the tracker once for all tokens of an update. */
  static _renderTracker = foundry.utils.debounce(() => ui.combat?.render(), 20);

  /**
   * Put a badge next to the name or the effects of each tagged combatant.
   * @param {HTMLElement} html
   * @param {Combat|null} combat - The combat the tracker shows
   */
  static _drawInTracker(html, combat) {
    if (!combat) return;
    const place = game.settings.get(MODULE, Settings.TRACKER_BADGE);
    for (const entry of html.querySelectorAll('[data-combatant-id]')) {
      const letter = getLetter(combat.combatants.get(entry.dataset.combatantId)?.token);
      entry.querySelector('.niks-tt-badge')?.remove();
      if (!letter || (place === 'none')) continue;
      const badge = this.createElement(letter);
      const name = entry.querySelector('.token-name .name');
      const effects = entry.querySelector('.token-effects');
      if ((place === 'name') && name) name.prepend(badge);
      else if (effects) effects.before(badge);
      else entry.querySelector('.token-name')?.append(badge);
    }
  }
}
