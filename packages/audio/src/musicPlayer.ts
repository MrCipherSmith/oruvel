// What of the music comes next, and when (D_music_moods). The player is told the mood of the
// town, whether the herald speaks, whether the town is paused and whether the page can be
// seen; it chooses the piece, lays the crossfade, leaves the silences (FR-AUD-04) and keeps
// a piece from coming too often. It looks at the clock only in `tick`, which the shell calls
// a few times a second.
//
// Chance is handed in (`random`) and stays here: nothing of it reaches the simulation. A
// piece that cannot be had is skipped (FR-OFF-01), and nothing in here throws for want of
// sound.

import type { MusicOutput, MusicSound } from "./musicOutput";

export interface MusicPlayerTunables {
  readonly crossfadeMs: number;
  readonly softStartMs: number;
  readonly switchFadeMs: number;
  readonly hiddenFadeMs: number;
  readonly gapMinSeconds: number;
  readonly gapMaxSeconds: number;
  readonly repeatGapPercent: number;
  readonly gapCapSeconds: number;
  readonly maxInRow: number;
  readonly moodStaySeconds: number;
  readonly duckPercent: number;
  readonly duckMs: number;
  readonly unduckMs: number;
  readonly unduckDelayMs: number;
  readonly pausePercent: number;
  readonly pauseMs: number;
  readonly loadTimeoutMs: number;
  readonly retrySeconds: number;
}

export interface MusicPiece {
  readonly id: string;
  readonly url: string;
  /** Length of one playing, all rounds of a loop together. */
  readonly lengthMs: number;
  readonly loop: { readonly startMs: number; readonly endMs: number } | null;
}

export interface MusicChoice {
  readonly piece: string;
  readonly weight: number;
}

export interface MusicPlayerOptions<Mood extends string> {
  readonly pieces: readonly MusicPiece[];
  /** For each mood its pieces; the first one opens the mood. */
  readonly moods: Readonly<Record<Mood, readonly MusicChoice[]>>;
  readonly mood: Mood;
  /** The mood that does not wait for `moodStaySeconds`. */
  readonly urgent: Mood;
  readonly play: MusicPlayerTunables;
  readonly output: MusicOutput;
  /** Real time in milliseconds. */
  now(): number;
  /** From 0 up to, not including, 1. */
  random(): number;
  readonly off: boolean;
}

export interface MusicFacts<Mood extends string> {
  /** The mood the music is in, and the one the town asks for. */
  readonly mood: Mood;
  readonly wanted: Mood;
  /** "off" by the player, "waiting" for the first press, "hidden" with the page, else what is going on. */
  readonly state: "off" | "waiting" | "hidden" | "loading" | "playing" | "silence";
  readonly piece: string | null;
  /** Everything that can be heard now, with the gain of its fade: two pieces during a crossfade. */
  readonly sounding: readonly { readonly piece: string; readonly level: number }[];
  /** Milliseconds of silence left before the next piece, or null. */
  readonly silenceMs: number | null;
  readonly ducked: boolean;
  /** The pieces begun so far, the newest last (at most 50), and how many could not be had. */
  readonly begun: readonly string[];
  readonly skipped: number;
}

export interface MusicPlayer<Mood extends string> {
  setMood(mood: Mood): void;
  /** The herald speaks: the music goes under the words and comes back a moment after them. */
  setDucked(ducked: boolean): void;
  setPaused(paused: boolean): void;
  setHidden(hidden: boolean): void;
  setOff(off: boolean): void;
  tick(): void;
  facts(): MusicFacts<Mood>;
}

const HISTORY = 50;

interface Playing { readonly piece: MusicPiece; readonly sound: MusicSound }

