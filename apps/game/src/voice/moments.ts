// The conditions of the voiced moments, in one place (D_voice_variants): what must be true of
// the town for the herald to speak of the Council's rings, for a letter of the Council to
// come, and the small questions the other cues ask of the simulation view. `cues.ts` asks and
// remembers; here nothing is remembered and nothing is changed. The numbers are tunables
// (`cues` in packages/content/data/voice.json).
//
// WHERE THE MONEY AND THE LETTERS HANG. `COUNCIL_MOMENTS` and `LETTER_MOMENTS` below are the
// only lines that tie a voiced moment to the purse, to what the Council sends or to a
// milestone of the town. When the rule of the Council's rings changes, these two tables are
// what has to be pointed anew.

import type { ContentDb, VoiceCuesDef } from "@rc/content";
import { RUIN_RUBBLE } from "@rc/sim-core";
import type { SimEvent, SimView } from "@rc/sim-core";

import { watchOver } from "../refbook/watchFacts";

/** The part of a message of the town watch that is read here. */
export interface ToldMessage {
  readonly topic: string;
  readonly severity?: string;
}

/** What a condition may look at: the town as it stands, the numbers, and the batch of news it is asked about. */
export interface MomentFacts {
  readonly view: SimView;
  readonly content: ContentDb;
  readonly numbers: VoiceCuesDef;
  readonly events: readonly SimEvent[];
  readonly messages: readonly ToldMessage[];
}

const told = (facts: MomentFacts, topic: string): boolean => facts.messages.some((message) => message.topic === topic);
const sent = (facts: MomentFacts, reason: string): boolean => facts.events.some((event) => event.kind === "councilGift" && event.reason === reason);

export interface CouncilMoment {
  readonly moment: string;
  readonly when: (facts: MomentFacts) => boolean;
}

/** The purse and what the Council sends: asked with every batch of events and with every look of the watch, in this order. */
export const COUNCIL_MOMENTS: readonly CouncilMoment[] = [
  // The one rescue gift of a mission arrived.
  { moment: "gift.rescue", when: (facts) => sent(facts, "council.gift.rescue") },
  // The purse fell below zero. Not while the rescue gift is still to come or comes in this
  // very batch: its own line tells of the empty purse.
  { moment: "debt.start", when: (facts) => told(facts, "fundsDebt") && facts.view.mission.rescueGiftWaiting === 0 && !sent(facts, "council.gift.rescue") },
  // The purse fell under the mission's low mark.
  { moment: "funds.low", when: (facts) => told(facts, "fundsLow") },
  // The yearly allowance arrived. In the first year the letter about it speaks instead (`LETTER_MOMENTS`).
  { moment: "allowance", when: (facts) => sent(facts, "council.gift.allowance") },
];

/**
 * The moments of great works and of the one flood that is not left to chance (D_works): said when the rules say so,
 * the letter beside the herald's own words. The Reading of that flood has its own line in place of the usual one.
 */
export const WORKS_MOMENTS: Readonly<Record<Extract<SimEvent, { readonly kind: "lowYear" }>["moment"] | "stair" | "handsFree" | "fieldsWait", readonly string[]>> = {
  stair: ["works.announced", "letter.stair.first"],
  season: ["low.season"],
  reading: ["low.reading", "letter.low.reading"],
  peak: ["low.peak"],
  met: ["low.met", "letter.low.met"],
  missed: ["low.missed", "letter.low.missed"],
  handsFree: ["hands.free"],
  fieldsWait: ["fields.wait"],
};

/** The moments of two thin years on end (D_thin_pair), as `WORKS_MOMENTS`. A mission without lines for them is silent. */
export const PAIR_MOMENTS: Readonly<Record<Extract<SimEvent, { readonly kind: "thinPair" }>["moment"], readonly string[]>> = {
  first: ["pair.first"],
  told: ["pair.told", "letter.pair.told"],
  council: ["letter.pair.council"],
  season: ["pair.season"],
  second: ["pair.second"],
  met: ["pair.met", "letter.pair.met"],
  missed: ["pair.missed", "letter.pair.missed"],
  after: ["pair.after"],
};

/**
 * The turn of a mission in which a neighbour asks for help, and the first time its routes bring anything (D_mission_4). The letter
 * stands beside the herald's own words. Other requests have their cards and no words of their own.
 */
export const TRADE_MOMENTS = {
  early: ["turn.early", "letter.turn.early"],
  asked: ["turn.asked", "letter.turn.asked"],
  declined: ["turn.declined", "letter.turn.declined"],
  kept: ["turn.kept", "letter.turn.kept"],
  broken: ["turn.broken", "letter.turn.broken"],
  route: ["route.first"],
  boat: ["boat.first"],
} as const satisfies Readonly<Record<string, readonly string[]>>;

/** What of the above an event is, or null. */
export function tradeMoment(event: SimEvent): keyof typeof TRADE_MOMENTS | null {
  switch (event.kind) {
    case "requestForetold": return event.turn ? "early" : null;
    case "requestAsked": return event.turn ? "asked" : null;
    case "requestAnswered": return event.turn && !event.taken ? "declined" : null;
    case "requestKept": return event.turn ? "kept" : null;
    case "requestBroken": return event.turn ? "broken" : null;
    case "routeTraded": return event.sold.length > 0 ? "route" : null;
    case "routeArrived": return event.route === "river" ? "boat" : null;
    default: return null;
  }
}

