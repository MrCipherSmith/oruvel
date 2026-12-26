// The state of the guests from far lands (systems/mission/guests.ts; decision D_far_guests), with everything that
// keeps it: how it starts, how it is saved, read back and hashed (docs/state-field-checklist.md). It is one
// section of the state and of the save document (`systems.guests`).
//
// GUESTS ARE CALLERS. Every people is one entry of `visitors.callers` that buys nothing, sells nothing and has no
// month: walking in, standing by a store, waiting outside and going home are the caravans' own rules. What only
// a guest has is here: when somebody comes next, what each people leaves, and what has been left.
//
// THE HASH of a town without guests holds nothing of this section, so that such a town keeps every hash it had.
import type { ContentDb, MissionDef } from "@rc/content";
import type { BuildingStore } from "../../entities/buildings";
import { resolveId } from "../../entities/stores";
import { SimLoadError } from "../../kernel/errors";
import { hashArray, hashInt } from "../../kernel/hash";
import type { CallerState, VisitorState } from "./visitor-state";

/** What a people can leave, in the order their codes are stored. New ones are added at the end. */
export const GUEST_GIFTS = ["slow_fire", "mood", "tree", "sell", "harvest"] as const;
export type GuestGift = (typeof GUEST_GIFTS)[number];
export const GIFT_SLOW_FIRE = 0;
export const GIFT_MOOD = 1;
export const GIFT_TREE = 2;
export const GIFT_SELL = 3;
export const GIFT_HARVEST = 4;

/** Every people offers two; letting them rest is the third and needs no entry. */
export const GUEST_CHOICES = 2;
/** Numbers of one choice: gift, amount, days, reach, the good they take plus one, its units. */
export const CHOICE_FIELDS = 6;
export const CHOICE_AMOUNT = 1;
export const CHOICE_DAYS = 2;
export const CHOICE_REACH = 3;
export const CHOICE_GOOD_PLUS_ONE = 4;
export const CHOICE_UNITS = 5;

/** Numbers of `calendar`: the month they come in; the first years, from and to; the years between two visits, from and to. */
export const GUEST_CALENDAR = 5;
export const CALENDAR_MONTH = 0;
export const CALENDAR_FIRST = 1;
export const CALENDAR_GAP = 3;

export interface PeopleState {
  /** Index into `visitors.callers`. */
  caller: number;
  /** How often they have stood in this town. */
  visits: number;
  choices: Int32Array;
}

/** A sapling: the building it grows beside, what it adds to the ground around, and how far. */
export interface TreeState {
  building: number;
  amount: number;
  reach: number;
}

export interface GuestState {
  calendar: Int32Array;
  peoples: PeopleState[];
  trees: TreeState[];
  /** Calendar year (from 1) from which the next of them fall due; 0 while it has not been drawn. */
  year: number;
  /** Index into `peoples`, plus one, of those who were here last. */
  lastPlusOne: number;
  /** What was answered during this visit: the choice plus one, 0 for nothing yet. */
  answered: number;
  /** The one gift that lasts: its code plus one, its amount, and the tick on which it is over. */
  giftPlusOne: number;
  giftAmount: number;
  giftUntil: number;
}

export const GUEST_NUMBERS = ["year", "lastPlusOne", "answered", "giftPlusOne", "giftAmount", "giftUntil"] as const;
type GuestNumber = (typeof GUEST_NUMBERS)[number];

export interface SavedGuests {
  /** Names of the gifts in the order the codes of `choices` use. */
  gifts: string[];
  calendar: Int32Array;
  peoples: { caller: number; visits: number; choices: Int32Array }[];
  trees: { building: number; amount: number; reach: number }[];
  numbers: Record<GuestNumber, number>;
}

/** A town no guest finds. */
export function noGuests(): GuestState {
  return { calendar: new Int32Array(0), peoples: [], trees: [], year: 0, lastPlusOne: 0, answered: 0, giftPlusOne: 0, giftAmount: 0, giftUntil: 0 };
}

/** The people whose visit this is, or was last; null when the caller is a caravan. */
export function peopleNow(g: GuestState, v: VisitorState): PeopleState | null {
  return peopleOf(g, v.turn);
}

export function peopleOf(g: GuestState, caller: number): PeopleState | null {
  for (let i = 0; i < g.peoples.length; i++) if (g.peoples[i]?.caller === caller) return g.peoples[i] as PeopleState;
  return null;
}

/** The amount of a gift while it lasts, else 0. */
export function giftNow(g: GuestState, gift: number, tick: number): number {
  return g.giftPlusOne === gift + 1 && tick < g.giftUntil ? g.giftAmount : 0;
}

/** The sapling beside a building, or null. */
export function treeAt(g: GuestState, building: number): TreeState | null {
  for (let i = 0; i < g.trees.length; i++) if (g.trees[i]?.building === building) return g.trees[i] as TreeState;
  return null;
}

