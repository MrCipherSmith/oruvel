// The caravan that visits the town (decision D_visiting_caravan), as the interface shows it: the
// core's answer (`view.mission.visitors()`) with the words and the pictures that go with it. What
// it buys, at what price and how much, is the core's; nothing is decided here.

import type { ContentDb, TextKey } from "@rc/content";
import type { SimView, VisitorsAnswer } from "@rc/sim-core";
import type { VisitorsSample } from "@rc/ui";

import { span } from "./townFacts";

/** Days as months where they make whole ones: "2 months", not "48 days". */
export const spanOfDays = (content: ContentDb, days: number): ReturnType<typeof span> => {
  const { daysPerMonth } = content.calendar;
  return days > 0 && days % daysPerMonth === 0 ? span("months", days / daysPerMonth) : span("days", days);
};

/** Looks a picture up in the kit (refbook/pictures.ts): null for one the kit does not have. */
export type KitPicture = (category: "goods" | "people", id: string) => string | null;

/** Who calls on a town, by the kind of their walker: their land, their portrait for the head of the shop, the shop's line, and the end of the keys of their own words ("" for the first caller's, which have none). */
export interface Caller {
  readonly homeKey: TextKey;
  readonly face: string;
  readonly fromKey: TextKey;
  readonly words: "" | ".naveth";
}
const IMREL: Caller = { homeKey: "ui.inspector.walker.imrel", face: "drover_face", fromKey: "shop.from", words: "" };
const NAVETH: Caller = { homeKey: "mission.m01_first_furrow.town", face: "naveth_carter_face", fromKey: "shop.from.naveth", words: ".naveth" };
const CALLERS: Readonly<Record<string, Caller>> = { drover: IMREL, naveth_carter: NAVETH };

/** The caller of this town, by the terms the town was founded with (D_naveth_caravan). */
export const callerOf = (content: ContentDb, view: SimView): Caller => CALLERS[content.walkers.kinds[view.mission.caller()]?.id ?? ""] ?? IMREL;

/** The picture of each kind of ware; a good has its own. While the kit has none, the interface draws a sign in its place. */
const WARE_PICTURES = { treat: ["goods", "dates"], pack_animal: ["people", "pack_donkey"] } as const;

export function visitorsSample(content: ContentDb, here: VisitorsAnswer | null, open: boolean, view: SimView, picture: KitPicture = () => null): VisitorsSample | null {
  if (here === null) return null;
  const { offer } = here;
  const caller = callerOf(content, view);
  const warePicture = (ware: keyof typeof WARE_PICTURES): string | null => {
    const [category, id] = WARE_PICTURES[ware];
    return picture(category, id);
  };
  return {
    stage: here.stage, daysLeft: here.daysLeft, open: open && offer !== null, fromKey: caller.fromKey, face: picture("people", caller.face), offer,
    goods: (offer?.sells ?? []).map((sell) => {
      const good = content.goods[sell.good];
      return { id: good?.id ?? "", nameKey: good?.nameKey ?? "", picture: good === undefined ? null : picture("goods", good.id) };
    }),
    wares: (offer?.buys ?? []).map((buy) => {
      if (buy.ware !== "good") return { nameKey: `shop.ware.${buy.ware}`, picture: warePicture(buy.ware) };
      const good = content.goods[buy.good];
      return { nameKey: good?.nameKey ?? "", picture: good === undefined ? null : picture("goods", good.id) };
    }),
    treatLasts: spanOfDays(content, offer?.buys.find((buy) => buy.ware === "treat")?.days ?? 0),
    treatedDays: view.mission.treat()?.daysLeft ?? 0,
    lowPurse: view.city().lowFundsBelow,
  };
}
