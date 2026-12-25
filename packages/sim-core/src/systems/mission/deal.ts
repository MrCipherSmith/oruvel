// What a deal with a visiting caravan comes to (decision D_visiting_caravan): the sums, how far
// each row can go and what holds it, and what a sale leaves in the stores. ONE pure function on a
// plain offer: the command asks it whether a deal can be closed (systems/mission/visitors.ts), the
// view hands the offer out, and the page asks it again at every press of an arrow. So the page can
// never show a sum the rules would not pay.
//
// THE PURSES. Both sides pay out of what the other side pays them in the same deal: "sell, then
// buy" is one act. Theirs may never fall below nothing. Ours may not fall below nothing by the
// deal; a purse in debt already may still sell, and buy for what the sale brings.
//
// THE RESERVE of a good we sell is what the town eats until the next harvest, and on top of it what
// a goal still to be reached and a request of the Council taken on ask to have in store. "All" stops
// there. One may go below it: the row then says for what it falls short, the bread first.
//
// THE NEED is the other side of it, for food they sell us: what the town will eat until the next harvest
// is in, less all the food it has. "All" stops there as well: rings put into bread nobody lacks are missing
// for lots and workshops, and the towns that bought all they could were won far later or not at all
// (decision D_naveth_caravan). One may buy more; the row then says so.
import type { WareKind } from "./visitor-state";

/** A good they buy from us. */
export interface OfferSell {
  /** Index into `ContentDb.goods`. */
  readonly good: number;
  readonly price: number;
  readonly inStore: number;
  /** The three parts of the reserve, in units. */
  readonly eaten: number;
  readonly goal: number;
  readonly question: number;
}

/** A ware they sell us. */
export interface OfferBuy {
  readonly ware: WareKind;
  readonly price: number;
  /** How many the town can take now: a jar for everybody without a treat, an animal for every store without one, and of a good what the stores have room for and the caravan still carries. */
  readonly room: number;
  /** "treat": residents one treats, the mood when all were, and the days it lasts. */
  readonly residents: number;
  readonly mood: number;
  readonly days: number;
  /** "pack_animal": hands a store needs without one and with one. */
  readonly handsWithout: number;
  readonly handsWith: number;
  /** "good": index into `ContentDb.goods` (else -1), units they still carry, and units the town lacks until the next harvest is in. */
  readonly good: number;
  readonly load: number;
  readonly need: number;
}

export interface VisitorOffer {
  readonly theirs: number;
  readonly ours: number;
  readonly sells: readonly OfferSell[];
  readonly buys: readonly OfferBuy[];
}

/** What holds a row at its `most`; "load": they carry no more. */
export type DealLimit = "store" | "room" | "load" | "theirPurse" | "ourPurse";
/** Why a deal cannot be closed, in the order in which it is asked. */
export type DealProblem = "nothing" | "store" | "load" | "room" | "theirPurse" | "ourPurse";

export interface DealRow {
  readonly units: number;
  readonly sum: number;
  /** The most units with the other rows as they are; what they already hold is counted. */
  readonly most: number;
  readonly limit: DealLimit;
  /** What "all" chooses: never beyond `most`, for a good of ours never into the reserve, and of food never more than the town lacks. */
  readonly all: number;
}

export interface DealSellRow extends DealRow {
  /** Units left in the stores, and what they fall short for, or null. */
  readonly left: number;
  readonly short: { readonly of: "bread" | "goal" | "question"; readonly units: number } | null;
}

export interface DealQuote {
  readonly sells: readonly DealSellRow[];
  readonly buys: readonly DealRow[];
  /** Rings we get, rings we pay, and the first less the second. */
  readonly sold: number;
  readonly bought: number;
  readonly balance: number;
  readonly oursAfter: number;
  readonly theirsAfter: number;
  /** Null when the deal can be closed. */
  readonly problem: DealProblem | null;
  /** Rings that are missing for "theirPurse" and "ourPurse". */
  readonly missing: number;
}

const least = (a: number, b: number): number => (a < b ? a : b);
const notBelowZero = (a: number): number => (a > 0 ? a : 0);

/** `sell` and `buy` hold units per row of the offer; a row that is missing counts as 0. */
export function quoteDeal(offer: VisitorOffer, sell: readonly number[], buy: readonly number[]): DealQuote {
  let sold = 0;
  let bought = 0;
  let any = false;
  let overStore = false;
  let overLoad = false;
  let overRoom = false;
  for (let i = 0; i < offer.sells.length; i++) {
    const row = offer.sells[i] as OfferSell;
    const units = sell[i] ?? 0;
    if (units > 0) any = true;
    if (units > row.inStore) overStore = true;
    sold += units * row.price;
  }
  for (let i = 0; i < offer.buys.length; i++) {
    const row = offer.buys[i] as OfferBuy;
    const units = buy[i] ?? 0;
    if (units > 0) any = true;
    if (row.ware === "good" && units > row.load) overLoad = true;
    else if (units > row.room) overRoom = true;
    bought += units * row.price;
  }
  const oursAfter = offer.ours + sold - bought;
  const theirsAfter = offer.theirs - sold + bought;
  // What we can spend: our rings, or nothing of a purse in debt, and what the sale brings.
  const oursFree = notBelowZero(offer.ours) + sold - bought;
  const sells = offer.sells.map((row, i): DealSellRow => {
    const units = sell[i] ?? 0;
    const sum = units * row.price;
    const byPurse = notBelowZero(((theirsAfter + sum) / row.price) | 0);
    const most = least(row.inStore, byPurse);
    const spare = notBelowZero(row.inStore - row.eaten - row.goal - row.question);
    const left = row.inStore - units;
    const forBread = row.eaten - left;
    const forGoal = forBread + row.goal;
    const forQuestion = forGoal + row.question;
    const short = units === 0 ? null
      : forBread > 0 ? { of: "bread" as const, units: forBread }
        : row.goal > 0 && forGoal > 0 ? { of: "goal" as const, units: forGoal }
          : row.question > 0 && forQuestion > 0 ? { of: "question" as const, units: forQuestion } : null;
    return { units, sum, most, limit: byPurse < row.inStore ? "theirPurse" : "store", all: least(spare, most), left, short };
  });
  const buys = offer.buys.map((row, i): DealRow => {
    const units = buy[i] ?? 0;
    const sum = units * row.price;
    const byPurse = notBelowZero(((oursFree + sum) / row.price) | 0);
    const most = least(row.room, byPurse);
    return { units, sum, most, limit: byPurse < row.room ? "ourPurse" : row.ware === "good" && row.room === row.load ? "load" : "room", all: row.ware === "good" ? least(most, row.need) : most };
  });
  const problem: DealProblem | null = !any ? "nothing" : overStore ? "store" : overLoad ? "load" : overRoom ? "room" : theirsAfter < 0 ? "theirPurse" : oursFree < 0 ? "ourPurse" : null;
  return {
    sells, buys, sold, bought, balance: sold - bought, oursAfter, theirsAfter, problem,
    missing: problem === "theirPurse" ? -theirsAfter : problem === "ourPurse" ? -oursFree : 0,
  };
}
