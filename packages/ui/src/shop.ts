// The caravan that visits the town (D_visiting_caravan), as the interface knows it: what the
// shell says of the visit, and what the player has chosen in the shop so far.
//
// NO NUMBER HERE IS A RULE. The sums, how far each row can go and what a sale leaves come from
// the core's pure `quoteDeal`, which the shell hands over (`GuidanceBridge.quoteDeal`); it is asked
// again at every press of an arrow, on the offer the core gave out. The amounts are interface state alone: nothing of the town changes before the deal is
// closed, and what was chosen is forgotten when the shop is closed.

import { computed, signal } from "@preact/signals";
import type { TextKey } from "@rc/content";
import type { DealQuote, DealSellRow, OfferBuy, OfferSell, VisitorOffer, WareKind } from "@rc/sim-core";

import type { TextParam, TextParams } from "./text/format";
import { num } from "./text/runtime";

/** A good they buy: `orderPays` holds the rings for one that Naveth's order would still pay, null when it takes none now; `orderWaits`: that order has no answer yet. */
export interface SoldGood {
  readonly id: string;
  readonly nameKey: TextKey;
  readonly picture: string | null;
  readonly orderPays?: number | null;
  readonly orderWaits?: boolean;
}

export interface VisitorsSample {
  readonly stage: "coming" | "standing" | "leaving";
  /** Days they still stand here, today among them; 0 unless they stand. */
  readonly daysLeft: number;
  /** The shop lies open: only while they stand. The clock stands while it does. */
  readonly open: boolean;
  /** Where they come from: the line over the shop's name. */
  readonly fromKey: TextKey;
  /** The picture of the drover, or null. */
  readonly face: string | null;
  /** What they buy and sell, their purse and ours; null unless they stand. */
  readonly offer: VisitorOffer | null;
  /** A row's good by its id, its name and its picture (null: a drawn sign), in the order of `offer.sells`. */
  readonly goods: readonly SoldGood[];
  /** The same for `offer.buys`. */
  readonly wares: readonly { readonly nameKey: TextKey; readonly picture: string | null }[];
  /** How long one treat lasts, in words. */
  readonly treatLasts: TextParam;
  /** True while no granary stands: bread and donkeys then have no place, and that is another matter than a full granary. */
  readonly noGranary?: boolean;
  /** Days for which some residents still have an earlier treat; 0 for nobody. */
  readonly treatedDays: number;
  /** Rings under which the Council calls the purse low: buying below it is warned of. */
  readonly lowPurse: number;
}

export const visitors = signal<VisitorsSample | null>(null);
/** Units chosen, per row. */
export const chosenSell = signal<readonly number[]>([]);
export const chosenBuy = signal<readonly number[]>([]);

export type ShopSide = "sell" | "buy";

const NO_OFFER: VisitorOffer = { theirs: 0, ours: 0, owed: 0, sells: [], buys: [] };
export const offerNow = computed<VisitorOffer>(() => visitors.value?.offer ?? NO_OFFER);

export type DealQuoter = (offer: VisitorOffer, sell: readonly number[], buy: readonly number[]) => DealQuote;
const NO_DEAL: DealQuote = { sells: [], buys: [], sold: 0, bought: 0, balance: 0, oursAfter: 0, theirsAfter: 0, problem: "nothing", missing: 0 };
const quoter = signal<DealQuoter | null>(null);
/** The rule that prices a deal, from the shell; null takes it away. */
export function connectDealQuoter(next: DealQuoter | null): void {
  quoter.value = next;
}
export const dealNow = computed<DealQuote>(() => quoter.value?.(offerNow.value, chosenSell.value, chosenBuy.value) ?? NO_DEAL);
export const shopOpen = computed<boolean>(() => visitors.value?.open === true && visitors.value.offer !== null && quoter.value !== null);

export function clearDeal(): void {
  chosenSell.value = [];
  chosenBuy.value = [];
}

/** The most digits a typed amount can have: more than any store holds. */
const TYPED_DIGITS = 5;
export const STEP_TEN = 10;
/** Rows that can trade more than this get the arrows for ten. */
const TENS_FROM = 20;

