// The voice through Web Audio (architecture: one AudioContext, resumed on the first user
// gesture). A recording is fetched when its line is to be spoken, decoded, and played through
// the voice bus. Nothing is fetched, decoded or played before `unlock` was called from a
// click or a key (FR-AUD-01), and nothing here knows the game.
//
// Fetch and decode instead of a media element: one context for all sound, a fade that is
// exact, and plain whole-file requests, which a service worker can keep without range
// handling. The files are small (about 8 kB a second of speech).
//
// The context and the fetch are handed in, so that the tests need no browser.

import type { VoiceOutput, VoiceSound, VoiceSoundState } from "./voiceQueue";

/** The part of an AudioParam that is used. */
export interface GainParamLike {
  value: number;
  setValueAtTime(value: number, time: number): unknown;
  linearRampToValueAtTime(value: number, time: number): unknown;
}

export interface GainNodeLike {
  readonly gain: GainParamLike;
  connect(to: unknown): unknown;
  disconnect(): void;
}

export interface BufferSourceLike {
  buffer: unknown;
  onended: (() => void) | null;
  connect(to: unknown): unknown;
  disconnect(): void;
  start(when?: number): void;
  stop(when?: number): void;
}

/** The part of an AudioContext that is used. */
export interface AudioContextLike {
  readonly state: string;
  readonly currentTime: number;
  readonly destination: unknown;
  resume(): Promise<void>;
  createGain(): GainNodeLike;
  createBufferSource(): BufferSourceLike;
  decodeAudioData(bytes: ArrayBuffer, done: (buffer: unknown) => void, failed: (error: unknown) => void): unknown;
}

export interface WebVoiceOptions {
  /** Makes the context. Called once, from the first `unlock`. Null where the browser has no Web Audio. */
  createContext(): AudioContextLike | null;
  /** The bytes of a recording. Rejects when the file cannot be had. */
  load(url: string): Promise<ArrayBuffer>;
  /** 0 to 100. */
  readonly volumePercent: number;
}

/** Counts for the browser check and a developer's console. */
export interface WebVoiceStats {
  /** Recordings asked for. */
  readonly requested: number;
  /** Recordings that began to sound. */
  readonly started: number;
  /** Recordings that played to their end or were stopped while they sounded. */
  readonly ended: number;
  readonly failed: number;
  /** The context's state, or "none" before the first click. */
  readonly context: string;
  /** The context's clock in seconds: it runs while sound can be heard. */
  readonly contextSeconds: number;
}

export interface WebVoiceOutput extends VoiceOutput {
  /** To be called from a click or a key press, every time: it makes the context and wakes it. */
  unlock(): void;
  setVolume(percent: number): void;
  readonly stats: WebVoiceStats;
}

/**
 * The gain of the voice bus for a slider position. The square of the share: a slider at half
 * sounds about half as loud, which a straight line does not give (it would sound like three
 * quarters). No tunable: it is how a volume slider is read, not a level of this game.
 */
export function busGain(percent: number): number {
  const share = Math.max(0, Math.min(100, percent)) / 100;
  return share * share;
}

export function createWebVoiceOutput(options: WebVoiceOptions): WebVoiceOutput {
  let context: AudioContextLike | null = null;
  let bus: GainNodeLike | null = null;
  let asked = false;
  let volume = options.volumePercent;
  let requested = 0;
  let started = 0;
  let ended = 0;
  let failed = 0;

  const play = (url: string): VoiceSound => {
    let state: VoiceSoundState = "loading";
    let source: BufferSourceLike | null = null;
    let gain: GainNodeLike | null = null;
    const used = context;
    const out = bus;
    const release = (): void => {
      source?.disconnect();
      gain?.disconnect();
      source = null;
      gain = null;
    };
    const fail = (): void => {
      if (state !== "loading") return;
      state = "failed";
      failed += 1;
    };
    if (used === null || out === null) {
      state = "failed";
      failed += 1;
    } else {
      requested += 1;
      options.load(url).then((bytes) => {
        if (state !== "loading") return; // stopped before it came
        used.decodeAudioData(bytes, (buffer) => {
          if (state !== "loading") return;
          const node = used.createBufferSource();
          const level = used.createGain();
          node.buffer = buffer;
          node.connect(level);
          level.connect(out);
          node.onended = () => {
            if (state === "playing") {
              state = "ended";
              ended += 1;
            }
            release();
          };
          source = node;
          gain = level;
          node.start();
          state = "playing";
          started += 1;
        }, fail);
      }, fail);
    }
    return {
      get state() { return state; },
      stop(fadeMs) {
        if (state === "loading") {
          state = "ended";
          return;
        }
        if (state !== "playing" || used === null) return;
        state = "ended";
        ended += 1;
        const at = used.currentTime;
        const until = at + Math.max(0, fadeMs) / 1000;
        if (gain !== null && fadeMs > 0) {
          gain.gain.setValueAtTime(gain.gain.value, at);
          gain.gain.linearRampToValueAtTime(0, until);
        }
        source?.stop(until);
      },
    };
  };

  return {
    get unlocked() { return context !== null && context.state === "running"; },
    play,
    unlock() {
      if (context === null) {
        if (asked) return; // no Web Audio here: the voice stays text
        asked = true;
        context = options.createContext();
        if (context === null) return;
        bus = context.createGain();
        bus.gain.value = busGain(volume);
        bus.connect(context.destination);
      }
      // A context may be put to sleep again (a tab in the background): every gesture wakes it.
      if (context.state !== "running") void context.resume().catch(() => undefined);
    },
    setVolume(percent) {
      volume = percent;
      if (bus !== null) bus.gain.value = busGain(percent);
    },
    get stats() {
      return { requested, started, ended, failed, context: context?.state ?? "none", contextSeconds: context?.currentTime ?? 0 };
    },
  };
}

/** The browser's own context and fetch. */
export function browserVoiceOptions(volumePercent: number): WebVoiceOptions {
  return {
    volumePercent,
    createContext() {
      const scope = globalThis as { AudioContext?: new () => AudioContext; webkitAudioContext?: new () => AudioContext };
      const Context = scope.AudioContext ?? scope.webkitAudioContext;
      return Context === undefined ? null : (new Context() as unknown as AudioContextLike);
    },
    async load(url) {
      const response = await fetch(url);
      if (!response.ok) throw new Error(`voice file: ${String(response.status)}`);
      return response.arrayBuffer();
    },
  };
}
