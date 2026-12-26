// What the compiled content says of families and ages (data/families.json; D_families_and_ages).

/** Years of life a house keeps count of, from 0 on: the shape of the table in the state, no tunable. Who is in the last of them stays in it. */
export const LIFE_YEARS = 48;

export interface FamiliesDef {
  /** Years of life: a child below `grownAt`, old from `oldAt` on, and between them grown; below `youngUntil` a grown person may have children. */
  readonly grownAt: number;
  readonly youngUntil: number;
  readonly oldAt: number;
  /** A grown person without a place looks for a home in so many years after `grownAt`. */
  readonly seekYears: number;
  /** Births in a thousand, a month, for each grown person below `youngUntil`: always, with a healer, from a mood on, with a free place. */
  readonly birthBase: number;
  readonly birthHealer: number;
  readonly birthMood: number;
  readonly birthMoodFrom: number;
  readonly birthRoom: number;
  /** Percent of its places a house may hold beyond them, and children it may have for a hundred places. */
  readonly crowdPercent: number;
  readonly childrenPercent: number;
  /** One child for so many places needs none of its own. */
  readonly childPlaces: number;
  /** Farewells in a thousand, a month, for each year of old age; the second in a healer's care. */
  readonly farewell: number;
  readonly farewellCared: number;
  /** Percent: the working share of the people at which the hands are what they are without the rule. */
  readonly usualWork: number;
  /** Percent of a grown person's hands an old one frees in a house with children, one for each child at most. */
  readonly helper: number;
  /** What a child eats, in percent of a grown person's food. */
  readonly childEats: number;
  /** Percent of the hands without the rule: never below, never above. */
  readonly handsLow: number;
  readonly handsHigh: number;
  /** Text keys of the names for the first child born in a town. Saves keep a place in this list: names are only added at its end. */
  readonly firstNames: readonly string[];
  /** Turns of the year the steward has to choose one of them. */
  readonly nameWaitYears: number;
  /** The cord at the hall: a new length after so many years, and the most there are. */
  readonly cordYears: number;
  readonly cordLengths: number;
  /** Ages of the families who come by the road, taken by turns; each as long as a family is large. */
  readonly newcomers: readonly (readonly number[])[];
  /** The people of a standing town that takes the rule on, in a hundred, and the years the old are spread over. */
  readonly standing: { readonly children: number; readonly old: number; readonly oldYears: number };
}

/** The block `families` of a mission file. */
export interface MissionFamiliesDef {
  /** "founding": the town has the rule from its first day. "offer": the steward takes it on, once the town is won. */
  readonly from: "founding" | "offer";
  /** An offer also stands in a town that is not won, once so many years are over; 0 for a rule that needs no offer. */
  readonly afterYears: number;
}
