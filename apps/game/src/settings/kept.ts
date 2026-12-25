// What is kept of the settings of this file's folder: the picture, the size of the interface,
// the language, how the Herald's subjects come, and the hints. They are the player's own (the profile), kept beside the saves in the
// storage's small values like the settings of the input, the voice and the music, and never in
// a save. What is read is not trusted: each part that is not a setting is its default.

import { HINT_IDS, loadMessages, type HintId, type MessageShows } from "@rc/content";
import type { JsonValue } from "@rc/save";
import { LANGUAGES, PICTURE_PRESETS, UI_SCALES, type HintsSetting, type Language, type PicturePreset, type UiScale } from "@rc/ui";

import type { InputSettingsStore } from "../input/settings";

export const PICTURE_SETTINGS_KEY = "settings.picture";
export const INTERFACE_SETTINGS_KEY = "settings.interface";
export const LANGUAGE_KEY = "settings.language";
export const MESSAGES_SETTINGS_KEY = "settings.messages";
export const HINTS_KEY = "settings.hints";

export interface PictureSettings {
  readonly preset: PicturePreset;
  /** Null: as the player's system says. */
  readonly calm: boolean | null;
  /** The fast picture was offered: it is offered once and never again (FR-SET-03). */
  readonly fastOffered: boolean;
}

/** Balanced by default (FR-SET-03). */
export const DEFAULT_PICTURE: PictureSettings = { preset: "balanced", calm: null, fastOffered: false };
export const DEFAULT_SCALE: UiScale = 100;
export const DEFAULT_LANGUAGE: Language = "ru";

const fieldsOf = (kept: unknown): Record<string, unknown> => (typeof kept === "object" && kept !== null ? (kept as Record<string, unknown>) : {});

export function pictureFrom(kept: unknown): PictureSettings {
  const { preset, calm, fastOffered } = fieldsOf(kept);
  return {
    preset: PICTURE_PRESETS.find((known) => known === preset) ?? DEFAULT_PICTURE.preset,
    calm: typeof calm === "boolean" ? calm : null,
    fastOffered: fastOffered === true,
  };
}

export const scaleFrom = (kept: unknown): UiScale => UI_SCALES.find((known) => known === fieldsOf(kept)["scale"]) ?? DEFAULT_SCALE;

/** Only what the player set otherwise than the data says: a subject whose usual way changes later changes for everyone who never touched it. */
export type SubjectsShown = Readonly<Record<string, MessageShows>>;
export function subjectsFrom(kept: unknown): SubjectsShown {
  const shown = fieldsOf(fieldsOf(kept)["shows"]);
  const out: Record<string, MessageShows> = {};
  for (const { id, shows } of loadMessages().subjects) {
    const said = shown[id];
    if ((said === "card" || said === "log") && said !== shows) out[id] = said;
  }
  return out;
}

export const DEFAULT_HINTS: HintsSetting = { on: true, seen: [] };
export function hintsFrom(kept: unknown): HintsSetting {
  const { on, seen } = fieldsOf(kept);
  return { on: on !== false, seen: HINT_IDS.filter((id: HintId) => Array.isArray(seen) && (seen as unknown[]).includes(id)) };
}

/** Null when none was chosen. */
export const languageFrom = (kept: unknown): Language | null => LANGUAGES.find((known) => known === fieldsOf(kept)["language"]) ?? null;

/** Never fails: a storage that cannot be read has kept nothing. */
export async function readKept(store: InputSettingsStore, key: string): Promise<JsonValue | null> {
  try {
    const read = await store.readMeta(key);
    return read.ok ? read.value : null;
  } catch {
    return null;
  }
}

/** A write that fails loses the setting for the next visit and nothing else. */
export function keep(store: InputSettingsStore, key: string, value: JsonValue): void {
  void store.writeMeta(key, value).catch(() => undefined);
}