export function createMusicPlayer<Mood extends string>(options: MusicPlayerOptions<Mood>): MusicPlayer<Mood> {
  const { play, output, now, random } = options;
  let mood = options.mood;
  let wanted = options.mood;
  let moodSince = Number.NEGATIVE_INFINITY;
  let off = options.off;
  let hidden = false;
  let paused = false;
  let speaking = false;
  /** While the herald speaks, and for a moment after. */
  let ducked = false;
  let spokeAt = 0;
  let level = 1;
  let current: Playing | null = null;
  let incoming: (Playing & { readonly askedAt: number; readonly fromMs: number }) | null = null;
  /** Pieces that are fading away. */
  let leaving: Playing[] = [];
  /** What comes after the silence; `at` in the past means now. */
  let next: { readonly at: number; readonly piece: MusicPiece | null; readonly fromMs: number } = { at: Number.NEGATIVE_INFINITY, piece: null, fromMs: 0 };
  let lead = true;
  let last: string | null = null;
  let inRow = 0;
  const restUntil = new Map<string, number>();
  const begun: string[] = [];
  let skipped = 0;

  const inMood = (piece: MusicPiece): boolean => options.moods[mood].some((choice) => choice.piece === piece.id);

  /** The next piece of the mood: its first one at the opening, then by weight, none too often in a row. */
  const choose = (): MusicPiece | null => {
    const at = now();
    const able = options.moods[mood].flatMap((choice) => {
      const piece = options.pieces.find((known) => known.id === choice.piece);
      return piece === undefined || (restUntil.get(piece.id) ?? 0) > at ? [] : [{ piece, weight: choice.weight }];
    });
    const first = able[0];
    if (first === undefined) return null;
    if (lead && first.piece.id === options.moods[mood][0]?.piece) return first.piece;
    const fresh = able.filter((choice) => choice.piece.id !== last || inRow < play.maxInRow);
    const from = fresh.length > 0 ? fresh : able;
    let point = random() * from.reduce((sum, choice) => sum + choice.weight, 0);
    for (const choice of from) {
      point -= choice.weight;
      if (point < 0) return choice.piece;
    }
    return (from[from.length - 1] ?? first).piece;
  };

  /** The silence after a piece, and what follows it. */
  const rest = (): void => {
    const piece = choose();
    let seconds = play.gapMinSeconds + random() * (play.gapMaxSeconds - play.gapMinSeconds);
    if (piece !== null && piece.id === last) for (let i = 1; i < inRow; i++) seconds *= play.repeatGapPercent / 100;
    next = { at: now() + Math.min(seconds, play.gapCapSeconds) * 1000, piece, fromMs: 0 };
  };

  const begin = (piece: MusicPiece, fromMs: number): void => {
    const sound = output.play({
      url: piece.url, fromMs, lengthMs: piece.lengthMs, loop: piece.loop,
      fadeInMs: current === null ? play.softStartMs : play.crossfadeMs,
      fadeOutMs: piece.loop === null ? 0 : play.crossfadeMs,
    });
    incoming = { piece, sound, askedAt: now(), fromMs };
  };

  const letGo = (fadeMs: number): void => {
    incoming?.sound.stop(0);
    incoming = null;
    if (current === null) return;
    current.sound.stop(fadeMs);
    leaving.push(current);
    current = null;
  };

  const settleLevel = (): void => {
    const target = Math.min(ducked ? play.duckPercent : 100, paused ? play.pausePercent : 100) / 100;
    if (target === level) return;
    output.setLevel(target, ducked ? play.duckMs : target > level ? play.unduckMs : play.pauseMs);
    level = target;
  };

  const changeMood = (): void => {
    if (wanted === mood) return;
    if (wanted !== options.urgent && now() - moodSince < play.moodStaySeconds * 1000) return;
    mood = wanted;
    moodSince = now();
    lead = true;
    if (incoming !== null && !inMood(incoming.piece)) {
      incoming.sound.stop(0);
      incoming = null;
    }
    // A piece that belongs to the new mood too plays on to its end; the mood's own first piece follows it.
    if (incoming !== null || (current !== null && inMood(current.piece))) return;
    // In a silence only trouble speaks up at once; the other moods wait for its end.
    next = { at: current !== null || mood === options.urgent ? now() : next.at, piece: null, fromMs: 0 };
    if (current !== null) startNext();
  };

  const startNext = (): void => {
    const piece = next.piece !== null && inMood(next.piece) && (restUntil.get(next.piece.id) ?? 0) <= now() ? next.piece : choose();
    if (piece === null) next = { at: now() + play.retrySeconds * 1000, piece: null, fromMs: 0 };
    else begin(piece, piece === next.piece ? next.fromMs : 0);
  };

  const arrive = (): void => {
    if (incoming === null) return;
    const { piece, sound, askedAt, fromMs } = incoming;
    if (sound.state === "playing" || sound.state === "ended") {
      if (current !== null) {
        current.sound.stop(play.crossfadeMs);
        leaving.push(current);
      }
      current = { piece, sound };
      incoming = null;
      if (piece.id === options.moods[mood][0]?.piece) lead = false;
      if (fromMs === 0) {
        inRow = piece.id === last ? inRow + 1 : 1;
        last = piece.id;
        begun.push(piece.id);
        if (begun.length > HISTORY) begun.shift();
      }
    } else if (sound.state === "failed" || now() - askedAt > play.loadTimeoutMs) {
      sound.stop(0);
      incoming = null;
      skipped += 1;
      restUntil.set(piece.id, now() + play.retrySeconds * 1000);
      // Another piece of the mood at once, or none until this one is tried again.
      next = { at: now(), piece: null, fromMs: 0 };
    }
  };

  const silent = (): boolean => off || hidden;

  return {
    setMood(value) { wanted = value; },
    setDucked(value) {
      if (value) {
        speaking = true;
        ducked = true;
        settleLevel();
      } else if (speaking) {
        speaking = false;
        spokeAt = now();
      }
    },
    setPaused(value) {
      paused = value;
      settleLevel();
    },
    setHidden(value) {
      if (value === hidden) return;
      hidden = value;
      if (!hidden || off) return;
      // The place is kept: the piece goes on from there when the page is seen again.
      const held = incoming ?? current;
      if (held !== null) {
        const from = incoming === null ? held.sound.playedMs : incoming.fromMs;
        const goesOn = held.piece.lengthMs - from > 2 * play.crossfadeMs;
        if (goesOn) next = { at: Number.NEGATIVE_INFINITY, piece: held.piece, fromMs: from };
        else rest();
      }
      letGo(play.hiddenFadeMs);
    },
    setOff(value) {
      if (value === off) return;
      off = value;
      if (!off) return;
      letGo(play.switchFadeMs);
      lead = true;
      next = { at: Number.NEGATIVE_INFINITY, piece: null, fromMs: 0 };
    },
    tick() {
      leaving = leaving.filter((playing) => playing.sound.state === "playing");
      if (ducked && !speaking && now() - spokeAt >= play.unduckDelayMs) {
        ducked = false;
        settleLevel();
      }
      if (silent() || !output.ready) return;
      arrive();
      if (current !== null && current.sound.state !== "playing") {
        current = null;
        if (incoming === null) rest();
      }
      changeMood();
      if (current === null && incoming === null && now() >= next.at) startNext();
    },
    facts() {
      const heard = [...(current === null ? [] : [current]), ...leaving].filter((playing) => playing.sound.state === "playing");
      const state = off ? "off" : hidden ? "hidden" : !output.ready ? "waiting" : current !== null ? "playing" : incoming !== null ? "loading" : "silence";
      return {
        mood, wanted, state, piece: current?.piece.id ?? null,
        sounding: heard.map((playing) => ({ piece: playing.piece.id, level: playing.sound.level })),
        silenceMs: state === "silence" ? Math.max(0, next.at - now()) : null,
        ducked, begun: [...begun], skipped,
      };
    },
  };
}
