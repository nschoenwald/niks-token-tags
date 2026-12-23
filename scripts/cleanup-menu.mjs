import { MODULE } from './const.mjs';
import { cleanUp } from './migration.mjs';

/** Settings menu that has no window of its own: it asks for confirmation, then cleans up. */
export class CleanupMenu extends foundry.applications.api.ApplicationV2 {

  /** @override */
  async render() {
    const confirmed = await foundry.applications.api.DialogV2.confirm({
      window: { title: `${MODULE}.cleanup.title`, icon: 'fa-solid fa-broom' },
      content: `<p>${_loc(`${MODULE}.cleanup.content`)}</p>`,
    });
    if (!confirmed) return this;
    try {
      const count = await cleanUp();
      ui.notifications.info(_loc(`${MODULE}.cleanup.done`, { count }));
    } catch (error) {
      console.error(`${MODULE} | Failed to clean up:`, error);
      ui.notifications.error(_loc(`${MODULE}.cleanup.failed`));
    }
    return this;
  }
}
