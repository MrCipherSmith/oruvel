// The caravan that visits the town (decision D_visiting_caravan), as the interface shows it: the
// core's answer (`view.mission.visitors()`) with the words and the pictures that go with it. What
// it buys, at what price and how much, is the core's; nothing is decided here.

import type { ContentDb, MissionSpec, TextKey } from "@rc/content";
import { RUIN_RUBBLE, type SimView, type VisitorsAnswer, type WareOrderAnswer } from "@rc/sim-core";
import type { VisitorsSample } from "@rc/ui";

import { span } from "./townFacts";

/** Days as months where they make whole ones: "2 months", not "48 days". */
export const spanOfDays = (content: ContentDb, days: number): ReturnType<typeof span> => {
  const { daysPerMonth } = content.calendar;
  return days > 0 && days % daysPerMonth === 0 ? span("months", days / daysPerMonth) : span("days", days);
};

/** Looks a picture up in the kit (refbook/pictures.ts): null for one the kit does not have. */
export type KitPicture = (category: "goods" | "people", id: string) => string | null;

/** Who calls on a town, by the kind of their walker: their land, their portrait for the head of the shop, the shop's line, the end of the keys of their own words ("" for the first caller's, which have none), and the treat they sell. */
export interface Caller {
  readonly kind: string;
  readonly homeKey: TextKey;
  readonly face: string;
  readonly fromKey: TextKey;
  readonly words: "" | ".naveth" | ".soku";
  /** Name and picture of the good their treat is; the core knows only what it does. */
  readonly treat: { readonly nameKey: TextKey; readonly good: string };
}
const DATES: Caller["treat"] = { nameKey: "shop.ware.treat", good: "dates" };
const IMREL: Caller = { kind: "drover", homeKey: "ui.inspector.walker.imrel", face: "drover_face", fromKey: "shop.from", words: "", treat: DATES };
const NAVETH: Caller = { kind: "naveth_carter", homeKey: "mission.m01_first_furrow.town", face: "naveth_carter_face", fromKey: "shop.from.naveth", words: ".naveth", treat: DATES };
const SOKU: Caller = {
  kind: "soku_carter", homeKey: "mission.m02_clay_and_reed.town", face: "soku_carter_face", fromKey: "shop.from.soku", words: ".soku",
  treat: { nameKey: "shop.ware.treat.soku", good: "pottery" },
};
const CALLERS: readonly Caller[] = [IMREL, NAVETH, SOKU];

/** The caller whose walker is of this kind. */
export const callerBy = (content: ContentDb, walkerKind: number): Caller => CALLERS.find(({ kind }) => kind === content.walkers.kinds[walkerKind]?.id) ?? IMREL;

/** Whose visit this is, or was last, by the town's own terms (D_naveth_caravan). */
export const callerOf = (content: ContentDb, view: SimView): Caller => callerBy(content, view.mission.caller());

/** The names of the later towns whose caravan can be admitted to this one now: their mission is won and the core takes them (D_soku_bend_caravan). */
export const callersToAdmit = (mission: Pick<MissionSpec, "laterVisitors">, view: SimView, won: readonly string[]): readonly string[] =>
  mission.laterVisitors.map(({ from }) => from).filter((from) => won.includes(from) && view.mission.canAdmit(from) === null);

/** Whether a building that keeps food stands, by a road or not. */
function granaryStands(content: ContentDb, { buildings }: SimView): boolean {
  for (let slot = 0; slot < buildings.slots; slot++) {
    if (buildings.alive[slot] === 1 && buildings.ruin[slot] !== RUIN_RUBBLE && content.buildings[buildings.kind[slot] ?? -1]?.storage?.accepts.includes("food") === true) return true;
  }
  return false;
}

/** Rings for one that Naveth's order pays, with its tenths. */
const orderPrice = (order: WareOrderAnswer, good: number): number | null => {
  const row = order.goods.find((entry) => entry.good === good);
  return row === undefined ? null : row.ringsPerHundred / 100;
};

export function visitorsSample(content: ContentDb, here: VisitorsAnswer | null, open: boolean, view: SimView, picture: KitPicture = () => null): VisitorsSample | null {
  if (here === null) return null;
  const { offer } = here;
  const caller = callerOf(content, view);
  const order = view.mission.order();
  // An order that has all it was promised pays for nothing more.
  const wants = order !== null && (!order.answered || order.taken > order.sent);
  return {
    stage: here.stage, daysLeft: here.daysLeft, open: open && offer !== null, fromKey: caller.fromKey, face: picture("people", caller.face), offer,
    goods: (offer?.sells ?? []).map((sell) => {
      const good = content.goods[sell.good];
      return { id: good?.id ?? "", nameKey: good?.nameKey ?? "", picture: good === undefined ? null : picture("goods", good.id), ...(sell.forOrder ? { orderPays: wants ? orderPrice(order, sell.good) : null, orderWaits: wants && !order.answered } : {}) };
    }),
    wares: (offer?.buys ?? []).map((buy) => {
      // Without a picture in the kit the interface draws a sign in its place.
      if (buy.ware === "treat") return { nameKey: caller.treat.nameKey, picture: picture("goods", caller.treat.good) };
      if (buy.ware === "pack_animal") return { nameKey: "shop.ware.pack_animal", picture: picture("people", "pack_donkey") };
      const good = content.goods[buy.good];
      return { nameKey: good?.nameKey ?? "", picture: good === undefined ? null : picture("goods", good.id) };
    }),
    treatLasts: spanOfDays(content, offer?.buys.find((buy) => buy.ware === "treat")?.days ?? 0),
    ...(offer === null || granaryStands(content, view) ? {} : { noGranary: true }),
    treatedDays: view.mission.treat()?.daysLeft ?? 0,
    lowPurse: view.city().lowFundsBelow,
  };
}
