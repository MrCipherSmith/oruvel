// The voice setting of this player: how loud, and whether at all. It belongs to the profile
// (FR-SAVE-14): it is kept beside the saves, in the storage's small values, and never in a
// save, so it holds for every city and no city's state knows of it. No localStorage (SAV-X1).

import type { JsonValue, SaveResult } from "@rc/save";

export interface VoiceSettings {
  /** 0 to 100. */
  readonly volumePercent: number;
  readonly muted: boolean;
}

/** The name of the setting among the storage's small values. */
export const VOICE_SETTINGS_KEY = "settings.voice";

/** The part of the save storage that is used. */
export interface SettingsStore {
  readMeta(key: string): Promise<SaveResult<JsonValue | null>>;
  writeMeta(key: string, value: JsonValue): Promise<SaveResult<null>>;
}

/** What was kept, read with care: anything that is not a setting gives the default. */
export function voiceSettingsFrom(kept: unknown, defaultVolumePercent: number): VoiceSettings {
  const from = typeof kept === "object" && kept !== null ? (kept as Record<string, unknown>) : {};
  const volume = from["volumePercent"];
  return {
    volumePercent: typeof volume === "number" && Number.isFinite(volume) ? Math.max(0, Math.min(100, Math.round(volume))) : defaultVolumePercent,
    muted: from["muted"] === true,
  };
}

/** Never fails: a storage that cannot be read gives the default, and the game goes on. */
export async function readVoiceSettings(store: SettingsStore, defaultVolumePercent: number): Promise<VoiceSettings> {
  try {
    const read = await store.readMeta(VOICE_SETTINGS_KEY);
    return voiceSettingsFrom(read.ok ? read.value : null, defaultVolumePercent);
  } catch {
    return voiceSettingsFrom(null, defaultVolumePercent);
  }
}

/** Keeps the setting. A write that fails loses the setting for the next visit and nothing else. */
export function keepVoiceSettings(store: SettingsStore, settings: VoiceSettings): void {
  void store.writeMeta(VOICE_SETTINGS_KEY, { volumePercent: settings.volumePercent, muted: settings.muted }).catch(() => undefined);
}
