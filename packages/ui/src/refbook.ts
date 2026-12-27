// The Almanac (FR-TUTR-04; D_reference_book): the reference book of a running game. An
// additive companion of the in-game bridge, like the guidance and the menu: the shell
// implements `RefBookBridge` and builds every entry from the content data, the mission and
// the simulation view, so that a number in the book is never typed into a text. Here a
// sample is only words and numbers to set; which page is open is interface state.
//
// A "how it works" link anywhere in the interface is `openBook(<entry id>)`. The ids a link
// may use are the constants of `BOOK_TOPICS`; the shell's book has an entry for each (a test
// of the shell holds it to that).

import { batch, effect, signal } from "@preact/signals";
import type { SignKind, TextKey } from "@rc/content";

import * as store from "./store";
import type { TextParams } from "./text/format";
import type { CouncilPage } from "./town";

/** One sentence or one value: a text key with its parameters, or a countable family with its count ("34 клетки"). */
export interface BookLine {
  readonly key: TextKey;
  readonly params?: TextParams;
  /** With a count, `key` is a countable family and the line is its form for the count. */
  readonly count?: number;
}

/** One number that matters: what it is, and its value in words. */
export interface BookFigure {
  readonly labelKey: TextKey;
  readonly labelParams?: TextParams;
  readonly value: BookLine;
}

/** What the interface draws beside an entry the kit has no model for (components/BookSigns.tsx). */
export const BOOK_SIGNS = ["year", "place", "map", "flood", "rings", "deeds", "question", "debt", "guests", "shrine"] as const;
export type BookSign = (typeof BOOK_SIGNS)[number];

export interface BookEntry {
  /** Stable and unique in the book: `<section>.<name>`. */
  readonly id: string;
  readonly titleKey: TextKey;
  /** The address of a picture from the game's own kit, or null: the entry then shows its sign. */
  readonly picture: string | null;
  /** The picture is a portrait of people: it is shown larger, with the first sentence beside it. */
  readonly portrait?: boolean;
  /** What is drawn when there is no picture; without it an open book. */
  readonly sign?: BookSign;
  /** Signs over buildings the entry explains, each with its sentence: drawn as on the map. The first stands beside the title. */
  readonly buildingSigns?: readonly { readonly kind: SignKind; readonly line: BookLine }[];
  /** Two to five short sentences. */
  readonly lines: readonly BookLine[];
  readonly figures: readonly BookFigure[];
  /** What the entry adds about the town as it stands: "people" is the residents' note, so that the two never differ. */
  readonly now?: "people";
  /** Ids of entries worth reading next. */
  readonly see: readonly string[];
}

export interface BookSection {
  readonly id: string;
  readonly titleKey: TextKey;
  /** One line under the title in the contents. */
  readonly noteKey: TextKey;
  readonly entries: readonly BookEntry[];
}

export interface BookSample {
  readonly sections: readonly BookSection[];
}

export interface RefBookBridge {
  /** The book as it reads now: asked each time the book is opened, so that it follows the mission and the town. */
  book(): BookSample;
  /** The book was opened or closed: the clock stands while it is open. */
  setOpen(open: boolean): void;
  /** The key cap of the key that opens the book, or null. */
  readonly hotkey: string | null;
  /**
   * The same key as the keyboard reports it (`KeyboardEvent.code`), or absent. While the book
   * is open the game's own keys rest, as under every dialog, so the book listens for this one
   * key itself: the key that opened the book closes it.
   */
  readonly hotkeyCode?: string | null;
}

