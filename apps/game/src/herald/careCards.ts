// What the Herald says about the care for a town (mission 2; D_m2_risks): worn walls and what fell
// in, the health of the town and houses that are ill, and people who are unhappy. The watch
// (watch.ts) asks for these beside its own; in a town without those rules there are none.
//
// Every trouble is said in time: worn walls eight months and more before they may fall in, a poor
// health and a low mood two months before anything comes of them. States that last
// (`standing`) keep their chip while they last; the others are told once.
//   care.worn         buildings under the mark of wear, with the months that are left;
//   care.rubble       what fell in and still lies there (rubble of a fire is the watch's own: fire.rubble);
//   care.rebuilt      it stands again;
//   care.health       the health of the town is too low: how long until houses may fall ill, and what helps most;
//   care.health.over  it is good enough again;
//   care.sick         houses that are ill; care.well: one of them is well again;
//   care.unhappy      the mood is too low: how long until families leave, and what helps most;
//   care.unhappy.over it is better.
// People who left through one of these are told as `left.collapse`, `left.sick` and `left.unhappy`.

import type { ContentDb } from "@rc/content";
import { RUIN_RUBBLE, type SimEvent, type SimView } from "@rc/sim-core";

import { span } from "../guide/townFacts";
import { careCause, healthHelp, monthsToFall, moodHelp, type CareLine } from "../refbook/careFacts";
import type { HeraldMessage, HeraldPlace, StandingState } from "./herald";

/** Events that are told here: the watch hands them on and tells nothing of its own. */
export interface CareCards {
  events(event: SimEvent): HeraldMessage[];
  standing(): StandingState[];
  /** Topics of states that ended since the last call. */
  over(): string[];
}

