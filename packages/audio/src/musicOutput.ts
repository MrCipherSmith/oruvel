// The music through Web Audio. A piece is fetched whole when it is to be played, decoded,
// and let go when it has ended: a decoded piece takes 20 to 45 MB, so none is kept through
// a silence. Three gains stand in a row: the piece's own (its fades), the common level (the
// herald speaks, the town is paused) and the player's volume. Nothing here knows the game or
// decides what comes next (`musicPlayer.ts`).
//
// The context is handed in and may be shared with the voice (architecture: one AudioContext).

import { busGain, type AudioContextLike, type BufferSourceLike, type GainNodeLike, type GainParamLike } from "./voiceOutput";

export interface MusicSourceLike extends BufferSourceLike {
  loop: boolean;
  loopStart: number;
  loopEnd: number;
  start(when?: number, offset?: number): void;
}

export interface MusicContextLike extends Omit<AudioContextLike, "createBufferSource"> {
  createBufferSource(): MusicSourceLike;
}

export type MusicSoundState = "loading" | "playing" | "ended" | "failed";

/** One playing of a piece. */
export interface MusicSound {
  readonly state: MusicSoundState;
  /** How far the playing has come, counted through all rounds of a loop. */
  readonly playedMs: number;
  /** The gain of its own fades now: 0 to 1. */
  readonly level: number;
  stop(fadeMs: number): void;
}

export interface MusicRequest {
  readonly url: string;
  /** Where in the playing it begins: 0, or the place where a hidden page left it. */
  readonly fromMs: number;
  /** Length of the whole playing. */
  readonly lengthMs: number;
  readonly fadeInMs: number;
  /** The fade at the end of the playing; 0 when the file has its own. */
  readonly fadeOutMs: number;
  /** From `endMs` of the file the sound goes on at `startMs`; null for a piece that is not a loop. */
  readonly loop: { readonly startMs: number; readonly endMs: number } | null;
}

export interface MusicOutput {
  /** True while sound can be heard: after the first press, and not where the browser put the context to sleep. */
  readonly ready: boolean;
  play(request: MusicRequest): MusicSound;
  /** The common level of all music, 0 to 1, reached in `ms`. */
  setLevel(level: number, ms: number): void;
  setVolume(percent: number): void;
}

export interface WebMusicOutput extends MusicOutput {
  /** To be called from a click or a key press, every time. */
  unlock(): void;
  readonly stats: { readonly context: string; readonly requested: number; readonly started: number; readonly failed: number; readonly level: number; readonly volume: number };
}

export interface WebMusicOptions {
  /** Makes the context, or gives the shared one. Null where the browser has no Web Audio. */
  createContext(): MusicContextLike | null;
  load(url: string): Promise<ArrayBuffer>;
  readonly volumePercent: number;
}

interface Point { readonly at: number; readonly value: number }

/**
 * A gain that moves along straight lines. It keeps the lines itself: what a parameter
 * answers in the middle of a ramp differs between browsers, and a fade that is turned round
 * must go on from where it is.
 */
function fader(param: GainParamLike & { cancelScheduledValues?(time: number): unknown }, now: () => number, first: number) {
  let points: readonly Point[] = [{ at: 0, value: first }];
  param.value = first;
  const valueAt = (time: number): number => {
    let before = points[0] as Point;
    for (const point of points) {
      if (point.at > time) return before.at >= time ? before.value : before.value + ((point.value - before.value) * (time - before.at)) / (point.at - before.at);
      before = point;
    }
    return before.value;
  };
  const run = (line: readonly Point[]): void => {
    points = line;
    const start = line[0] as Point;
    param.cancelScheduledValues?.(start.at);
    param.setValueAtTime(start.value, start.at);
    for (const point of line.slice(1)) param.linearRampToValueAtTime(point.value, point.at);
  };
  return {
    get value() { return valueAt(now()); },
    run,
    to(value: number, ms: number) {
      const at = now();
      run([{ at, value: valueAt(at) }, { at: at + Math.max(1, ms) / 1000, value }]);
    },
  };
}

