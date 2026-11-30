# Nik's Token Tags

[![Latest Downloads](https://img.shields.io/github/downloads/nschoenwald/niks-token-tags/latest/module.zip?label=latest%20downloads)](https://github.com/nschoenwald/niks-token-tags/releases/latest)
[![Total Downloads](https://img.shields.io/github/downloads/nschoenwald/niks-token-tags/module.zip?label=total%20downloads)](https://github.com/nschoenwald/niks-token-tags/releases)

A [Foundry VTT](https://foundryvtt.com/) module that automatically renames duplicate NPC tokens in combat with alphabetical suffixes and applies color-coded letter effects for easy identification.

<img width="1207" height="624" alt="image" src="https://github.com/user-attachments/assets/6a2663d9-35eb-4951-a734-2fcdde2e8a3f" />

---

## Compatibility

- **Foundry VTT:** V13 – V14
- **Game System:** System-agnostic (Dedicated support for DnD5e, PF2e, and Shadowdark)
- **Module Integrations:** Built-in deep compatibility with `hide-npc-names` ensuring token tag suffixes (`[A]`, `[B]`, etc.) are never censored or stripped on token nameplates, in the combat tracker, or in chat cards (sender alias, description, tooltips, and roll formulas).
---

## Features

- **Automatic alphabetical suffixes** — When two or more enemy NPC tokens are in combat, they are renamed with letter suffixes (e.g., "Goblin [A]", "Goblin [B]", "Goblin [C]"). Tokens count as duplicates when they share a name, so it doesn't matter whether they come from one actor or were each dragged in from a compendium. Letters follow the order the tokens were added to combat.
- **No tags for solitary enemies** — When there is only one enemy NPC token in the combat, tags and letter effects are not assigned.
- **Color-coded active effects** — Each letter gets a distinct, high-contrast colored icon applied as an active effect ("Token Tag A", "Token Tag B"…) on the token, making it easy to tell them apart at a glance.
- **Stable ordering** — Letters don't shift when a combatant is removed. If "Goblin [B]" is killed, "Goblin [A]" and "Goblin [C]" keep their letters.
- **Late additions supported** — Adding another token of the same creature to an existing combat automatically assigns the next available letter. A copied token that already carries a letter gets a new one.
- **Suffix cleanup** — If combatants are removed such that only one enemy NPC token remains in combat (or only one duplicate of a type when singletons are excluded), the remaining token's suffix and effect are automatically removed.
- **Optional name restoration** — A world setting allows restoring original token names when combat ends (enabled by default). With it on, a token removed from combat gets its name back right away, and turning the module off removes the letters from running combats.
- **Settings apply immediately** — Changing which tokens get letters updates running combats.
- **Customizable colors** — All 26 letter colors (background + text) can be configured per-world via the module settings. Changes show on tagged tokens right away.
- **System-agnostic** — Has dedicated support for DnD5e, PF2e, and Shadowdark to accurately detect NPCs, and falls back to checking `!combatant.hasPlayerOwner` for all other systems.

## Settings

| Setting | Default | Description |
|---------|---------|-------------|
| **Enable Token Tags** | ✅ On | Master toggle for the module |
| **Unique Letters Globally** | ✅ On | Assigns unique letters across all NPCs in the combat (e.g. Goblin [A], Hobgoblin [B]) rather than restarting for each creature name |
| **Letter Unique Creatures** | ❌ Off | When multiple enemies are in combat, unique creature types (singletons) also receive letters (e.g. Boss [A], Goblin [B]) |
| **Restore Names on Combat End** | ✅ On | Restore original token names and remove letter effects when combat is deleted |
| **Icon Storage Directory** | `assets/niks-token-tags` | Directory in user data where generated letter icons are stored (with a folder browse button). The file names contain the colors, so a color change adds new files |
| **Configure Colors** | — | Opens a configuration menu to customize the background and text color for each letter A–Z (color picker or hex value) |

## How It Works

1. When a combatant is added to combat, the module checks the number of enemy NPC tokens in combat. If there is only one enemy NPC token, no tags are assigned.
2. When two or more enemy NPC tokens are present, each eligible token is renamed with an alphabetical suffix (A, B, C…Z; past 26 tokens the letters start over at A).
3. A matching active effect with a colored letter icon is applied to each token for visual identification.
4. The token name is updated; the combat tracker shows it.
5. If combatants are removed until only a single enemy NPC remains, its tag and active effect are automatically removed. The removed token itself gets its name back if "Restore Names on Combat End" is on.

## Languages

🇬🇧 English · 🇩🇪 Deutsch · 🇫🇷 Français (thanks Kameleau)

Translations into other languages by native speakers are welcome as an issue or pull request.

## Credits

The icon generation and active effect system in this module is inspired by and adapted from [Token Color Marker](https://github.com/Gundancer/foundryvtt-token-color-marker) by **Gundancer**. Thank you for the excellent reference implementation!

---

## Modules by Nik

### 🧩 Nik's Tweaks
* **[Nik's Foundry Tweaks](https://github.com/nschoenwald/niks-foundry-tweaks)** – System-independent quality-of-life tweaks and the shared settings dashboard of Nik's Tweaks modules.

### 🎲 D&D 5e Specific
* **[Nik's DnD5e Tweaks](https://github.com/nschoenwald/niks-dnd5e-tweaks)** – Consolidated collection of quality-of-life enhancements and combat automation tweaks for DnD5e.
* **[Nik's Give & Take](https://github.com/nschoenwald/niks-give-and-take)** – Players hand items and money to other characters and the party, and take them from the party's stash.

### ⚔️ Combat & Token Tools
* **[Nik's Action HUD](https://github.com/nschoenwald/niks-action-hud)** – Sleek, modern canvas-docked Action HUD for quick access to attacks, spells, inventory, and utility rolls.
* **[Nik's Effects Panel](https://github.com/nschoenwald/niks-effects-panel)** – Floating panel next to the sidebar that shows the selected token's active effects, to check, disable or remove them without opening the character sheet.
* **[Nik's Token Tags](https://github.com/nschoenwald/niks-token-tags)** – Automatically numbers duplicate combatant NPCs (A, B, C…) with color-coded letter overlays.
* **[Nik's Shared NPC Initiative](https://github.com/nschoenwald/niks-shared-npc-initiative)** – Groups NPCs of the same type in combat so they share a single initiative roll.
* **[Nik's Movement Control](https://github.com/nschoenwald/niks-movement-control)** – GM controls to toggle player movement and automatically restrict/allow movement on combat start and end.
* **[Nik's Token Motion](https://github.com/nschoenwald/niks-token-motion)** – Tokens hop square by square like miniatures, lift and set down like chess pieces, or glide smoothly, and long moves no longer crawl across the map.
* **[Nik's Tiny Change Logs](https://github.com/nschoenwald/niks-tiny-changelogs)** – Compact, single-line chat messages logging token HP and Temp HP changes.

### 🎨 Visuals & Display
* **[Nik's Dynamic Roll Area](https://github.com/nschoenwald/niks-dynamic-roll-area)** – Dynamically restricts Dice So Nice 3D dice rolling area to exclude the sidebar / chat log across all screen resolutions and window sizes.

### ⚙️ Utilities & System Management
* **[Nik's Settings Locks](https://github.com/nschoenwald/niks-settings-locks)** – Soft-lock and hard-lock client settings and keybindings across all connected players.
* **[Nik's Compendium Search Tweaks](https://github.com/nschoenwald/niks-compendium-search-tweaks)** – Configure which compendium packs are included or excluded from native sidebar search.
* **[Nik's Copy Environment](https://github.com/nschoenwald/niks-copy-environment)** – Copy the list of systems, modules, and versions, and export/import game and player settings.
* **[Nik's Show & Tell](https://github.com/nschoenwald/niks-show-and-tell)** – Share popout images to chat and paste image files directly into chat messages.
* **[Nik's Zoom / Pan Options](https://github.com/nschoenwald/niks-zoom-pan-options)** – Touchpad and scroll wheel pan/zoom controls and canvas navigation enhancements.
* **[Nik's Scene Transformations](https://github.com/nschoenwald/niks-scene-transformations)** – Rotate scenes or add playable space around them, with tokens, walls, lights, tiles and regions moved along so everything stays in place.
* **[Nik's Wall Height](https://github.com/nschoenwald/niks-wall-height)** – Give walls a bottom and top elevation, so tokens, lights and sounds above or below a wall ignore it.
* **[Nik's Scene Defaults](https://github.com/nschoenwald/niks-scene-defaults)** – Set your own defaults for new scenes (grid, vision, fog, lighting, background and more), so you don't have to change them on every scene.
