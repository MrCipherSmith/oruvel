// What the Herald says about people who are born and grow old in the town (D_families_and_ages): that the
// town may raise its own, that it began to, the first child, and at each turn of the year in one quiet line
// each who came of age, who went down the river and whom the town said farewell to. No line has a number or a
// blame in it: the numbers stand on the town's sheet. In a town without the rule there are no such cards.
//   families.offer     the player may say yes, on the first page of the town's sheet; told once in a town's life
//   families.began     the yes, or the founding of a town that has the rule from its first day
//   families.first     the first child, with the house; its name is asked for on the town's sheet
//   families.name      the one with the name: chosen, grown, in a home of their own, old, in the cord, or moved away
//   families.grown     children who came of age at the turn of the year; with advice while some of them have no home
//   families.gone      grown people without a home who left for another town
//   families.farewell  old people who died in the year that is over

import type { TextKey } from "@rc/content";
import type { FamiliesAnswer, SimEvent, SimView } from "@rc/sim-core";

import type { HeraldMessage, HeraldPlace } from "./herald";

export function familyEvents(event: SimEvent, placeOfId: (id: number) => HeraldPlace | undefined, names: readonly TextKey[]): HeraldMessage[] {
  switch (event.kind) {
    case "familiesBegan":
      return [{ topic: "families.began", severity: "notice", textKey: "herald.families.began", adviceKey: "herald.families.began.advice" }];
    case "childBorn": {
      // In a town whose first child came before there were names, a later one gets the name.
      if (!event.first && !event.named) return [];
      const place = placeOfId(event.id);
      return [{ topic: "families.first", severity: "notice", textKey: event.first ? "herald.families.first" : "herald.families.firstLater", adviceKey: "herald.families.first.named.advice", ...(place === undefined ? {} : { place }) }];
    }
    case "firstChild": {
      const name = names[event.name];
      // Nobody waited for a name that was never given.
      return name === undefined ? [] : [{ topic: "families.name", severity: event.step === "old" || event.step === "grown" ? "info" : "notice", textKey: `herald.families.name.${event.step}`, textParams: { name: { key: name } } }];
    }
    case "familiesYear":
      return [
        ...(event.grown > 0 ? [{ topic: "families.grown", severity: "info" as const, textKey: "herald.families.grown", ...(event.seekers > 0 ? { adviceKey: "herald.families.grown.advice" } : {}) }] : []),
        ...(event.gone > 0 ? [{ topic: "families.gone", severity: "notice" as const, textKey: "herald.families.gone" }] : []),
        ...(event.farewells > 0 ? [{ topic: "families.farewell", severity: "info" as const, textKey: "herald.families.farewell" }] : []),
      ];
    default:
      return [];
  }
}

/** The card of the offer: a town that was won speaks from strength, one that is only old does not claim it. */
export function familyOffer(view: SimView, families: FamiliesAnswer | null): HeraldMessage | null {
  if (families?.stage !== "open") return null;
  return { topic: "families.offer", severity: "notice", textKey: view.mission.wonTick >= 0 ? "herald.families.offer" : "herald.families.offer.years", adviceKey: "herald.families.offer.advice" };
}
