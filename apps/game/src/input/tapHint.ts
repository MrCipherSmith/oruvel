// Whether this player has already placed something with a finger. Until then the strip of the
// tool in hand says that a tap on the map marks the place (D_upright_one_line). It is the
// player's own (the profile), kept beside the saves as the other settings are, and never in a save.

import type { InputSettingsStore } from "./settings";

export const TAP_HINT_KEY = "settings.tapHint";

/** Never fails: a storage that cannot be read gives "not yet", and the hint is shown once more. */
export async function readTapKnown(store: InputSettingsStore): Promise<boolean> {
  try {
    const read = await store.readMeta(TAP_HINT_KEY);
    const kept = read.ok ? read.value : null;
    return typeof kept === "object" && kept !== null && (kept as Record<string, unknown>)["placed"] === true;
  } catch {
    return false;
  }
}

/** A write that fails shows the hint again on the next visit and nothing else. */
export function keepTapKnown(store: InputSettingsStore): void {
  void store.writeMeta(TAP_HINT_KEY, { placed: true }).catch(() => undefined);
}
