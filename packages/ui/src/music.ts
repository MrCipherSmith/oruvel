// The setting of the background music on screen (D_music_moods): how loud, and whether at
// all. A port of its own, built as the voice's is (voice.ts): the shell pushes the setting
// when it changed, the interface calls back with what the player asked for.

import { signal } from "@preact/signals";

export interface MusicSnapshot {
  /** 0 to 100. */
  readonly volumePercent: number;
  readonly muted: boolean;
}

/** The shell's side of the setting. */
export interface MusicBridge {
  /** Registers the receiver of the setting and sends it the current one at once. Returns "stop". */
  subscribe(listener: (snapshot: MusicSnapshot) => void): () => void;
  setVolume(percent: number): void;
  setMuted(muted: boolean): void;
}

/** Null without a shell: the menu then has no such row. */
export const music = signal<MusicSnapshot | null>(null);

let port: MusicBridge | null = null;
let stop: (() => void) | null = null;

/** Joins the interface to the shell's music, or with null takes the row away. */
export function connectMusic(next: MusicBridge | null): void {
  stop?.();
  stop = null;
  port = next;
  if (next === null) {
    music.value = null;
    return;
  }
  stop = next.subscribe((snapshot) => {
    music.value = { volumePercent: snapshot.volumePercent, muted: snapshot.muted };
  });
}

export function setMusicVolume(percent: number): void {
  port?.setVolume(Math.max(0, Math.min(100, Math.round(percent))));
}

export function setMusicMuted(muted: boolean): void {
  port?.setMuted(muted);
}
