// Trade routes (PRD FR-TRAD-01 to 08): the partners of a mission, what they sell and buy, and when they come. The
// core: sim-core systems/trade/routes.ts.

/** How a partner's people come: with a caravan by land or with a boat. A building that receives them names the same word. */
export const ROUTE_KINDS = ["land", "river"] as const;
export type RouteKind = (typeof ROUTE_KINDS)[number];

/** One good a partner sells or buys. */
export interface TradeGoodDef {
  /** Index into `ContentDb.goods`. */
  readonly good: number;
  /** Rings for one unit. */
  readonly price: number;
  /** The most units in a calendar year. */
  readonly quota: number;
}

export interface TradeRouteDef {
  /** The plain id of the partner; it names the words, never a rule. */
  readonly partner: string;
  readonly kind: RouteKind;
  /** Rings to open it, once. */
  readonly cost: number;
  /** Indices of the months on whose first day a visit falls due, ascending. */
  readonly months: readonly number[];
  /** The most units one visit brings, and the most it takes away. */
  readonly load: number;
  /** Days a visit stays, the day of arriving counted. */
  readonly stayDays: number;
  /** What the town can buy from them, and sell to them; the first row goes first while the load lasts. */
  readonly sells: readonly TradeGoodDef[];
  readonly buys: readonly TradeGoodDef[];
}

/** A year in which one kind of route rests for some months. */
export interface RouteClosureDef {
  readonly kind: RouteKind;
  /** Calendar year, counted from 1, and the months in it, ascending. */
  readonly year: number;
  readonly months: readonly number[];
  /** Months before the first of them in which it is foretold. */
  readonly noticeMonths: number;
}

/** From the first day of a month on, a partner trades one good at another price (PRD FR-TRAD-06). It is foretold. */
export interface PriceChangeDef {
  readonly partner: string;
  /** "buys": what they pay the town; "sells": what the town pays them. */
  readonly side: "buys" | "sells";
  readonly good: number;
  /** Calendar year, counted from 1, and the month. */
  readonly year: number;
  readonly month: number;
  readonly price: number;
  /** Months before it in which it is foretold. */
  readonly noticeMonths: number;
  /** Names the words of why; never a rule. */
  readonly why: string;
}

export interface TradeDef {
  readonly routes: readonly TradeRouteDef[];
  readonly closures: readonly RouteClosureDef[];
  /** In the order of their dates. */
  readonly priceChanges: readonly PriceChangeDef[];
}
