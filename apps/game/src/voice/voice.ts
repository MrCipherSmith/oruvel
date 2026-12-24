// The voice of the game, joined (D_voice_in_game): the cues say which line belongs to what
// happened, the queue says which line is said now, the output plays its recording, and the
// interface is told which words stand on screen. This is the shell's side of `VoiceBridge`.
//
// It reads the simulation view and events and gives the simulation nothing back: no command,
// no pause, no wait (FR-AUD-06). What it keeps with the city (`saved`, in the save's
// interface section, never hashed) is which lines were said. How loud the voice is belongs
// to the player, not to a city: `settings.ts`.
//
// A line without a recording in the language of the page is shown and not spoken: the
// Russian recording is never played under English words. A recording in another language is
// found by itself once its files are listed (data/voice-files.json): no code names a language.

import type { VoiceQueue, VoiceRequest } from "@rc/audio";
import { createVoiceQueue, type VoiceOutput } from "@rc/audio";
import { voiceFileOf, type ContentDb, type MissionSpec, type TextKey, type VoiceDef, type VoiceFile, type VoiceFilesDef } from "@rc/content";
import type { JsonObject } from "@rc/save";
import type { SimEvent, SimView } from "@rc/sim-core";
import type { VoiceBridge, VoicePanel, VoiceSnapshot } from "@rc/ui";

import { createVoiceCues, type ToldMessage } from "./cues";
import type { VoiceSettings } from "./settings";

export interface GameVoiceOptions {
  readonly view: SimView;
  readonly content: ContentDb;
  readonly mission: MissionSpec | null;
  /** The language of the page ("ru", "en"). */
  readonly language: string;
  readonly voice: VoiceDef;
  readonly files: VoiceFilesDef;
  readonly output: VoiceOutput & { setVolume(percent: number): void };
  /** Real time in milliseconds. */
  readonly clock: { now(): number };
  /** True for a city that came from a save. */
  readonly continued: boolean;
  /** What `saved()` returned when the city was last saved, or anything else. */
  readonly saved?: unknown;
  readonly settings: VoiceSettings;
  /** Told of every change of the setting, to keep it. */
  keepSettings(settings: VoiceSettings): void;
  /** The words of a text key in the language of the page: their length gives the reading time. */
  textOf(key: TextKey): string;
  /** The address of a shipped recording. */
  urlOf(file: VoiceFile): string;
  /** Told once, when the first recording is asked for: the addresses of all recordings of this mission, to keep for play without a network. */
  keep?(urls: readonly string[]): void;
}

/** Facts for the browser check and a developer's console. */
export interface VoiceFacts {
  /** The line shown on screen or read from its letter, and how: "spoken", "waiting" for the first click, or "silent". */
  readonly line: string | null;
  readonly sound: "spoken" | "waiting" | "silent" | null;
  readonly waiting: readonly string[];
  /** Every line that was given to the queue since the page was opened, in order. */
  readonly asked: readonly string[];
  /** Lines the queue gave up, as "id:reason". */
  readonly dropped: readonly string[];
  readonly muted: boolean;
  readonly volumePercent: number;
}

export interface GameVoice extends VoiceBridge {
  /** The events of a step with the messages the town watch made of them. */
  heard(events: readonly SimEvent[], messages: readonly ToldMessage[]): void;
  /** Once a frame, with what the watch's look told. */
  looked(messages: readonly ToldMessage[]): void;
  /** The Council's letter was opened or closed. */
  letter(open: boolean): void;
  /** Once a frame: lets the queue's time pass and tells the interface what changed. */
  frame(): void;
  /** What to keep in the save: plain data. */
  saved(): JsonObject;
  snapshot(): VoiceSnapshot;
  facts(): VoiceFacts;
}

/** The first part of a mission's line ids: "m01" of "m01_first_furrow". */
export function linePrefix(missionId: string): string {
  const cut = missionId.indexOf("_");
  return cut < 0 ? missionId : missionId.slice(0, cut);
}

