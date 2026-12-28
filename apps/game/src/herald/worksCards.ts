// What the Herald says of great works (D_works), in plain words; the lines in the herald's own voice about the same
// moments are the voice's (voice/moments.ts).
//   works.stage   a stage of a monument is done, or the whole of it: a card, once each;
//   works.low     the Reading promises the sparing flood of the mission: what can be done until then;
//   works.hands   many field hands are idle while a site or a silt yard is short of them: once a year;
//   works.reserve homes run short while food lies in the reserves: once a year;
//   works.filled  a harvest filled the open reserves, and they closed again;
//   works.fields  fields lack hands in the growing season because the lodge was told to keep them: once a year.
// In a town without these rules none of the events comes.

import type { ContentDb } from "@rc/content";
import type { SimEvent, SimView } from "@rc/sim-core";

import type { HeraldMessage, HeraldPlace } from "./herald";

export interface WorksCards {
  events(event: SimEvent): HeraldMessage[];
}

export function createWorksCards(view: SimView, content: ContentDb, placeOf: (slot: number) => HeraldPlace): WorksCards | null {
  if (content.works === null) return null;
  const { buildings } = view;
  const lodge = (): { readonly place: HeraldPlace } | Record<string, never> => {
    for (let slot = 0; slot < buildings.slots; slot++) if (buildings.alive[slot] === 1 && view.works.lodge(slot) !== null) return { place: placeOf(slot) };
    return {};
  };

  const store = (): { readonly place: HeraldPlace } | Record<string, never> => {
    for (let slot = 0; slot < buildings.slots; slot++) if (buildings.alive[slot] === 1 && (view.works.reserve(slot)?.held ?? 0) > 0) return { place: placeOf(slot) };
    return {};
  };

  return {
    events(event) {
      switch (event.kind) {
        case "monumentStageDone": {
          const kind = content.buildings[event.building];
          const next = kind?.monument?.stages[event.stage + 1];
          const slot = buildings.slotOf(event.id);
          const building = { key: kind?.nameKey ?? "" };
          return [{
            topic: `works.stage.${String(event.stage + 1)}`, severity: "info", ...(slot < 0 ? {} : { place: placeOf(slot) }),
            ...(event.complete || next === undefined ? { textKey: "herald.works.complete", textParams: { building } }
              : { textKey: "herald.works.stage", textParams: { building, number: event.stage + 1 }, adviceKey: "herald.works.stage.next", adviceParams: { trade: { key: `works.trade.${next.trade}` } } }),
          }];
        }
        case "lowYear":
          return event.moment === "reading" ? [{ topic: "works.low", severity: "notice", textKey: "herald.works.low", adviceKey: "guide.works.lowYear" }] : [];
        case "thinPair":
          return event.moment === "told" ? [{ topic: "works.low", severity: "warning", textKey: "herald.works.pair", adviceKey: "herald.works.pair.advice" }] : [];
        case "handsFree":
          return [{ topic: "works.hands", severity: "info", textKey: "herald.works.hands", textParams: { hands: event.hands }, adviceKey: "guide.works.hands", ...lodge() }];
        case "fieldsWait":
          return [{ topic: "works.fields", severity: "warning", textKey: "herald.works.fields", textParams: { fields: event.fields }, adviceKey: "herald.works.fields.advice", ...lodge() }];
        case "reserveAsked":
          return [{ topic: "works.reserve", severity: "warning", textKey: "herald.works.reserve", textParams: { people: event.short, units: event.units }, adviceKey: "herald.works.reserve.advice", ...store() }];
        case "reservesClosed":
          return [{ topic: "works.filled", severity: "info", textKey: "herald.works.filled", textParams: { units: event.units } }];
        default:
          return [];
      }
    },
  };
}
