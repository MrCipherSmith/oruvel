// The Herald (PRD 9.4; FR-UI-13, FR-UI-15; D_messages_into_the_bell): turns what the town reports
// into one card at a time and a log behind the Bell. This file knows nothing of the simulation: it is
// given messages and the time, and decides which is on the card, which are merged, and what counts as news.
//
// One message is a LINE. A line is always in the log, and the log is behind the Bell: that is the
// one place for messages. The CARD is only how a new one arrives.
//
//  - ONE CARD. A line that is worth it stands on the card for a few seconds and then goes into
//    the Bell by itself. There is never a second card: of several that come together the heaviest is
//    shown, of one weight the newest; the card says how many more came with it. A warning that finds
//    the place taken waits for it (not longer than `waitSeconds`); news that is no warning does not
//    wait, it is in the Bell. Only what is pressing takes the card from what stands there: a card
//    that is gone before it is read is a flicker.
//  - ITS TIME. `cardSeconds` for every line, `pressingSeconds` for what a town can be lost by within
//    months (`pressing`: a building burns, the town starves). A repeat does not make a card stay longer, other
//    words do, up to `longestCardSeconds`. The time stands still while the card is held (`hold`: the pointer, the
//    focus or a finger is on it, or a window lies over the game). It is real time, the same at every
//    game speed, and it runs on in a paused game: a pause is when the player builds, and nothing new comes.
//  - MERGE. A message about a STATE that lasts (houses without water and food) joins the open line of its
//    topic, and the count is how many things are in that state NOW: the message carries
//    `standing`, and `recount` keeps it true and ends the line when nothing is left in it.
//    A message about a HAPPENING (a family came) joins the line of its own game month and is counted
//    up; a later month starts a new line, or a town that grew by four had "25 new families".
//  - OPEN AND OVER. The line of a state is open while the state lasts, whatever became of its card,
//    and over after that. The Bell carries the gravest open line, the log has the open ones first.
//    A state that is back within `returnSeconds` opens its old line again, no second one. The card of a
//    matter that is over says so and goes after `overSeconds`, so that a state of a moment is no flicker.
//  - REST. After a card went, its subject (`subjects`: fire, food and water, the purse) has no new card for a while
//    and tells through the Bell alone; a WARNING rests by its own topic, so another warning is always told; something
//    heavier than what was shown does not wait; what is pressing is told again after a short rest.
//  - HOW A SUBJECT COMES is the player's setting: as a card, or in the log alone. Then it is no
//    news on the Bell either, except for a warning; an open warning marks the Bell in any case.
//    A message may be QUIET by itself (`HeraldMessage.quiet`): news for the Bell, never a card.
//  - NOT READ. The Bell counts the lines that came and were not looked at: opening the log, closing the
//    card or taking it up reads them, and a matter that is over is not counted any more. The line on the
//    card is not counted yet: the number goes up when the card goes into the Bell.
//  - THE LOG LIES OPEN: then there is no card, new lines appear in the log, marked as new.
//  - THE VOICE says some happenings aloud, with its words on the screen. A line that is no warning
//    has no card then (`spoken`): one happening is not told twice at once. What the voice says is
//    noted in the log and is never a card.
//
// The log keeps the last `logSize` lines, and every open one, and is saved with the city in the
// interface section of the save, which is never hashed (FR-SAVE-14). A loaded town has no cards, except one
// for a pressing matter: the Bell and the log say how things stand.

import type { TextKey } from "@rc/content";
import type { HeraldLine, HeraldSample, HeraldSeverity, TextParams } from "@rc/ui";

import { HERALD_TUNABLES, type HeraldTunables } from "./tunables";

/** Where "show me" leads: a tile, and the building that stands there if the message is about one. */
export interface HeraldPlace {
  readonly x: number;
  readonly y: number;
  /** Building id, or -1. */
  readonly building: number;
}

