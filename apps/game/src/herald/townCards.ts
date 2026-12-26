// What the Herald says about a town that pays its own way (mission 2; D_m2_panels): its purse,
// its workshops, its crown, Naveth's order and the families that are announced. The watch
// (watch.ts) asks for these beside its own; in a town without town rules there are none.
//
// The topics begin with "own.". States that last (`standing`) are open in the log while they last
// and over after that; the others are told once.
//   own.loan          the purse stands under the Council's limit and pays a loan back: no fault, but wages wait;
//   own.unpaid        the purse could not pay the last month (not told beside own.loan, which says it), with where the nearest rings
//                     lie (guide/earnings.ts); told again when such a town is loaded: whoever stands there needs the word;
//   own.deficit       the purse has lost rings for two months and will be empty within a year, or in debt and at its limit within one;
//   own.noReckoner    a hall stands and nobody counts the houses;
//   own.idleHall      hall and reckoner stand by a road and there are too few people for them;
//   own.noHall        the town pays wages and no hall gathers its tax, from a size on at which there is tax to gather;
//   own.offCord       houses the reckoner does not reach, from a share of the town on;
//   own.taxHolds      for some months the tax has been so high that no house rises;
//   own.fields        the fields feed fewer people than live here, with how many a town of the goal needs;
//   own.idle          many hands without work;
//   own.craft.<why>   workshops that have stood without goods, or full, for some days;
//   own.craft.noSupply  a quarry without tools, or a school without cords, for some days: it works, and worse;
//   own.craft.low, own.craft.empty  the ground in reach of a site is nearly used up, and used up;
//   own.order.asked   Naveth waits for an answer; own.order.last: the days run out, with units still to send;
//   own.order.sent, own.order.closed, own.order.late, own.order.refused: how it ended, with what Naveth asks for next;
//   own.wave          families are announced, with the places there are; own.wave.came: how many stayed;
//   own.fullStore     a full store brings more of them;
//   own.knot.<state>  a knot was tied, is coming loose, or came loose.
// What ends or arrives is told from the core's events. What stands is found by looking, so that a
// loaded town knows it too: `prime` looks once in silence, as the watch does.

import type { ContentDb, TextKey } from "@rc/content";
import { RUIN_RUBBLE, type SimEvent, type SimView, type WareOrderAnswer } from "@rc/sim-core";

import { span } from "../guide/townFacts";
import { nearestRings, purseAdvice, purseOutlook } from "../guide/earnings";
import { hallWithoutHands, reckonerMissing } from "../guide/idleHall";
import { fieldFacts, fieldFeeds, sownTooLate } from "../guide/townSteps";
import { craftWords, supplyWords, type CraftStop } from "../refbook/craftFacts";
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

type CraftWait = CraftStop | "noSupply";
const CRAFT_WAYS: readonly CraftWait[] = ["noInput", "outputFull", "noSupply"];

