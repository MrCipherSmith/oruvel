// What the Herald says about a town that pays its own way (mission 2; D_m2_panels): its purse,
// its workshops, its crown, Naveth's order and the families that are announced. The watch
// (watch.ts) asks for these beside its own; in a town without town rules there are none.
//
// The topics begin with "own.". States that last (`standing`) keep their chip while they last
// and go when they are over; the others are told once.
//   own.unpaid        the purse could not pay the last month;
//   own.noHall        the town pays wages and no hall gathers its tax;
//   own.offCord       houses the reckoner does not reach, from a share of the town on;
//   own.taxHolds      houses that would rise, were it not for the tax;
//   own.idle          many hands without work;
//   own.craft.<why>   workshops that have stood without goods, or full, for some days;
//   own.order.asked   Naveth waits for an answer; own.order.last: the days run out, with units still to send;
//   own.wave          families are announced; own.fullStore: a full store brings more of them;
//   own.knot.<state>  a knot was tied, is coming loose, or came loose.
// The core reports only the month and the full store as events. The rest is found by looking,
// so `prime` looks once in silence, as the watch does.

import type { ContentDb, TextKey } from "@rc/content";
import { RUIN_RUBBLE, type SimEvent, type SimView, type WareOrderAnswer } from "@rc/sim-core";

import { span } from "../guide/townFacts";
import type { OrderWish } from "../loop/townSample";
import type { HeraldMessage, HeraldPlace, StandingState } from "./herald";
import type { WatchTunables } from "./tunables";

export interface TownCards {
  events(event: SimEvent): HeraldMessage[];
  /** Once a day. `tell` false: what is found counts as told. */
  look(day: number): HeraldMessage[];
  standing(): StandingState[];
  /** Forgets a building that is gone. */
  removed(id: number): void;
}

type Craft = "noInput" | "outputFull";
const CRAFT_WAYS: readonly Craft[] = ["noInput", "outputFull"];