export function createCareCards(view: SimView, content: ContentDb, placeOf: (slot: number) => HeraldPlace): CareCards | null {
  const rules = content.townRisk;
  if (rules === null) return null;
  const { buildings } = view;
  const ended: string[] = [];
  const nameOf = (kind: number) => ({ building: { key: content.buildings[kind]?.nameKey ?? "" } });
  const placed = (id: number): { readonly place: HeraldPlace } | Record<string, never> => {
    const slot = buildings.slotOf(id);
    return slot < 0 ? {} : { place: placeOf(slot) };
  };
  const advised = (line: CareLine | null): Pick<HeraldMessage, "adviceKey" | "adviceParams" | "place"> =>
    line === null ? {} : { adviceKey: line.key, ...(line.params === undefined ? {} : { adviceParams: line.params }), ...(line.building === undefined ? {} : placed(line.building)) };

  type State = "care.worn" | "care.rubble" | "care.sick";
  const stateOf = (slot: number): State | null =>
    buildings.alive[slot] !== 1 ? null
      : buildings.ruin[slot] === RUIN_RUBBLE ? (buildings.rubbleFrom(slot) === "wear" ? "care.rubble" : null)
        : (buildings.sickDays[slot] ?? 0) > 0 ? "care.sick" : null;
  const count = (test: (slot: number) => boolean): { readonly count: number; readonly place?: HeraldPlace } => {
    let found = 0;
    let first = -1;
    for (let slot = 0; slot < buildings.slots; slot++) {
      if (!test(slot)) continue;
      found += 1;
      if (first < 0) first = slot;
    }
    return first < 0 ? { count: 0 } : { count: found, place: placeOf(first) };
  };
  const counted = {
    "care.worn": () => count((slot) => buildings.wearMarked(slot)),
    "care.rubble": () => count((slot) => stateOf(slot) === "care.rubble"),
    "care.sick": () => count((slot) => stateOf(slot) === "care.sick"),
  } as const;
  const menders = (): "noPost" | "post" => ((view.care()?.cover.find((line) => line.care === "wear")?.posts ?? 0) > 0 ? "post" : "noPost");

  return {
    events(event) {
      switch (event.kind) {
        case "wearMarked": {
          const slot = buildings.slotOf(event.id);
          if (slot < 0) return [];
          return [{
            topic: "care.worn", severity: "notice", textKey: "herald.care.worn", textParams: { ...nameOf(event.building), months: span("months", monthsToFall(view, content, slot)) },
            manyKey: "herald.care.worn.many", ...advised(careCause(view, content, slot, "wear")), standing: counted["care.worn"]().count, place: placeOf(slot),
          }];
        }
        case "buildingCollapsed":
          return [{
            topic: "care.rubble", severity: "warning", textKey: "herald.care.fell", textParams: nameOf(event.building), manyKey: "herald.care.fell.many",
            adviceKey: `herald.care.fell.advice.${menders()}`, adviceParams: { percent: content.risk.rebuildCostPercent }, standing: counted["care.rubble"]().count, ...placed(event.id),
          }];
        case "buildingRebuilt":
          return event.after === "wear"
            ? [{ topic: "care.rebuilt", severity: "info", textKey: "herald.care.rebuilt", textParams: nameOf(event.building), manyKey: "herald.care.rebuilt.many", ...placed(event.id) }] : [];
        case "houseSick": {
          const slot = buildings.slotOf(event.id);
          return [{
            topic: "care.sick", severity: "warning", textKey: event.spreadFrom < 0 ? "herald.care.sick" : "herald.care.sick.spread", textParams: { days: span("days", event.days) },
            manyKey: "herald.care.sick.many", ...(slot < 0 ? {} : advised(careCause(view, content, slot, "health"))), standing: counted["care.sick"]().count, ...placed(event.id),
          }];
        }
        case "houseWell":
          // Those who left are told by the card about them.
          return event.left > 0 ? [] : [{
            topic: event.healed ? "care.well" : "care.well.alone", severity: "info", textKey: event.healed ? "herald.care.well" : "herald.care.well.alone", manyKey: "herald.care.well.many", ...placed(event.id),
          }];
        case "townHealth":
          if (event.months === 0) {
            ended.push("care.health");
            return [{ topic: "care.health.over", severity: "info", textKey: "herald.care.health.over", textParams: { score: event.score } }];
          }
          return [{
            topic: "care.health", severity: "notice", standing: 1, textKey: event.monthsUntilSick > 0 ? "herald.care.health" : "herald.care.health.now",
            textParams: { score: event.score, ...(event.monthsUntilSick > 0 ? { months: span("months", event.monthsUntilSick) } : {}) }, ...advised(healthHelp(view, content)),
          }];
        case "townDiscontent":
          if (event.months === 0) {
            ended.push("care.unhappy");
            return [{ topic: "care.unhappy.over", severity: "info", textKey: "herald.care.unhappy.over", textParams: { mood: event.mood } }];
          }
          return [{
            topic: "care.unhappy", severity: event.monthsUntilLeaving > 0 ? "notice" : "warning", standing: 1, textKey: event.monthsUntilLeaving > 0 ? "herald.care.unhappy" : "herald.care.unhappy.leaving",
            textParams: { mood: event.mood, ...(event.monthsUntilLeaving > 0 ? { months: span("months", event.monthsUntilLeaving) } : {}) }, ...advised(moodHelp(view, content)),
          }];
        default:
          return [];
      }
    },
    standing() {
      const out: StandingState[] = [];
      for (const topic of ["care.worn", "care.rubble", "care.sick"] as const) {
        const found = counted[topic]();
        if (found.count > 0) out.push({ topic, ...found });
      }
      const care = view.care();
      if (care !== null && care.health.lowMonths > 0) {
        const place = advised(healthHelp(view, content)).place;
        out.push({ topic: "care.health", count: 1, ...(place === undefined ? {} : { place }) });
      }
      if (care !== null && care.discontentMonths > 0) out.push({ topic: "care.unhappy", count: 1 });
      return out;
    },
    over: () => ended.splice(0),
  };
}
