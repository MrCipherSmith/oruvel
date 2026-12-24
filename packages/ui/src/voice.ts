// The voice on screen (D_voice_in_game): the words of the line the herald is saying, the
// reading of the Council's letters, and the one setting of the voice. Every sound has its
// words here, and the words are shown whether or not anything is heard (FR-AUD-01).
//
// A port of its own beside `UiBridge` and `GuidanceBridge`, built the same way: the shell
// pushes a snapshot when something changed, the interface calls back with what the player
// asked for. Nothing here plays a sound or knows a file.

import { batch, signal } from "@preact/signals";
import type { TextKey } from "@rc/content";

/** A panel that shows a letter of the Council: the mission's letter, and the victory card. */
export type VoicePanel = "letter" | "victory";

/** The herald's line shown on the strip. */
export interface VoiceLineSnapshot {
  /** The line's id in the story script. */
  readonly id: string;
  readonly textKey: TextKey;
  /** True while the words are also heard. */
  readonly spoken: boolean;
}

/** The letters of the Council in the letter panel: the one that opened the mission and those that came during it. */
export interface VoiceLetterSnapshot {
  /** The words of the letter that is shown, or null for the opening letter, whose words the panel has from the mission. */
  readonly textKey: TextKey | null;
  /** Which letter is shown (1 is the opening one), of how many. */
  readonly number: number;
  readonly count: number;
  /** Letters that were not opened yet: the letter button is marked. */
  readonly unread: number;
}

export interface VoiceSnapshot {
  readonly strip: VoiceLineSnapshot | null;
  /** The panel with the letter that is read aloud now, or will be from the first click on; null for none. */
  readonly reading: VoicePanel | null;
  /** The panels with a letter that has a recording in this language: they offer "listen". */
  readonly voiced: readonly VoicePanel[];
  /** The words of the Council's letter on the victory card, or null when this mission has none. */
  readonly victoryKey: TextKey | null;
  readonly letter: VoiceLetterSnapshot;
  /** 0 to 100. */
  readonly volumePercent: number;
  readonly muted: boolean;
  /** False when this language has no recording at all: the voice then is text only. */
  readonly recorded: boolean;
}

/** The shell's side of the voice. */
export interface VoiceBridge {
  /** Registers the receiver of snapshots and sends it the current one at once. Returns "stop". */
  subscribe(listener: (snapshot: VoiceSnapshot) => void): () => void;
  setVolume(percent: number): void;
  setMuted(muted: boolean): void;
  /** Takes the line off the strip; its voice stops. */
  dismissLine(id: string): void;
  /** Reads a panel's letter aloud from its start. */
  listen(panel: VoicePanel): void;
  /** Ends the reading of a panel's letter. */
  hush(panel: VoicePanel): void;
  /** Shows the letter before (-1) or after (1) the one in the letter panel. */
  turnLetter(step: 1 | -1): void;
}

/** Steps of the volume slider, in percent. Interface only: how fine a hand can set it. */
export const VOLUME_STEP = 5;

export const voice = signal<VoiceSnapshot | null>(null);
/** Pure interface state: whether the voice setting is unfolded. */
export const voiceOpen = signal(false);

let port: VoiceBridge | null = null;
let stop: (() => void) | null = null;

const same = (a: unknown, b: unknown): boolean => a === b || JSON.stringify(a) === JSON.stringify(b);

/** Joins the interface to the shell's voice, or with null takes it away: no strip, no setting, no "listen". */
export function connectVoice(next: VoiceBridge | null): void {
  stop?.();
  stop = null;
  port = next;
  if (next === null) {
    batch(() => {
      voice.value = null;
      voiceOpen.value = false;
    });
    return;
  }
  stop = next.subscribe((snapshot) => {
    if (!same(voice.value, snapshot)) voice.value = snapshot;
  });
}

export function setVoiceVolume(percent: number): void {
  port?.setVolume(Math.max(0, Math.min(100, Math.round(percent))));
}

export function setVoiceMuted(muted: boolean): void {
  port?.setMuted(muted);
}

export function dismissVoiceLine(id: string): void {
  port?.dismissLine(id);
}

/** "Listen" and "stop" of a letter: one button. */
export function toggleReading(panel: VoicePanel): void {
  if (voice.value?.reading === panel) port?.hush(panel);
  else port?.listen(panel);
}

export function turnLetter(step: 1 | -1): void {
  port?.turnLetter(step);
}

/** Escape: folds the voice setting. False when it was not open. */
export function closeVoiceLayer(): boolean {
  if (!voiceOpen.value) return false;
  voiceOpen.value = false;
  return true;
}