/** The entries the interface links to. */
export const BOOK_TOPICS = {
  watch: "fire.watch",
  fire: "fire.risk",
  water: "buildings.well",
  food: "food.chain",
  plots: "river.plots",
  flood: "river.flood",
  hands: "houses.hands",
  houses: "houses.needs",
  arrivals: "houses.arrivals",
  treasury: "treasury.rings",
  question: "treasury.question",
  caravan: "treasury.caravan",
  signs: "start.signs",
  goals: "goals.mission",
} as const;
/** And those of a town that pays its own way (mission 2): the book of another town has no such entries, and nothing there links to them. */
export const TOWN_BOOK_TOPICS = {
  purse: "treasury.tax",
  wages: "treasury.wages",
  sectors: "houses.sectors",
  crown: "goals.crown",
  order: "treasury.order",
  crafts: "buildings.crafts",
  services: "buildings.services",
  wear: "care.wear",
  health: "care.health",
  mood: "care.unhappy",
  guests: "treasury.guests",
} as const;
/** And that of a town with Keepers (D_keepers_page). */
export const KEEPER_BOOK_TOPICS = { keepers: "keepers.rule", feasts: "keepers.feasts" } as const;
/** Those of a town with partner towns, and of one that is asked for something (D_trade_pages). */
export const VALLEY_BOOK_TOPICS = { trade: "trade.routes", requests: "trade.requests", share: "trade.share" } as const;
const ALL_TOPICS = { ...BOOK_TOPICS, ...TOWN_BOOK_TOPICS, ...KEEPER_BOOK_TOPICS, ...VALLEY_BOOK_TOPICS };
export type BookTopic = keyof typeof ALL_TOPICS;
export const isBookTopic = (value: string): value is BookTopic => Object.hasOwn(ALL_TOPICS, value);
/** The entry a topic opens. */
export const topicEntry = (topic: BookTopic): string => ALL_TOPICS[topic];

/**
 * The entry behind a Herald card or log line, by the line's topic; null for a line that needs
 * no explaining. A topic is read by its first word and the rest ("fire" + "risk").
 */
export function heraldBookTopic(topic: string): BookTopic | null {
  const dot = topic.indexOf(".");
  const head = dot < 0 ? topic : topic.slice(0, dot);
  const tail = dot < 0 ? "" : topic.slice(dot + 1);
  switch (head) {
    case "fire":
      return tail === "risk" || tail === "burning" || tail === "rubble" ? "watch" : null;
    case "left":
      return tail === "fire" ? "watch" : tail === "collapse" ? "wear" : tail === "sick" ? "health" : tail === "unhappy" ? "mood" : "houses";
    // The care for a town (mission 2; D_m2_risks).
    case "care":
      return tail === "worn" || tail === "rubble" ? "wear" : tail === "health" || tail === "sick" ? "health" : tail === "unhappy" ? "mood" : null;
    case "fundsDebt":
    case "fundsLow":
      return "treasury";
    // A town that pays its own way (mission 2).
    case "own":
      return tail.startsWith("order") ? "order" : tail.startsWith("knot") ? "crown" : tail.startsWith("craft") ? "crafts" : tail === "unpaid" ? "wages" : tail === "idle" ? "sectors"
        : tail === "wave" || tail === "fullStore" ? "houses" : "purse";
    case "council":
      return tail === "grain" ? "food" : tail.startsWith("question") ? "question" : "treasury";
    case "keeper":
      return tail.startsWith("hands") ? "sectors" : tail.startsWith("feast") ? "feasts" : "keepers";
    // Trade with partner towns, and what the town gives to the valley (D_trade_pages).
    case "route":
      return "trade";
    case "request":
      return "requests";
    case "share":
      return "share";
    case "caravan":
      return "caravan";
    case "guests":
      return "guests";
    case "houseDry":
    case "houseFalling":
    case "fell":
      return "houses";
    case "noWorkers":
      return "hands";
    case "sign:noHands":
    case "sign:noRoad":
    case "sign:fireRisk":
    case "sign:noGoods":
    case "sign:worn":
    case "sign:sick":
    case "noRoad":
      return "signs";
    case "storesEmpty":
    case "stallEmpty":
    case "stallCut":
    case "storeFull":
    case "harvestStuck":
      return "food";
    case "flood":
      return tail === "dryPlot" ? "plots" : tail === "forecast" || tail === "soon" ? "flood" : null;
    case "harvest":
      return tail === "none" ? "plots" : null;
    default:
      return null;
  }
}

