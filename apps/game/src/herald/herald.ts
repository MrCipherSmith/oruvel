// The Herald (PRD 9.4; FR-UI-13, FR-UI-15): turns what the town reports into a few cards
// and a log. This file knows nothing of the simulation: it is given messages and the time,
// and decides which are shown, which are merged, and which wait.
//
// One message is a LINE. A line is always in the log. It is also a CARD while it is shown.
//
//  - MERGE. A message whose topic has a line that is shown or waiting joins that line: the
//    count goes up, the newest text, place and date win. A card that merges stays a little
//    longer, but never beyond `longestCardSeconds` (a warning has no limit).
//  - TWO KINDS OF COUNT. A line about HAPPENINGS (a family came, a house rose) counts the
//    happenings it stands for. A line about a STATE that lasts (houses without water and
//    food, buildings without a road) says how many things are in that state NOW: its
//    message carries `standing`, the count is set to it and never added up, and `recount`
//    keeps it true while the card is shown and takes the card away when nothing is in that
//    state any more. (A card that added up every house that was ever dry said "9 houses"
//    in a town of eight: docs/playtest/browser-round-1, D-3 and D-5.)
//  - A MONTH AT A TIME. A line about happenings takes the repeats of its own game month
//    only: a message of a later month starts a new line. Else a line that waits for a place
//    (three warnings hold them all) went on adding for months, and the log said "25 new
//    families have arrived" beside a town that had grown by four (browser round 1,
//    efficiency player D-6). A line about a state is one line whatever the month.
//  - LIMITS. At most `maxCards` cards. When a card of a topic went away, the topic rests for
//    its cooldown: messages that come meanwhile are collected in one waiting line, which is
//    shown as one card when the rest is over and a place is free. A warning that finds no
//    place takes that of the oldest card that is not a warning. A PRESSING warning (a
//    building burns now) that still finds none takes the place of the oldest warning that
//    is not pressing; that one waits at the head of the line and is shown again when a
//    place is free. Else a fire stood behind "the stores are empty" for as long as nobody
//    closed a card (browser round 1, efficiency player D-1).
//  - TIME. An info card and a notice go by themselves; a warning stays until dismissed.
//    Time is the real time handed in, so cards behave the same at every game speed.
//
// The log keeps the last `logSize` lines and is saved with the city in the interface
// section of the save, which is never hashed (FR-SAVE-14).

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
  readonly place?: HeraldPlace;
  /**
   * For a message about a state that lasts: how many things are in that state now, this one
   * included. The line's count is set to it. Absent for a message about a happening.
   */
  readonly standing?: number;
  /** True for a warning that cannot wait for a place: it takes one from a warning that can. */
  readonly pressing?: boolean;
}

/** A state that lasts, as it stands now: what `Herald.recount` is given. */
export interface StandingState {
  readonly topic: string;
  /** Things in that state now; 0 when the trouble is over. */
  readonly count: number;
  /** One of them, for "show me". */
  readonly place?: HeraldPlace;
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
  place: HeraldPlace | null;
  count: number;
  /** True for a line about a state that lasts: its count is a count of now. */
  standing: boolean;
  /** True while the line cannot wait for a place. Not saved: a loaded town is looked at anew. */
  pressing?: boolean;
  year: number;
  monthKey: TextKey;
  day: number;
}

interface Card {
  readonly line: Line;
  readonly shownAtMs: number;
  /** When the card goes by itself; infinite for a warning. */
  untilMs: number;
}

/** The part of the Herald kept in a save: plain data, checked again when read. */
export interface HeraldSnapshot {
  readonly version: 1;
  readonly nextId: number;
  readonly log: readonly Line[];
  /** Ids of the warnings that were still shown. */
  readonly shown: readonly number[];
  readonly unread: number;
}

export interface Herald {
  /** Takes a message at a real time (ms) and a game date. */
  post(message: HeraldMessage, nowMs: number, day: GameDay): void;
  /** Lets time pass: cards go, waiting lines are shown. True when the cards changed. */
  advance(nowMs: number): boolean;
  dismiss(id: number, nowMs: number): void;
  /**
   * A trouble is over: cards and waiting lines of this topic, and of its sub-topics
   * ("houseFalling" covers "houseFalling.need.water"), go from the screen. They stay in the
   * log, and the topic does not rest: if the trouble comes back, it is told at once.
   */
  retract(topic: string, nowMs: number): boolean;
  /**
   * The states that last, as they stand now. Every shown or waiting line about a state gets
   * the count and the place of its topic; one whose topic is not listed, or stands at 0, goes
   * from the screen like a retracted one. True when something changed.
   */
  recount(states: readonly StandingState[], nowMs: number): boolean;
  /** The place of a line, or null. */
  placeOf(id: number): HeraldPlace | null;
  markRead(): void;
  sample(): HeraldSample;
  snapshot(): HeraldSnapshot;
  /** Takes the log of a save. Anything that is not a snapshot is ignored. */
  restore(saved: unknown, nowMs: number): void;
}

