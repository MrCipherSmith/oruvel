// The Herald (PRD 9.4; FR-UI-13, FR-UI-15): turns what the town reports into a few cards
// and a log. This file knows nothing of the simulation: it is given messages and the time,
// and decides which are shown, which are merged, and which wait.
//
// One message is a LINE. A line is always in the log. On the screen lines stand on CARDS: open,
// with a sentence, its advice and its buttons, or FOLDED into a chip at the edge that
// holds a sign and a few words (D_hands_free_and_folding_notices).
//
//  - ONE CARD FOR A SUBJECT (D_hints_and_topics). Every topic belongs to a subject (fire, food
//    and water, the purse; `subjects`), and the lines of one subject stand on one card: the
//    weightiest first, of one weight the newest, and the player turns to the next. A subject
//    whose chip stands is told already: a new line joins it in silence and marks it as having
//    news. A warning opens it again when nothing as heavy stood there, when it cannot wait, or when
//    the subject is a danger and has not said it yet;
//    but what the player folded by hand opens only for something heavier than all that was folded. Without `subjects` each topic is its own subject.
//  - HOW A SUBJECT COMES is the player's setting: as a card, or in the log alone. What is only
//    logged is no card, but a warning is still counted by the Bell. A subject that is a DANGER
//    is never silent: quiet, its chip stands on the map all the same and does not open by itself.
//  - OPEN, THEN FOLDED. A card arrives open and stays open for a time that goes with its
//    weight; then it folds by itself. It never hangs open: a card about something that needs
//    the player now (a building burns) stays open longer, and folds too. The player folds a
//    card and opens a chip at will; a card the player opened stays open for the time of a
//    read, and folds as well if it is forgotten. A chip leaves the screen after its own time;
//    the chip of a state that lasts stays for as long as the state does. Whatever leaves the
//    screen is in the log.
//  - MERGE. A message whose topic has a line that is shown or waiting joins that line: the
//    count goes up, the newest text, place and date win. An open card that merges stays a
//    little longer, but never beyond its longest time. A chip that merges stays folded and
//    is marked as having news; only a pressing message opens a chip again, and only one that
//    folded by itself: what the player folded stays folded.
//  - TWO KINDS OF COUNT. A line about HAPPENINGS (a family came, a house rose) counts the
//    happenings it stands for. A line about a STATE that lasts (houses without water and
//    food, buildings without a road) says how many things are in that state NOW: its
//    message carries `standing`, the count is set to it and never added up, and `recount`
//    keeps it true while the line is shown and takes the line away when nothing is in that
//    state any more; the card goes with its last line. (A card that added up every house that was ever dry said "9 houses"
//    in a town of eight: docs/playtest/browser-round-1, D-3 and D-5.)
//  - A MONTH AT A TIME. A line about happenings takes the repeats of its own game month
//    only: a message of a later month starts a new line. Else a line that waits for a place
//    (three warnings hold them all) went on adding for months, and the log said "25 new
//    families have arrived" beside a town that had grown by four (browser round 1,
//    efficiency player D-6). A line about a state is one line whatever the month.
//  - A STATE THAT RETURNS. A warning that is over and comes back opens at once. A notice that is
//    back within `returnSeconds` comes as a chip marked as news: the player has just read it.
//  - LIMITS. At most `maxCards` open cards and `maxChips` chips, the weightiest first. When a
//    card left the screen, its subject rests for its cooldown: messages that come meanwhile are
//    collected in waiting lines, which are shown as one card when the rest is over and a
//    place is free; something heavier than what was put away does not wait for the rest. A
//    happening that found no place for `waitSeconds` is old news and stays in the log. A warning that finds no place takes that of the oldest open card that is
//    not a warning, which folds. A PRESSING warning (a building burns now) that still finds
//    none takes the place of the oldest open warning that is not pressing, which folds.
//    Else a fire stood behind "the stores are empty" (browser round 1, efficiency player
//    D-1). One chip too many: the oldest chip of the least weight leaves the screen.
//  - NOT READ. The Bell counts the warnings whose news the player has not had open: a
//    warning that waits or arrived with no place free, and a folded one that a repeat joined.
//    It counts lines, not repeats. Opening the card, or the log, reads them; a trouble that
//    is over is not counted any more.
//  - ONLY WRITTEN DOWN. What the herald says aloud (the voice's lines, D_upright_one_line) is
//    noted in the log as it is said and is never a card: a player who was building when it was
//    said finds the words there.
//  - TIME. Time is the real time handed in, so cards behave the same at every game speed.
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
  /** One sentence more, the first time a sign over a building goes with the message: what that sign is. */
  readonly noteKey?: TextKey;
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
  /** Absent on most lines, and in the logs of older saves. */
  noteKey?: TextKey;
  place: HeraldPlace | null;
  count: number;
  /** True for a line about a state that lasts: its count is a count of now. */
  standing: boolean;
  /** True while the line cannot wait for a place. Not saved: a loaded town is looked at anew. */
  pressing?: boolean;
  year: number;
  monthKey: TextKey;
  day: number;
  /** Goes up with every message that makes or joins the line. Not saved: it tells news from a card opened again. */
  news?: number;
}