/** The page of the town's sheet on which a Herald line can be acted upon, by its topic; null for none. */
export function heraldPage(topic: string): CouncilPage | null {
  if (topic === "care.health" || topic === "care.sick" || topic === "care.worn" || topic === "care.unhappy" || topic === "left.sick" || topic === "left.unhappy") return "care";
  if (topic === "storesEmpty") return "stores";
  // The fields take the hands of the shrines: the order of work is on the page of hands (D_keepers_page).
  // A procession is something to look at: its line leads to where it goes and not to the page it was ordered on (D_keepers_feast).
  if (topic.startsWith("keeper.feast.")) return null;
  if (topic.startsWith("keeper.")) return topic.split(".")[1] === "hands" ? "hands" : "keepers";
  if (topic.startsWith("families.")) return ["offer", "began", "first", "name", "grown"].includes(topic.slice("families.".length)) ? "overview" : null;
  if (topic.startsWith("route.")) return "trade";
  if (topic.startsWith("request.")) return "requests";
  if (topic === "share.sent") return "treasury";
  if (!topic.startsWith("own.")) return null;
  if (topic.startsWith("own.order")) return "order";
  if (topic.startsWith("own.knot")) return "crown";
  return topic === "own.unpaid" || topic === "own.deficit" || topic === "own.noReckoner" || topic === "own.taxHolds" ? "treasury" : topic === "own.idle" || topic === "own.idleHall" ? "hands" : topic === "own.fields" ? "stores" : null;
}

/** The Keeper a Herald line is about ("keeper.notice.ummelu"), or null. Its words are then open on the page the line leads to. */
export const heraldKeeper = (topic: string): string | null => (topic.startsWith("keeper.") ? (topic.split(".")[2] ?? null) : null);

/** The sign over buildings that goes with a Herald line, by its topic; null for a line about something else. */
export function heraldSign(topic: string): SignKind | null {
  if (topic.startsWith("stallCut.")) return "noGoods";
  switch (topic) {
    case "noWorkers":
    case "sign:noHands":
      return "noHands";
    case "noRoad":
    case "sign:noRoad":
      return "noRoad";
    case "fire.risk":
    case "sign:fireRisk":
      return "fireRisk";
    case "stallEmpty":
    case "sign:noGoods":
      return "noGoods";
    case "care.worn":
    case "sign:worn":
      return "worn";
    case "care.sick":
    case "sign:sick":
      return "sick";
    default:
      return null;
  }
}

/** Refusals the book explains, by reason: the shell's own reasons and the simulation's. */
const REFUSAL_TOPICS: Readonly<Record<string, BookTopic>> = {
  "reject.building.groundwater": "water",
  "ui.refuse.groundwater": "water",
  "ui.refuse.needsGround.well": "water",
  "reject.funds.short": "treasury",
  "ui.refuse.cannotAfford": "treasury",
  "reject.plot.size": "plots",
  "ui.refuse.plotTooSmall": "plots",
  "ui.refuse.plotTooLarge": "plots",
  "ui.refuse.needsGround.floodplain": "plots",
  "ui.refuse.uneven.plot": "plots",
};

/** The entry behind a refusal, by its reason; null for a refusal that says all there is to say. */
export function refusalBookTopic(reasonKey: string): BookTopic | null {
  return Object.hasOwn(REFUSAL_TOPICS, reasonKey) ? (REFUSAL_TOPICS[reasonKey] ?? null) : null;
}

/** Where the open book stands: the contents, or a section with one of its entries brought into view. */
export interface BookPlace {
  readonly section: string | null;
  readonly entry: string | null;
}

const EMPTY: BookSample = { sections: [] };

export const bookConnected = signal(false);
export const bookHotkey = signal<string | null>(null);
export const bookHotkeyCode = signal<string | null>(null);
/** The book that is open, or null while it is closed. */
export const bookSample = signal<BookSample | null>(null);
export const bookPlace = signal<BookPlace>({ section: null, entry: null });
export const bookFilter = signal("");

