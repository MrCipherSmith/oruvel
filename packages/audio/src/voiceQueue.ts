// The order of spoken lines (D_voice_in_game). It knows nothing of the game, of files or of
// the browser: it is given lines and the real time, speaks through a `VoiceOutput`, and says
// which line stands on screen now. Sound never reaches back into the game (FR-AUD-06).
//
//  - ONE LINE AT A TIME. A line that comes while another is spoken waits. Nothing cuts a
//    line except the player: closing its letter, dismissing it, muting the voice, or asking
//    to hear a letter (`urgent`).
//  - THE WORDS ARE THE LINE. A line is "now" for as long as its words should stand on
//    screen: while it is spoken and `afterMs` longer, or, when nothing is spoken (muted, no
//    recording in this language, the file failed, no click yet), for its reading time. So a
//    muted game shows the same lines at the same moments as one with sound.
//  - A LETTER HAS ITS OWN PANEL. A line with its words in the Council's letter or on the
//    victory card needs no place on screen from the queue: without sound it is over at once.
//    With sound that may not start yet (the player has not clicked or pressed a key:
//    FR-AUD-01) it WAITS FOR THE FIRST CLICK and is read from then, if its panel is still open.
//  - A SHORT, FORGETFUL QUEUE. At most `queueLimit` lines wait, a letter before a warning
//    before news, older before newer; what does not fit is dropped, the last in that order
//    first. A line that has waited longer than `staleMs` is dropped: its news is old. A
//    dropped line is not said later. Letters do not go stale.
//  - A BREATH BETWEEN LINES. After a line `gapMs` pass before the next one starts.
//  - A FILE THAT DOES NOT COME. A sound that fails, or has not begun after `loadTimeoutMs`,
//    is given up: the words stay for their reading time and the game goes on.

export type VoiceRank = "letter" | "warning" | "news";
export type VoicePlace = "letter" | "victory" | "strip";

export interface VoiceRequest {
  readonly id: string;
  readonly rank: VoiceRank;
  readonly place: VoicePlace;
  /** Address of the recording, or null when the line has none in this language. */
  readonly url: string | null;
  /** How long the words stay when nothing is spoken, in milliseconds. */
  readonly readMs: number;
}

/** "loading" until the first sample is heard; "ended" also after `stop`. */
export type VoiceSoundState = "loading" | "playing" | "ended" | "failed";

export interface VoiceSound {
  readonly state: VoiceSoundState;
  /** Lets the sound fall silent within `fadeMs` and ends it. */
  stop(fadeMs: number): void;
}

export interface VoiceOutput {
  /** True once the player has clicked or pressed a key: before that nothing may sound (FR-AUD-01). */
  readonly unlocked: boolean;
  play(url: string): VoiceSound;
}

export interface VoiceQueueTunables {
  readonly queueLimit: number;
  readonly staleMs: number;
  readonly gapMs: number;
  readonly fadeOutMs: number;
  readonly loadTimeoutMs: number;
  readonly afterMs: number;
}

export type VoiceDropReason = "full" | "stale" | "repeat";

export interface VoiceQueueOptions {
  readonly output: VoiceOutput;
  readonly tunables: VoiceQueueTunables;
  /** False while the voice is muted: then no sound is asked for at all. */
  audible(): boolean;
  /** Told of every line that was given up without being said. */
  onDrop?(id: string, reason: VoiceDropReason): void;
}

/** The line with its words on screen now. */
export interface VoiceNow {
  readonly id: string;
  readonly place: VoicePlace;
  /** "spoken": the recording was asked for and has not ended. "waiting": it starts with the first click. "silent": words only. */
  readonly sound: "spoken" | "waiting" | "silent";
}

export interface VoiceQueue {
  /** Takes a line. `urgent`: the player asked for it now, so the line being spoken gives way. */
  say(request: VoiceRequest, nowMs: number, urgent?: boolean): void;
  /** Lets time pass. True when `now()` or the waiting lines changed. */
  advance(nowMs: number): boolean;
  /** Ends the line that is now, if it is this line or stands in this place; its sound fades. True when one was ended. */
  end(nowMs: number, which: { readonly id?: string; readonly place?: VoicePlace }): boolean;
  /** The voice was muted: the sound fades, the words stay. Waiting letters lose their sound too. */
  hush(nowMs: number): void;
  now(): VoiceNow | null;
  /** Ids of the lines that wait, in the order they would be said. */
  waiting(): readonly string[];
}

const RANK_ORDER: Readonly<Record<VoiceRank, number>> = { letter: 0, warning: 1, news: 2 };

interface Waiting {
  readonly request: VoiceRequest;
  readonly askedMs: number;
  readonly order: number;
}

interface Current {
  readonly request: VoiceRequest;
  readonly startedMs: number;
  sound: VoiceSound | null;
  /** True while the sound waits for the first click. */
  armed: boolean;
  /** When the words go, once known. */
  untilMs: number;
}