/** A line on a card. */
interface Entry {
  readonly line: Line;
  /** While the card is folded: when the line leaves the screen; infinite for a state that lasts. */
  goneMs: number;
}

interface Card {
  readonly subject: string;
  /** Never empty. */
  entries: Entry[];
  folded: boolean;
  /** Open: when the card folds by itself. */
  untilMs: number;
  /** Open: the latest the card may fold, whatever joins it. */
  lastMs: number;
  /** Folded: a message joined the line since it was last open. */
  fresh: boolean;
  /** Folded: the player folded it, so no message opens it again. */
  byHand: boolean;
  /** Open: the player opened it from a chip. */
  asked: boolean;
}

interface Waiting {
  readonly line: Line;
  /** When a happening is too old to be shown. */
  untilMs: number;
}

/** How a subject comes now: as cards; in the log alone; or, for a danger, as a chip that does not open by itself. */
export type SubjectShows = "card" | "log" | "chip";

export interface HeraldSubjects {
  subjectOf(topic: string): string;
  /** The player's setting, asked with every message. */
  shows(subject: string): SubjectShows;
  /** A town can be lost by it: every warning it has not said yet opens its card. Absent: true for all. */
  danger?(subject: string): boolean;
}

/**
 * The part of the Herald kept in a save: plain data, checked again when read. The version
 * stays 1: `folded` and `unreadIds` were added later and a save without them is read as
 * before (its warnings come back open, and its `unread`, which counted every repeat, is not
 * taken over).
 */
export interface HeraldSnapshot {
  readonly version: 1;
  readonly nextId: number;
  readonly log: readonly Line[];
  /** Ids of the warnings that were still on the screen, open or folded. */
  readonly shown: readonly number[];
  /** Those of `shown` that were folded. */
  readonly folded?: readonly number[];
  /** How many warnings were not read. */
  readonly unread: number;
  /** The ids of the warnings that were not read. */
  readonly unreadIds?: readonly number[];
}

/** What the topics of the voice's lines in the log begin with; no message of the town has such a topic. */
const SAID = "voice.";

export interface Herald {
  /** Takes a message at a real time (ms) and a game date. */
  post(message: HeraldMessage, nowMs: number, day: GameDay): void;
  /** Writes a line the voice says into the log, and nowhere else. */
  note(voiceLine: string, textKey: TextKey, day: GameDay): void;
  /** Lets time pass: cards go, waiting lines are shown. True when the cards changed. */
  advance(nowMs: number): boolean;
  /** Takes a card or a chip from the screen for good, by any of its lines; they stay in the log. */
  dismiss(id: number, nowMs: number): void;
  /** Folds an open card into a chip; `"all"` folds every open card. */
  fold(id: number | "all", nowMs: number): void;
  /**
   * Opens a chip again, as the newest card, for the time of a read; the oldest open card
   * folds when no place is free. `"all"` opens as many chips as there are free places, the
   * weightiest first.
   */
  open(id: number | "all", nowMs: number): void;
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
  /** The player changed how a subject comes: what stands on the screen follows at once. */
  settle(nowMs: number): void;
  /** The place of a line, or null. */
  placeOf(id: number): HeraldPlace | null;
  markRead(): void;
  sample(): HeraldSample;
  snapshot(): HeraldSnapshot;
  /** Takes the log of a save. Anything that is not a snapshot is ignored. */
  restore(saved: unknown, nowMs: number): void;
}

