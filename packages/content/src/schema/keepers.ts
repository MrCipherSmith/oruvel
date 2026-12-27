// What the compiled content says of the Keepers (data/keepers.json; PRD 7.7, D_keepers).
import type { TextKey } from "./types";

/**
 * What a boon does. A closed list: a new one needs a rule that asks for it (sim-core systems/keepers/boons.ts).
 *   output    percent more of one good from every building that makes it;
 *   reading   how often in a hundred the Reading is right;
 *   harvest   percent more units from every plot when it is cut;
 *   sickness  percent of the days of a sickness that a house is spared.
 */
export const BOON_KINDS = ["output", "reading", "harvest", "sickness"] as const;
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
}

/** Where the procession of a Keeper's feast goes: the nearest such place by road. */
export type FeastPlaceDef =
  /** A road tile with that terrain, or ground under flood, within `reach` tiles. */
  | { readonly at: "water"; /** Index into ContentDb.terrain. */ readonly terrain: number; readonly reach: number }
  /** The door of a building of a kind. */
  | { readonly at: "building"; /** Index into ContentDb.buildings. */ readonly building: number };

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
