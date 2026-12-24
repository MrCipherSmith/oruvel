// The input setting of this player: what scrolling over the map does. It belongs to the
// profile, as the voice setting does (voice/settings.ts): it is kept beside the saves, in the
// storage's small values, and never in a save, so it holds for every city.

import type { JsonValue, SaveResult } from "@rc/save";

import { DEFAULT_INPUT_SETTINGS, SCROLL_GESTURES, type InputSettings, type ScrollGesture } from "./tunables";

/** The name of the setting among the storage's small values. */
export const INPUT_SETTINGS_KEY = "settings.input";

/** The part of the save storage that is used. */
export interface InputSettingsStore {
  readMeta(key: string): Promise<SaveResult<JsonValue | null>>;
  writeMeta(key: string, value: JsonValue): Promise<SaveResult<null>>;
}

const isScrollGesture = (value: unknown): value is ScrollGesture => SCROLL_GESTURES.some((known) => known === value);

/** What was kept, read with care: anything that is not a setting gives the default. */
export function inputSettingsFrom(kept: unknown): InputSettings {
  const from = typeof kept === "object" && kept !== null ? (kept as Record<string, unknown>) : {};
  const scroll = from["scrollGesture"];
  return { scrollGesture: isScrollGesture(scroll) ? scroll : DEFAULT_INPUT_SETTINGS.scrollGesture };
}

/** Never fails: a storage that cannot be read gives the default, and the game goes on. */
export async function readInputSettings(store: InputSettingsStore): Promise<InputSettings> {
  try {
    const read = await store.readMeta(INPUT_SETTINGS_KEY);
    return inputSettingsFrom(read.ok ? read.value : null);
  } catch {
    return inputSettingsFrom(null);
  }
}

/** Keeps the setting. A write that fails loses the setting for the next visit and nothing else. */
export function keepInputSettings(store: InputSettingsStore, settings: InputSettings): void {
  void store.writeMeta(INPUT_SETTINGS_KEY, { scrollGesture: settings.scrollGesture }).catch(() => undefined);
}

/** The setting after this one, for a control that goes round them. */
export function nextScrollGesture(current: ScrollGesture): ScrollGesture {
  return SCROLL_GESTURES[(SCROLL_GESTURES.indexOf(current) + 1) % SCROLL_GESTURES.length] ?? DEFAULT_INPUT_SETTINGS.scrollGesture;
}
