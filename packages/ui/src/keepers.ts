// The Keepers of a town, as their page of the town's sheet shows them (D_keepers_page;
// docs/planning/keepers.md, 5). Numbers and text keys only, as everywhere in the bridge: what the day
// will do as it stands is the rules' own answer, and the shell puts it into lines.

import { signal } from "@preact/signals";
import type { TextKey } from "@rc/content";

import type { ReasonLine } from "./bridge";

/** What the next day of answer would do as the town stands: a cord more, as many, or one less. */
export type KeeperOutcome = "tie" | "hold" | "loosen";

/** The first question: does the shrine-keeper come by the houses? */
export interface KeeperTendedSample {
  readonly yes: boolean;
  /** Residents reached, of all, in whole percent, rounded down as the rule compares; and the percent that is enough. */
  readonly percent: number;
  readonly need: number;
  /** Which months count, or that they are being counted. */
  readonly when: ReasonLine;
  /** The one thing that keeps it from yes, with the way to it; null when there is none. */
  readonly hold: ReasonLine | null;
}

/** The second: is the offering there? */
export interface KeeperOfferedSample {
  readonly yes: boolean;
  readonly goodKey: TextKey;
  readonly picture: string | null;
  readonly held: number;
  readonly amount: number;
  /** False while the steward has the gathering switched off. */
  readonly on: boolean;
  /** How it stands or what it waits for. `warn`: nothing more comes unless the player does something. */
  readonly state: ReasonLine;
  readonly warn: boolean;
}

/** The third: was there a feast (D_keepers_feast)? Paid at once, so the price stands beside the button. */
export interface KeeperFeastedSample {
  readonly yes: boolean;
  readonly rings: number;
  readonly food: number;
  /** True while one can be ordered. */
  readonly can: boolean;
  /** By when it has to be ordered, how far it is, or why there can be none now. `warn`: something stands in its way. */
  readonly state: ReasonLine;
  readonly warn: boolean;
  /** What the last feast of the town still does to the mood; null when that is over. */
  readonly mood: ReasonLine | null;
  /** The great feast; null where there is none, and while a feast is under way or has been held. */
  readonly great: GreatFeastSample | null;
}

/** A second feast to choose, at one price for every town (D_dovar_and_great_feasts). */
export interface GreatFeastSample {
  readonly rings: number;
  readonly food: number;
  readonly goods: readonly { readonly nameKey: TextKey; readonly units: number }[];
  readonly mood: number;
  readonly moodDays: number;
  readonly prepDays: number;
  readonly can: boolean;
  /** Why it cannot be ordered, that it comes too late for the day, or that it would take what is promised; null when nothing is to be said. */
  readonly state: ReasonLine | null;
}

/** What so many cords bring. */
export interface KeeperBoonSample {
  readonly cords: number;
  readonly active: boolean;
  readonly lines: readonly ReasonLine[];
}

export interface KeeperSample {
  readonly id: string;
  readonly nameKey: TextKey;
  /** What it holds, in one line. */
  readonly aboutKey: TextKey;
  /** Cords tied, of `most`. At none the Keeper is silent. */
  readonly bond: number;
  readonly most: number;
  /** Days until it asks; null while it asks nothing. */
  readonly daysLeft: number | null;
  /** When it asks, or why it does not. */
  readonly day: ReasonLine;
  /** Null, like `outcome`, while it asks nothing. */
  readonly tended: KeeperTendedSample | null;
  readonly offered: KeeperOfferedSample | null;
  readonly feasted: KeeperFeastedSample | null;
  readonly outcome: { readonly kind: KeeperOutcome; readonly line: ReasonLine } | null;
  /** What was answered the last time; null before there was one. */
  readonly last: ReasonLine | null;
  readonly boons: readonly KeeperBoonSample[];
  /** Its silence and the way out of it. */
  readonly silent: ReasonLine | null;
  /** The fields will take the hands of the shrines, said before it comes. */
  readonly warning: ReasonLine | null;
}

export interface KeepersSample {
  readonly keepers: readonly KeeperSample[];
  /** The one that asks next, by id: its words are open when the player chose none. Null: the first. */
  readonly next: string | null;
}

/** What a shrine's panel says of its Keeper: the same numbers as the page, and what lies in this one shrine. */
export interface ShrineSample {
  readonly id: string;
  readonly keeperKey: TextKey;
  readonly bond: number;
  readonly most: number;
  readonly outcome: KeeperOutcome | null;
  readonly percent: number;
  readonly need: number;
  readonly goodKey: TextKey;
  /** Units in this shrine, in all of this Keeper, and asked for. */
  readonly here: number;
  readonly held: number;
  readonly amount: number;
  readonly daysLeft: number | null;
}

/** The Keeper whose words are open, by the player's own press; null: the one the sample names; "": none. */
export const openKeeper = signal<string | null>(null);
