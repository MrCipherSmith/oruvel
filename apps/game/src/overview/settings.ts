// Whether the overview of the valley stands open: the player's own (the profile), kept beside the
// saves as the other settings are, and never in a save. It holds for a full window; in a low and
// a tall one the overview starts folded every time, because it takes the town's room there.

import type { InputSettingsStore } from "../input/settings";

export const OVERVIEW_SETTINGS_KEY = "settings.overview";

/** Never fails: a storage that cannot be read gives "open". */
export async function readOverviewOpen(store: InputSettingsStore): Promise<boolean> {
  try {
    const read = await store.readMeta(OVERVIEW_SETTINGS_KEY);
    const kept = read.ok ? read.value : null;
    return !(typeof kept === "object" && kept !== null && (kept as Record<string, unknown>)["open"] === false);
  } catch {
    return true;
  }
}

/** A write that fails loses the setting for the next visit and nothing else. */
export function keepOverviewOpen(store: InputSettingsStore, open: boolean): void {
  void store.writeMeta(OVERVIEW_SETTINGS_KEY, { open }).catch(() => undefined);
}