/** The most a row could trade if the other side of the deal helped: decides whether it gets arrows for ten, so that they do not come and go. */
function reach(offer: VisitorOffer, side: ShopSide, row: number): number {
  if (side === "buy") return offer.buys[row]?.room ?? 0;
  const sell = offer.sells[row];
  if (sell === undefined) return 0;
  const theirMost = offer.theirs + offer.buys.reduce((sum, ware) => sum + ware.price * ware.room, 0);
  return Math.min(sell.inStore, Math.floor(theirMost / Math.max(1, sell.price)));
}
export const hasTens = (offer: VisitorOffer, side: ShopSide, row: number): boolean => reach(offer, side, row) > TENS_FROM;

const chosen = (side: ShopSide): typeof chosenSell => (side === "sell" ? chosenSell : chosenBuy);
export const unitsOf = (side: ShopSide, row: number): number => chosen(side).value[row] ?? 0;

function put(side: ShopSide, row: number, units: number): void {
  const rows = side === "sell" ? offerNow.value.sells.length : offerNow.value.buys.length;
  chosen(side).value = Array.from({ length: rows }, (_, i) => (i === row ? units : (chosen(side).value[i] ?? 0)));
}

/** A row's quote with everything as it is chosen now. */
const quoted = (side: ShopSide, row: number) => (side === "sell" ? dealNow.value.sells[row] : dealNow.value.buys[row]);

/**
 * A press of an arrow. It stops at the row's own most and at none: ten more where only three fit
 * take the three. A row that another one has left over its limit can always come down.
 */
export function stepRow(side: ShopSide, row: number, by: number): void {
  const now = quoted(side, row);
  if (now === undefined) return;
  put(side, row, by > 0 ? Math.max(now.units, Math.min(now.most, now.units + by)) : Math.max(0, now.units + by));
}

/** "All": for a good of ours down to what the town needs, for a ware as many as it can take and pay. */
export function takeAll(side: ShopSide, row: number): void {
  const now = quoted(side, row);
  if (now !== undefined) put(side, row, now.all);
}

export function clearRow(side: ShopSide, row: number): void {
  put(side, row, 0);
}

/** A number typed into a row. It stands as it was typed: what does not fit is said under it, and the deal waits. */
export function typeAmount(side: ShopSide, row: number, text: string): void {
  const digits = text.replace(/\D/g, "").slice(0, TYPED_DIGITS);
  put(side, row, digits === "" ? 0 : Number(digits));
}

/** The one sentence under a row. "over": the row cannot stay so. "warn": it can, and has a price. "plain": how things are. */
export interface RowNote {
  readonly tone: "over" | "warn" | "plain";
  readonly key: TextKey;
  readonly params?: TextParams;
}

/** What their purse still pays for, once it is this near its end. */
const NEAR_END = 10;

/** Household ware: why "all" is none, or who pays more for it (D_naveth_buys_wares). */
function wareNote(ours: OfferSell, now: DealSellRow, good: SoldGood | undefined): RowNote | null {
  // The Council's deed is worth more than all they could pay, and the ware stays in the town.
  if (now.units === 0 && now.all === 0 && ours.goal > 0) return { tone: "plain", key: "shop.spare.step", params: { units: ours.goal } };
  const pays = good?.orderPays ?? null;
  const forHomes = ours.inStore <= ours.homes;
  if (pays !== null && !forHomes && (good?.orderWaits === true || now.all === 0)) return { tone: "plain", key: "shop.order.first", params: { rings: num(pays, { fractionDigits: Number.isInteger(pays) ? 0 : 1 }) } };
  return now.units === 0 && now.all === 0 ? { tone: "plain", key: "shop.spare.homes" } : null;
}