const durationMs = (tunables: HeraldTunables, severity: HeraldSeverity): number =>
  severity === "warning" ? Number.POSITIVE_INFINITY : (severity === "notice" ? tunables.noticeSeconds : tunables.infoSeconds) * 1000;

const cooldownMs = (tunables: HeraldTunables, severity: HeraldSeverity): number =>
  (severity === "warning" ? tunables.warningCooldownSeconds : severity === "notice" ? tunables.noticeCooldownSeconds : tunables.infoCooldownSeconds) * 1000;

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
  hasPlace: line.place !== null,
  year: line.year,
  monthKey: line.monthKey,
  day: line.day,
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
  const { id, topic, severity, textKey, textParams, manyKey, adviceKey, adviceParams, place, count, standing, year, monthKey, day } = raw;
  const whole = (part: unknown): part is number => typeof part === "number" && Number.isInteger(part);
  if (!whole(id) || !whole(count) || !whole(year) || !whole(day) || count < 1) return null;
  if (typeof topic !== "string" || typeof textKey !== "string" || typeof monthKey !== "string" || !SEVERITIES.includes(severity as HeraldSeverity)) return null;
  if ((manyKey !== null && typeof manyKey !== "string") || (adviceKey !== null && typeof adviceKey !== "string")) return null;
  if (!isParams(textParams ?? null) || !isParams(adviceParams ?? null)) return null;
  let at: HeraldPlace | null = null;
  if (place !== null && place !== undefined) {
    const { x, y, building } = place as Record<string, unknown>;
    if (!whole(x) || !whole(y) || !whole(building)) return null;
    at = { x, y, building };
  }
  return {
    id, topic, severity: severity as HeraldSeverity, textKey, textParams: (textParams ?? null) as TextParams | null, manyKey: manyKey as string | null,
    adviceKey: adviceKey as string | null, adviceParams: (adviceParams ?? null) as TextParams | null, place: at, count, standing: standing === true, year, monthKey, day,
  };
}

