// What the compiled content says of the Keepers (data/keepers.json; PRD 7.7, D_keepers).
import type { TextKey } from "./types";

export interface KeeperDef {
  readonly id: string;
  readonly nameKey: TextKey;
  /** Index into ContentDb.services: what this Keeper's walker brings to a house. No other Keeper has the same. */
  readonly service: number;
  /** The months the Keeper looks at, as indices, one after the other. The day of answer comes when the last is over. */
  readonly months: readonly number[];
}

export interface KeepersDef {
  /** Cords a new town begins with, for each Keeper who has arrived. */
  readonly bondStart: number;
  /** "Tended" is a yes when at least this share of the residents, summed over the Keeper's months, was visited. */
  readonly tendedPercent: number;
  readonly keepers: readonly KeeperDef[];
}

/** The most cords a town can have with a Keeper. The rule is made of five; it is no tunable. */
export const MOST_CORDS = 5;