export interface HeraldMessage {
  readonly topic: string;
  readonly severity: HeraldSeverity;
  readonly textKey: TextKey;
  readonly textParams?: TextParams;
  /** The countable form for merged repeats, or nothing: the count is then shown beside the sentence. */
  readonly manyKey?: TextKey;
  readonly adviceKey?: TextKey;
  readonly adviceParams?: TextParams;
  /** One sentence more, the first time a sign over a building goes with the message: what that sign is. */
  readonly noteKey?: TextKey;
  readonly place?: HeraldPlace;
  /**
   * For a message about a state that lasts: how many things are in that state now, this one
   * included. The line's count is set to it. Absent for a message about a happening.
   */
  readonly standing?: number;
  /** True for a warning the town can be lost by within months: its card takes the place of any other and stands longer. */
  readonly pressing?: boolean;
  /** True for what is worth knowing and not worth five seconds of a card: it goes into the bell and the log at once, and is counted there like any news. */
  readonly quiet?: boolean;
}

/** A state that lasts, as it stands now: what `Herald.recount` is given. */
export interface StandingState {
  readonly topic: string;
  /** Things in that state now; 0 when the trouble is over. */
  readonly count: number;
  /** One of them, for "show me". */
  readonly place?: HeraldPlace | undefined;
  /** The town can be lost by it within months: known here too, for a town that was loaded. */
  readonly pressing?: boolean;
  /** Its sentence and its advice, where they change while it lasts: the line then says what holds now. */
  readonly textKey?: TextKey;
  readonly adviceKey?: TextKey;
  /** Numbers of its sentence or its advice that change while it lasts ("they stay for 9 days"). */
  readonly textParams?: TextParams;
  readonly adviceParams?: TextParams;
}

/** A game date as the log shows it: year (1 is the first), month name, day of the month (1 is the first). */
export interface GameDay {
  readonly year: number;
  readonly monthKey: TextKey;
  readonly day: number;
}

interface Line {
  id: number;
  topic: string;
  severity: HeraldSeverity;
  textKey: TextKey;
  textParams: TextParams | null;
  manyKey: TextKey | null;
  adviceKey: TextKey | null;
  adviceParams: TextParams | null;
  /** Absent on most lines, and in the logs of older saves. */
  noteKey?: TextKey;
  place: HeraldPlace | null;
  count: number;
  /** True for a line about a state that lasts: its count is a count of now. */
  standing: boolean;
  /** For a line about a state: nothing is in that state any more. */
  over?: boolean;
  pressing?: boolean;
  year: number;
  monthKey: TextKey;
  day: number;
  /** Goes up with every message that makes or joins the line. Not saved: it tells news from a card opened again. */
  news?: number;
}

/** The one card. */
interface Card {
  readonly line: Line;
  /** When it goes into the Bell. */
  untilMs: number;
  /** The latest it may go, whatever joins it. */
  lastMs: number;
}

interface Waiting {
  readonly line: Line;
  readonly sinceMs: number;
}

/** What was last shown of a subject or of a warning's topic: when it went, and what it weighed. */
interface Rest {
  readonly atMs: number;
  readonly weight: number;
}

/** How a subject comes now: as a card, or in the log alone. */
export type SubjectShows = "card" | "log";

export interface HeraldSubjects {
  subjectOf(topic: string): string;
  /** The player's setting, asked with every message. */
  shows(subject: string): SubjectShows;
}

/**
 * The part of the Herald kept in a save: plain data, checked again when read. The version stays
 * 1. Older saves also have `shown`, `folded` and `unread`, which told of cards and chips and are not read; their
 * lines have no `over`: the first `recount` finds out which of them still stand.
 */
export interface HeraldSnapshot {
  readonly version: 1;
  readonly nextId: number;
  readonly log: readonly Line[];
  /** The ids of the lines that were not read. */
  readonly unreadIds: readonly number[];
}

/** What the topics of the voice's lines in the log begin with; no message of the town has such a topic. */
const SAID = "voice.";

