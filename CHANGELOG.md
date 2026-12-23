# Changelog

## 14.7.0

**Before you update:** the original Hide NPC Names module is no longer supported. Names it hides no longer show a letter, but the badges stay visible. [Nik's Hide NPC Names](https://github.com/nschoenwald/niks-hide-npc-names) shows the letters as before.

### New

- **Letters are now badges.** They appear on the token and in the combat tracker, and no longer as an active effect. Character sheets and effect lists stay clean.
- **Choose where badges go:** in any corner, at any edge or in the center of the token, and in front of the name or the effects in the combat tracker. Both can also be turned off.
- **Letter Hidden Creatures:** turn this setting off to give hidden creatures a letter only once they are revealed. A gap in the letters no longer tells your players that something is lurking.
- **Letter Neutral Creatures:** turn this setting off to leave neutral bystanders without letters.
- **Leftover Letters:** a button in the module settings removes letters from all tokens that aren't in combat, on every scene.
- **More than 26 enemies** continue with AA, AB… instead of using letters twice.

### Fixes

- Tokens that Foundry numbers or gives an adjective ("Goblin (2)", "Angry Goblin") get letters again.
- Letters no longer shift in fights with more than 26 enemies.
- Several tokens of one linked actor each show their own letter.
- An enemy that turns friendly loses its letter, and no letter is given out twice afterwards.
- A renamed token keeps its letter during combat.
- Names that really end in a letter, like "Subject [X]", are left alone.
- Letters are no longer left behind if combat ends at the wrong moment or while no GM is connected.
- Combatants added while no GM is connected get their letters when a GM logs in.

### Improvements

- Starting, changing and ending big fights is faster: all changes are sent at once.
- No more image files: the "Icon Storage Directory" setting is gone. You can delete the old folder (`assets/niks-token-tags` by default).
- Existing letters and effects are converted automatically the first time a GM logs in.

## 14.6.0

- **Works with Nik's Hide NPC Names.** Players see "Unknown Creature [A]", "Unknown Creature [B]" and so on, also if you rename a tagged token during combat. The original Hide NPC Names is still supported.
- Needs Foundry 14.371 or newer. Foundry V13 is no longer supported.

## 14.5.3

- French translation: Fully reviewed by Kameleau again. Thank you!

## 14.5.2

- Verified with Foundry 14.371. Nothing else changes.

## 14.5.1

- French translation: 1 text whose English changed recently shows in English until its updated French has been reviewed.

## 14.5.0

### Fixes

- **Monsters dragged in from a compendium now get letters.** Tokens count as duplicates when they share a name. Before, every compendium drop counted as a different creature, so three Goblins could stay without any letter.
- **Tokens removed from combat get their name back.** A token taken out of the combat tracker no longer keeps its letter and effect for good. This follows the "Restore Names on Combat End" setting.
- **Color changes show up right away.** Changing a letter color now updates the icons of tokens already tagged, for everyone, without a reload.
- **No more duplicate letters from copied tokens.** Copying a tagged token and adding it to combat gives the copy a new letter.
- **Turning the module off cleans up.** With "Restore Names on Combat End" on, disabling Token Tags removes the letters from running combats, and ending a combat restores names even while the module is disabled.
- **Changed settings apply to running combats.** "Unique Letters Globally" and "Letter Unique Creatures" now take effect immediately.
- Letters now follow the order tokens were added to combat.
- With more than 26 enemies, letters start over at A instead of skipping every other letter.
- Combatants added while the module is still starting up are no longer missed.
- An Assistant GM without upload permission no longer gets an error on every load.
- No deprecation warning in the console on Foundry V14 when a letter is removed.
- The combat tracker no longer gets a name of its own for tagged combatants, so renaming a token shows in the tracker again.
- With Hide NPC Names, older chat messages no longer show a letter their token only got later.

### Improvements

- Letter effects are now called "Token Tag A", "Token Tag B"… instead of just the letter.
- **Letter Color Settings:** each color is one picker with its hex field, and invalid values are rejected with a message. The table header now matches the light theme too.
- **Icon Storage Directory** has a folder browse button.

## 14.4.0

- The module is now available in French, reviewed by Kameleau. Thank you!

## 14.3.3

- **Performance:** with Hide NPC Names active, token nameplates are no longer re-checked on every frame while tokens move.

## 14.3.2

- **Letter Unique Creatures** is now off by default: a creature that is the only one of its kind in combat keeps its name without a letter. Worlds where this setting was already changed keep their choice.

## 14.3.1

- Removed the French, Spanish, Italian, Brazilian Portuguese, Japanese, Polish and Czech translations. They were machine-translated and never checked by a native speaker. Players who use Foundry in one of these languages now see this module in English. Translations by native speakers are welcome as an issue or pull request.

## 14.3.0

- The module is now available in German, French, Spanish, Italian, Brazilian Portuguese, Japanese, Polish and Czech.

## 14.2.0

### Performance

- **Batched Combat Writes:** Suffix assignment and removal now collect all changes and commit them as one Token update per scene and one Combatant update per combat, with per-actor letter effects written in parallel. Previously every NPC caused three sequential database round trips, each re-rendering the combat tracker and refreshing tokens on every client — the main cause of the slowdown when starting combats with many NPCs. Restoring names when combat ends is batched the same way.
- **In-place Effect Updates:** An existing letter effect is now updated instead of deleted and re-created.
- **Cached Letter Lookups (hide-npc-names compatibility):** Letter lookups used on every token refresh, combat tracker render, and hide-npc-names name lookup now use cached indexes instead of scanning all combatants and actor effects each time.
- **Faster Chat Censoring:** The patched `updateChatMessage` caches its compiled pattern per speaker name and walks only text nodes and tooltip elements, writing to the DOM only when something changes.
- **Faster World Load:** Icon generation browses the icon directory once instead of once per letter, only creates the directory when it is missing, and generates missing icons in parallel.
- **Debug Logging:** The debug setting is cached instead of being read on every log call.

### Bug Fixes

- **Multiple GMs:** Only the active GM processes combats, preventing duplicate and conflicting writes when several GMs are connected.
- **Missed Combatants:** Combatants added while a combat was already being processed were skipped; another pass is now queued instead.

## 14.1.6

### Improvements

- **Solitary Enemy Tags:** When there is only one enemy NPC token in the combat, token tags and letter effects are no longer assigned.
- **Dynamic Suffix Cleanup:** If combatants are defeated or removed from combat such that only one enemy NPC token remains, its tag suffix and active effect are automatically removed and its original name is restored.

## 14.1.5

### Bug Fixes

- **Token Placement Fix:** Eliminated circular reference recursion in letter extraction between synthetic actors and unlinked token documents (`token.actor.token`), resolving a `Maximum call stack size exceeded` error that prevented NPC tokens from being placed on the canvas.
- **Getter Safety:** Ensured token duplicate number resolution inside `HideNPCNames.getReplacementName` accesses `__name` or `_source.name` directly, preventing re-invocation of the document name getter.

## 14.1.4

### Improvements & Bug Fixes

- **Compatibility (hide-npc-names):** Comprehensive compatibility overhaul to ensure token tag suffixes (e.g. `[A]`) are never censored or stripped by `hide-npc-names` anywhere:
  - **Dynamic Class Patching:** Dynamically resolves and patches `HideNPCNames.getReplacementName`, `HideNPCNames.getReplacementInfo`, and `HideNPCNames.updateChatMessage`.
  - **Token & Combatant Names:** `token.name` and `combatant.name` now properly return the replacement name *with* the letter suffix for players (e.g. `Unknown Creature [A]`), ensuring native canvas nameplates, hover tooltips, targeting, and third-party UI modules reflect the token tag.
  - **Chat Message Censor Protection:** `HideNPCNames.updateChatMessage` now matches full tagged names as a whole and isolates base name parts when `hideParts` is enabled, explicitly excluding standalone letter tags (`[A]`) and single letters from match terms. This prevents redacting formulas, tooltips, descriptions, or normal text containing the letter.
  - **Combat Tracker:** Fixed an early-return bug in the combat tracker walk and ensured the tag suffix is always displayed for all tagged combatants.
  - **Canvas Nameplates:** Handles both player views and GM views (including when `hide-npc-names` appends `[Hidden]`).
  - **Multi-layer Fallback:** Added system-wide hook fallbacks covering both core Foundry chat and `dnd5e.renderChatMessage`.

## 14.1.3

### Bug Fixes

- **Compatibility (hide-npc-names):** Fixed an issue where the `hideParts` censor option in hide-npc-names would treat an NPC's single-letter suffix (e.g. `[A]`) as a match term, causing every occurrence of that letter in chat messages to be redacted. The previous patch was silently inert because it checked `window.HideNPCNames`, which is never set by hide-npc-names. The fix uses a two-layer approach: a direct monkey-patch of `HideNPCNames.updateChatMessage` via the module API at `ready` time, with a hook-based fallback that strips the suffix from `speaker.alias` before hide-npc-names' hook reads it.

## 14.1.2

### Improvements

- Updated the default token suffix format from ` A` to ` [A]` (e.g. `Goblin [A]`).

## 14.1.1

### Bug Fixes

* Suppressed scrolling status text when applying or removing letter effects.

### Improvements

* Ensured same enemy types are grouped together sequentially when "Unique letters globally" is enabled (e.g., Bugbear A, Bugbear B, Goblin C, Goblin D).

## 14.1.0

### Features

* Made the module system-agnostic by removing the strict dependency on `dnd5e`.
* Added dedicated support for Pathfinder 2e (`pf2e`) and Shadowdark (`shadowdark`) to accurately detect their NPC actor types.

## 14.0.2

### Features

* Add a new setting (default on) that gives unique letters across all types of actors. Example: Goblin A, Goblin B, Hobgoblin C, Hobgoblin D, Hobgoblin E.
* Add a new setting (default on) to optionally include unique creatures (singletons) in the lettering.

# 14.0.1

### Features

- Added a client-scoped "Debug Logging" setting (defaulting to off) to gate console logs.

### Bug Fixes

- When a token already has a letter suffix, the module now correctly detects and uses that suffix, ensuring the correct active effect is applied and removing any mismatching active effects to prevent double-applying letters.
- **Compatibility:** Added a built-in patch for the `hide-npc-names` module so that letter suffixes are preserved alongside hidden names on the canvas, in the combat tracker, and in chat messages.

## 14.0.0

Initial release.

### Features

- Automatic alphabetical suffix renaming for duplicate NPC tokens in combat
- Color-coded active effects with letter icons (A–Z) for visual identification
- Stable letter ordering — letters don't shift when combatants are removed
- Support for late additions to combat
- Optional name restoration on combat end (enabled by default)
- Customizable letter colors via settings menu (26 distinct high-contrast defaults)
- Configurable icon storage directory (defaults to `assets/niks-token-tags`)
- DnD5e-specific NPC detection with system-agnostic fallback
- Foundry VTT V13 and V14 compatible