export function sellNote(offer: VisitorOffer, deal: DealQuote, row: number, good?: SoldGood): RowNote | null {
  const ours = offer.sells[row];
  const now = deal.sells[row];
  if (ours === undefined || now === undefined) return null;
  if (now.limit === "otherWay" && (now.units > 0 || ours.inStore > 0)) return { tone: now.units > 0 ? "over" : "plain", key: "shop.otherWay.sell" };
  if (now.units > now.most) {
    return now.limit === "store" ? { tone: "over", key: ours.food ? "shop.over.store" : "shop.over.store.ware", params: { count: now.most } } : { tone: "over", key: "shop.over.theirPurse", params: { count: now.most } };
  }
  if (now.short !== null) return { tone: "warn", key: now.short.of === "goal" && !ours.food ? "shop.short.goal.ware" : `shop.short.${now.short.of}`, params: { left: now.left, units: now.short.units } };
  if (ours.inStore === 0) return { tone: "plain", key: ours.food ? "shop.store.empty" : "shop.store.empty.ware" };
  const more = now.most - now.units;
  if (now.limit === "theirPurse" && more === 0) return { tone: "plain", key: "shop.limit.theirPurse.none" };
  const own = ours.food ? null : wareNote(ours, now, good);
  if (own !== null) return own;
  if (now.units === 0 && now.all === 0) return { tone: "plain", key: ours.beyond > 0 && ours.inStore > ours.eaten ? "shop.spare.beyond" : "shop.spare.none" };
  if (now.units > 0 && now.limit === "theirPurse" && more < NEAR_END) return { tone: "plain", key: "shop.limit.theirPurse", params: { count: more } };
  if (now.units > 0 && now.units === now.all) return { tone: "plain", key: "shop.spare.all" };
  return null;
}

/** True for a good of which there is none: its row says so and has no arrows, so that on a phone what can be done stands higher (D_fair_caravan_prices). */
export const isEmptyRow = (offer: VisitorOffer, deal: DealQuote, row: number): boolean => offer.sells[row]?.inStore === 0 && (deal.sells[row]?.units ?? 0) === 0;

/** The rows of our goods in the order in which they are shown: what there is first, what there is none of after it. The clock stands while the shop is open, so no row moves. */
export const sellOrder = (offer: VisitorOffer): readonly number[] => {
  const rows = offer.sells.map((_, row) => row);
  return [...rows.filter((row) => offer.sells[row]?.inStore !== 0), ...rows.filter((row) => offer.sells[row]?.inStore === 0)];
};

/** What is left to spend: our rings, nothing of a purse in debt, and what the sale brings. */
const freeRings = (offer: VisitorOffer, deal: DealQuote): number => Math.max(0, offer.ours) + deal.balance;

/** Bread: more of it than the town will eat is allowed and said, for the rings are missing elsewhere (D_naveth_caravan). */
function goodNote({ load, room, need }: OfferBuy, units: number, noGranary: boolean): RowNote | null {
  if (load > 0 && noGranary) return { tone: "plain", key: "shop.noGranary.good" };
  if (units > need) return { tone: "warn", key: "shop.beyond.good", params: { count: units - need } };
  if (load === 0) return { tone: "plain", key: "shop.load.none" };
  if (room === 0) return { tone: "plain", key: "shop.room.good.none" };
  if (units > 0 && units === need) return { tone: "plain", key: "shop.need.good" };
  if (units > 0 && units === room) return { tone: "plain", key: room === load ? "shop.load.all" : "shop.room.good.last" };
  return null;
}

/**
 * `treatedDays`: how long the treat still lasts for those who had one. `lowPurse`: a deal that costs
 * more than it brings and leaves less than this is warned of under the last ware chosen. Rings come
 * in slowly once the Council's deeds are paid, and a town that has none left cannot build up again
 * after a fire: the settler lost towns that way (docs/planning/visiting-caravan.md, section 9).
 * `noGranary`: none stands, so nothing is "full" and no donkey is "in every granary" (breaker D-9 of mission 2).
 */