export interface Herald {
  /** Takes a message at a real time (ms) and a game date. Its card appears with one of the next `advance`. */
  post(message: HeraldMessage, nowMs: number, day: GameDay): void;
  /** Writes a state that stood before the town was opened into the log as an open line, unless one tells of it. It is no news. */
  keep(message: HeraldMessage, day: GameDay): void;
  /** Writes a line the voice says into the log, and nowhere else. */
  note(voiceLine: string, textKey: TextKey, day: GameDay): void;
  /** The voice begins to say what these topics tell: a card of theirs that is no warning is not needed beside its words. */
  spoken(topics: readonly string[], nowMs: number): void;
  /** Lets time pass: the card goes into the Bell, the next one comes. True when something changed. */
  advance(nowMs: number): boolean;
  /** The time of the card stands still, or runs on. */
  hold(held: boolean, nowMs: number): void;
  /** Takes the card away; its line is read. */
  dismiss(id: number, nowMs: number): void;
  /** The player took the card up (opened it in full, followed it to its place): it is read, and stays for the time of a read. */
  takeUp(id: number, nowMs: number): void;
  /** The log was opened: all of it is read and there are no cards; or closed. */
  showLog(open: boolean, nowMs: number): void;
  /**
   * What this topic told, and its sub-topics ("houseFalling" covers "houseFalling.need.water"), is over. The
   * lines stay in the log, and if the trouble comes back, it is told at once.
   */
  retract(topic: string, nowMs: number): boolean;
  /**
   * The states that last, as they stand now. Every open line about a state gets the count and the
   * place of its topic; one whose topic is not listed, or stands at 0, is over. True when something changed.
   */
  recount(states: readonly StandingState[], nowMs: number): boolean;
  /** The player changed how a subject comes: the card follows at once. */
  settle(nowMs: number): void;
  /** The player went where the line leads: it is news no more; its card stands out its time. */
  read(id: number): void;
  /** The place of a line, or null. */
  placeOf(id: number): HeraldPlace | null;
  sample(): HeraldSample;
  snapshot(): HeraldSnapshot;
  /** Takes the log of a save. Anything that is not a snapshot is ignored. */
  restore(saved: unknown, nowMs: number): void;
}

/** What a line weighs: 0 for news up to 3 for what the town can be lost by. */
const weight = (line: Line): number => (line.pressing === true ? 3 : line.severity === "warning" ? 2 : line.severity === "notice" ? 1 : 0);
const GRAVEST: readonly (HeraldSample["gravest"])[] = [null, "notice", "warning", "danger"];

/** The matter a line is about still goes on. */
const isOpen = (line: Line): boolean => line.standing && line.over !== true;

const lineOut = (line: Line): HeraldLine => ({
  id: line.id,
  topic: line.topic,
  severity: line.severity,
  textKey: line.textKey,
  ...(line.textParams === null ? {} : { textParams: line.textParams }),
  manyKey: line.manyKey,
  count: line.count,
  ...(line.standing ? { standing: true } : {}),
  adviceKey: line.adviceKey,
  ...(line.adviceParams === null ? {} : { adviceParams: line.adviceParams }),
  ...(line.noteKey === undefined ? {} : { noteKey: line.noteKey }),
  hasPlace: line.place !== null,
  year: line.year,
  monthKey: line.monthKey,
  day: line.day,
  news: line.news ?? 0,
  ...(isOpen(line) ? { open: true } : line.over === true ? { over: true } : {}),
  ...(line.pressing === true && line.over !== true ? { pressing: true } : {}),
  ...(line.topic.startsWith(SAID) ? { said: true } : {}),
});

const SEVERITIES: readonly HeraldSeverity[] = ["info", "notice", "warning"];

function isParams(value: unknown): value is TextParams | null {
  if (value === null) return true;
  if (typeof value !== "object" || Array.isArray(value)) return false;
  return Object.values(value).every(
    (part) => {
      if (typeof part === "string" || typeof part === "number") return true;
      if (typeof part !== "object" || part === null) return false;
      const { key, count } = part as { key?: unknown; count?: unknown };
      return typeof key === "string" && (count === undefined || typeof count === "number");
    },
  );
}

