// The music of the page (D_music_moods). There is one from the title on, and a town that is
// opened from it goes on with the same piece: `start.ts` makes it, `game.ts` tells it the
// town's mood, when the herald speaks and when the clock stands. It lives by a timer of its
// own, not by the frames of the picture, so that it needs no town.
//
// Sound starts only after a press (FR-AUD-01), stops with a hidden page, and is outside the
// simulation: nothing here is saved with a town, and chance is the browser's own.

import { createMusicPlayer, createWebMusicOutput, type MusicContextLike, type MusicFacts, type MusicPiece } from "@rc/audio";
import type { MusicDef, MusicFilesDef, MusicMood, MusicPieceDef } from "@rc/content";
import type { MusicBridge, MusicSnapshot } from "@rc/ui";

import type { SettingsStore } from "../voice/settings";
import { keepMusicSettings, readMusicSettings, type MusicSettings } from "./settings";

/** How often the player looks at the clock: well under a fade, and next to no work. */
const TICK_MS = 250;

export interface MusicDebug extends MusicFacts<MusicMood> {
  readonly volumePercent: number;
  readonly muted: boolean;
  /** What the output was asked for and played, the state of its context, and its two gains now. */
  readonly output: { readonly context: string; readonly requested: number; readonly started: number; readonly failed: number; readonly level: number; readonly volume: number };
}

export interface PageMusic extends MusicBridge {
  /** To be called from a click or a key press. */
  unlock(): void;
  setMood(mood: MusicMood): void;
  setDucked(ducked: boolean): void;
  setPaused(paused: boolean): void;
  facts(): MusicDebug;
}

export interface PageMusicOptions {
  readonly music: MusicDef;
  readonly files: MusicFilesDef;
  readonly store: SettingsStore;
  createContext(): MusicContextLike | null;
  load(url: string): Promise<ArrayBuffer>;
  now(): number;
  random(): number;
  every(ms: number, run: () => void): void;
  /** Tells whether the page can be seen, at once and with every change. */
  watchHidden(told: (hidden: boolean) => void): void;
}

/** One playing of a piece as the player needs it: how long it is, and where a loop jumps back. */
export function pieceOf(def: MusicPieceDef, file: string): MusicPiece {
  const round = def.endMs - def.startMs;
  // From the middle of the stretch the file carries twice, back by one round: clear of what a decoder leaves at the ends.
  const jump = Math.floor(def.wrapMs / 2);
  return { id: def.id, url: `./${file}`, lengthMs: round * def.rounds, loop: def.rounds > 1 ? { startMs: jump, endMs: jump + round } : null };
}

export function createPageMusic(options: PageMusicOptions): PageMusic {
  const { music, store } = options;
  const pieces = music.pieces.flatMap((def) => {
    const file = options.files.files.find((shipped) => shipped.piece === def.id);
    return file === undefined ? [] : [pieceOf(def, file.file)];
  });
  let settings: MusicSettings = { volumePercent: music.play.defaultVolumePercent, muted: false };
  /** Nothing sounds before the player's own setting is known: who turned the music off never hears it begin. */
  let known = false;
  const output = createWebMusicOutput({ createContext: () => options.createContext(), load: (url) => options.load(url), volumePercent: settings.volumePercent });
  const player = createMusicPlayer<MusicMood>({
    pieces, moods: music.moods, mood: "start", urgent: "trouble", play: music.play, output,
    now: () => options.now(), random: () => options.random(), off: true,
  });
  const listeners = new Set<(snapshot: MusicSnapshot) => void>();
  const apply = (): void => {
    output.setVolume(settings.volumePercent);
    // At volume 0 no file is fetched either.
    player.setOff(!known || settings.muted || settings.volumePercent === 0);
    for (const listener of listeners) listener(settings);
  };
  const change = (next: MusicSettings): void => {
    known = true; // a press on the switch says more than what was kept
    settings = next;
    keepMusicSettings(store, settings);
    apply();
    player.tick();
  };
  void readMusicSettings(store, music.play.defaultVolumePercent).then((kept) => {
    if (known) return;
    known = true;
    settings = kept;
    apply();
  });
  options.watchHidden((hidden) => player.setHidden(hidden));
  options.every(TICK_MS, () => player.tick());
  return {
    subscribe(listener) {
      listeners.add(listener);
      listener(settings);
      return () => void listeners.delete(listener);
    },
    setVolume: (percent) => change({ ...settings, volumePercent: percent }),
    setMuted: (muted) => change({ ...settings, muted }),
    unlock: () => output.unlock(),
    setMood: (mood) => player.setMood(mood),
    setDucked: (ducked) => player.setDucked(ducked),
    setPaused: (paused) => player.setPaused(paused),
    facts: () => ({ ...player.facts(), ...settings, output: output.stats }),
  };
}

/** The music with the browser's own clock, chance, timer and page. `createContext` may be shared with the voice. */
export function browserMusic(music: MusicDef, files: MusicFilesDef, store: SettingsStore, createContext: () => MusicContextLike | null): PageMusic {
  const page = createPageMusic({
    music, files, store, createContext,
    async load(url) {
      const response = await fetch(url);
      if (!response.ok) throw new Error(`music file: ${String(response.status)}`);
      return response.arrayBuffer();
    },
    now: () => performance.now(),
    random: () => Math.random(),
    every: (ms, run) => void window.setInterval(run, ms),
    watchHidden(told) {
      const tell = (): void => told(document.visibilityState === "hidden");
      document.addEventListener("visibilitychange", tell);
      tell();
    },
  });
  // In the capture phase, so that the press counts whoever handles it afterwards; and every one, since a browser may put sound to sleep again.
  for (const gesture of ["click", "touchend", "keydown"] as const) window.addEventListener(gesture, () => page.unlock(), true);
  return page;
}

/** One context for all sound of the page (architecture, "Audio"): made at the first call, the same one after. */
export function sharedContext(create: () => unknown): () => MusicContextLike | null {
  let made: MusicContextLike | null | undefined;
  return () => (made ??= create() as MusicContextLike | null);
}
