// What the compiled content says of the Keepers (data/keepers.json; PRD 7.7, D_keepers).
import type { TextKey } from "./types";

/**
 * What a boon does. A closed list: a new one needs a rule that asks for it (sim-core systems/keepers/boons.ts).
 *   output    percent more of one good from every building that makes it;
 *   reading   how often in a hundred the Reading is right;
 *   harvest   percent more units from every plot when it is cut;
 *   sickness  percent of the days of a sickness that a house is spared;
 *   workshops percent more work from every building that makes one good out of others;
 *   prices    percent more rings for all that partner towns buy (never more units);
 *   crews     percent more labour from every crew at a great work;
 *   grace     months more that a house waits for what it lacks before it falls a tier.
 */
export const BOON_KINDS = ["output", "reading", "harvest", "sickness", "workshops", "prices", "crews", "grace"] as const;
export type BoonKind = (typeof BOON_KINDS)[number];

export interface BoonDef {
  readonly what: BoonKind;
  /** "output": index into ContentDb.goods. -1 for the others. */
  readonly good: number;
  readonly amount: number;
  /** Cords from which on the town has it. Of two boons of one kind the one with more cords counts. */
  readonly cords: number;
}

export interface KeeperDef {
  readonly id: string;
  readonly nameKey: TextKey;
  /** Index into ContentDb.services: what this Keeper's walker brings to a house. No other Keeper has the same. */
  readonly service: number;
  /** The months the Keeper looks at, as indices, one after the other. The day of answer is the first tick after the last. */
  readonly months: readonly number[];
  /** Index into ContentDb.goods: what the Keeper is offered. */
  readonly offering: number;
  readonly boons: readonly BoonDef[];
  readonly feastPlace: FeastPlaceDef;
  /** Days between the first shrine and the first day of answer, where they are not those of the table: for a Keeper who looks at more than a season. */
  readonly firstAskAfterDays?: number;
}

/** Where the procession of a Keeper's feast goes: the nearest such place by road. */
export type FeastPlaceDef =
  /** A road tile with that terrain, or ground under flood, within `reach` tiles. */
  | { readonly at: "water"; /** Index into ContentDb.terrain. */ readonly terrain: number; readonly reach: number }
  /** The door of a building of a kind; with `reach`, any road tile within so many tiles of it, for a kind that needs no road. */
  | { readonly at: "building"; /** Index into ContentDb.buildings. */ readonly building: number; readonly reach?: number };

export interface FeastDef {
  /** Index into WalkersDef.kinds: the procession. */
  readonly walker: number;
  /** Rings and units of any food for every started hundred residents, and the fewest hundreds that are paid for. */
  readonly ringsPerHundred: number;
  readonly foodPerHundred: number;
  readonly leastHundreds: number;
  /** Days between the order and the day it sets out, and days it stands at its place. */
  readonly prepDays: number;
  readonly standDays: number;
  /** Points of the town's mood, and for how many days. */
  readonly mood: number;
  readonly moodDays: number;
  /** The great feast, or null in a set that has none. It answers the Keeper as the small one does. */
  readonly great: GreatFeastDef | null;
}

/** One price for every town, whatever its size. */
export interface GreatFeastDef {
  readonly rings: number;
  /** Units of any food, and of the goods that have to be there beside it. */
  readonly food: number;
  readonly goods: readonly { readonly good: number; readonly units: number }[];
  readonly prepDays: number;
  readonly mood: number;
  readonly moodDays: number;
}

/** A Keeper who comes to a mission's town on the first day of a month. */
export interface ComingKeeperDef {
  /** Index into `KeepersDef.keepers`. */
  readonly keeper: number;
  /** Calendar year, counted from 1, and the month. */
  readonly year: number;
  readonly month: number;
}

export interface OfferingDef {
  /** Units for every hundred residents, rounded down over all of them, and the fewest. */
  readonly perHundred: number;
  readonly least: number;
  /** Units one shrine can hold. */
  readonly box: number;
  /** Days before the day of answer on which the amount is fixed (whole months). */
  readonly fixedDaysBefore: number;
  /** Until then the shrines of a Keeper ask for so many percent of what the town of today owes. */
  readonly gatherPercent: number;
  /** Index into WalkersDef.kinds: who brings it from a store that keeps no carter. */
  readonly carter: number;
}

export interface KeepersDef {
  /** Cords a new town begins with, for each Keeper who has arrived. */
  readonly bondStart: number;
  /** "Tended" is a yes when at least this share of the residents, summed over the Keeper's months, was visited. */
  readonly tendedPercent: number;
  /** Days between a town's first shrine of a Keeper and the first day on which that Keeper asks. */
  readonly firstAskAfterDays: number;
  /** What a silent Keeper does to the mood, 0 or less; once, however many are silent. */
  readonly silentMood: number;
  readonly offering: OfferingDef;
  readonly feast: FeastDef;
  readonly keepers: readonly KeeperDef[];
}

/** The most cords a town can have with a Keeper. The rule is made of five; it is no tunable. */
export const MOST_CORDS = 5;