function lineFrom(value: unknown): Line | null {
  if (typeof value !== "object" || value === null) return null;
  const raw = value as Record<string, unknown>;
  const { id, topic, severity, textKey, textParams, manyKey, adviceKey, adviceParams, noteKey, place, count, standing, over, pressing, year, monthKey, day } = raw;
  const whole = (part: unknown): part is number => typeof part === "number" && Number.isInteger(part);
  if (!whole(id) || !whole(count) || !whole(year) || !whole(day) || count < 1) return null;
  if (typeof topic !== "string" || typeof textKey !== "string" || typeof monthKey !== "string" || !SEVERITIES.includes(severity as HeraldSeverity)) return null;
  if ((manyKey !== null && typeof manyKey !== "string") || (adviceKey !== null && typeof adviceKey !== "string")) return null;
  if (!isParams(textParams ?? null) || !isParams(adviceParams ?? null)) return null;
  if (noteKey !== undefined && typeof noteKey !== "string") return null;
  let at: HeraldPlace | null = null;
  if (place !== null && place !== undefined) {
    const { x, y, building } = place as Record<string, unknown>;
    if (!whole(x) || !whole(y) || !whole(building)) return null;
    at = { x, y, building };
  }
  return {
    id, topic, severity: severity as HeraldSeverity, textKey, textParams: (textParams ?? null) as TextParams | null, manyKey: manyKey as string | null,
    adviceKey: adviceKey as string | null, adviceParams: (adviceParams ?? null) as TextParams | null, place: at, count, standing: standing === true, year, monthKey, day,
    ...(noteKey === undefined ? {} : { noteKey }),
    ...(over === true ? { over: true } : {}),
    ...(pressing === true ? { pressing: true } : {}),
  };
}

