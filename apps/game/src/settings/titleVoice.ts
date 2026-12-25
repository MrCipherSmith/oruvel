// The voice's setting on the title, where no herald speaks yet: the same port the town's voice
// has (voice/voice.ts), with no line, no letter and nothing to listen to. What is set here is
// kept, and the town that is opened reads it.

import type { VoiceBridge, VoiceSnapshot } from "@rc/ui";

import { keepVoiceSettings, readVoiceSettings, type SettingsStore, type VoiceSettings } from "../voice/settings";

export function createTitleVoice(store: SettingsStore, defaultVolumePercent: number, recorded: () => boolean): VoiceBridge {
  let settings: VoiceSettings = { volumePercent: defaultVolumePercent, muted: false };
  let changed = false;
  const listeners = new Set<(snapshot: VoiceSnapshot) => void>();
  const snapshot = (): VoiceSnapshot => ({
    strip: null, reading: null, voiced: [], victoryKey: null, letter: { textKey: null, number: 1, count: 1, unread: 0 }, ...settings, recorded: recorded(),
  });
  const tell = (): void => {
    for (const listener of [...listeners]) listener(snapshot());
  };
  const change = (next: VoiceSettings): void => {
    changed = true;
    settings = next;
    keepVoiceSettings(store, settings);
    tell();
  };
  void readVoiceSettings(store, defaultVolumePercent).then((kept) => {
    if (changed) return;
    settings = kept;
    tell();
  });
  const nothing = (): void => undefined;
  return {
    subscribe(listener) {
      listeners.add(listener);
      listener(snapshot());
      return () => void listeners.delete(listener);
    },
    setVolume: (volumePercent) => change({ ...settings, volumePercent }),
    setMuted: (muted) => change({ ...settings, muted }),
    dismissLine: nothing, listen: nothing, hush: nothing, turnLetter: nothing,
  };
}