/** True when the numbers are terms this content can hold. `callers`: the callers the peoples are among. */
function termsFit(content: ContentDb, g: GuestState, callers: readonly CallerState[]): boolean {
  const { calendar, peoples, trees } = g;
  if (peoples.length === 0) return calendar.length === 0 && trees.length === 0 && GUEST_NUMBERS.every((name) => g[name] === 0);
  if (calendar.length !== GUEST_CALENDAR || (calendar[CALENDAR_MONTH] as number) >= content.calendar.months.length) return false;
  for (const from of [CALENDAR_FIRST, CALENDAR_GAP]) if ((calendar[from] as number) < 1 || (calendar[from + 1] as number) < (calendar[from] as number) || (calendar[from + 1] as number) > 1000) return false;
  for (let i = 0; i < peoples.length; i++) {
    const { caller, choices } = peoples[i] as PeopleState;
    const c = callers[caller];
    if (c === undefined || c.months.length + c.buys.length + c.wares.length !== 0 || choices.length !== GUEST_CHOICES * CHOICE_FIELDS) return false;
    if (peoples.findIndex((other) => other.caller === caller) !== i) return false;
    for (let k = 0; k < choices.length; k += CHOICE_FIELDS) {
      const gift = choices[k] as number;
      const [amount, days, reach, good, units] = [1, 2, 3, 4, 5].map((n) => choices[k + n] as number) as [number, number, number, number, number];
      if (gift < 0 || gift >= GUEST_GIFTS.length || amount < 1 || amount > (gift === GIFT_SELL ? 1000000 : gift === GIFT_TREE ? 1000 : 100)) return false;
      const takes = gift === GIFT_TREE || gift === GIFT_SELL;
      if (takes ? days !== 0 || good < 1 || good > content.goods.length || units < 1 || units > 1000000 : days < 1 || days > 100000 || good + units !== 0) return false;
      if (gift === GIFT_TREE ? reach < 1 || reach > 32 : reach !== 0) return false;
    }
  }
  return trees.every((tree) => tree.amount >= 1 && tree.amount <= 1000 && tree.reach >= 1 && tree.reach <= 32)
    && g.lastPlusOne <= peoples.length && g.answered <= GUEST_CHOICES && g.giftPlusOne <= GUEST_GIFTS.length;
}

/** The block `guests` of a mission as the state keeps it; its peoples join the callers of `visitors`, behind the caravan. */
export function readGuests(content: ContentDb, mission: MissionDef, visitors: VisitorState): GuestState {
  const spec = mission as MissionDef & { readonly startFunds?: unknown; readonly startYear?: unknown; readonly guests?: unknown };
  const g = noGuests();
  if (spec.guests === undefined || spec.guests === null || typeof spec.startFunds !== "number") return g;
  const bad = (): never => { throw new SimLoadError("load.badShape", "mission guests"); };
  const whole = (from: unknown, name: string): number => {
    const value = typeof from === "object" && from !== null ? (from as Record<string, unknown>)[name] : undefined;
    return typeof value === "number" && (value | 0) === value && value >= 0 ? value : bad();
  };
  const block = spec.guests as Record<string, unknown>;
  const before = (typeof spec.startYear === "number" ? spec.startYear : 1) - 1;
  g.calendar = Int32Array.of(whole(block, "month"), before + whole(block, "firstFrom"), before + whole(block, "firstTo"), whole(block, "gapFrom"), whole(block, "gapTo"));
  if (!Array.isArray(block["peoples"])) return bad();
  for (const row of block["peoples"] as Record<string, unknown>[]) {
    const choices = row["choices"];
    if (!Array.isArray(choices)) return bad();
    g.peoples.push({
      caller: visitors.callers.length, visits: 0,
      choices: Int32Array.from((choices as Record<string, unknown>[]).flatMap((choice) => {
        const gift = GUEST_GIFTS.indexOf(choice["kind"] as GuestGift);
        // `good` is -1 where none is taken.
        const good = choice["good"] === -1 ? -1 : whole(choice, "good");
        return gift < 0 ? bad() : [gift, whole(choice, "amount"), whole(choice, "days"), whole(choice, "reach"), good + 1, whole(choice, "units")];
      })),
    });
    // From its first year on; nothing is traded, so there is no purse.
    visitors.callers.push({
      terms: Int32Array.of(g.calendar[CALENDAR_FIRST] as number, g.calendar[CALENDAR_MONTH] as number, whole(block, "waitDays"), whole(block, "stayDays"), whole(block, "residents"), 0, 0, whole(row, "walker")),
      months: new Uint8Array(0), buys: new Int32Array(0), wares: new Int32Array(0), purseNext: 0, giftGiven: 0,
    });
  }
  return termsFit(content, g, visitors.callers) ? g : bad();
}

