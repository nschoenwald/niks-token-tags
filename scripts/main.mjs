import { MODULE, log } from './const.mjs';
import { Settings } from './settings.mjs';
import { ColorConfig } from './color-config.mjs';
import { IconGenerator } from './icon-generator.mjs';
import { CombatMarker } from './combat-marker.mjs';
import { Compatibility } from './compat.mjs';

log('Module loaded.');

Hooks.once('init', () => {
  Settings.registerSettings(ColorConfig, { onTaggingChange: () => CombatMarker.reprocessAll() });
  Compatibility.init();
});

Hooks.once('setup', () => {
  Compatibility.init();
});

Hooks.once('ready', () => {
  Compatibility.sync();

  // Only a GM who may upload files generates the icons. Combat processing waits for this,
  // but its hooks are registered right away so no combatant added meanwhile is missed.
  IconGenerator.ready = IconGenerator.generateAllIcons().catch(error => {
    console.error(`${MODULE} | Failed to generate letter icons:`, error);
  });

  CombatMarker.registerHooks();
  log('Module ready.');
});