export function createHerald(overrides: Partial<HeraldTunables> = {}): Herald {
  const tunables: HeraldTunables = { ...HERALD_TUNABLES, ...overrides };
  /** Newest last. */
  let log: Line[] = [];
  /** Oldest first. */
  let cards: Card[] = [];
  /** Lines that wait for their topic's rest to end or for a free place, oldest first. */
  let waiting: Line[] = [];
  /** Real time until which a topic rests. */
  const restUntil = new Map<string, number>();
  let nextId = 1;
  let unread = 0;

  const show = (line: Line, nowMs: number): void => {
    cards.push({ line, shownAtMs: nowMs, untilMs: nowMs + durationMs(tunables, line.severity) });
  };

  const takeAway = (card: Card, nowMs: number): void => {
    cards = cards.filter((other) => other !== card);
    restUntil.set(card.line.topic, nowMs + cooldownMs(tunables, card.line.severity));
  };

  /** Shows a line if a place is free, or one can be made for a warning. */
  const place = (line: Line, nowMs: number): boolean => {
    if (cards.length >= tunables.maxCards) {
      const weaker = line.severity === "warning" ? cards.find((card) => card.line.severity !== "warning") : undefined;
      if (weaker !== undefined) takeAway(weaker, nowMs);
      else {
        const patient = line.pressing === true ? cards.find((card) => card.line.pressing !== true) : undefined;
        if (patient === undefined) return false;
        // Not dismissed and not resting: it waits first in line.
        cards = cards.filter((other) => other !== patient);
        waiting = [patient.line, ...waiting.filter((other) => other !== patient.line)];
      }
    }
    show(line, nowMs);
    return true;
  };

  const merge = (line: Line, message: HeraldMessage, day: GameDay): void => {
    line.standing = message.standing !== undefined;
    line.count = message.standing === undefined ? line.count + 1 : Math.max(1, message.standing);
    line.textKey = message.textKey;
    line.textParams = message.textParams ?? null;
    line.manyKey = message.manyKey ?? line.manyKey;
    line.adviceKey = message.adviceKey ?? line.adviceKey;
    line.adviceParams = message.adviceParams ?? (message.adviceKey === undefined ? line.adviceParams : null);
    line.place = message.place ?? line.place;
    line.pressing = message.pressing === true;
    line.year = day.year;
    line.monthKey = day.monthKey;
    line.day = day.day;
    // The line moves to the end of the log: it is the newest again.
    log = [...log.filter((other) => other !== line), line];
  };

  const advance = (nowMs: number): boolean => {
    let changed = false;
    for (const card of [...cards]) {
      if (nowMs >= card.untilMs) {
        takeAway(card, nowMs);
        changed = true;
      }
    }
    for (const line of [...waiting]) {
      if ((restUntil.get(line.topic) ?? 0) > nowMs) continue;
      if (!place(line, nowMs)) continue;
      waiting = waiting.filter((other) => other !== line);
      changed = true;
    }
    return changed;
  };

  return {
    post(message, nowMs, day) {
      advance(nowMs);
      if (message.severity === "warning") unread += 1;
      /** Whether the message may join a line: always for a state, for happenings within one game month. */
      const joins = (line: Line): boolean => message.standing !== undefined || (line.year === day.year && line.monthKey === day.monthKey);
      const card = cards.find((shown) => shown.line.topic === message.topic);
      if (card !== undefined && joins(card.line)) {
        merge(card.line, message, day);
        const longest = card.line.severity === "warning" ? Number.POSITIVE_INFINITY : card.shownAtMs + tunables.longestCardSeconds * 1000;
        card.untilMs = Math.min(longest, Math.max(card.untilMs, nowMs + durationMs(tunables, card.line.severity)));
        return;
      }
      const held = waiting.find((line) => line.topic === message.topic);
      if (held !== undefined && joins(held)) {
        merge(held, message, day);
        return;
      }
      // The line of an earlier month stays in the log as it is and leaves the screen: the
      // new month's line takes its place, so that there are never two cards of one topic.
      if (card !== undefined) cards = cards.filter((other) => other !== card);
      if (held !== undefined) waiting = waiting.filter((other) => other !== held);
      const line: Line = {
        id: nextId++, topic: message.topic, severity: message.severity, textKey: message.textKey, textParams: message.textParams ?? null,
        manyKey: message.manyKey ?? null, adviceKey: message.adviceKey ?? null, adviceParams: message.adviceParams ?? null,
        place: message.place ?? null, count: Math.max(1, message.standing ?? 1), standing: message.standing !== undefined,
        year: day.year, monthKey: day.monthKey, day: day.day,
        ...(message.pressing === true ? { pressing: true } : {}),
      };
      log.push(line);
      if (log.length > tunables.logSize) {
        const kept = new Set<Line>([...cards.map((shown) => shown.line), ...waiting]);
        // The oldest line that is neither shown nor waiting goes.
        const oldest = log.findIndex((other) => !kept.has(other));
        log.splice(oldest < 0 ? 0 : oldest, 1);
      }
      if ((restUntil.get(line.topic) ?? 0) > nowMs || !place(line, nowMs)) waiting.push(line);
    },
    advance,
    dismiss(id, nowMs) {
      const card = cards.find((shown) => shown.line.id === id);
      if (card !== undefined) takeAway(card, nowMs);
      advance(nowMs);
    },
    retract(topic, nowMs) {
      const about = (line: Line): boolean => line.topic === topic || line.topic.startsWith(`${topic}.`);
      const before = cards.length + waiting.length;
      cards = cards.filter((card) => !about(card.line));
      waiting = waiting.filter((line) => !about(line));
      const changed = cards.length + waiting.length !== before;
      return advance(nowMs) || changed;
    },
    recount(states, nowMs) {
      let changed = false;
      const settle = (line: Line): boolean => {
        if (!line.standing) return true;
        const state = states.find((found) => found.topic === line.topic);
        if (state === undefined || state.count <= 0) {
          changed = true;
          return false;
        }
        if (line.count !== state.count) {
          line.count = state.count;
          changed = true;
        }
        if (state.place !== undefined) line.place = state.place;
        return true;
      };
      cards = cards.filter((card) => settle(card.line));
      waiting = waiting.filter(settle);
      return advance(nowMs) || changed;
    },
    placeOf: (id) => log.find((line) => line.id === id)?.place ?? null,
    markRead() {
      unread = 0;
    },
    sample: () => ({
      cards: cards.map((card) => lineOut(card.line)),
      log: log.slice(-tunables.logShown).reverse().map(lineOut),
      unread,
    }),
    snapshot: () => ({
      version: 1,
      nextId,
      log: log.map((line) => ({ ...line })),
      shown: cards.filter((card) => card.line.severity === "warning").map((card) => card.line.id),
      unread,
    }),
    restore(saved, nowMs) {
      if (typeof saved !== "object" || saved === null) return;
      const raw = saved as Record<string, unknown>;
      if (raw["version"] !== 1 || !Array.isArray(raw["log"])) return;
      const lines = (raw["log"] as unknown[]).map(lineFrom);
      if (lines.some((line) => line === null)) return;
      log = (lines as Line[]).slice(-tunables.logSize);
      waiting = [];
      restUntil.clear();
      const shown = new Set(Array.isArray(raw["shown"]) ? (raw["shown"] as unknown[]) : []);
      cards = [];
      for (const line of log) {
        if (line.severity === "warning" && shown.has(line.id) && cards.length < tunables.maxCards) show(line, nowMs);
      }
      const highest = log.reduce((most, line) => Math.max(most, line.id), 0);
      const savedNext = raw["nextId"];
      nextId = Math.max(highest + 1, typeof savedNext === "number" && Number.isInteger(savedNext) ? savedNext : 1);
      const savedUnread = raw["unread"];
      unread = typeof savedUnread === "number" && Number.isInteger(savedUnread) && savedUnread >= 0 ? savedUnread : 0;
    },
  };
}