export function createTownCards(view: SimView, content: ContentDb, tunables: WatchTunables, placeOf: (slot: number) => HeraldPlace): TownCards | null {
  const { town, calendar } = content;
  if (town === null) return null;
  const { buildings } = view;
  const rings = (count: number): { key: TextKey; count: number } => ({ key: "ui.status.rings", count });
  /** The day since which each workshop has stood for want of goods or of room, by building id. */
  const stoodSince = new Map<number, { readonly why: CraftWait; readonly day: number }>();
  /** What was told of the ground of a site, by event and building id: a thicket runs low and grows back again and again. */
  const groundTold = new Set<string>();
  /** The states that were there at the last look. */
  let stood = new Set<string>();
  let waveSeen = -1;
  const knots = new Map<number, "tied" | "slipping" | "loose">();
  let today = Math.floor(view.tick / calendar.ticksPerDay);
  /** True once a look was asked for: the first is the silent one of a town that was just opened. */
  let looked = false;

  /** The day since which no house has risen because of the tax, or -1. Not saved: a loaded town counts anew. */
  let noRiseSince = -1;

  const order = (): WareOrderAnswer | null => view.mission.order();
  /** Units that were taken on and are not sent. */
  const stillToSend = (now: WareOrderAnswer): number => now.taken - now.sent;
  const each = (visit: (slot: number) => void): void => {
    for (let slot = 0; slot < buildings.slots; slot++) if (buildings.alive[slot] === 1 && buildings.ruin[slot] !== RUIN_RUBBLE) visit(slot);
  };
  const first = (test: (slot: number) => boolean): HeraldPlace | undefined => {
    for (let slot = 0; slot < buildings.slots; slot++) if (buildings.alive[slot] === 1 && buildings.ruin[slot] !== RUIN_RUBBLE && test(slot)) return placeOf(slot);
    return undefined;
  };
  const isHome = (slot: number): boolean => content.buildings[buildings.kind[slot] ?? -1]?.role === "house" && (buildings.residents[slot] ?? 0) > 0;
  const state = (topic: string, count: number, place?: HeraldPlace): StandingState => ({ topic, count, ...(place === undefined ? {} : { place }) });

  /** Rings by which the purse stands under the Council's limit: what a loan still asks back. */
  const owedOver = (): number => {
    const { debtLimit, funds } = view.city();
    return Math.max(0, debtLimit - funds);
  };

  const goalPeople = view.goals().reduce((most, goal) => (goal.kind === "population" ? Math.max(most, goal.target) : most), 0);
  const fields = () => {
    let fieldTiles = 0;
    let coming = 0;
    each((slot) => {
      if (content.buildings[buildings.kind[slot] ?? -1]?.plot != null) fieldTiles += (buildings.w[slot] ?? 1) * (buildings.h[slot] ?? 1);
      coming += buildings.arriving[slot] ?? 0;
    });
    return fieldFacts({ fieldTiles, fieldFeeds: fieldFeeds(view, content), coming }, view.city().population, goalPeople);
  };
  /** Not before the first families have settled: until then the guide's step is word enough. */
  const fieldsShort = (): boolean => {
    if (view.city().population < tunables.fieldsFromResidents) return false;
    const { feeds, people } = fields();
    return feeds < people;
  };

  /** The building the nearest rings hang on, when there is one. */
  const wayPlace = (): HeraldPlace | undefined => {
    const slot = nearestRings(view, content)?.slot ?? -1;
    return slot < 0 ? undefined : placeOf(slot);
  };
  /** The reckoner walks with fewer hands than he needs: then a second office would only want more of them. */
  const reckonerShort = (): boolean => {
    let short = false;
    each((slot) => {
      if (content.buildings[buildings.kind[slot] ?? -1]?.service === town.taxService && buildings.workers(slot) < buildings.workersNeeded(slot)) short = true;
    });
    return short;
  };

  const standing = (): StandingState[] => {
    const out: StandingState[] = [];
    const purse = view.treasury();
    if (purse !== null) {
      const lent = owedOver();
      if (lent > 0) out.push(state("own.loan", 1));
      else if (purse.wagesUnpaid) out.push(state("own.unpaid", 1, wayPlace()));
      const outlook = purseOutlook(view, content);
      if (outlook !== null && !purse.wagesUnpaid && lent <= 0 && outlook.months <= tunables.deficitMonths) out.push(state("own.deficit", 1, wayPlace()));
      const uncounted = reckonerMissing(view, content);
      const unmanned = hallWithoutHands(view, content);
      if (uncounted !== null) out.push(state("own.noReckoner", 1, placeOf(uncounted.slot)));
      else if (unmanned !== null) out.push(state("own.idleHall", 1, placeOf(unmanned.slot)));
      else if (purse.hall !== "working" && purse.ifMonthEnded.wagesDue > 0 && (purse.hall === "idle" || view.city().population >= tunables.noHallFromResidents)) out.push(state("own.noHall", 1, purse.hall === "idle" ? first((slot) => buildings.kind[slot] === town.taxHall) : undefined));
      const { housesOn, housesOff } = purse.cord;
      if (uncounted === null && purse.hall === "working" && housesOff * 100 > (housesOn + housesOff) * tunables.offCordPercent) {
        out.push(state("own.offCord", housesOff, first((slot) => isHome(slot) && buildings.serviceTicksLeft(slot, town.taxService) === 0)));
      }
      if (purse.riseDelay < 0 && noRiseSince >= 0 && today - noRiseSince >= tunables.taxHoldsDays && view.city().population > 0) {
        const held: number[] = [];
        each((slot) => {
          if (isHome(slot) && view.house(slot)?.riseHold === "tax") held.push(slot);
        });
        out.push(state("own.taxHolds", Math.max(1, held.length), held[0] === undefined ? undefined : placeOf(held[0])));
      }
    }
    if (fieldsShort()) out.push(state("own.fields", 1));
    const hands = view.labour();
    if (hands.manyUnemployed && view.city().population >= tunables.idleFromResidents) out.push(state("own.idle", hands.unemployed));
    for (const why of CRAFT_WAYS) {
      const found = [...stoodSince].filter(([id, since]) => since.why === why && today - since.day >= tunables.craftIdleDays && buildings.slotOf(id) >= 0);
      if (found[0] !== undefined) out.push(state(`own.craft.${why}`, found.length, placeOf(buildings.slotOf(found[0][0]))));
    }
    const now = order();
    if (now?.answered === false) out.push({ ...state("own.order.asked", 1), adviceParams: { days: span("days", now.daysLeft) } });
    if (now !== null && stillToSend(now) > 0 && now.daysLeft <= tunables.orderLastDays) out.push({ ...state("own.order.last", 1), textParams: { days: span("days", now.daysLeft), units: stillToSend(now) } });
    if ([...knots.values()].includes("slipping")) out.push(state("own.knot.slipping", 1));
    return out;
  };

  /** The card of a state that has just begun. */
  const cardOf = (found: StandingState): HeraldMessage | null => {
    const place = found.place === undefined ? {} : { place: found.place };
    const card = (severity: HeraldMessage["severity"], rest: Partial<Omit<HeraldMessage, "topic" | "severity">> = {}): HeraldMessage =>
      ({ topic: found.topic, severity, textKey: `herald.${found.topic}`, adviceKey: `herald.${found.topic}.advice`, standing: found.count, ...place, ...rest });
    switch (found.topic) {
      case "own.unpaid":
        return card("warning", { textParams: { rings: rings(view.treasury()?.lastMonth?.wagesUnpaid ?? 0) }, ...purseAdvice(view, content) });
      case "own.deficit": {
        const outlook = purseOutlook(view, content);
        return outlook === null ? null : card("notice", {
          textKey: view.funds < 0 ? "herald.own.deficit.debt" : outlook.months > 0 ? "herald.own.deficit" : "herald.own.deficit.now", textParams: { rings: rings(outlook.loss), months: span("months", outlook.months) }, ...purseAdvice(view, content),
        });
      }
      case "own.noReckoner":
        return card("notice", { adviceParams: { building: { key: reckonerMissing(view, content)?.building ?? "" } } });
      case "own.loan":
        return card("notice", { textParams: { rings: rings(owedOver()) }, ...(nearestRings(view, content) === null ? {} : purseAdvice(view, content)) });
      case "own.noHall":
        return card("notice", { adviceParams: { building: { key: content.buildings[town.taxHall]?.nameKey ?? "" } } });
      case "own.idleHall": {
        const unmanned = hallWithoutHands(view, content);
        return card("notice", { textParams: { building: { key: unmanned?.building ?? "" } } });
      }
      case "own.fields": {
        const { have, need, feeds, people, goal } = fields();
        const advice = sownTooLate(view, content) ? { adviceKey: "herald.own.fields.advice.late" }
          : goal.people > 0 ? { adviceParams: { ...goal } } : { adviceKey: "herald.own.fields.advice.any" };
        return card("notice", { textParams: { feeds, people, have, need }, ...advice });
      }
      case "own.offCord":
        return card("notice", reckonerShort() ? { adviceKey: "herald.own.offCord.advice.hands" } : {});
      case "own.taxHolds":
      case "own.idle":
        return card("notice");
      case "own.craft.noInput":
      case "own.craft.outputFull": {
        const slot = found.place === undefined ? -1 : buildings.slotOf(found.place.building);
        const craft = slot < 0 ? null : craftWords(view, content, slot);
        if (craft === null) return null;
        // The card leads to the building at fault, where there is one, and says what helps there.
        const at = craft.building < 0 ? -1 : buildings.slotOf(craft.building);
        const { help } = craft;
        return card("notice", {
          textParams: { building: { key: content.buildings[buildings.kind[slot] ?? -1]?.nameKey ?? "" }, good: { key: craft.good } }, manyKey: `herald.${found.topic}.many`,
          adviceKey: help.key, ...(help.params === undefined ? {} : { adviceParams: help.params }), ...(at < 0 ? {} : { place: placeOf(at) }),
        });
      }
      case "own.craft.noSupply": {
        const slot = found.place === undefined ? -1 : buildings.slotOf(found.place.building);
        const craft = slot < 0 ? null : supplyWords(view, content, slot);
        if (craft === null) return null;
        const at = craft.building < 0 ? -1 : buildings.slotOf(craft.building);
        const { help } = craft;
        return card("notice", {
          textParams: { building: { key: content.buildings[buildings.kind[slot] ?? -1]?.nameKey ?? "" }, good: { key: craft.good } },
          adviceKey: help.key, ...(help.params === undefined ? {} : { adviceParams: help.params }), ...(at < 0 ? {} : { place: placeOf(at) }),
        });
      }
      case "own.order.asked": {
        const now = order();
        return now === null ? null : card("notice", { textParams: { units: now.asked }, adviceParams: { days: span("days", now.daysLeft) } });
      }
      case "own.order.last": {
        const now = order();
        return now === null ? null : { topic: found.topic, severity: "notice", standing: 1, textKey: "herald.own.order.last", textParams: { days: span("days", now.daysLeft), units: stillToSend(now) } };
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
        const now = knot.tied ? (knot.frayed ? "slipping" : "tied") : "loose";
        const before = knots.get(knot.knot);
        knots.set(knot.knot, now);
        if (before === undefined || before === now) continue;
        const name = { knot: { key: defs.knots[knot.knot]?.nameKey ?? "" } };
        if (now === "tied" && before === "loose") out.push({ topic: "own.knot.tied", severity: "notice", textKey: "herald.own.knot.tied", textParams: name });
        if (now === "loose") out.push({ topic: "own.knot.loose", severity: "warning", textKey: "herald.own.knot.loose", textParams: name, adviceKey: "herald.own.knot.loose.advice" });
        if (now === "slipping") {
          out.push({
            topic: "own.knot.slipping", severity: "warning", standing: 1, textKey: "herald.own.knot.slipping", textParams: name, adviceKey: "herald.own.knot.slipping.advice",
            adviceParams: { months: span("months", knot.monthsLeft) },
          });
        }
      }
    }
    return out;
  };

  return {
    events(event) {
      const told = (topic: string, textParams: HeraldMessage["textParams"], more: Partial<HeraldMessage> = {}): HeraldMessage[] => [{ topic, severity: "notice", textKey: `herald.${topic}`, ...(textParams === undefined ? {} : { textParams }), ...more }];
      switch (event.kind) {
        case "storesFull":
          return told("own.fullStore", { families: event.families });
        case "wareOrderClosed":
          return event.sent === 0 ? told("own.order.closed.none", { taken: event.taken, next: event.next })
            : event.sent >= event.taken ? told("own.order.sent", { rings: rings(event.amount), next: event.next })
              : told("own.order.closed", { sent: event.sent, taken: event.taken, rings: rings(event.amount), next: event.next });
        case "wareOrderAnswered":
          return event.late ? told("own.order.late", undefined) : event.answer === "none" ? told("own.order.refused", { units: event.asked }) : [];
        case "familyWaveCame":
          return event.families > 0 ? told("own.wave.came", { families: { key: "council.span.families", count: event.families }, announced: event.announced }) : told("own.wave.none", undefined);
        case "siteLow":
        case "siteEmpty": {
          const slot = buildings.slotOf(event.id);
          const mark = `${event.kind} ${String(event.id)}`;
          if (slot < 0 || groundTold.has(mark)) return [];
          groundTold.add(mark);
          const building = { key: content.buildings[buildings.kind[slot] ?? -1]?.nameKey ?? "" };
          const params = { building, good: { key: content.goods[event.good]?.nameKey ?? "" } };
          const topic = event.kind === "siteLow" ? "own.craft.low" : "own.craft.empty";
          return told(topic, params, { place: placeOf(slot), adviceKey: buildings.producer(slot)?.ground?.growsBack === true ? "herald.own.craft.grows.advice" : "herald.own.craft.ground.advice", adviceParams: { building } });
        }
        default:
          return [];
      }
    },
    removed(id) {
      stoodSince.delete(id);
    },
    look(day) {
      today = day;
      if (view.treasury()?.riseDelay !== -1) noRiseSince = -1;
      else if (noRiseSince < 0) noRiseSince = day;
      each((slot) => {
        const id = buildings.idAt(slot);
        const idle = buildings.producer(slot)?.idle ?? null;
        const why = idle ?? (buildings.supplies(slot)?.enough === false && buildings.report(slot) !== "report.switchedOff" ? "noSupply" : null);
        if (why !== "noInput" && why !== "outputFull" && why !== "noSupply") stoodSince.delete(id);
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
      if (!looked) for (const topic of ["own.unpaid", "own.loan"]) stood.delete(topic);
      looked = true;
      const wave = view.mission.wave();
      if (wave !== null && waveSeen !== wave.day) {
        out.push({
          topic: "own.wave", severity: "notice", textKey: "herald.own.wave", textParams: { families: { key: "council.span.families", count: wave.families }, days: span("days", Math.max(0, wave.daysLeft)) },
          ...(wave.places < wave.families ? { adviceKey: "herald.own.wave.advice", adviceParams: { places: wave.places } } : { adviceKey: "herald.own.wave.advice.room" }),
        });
      }
      waveSeen = wave?.day ?? -1;
      return out;
    },
    standing,
  };
}
