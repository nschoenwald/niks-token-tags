# Nik's Token Tags

[![Latest Downloads](https://img.shields.io/github/downloads/nschoenwald/niks-token-tags/latest/module.zip?label=latest%20downloads)](https://github.com/nschoenwald/niks-token-tags/releases/latest)
[![Total Downloads](https://img.shields.io/github/downloads/nschoenwald/niks-token-tags/module.zip?label=total%20downloads)](https://github.com/nschoenwald/niks-token-tags/releases)

A [Foundry VTT](https://foundryvtt.com/) module that automatically renames duplicate NPC tokens in combat with alphabetical suffixes and marks them with a colored letter badge for easy identification.

<img width="1207" height="624" alt="image" src="https://github.com/user-attachments/assets/6a2663d9-35eb-4951-a734-2fcdde2e8a3f" />

---

## Compatibility

- **Foundry VTT:** V14 (14.371 or newer)
- **Game System:** System-agnostic (Dedicated support for DnD5e, PF2e, and Shadowdark)
- **Module Integrations:** Works with [Nik's Hide NPC Names](https://github.com/nschoenwald/niks-hide-npc-names): players see "Unknown Creature [A]", so they can tell hidden enemies apart. The original `hide-npc-names` isn't supported anymore: names it hides show no letter, but the badges stay visible.

---

## Features

- **Automatic alphabetical suffixes** — When two or more enemy NPC tokens of the same kind are in combat, they are renamed with letter suffixes (e.g., "Goblin [A]", "Goblin [B]", "Goblin [C]"). Tokens count as duplicates when they share a name, so it doesn't matter whether they come from one actor or were each dragged in from a compendium. Numbers and adjectives Foundry adds by itself ("Goblin (2)", "Angry Goblin") are ignored for this.
- **Colored letter badges** — Each letter has its own high-contrast color. The badge is shown on the token and in the combat tracker, making it easy to tell enemies apart at a glance. You choose where, or turn it off in either place.
- **No tags for solitary enemies** — When there is only one enemy NPC token in the combat, it gets no letter.
- **Stable letters** — Letters don't shift when a combatant is removed. If "Goblin [B]" is removed, "Goblin [A]" and "Goblin [C]" keep their letters. Past 26 enemies the letters go on with AA, AB…
- **Late additions supported** — Adding another token of the same creature to an existing combat automatically assigns the first free letter. A copied token that already carries a letter gets a new one.
- **Renaming is fine** — A tagged token keeps its letter if you rename it during combat. You can also change the letter by editing it in the name.
- **Suffix cleanup** — If only one enemy NPC token remains in combat (or only one of a kind, unless unique creatures get letters too), its letter is removed. The same happens when an enemy turns friendly.
- **Optional name restoration** — Original token names are restored when combat ends or a token leaves it (enabled by default). With it on, turning the module off removes the letters from running combats.
- **Always up to date** — Changed settings apply to running combats, and anything that changed while no GM was connected is made up for on the next login.
- **Customizable colors** — All 26 letter colors (background + text) can be configured per world via the module settings. Changes show on all tokens right away.
- **System-agnostic** — Has dedicated support for DnD5e, PF2e, and Shadowdark to accurately detect NPCs. In all other systems, every token without a player owner counts as an NPC.

## Settings

| Setting | Default | Description |
|---------|---------|-------------|
| **Enable Token Tags** | ✅ On | Master toggle for the module |
| **Unique Letters Globally** | ✅ On | Assigns unique letters across all NPCs in the combat (e.g. Goblin [A], Hobgoblin [B]) rather than restarting for each creature name |
| **Letter Unique Creatures** | ❌ Off | When multiple enemies are in combat, unique creature types (singletons) also receive letters (e.g. Boss [A], Goblin [B]) |
| **Letter Neutral Creatures** | ✅ On | Neutral tokens are treated like enemies. Turn it off to letter only hostile and secret tokens |
| **Letter Hidden Creatures** | ✅ On | Creatures hidden from players receive letters right away. Turn it off to give them one only once they are revealed, so a gap in the letters doesn't give them away |
| **Restore Names on Combat End** | ✅ On | Restore original token names and remove letters when combat is deleted or a token leaves it |
| **Badge on Tokens** | Top Right | Where the badge is shown on tokens: any corner or edge, the center, or not at all |
| **Badge in the Combat Tracker** | In Front of the Effects | Where the badge is shown in the combat tracker: in front of the name or the effects, or not at all |
| **Letter Color Settings** | — | Opens a menu to customize the background and text color for each letter A–Z (color picker or hex value) |
| **Leftover Letters** | — | Removes the letters of all tokens that aren't in combat, on every scene |

## How It Works

1. When something relevant changes (combatants, names, dispositions, settings…), the module checks all combats. If there is only one enemy NPC token, no letters are assigned.
2. Otherwise each eligible token is renamed with a letter. Letters go creature by creature, in the order they were added to combat: two Goblins get A and B, two Orcs C and D.
3. The letter is stored on the token. Every client draws the badge from it, so no active effects or image files are created.
4. When a token leaves combat, its name is restored and its letter removed, if "Restore Names on Combat End" is on.

## Languages

🇬🇧 English · 🇩🇪 Deutsch · 🇫🇷 Français (thanks Kameleau)

Translations into other languages by native speakers are welcome as an issue or pull request.

## Credits

The colored letter icons of this module are inspired by [Token Color Marker](https://github.com/Gundancer/foundryvtt-token-color-marker) by **Gundancer**. Thank you for the excellent reference implementation!

---

## Modules by Nik

All modules by Nik, with what they do: **[nschoenwald.github.io](https://nschoenwald.github.io/)**
