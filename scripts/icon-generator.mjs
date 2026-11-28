import { MODULE, LETTERS, log } from './const.mjs';
import { Settings } from './settings.mjs';

const ICON_SIZE = 100;
const FILE_EXT = 'webp';
const ACTIVE_SOURCE = 'data';

/**
 * The FilePicker class to use, honouring overrides from hosting modules (e.g. The Forge).
 * @returns {typeof foundry.applications.apps.FilePicker}
 */
function getFilePicker() {
  const { FilePicker } = foundry.applications.apps;
  return FilePicker.implementation ?? FilePicker;
}

/**
 * Generates and manages letter icon images for token tags.
 * Draws a colored rounded-rect background with a centered letter.
 *
 * File names contain the colors (e.g. `A-e53935-ffffff.webp`), so a color change produces a new
 * file instead of overwriting the old one. Browsers and Foundry's texture cache would otherwise keep
 * showing the old icon until every client reloads.
 */
export class IconGenerator {

  /** Map of file name → actual uploaded file path returned by FilePicker. */
  static _uploadedPaths = new Map();

  /**
   * Resolves once the letter icons exist (or generation has failed or was skipped).
   * Combat processing waits for it, so effects never point at files that aren't there yet.
   * @type {Promise<void>}
   */
  static ready = Promise.resolve();

  /**
   * Get the directory path where icons are stored in the Foundry data folder.
   * @returns {string}
   */
  static getDirectoryPath() {
    return Settings.getIconDirectory().replace(/\/+$/, '');
  }

  /**
   * Get the file name for a letter icon with the given colors.
   * @param {string} letter
   * @param {{ bg: string, text: string }} [colors] - Defaults to the configured colors
   * @returns {string}
   */
  static getFileName(letter, colors = Settings.getLetterColor(letter)) {
    const hex = value => String(value).replace('#', '').toLowerCase();
    return `${letter}-${hex(colors.bg)}-${hex(colors.text)}.${FILE_EXT}`;
  }

  /**
   * Get the file path for use in stored document references (e.g. ActiveEffect.img).
   * @param {string} letter
   * @returns {string}
   */
  static getEffectIconPath(letter) {
    const fileName = this.getFileName(letter);
    return this._uploadedPaths.get(fileName) ?? `${this.getDirectoryPath()}/${fileName}`;
  }

  /**
   * Whether this user may create the icon files.
   * @returns {boolean}
   */
  static canUpload() {
    return game.user.isGM && game.user.can('FILES_UPLOAD') && game.user.can('FILES_BROWSE');
  }

  /**
   * Generate a data URL for a letter icon (for inline display in config UI).
   * @param {string} letter
   * @param {{ bg: string, text: string }} colors
   * @returns {string} data URL
   */
  static generateDataUrl(letter, colors) {
    return this._drawIcon(letter, colors).toDataURL('image/png');
  }

  /**
   * Ensure the icon storage directory exists, creating parent directories as needed.
   */
  static async createDirectory() {
    const FilePicker = getFilePicker();
    const segments = this.getDirectoryPath().split('/').filter(Boolean);

    // Create each directory segment in order (e.g. "assets" then "assets/niks-token-tags")
    let currentPath = '';
    for (const segment of segments) {
      currentPath = currentPath ? `${currentPath}/${segment}` : segment;
      try {
        await FilePicker.createDirectory(ACTIVE_SOURCE, currentPath);
        log(`Created directory: ${currentPath}`);
      } catch (error) {
        const msg = error.toString();
        if (msg.includes('EEXIST') || msg.includes('already exists') || msg.includes('The S3 key')) {
          // Already exists — fine
        } else {
          throw error;
        }
      }
    }
  }

  /**
   * Generate and upload the icon image for a letter, unless a file for these colors already exists.
   * @param {string} letter - Single uppercase letter
   * @param {{ bg: string, text: string }} colors - Background and text colors
   * @param {string[]|null} [existingFiles] - Paths already in the directory, if known
   */
  static async saveLetterIcon(letter, colors, existingFiles = null) {
    const fileName = this.getFileName(letter, colors);
    const existing = existingFiles?.find(f => this._isFile(f, fileName));
    if (existing) {
      this._uploadedPaths.set(fileName, existing);
      return;
    }
    await this._uploadFromCanvas(this._drawIcon(letter, colors), fileName);
  }