export function buyNote(offer: VisitorOffer, deal: DealQuote, row: number, treatedDays = 0, lowPurse = 0, noGranary = false): RowNote | null {
  const ware = offer.buys[row];
  const now = deal.buys[row];
  if (ware === undefined || now === undefined) return null;
  const good = ware.ware === "good";
  if (now.limit === "otherWay") return { tone: now.units > 0 ? "over" : "plain", key: "shop.otherWay.buy" };
  if (good && now.units > ware.load) return { tone: "over", key: "shop.over.load", params: { count: ware.load } };
  if (now.units > ware.room && noGranary && ware.ware !== "treat") return { tone: "over", key: `shop.noGranary.${ware.ware}` };
  if (now.units > ware.room) return { tone: "over", key: `shop.over.room.${ware.ware}`, params: { count: ware.room } };
  // A debt is no matter of a few rings: with nothing sold there is nothing to buy with. What would bring some is said.
  if (offer.ours < 0 && deal.sold === 0 && ware.room > 0) {
    const key = offer.sells.length === 0 ? "shop.ours.debt" : offer.sells.some((sell) => sell.inStore > 0) ? "shop.ours.debt.sell" : offer.sells.every((sell) => sell.food) ? "shop.ours.debt" : "shop.ours.debt.none";
    return { tone: now.units > 0 ? "over" : "plain", key };
  }
  if (now.units > now.most) return { tone: "over", key: "shop.over.ourPurse", params: { count: -freeRings(offer, deal) } };
  const last = deal.buys.every((other, i) => i <= row || other.units === 0);
  if (now.units > 0 && last && deal.balance < 0 && deal.oursAfter < lowPurse) return { tone: "warn", key: "shop.short.ours", params: { left: deal.oursAfter } };
  if (now.units === now.most && now.most < ware.room) return { tone: "plain", key: now.units === 0 ? "shop.over.ourPurse" : "shop.next.ourPurse", params: { count: ware.price - freeRings(offer, deal) } };
  if (good) return goodNote(ware, now.units, noGranary);
  if (noGranary && ware.ware === "pack_animal") return { tone: "plain", key: "shop.noGranary.pack_animal" };
  if (ware.room === 0) return ware.ware === "treat" && treatedDays > 0 ? { tone: "plain", key: "shop.room.treat.all", params: { days: { key: "guide.span.days", count: treatedDays } } } : { tone: "plain", key: `shop.room.${ware.ware}.none` };
  if (ware.ware === "treat") return null;
  const free = ware.room - now.units;
  return { tone: "plain", key: free === 0 ? "shop.room.pack_animal.last" : now.units > 0 ? "shop.room.pack_animal.more" : "shop.room.pack_animal", params: { count: free } };
}

/** The name over our purse: a debt is called one, and what the deal does to it (D_naveth_buys_wares). `after` null: nothing that can be had is chosen. */
export function purseKey(before: number, after: number | null): TextKey {
  if (before >= 0) return "shop.purse.ours";
  return after === null || after <= before ? "shop.purse.ours.debt" : after < 0 ? "shop.purse.ours.less" : "shop.purse.ours.clear";
}

/** What the command takes: the rows with something in them. */
export function dealCommand(sample: VisitorsSample, deal: DealQuote): { readonly sell: readonly { readonly good: string; readonly units: number }[]; readonly buy: readonly { readonly ware: WareKind; readonly units: number }[] } {
  return {
    sell: sample.goods.flatMap(({ id }, i) => ((deal.sells[i]?.units ?? 0) > 0 ? [{ good: id, units: deal.sells[i]?.units ?? 0 }] : [])),
    buy: (sample.offer?.buys ?? []).flatMap(({ ware }, i) => ((deal.buys[i]?.units ?? 0) > 0 ? [{ ware, units: deal.buys[i]?.units ?? 0 }] : [])),
  };
}

/** A new sample of the visit. What was chosen is forgotten whenever the shop is not open. */
export function applyVisitors(next: VisitorsSample | null): void {
  if (JSON.stringify(visitors.peek()) !== JSON.stringify(next)) visitors.value = next;
  if (next?.open !== true && (chosenSell.peek().length > 0 || chosenBuy.peek().length > 0)) clearDeal();
}
