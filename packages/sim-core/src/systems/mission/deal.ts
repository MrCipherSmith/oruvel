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
// there. One may go below it: the row then says for what it falls short, the bread first. IN A TOWN THAT PAYS ITS OWN WAY
// "all" also leaves bread for the months after that harvest (`beyond`, tunable saleReserveMonths; decision D_fair_caravan_prices): such a town can more than
// double between two harvests, and towns that sold down to the next one starved in the year after.
//
// HOUSEHOLD WARE (decision D_naveth_buys_wares) has a reserve of its own: what the homes that use it lack
// until their larders are full, what a deed the Council still pays for asks to have in store, and what is still
// owed on Naveth's order that was taken on. The order is filled by any mix, so it holds back of one ware only
// what the others, as they are chosen in this deal, do not cover. NOTHING IS HELD BACK FOR WHAT CANNOT BE DONE: without a court
// no basket gets to a home, and without a store neither the deed nor the order can be met. A town in debt that has a
// workshop and nothing else would be told to wait for a yard it cannot pay.
//
// THE NEED is the other side of it, for food they sell us: what the town will eat until the next harvest
// is in, less all the food it has. "All" stops there as well: rings put into bread nobody lacks are missing
// for lots and workshops, and the towns that bought all they could were won far later or not at all
// (decision D_naveth_caravan). One may buy more; the row then says so.
//
// THE SAME GOOD GOES ONE WAY IN A DEAL (decision D_fair_caravan_prices). Whoever sells barley and buys it too has two rows
// for it. While one of them holds anything the other is shut, and a command with both is refused: such a deal would only
// lose the town rings, and nobody means it.
import type { WareKind } from "./visitor-state";

/** A good they buy from us. */
export interface OfferSell {
  /** Index into `ContentDb.goods`. */
  readonly good: number;
  readonly price: number;
  /** True for what is eaten; false for household ware, which has the other parts of the reserve. */
  readonly food: boolean;
  /** Units they can have: food from the stores; household ware from workshops and courts as well. */
  readonly inStore: number;
  /** Those units by where they lie: stores, workshops, courts. */
  readonly at: readonly [number, number, number];
  /** The parts of the reserve, in units. */
  readonly eaten: number;
  /** Food in a town that pays its own way: what the town eats in the months after that harvest, in case it is poor or the town grows. */
  readonly beyond: number;
  /** Household ware: what the homes that use it lack until their larders are full; 0 for food, and where no court brings it to them. */
  readonly homes: number;
  /** Household ware: true when the town has a court that can bring it to the homes. */
  readonly carried: boolean;
  readonly goal: number;
  readonly question: number;
  /** True for a good that fills Naveth's order (`VisitorOffer.owed`) in a town with a store for it, from which alone an order goes out. */
  readonly forOrder: boolean;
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
  /** Units still owed on Naveth's order that was taken on; 0 without one. */
  readonly owed: number;
  readonly sells: readonly OfferSell[];
  readonly buys: readonly OfferBuy[];
}

/** What holds a row at its `most`; "load": they carry no more; "otherWay": the same good goes the other way in this deal. */
export type DealLimit = "otherWay" | "store" | "room" | "load" | "theirPurse" | "ourPurse";
/** Why a deal cannot be closed, in the order in which it is asked. */
export type DealProblem = "nothing" | "otherWay" | "store" | "load" | "room" | "theirPurse" | "ourPurse";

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
  readonly short: { readonly of: "bread" | "beyond" | "homes" | "goal" | "question" | "order"; readonly units: number } | null;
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
  let bothWays = false;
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
    if (units > 0 && row.ware === "good" && offer.sells.some((other, k) => other.good === row.good && (sell[k] ?? 0) > 0)) bothWays = true;
    if (row.ware === "good" && units > row.load) overLoad = true;
    else if (units > row.room) overRoom = true;
    bought += units * row.price;
  }
  const oursAfter = offer.ours + sold - bought;
  const theirsAfter = offer.theirs - sold + bought;
  // What we can spend: our rings, or nothing of a purse in debt, and what the sale brings.
  const oursFree = notBelowZero(offer.ours) + sold - bought;
  // What every row leaves for the order beyond its own homes, as it is chosen now.
  const leaves = offer.sells.map((row, i) => (row.forOrder ? notBelowZero(row.inStore - row.homes - (sell[i] ?? 0)) : 0));
  const leftForOrder = leaves.reduce((all, units) => all + units, 0);
  const sells = offer.sells.map((row, i): DealSellRow => {
    const units = sell[i] ?? 0;
    const sum = units * row.price;
    const byPurse = notBelowZero(((theirsAfter + sum) / row.price) | 0);
    const shut = offer.buys.some((other, k) => other.ware === "good" && other.good === row.good && (buy[k] ?? 0) > 0);
    const most = shut ? 0 : least(row.inStore, byPurse);
    const order = row.forOrder ? notBelowZero(offer.owed - leftForOrder + (leaves[i] as number)) : 0;
    const spare = notBelowZero(row.inStore - row.eaten - row.beyond - row.homes - row.goal - row.question - order);
    const left = row.inStore - units;
    // The reserve part by part, the first need first: what is left falls short for the first it does not reach.
    let reserve = 0;
    let short: DealSellRow["short"] = null;
    for (const [of, part] of [["bread", row.eaten], ["beyond", row.beyond], ["homes", row.homes], ["goal", row.goal], ["question", row.question], ["order", order]] as const) {
      reserve += part;
      if (short === null && units > 0 && part > 0 && reserve > left) short = { of, units: reserve - left };
    }
    return { units, sum, most, limit: shut ? "otherWay" : byPurse < row.inStore ? "theirPurse" : "store", all: least(spare, most), left, short };
  });
  const buys = offer.buys.map((row, i): DealRow => {
    const units = buy[i] ?? 0;
    const sum = units * row.price;
    const byPurse = notBelowZero(((oursFree + sum) / row.price) | 0);
    const shut = row.ware === "good" && offer.sells.some((other, k) => other.good === row.good && (sell[k] ?? 0) > 0);
    const most = shut ? 0 : least(row.room, byPurse);
    return { units, sum, most, limit: shut ? "otherWay" : byPurse < row.room ? "ourPurse" : row.ware === "good" && row.room === row.load ? "load" : "room", all: row.ware === "good" ? least(most, row.need) : most };
  });
  const problem: DealProblem | null = !any ? "nothing" : bothWays ? "otherWay" : overStore ? "store" : overLoad ? "load" : overRoom ? "room" : theirsAfter < 0 ? "theirPurse" : oursFree < 0 ? "ourPurse" : null;
  return {
    sells, buys, sold, bought, balance: sold - bought, oursAfter, theirsAfter, problem,
    missing: problem === "theirPurse" ? -theirsAfter : problem === "ourPurse" ? -oursFree : 0,
  };
}
