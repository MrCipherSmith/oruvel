// The voice setting of the player: read with care, kept beside the saves, never in one.
import { createMemoryStorage, fail } from "@rc/save";
import { describe, expect, it } from "vitest";

import { VOICE_SETTINGS_KEY, keepVoiceSettings, readVoiceSettings, voiceSettingsFrom, type SettingsStore } from "./settings";

describe("the voice setting", () => {
  it("is the default when nothing was kept, or something else", () => {
    expect(voiceSettingsFrom(null, 80)).toEqual({ volumePercent: 80, muted: false });
    expect(voiceSettingsFrom("loud", 80)).toEqual({ volumePercent: 80, muted: false });
    expect(voiceSettingsFrom({ volumePercent: "9", muted: "yes" }, 80)).toEqual({ volumePercent: 80, muted: false });
  });

  it("is held to 0..100 and whole numbers", () => {
    expect(voiceSettingsFrom({ volumePercent: 140, muted: true }, 80)).toEqual({ volumePercent: 100, muted: true });
    expect(voiceSettingsFrom({ volumePercent: -3 }, 80)).toEqual({ volumePercent: 0, muted: false });
    expect(voiceSettingsFrom({ volumePercent: 44.6 }, 80)).toEqual({ volumePercent: 45, muted: false });
    expect(voiceSettingsFrom({ volumePercent: Number.NaN }, 80)).toEqual({ volumePercent: 80, muted: false });
  });

  it("is kept in the storage's small values and read back", async () => {
    const storage = createMemoryStorage();
    expect(await readVoiceSettings(storage, 80)).toEqual({ volumePercent: 80, muted: false });
    keepVoiceSettings(storage, { volumePercent: 45, muted: true });
    await Promise.resolve();
    expect(await readVoiceSettings(storage, 80)).toEqual({ volumePercent: 45, muted: true });
    const kept = await storage.readMeta(VOICE_SETTINGS_KEY);
    expect(kept.ok && kept.value).toEqual({ volumePercent: 45, muted: true });
    // Nothing of it is a save.
    const index = await storage.readIndex();
    expect(index.ok && index.value.slots).toEqual([]);
  });

  it("falls back to the default when the storage cannot be read, and goes on when it cannot be written", async () => {
    const broken: SettingsStore = {
      readMeta: () => Promise.resolve(fail("save.blocked.unavailable")),
      writeMeta: () => Promise.reject(new Error("no storage")),
    };
    expect(await readVoiceSettings(broken, 70)).toEqual({ volumePercent: 70, muted: false });
    expect(() => keepVoiceSettings(broken, { volumePercent: 10, muted: false })).not.toThrow();
    const thrown: SettingsStore = { readMeta: () => Promise.reject(new Error("no storage")), writeMeta: broken.writeMeta };
    expect(await readVoiceSettings(thrown, 70)).toEqual({ volumePercent: 70, muted: false });
  });
});
