// Guidance: what the game tells a player without being asked (PRD 9.4, 7.9, 7.15).
//
//  - the Herald: message cards and their log (FR-UI-13, FR-UI-15);
//  - the guide: one line on what to do next in mission 1, with the steps the town has done;
//  - the mission letter of the Council (FR-MISS-02);
//  - the herald's letter to a town that is about to be lost (D_town_lost);
//  - the Council's question of the year: its letter and its small tile (D_council_question);
//  - the guests from far lands, their window and their small plate (D_far_guests; guests.ts);
//  - the caravan that visits the town, its shop and its small plate (D_visiting_caravan; shop.ts);
//  - the name of the valley's entry under the pointer;
//  - what a sign over a building says, at the sign and in the inspector;
//  - what a house needs, for the inspector (FR-HOUS-05, FR-HOUS-06).
//
// It has its own port beside `UiBridge`, built the same way: the shell pushes samples of
// numbers and text keys a few times a second, the interface calls back with what the player
// asked for. Nothing here knows the simulation. Every field is plain data.

import { batch, computed, effect, signal } from "@preact/signals";
import type { SignKind, TextKey } from "@rc/content";
import type { QuestionKind } from "@rc/sim-core";

import type { BuildCategoryId } from "./bridge";
import { isNew, newestNews, type NotedNews } from "./oneLine";
import { applyGuests, guests, type GuestsSample } from "./guests";
import { applyVisitors, connectDealQuoter, visitors, type DealQuoter, type VisitorsSample } from "./shop";
import { selection } from "./store";
import type { TextParams } from "./text/format";
import type { CouncilPage } from "./town";
import { windowClass } from "./windowClass";

/** PRD 9.4, as changed by D_hands_free_and_folding_notices: every card folds by itself; the weightier it is, the longer it stays open. */
export type HeraldSeverity = "info" | "notice" | "warning";

/** One message of the Herald: a card, a line of the log, or both. Repeats are merged into it. */
export interface HeraldLine {
  readonly id: number;
  /** Messages of one topic merge. */
  readonly topic: string;
  /** What the topic belongs to (data/messages.json): the lines of one subject share a card. Absent: the topic itself. */
  readonly subject?: string;
  /** For a card or a chip: the other lines on it, the weightiest first; this line is the first of all. Absent means none. */
  readonly others?: readonly HeraldLine[];
  readonly severity: HeraldSeverity;
  /** What happened, said for one happening. */
  readonly textKey: TextKey;
  readonly textParams?: TextParams;
  /** The countable form for several merged happenings (`{count}` is filled in), or null: the count is then shown beside the sentence. */
  readonly manyKey: TextKey | null;
  /** How many happenings this line stands for; for a standing line, how many things are in that state now. */
  readonly count: number;
  /** True for a line about a state that lasts (a building without a road), false for one about happenings. */
  readonly standing?: boolean;
  /** Why it happened and what would help, or null. */
  readonly adviceKey: TextKey | null;
  readonly adviceParams?: TextParams;
  /** The first time a sign over a building goes with the message: what that sign is. */
  readonly noteKey?: TextKey;
  /** True when "show me" can lead to a place on the map. */
  readonly hasPlace: boolean;
  /** The game date of the newest happening: year (1 is the first), month name, day of the month (1 is the first). */
  readonly year: number;
  readonly monthKey: TextKey;
  readonly day: number;
  /** Goes up whenever a message makes or joins the line: news is told once, a card opened again is not news. */
  readonly news?: number;
  /** For a chip: a message joined the line since it was last open. */
  readonly fresh?: boolean;
  /** For an open card: it cannot wait (a building burns), or the player opened it. Where not every card has room, it keeps its place before newer ones. */
  readonly holds?: boolean;
  /** For an open card: it cannot wait (a building burns, the town is starving). */
  readonly pressing?: boolean;
  /** For an open card: the player opened it. */
  readonly asked?: boolean;
  /** For a line of the log: a warning whose news the player has not had open, also from before the town was loaded. */
  readonly unread?: boolean;
  /** For a line of the log: its subject is only logged, as the player set it. It is no news on the bell of a tall window unless it is a warning. */
  readonly quiet?: boolean;
  /** For a line of the log: words the voice said. It is no message of the town and is never a card. */
  readonly said?: boolean;
}

