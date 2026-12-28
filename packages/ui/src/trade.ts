// Trade with the towns of the valley and what they ask for, as two pages of the town's sheet show them
// (D_trade_pages). Numbers and text keys only, as everywhere in the bridge: what the rules would let go
// or come is the core's own answer, and the shell puts it into lines.

import { signal } from "@preact/signals";
import type { TextKey } from "@rc/content";

import type { ReasonLine, ToolChoice } from "./bridge";

/** What may be done with a good in trade, as the command names it. */
export type TradeRule = "none" | "import" | "export";

/** One good a partner sells or buys. */
export interface PartnerGoodSample {
  readonly good: string;
  readonly nameKey: TextKey;
  readonly picture: string | null;
  /** Rings for one unit. */
  readonly price: number;
  /** What it will be from the first day of a month on, once that is foretold. */
  readonly next: { readonly price: number; readonly month: TextKey } | null;
  /** Units they still trade this year, of `quota`. */
  readonly left: number;
  readonly quota: number;
  /** Units of the next year, once it is known that they will be others. */
  readonly nextQuota?: number;
}

export interface PartnerSample {
  readonly id: string;
  readonly nameKey: TextKey;
  readonly kind: "land" | "river";
  readonly open: boolean;
  /** Rings to open the route, once. */
  readonly cost: number;
  /** Where it stands, short enough for a row: the price of the route, the days until they come, or that they are here. */
  readonly state: ReasonLine;
  readonly here: boolean;
  /** Months in which they come, and the most units of one visit each way. */
  readonly months: readonly TextKey[];
  readonly load: number;
  readonly sells: readonly PartnerGoodSample[];
  readonly buys: readonly PartnerGoodSample[];
  /** What keeps the route from opening, or an open one from trading; null when nothing does. */
  readonly hold: ReasonLine | null;
  /** The building that would mend it, when it can be built here. */
  readonly build: { readonly choice: ToolChoice; readonly nameKey: TextKey } | null;
}

/** The rule of one good, for the whole town and not for a partner. */
export interface TradeGoodSample {
  readonly good: string;
  readonly nameKey: TextKey;
  readonly picture: string | null;
  readonly stored: number;
  /** Units given in a promise and not sent yet: they are not sold. */
  readonly promised: number;
  /** The rules that make sense for it: "none", and one or both of the others. */
  readonly choices: readonly TradeRule[];
  readonly rule: TradeRule;
  readonly units: number;
  /** The number a rule starts with when it is chosen. */
  readonly first: { readonly import: number; readonly export: number };
  /** What the rule does as the stores stand; null without one. */
  readonly now: ReasonLine | null;
}

export interface TradeSample {
  readonly partners: readonly PartnerSample[];
  /** The partner whose words are open when the player chose none; null: the first. */
  readonly next: string | null;
  readonly goods: readonly TradeGoodSample[];
  /** Rings of this calendar year. */
  readonly sold: number;
  readonly bought: number;
  /** What stands in the way of buying, a purse in debt or one that is nearly empty; and what the rules to sell would do to the town's bread. */
  readonly faults: readonly ReasonLine[];
  /** The gift of a Keeper that makes partners pay more; null without one. */
  readonly gift: ReasonLine | null;
  /** By how many units one press changes a rule. */
  readonly step: number;
}

/** What a neighbour asks for, put or taken on. */
export interface OpenRequestSample {
  readonly fromKey: TextKey;
  readonly goodKey: TextKey;
  readonly picture: string | null;
  readonly units: number;
  readonly sent: number;
  readonly stored: number;
  /** Units one press would send. */
  readonly ready: number;
  /** Rings for all of it. */
  readonly rings: number;
  readonly taken: boolean;
  readonly daysToAnswer: number;
  readonly daysLeft: number;
  /** Why nothing can be sent now, or null. */
  readonly blocked: ReasonLine | null;
}

export interface RequestsSample {
  readonly open: OpenRequestSample | null;
  /** Promises that were kept and broken. */
  readonly kept: number;
  readonly broken: number;
  /** More were broken than kept: the Council holds back its gift in need. */
  readonly withheld: boolean;
}

/** The partner whose words are open, by the player's own press; null: the one the sample names; "": none. */
export const openPartner = signal<string | null>(null);