export function createTownCards(view: SimView, content: ContentDb, tunables: WatchTunables, placeOf: (slot: number) => HeraldPlace): TownCards | null {
  const { town, calendar } = content;
  if (town === null) return null;
  const { buildings } = view;
  const rings = (count: number): { key: TextKey; count: number } => ({ key: "ui.status.rings", count });
  /** The day since which each workshop has stood for want of goods or of room, by building id. */
  const stoodSince = new Map<number, { readonly why: Craft; readonly day: number }>();
  /** The states that were there at the last look. */
  let stood = new Set<string>();
  let waveSeen = -1;
  const knots = new Map<number, "tied" | "slipping" | "loose">();
  let today = Math.floor(view.tick / calendar.ticksPerDay);

  const order = (): (WareOrderAnswer & OrderWish) | null => view.mission.order();
  /** Units that were taken on and are not sent. Without the wanted field the whole order counts as taken on. */
  const stillToSend = (now: WareOrderAnswer & OrderWish): number => Math.max(0, (now.taken === undefined ? now.asked : (now.taken ?? 0)) - now.sent);
  const each = (visit: (slot: number) => void): void => {
    for (let slot = 0; slot < buildings.slots; slot++) if (buildings.alive[slot] === 1 && buildings.ruin[slot] !== RUIN_RUBBLE) visit(slot);
  };
  const first = (test: (slot: number) => boolean): HeraldPlace | undefined => {
    for (let slot = 0; slot < buildings.slots; slot++) if (buildings.alive[slot] === 1 && buildings.ruin[slot] !== RUIN_RUBBLE && test(slot)) return placeOf(slot);
    return undefined;
  };
  const isHome = (slot: number): boolean => content.buildings[buildings.kind[slot] ?? -1]?.role === "house" && (buildings.residents[slot] ?? 0) > 0;
  const state = (topic: string, count: number, place?: HeraldPlace): StandingState => ({ topic, count, ...(place === undefined ? {} : { place }) });

  const standing = (): StandingState[] => {
    const out: StandingState[] = [];
    const purse = view.treasury();
    if (purse !== null) {
      if (purse.wagesUnpaid) out.push(state("own.unpaid", 1));
      if (purse.hall !== "working" && purse.ifMonthEnded.wagesDue > 0) out.push(state("own.noHall", 1, purse.hall === "idle" ? first((slot) => buildings.kind[slot] === town.taxHall) : undefined));
      const { housesOn, housesOff } = purse.cord;
      if (purse.hall === "working" && housesOff * 100 > (housesOn + housesOff) * tunables.offCordPercent) {
        out.push(state("own.offCord", housesOff, first((slot) => isHome(slot) && buildings.serviceTicksLeft(slot, town.taxService) === 0)));
      }
      if (purse.riseDelay < 0) {
        const held: number[] = [];
        each((slot) => {
          if (isHome(slot) && view.house(slot)?.riseHold === "tax") held.push(slot);
        });
        if (held[0] !== undefined) out.push(state("own.taxHolds", held.length, placeOf(held[0])));
      }
    }
    const hands = view.labour();
    if (hands.manyUnemployed && view.city().population >= tunables.idleFromResidents) out.push(state("own.idle", hands.unemployed));
    for (const why of CRAFT_WAYS) {
      const found = [...stoodSince].filter(([id, since]) => since.why === why && today - since.day >= tunables.craftIdleDays && buildings.slotOf(id) >= 0);
      if (found[0] !== undefined) out.push(state(`own.craft.${why}`, found.length, placeOf(buildings.slotOf(found[0][0]))));
    }
    const now = order();
    if (now?.taken === null) out.push(state("own.order.asked", 1));
    if (now !== null && stillToSend(now) > 0 && now.lastDay - today + 1 <= tunables.orderLastDays) out.push(state("own.order.last", 1));
    if ([...knots.values()].includes("slipping")) out.push(state("own.knot.slipping", 1));
    return out;
  };

  /** The card of a state that has just begun. */
  const cardOf = (found: StandingState): HeraldMessage | null => {
    const place = found.place === undefined ? {} : { place: found.place };
    const card = (severity: HeraldMessage["severity"], rest: Omit<HeraldMessage, "topic" | "severity" | "textKey"> = {}): HeraldMessage =>
      ({ topic: found.topic, severity, textKey: `herald.${found.topic}`, adviceKey: `herald.${found.topic}.advice`, standing: found.count, ...place, ...rest });
    switch (found.topic) {
      case "own.unpaid":
        return card("warning", { textParams: { rings: rings(view.treasury()?.lastMonth?.wagesUnpaid ?? 0) }, adviceParams: { mood: town.unpaidWagesMood } });
      case "own.noHall":
        return card("notice", { adviceParams: { building: { key: content.buildings[town.taxHall]?.nameKey ?? "" } } });
      case "own.offCord":
      case "own.taxHolds":
      case "own.idle":
        return card("notice");
      case "own.craft.noInput":
      case "own.craft.outputFull": {
        const slot = found.place === undefined ? -1 : buildings.slotOf(found.place.building);
        const making = slot < 0 ? null : buildings.producer(slot);
        const good = found.topic === "own.craft.noInput" ? (making?.inputs.find((input) => input.units === 0)?.good ?? making?.inputs[0]?.good) : making?.output.good;
        return card("notice", { textParams: { building: { key: content.buildings[buildings.kind[slot] ?? -1]?.nameKey ?? "" }, good: { key: content.goods[good ?? -1]?.nameKey ?? "" } }, manyKey: `herald.${found.topic}.many` });
      }
      case "own.order.asked": {
        const now = order();
        return now === null ? null : card("notice", { textParams: { units: now.asked }, adviceParams: { days: span("days", Math.max(0, now.lastDay - today + 1)) } });
      }
      case "own.order.last": {
        const now = order();
        return now === null ? null : { topic: found.topic, severity: "notice", standing: 1, textKey: "herald.own.order.last", textParams: { days: span("days", Math.max(0, now.lastDay - today + 1)), units: stillToSend(now) } };
      }
      default:
        return null;
    }
  };

  const lookAtKnots = (): HeraldMessage[] => {
    const out: HeraldMessage[] = [];
    const defs = content.strands;
    if (defs === null) return out;
    for (const strand of view.mission.strands()) {
      for (const knot of strand.knots) {
        const now = knot.tied ? (knot.holds ? "tied" : "slipping") : "loose";
        const before = knots.get(knot.knot);
        knots.set(knot.knot, now);
        if (before === undefined || before === now) continue;
        const name = { knot: { key: defs.knots[knot.knot]?.nameKey ?? "" } };
        if (now === "tied" && before === "loose") out.push({ topic: "own.knot.tied", severity: "notice", textKey: "herald.own.knot.tied", textParams: name });
        if (now === "loose") out.push({ topic: "own.knot.loose", severity: "warning", textKey: "herald.own.knot.loose", textParams: name, adviceKey: "herald.own.knot.loose.advice" });
        if (now === "slipping") {
          out.push({
            topic: "own.knot.slipping", severity: "warning", standing: 1, textKey: "herald.own.knot.slipping", textParams: name, adviceKey: "herald.own.knot.slipping.advice",
            adviceParams: { months: span("months", Math.max(1, defs.looseMonths - knot.monthsTowardsLoose)) },
          });
        }
      }
    }
    return out;
  };

  return {
    events(event) {
      if (event.kind !== "storesFull") return [];
      return [{ topic: "own.fullStore", severity: "notice", textKey: "herald.own.fullStore", textParams: { families: event.families } }];
    },
    removed(id) {
      stoodSince.delete(id);
    },
    look(day) {
      today = day;
      each((slot) => {
        const id = buildings.idAt(slot);
        const why = buildings.producer(slot)?.idle ?? null;
        if (why !== "noInput" && why !== "outputFull") stoodSince.delete(id);
        else if (stoodSince.get(id)?.why !== why) stoodSince.set(id, { why, day });
      });
      const out = lookAtKnots();
      const states = standing();
      for (const found of states) {
        if (stood.has(found.topic)) continue;
        const card = cardOf(found);
        if (card !== null) out.push(card);
      }
      stood = new Set(states.map((found) => found.topic));
      const wave = view.mission.wave();
      if (wave !== null && waveSeen !== wave.day) {
        out.push({ topic: "own.wave", severity: "notice", textKey: "herald.own.wave", textParams: { families: { key: "council.span.families", count: wave.families }, days: span("days", Math.max(0, wave.day - day)) }, adviceKey: "herald.own.wave.advice" });
      }
      waveSeen = wave?.day ?? -1;
      return out;
    },
    standing,
  };
}