export interface HeraldSample {
  /** Open cards, oldest first. */
  readonly cards: readonly HeraldLine[];
  /** Folded cards: chips at the edge, the one folded last at the end. Absent means none. */
  readonly chips?: readonly HeraldLine[];
  /** The log, newest first. */
  readonly log: readonly HeraldLine[];
  /** Warnings whose news the player has not had open: lines, not repeats. Opening the card or the log reads them. */
  readonly unread: number;
}

export interface GuideStep {
  readonly id: string;
  /** A few words for the list of steps. */
  readonly nameKey: TextKey;
  readonly done: boolean;
}

export interface GuideSample {
  readonly steps: readonly GuideStep[];
  /** The step the line is about, or null when every step is done. */
  readonly current: string | null;
  /** The line: what to do next and why. */
  readonly lineKey: TextKey;
  readonly lineParams?: TextParams;
  /** A second, smaller line for a first-time player (how to move the view), or absent. */
  readonly hintKey?: TextKey;
  /** The dock category that holds what the line asks for, or null. */
  readonly category: BuildCategoryId | null;
  /** The page of the town's sheet where the line is acted upon: the button beside it then opens that page. */
  readonly page?: CouncilPage;
  /** True when the player has put the guide away. */
  readonly dismissed: boolean;
}

export interface LetterGoal {
  readonly labelKey: TextKey;
  readonly labelParams?: TextParams;
  readonly target: number;
}

export interface LetterSample {
  readonly open: boolean;
  readonly titleKey: TextKey;
  readonly townKey: TextKey;
  readonly bodyKey: TextKey;
  readonly bodyParams?: TextParams;
  readonly goals: readonly LetterGoal[];
}

/** One thing a town in trouble lacks now. */
export interface TownLackLine {
  readonly id: string;
  readonly textKey: TextKey;
  readonly textParams?: TextParams;
  /** True when "show me" can lead to a place on the map. */
  readonly hasPlace: boolean;
}

/** The herald's letter at the two last stages before a town is lost: the clock stands while it is open. */
export interface TownLetterSample {
  readonly stage: "few" | "lastMonth";
  readonly titleKey: TextKey;
  readonly bodyKey: TextKey;
  readonly bodyParams: TextParams;
  /** What is missing now, counted anew with every sample; when nothing is, one line that says so. */
  readonly lacks: readonly TownLackLine[];
}

/** The Council's question of the year (D_council_question), while the Council waits for the answer and while it runs. */
export interface QuestionSample {
  /** False: the Council waits for the answer. True: it was taken on. */
  readonly taken: boolean;
  /** The letter lies open: only before the answer. The clock stands while it does. */
  readonly open: boolean;
  readonly kind: QuestionKind;
  /** The picture of the good asked for, or null: the tile then shows the kind's sign. */
  readonly picture: string | null;
  readonly bodyKey: TextKey;
  /** What is counted, as a name. */
  readonly whatKey: TextKey;
  readonly whatParams?: TextParams;
  /** What the town has of it now, and what is asked for. */
  readonly current: number;
  readonly target: number;
  /** For grain: percent of the residents with food at home, and the least that counts; else null. */
  readonly fed: { readonly percent: number; readonly needed: number } | null;
  /** Everything asked for is there now. */
  readonly holds: boolean;
  /** By when, as a sentence, and the month it names. */
  readonly whenKey: TextKey;
  readonly monthKey: TextKey;
  readonly daysLeft: number;
  readonly daysToAnswer: number;
  readonly rings: number;
}

/** A name shown at the pointer while it rests on a landmark of the map or on a townsperson. */
export interface PlaceLabelSample {
  /** Screen point in CSS pixels. */
  readonly x: number;
  readonly y: number;
  readonly nameKey: TextKey;
  readonly nameParams?: TextParams;
  readonly noteKey: TextKey | null;
}

/** A sentence with its numbers. */
export interface SignLine {
  readonly key: TextKey;
  readonly params?: TextParams;
}