/** How long a card stays open by itself. */
const openMs = (tunables: HeraldTunables, line: Line): number =>
  (line.pressing === true ? tunables.pressingSeconds : line.severity === "warning" ? tunables.warningSeconds : line.severity === "notice" ? tunables.noticeSeconds : tunables.infoSeconds) * 1000;

/** How long a chip stays on the screen. A state that lasts is told for as long as it lasts (`recount` ends it). */
const chipMs = (tunables: HeraldTunables, line: Line): number =>
  line.standing
    ? Number.POSITIVE_INFINITY
    : (line.severity === "warning" ? tunables.warningChipSeconds : line.severity === "notice" ? tunables.noticeChipSeconds : tunables.infoChipSeconds) * 1000;

/** What a line weighs when a place has to be made: 0 for news up to 3 for a warning that cannot wait. */
const weight = (line: Line): number => (line.pressing === true ? 3 : line.severity === "warning" ? 2 : line.severity === "notice" ? 1 : 0);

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
  ...(line.noteKey === undefined ? {} : { noteKey: line.noteKey }),
  hasPlace: line.place !== null,
  year: line.year,
  monthKey: line.monthKey,
  day: line.day,
  news: line.news ?? 0,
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
  const { id, topic, severity, textKey, textParams, manyKey, adviceKey, adviceParams, noteKey, place, count, standing, year, monthKey, day } = raw;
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
  };
}

