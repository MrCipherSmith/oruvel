// The caravan that visits the town (decision D_visiting_caravan), as the interface shows it: the
// core's answer (`view.mission.visitors()`) with the words and the pictures that go with it. What
// it buys, at what price and how much, is the core's; nothing is decided here.

import type { ContentDb } from "@rc/content";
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

/** The drover's portrait for the head of the shop, and the picture of each kind of ware. While the kit has none, the interface draws a sign in its place. */
const FACE = "drover_face";
const WARE_PICTURES = { treat: ["goods", "dates"], pack_animal: ["people", "pack_donkey"] } as const;

export function visitorsSample(content: ContentDb, here: VisitorsAnswer | null, open: boolean, view: SimView, picture: KitPicture = () => null): VisitorsSample | null {
  if (here === null) return null;
  const { offer } = here;
  const warePicture = (ware: keyof typeof WARE_PICTURES): string | null => {
    const [category, id] = WARE_PICTURES[ware];
    return picture(category, id);
  };
  return {
    stage: here.stage, daysLeft: here.daysLeft, open: open && offer !== null, face: picture("people", FACE), offer,
    goods: (offer?.sells ?? []).map((sell) => {
      const good = content.goods[sell.good];
      return { id: good?.id ?? "", nameKey: good?.nameKey ?? "", picture: good === undefined ? null : picture("goods", good.id) };
    }),
    wares: (offer?.buys ?? []).map((buy) => ({ nameKey: `shop.ware.${buy.ware}`, picture: warePicture(buy.ware) })),
    treatLasts: spanOfDays(content, offer?.buys.find((buy) => buy.ware === "treat")?.days ?? 0),
    treatedDays: view.mission.treat()?.daysLeft ?? 0,
    lowPurse: view.city().lowFundsBelow,
  };
}