/** What one sign over a building says: what is wrong there, and what helps. */
export interface SignNote {
  readonly kind: SignKind;
  readonly wrong: SignLine;
  readonly help: readonly SignLine[];
}

/** The label at a sign over a building. */
export interface SignLabelSample {
  readonly building: number;
  readonly nameKey: TextKey;
  readonly notes: readonly SignNote[];
  /** A finger asked for it: it stays, and has buttons. */
  readonly pinned: boolean;
  /** The sign on the screen, in CSS pixels: the tip of its pointer, its upper edge, half its width. */
  readonly x: number;
  readonly y: number;
  readonly top: number;
  readonly half: number;
}

export interface GuidanceSample {
  readonly herald: HeraldSample;
  /** Null when this mission has no guide. */
  readonly guide: GuideSample | null;
  /** Null when this mission has no letter. */
  readonly letter: LetterSample | null;
  /** The letter about a town that is about to be lost, or nothing while there is none to read. */
  readonly townLetter?: TownLetterSample | null;
  /** The Council's question, or nothing while none is open. */
  readonly question?: QuestionSample | null;
  /** The caravan that is in the town, or nothing. */
  readonly visitors?: VisitorsSample | null;
  /** The guests from a far land who are in the town, or nothing (guests.ts). */
  readonly guests?: GuestsSample | null;
  readonly placeLabel: PlaceLabelSample | null;
  /** The label at a sign over a building; absent or null for none. */
  readonly signLabel?: SignLabelSample | null;
}

/** One need of a house in the words of the inspector. */
export interface HouseNeedLine {
  readonly id: string;
  readonly labelKey: TextKey;
  readonly met: boolean;
  /** What the house has of it, in words, or null. */
  readonly stateKey: TextKey | null;
  readonly stateParams?: TextParams;
  /** What would meet the need, or null when it is met or nothing can be built for it. */
  readonly fixKey: TextKey | null;
  readonly fixParams?: TextParams;
}

/** The inspector's answer to "what does this house need, and why would its people leave". */
export interface HouseNeedsSample {
  /** One sentence: the verdict. */
  readonly verdictKey: TextKey;
  readonly verdictParams?: TextParams;
  /** "fine": nothing threatens the house. "warning": something fails and time runs. "empty": nobody lives here. */
  readonly state: "fine" | "warning" | "empty";
  /** Since when the failing state has lasted, as a sentence, or null. */
  readonly sinceKey: TextKey | null;
  readonly sinceParams?: TextParams;
  /** The needs that decide whether people stay: water and food. */
  readonly lines: readonly HouseNeedLine[];
}

/** The shell's side of guidance. */
export interface GuidanceBridge {
  /** Registers the receiver of samples and sends it the current one at once. Returns "stop". */
  subscribe(listener: (sample: GuidanceSample) => void): () => void;
  /** What the house with this building id needs now, or null when it is no house. */
  houseNeeds(buildingId: number): HouseNeedsSample | null;
  /** What the signs over a building say now; empty when it has none. */
  signNotes?(buildingId: number): readonly SignNote[];
  /** The label at a sign was asked for more: the building's panel opens. */
  openSign?(): void;
  /** "Show me" of a Herald line: moves the view to its place and selects what stands there. */
  showLine(id: number): void;
  dismissCard(id: number): void;
  /** Folds an open card into its chip, or opens a chip again; `"all"` for every card (as many as have a place, when opening). */
  setCardFolded(id: number | "all", folded: boolean): void;
  /** The log was opened: its warnings count as read. */
  markLogRead(): void;
  setGuideDismissed(dismissed: boolean): void;
  setLetterOpen(open: boolean): void;
  /** Opens the letter with the Council's question, or puts it aside unanswered. */
  setQuestionOpen?(open: boolean): void;
  /** Opens the caravan's shop, or puts it away with nothing traded. */
  setShopOpen?(open: boolean): void;
  /** Opens the window of the guests from a far land, or closes it. */
  setGuestsOpen?(open: boolean): void;
  /** What a deal with the caravan comes to: the core's own rule, a pure function. Without it the shop does not open. */
  readonly quoteDeal?: DealQuoter;
  /** The letter about the town was read: it goes, and the clock runs on if the letter had stopped it. */
  closeTownLetter(): void;
  /** "Show me" of one of its lines: the letter goes, the view moves there, and the clock keeps standing so that the player can build. */
  showTownLack(id: string): void;
}

