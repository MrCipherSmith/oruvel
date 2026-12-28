// Fields that take turns, workshops with two recipes, silt yards, works lodges and the sites of monuments, as
// their panels show them (D_works). Numbers and text keys only, as everywhere in the bridge. `at` is the tile
// the order goes to: the panel sends it back with the player's choice.

import type { TextKey } from "@rc/content";
import type { Trade } from "@rc/content";

import type { ReasonLine } from "./bridge";

export interface PlaceSample {
  readonly x: number;
  readonly y: number;
}

/** What a plot is sown with after this harvest, where there is something to choose. */
export interface CropSample {
  readonly at: PlaceSample;
  readonly choices: readonly { readonly id: string; readonly nameKey: TextKey }[];
  /** Good ids: what stands there, and what comes next. */
  readonly now: string;
  readonly next: string;
}

/** Silt on a field (D_silt_on_the_fields): what the flood left dry and what was done about it. */
export interface SpreadSample {
  readonly at: PlaceSample;
  /** It is to have silt; `byTown`: because the whole town does it so, not by a word at this field. */
  readonly on: boolean;
  readonly byTown: boolean;
  readonly line: ReasonLine;
  /** What it still lacks, and where that is; null when there is nothing to wait for. */
  readonly wants: ReasonLine | null;
}

/** What a store keeps back for a lean year (D_granary_reserve). */
export interface ReserveSample {
  readonly at: PlaceSample;
  readonly units: number;
  /** Units the stalls may not take now. */
  readonly held: number;
  /** All reserves of the town are open. */
  readonly open: boolean;
  /** The reserves a press can set, the lowest first. */
  readonly choices: readonly number[];
}

/** A workshop with working months, or one that leaves some food to the stalls (D_dry_season). */
export interface SeasonSample {
  readonly at: PlaceSample;
  /** Names of its first and its last month; null for one that works all year. */
  readonly months: { readonly from: TextKey; readonly to: TextKey } | null;
  /** The food it leaves, how much of it, and what the stores have to give now; null for one that leaves none. */
  readonly leaves: { readonly goodKey: TextKey; readonly units: number; readonly stored: number; readonly choices: readonly number[] } | null;
}

/** All reserves of the town together. */
export interface ReservesSample {
  readonly open: boolean;
  readonly units: number;
  readonly filled: number;
}

/** A workshop that can make its good out of one thing or another. */
export interface RecipeSample {
  readonly at: PlaceSample;
  /** The first input tells two recipes apart. */
  readonly choices: readonly { readonly inputKey: TextKey }[];
  readonly now: number;
  /** The stores hold what another recipe needs, and nothing for this one. */
  readonly better: number | null;
}

/** What a silt yard still finds this year. */
export interface GatheringSample {
  readonly gathered: number;
  readonly left: number;
  readonly inSeason: boolean;
  /** Silt goes to the fields before the workshops; null in a town whose fields take none. */
  readonly fieldsFirst: boolean | null;
  /** The least and the most a flood can leave within its reach. */
  readonly from: number;
  readonly to: number;
}

export interface SiteMaterialSample {
  readonly goodKey: TextKey;
  readonly picture: string | null;
  readonly held: number;
  readonly needed: number;
  readonly underWay: number;
}

export interface SiteStageSample {
  readonly trade: Trade;
  readonly state: "done" | "now" | "next";
  readonly percent: number;
  readonly materials: readonly SiteMaterialSample[];
  readonly labour: number;
  readonly labourDone: number;
}

/** A monument, begun or complete. Why it stands still is the panel's first line. */
export interface SiteSample {
  readonly at: PlaceSample;
  readonly stages: readonly SiteStageSample[];
  readonly complete: boolean;
  readonly paused: boolean;
  /** Which of the two sets the pace; null for a complete one. */
  readonly behind: "material" | "labour" | null;
  readonly crews: number;
  /** Days until this stage is done at today's pace; null while nobody can say. */
  readonly daysLeft: number | null;
}

export interface CrewSample {
  /** Null: it has learnt none yet. */
  readonly trade: Trade | null;
  readonly named: Trade | null;
  /** Days until it knows its trade. */
  readonly learning: number;
  /** Made of field hands, for as long as the fields do not call. */
  readonly seasonal: boolean;
  readonly ready: boolean;
  readonly out: boolean;
}

export interface LodgeSample {
  readonly at: PlaceSample;
  readonly crews: readonly CrewSample[];
  readonly size: number;
  readonly fieldsFirst: boolean;
  /** The trade the site asks for now; null without a site. */
  readonly asked: Trade | null;
}

/**
 * The order for a lodge after the player gave crew `crew` a trade, or with null let all of them follow the site. The
 * rule takes a trade for every crew or for none, so the others keep the one they have.
 */
export function tradesAfter(lodge: LodgeSample, crew: number, trade: Trade | null): Trade[] {
  if (trade === null) return [];
  return lodge.crews.filter((one) => !one.seasonal).map((one, index) => (index === crew ? trade : (one.named ?? one.trade ?? lodge.asked ?? trade)));
}