export interface LetterMoment {
  readonly moment: string;
  /** "turn": asked in the moment the year turns. "day": asked once a game day. */
  readonly asked: "turn" | "day";
  /** A moment of this year that is not spoken of when this letter comes, because the letter says it. */
  readonly instead?: string;
  readonly when: (facts: MomentFacts) => boolean;
}

/** The Council's letters inside a mission: each once, and only while the mission is being played. */
export const LETTER_MOMENTS: readonly LetterMoment[] = [
  // The first year is over. The words speak of the yearly rings that come with the letter.
  { moment: "letter.year.first", asked: "turn", instead: "allowance", when: ({ view, content }) => view.date().yearIndex === startYear(view, content) + 1 && view.mission.yearlyAllowance > 0 },
  // The first hundred residents.
  { moment: "letter.hundred", asked: "day", when: ({ view, numbers }) => view.city().population >= numbers.letterPopulation },
  // One granary holds a good share of what it can.
  { moment: "letter.granary", asked: "day", when: ({ view, content, numbers }) => fullestStorePercent(view, content) >= numbers.letterGranaryPercent },
  // The debt is deep, and the rescue gift has come before.
  {
    moment: "letter.debt", asked: "day",
    when({ view, numbers }) {
      const { funds, debtLimit } = view.city();
      return debtLimit < 0 && funds * 100 <= debtLimit * numbers.letterDebtPercent && view.mission.rescueGiftWaiting === 0;
    },
  },
];

/** The first time of something and what is said of it later. The later one begins the year after the first: two lines about one thing do not follow each other. */
export const AFTER_FIRST: Readonly<Record<string, string>> = {
  "families.arrive": "family.first",
  "harvest.year": "harvest.first",
  "stall.built": "stall.first",
  "post.built": "post.first",
};

/** What the reading of the marker says, by the strength's id. A Wild flood has no words yet: it asks for others once low banks exist. */
export const FORECAST_MOMENTS: Readonly<Record<string, string>> = {
  meagre: "forecast.weak",
  low: "forecast.weak",
  fair: "forecast.fair",
  generous: "forecast.strong",
};

/** Year index in which the city began. */
export function startYear(view: SimView, content: ContentDb): number {
  const { ticksPerDay, daysPerMonth, months } = content.calendar;
  return Math.floor(view.start.startTick / (ticksPerDay * daysPerMonth * months.length));
}

/** Slots of the buildings that stand and are not rubble. */
function standing(view: SimView): number[] {
  const { buildings } = view;
  const slots: number[] = [];
  for (let slot = 0; slot < buildings.slots; slot++) if (buildings.alive[slot] === 1 && buildings.ruin[slot] !== RUIN_RUBBLE) slots.push(slot);
  return slots;
}

/** "stall" for a kind that sells food, "post" for a kind that watches for fire, else null. */
export function kindOfNews(content: ContentDb, building: number): "stall" | "post" | null {
  const kind = content.buildings[building];
  if (kind === undefined) return null;
  if (kind.vendor !== null) return "stall";
  return kind.patrol !== null && kind.service === content.risk.fireService ? "post" : null;
}

export function anyStands(view: SimView, content: ContentDb, news: "stall" | "post"): boolean {
  return standing(view).some((slot) => kindOfNews(content, view.buildings.kind[slot] ?? -1) === news);
}

/** How full the fullest store is, in percent of its room. */
export function fullestStorePercent(view: SimView, content: ContentDb): number {
  let fullest = 0;
  for (const slot of standing(view)) {
    const storage = content.buildings[view.buildings.kind[slot] ?? -1]?.storage;
    if (storage != null && storage.capacity > 0) fullest = Math.max(fullest, Math.floor((view.buildings.stockTotal(slot) * 100) / storage.capacity));
  }
  return fullest;
}

/** Units of food in the stores, or in the stalls. What lies on a plot is a crop, not a supply. */
export function foodIn(view: SimView, content: ContentDb, where: "storage" | "vendor"): number {
  let total = 0;
  for (const slot of standing(view)) {
    const kind = content.buildings[view.buildings.kind[slot] ?? -1];
    if (kind === undefined || kind[where] === null) continue;
    for (let good = 0; good < content.goods.length; good++) if (content.goods[good]?.category === "food") total += view.buildings.stock(slot, good);
  }
  return total;
}

/** The day on which the newest building was placed, or the city's first day: read from the buildings, so a loaded city needs no memory of it. */
export function newestBuildingDay(view: SimView, content: ContentDb): number {
  return standing(view).reduce((newest, slot) => Math.max(newest, view.buildings.builtDay[slot] ?? 0), Math.floor(view.start.startTick / content.calendar.ticksPerDay));
}

/**
 * True when a watch post works and its round does not come to this building: then the herald
 * speaks of the round, not of the risk alone. A round that does come here and has only not
 * passed yet is no reason to ask for another post.
 */
export function roundFallsShort(view: SimView, content: ContentDb, building: number): boolean {
  const slot = view.buildings.slotOf(building);
  if (slot < 0) return false;
  const { cause } = watchOver(view, content, slot);
  return cause === "far" || cause === "apart";
}