export function createHerald(overrides: Partial<HeraldTunables> = {}, subjects: HeraldSubjects = { subjectOf: (topic) => topic, shows: () => "card" }): Herald {
  const tunables: HeraldTunables = { ...HERALD_TUNABLES, ...overrides };
  /** Newest last. */
  let log: Line[] = [];
  let card: Card | null = null;
  /** Lines that want the card, oldest first. */
  let waiting: Waiting[] = [];
  /** What came since the place of the card was last empty and has not stood on it. */
  const beside = new Set<Line>();
  let unread = new Set<Line>();
  /** The log lies open; the lines that were news when it was opened, or came since. */
  let logShown = false;
  let fresh = new Set<Line>();
  /** What went from the card lately, by subject, and for warnings by topic. */
  const rests = new Map<string, Rest>();
  /** When the state of a line was over. */
  const overAt = new Map<Line, number>();
  /** Until when the voice has just said a topic. */
  const said = new Map<string, number>();
  let held = false;
  let lookedMs = Number.NEGATIVE_INFINITY;
  /** The next card does not come before this. */
  let gapUntilMs = Number.NEGATIVE_INFINITY;
  /** A log was read and no state was counted since: open lines are found by the first count. */
  let restored = false;
  let nextId = 1;
  let nextNews = 1;

  const subjectOf = (line: Line): string => subjects.subjectOf(line.topic);
  const quiet = (line: Line): boolean => subjects.shows(subjectOf(line)) === "log";
  /** News on the Bell: what the player only wants logged is none, unless it warns. */
  const counts = (line: Line): boolean => weight(line) >= 2 || !quiet(line);

  const forget = (line: Line): void => {
    unread.delete(line);
    beside.delete(line);
    fresh.delete(line);
    overAt.delete(line);
  };
  /** Adds a line at the end of the log; the oldest line that is not open makes room. */
  const write = (line: Line): void => {
    log.push(line);
    if (log.length <= tunables.logSize) return;
    const oldest = log.findIndex((other) => !isOpen(other) && other !== card?.line);
    for (const gone of log.splice(Math.max(0, oldest), 1)) forget(gone);
  };
  /** The newest lines, newest first: `logShown` messages of the town, what the voice said between them, and every open line. */
  const newest = (): Line[] => {
    let messages = 0;
    return [...log].reverse().filter((line) => {
      if (!line.topic.startsWith(SAID)) messages++;
      return messages <= tunables.logShown || isOpen(line);
    });
  };

  const timeOf = (line: Line): number => (line.pressing === true ? tunables.pressingSeconds : tunables.cardSeconds) * 1000;
  const show = (line: Line, nowMs: number): void => {
    card = { line, untilMs: nowMs + timeOf(line), lastMs: nowMs + Math.max(timeOf(line), tunables.longestCardSeconds * 1000) };
    waiting = waiting.filter((other) => other.line !== line);
    beside.delete(line);
  };
  /** The card goes; what it told rests. */
  const takeAway = (nowMs: number): void => {
    if (card === null) return;
    const { line } = card;
    const rest: Rest = { atMs: nowMs, weight: weight(line) };
    rests.set(subjectOf(line), rest);
    if (rest.weight >= 2) rests.set(`!${line.topic}`, rest);
    gapUntilMs = nowMs + tunables.gapSeconds * 1000;
    card = null;
  };
  const resting = (line: Line, nowMs: number): boolean => {
    const heavy = weight(line);
    const rest = rests.get(heavy >= 2 ? `!${line.topic}` : subjectOf(line));
    const seconds = heavy === 3 ? tunables.pressingRestSeconds : heavy > 0 ? tunables.restSeconds : tunables.infoRestSeconds;
    return rest !== undefined && heavy <= rest.weight && nowMs - rest.atMs < seconds * 1000;
  };
  const covers = (topic: string, line: Line): boolean => line.topic === topic || line.topic.startsWith(`${topic}.`);
  const justSpoken = (line: Line, nowMs: number): boolean => weight(line) < 2 && [...said].some(([topic, untilMs]) => untilMs > nowMs && covers(topic, line));

  const advance = (nowMs: number): boolean => {
    let changed = false;
    if (held && card !== null && nowMs > lookedMs) {
      card.untilMs += nowMs - lookedMs;
      card.lastMs += nowMs - lookedMs;
    }
    lookedMs = nowMs;
    if (card !== null && nowMs >= card.untilMs) {
      takeAway(nowMs);
      changed = true;
    }
    waiting = waiting.filter(({ line, sinceMs }) => nowMs - sinceMs < tunables.waitSeconds * 1000 && !justSpoken(line, nowMs) && !resting(line, nowMs));
    // A moment is waited for what comes together, so that the heaviest of it is shown and not the first.
    const ready = waiting.filter(({ line, sinceMs }) => line.pressing === true || nowMs - sinceMs >= tunables.settleMs).map((other) => other.line);
    const [best] = [...ready].sort((a, b) => weight(b) - weight(a) || (b.news ?? 0) - (a.news ?? 0));
    if (best !== undefined && (card === null ? nowMs >= gapUntilMs : best.pressing === true && card.line.pressing !== true)) {
      takeAway(nowMs);
      show(best, nowMs);
      changed = true;
    }
    if (card !== null) waiting = waiting.filter(({ line }) => weight(line) >= 2 || !ready.includes(line));
    else if (waiting.length === 0) beside.clear();
    return changed;
  };

  /** The matter of a line is over. */
  const end = (line: Line, nowMs: number): void => {
    if (line.standing) {
      line.over = true;
      overAt.set(line, nowMs);
    }
    waiting = waiting.filter((other) => other.line !== line);
    unread.delete(line);
    beside.delete(line);
    if (card?.line === line) card.untilMs = Math.min(card.untilMs, nowMs + (line.standing ? tunables.overSeconds * 1000 : 0));
  };

  const merge = (line: Line, message: HeraldMessage, day: GameDay): void => {
    line.standing = message.standing !== undefined;
    line.count = message.standing === undefined ? line.count + 1 : Math.max(1, message.standing);
    delete line.over;
    line.severity = message.severity;
    line.textKey = message.textKey;
    line.textParams = message.textParams ?? null;
    line.manyKey = message.manyKey ?? line.manyKey;
    line.adviceKey = message.adviceKey ?? line.adviceKey;
    line.adviceParams = message.adviceParams ?? (message.adviceKey === undefined ? line.adviceParams : null);
    if (message.noteKey !== undefined) line.noteKey = message.noteKey;
    line.place = message.place ?? line.place;
    line.pressing = message.pressing === true;
    line.year = day.year;
    line.monthKey = day.monthKey;
    line.day = day.day;
    line.news = nextNews++;
    // The line moves to the end of the log: it is the newest again.
    log = [...log.filter((other) => other !== line), line];
  };

  /** The line a message joins: the open one of its state, or one that was over just now; for a happening the one of this game month. */
  const known = (message: HeraldMessage, nowMs: number, day: GameDay): Line | undefined =>
    [...log].reverse().find((line) => line.topic === message.topic && (message.standing === undefined
      ? !line.standing && line.year === day.year && line.monthKey === day.monthKey
      : isOpen(line) || nowMs - (overAt.get(line) ?? Number.NEGATIVE_INFINITY) < tunables.returnSeconds * 1000));

  const lineOf = (message: HeraldMessage, day: GameDay): Line => ({
    id: nextId++, topic: message.topic, severity: message.severity, textKey: message.textKey, textParams: message.textParams ?? null,
    manyKey: message.manyKey ?? null, adviceKey: message.adviceKey ?? null, adviceParams: message.adviceParams ?? null,
    place: message.place ?? null, count: Math.max(1, message.standing ?? 1), standing: message.standing !== undefined,
    year: day.year, monthKey: day.monthKey, day: day.day, news: nextNews++,
    ...(message.noteKey === undefined ? {} : { noteKey: message.noteKey }),
    ...(message.pressing === true ? { pressing: true } : {}),
  });

  return {
    keep(message, day) {
      if (message.standing !== undefined && !log.some((line) => line.topic === message.topic && isOpen(line))) write(lineOf(message, day));
    },
    post(message, nowMs, day) {
      advance(nowMs);
      let line = known(message, nowMs, day);
      /** The state is back before the player had time to forget it: a notice of it is no card again. */
      const back = line?.over === true && weight(line) < 2 && message.severity !== "warning";
      if (line === undefined) {
        line = lineOf(message, day);
        write(line);
      } else {
        const before = `${line.textKey} ${String(line.adviceKey)}`;
        merge(line, message, day);
        // Other words on the card are read anew.
        if (card?.line === line && before !== `${line.textKey} ${String(line.adviceKey)}`) {
          if (line.pressing === true) card.lastMs = Math.max(card.lastMs, nowMs + timeOf(line));
          card.untilMs = Math.min(card.lastMs, Math.max(card.untilMs, nowMs + timeOf(line)));
        }
      }
      if (logShown) {
        if (counts(line)) fresh.add(line);
        return;
      }
      if (counts(line)) unread.add(line);
      if (card?.line === line) return;
      if (unread.has(line)) beside.add(line);
      if (quiet(line) || message.quiet === true || back || waiting.some((other) => other.line === line)) return;
      waiting.push({ line, sinceMs: nowMs });
    },
    note(voiceLine, textKey, day) {
      write({
        id: nextId++, topic: `${SAID}${voiceLine}`, severity: "info", textKey, textParams: null, manyKey: null, adviceKey: null, adviceParams: null,
        place: null, count: 1, standing: false, year: day.year, monthKey: day.monthKey, day: day.day, news: nextNews++,
      });
    },
    spoken(topics, nowMs) {
      for (const topic of topics) said.set(topic, nowMs + tunables.spokenSeconds * 1000);
      if (card !== null && justSpoken(card.line, nowMs)) takeAway(nowMs);
      advance(nowMs);
    },
    advance,
    hold(now, nowMs) {
      advance(nowMs);
      held = now;
    },
    dismiss(id, nowMs) {
      if (card?.line.id === id) {
        unread.delete(card.line);
        takeAway(nowMs);
      }
      advance(nowMs);
    },
    takeUp(id, nowMs) {
      advance(nowMs);
      if (card?.line.id !== id) return;
      unread.delete(card.line);
      card.untilMs = Math.max(card.untilMs, nowMs + tunables.readSeconds * 1000);
      card.lastMs = Math.max(card.lastMs, card.untilMs);
    },
    showLog(open, nowMs) {
      if (open === logShown) return;
      logShown = open;
      fresh = open ? unread : new Set();
      if (!open) return;
      unread = new Set();
      waiting = [];
      takeAway(nowMs);
      advance(nowMs);
    },
    retract(topic, nowMs) {
      let changed = false;
      for (const line of log) {
        if (!covers(topic, line) || (!isOpen(line) && !unread.has(line) && card?.line !== line) || line.over === true) continue;
        end(line, nowMs);
        changed = true;
      }
      return advance(nowMs) || changed;
    },
    recount(states, nowMs) {
      let changed = false;
      const adopting = restored;
      restored = false;
      const open = new Set<string>();
      for (const line of [...log].reverse()) {
        const state = states.find((found) => found.topic === line.topic && found.count > 0);
        // After a load the newest line of a state that stands is its line, also in a save from before lines were marked.
        const stands = state !== undefined && !open.has(line.topic) && (isOpen(line) || adopting);
        if (!stands) {
          if (!isOpen(line)) continue;
          end(line, nowMs);
          changed = true;
          continue;
        }
        open.add(line.topic);
        if (adopting) {
          line.standing = true;
          delete line.over;
          line.pressing = state.pressing === true;
          changed = true;
        }
        if (line.count !== state.count) {
          line.count = state.count;
          changed = true;
        }
        if (state.place !== undefined) line.place = state.place;
        for (const part of ["textKey", "adviceKey"] as const) {
          const now = state[part];
          if (now === undefined || now === line[part]) continue;
          line[part] = now;
          changed = true;
        }
        for (const part of ["textParams", "adviceParams"] as const) {
          const now = state[part] === undefined ? line[part] : { ...line[part], ...state[part] };
          if (JSON.stringify(now) === JSON.stringify(line[part])) continue;
          line[part] = now;
          changed = true;
        }
      }
      // What the town can be lost by is told again when it is loaded.
      if (adopting && !logShown) waiting.push(...log.filter((line) => isOpen(line) && line.pressing === true && !quiet(line)).map((line) => ({ line, sinceMs: nowMs })));
      return advance(nowMs) || changed;
    },
    settle(nowMs) {
      if (card !== null && quiet(card.line)) takeAway(nowMs);
      waiting = waiting.filter(({ line }) => !quiet(line));
      unread = new Set([...unread].filter(counts));
      advance(nowMs);
    },
    read(id) {
      for (const line of unread) if (line.id === id) unread.delete(line);
    },
    placeOf: (id) => log.find((line) => line.id === id)?.place ?? null,
    sample: () => {
      const out = (line: Line): HeraldLine => ({ ...lineOut(line), subject: subjectOf(line) });
      const news = [...unread].filter((line) => line !== card?.line);
      const open = log.filter((line) => isOpen(line) && counts(line));
      return {
        card: card === null ? null : { ...out(card.line), more: [...beside].filter((line) => unread.has(line)).length },
        log: newest().map((line) => ({ ...out(line), ...(fresh.has(line) ? { fresh: true } : {}), ...(quiet(line) ? { quiet: true } : {}) })),
        unread: news.length,
        gravest: GRAVEST[open.reduce((most, line) => Math.max(most, weight(line)), 0)] ?? null,
      };
    },
    snapshot: () => ({
      version: 1,
      nextId,
      log: log.map((line) => {
        const copy = { ...line };
        delete copy.news;
        return copy;
      }),
      unreadIds: [...unread].map((line) => line.id),
    }),
    restore(saved, nowMs) {
      if (typeof saved !== "object" || saved === null) return;
      const raw = saved as Record<string, unknown>;
      if (raw["version"] !== 1 || !Array.isArray(raw["log"])) return;
      const lines = (raw["log"] as unknown[]).map(lineFrom);
      if (lines.some((line) => line === null)) return;
      log = (lines as Line[]).slice(-tunables.logSize);
      for (const line of log) line.news = nextNews++;
      card = null;
      waiting = [];
      for (const kept of [beside, fresh, rests, overAt, said]) kept.clear();
      const ids = new Set<unknown>(Array.isArray(raw["unreadIds"]) ? (raw["unreadIds"] as unknown[]) : []);
      unread = new Set(log.filter((line) => ids.has(line.id)));
      restored = true;
      const highest = log.reduce((most, line) => Math.max(most, line.id), 0);
      const savedNext = raw["nextId"];
      nextId = Math.max(highest + 1, typeof savedNext === "number" && Number.isInteger(savedNext) ? savedNext : 1);
      advance(nowMs);
    },
  };
}