export function createGameVoice(options: GameVoiceOptions): GameVoice {
  const { voice, files, language, clock, output } = options;
  const play = voice.play;
  const prefix = options.mission === null ? "" : linePrefix(options.mission.id);
  const table = new Map(voice.lines.map((line) => [line.id, line]));
  const cues = createVoiceCues({ view: options.view, content: options.content, lines: voice.lines, prefix, continued: options.continued, saved: options.saved });
  let settings = options.settings;
  const audible = (): boolean => !settings.muted && settings.volumePercent > 0;
  const asked: string[] = [];
  const dropped: string[] = [];
  let kept = false;

  const guarded: VoiceOutput = {
    get unlocked() { return output.unlocked; },
    play(url) {
      if (!kept) {
        kept = true;
        options.keep?.(files.files.filter((file) => file.language === language && file.line.startsWith(`${prefix}.`)).map((file) => options.urlOf(file)));
      }
      return output.play(url);
    },
  };
  const queue: VoiceQueue = createVoiceQueue({
    output: guarded,
    tunables: { queueLimit: play.queueLimit, staleMs: play.staleSeconds * 1000, gapMs: play.gapMs, fadeOutMs: play.fadeOutMs, loadTimeoutMs: play.loadTimeoutMs, afterMs: play.afterMs },
    audible,
    onDrop: (id, reason) => dropped.push(`${id}:${reason}`),
  });

  let listener: ((snapshot: VoiceSnapshot) => void) | null = null;
  let dirty = true;

  const fileOf = (id: string): VoiceFile | null => voiceFileOf(files, id, language);
  const request = (id: string): VoiceRequest | null => {
    const line = table.get(id);
    if (line === undefined) return null;
    const file = fileOf(id);
    const readMs = Math.max(play.readMinMs, Math.min(play.readMaxMs, options.textOf(line.textKey).length * play.readMsPerChar));
    return { id, rank: line.rank, place: line.place, url: file === null ? null : options.urlOf(file), readMs };
  };
  const say = (id: string, urgent = false): void => {
    const line = request(id);
    if (line === null) return;
    asked.push(id);
    queue.say(line, clock.now(), urgent);
    dirty = true;
  };
  const panelLine = (panel: VoicePanel): string | null => cues.lineOf(panel === "letter" ? "letter.open" : "victory");
  const voiced: readonly VoicePanel[] = (["letter", "victory"] as const).filter((panel) => {
    const id = panelLine(panel);
    return id !== null && fileOf(id) !== null;
  });
  const victoryLine = panelLine("victory");
  const victoryKey = victoryLine === null ? null : (table.get(victoryLine)?.textKey ?? null);
  const recorded = files.files.some((file) => file.language === language);

  const snapshot = (): VoiceSnapshot => {
    const now = queue.now();
    const line = now === null ? undefined : table.get(now.id);
    return {
      strip: now !== null && line !== undefined && now.place === "strip" ? { id: now.id, textKey: line.textKey, spoken: now.sound === "spoken" } : null,
      reading: now !== null && now.place !== "strip" && now.sound === "spoken" ? now.place : null,
      voiced,
      victoryKey,
      volumePercent: settings.volumePercent,
      muted: settings.muted,
      recorded,
    };
  };
  const push = (): void => {
    dirty = false;
    listener?.(snapshot());
  };
  const change = (next: VoiceSettings): void => {
    const was = audible();
    settings = next;
    output.setVolume(next.volumePercent);
    // Turned off: the sound fades and the words stay.
    if (was && !audible()) queue.hush(clock.now());
    options.keepSettings(next);
    push();
  };

  return {
    subscribe(next) {
      listener = next;
      push();
      return () => {
        if (listener === next) listener = null;
      };
    },
    setVolume(percent) {
      change({ ...settings, volumePercent: Math.max(0, Math.min(100, Math.round(percent))) });
    },
    setMuted(muted) {
      change({ ...settings, muted });
    },
    dismissLine(id) {
      if (queue.end(clock.now(), { id })) push();
    },
    listen(panel) {
      const id = panelLine(panel);
      // The player's own request: the line being said gives way.
      if (id !== null && audible()) say(id, true);
      push();
    },
    hush(panel) {
      if (queue.end(clock.now(), { place: panel })) push();
    },
    heard(events, messages) {
      // The choice on the victory card closes it: the Council's letter there ends.
      if (events.some((event) => event.kind === "missionContinued") && queue.end(clock.now(), { place: "victory" })) dirty = true;
      for (const id of cues.events(events, messages)) say(id);
    },
    looked(messages) {
      for (const id of cues.look(messages)) say(id);
    },
    letter(open) {
      if (open) {
        // Read aloud by itself the first time only; later the letter's "listen" asks for it.
        const id = cues.letterOpened();
        if (id !== null) say(id);
      } else if (queue.end(clock.now(), { place: "letter" })) dirty = true;
    },
    frame() {
      if (queue.advance(clock.now())) dirty = true;
      if (dirty) push();
    },
    saved: () => cues.saved(),
    snapshot,
    facts() {
      const now = queue.now();
      return { line: now?.id ?? null, sound: now?.sound ?? null, waiting: queue.waiting(), asked: [...asked], dropped: [...dropped], muted: settings.muted, volumePercent: settings.volumePercent };
    },
  };
}