let port: RefBookBridge | null = null;

/** Joins the interface to the shell's book, or with null takes it away. */
export function connectRefBook(next: RefBookBridge | null): void {
  port = next;
  batch(() => {
    bookConnected.value = next !== null;
    bookHotkey.value = next?.hotkey ?? null;
    bookHotkeyCode.value = next?.hotkeyCode ?? null;
    bookSample.value = null;
    bookPlace.value = { section: null, entry: null };
    bookFilter.value = "";
  });
}

export const bookOpen = (): boolean => bookSample.value !== null;

function sectionOf(sample: BookSample, entry: string): string | null {
  return sample.sections.find((section) => section.entries.some((candidate) => candidate.id === entry))?.id ?? null;
}

/**
 * Opens the book: at an entry, at a section, or at the contents. An id the book does not
 * have opens the contents, so that a link never opens nothing.
 */
export function openBook(target?: string): void {
  if (port === null) return;
  const wasOpen = bookSample.value !== null;
  const sample = wasOpen ? (bookSample.value ?? EMPTY) : port.book();
  const section = target === undefined ? null : (sample.sections.find((candidate) => candidate.id === target)?.id ?? null);
  const entrySection = target === undefined || section !== null ? null : sectionOf(sample, target);
  batch(() => {
    bookSample.value = sample;
    bookFilter.value = "";
    bookPlace.value = section !== null ? { section, entry: null } : entrySection !== null ? { section: entrySection, entry: target ?? null } : { section: null, entry: null };
  });
  if (!wasOpen) port.setOpen(true);
}

/** A link of the interface: the entry of a topic. */
export function openBookTopic(topic: BookTopic): void {
  openBook(topicEntry(topic));
}

export function closeBook(): void {
  if (bookSample.value === null) return;
  batch(() => {
    bookSample.value = null;
    bookFilter.value = "";
  });
  port?.setOpen(false);
}

/**
 * A refusal stands at the pointer for a moment and takes no press, so it cannot carry a link.
 * Instead the book remembers what the last refusal was about: for `REFUSAL_MEMORY_MS` after
 * it was shown, the "?" button and the book's key open the entry about it.
 */
const REFUSAL_MEMORY_MS = 12_000;
let refused: { readonly topic: BookTopic; readonly atMs: number } | null = null;
let clock: (() => number) | null = null;
const nowMs = (): number => (clock !== null ? clock() : typeof performance === "undefined" ? 0 : performance.now());
/** A test's own clock for the memory of a refusal; null gives the browser's back. */
export function setBookClock(next: (() => number) | null): void {
  clock = next;
}
effect(() => {
  const refusal = store.refusal.value;
  if (refusal === null) return;
  const topic = refusalBookTopic(refusal.reasonKey);
  refused = topic === null ? null : { topic, atMs: nowMs() };
});

/** The topic of a refusal the player has just seen, or null. */
export function refusedTopic(): BookTopic | null {
  if (refused === null) return null;
  if (store.refusal.value === null && nowMs() - refused.atMs > REFUSAL_MEMORY_MS) refused = null;
  return refused?.topic ?? null;
}

/** The "?" button and the key of the book: the contents, or the entry about a refusal just seen; the key also closes the book. */
export function openBookInContext(): void {
  const topic = refusedTopic();
  refused = null;
  if (topic === null) openBook();
  else openBookTopic(topic);
}

export function toggleBook(): void {
  if (bookSample.value === null) openBookInContext();
  else closeBook();
}

/** Escape and the right click. False when the book was not open. */
export function closeBookLayer(): boolean {
  if (bookSample.value === null) return false;
  closeBook();
  return true;
}

/** Turns the pages of the open book. */
export function showBookPlace(place: BookPlace): void {
  if (bookSample.value === null) return;
  batch(() => {
    bookFilter.value = "";
    bookPlace.value = place;
  });
}

export function setBookFilter(words: string): void {
  bookFilter.value = words;
}
