import { MODULE } from './const.mjs';
import { LETTERS } from './letters.mjs';
import { Settings, DEFAULT_COLORS } from './settings.mjs';

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

const HEX_PATTERN = /^#[0-9a-f]{6}$/i;

/**
 * Settings form for configuring the background and text colors for each letter A–Z.
 * Every change is saved right away, and all badges are redrawn.
 */
export class ColorConfig extends HandlebarsApplicationMixin(ApplicationV2) {
  static DEFAULT_OPTIONS = {
    id: 'niks-tt-color-config',
    tag: 'form',
    classes: ['standard-form'],

    form: {
      handler: ColorConfig.#onSubmit,
      closeOnSubmit: false,
      submitOnChange: true,
    },

    actions: {
      resetDefaults: ColorConfig.#onResetDefaults,
    },

    position: {
      width: 420,
      height: 700,
    },

    window: {
      title: `${MODULE}.colorConfig.title`,
      resizable: true,
    },
  };

  static PARTS = {
    form: {
      template: `modules/${MODULE}/templates/color-config.hbs`,
      scrollable: ['.scroll-region'],
    },
  };

  /**
   * Prepare the template context with current color settings.
   */
  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    context.letters = LETTERS.map(letter => ({ letter, ...Settings.getLetterColor(letter) }));
    return context;
  }

  /**
   * Save changed colors.
   * Invalid values (anything but #rrggbb) are rejected and the form is reset.
   * @this {ColorConfig}
   * @param {SubmitEvent|Event} event
   * @param {HTMLFormElement} form
   * @param {FormDataExtended} formData
   */
  static async #onSubmit(event, form, formData) {
    const submitted = foundry.utils.expandObject(formData.object).colors ?? {};
    const colors = foundry.utils.deepClone(Settings.getColors());
    let changed = false;
    let invalid = false;

    for (const letter of LETTERS) {
      const current = colors[letter] ?? { ...DEFAULT_COLORS[letter] };
      for (const field of ['bg', 'text']) {
        const value = submitted[letter]?.[field]?.trim();
        if (!value || (value.toLowerCase() === current[field]?.toLowerCase())) continue;
        if (!HEX_PATTERN.test(value)) {
          invalid = true;
          continue;
        }
        current[field] = value.toUpperCase();
        changed = true;
      }
      colors[letter] = current;
    }

    if (invalid) ui.notifications.warn(`${MODULE}.colorConfig.invalidColor`, { localize: true });
    if (changed) await this.#applyColors(colors);
    else if (invalid) this.render();
  }

  /**
   * Reset all colors to defaults.
   * @this {ColorConfig}
   */
  static async #onResetDefaults() {
    await this.#applyColors(foundry.utils.deepClone(DEFAULT_COLORS));
  }

  /**
   * Store a color map. The setting's onChange redraws the badges on every client.
   * @param {object} colors
   */
  async #applyColors(colors) {
    await game.settings.set(MODULE, Settings.COLORS, colors);
    this.render();
  }
}