export function createHerald(overrides: Partial<HeraldTunables> = {}, subjects: HeraldSubjects = { subjectOf: (topic) => topic, shows: () => "card" }): Herald {
  const tunables: HeraldTunables = { ...HERALD_TUNABLES, ...overrides };
  /** Newest last. */
  let log: Line[] = [];
  /** What is on the screen, open and folded, one card for a subject. The one opened or folded last is last. */
  let cards: Card[] = [];
  /** Lines that wait for their subject's rest to end or for a free place, oldest first. */
  let waiting: Waiting[] = [];
  /** Until when a subject rests, and the weight of what was put away. */
  const rests = new Map<string, { readonly untilMs: number; readonly weight: number }>();
  /** When the state of a topic that stood on the screen was over. */
  const overAt = new Map<string, number>();
  /** Warnings whose news the player has not had open. */
  let unread: Line[] = [];
  let nextId = 1;
  let nextNews = 1;

  const subjectOf = (line: Line): string => subjects.subjectOf(line.topic);
  const linesOf = (card: Card): Line[] => card.entries.map((entry) => entry.line);
  /** The lines of a card as the player turns through them: the weightiest first, of one weight the newest. */
  const inOrder = (card: Card): Line[] => linesOf(card).sort((a, b) => weight(b) - weight(a) || (b.news ?? 0) - (a.news ?? 0));
  const heaviest = (card: Card): number => Math.max(...linesOf(card).map(weight));
  const cardOf = (id: number): Card | undefined => cards.find((card) => card.entries.some((entry) => entry.line.id === id));

  /** Adds a line at the end of the log; the oldest line that is neither shown nor waiting makes room. */
  const write = (line: Line): void => {
    log.push(line);
    if (log.length <= tunables.logSize) return;
    const kept = new Set<Line>([...cards.flatMap(linesOf), ...waiting.map((held) => held.line)]);
    const oldest = log.findIndex((other) => !kept.has(other));
    for (const gone of log.splice(oldest < 0 ? 0 : oldest, 1)) read(gone);
  };
  /** The newest lines, newest first: `logShown` messages of the town, and what the voice said between them. */
  const newest = (): Line[] => {
    const lines: Line[] = [];
    let messages = 0;
    for (const line of [...log].reverse()) {
      if (!line.topic.startsWith(SAID)) messages++;
      if (messages > tunables.logShown) break;
      lines.push(line);
    }
    return lines;
  };

  const opened = (): Card[] => cards.filter((card) => !card.folded);
  const chips = (): Card[] => cards.filter((card) => card.folded);
  const toEnd = (card: Card): void => {
    cards = [...cards.filter((other) => other !== card), card];
  };
  const read = (line: Line): void => {
    unread = unread.filter((other) => other !== line);
  };
  const notRead = (line: Line): void => {
    if (line.severity === "warning" && !unread.includes(line)) unread.push(line);
  };

  /** Puts lines of one subject on the screen as an open card: they have been before the player, so they are read. */
  const show = (subject: string, lines: readonly Line[], nowMs: number): Card => {
    const until = nowMs + Math.max(...lines.map((line) => openMs(tunables, line)));
    const card: Card = {
      subject, entries: lines.map((line) => ({ line, goneMs: Number.POSITIVE_INFINITY })), folded: false,
      untilMs: until, lastMs: Math.max(until, nowMs + tunables.longestCardSeconds * 1000), fresh: false, byHand: false, asked: false,
    };
    cards.push(card);
    lines.forEach(read);
    return card;
  };

  const fold = (card: Card, nowMs: number, byHand: boolean): void => {
    card.folded = true;
    card.fresh = false;
    card.byHand = byHand;
    card.asked = false;
    for (const entry of card.entries) entry.goneMs = nowMs + chipMs(tunables, entry.line);
    toEnd(card);
  };

  /** Opens a chip again for the time of a read (the player asked), or for its own time (news that cannot wait). */
  const unfold = (card: Card, nowMs: number, forMs: number): void => {
    card.folded = false;
    card.fresh = false;
    card.byHand = false;
    card.untilMs = nowMs + forMs;
    card.lastMs = card.untilMs;
    toEnd(card);
    linesOf(card).forEach(read);
  };

  /** Takes a card from the screen; its subject rests. */
  const takeAway = (card: Card, nowMs: number): void => {
    cards = cards.filter((other) => other !== card);
    rests.set(card.subject, { untilMs: nowMs + Math.max(...linesOf(card).map((line) => cooldownMs(tunables, line.severity))), weight: heaviest(card) });
  };
  const restsFor = (line: Line, nowMs: number): boolean => {
    const rest = rests.get(subjectOf(line));
    return rest !== undefined && rest.untilMs > nowMs && weight(line) <= rest.weight;
  };

  /** Keeps the lines a test passes; a card that has none left goes, and its subject does not rest. True when something went. */
  const keepLines = (stays: (line: Line) => boolean): boolean => {
    let changed = false;
    for (const card of cards) {
      const kept = card.entries.filter((entry) => stays(entry.line));
      changed ||= kept.length !== card.entries.length;
      card.entries = kept;
    }
    cards = cards.filter((card) => card.entries.length > 0);
    const held = waiting.length;
    waiting = waiting.filter(({ line }) => stays(line));
    return changed || waiting.length !== held;
  };

  /** Makes room among the open cards for lines of this weight, by folding one that can wait. False when none can. */
  const makeRoom = (heavy: number, nowMs: number): boolean => {
    if (opened().length < tunables.maxCards) return true;
    const weaker = heavy >= 2 ? opened().find((card) => heaviest(card) < 2) : undefined;
    const patient = weaker ?? (heavy >= 3 ? opened().find((card) => heaviest(card) < 3) : undefined);
    if (patient === undefined) return false;
    fold(patient, nowMs, false);
    return true;
  };

  /** Shows what waits for a subject if a place is free, or one can be made for a warning. */
  const place = (lines: readonly Line[], nowMs: number): boolean => {
    const [first] = lines;
    if (first === undefined || !makeRoom(Math.max(...lines.map(weight)), nowMs)) return false;
    show(subjectOf(first), lines, nowMs);
    return true;
  };

  /** One chip too many: the oldest chip of the least weight leaves the screen. */
  const trimChips = (nowMs: number): boolean => {
    let changed = false;
    for (let folded = chips(); folded.length > tunables.maxChips; folded = chips()) {
      const least = folded.reduce((least, card) => (heaviest(card) < heaviest(least) ? card : least));
      takeAway(least, nowMs);
      changed = true;
    }
    return changed;
  };

  const merge = (line: Line, message: HeraldMessage, day: GameDay): void => {
    line.standing = message.standing !== undefined;
    line.count = message.standing === undefined ? line.count + 1 : Math.max(1, message.standing);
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

  const advance = (nowMs: number): boolean => {
    let changed = false;
    for (const card of [...cards]) {
      if (!card.folded) {
        if (nowMs < card.untilMs) continue;
        // Counted from the moment it was due, not from this look: a page that drew no frame for a while owes no card extra time.
        fold(card, card.untilMs, false);
        changed = true;
        continue;
      }
      const left = card.entries.filter((entry) => nowMs < entry.goneMs);
      if (left.length === card.entries.length) continue;
      changed = true;
      if (left.length === 0) takeAway(card, Math.max(...card.entries.map((entry) => entry.goneMs)));
      else card.entries = left;
    }
    waiting = waiting.filter(({ line, untilMs }) => line.standing || nowMs < untilMs);
    // What waits goes by subject, the weightiest first, and of one weight the one that waits longest.
    const ready = waiting.map((held) => held.line).filter((line) => !restsFor(line, nowMs)).sort((a, b) => weight(b) - weight(a));
    for (const line of ready) {
      if (!waiting.some((held) => held.line === line)) continue; // shown with another of its subject
      const together = waiting.map((held) => held.line).filter((other) => subjectOf(other) === subjectOf(line));
      if (!place(together, nowMs)) continue;
      waiting = waiting.filter((held) => !together.includes(held.line));
      changed = true;
    }
    return trimChips(nowMs) || changed;
  };

  /** A line has joined the card of its subject, as a new one or by a repeat. */
  const joined = (card: Card, line: Line, isNew: boolean, heavierThan: number, shows: SubjectShows, nowMs: number): void => {
    if (!card.folded) {
      card.untilMs = Math.min(card.lastMs, Math.max(card.untilMs, nowMs + openMs(tunables, line)));
      return;
    }
    const opens = line.pressing === true || (weight(line) >= 2 && ((isNew && subjects.danger?.(card.subject) !== false) || weight(line) > heavierThan));
    // What was folded by hand stays folded, unless something heavier than all that was folded came.
    if (opens && (!card.byHand || weight(line) > heavierThan) && shows === "card" && makeRoom(weight(line), nowMs)) {
      unfold(card, nowMs, openMs(tunables, line));
      return;
    }
    card.fresh = true;
    for (const entry of card.entries) if (entry.line === line) entry.goneMs = nowMs + chipMs(tunables, line);
    notRead(line);
  };

  return {
    post(message, nowMs, day) {
      advance(nowMs);
      const subject = subjects.subjectOf(message.topic);
      const shows = subjects.shows(subject);
      /** Whether the message may join a line: always for a state, for happenings within one game month. */
      const joins = (line: Line): boolean => line.topic === message.topic && (message.standing !== undefined || (line.year === day.year && line.monthKey === day.monthKey));
      const card = cards.find((shown) => shown.subject === subject);
      const known = card?.entries.find((entry) => joins(entry.line))?.line;
      if (card !== undefined && known !== undefined) {
        // Its own repeat opens it again only when it cannot wait, or has become a warning.
        const before = heaviest(card);
        merge(known, message, day);
        joined(card, known, false, before, shows, nowMs);
        return;
      }
      const held = waiting.find(({ line }) => joins(line));
      if (held !== undefined) {
        merge(held.line, message, day);
        held.untilMs = nowMs + tunables.waitSeconds * 1000;
        return;
      }
      // A subject that is only logged: a repeat within the month joins its line there too, or the log would hold nothing else.
      const written = shows === "log" ? [...log].reverse().find((line) => joins(line) && line.year === day.year && line.monthKey === day.monthKey) : undefined;
      if (written !== undefined) {
        merge(written, message, day);
        notRead(written);
        return;
      }
      // The line of an earlier month stays in the log as it is and leaves the screen: the
      // new month's line takes its place, so that there are never two lines of one topic.
      const before = card === undefined ? 0 : heaviest(card);
      if (card !== undefined) card.entries = card.entries.filter((entry) => entry.line.topic !== message.topic);
      waiting = waiting.filter(({ line }) => line.topic !== message.topic);
      const line: Line = {
        id: nextId++, topic: message.topic, severity: message.severity, textKey: message.textKey, textParams: message.textParams ?? null,
        manyKey: message.manyKey ?? null, adviceKey: message.adviceKey ?? null, adviceParams: message.adviceParams ?? null,
        place: message.place ?? null, count: Math.max(1, message.standing ?? 1), standing: message.standing !== undefined,
        year: day.year, monthKey: day.monthKey, day: day.day, news: nextNews++,
        ...(message.noteKey === undefined ? {} : { noteKey: message.noteKey }),
        ...(message.pressing === true ? { pressing: true } : {}),
      };
      if (card !== undefined && card.entries.length > 0) {
        card.entries.push({ line, goneMs: Number.POSITIVE_INFINITY });
        write(line);
        joined(card, line, true, before, shows, nowMs);
        return;
      }
      if (card !== undefined) cards = cards.filter((other) => other !== card);
      write(line);
      if (shows === "log") {
        notRead(line);
        return;
      }
      // The state is back before the player had time to forget it: no second card for a notice.
      const back = line.standing && weight(line) < 2 && nowMs - (overAt.get(line.topic) ?? Number.NEGATIVE_INFINITY) < tunables.returnSeconds * 1000;
      if (shows === "chip" || back) {
        const quiet = show(subject, [line], nowMs);
        fold(quiet, nowMs, false);
        quiet.fresh = true;
        notRead(line);
      } else if (restsFor(line, nowMs) || !place([...waiting.map(({ line: other }) => other).filter((other) => subjectOf(other) === subject), line], nowMs)) {
        waiting.push({ line, untilMs: nowMs + tunables.waitSeconds * 1000 });
        notRead(line);
      } else {
        waiting = waiting.filter(({ line: other }) => subjectOf(other) !== subject);
      }
      trimChips(nowMs);
    },
    note(voiceLine, textKey, day) {
      write({
        id: nextId++, topic: `${SAID}${voiceLine}`, severity: "info", textKey, textParams: null, manyKey: null, adviceKey: null, adviceParams: null,
        place: null, count: 1, standing: false, year: day.year, monthKey: day.monthKey, day: day.day, news: nextNews++,
      });
    },
    advance,
    dismiss(id, nowMs) {
      const card = cardOf(id);
      if (card !== undefined) {
        takeAway(card, nowMs);
        linesOf(card).forEach(read);
      }
      advance(nowMs);
    },
    fold(id, nowMs) {
      for (const card of id === "all" ? opened() : [cardOf(id)]) {
        if (card?.folded === false) fold(card, nowMs, true);
      }
      advance(nowMs);
    },
    open(id, nowMs) {
      const readMs = tunables.readSeconds * 1000;
      if (id === "all") {
        // The weightiest first, and of one weight the one folded last; they keep their order on the screen.
        const folded = chips();
        const byWeight = [...folded].sort((a, b) => heaviest(b) - heaviest(a) || folded.indexOf(b) - folded.indexOf(a));
        const chosen = byWeight.slice(0, Math.max(0, tunables.maxCards - opened().length));
        for (const card of folded) {
          if (chosen.includes(card)) unfold(card, nowMs, readMs);
        }
      } else {
        const card = cardOf(id);
        if (card === undefined) return;
        // The player asked for this one: the oldest open card gives it its place, whatever it weighs.
        const others = opened().filter((other) => other !== card);
        const oldest = others[0];
        if (oldest !== undefined && others.length >= tunables.maxCards) fold(oldest, nowMs, false);
        unfold(card, nowMs, readMs);
        card.asked = true;
      }
      advance(nowMs);
    },
    retract(topic, nowMs) {
      const about = (line: Line): boolean => line.topic === topic || line.topic.startsWith(`${topic}.`);
      const changed = keepLines((line) => !about(line));
      // A trouble that is over is not counted as unread any more; its line is in the log.
      unread = unread.filter((line) => !about(line));
      return advance(nowMs) || changed;
    },
    recount(states, nowMs) {
      let changed = false;
      const stays = (line: Line): boolean => {
        if (!line.standing) return true;
        const state = states.find((found) => found.topic === line.topic);
        if (state === undefined || state.count <= 0) {
          if (cardOf(line.id) !== undefined) overAt.set(line.topic, nowMs);
          read(line);
          return false;
        }
        if (line.count !== state.count) {
          line.count = state.count;
          changed = true;
        }
        if (state.place !== undefined) line.place = state.place;
        return true;
      };
      if (keepLines(stays)) changed = true;
      // A state that was only logged and is over is not counted as unread either.
      const before = unread.length;
      for (const line of [...unread]) stays(line);
      return advance(nowMs) || changed || unread.length !== before;
    },
    settle(nowMs) {
      for (const card of [...cards]) {
        const shows = subjects.shows(card.subject);
        if (shows === "log") cards = cards.filter((other) => other !== card);
        else if (shows === "chip" && !card.folded) fold(card, nowMs, false);
      }
      waiting = waiting.filter(({ line }) => subjects.shows(subjectOf(line)) === "card");
      advance(nowMs);
    },
    placeOf: (id) => log.find((line) => line.id === id)?.place ?? null,
    markRead() {
      unread = [];
      for (const card of cards) card.fresh = false;
    },
    sample: () => {
      const cardOut = (card: Card, more: Partial<HeraldLine>): HeraldLine => {
        const [first, ...others] = inOrder(card);
        return { ...lineOut(first as Line), subject: card.subject, ...(others.length === 0 ? {} : { others: others.map(lineOut) }), ...more };
      };
      return {
        // The one opened last is last; which stands on top is the interface's to say (heraldChips.ts).
        cards: opened().map((card) => {
          const pressing = linesOf(card).some((line) => line.pressing === true);
          return cardOut(card, { ...(pressing || card.asked ? { holds: true } : {}), ...(pressing ? { pressing: true } : {}), ...(card.asked ? { asked: true } : {}) });
        }),
        chips: chips().map((card) => cardOut(card, card.fresh ? { fresh: true } : {})),
        log: newest().map((line) => ({ ...lineOut(line), subject: subjectOf(line), ...(unread.includes(line) ? { unread: true } : {}), ...(subjects.shows(subjectOf(line)) === "log" ? { quiet: true } : {}) })),
        unread: unread.length,
      };
    },
    snapshot: () => {
      const kept = cards.flatMap((card) => card.entries.filter((entry) => entry.line.severity === "warning").map((entry) => ({ id: entry.line.id, folded: card.folded })));
      const plain = (line: Line): Line => {
        const copy = { ...line };
        delete copy.news;
        return copy;
      };
      return {
        version: 1,
        nextId,
        log: log.map(plain),
        shown: kept.map((line) => line.id),
        folded: kept.filter((line) => line.folded).map((line) => line.id),
        unread: unread.length,
        unreadIds: unread.map((line) => line.id),
      };
    },
    restore(saved, nowMs) {
      if (typeof saved !== "object" || saved === null) return;
      const raw = saved as Record<string, unknown>;
      if (raw["version"] !== 1 || !Array.isArray(raw["log"])) return;
      const lines = (raw["log"] as unknown[]).map(lineFrom);
      if (lines.some((line) => line === null)) return;
      log = (lines as Line[]).slice(-tunables.logSize);
      for (const line of log) line.news = nextNews++;
      waiting = [];
      rests.clear();
      overAt.clear();
      const ids = (value: unknown): Set<unknown> => new Set(Array.isArray(value) ? (value as unknown[]) : []);
      const shown = ids(raw["shown"]);
      const folded = ids(raw["folded"]);
      const notReadIds = ids(raw["unreadIds"]);
      cards = [];
      unread = log.filter((line) => line.severity === "warning" && notReadIds.has(line.id));
      const wasUnread = [...unread];
      const bySubject = new Map<string, Line[]>();
      for (const line of log) {
        const subject = subjectOf(line);
        if (line.severity !== "warning" || !shown.has(line.id) || subjects.shows(subject) === "log") continue;
        bySubject.set(subject, [...(bySubject.get(subject) ?? []), line]);
      }
      for (const [subject, together] of bySubject) {
        // A warning that was open comes back open, for a warning's time; a subject that was
        // folded, or finds no place, comes back as a chip. Neither changes what is not read.
        const card = show(subject, together, nowMs);
        const wasFolded = together.every((line) => folded.has(line.id));
        if (wasFolded || subjects.shows(subject) === "chip" || opened().length > tunables.maxCards) fold(card, nowMs, wasFolded);
      }
      wasUnread.forEach(notRead);
      trimChips(nowMs);
      const highest = log.reduce((most, line) => Math.max(most, line.id), 0);
      const savedNext = raw["nextId"];
      nextId = Math.max(highest + 1, typeof savedNext === "number" && Number.isInteger(savedNext) ? savedNext : 1);
    },
  };
}