const EMPTY_HERALD: HeraldSample = { cards: [], log: [], unread: 0 };

export const herald = signal<HeraldSample>(EMPTY_HERALD);
export const guide = signal<GuideSample | null>(null);
export const letter = signal<LetterSample | null>(null);
export const townLetter = signal<TownLetterSample | null>(null);
export const question = signal<QuestionSample | null>(null);
/** Pure interface state: whether the words of a question that was taken on are open at its tile. */
export const questionWords = signal(false);
export const placeLabel = signal<PlaceLabelSample | null>(null);
/** What the selected house needs; null when no house is selected. Asked again with every sample. */
export const houseNeeds = signal<HouseNeedsSample | null>(null);
export const signLabel = signal<SignLabelSample | null>(null);
/** What the signs over the selected building say. Asked again with every sample. */
export const signNotes = signal<readonly SignNote[]>([]);
/** Pure interface state: whether the Herald log is open. */
export const logOpen = signal(false);

/**
 * What the player has taken note of, for the bell of a tall window, where most news is never a
 * card (D_upright_one_line). Interface state: a loaded town starts with its log taken note of,
 * apart from the warnings the shell says were not read.
 */
const NOTHING_NOTED: NotedNews = { upTo: 0, lines: new Map() };
const noted = signal<NotedNews>(NOTHING_NOTED);
/** The lines of the log that are news to the player: the number on the bell of a tall window. */
export const newLines = computed<readonly HeraldLine[]>(() => herald.value.log.filter((line) => isNew(line, noted.value)));
/** The ids of the lines that were news when the log was opened, or came while it is open. */
export const logNews = signal<ReadonlySet<number>>(new Set());

/** The player has had this line before them in full, or put it away. */
export function noteHeraldLine(line: HeraldLine): void {
  const now = line.news ?? 0;
  if (noted.value.lines.get(line.id) !== now) noted.value = { ...noted.value, lines: new Map(noted.value.lines).set(line.id, now) };
}

/** The whole log is before the player: what was news in it is marked there, and counted no more. */
function noteLog(fresh: boolean): void {
  const news = newLines.value.map((line) => line.id);
  if (fresh || news.length > 0) logNews.value = new Set(fresh ? news : [...logNews.value, ...news]);
  const log = herald.value.log;
  if (fresh || news.length > 0) noted.value = { upTo: Math.max(noted.value.upTo, newestNews(log)), lines: new Map(log.map((line) => [line.id, line.news ?? 0])) };
}

/** Outside a tall window news stands as cards and chips: it has been before the player when the window is turned upright. */
function keepNoted(): void {
  if (windowClass.peek() !== "tall") {
    const upTo = newestNews(herald.value.log);
    if (upTo > noted.value.upTo) noted.value = { ...noted.value, upTo };
  }
  if (logOpen.value) noteLog(false);
}

const same = (a: unknown, b: unknown): boolean => a === b || JSON.stringify(a) === JSON.stringify(b);

let port: GuidanceBridge | null = null;
let stop: (() => void) | null = null;

/** Asks the shell about the selected building again: what a house needs, and what the signs over it say. */
export function refreshHouseNeeds(): void {
  const selected = selection.value;
  const next = selected?.kind === "building" ? (port?.houseNeeds(selected.id) ?? null) : null;
  if (!same(houseNeeds.value, next)) houseNeeds.value = next;
  const notes = selected?.kind === "building" ? (port?.signNotes?.(selected.id) ?? []) : [];
  if (!same(signNotes.value, notes)) signNotes.value = notes;
}