export function createVoiceQueue(options: VoiceQueueOptions): VoiceQueue {
  const { output, tunables } = options;
  let current: Current | null = null;
  let waiting: Waiting[] = [];
  let freeAtMs = Number.NEGATIVE_INFINITY;
  let order = 0;

  const hasPanel = (request: VoiceRequest): boolean => request.place !== "strip";

  const finish = (nowMs: number): void => {
    current = null;
    freeAtMs = nowMs + tunables.gapMs;
  };

  /** Makes a line the one that is now. False for a line that has nothing to show or say. */
  const start = (request: VoiceRequest, nowMs: number): boolean => {
    const wantsSound = request.url !== null && options.audible();
    if (wantsSound && output.unlocked) {
      current = { request, startedMs: nowMs, sound: output.play(request.url), armed: false, untilMs: Number.POSITIVE_INFINITY };
      return true;
    }
    if (hasPanel(request)) {
      // The panel shows the words. The line stays only to be read aloud from the first click on.
      if (!wantsSound) return false;
      current = { request, startedMs: nowMs, sound: null, armed: true, untilMs: Number.POSITIVE_INFINITY };
      return true;
    }
    current = { request, startedMs: nowMs, sound: null, armed: false, untilMs: nowMs + request.readMs };
    return true;
  };

  /** The sound is gone before its end: the words stay as long as reading them takes. */
  const wordsOnly = (line: Current, nowMs: number): void => {
    line.sound = null;
    line.armed = false;
    line.untilMs = hasPanel(line.request) ? nowMs : Math.max(nowMs, line.startedMs + line.request.readMs);
  };

  const settle = (line: Current, nowMs: number): void => {
    if (line.armed) {
      if (!options.audible() || line.request.url === null) wordsOnly(line, nowMs);
      else if (output.unlocked) {
        line.armed = false;
        line.sound = output.play(line.request.url);
      }
      return;
    }
    const sound = line.sound;
    if (sound === null) return;
    if (sound.state === "failed") {
      wordsOnly(line, nowMs);
    } else if (sound.state === "loading" && nowMs - line.startedMs > tunables.loadTimeoutMs) {
      sound.stop(0);
      wordsOnly(line, nowMs);
    } else if (sound.state === "ended") {
      line.sound = null;
      line.untilMs = hasPanel(line.request) ? nowMs : nowMs + tunables.afterMs;
    }
  };

  const drop = (id: string, reason: VoiceDropReason): void => {
    options.onDrop?.(id, reason);
  };

  return {
    say(request, nowMs, urgent = false) {
      if (urgent && current !== null) {
        current.sound?.stop(tunables.fadeOutMs);
        current = null;
        freeAtMs = nowMs;
      }
      if (current?.request.id === request.id || waiting.some((line) => line.request.id === request.id)) {
        drop(request.id, "repeat");
        return;
      }
      const entry: Waiting = { request, askedMs: nowMs, order: order++ };
      // The player's own request goes first whatever its rank.
      waiting = urgent ? [entry, ...waiting] : [...waiting, entry].sort((a, b) => RANK_ORDER[a.request.rank] - RANK_ORDER[b.request.rank] || a.order - b.order);
      // The one that is being started now does not count as waiting.
      const room = tunables.queueLimit + (current === null && nowMs >= freeAtMs ? 1 : 0);
      while (waiting.length > room) {
        const last = waiting.pop();
        if (last !== undefined) drop(last.request.id, "full");
      }
      this.advance(nowMs);
    },
    advance(nowMs) {
      let changed = false;
      if (current !== null) {
        const before = current.sound === null ? (current.armed ? "waiting" : "silent") : "spoken";
        settle(current, nowMs);
        const after = current.sound === null ? (current.armed ? "waiting" : "silent") : "spoken";
        if (before !== after) changed = true;
        if (nowMs >= current.untilMs) {
          finish(nowMs);
          changed = true;
        }
      }
      const fresh = waiting.filter((line) => line.request.rank === "letter" || nowMs - line.askedMs <= tunables.staleMs);
      if (fresh.length !== waiting.length) {
        for (const line of waiting) if (!fresh.includes(line)) drop(line.request.id, "stale");
        waiting = fresh;
        changed = true;
      }
      while (current === null && nowMs >= freeAtMs && waiting.length > 0) {
        const next = waiting.shift();
        if (next === undefined) break;
        changed = true;
        // A line with nothing to show or say is over at once, and leaves no pause behind it.
        start(next.request, nowMs);
      }
      return changed;
    },
    end(nowMs, which) {
      const before = waiting.length;
      waiting = waiting.filter((line) => line.request.id !== which.id && line.request.place !== which.place);
      if (current === null || (current.request.id !== which.id && current.request.place !== which.place)) return waiting.length !== before;
      current.sound?.stop(tunables.fadeOutMs);
      finish(nowMs);
      return true;
    },
    hush(nowMs) {
      if (current === null) return;
      current.sound?.stop(tunables.fadeOutMs);
      wordsOnly(current, nowMs);
      if (nowMs >= current.untilMs) finish(nowMs);
    },
    now() {
      if (current === null) return null;
      return { id: current.request.id, place: current.request.place, sound: current.sound !== null ? "spoken" : current.armed ? "waiting" : "silent" };
    },
    waiting: () => waiting.map((line) => line.request.id),
  };
}
