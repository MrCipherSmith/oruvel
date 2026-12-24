// The music setting of this player: how loud, and whether at all. Kept in the profile
// beside the voice's (../voice/settings.ts), in the same shape and with the same care.

import { voiceSettingsFrom, type SettingsStore } from "../voice/settings";

export interface MusicSettings {
  /** 0 to 100. */
  readonly volumePercent: number;
  readonly muted: boolean;
}

/** The name of the setting among the storage's small values. */
export const MUSIC_SETTINGS_KEY = "settings.music";

/** Never fails: a storage that cannot be read gives the default. */
export async function readMusicSettings(store: SettingsStore, defaultVolumePercent: number): Promise<MusicSettings> {
  const read = await store.readMeta(MUSIC_SETTINGS_KEY).catch(() => null);
  return voiceSettingsFrom(read?.ok === true ? read.value : null, defaultVolumePercent);
}

/** A write that fails loses the setting for the next visit and nothing else. */
export function keepMusicSettings(store: SettingsStore, settings: MusicSettings): void {
  void store.writeMeta(MUSIC_SETTINGS_KEY, { volumePercent: settings.volumePercent, muted: settings.muted }).catch(() => undefined);
}