// ------------------------------------------------------------------------ save and hash

export function encodeGuests(g: GuestState): SavedGuests {
  const numbers = {} as Record<GuestNumber, number>;
  for (let i = 0; i < GUEST_NUMBERS.length; i++) numbers[GUEST_NUMBERS[i] as GuestNumber] = g[GUEST_NUMBERS[i] as GuestNumber];
  return {
    gifts: [...GUEST_GIFTS], calendar: g.calendar.slice(),
    peoples: g.peoples.map(({ caller, visits, choices }) => ({ caller, visits, choices: choices.slice() })),
    trees: g.trees.map((tree) => ({ ...tree })), numbers,
  };
}

const isCount = (value: unknown): value is number => typeof value === "number" && (value | 0) === value && value >= 0;

/** Reads the section of a save, after the visitors and the buildings. `goodOf` turns a saved index into the present one or throws. */
export function decodeGuests(given: unknown, content: ContentDb, visitors: VisitorState, buildings: BuildingStore, goodOf: (index: number) => number): GuestState {
  const bad = (what: string): never => { throw new SimLoadError("load.badShape", `systems.guests${what}`); };
  if (typeof given !== "object" || given === null) return bad("");
  const { gifts, calendar, peoples, trees, numbers } = given as { readonly [K in keyof SavedGuests]?: unknown };
  if (!Array.isArray(gifts) || !(calendar instanceof Int32Array) || !Array.isArray(peoples) || !Array.isArray(trees) || typeof numbers !== "object" || numbers === null) return bad("");
  const giftOf = (code: number): number => {
    const gift = GUEST_GIFTS.indexOf(gifts[code] as GuestGift);
    if (gift < 0) throw new SimLoadError("load.unknownContentId", `gift "${String(gifts[code])}"`);
    return gift;
  };
  const g = noGuests();
  g.calendar = calendar.slice();
  for (const row of peoples as unknown[]) {
    const { caller, visits, choices } = (row ?? {}) as { readonly caller?: unknown; readonly visits?: unknown; readonly choices?: unknown };
    if (!isCount(caller) || !isCount(visits) || !(choices instanceof Int32Array)) return bad(".peoples");
    const own = choices.slice();
    for (let k = 0; k + CHOICE_FIELDS <= own.length; k += CHOICE_FIELDS) {
      own[k] = giftOf(own[k] as number);
      const good = own[k + CHOICE_GOOD_PLUS_ONE] as number;
      if (good > 0) own[k + CHOICE_GOOD_PLUS_ONE] = goodOf(good - 1) + 1;
    }
    g.peoples.push({ caller, visits, choices: own });
  }
  for (const row of trees as unknown[]) {
    const { building, amount, reach } = (row ?? {}) as { readonly building?: unknown; readonly amount?: unknown; readonly reach?: unknown };
    if (!isCount(building) || !isCount(amount) || !isCount(reach)) return bad(".trees");
    if (resolveId(buildings, building) < 0 || treeAt(g, building) !== null) throw new SimLoadError("load.inconsistent", "a sapling stands beside no building, or two beside one");
    g.trees.push({ building, amount, reach });
  }
  for (let i = 0; i < GUEST_NUMBERS.length; i++) {
    const name = GUEST_NUMBERS[i] as GuestNumber;
    const value = (numbers as Record<string, unknown>)[name];
    if (!isCount(value)) return bad(`.${name}`);
    g[name] = value;
  }
  if (g.giftPlusOne > 0) g.giftPlusOne = giftOf(g.giftPlusOne - 1) + 1;
  // Whoever calls without a month, a ware or a wish is a guest, and is on the list.
  const strays = visitors.callers.some((c, n) => c.months.length + c.buys.length + c.wares.length === 0 && peopleOf(g, n) === null);
  if (strays || !termsFit(content, g, visitors.callers)) throw new SimLoadError("load.inconsistent", "the guests do not fit their terms");
  return g;
}

/** See the header: a town without guests adds nothing. */
export function hashGuests(h: number, g: GuestState): number {
  if (g.peoples.length === 0) return h;
  h = hashArray(h, g.calendar, g.calendar.length);
  for (let i = 0; i < g.peoples.length; i++) {
    const { caller, visits, choices } = g.peoples[i] as PeopleState;
    h = hashArray(hashInt(hashInt(h, caller), visits), choices, choices.length);
  }
  h = hashInt(h, g.trees.length);
  for (let i = 0; i < g.trees.length; i++) {
    const { building, amount, reach } = g.trees[i] as TreeState;
    h = hashInt(hashInt(hashInt(h, building), amount), reach);
  }
  for (let i = 0; i < GUEST_NUMBERS.length; i++) h = hashInt(h, g[GUEST_NUMBERS[i] as GuestNumber]);
  return h;
}
