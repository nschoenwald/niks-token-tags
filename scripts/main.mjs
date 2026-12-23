import { Badge } from './badge.mjs';
import { registerHideNames } from './hide-names.mjs';
import { Settings } from './settings.mjs';
import { CleanupMenu } from './cleanup-menu.mjs';
import { ColorConfig } from './color-config.mjs';
import { Tagger } from './tagger.mjs';

Hooks.once('init', () => {
  Settings.registerSettings({
    ColorConfig,
    CleanupMenu,
    onTaggingChange: () => Tagger.requestPass(),
    onBadgeChange: () => Badge.refreshAll(),
  });
  Badge.registerHooks();
});

// The API of Nik's Hide NPC Names exists after its `init`
Hooks.once('setup', registerHideNames);

Hooks.once('ready', () => {
  Tagger.registerHooks();
  // Catch up on what happened while no GM was connected
  Tagger.requestPass();
});