  /**
   * Generate any missing icons for the current colors of all 26 letters.
   */
  static async generateAllIcons() {
    if (!this.canUpload()) {
      log('This user may not upload files — skipping icon generation.');
      return;
    }

    // Browse the directory once (instead of once per letter); create it only if it's missing
    let existingFiles = [];
    try {
      const directory = await getFilePicker().browse(ACTIVE_SOURCE, this.getDirectoryPath());
      existingFiles = directory.files;
    } catch (e) {
      await this.createDirectory();
    }

    const missing = LETTERS.filter(letter => !existingFiles.some(f => this._isFile(f, this.getFileName(letter))));
    await Promise.all(LETTERS.map(letter => this.saveLetterIcon(letter, Settings.getLetterColor(letter), existingFiles)));

    log(`Letter icons ready (${missing.length} generated, ${LETTERS.length - missing.length} existing).`);
  }

  /**
   * Whether a browsed file path is the given icon file.
   * @param {string} filePath
   * @param {string} fileName
   * @returns {boolean}
   */
  static _isFile(filePath, fileName) {
    return decodeURIComponent(filePath.split('?')[0]).endsWith(`/${fileName}`);
  }

  /**
   * Draw a letter icon onto a new canvas.
   * @param {string} letter
   * @param {{ bg: string, text: string }} colors
   * @returns {HTMLCanvasElement}
   */
  static _drawIcon(letter, colors) {
    const iconCanvas = document.createElement('canvas');
    iconCanvas.width = ICON_SIZE;
    iconCanvas.height = ICON_SIZE;
    const ctx = iconCanvas.getContext('2d');
    this._drawRoundedRect(ctx, 10, 10, 80, 80, 30, colors.bg);
    this._drawLetter(ctx, letter, colors.text);
    return iconCanvas;
  }

  /**
   * Draw a filled rounded rectangle.
   * @param {CanvasRenderingContext2D} ctx
   * @param {number} x
   * @param {number} y
   * @param {number} w
   * @param {number} h
   * @param {number} radius
   * @param {string} fillColor
   */
  static _drawRoundedRect(ctx, x, y, w, h, radius, fillColor) {
    const r = x + w;
    const b = y + h;
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.lineTo(r - radius, y);
    ctx.quadraticCurveTo(r, y, r, y + radius);
    ctx.lineTo(r, b - radius);
    ctx.quadraticCurveTo(r, b, r - radius, b);
    ctx.lineTo(x + radius, b);
    ctx.quadraticCurveTo(x, b, x, b - radius);
    ctx.lineTo(x, y + radius);
    ctx.quadraticCurveTo(x, y, x + radius, y);
    ctx.fillStyle = fillColor;
    ctx.fill();
  }

  /**
   * Draw a centered letter on the canvas.
   * @param {CanvasRenderingContext2D} ctx
   * @param {string} letter
   * @param {string} color
   */
  static _drawLetter(ctx, letter, color) {
    ctx.fillStyle = color;
    const fontName = 'Arial, Helvetica, sans-serif';
    let fontSize = 70;

    // Shrink font until it fits within the icon bounds
    do {
      ctx.font = `bold ${fontSize}px ${fontName}`;
      fontSize--;
    } while (ctx.measureText(letter).width > 70);

    const measure = ctx.measureText(letter);
    const xPos = (ICON_SIZE / 2) + ((measure.actualBoundingBoxLeft - measure.actualBoundingBoxRight) / 2);
    const yPos = (ICON_SIZE / 2) + ((measure.actualBoundingBoxAscent - measure.actualBoundingBoxDescent) / 2);
    ctx.fillText(letter, xPos, yPos);
  }

  /**
   * Convert canvas to blob and upload via FilePicker.
   * Stores the result path for later use.
   * @param {HTMLCanvasElement} iconCanvas
   * @param {string} fileName
   */
  static async _uploadFromCanvas(iconCanvas, fileName) {
    const blob = await new Promise(resolve => iconCanvas.toBlob(resolve, `image/${FILE_EXT}`));
    if (!blob) throw new Error(`Failed to create image for "${fileName}"`);

    const file = new File([blob], fileName, { type: blob.type });
    try {
      const result = await getFilePicker().upload(ACTIVE_SOURCE, this.getDirectoryPath(), file, {}, { notify: false });
      const resultPath = result?.path;
      if (resultPath) this._uploadedPaths.set(fileName, resultPath);
      log(`Uploaded icon "${fileName}" → path: "${resultPath ?? '(none returned)'}"`);
    } catch (error) {
      console.error(`${MODULE} | Failed to upload icon "${fileName}":`, error);
      throw error;
    }
  }
}