export function applyGuidance(sample: GuidanceSample): void {
  batch(() => {
    refreshHouseNeeds();
    if (!same(herald.value, sample.herald)) {
      herald.value = sample.herald;
      keepNoted();
    }
    if (!same(guide.value, sample.guide)) guide.value = sample.guide;
    if (!same(letter.value, sample.letter)) letter.value = sample.letter;
    const about = sample.townLetter ?? null;
    if (!same(townLetter.value, about)) townLetter.value = about;
    const asked = sample.question ?? null;
    if (!same(question.value, asked)) question.value = asked;
    if (asked?.taken !== true) questionWords.value = false;
    applyVisitors(sample.visitors ?? null);
    applyGuests(sample.guests ?? null);
    if (!same(placeLabel.value, sample.placeLabel)) placeLabel.value = sample.placeLabel;
    const label = sample.signLabel ?? null;
    if (!same(signLabel.value, label)) signLabel.value = label;
  });
}

/** Joins the interface to the shell's guidance, or with null takes it away and clears every panel. */
export function connectGuidance(next: GuidanceBridge | null): void {
  stop?.();
  stop = null;
  port = next;
  connectDealQuoter(next?.quoteDeal ?? null);
  if (next === null) {
    batch(() => {
      herald.value = EMPTY_HERALD;
      guide.value = null;
      letter.value = null;
      townLetter.value = null;
      question.value = null;
      questionWords.value = false;
      applyVisitors(null);
      applyGuests(null);
      placeLabel.value = null;
      signLabel.value = null;
      signNotes.value = [];
      houseNeeds.value = null;
      logOpen.value = false;
      noted.value = NOTHING_NOTED;
      logNews.value = new Set();
    });
    return;
  }
  // The first sample is what the town was loaded with, and no news.
  let first = true;
  const stopSamples = next.subscribe((sample) => {
    if (first) noted.value = { upTo: newestNews(sample.herald.log), lines: new Map() };
    first = false;
    applyGuidance(sample);
  });
  // A newly selected house is asked about at once, not at the next sample.
  const stopSelection = effect(() => {
    void selection.value;
    refreshHouseNeeds();
  });
  stop = () => {
    stopSamples();
    stopSelection();
  };
}

export function showHeraldLine(id: number): void {
  port?.showLine(id);
}

export function setQuestionOpen(open: boolean): void {
  port?.setQuestionOpen?.(open);
}

export function setShopOpen(open: boolean): void {
  port?.setShopOpen?.(open);
}

export function setGuestsOpen(open: boolean): void {
  port?.setGuestsOpen?.(open);
}

/** A press on the question's tile: its letter while an answer is waited for, its words after that. */
export function pressQuestion(): void {
  if (question.value?.taken === true) questionWords.value = !questionWords.value;
  else setQuestionOpen(true);
}

export function closeTownLetter(): void {
  port?.closeTownLetter();
}

export function showTownLack(id: string): void {
  port?.showTownLack(id);
}

export function openSign(): void {
  port?.openSign?.();
}

export function dismissHeraldCard(id: number): void {
  port?.dismissCard(id);
}

export function foldHeraldCard(id: number | "all"): void {
  port?.setCardFolded(id, true);
}

export function openHeraldCard(id: number | "all"): void {
  port?.setCardFolded(id, false);
}

export function setLogOpen(open: boolean): void {
  batch(() => {
    if (open && !logOpen.value) noteLog(true);
    logOpen.value = open;
  });
  if (open) port?.markLogRead();
}

export function setGuideDismissed(dismissed: boolean): void {
  port?.setGuideDismissed(dismissed);
}

export function setLetterOpen(open: boolean): void {
  port?.setLetterOpen(open);
}

/** Escape and the right click: closes the letter, then the caravan's shop or the guests' window, then the question's letter or its words, then the log. False when none was open. */
export function closeGuidanceLayer(): boolean {
  if (letter.value?.open === true) {
    setLetterOpen(false);
    return true;
  }
  if (visitors.value?.open === true) {
    setShopOpen(false);
    return true;
  }
  if (guests.value?.open === true) {
    setGuestsOpen(false);
    return true;
  }
  if (question.value?.open === true) {
    setQuestionOpen(false);
    return true;
  }
  if (questionWords.value) {
    questionWords.value = false;
    return true;
  }
  if (logOpen.value) {
    logOpen.value = false;
    return true;
  }
  return false;
}