export function createWebMusicOutput(options: WebMusicOptions): WebMusicOutput {
  let context: MusicContextLike | null = null;
  let asked = false;
  let entrance: GainNodeLike | null = null;
  let level: ReturnType<typeof fader> | null = null;
  let volume: ReturnType<typeof fader> | null = null;
  let wantedLevel = 1;
  let percent = options.volumePercent;
  let requested = 0;
  let started = 0;
  let failed = 0;

  const play = (request: MusicRequest): MusicSound => {
    let state: MusicSoundState = "loading";
    let source: MusicSourceLike | null = null;
    let gain: GainNodeLike | null = null;
    let fades: ReturnType<typeof fader> | null = null;
    let beganAt: number | null = null;
    const used = context;
    const out = entrance;
    const release = (): void => {
      source?.disconnect();
      gain?.disconnect();
      if (source !== null) source.buffer = null; // the decoded piece is large: nothing holds it any longer
      source = null;
      gain = null;
    };
    const fail = (): void => {
      if (state !== "loading") return;
      state = "failed";
      failed += 1;
    };
    const begin = (ctx: MusicContextLike, to: GainNodeLike, buffer: unknown): void => {
      if (state !== "loading") return;
      const node = ctx.createBufferSource();
      const own = ctx.createGain();
      node.buffer = buffer;
      node.connect(own);
      own.connect(to);
      node.onended = () => {
        state = "ended";
        release();
      };
      const { loop, fromMs, lengthMs } = request;
      let offset = fromMs;
      if (loop !== null) {
        node.loop = true;
        node.loopStart = loop.startMs / 1000;
        node.loopEnd = loop.endMs / 1000;
        if (offset >= loop.endMs) offset = loop.startMs + ((offset - loop.startMs) % (loop.endMs - loop.startMs));
      }
      const at = ctx.currentTime;
      const seconds = Math.max(0, lengthMs - fromMs) / 1000;
      const fadeIn = Math.min(request.fadeInMs / 1000, seconds / 2);
      const fadeOut = Math.min(request.fadeOutMs / 1000, seconds / 2);
      const line = fader(own.gain, () => ctx.currentTime, 0);
      line.run([
        { at, value: fadeIn > 0 ? 0 : 1 },
        ...(fadeIn > 0 ? [{ at: at + fadeIn, value: 1 }] : []),
        ...(fadeOut > 0 ? [{ at: at + seconds - fadeOut, value: 1 }, { at: at + seconds, value: 0 }] : []),
      ]);
      node.start(at, offset / 1000);
      node.stop(at + seconds);
      source = node;
      gain = own;
      fades = line;
      beganAt = at;
      state = "playing";
      started += 1;
    };
    if (used === null || out === null) {
      fail();
    } else {
      requested += 1;
      try {
        options.load(request.url).then((bytes) => {
          if (state !== "loading") return; // stopped before it came
          used.decodeAudioData(bytes, (buffer) => {
            try {
              begin(used, out, buffer);
            } catch {
              fail();
            }
          }, fail);
        }).catch(fail);
      } catch {
        fail();
      }
    }
    return {
      get state() { return state; },
      get playedMs() { return used === null || beganAt === null ? request.fromMs : request.fromMs + (used.currentTime - beganAt) * 1000; },
      get level() { return state === "playing" ? (fades?.value ?? 0) : 0; },
      stop(fadeMs) {
        if (state === "loading") state = "ended";
        if (state !== "playing" || used === null) return;
        fades?.to(0, fadeMs);
        source?.stop(used.currentTime + Math.max(1, fadeMs) / 1000);
      },
    };
  };

  return {
    get ready() { return context !== null && context.state === "running"; },
    play,
    unlock() {
      try {
        if (context === null) {
          if (asked) return; // no Web Audio here: the game is silent
          asked = true;
          const made = options.createContext();
          if (made === null) return;
          const now = (): number => made.currentTime;
          const first = made.createGain();
          const last = made.createGain();
          first.connect(last);
          last.connect(made.destination);
          level = fader(first.gain, now, wantedLevel);
          volume = fader(last.gain, now, busGain(percent));
          entrance = first;
          context = made;
        }
        if (context.state !== "running") void context.resume().catch(() => undefined);
      } catch {
        // A browser that refuses sound: the game goes on without it.
      }
    },
    setLevel(next, ms) {
      wantedLevel = next;
      level?.to(next, ms);
    },
    setVolume(next) {
      percent = next;
      volume?.to(busGain(next), 60); // a slider that is dragged does not crackle
    },
    get stats() {
      return { context: context?.state ?? "none", requested, started, failed, level: level?.value ?? wantedLevel, volume: volume?.value ?? busGain(percent) };
    },
  };
}
