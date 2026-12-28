// The town's watch: turns the simulation's events and a daily look at its view into Herald
// messages (PRD 9.4; SIM-M11: the core reports codes and numbers, the words are the
// catalogue's). It reads the view and the events and nothing else, and gives no order.
//
// Two sources:
//  - when the water has gone: every plot this year's flood did not reach at all, as one
//    warning that counts them (the rule is the PRD's, FR-FLOD-02: a weak flood reaches fewer
//    tiles; what was missing was the word, see guide/floodOutlook.ts).
//  - `events`: what a step reported. A family settled; people left, and why (the event
//    before it in the same step says which rule sent them: "houseAbandoned" or a tier that
//    fell); a house rose; a plot was cut; goods reached a store; the Reading; the water.
//  - `look`: once a game day, what stands wrong: a house that will be left or will fall, a
//    building without road or hands, a harvest with nowhere to go, a full or empty store, a
//    stall with nothing to sell, no free place, the flood about to come.
//
// The purse (PRD FR-ECON-06). The core says how it stands (`fundsState`: fine, low under the
// mission's own line, in debt under zero). Each state is told once per crossing: "low" again
// only after the purse has been fine (`fundsFinePercent` of the line), "in debt" again only
// after it has stood at zero or above. Neither card gives the sum: the purse changes while a
// card stands, and "few rings: 60" stood under a top bar that said 25 (browser round 3,
// efficiency player D-6); the top bar has it. Rings the Council sends (`councilGift`: the one
// rescue gift, the yearly allowance) get a card that says who sent them and why. So do the
// rings it pays for a deed (`councilStepPaid`, decision D_council_pays_for_deeds): a notice
// per step, with what the next rings are for. So does the
// grain the Council sends to the town's first granary (`councilGrain`): one card, which
// stays for a while as a notice, says how much came, that it comes once and what carries it
// to the houses. The core reports the same delivery as goods entering a store as well; that
// second report gets no card of its own, and the "first load" card is kept for the first
// load the town's own carters bring.
// The Council's question of the year (D_council_question): one notice when it comes, which leads to
// its letter and goes with the answer; one when it is met or has run out, and a word when
// nobody answered in time. None of them is a warning: a fire stays before them.
// The caravan that visits the town (D_visiting_caravan): one notice when it stands by a store, which
// leads to its shop and goes with it; a word on each deal; and a word when it left, or found no way in.
// The purse is looked at with every batch of events and at the daily look: a purchase made
// while the clock stands is applied without a tick, and a daily look alone never saw the
// purse go below zero in a pause; when time ran on the Council's gift had already lifted it
// again (browser round 1, efficiency player D-2). While the gift has not been sent, the
// debt card says that it will come, once. The gift's own card is a warning: it stays until
// dismissed, and three other warnings cannot keep it off the screen.
//
// Fire (PRD FR-RISK-08: every fire sends a message with "go to" and is logged; browser
// round 1, efficiency player D-1: a town of 201 burnt down to 36 with no word of it).
// Three states that last, each one card that counts what is on the map now:
//   fire.risk     buildings that show the fire mark and do not burn;
//   fire.burning  buildings on fire;
//   fire.rubble   what fire left, until it is rebuilt or cleared.
// And three happenings: people who lost their home to fire ("left.fire"; the core sends
// them away before the house becomes rubble, so the house of that event no longer exists
// and the place is the rubble's), a fire a warden put out, rubble rebuilt. The advice
// follows the town: with no watch post at all it asks for one; with posts it says that no
// round reaches the place.
//
// A standing problem is told once, and again only after it went away and came back. What
// the watch has already told is not saved: a loaded city is looked at once in silence
// (`prime`), so that loading does not repeat the log.
//
// A message about a state that lasts carries `standing`: how many buildings are in that
// state now. `standing()` counts them again at any moment, for the Herald's `recount`, so
// that a card never says more than is true on the map and goes when nothing is left
// (docs/playtest/browser-round-1: first-time player D-3, breaker D-5). The states are:
// houseDry, houseFalling.<need>, noWay, noWorkers, noRoad, roadFlooded, noRoute,
// harvestStuck, harvestUnderWater, stallEmpty, storeFull, fire.risk, fire.burning,
// fire.rubble, town.famine, town.thirst, town.few, fundsLow, fundsDebt, storesEmpty, housingFull, goal.lost.<n>,
// caravan.here, guests.here, council.question.asked, families.offer; and those of townCards.ts ("own."), careCards.ts ("care.") and
// keeperCards.ts ("keeper."). Great works are told by worksCards.ts ("works."), partner towns and requests by valleyCards.ts ("route.", "request.", "share.").
// They are what the Herald's log has under "now", so whatever goes on after its card has gone belongs here.
//
// The trouble of the whole town (decision D_town_lost). The core counts famine and thirst at
// every month's turn, and the months with hardly anyone; each count is told in the month in
// which it changes, as one pressing card with the time that is left and what is missing now
// (lost/missing.ts). While hardly anyone is left, that card alone speaks: shares of a handful
// of people say nothing. The two letters that stop the clock are guide/guidance.ts's.
//
// Signs over buildings (D_signs_speak). The first time a town shows a sign of a kind, the
// Herald says what that sign is: as one sentence more on the card about the same trouble when
// there is one (`noteKey`), else as a card of its own (`sign:<kind>`): the signs of a town
// without people stand from its second day, and that nobody works there is no news.
//
// Why a crop stays on its plot, and why a stall gets nothing from the stores, is the core's
// own answer (`cartBlock`, `supplyBlock`), put into words once (refbook/haulFacts.ts): one
// cause, what helps, and the place to act, which for two roads that do not meet is the first
// tile that is missing between them. A stall that no store can serve though food lies in one
// is told as `stallCut.<cause>`, apart from "the stores are empty" (`stallEmpty`), and so is
// a crop whose road is at fault (`harvestStuck.<cause>`): each card counts one cause only.

import { loadViewSigns, SIGN_KINDS, type BuildingKindDef, type ContentDb, type SignKind, type TextKey } from "@rc/content";
import { RUIN_RUBBLE, quoteDeal } from "@rc/sim-core";
import type { BuildingReport, HouseNeed, SimEvent, SimView, TownWant } from "@rc/sim-core";
import type { SignLine, TextParam, TextParams } from "@rc/ui";

import { nextStepWords, stepParams, stepWord } from "../guide/councilSteps";
import { purseAdvice } from "../guide/earnings";
import { lacksNow, needWords } from "../guide/needWords";
import { fullStoreAdvice } from "../guide/plenty";
import { spoilerOf } from "../guide/spoils";
import { signKinds } from "../guide/signWords";
import { afterKey, arrivedKey, leftKey } from "../guide/guests";
import { callerBy, callerOf } from "../guide/visitors";
import type { HomeTown } from "./homeLines";
import { carriersWaterLots, createGroundwater, freeRoom, harvestMonthKey, houseSupply, span, storesFood, townFacts, waterReach } from "../guide/townFacts";
import { WANT_LACKS, whatIsMissing } from "../lost/missing";
import { craftWords } from "../refbook/craftFacts";
import { haulWords } from "../refbook/haulFacts";
import { watchAdviceKey, watchCauseLine, watchOver } from "../refbook/watchFacts";
import { careCause, healthHelp, moodHelp } from "../refbook/careFacts";
import { createCareCards } from "./careCards";
import { familyEvents, familyOffer } from "./familyCards";
import type { HeraldMessage, HeraldPlace, StandingState } from "./herald";
import { createKeeperCards } from "./keeperCards";
import { createWorksCards } from "./worksCards";
import { createValleyCards } from "./valleyCards";
import { createTownCards } from "./townCards";
import { WATCH_TUNABLES, type WatchTunables } from "./tunables";

/** Flags of things that happen once in a city's life; kept in the save's interface section. */
export interface WatchMemory {
  arrived: boolean;
  harvested: boolean;
  stored: boolean;
  /** That the town may raise its own (familyCards.ts). */
  offered: boolean;
  /** Which signs over buildings were explained. */
  signs: Record<SignKind, boolean>;
}

export interface TownWatch {
  /** Messages for the events of one step or one apply. */
  events(events: readonly SimEvent[]): HeraldMessage[];
  /** Looks at the town when a new game day has begun; else returns nothing. */
  look(): HeraldMessage[];
  /** Looks at a town that was just opened: what stands wrong now counts as told. Returns the states that last, for the log. */
  prime(): HeraldMessage[];
  /** Topics whose trouble has ended since the last call: their cards may go. */
  over(): string[];
  /** Every state that lasts, counted now: how many buildings are in it, and one of them. Tells nothing. */
  standing(): StandingState[];
  /** Game days for which a house has been seen without water and food, or null. */
  dryDays(buildingId: number): number | null;
  /** What helps against the trouble behind a sign over a building, by the same rules as the cards. */
  signAdvice(slot: number, kind: SignKind): SignLine;
  memory(): WatchMemory;
  remember(saved: unknown): void;
}

export interface TownWatchOptions {
  readonly view: SimView;
  readonly content: ContentDb;
  readonly tunables?: Partial<WatchTunables>;
  /** The line from home that the caravan of a town of the player's own brings, asked once for each visit (homeLines.ts). */
  readonly homeLine?: (from: HomeTown) => TextParam;
}

const FP_ONE = 1024;

/** The cards about the trouble behind each sign. */
const SIGN_TOPICS: Readonly<Record<SignKind, readonly string[]>> = { noHands: ["noWorkers"], noRoad: ["noRoad", "roadFlooded"], fireRisk: ["fire.risk"], noGoods: ["stallEmpty", "stallCut", "own.craft.noInput"], worn: ["care.worn"], sick: ["care.sick"] };

const ADVICE_BY_NEED: Partial<Record<HouseNeed, TextKey>> = {
  "need.water": "herald.advice.need.water",
  "need.food": "herald.advice.need.food",
};

export function createTownWatch(options: TownWatchOptions): TownWatch {
  const { view, content } = options;
  const tunables: WatchTunables = { ...WATCH_TUNABLES, ...options.tunables };
  const buildings = view.buildings;
  const ticksPerDay = content.calendar.ticksPerDay;
  const wellReach = waterReach(content);
  const harvestMonth = harvestMonthKey(content);

  const memory: WatchMemory = { arrived: view.city().population > 0, harvested: false, stored: false, offered: false, signs: { noHands: false, noRoad: false, fireRisk: false, noGoods: false, worn: false, sick: false } };
  const signGraceDays = loadViewSigns().handsGraceDays;
  /** What each building last reported, by building id. */
  const reported = new Map<number, string>();
  /** Houses told to be about to fall, houses seen dry (id to the day first seen), full stores. */
  const falling = new Set<number>();
  const dry = new Map<number, number>();
  const full = new Set<number>();
  const noWay = new Set<number>();
  let storesHadFood = false;
  let storesEmptyTold = false;
  let fundsLowTold = false;
  let fundsDebtTold = false;
  let housingFullTold = false;
  /** The purse as it stood when it was last judged; it is judged again only when it has changed. */
  let purseSeen: number | null = null;
  let floodUp = view.flood.active && view.flood.levelFp > view.flood.lowWaterLevel * FP_ONE;
  let floodSoonTold = false;
  let lastLookDay = -1;

  const today = (): number => Math.floor(view.tick / ticksPerDay);
  const kindOf = (slot: number): BuildingKindDef | undefined => (buildings.alive[slot] === 1 ? content.buildings[buildings.kind[slot] ?? -1] : undefined);
  const placeOf = (slot: number): HeraldPlace => ({
    x: (buildings.x[slot] ?? 0) + Math.floor(((buildings.w[slot] ?? 1) - 1) / 2),
    y: (buildings.y[slot] ?? 0) + Math.floor(((buildings.h[slot] ?? 1) - 1) / 2),
    building: buildings.idAt(slot),
  });
  const placeOfId = (id: number): HeraldPlace | undefined => {
    const slot = buildings.slotOf(id);
    return slot < 0 ? undefined : placeOf(slot);
  };
  /** How often a people from a far land has come, the visit of now with it: which of their lines is told. */
  const visitsOf = (walkerKind: number): number => view.mission.peoples().find((people) => people.walkerKind === walkerKind)?.visits ?? 1;
  /** What a town that pays its own way has to tell beside all this (mission 2); null in mission 1. */
  const own = createTownCards(view, content, tunables, placeOf);
  /** And what it has to tell of worn walls, sickness and discontent (D_m2_risks). */
  const care = createCareCards(view, content, placeOf);
  /** And of the Keepers (D_keepers_page). */
  const keepers = createKeeperCards(view, content);
  /** And of great works (D_works). */
  const works = createWorksCards(view, content, placeOf);
  /** And of trade, of what neighbours ask for and of the valley's share (D_trade_pages). */
  const valley = createValleyCards(view, content, tunables.orderLastDays);
  const withPlace = (message: HeraldMessage, place: HeraldPlace | undefined): HeraldMessage => (place === undefined ? message : { ...message, place });
  const nameOf = (kindIndex: number): TextParams => ({ building: { key: content.buildings[kindIndex]?.nameKey ?? "" } });
  const isRubble = (slot: number): boolean => buildings.ruin[slot] === RUIN_RUBBLE;
  /** The fire state of a building that stands: what its card counts. */
  const fireState = (slot: number): "fire.rubble" | "fire.burning" | "fire.risk" | null =>
    isRubble(slot) ? (buildings.rubbleFrom(slot) === "wear" ? null : "fire.rubble") : (buildings.burnDays[slot] ?? 0) > 0 ? "fire.burning" : buildings.fireMarked(slot) ? "fire.risk" : null;
  const fireCount = (topic: string): number => {
    let count = 0;
    for (let slot = 0; slot < buildings.slots; slot++) if (buildings.alive[slot] === 1 && fireState(slot) === topic) count += 1;
    return count;
  };
  /** "noPost" in a town without any watch post that stands, else "post": the advice differs. */
  const watchKept = (): "noPost" | "post" => {
    for (let slot = 0; slot < buildings.slots; slot++) {
      const kind = buildings.alive[slot] === 1 && !isRubble(slot) ? content.buildings[buildings.kind[slot] ?? -1] : undefined;
      if (kind?.service === content.risk.fireService) return "post";
    }
    return "noPost";
  };
  const fireRiskAdvice = (id: number): Pick<HeraldMessage, "adviceKey" | "adviceParams"> => {
    const slot = buildings.slotOf(id);
    if (slot < 0) return { adviceKey: `herald.fire.risk.advice.${watchKept()}` };
    const verdict = watchOver(view, content, slot);
    return { adviceKey: watchAdviceKey(verdict.cause), adviceParams: watchCauseLine(verdict).params };
  };
  const fireDays: TextParams = { days: span("days", content.risk.fireBurnDays) };
  const tierName = (tier: number): TextParams => ({ tier: { key: content.housing.tiers[tier]?.nameKey ?? "" } });
  const wellCouldReach = createGroundwater(view, wellReach);
  /** What would keep the people of a house: a well, where one could reach it; else only food. */
  const leavingAdvice = (slot: number): Pick<HeraldMessage, "adviceKey" | "adviceParams"> =>
    slot < 0 || wellCouldReach(buildings.x[slot] ?? 0, buildings.y[slot] ?? 0, buildings.w[slot] ?? 1, buildings.h[slot] ?? 1)
      ? { adviceKey: "herald.advice.noWaterNoFood", adviceParams: { reach: span("tiles", wellReach) } }
      : { adviceKey: "herald.advice.noWaterNoFood.far" };
  /** What the town lacks now, as the advice of a card: the line about the want when it is known, else the first one. */
  const lackAdvice = (want: TownWant | null): Pick<HeraldMessage, "adviceKey" | "adviceParams" | "place"> => {
    const lacks = whatIsMissing({ view, content, wellCouldReach, wellReach });
    const lack = want === null ? lacks[0] : lacks.find((line) => WANT_LACKS[want].includes(line.id));
    if (lack === undefined) return want === null ? { adviceKey: "town.missing.none" } : {};
    return { adviceKey: lack.textKey, ...(lack.params === undefined ? {} : { adviceParams: lack.params }), ...(lack.place === undefined ? {} : { place: lack.place }) };
  };
  const people = (count: number): TextParams => ({ people: { key: "ui.status.residents", count } });
  const ended: string[] = [];
  /** Topics of the lasting states that had a building at the last look. */
  let stoodAtLook = new Set<string>();
  const needAdvice = (need: HouseNeed | null, slot = -1): Pick<HeraldMessage, "adviceKey" | "adviceParams"> => {
    // Above the huts a town of workshops needs more than a well and a stall (mission 2).
    if (content.town !== null && need !== null) {
      if (need === "need.water" && slot >= 0 && (view.house(slot)?.waterLevel ?? 0) > 0) return { adviceKey: "herald.advice.need.water.clean" };
      const spoiler = need === "need.desirability" && slot >= 0 ? spoilerOf(view, content, slot) : null;
      if (spoiler !== null) return { adviceKey: "herald.advice.need.desirability.by", adviceParams: { building: { key: spoiler } } };
      if (need === "need.good" || need === "need.service" || need === "need.desirability") return { adviceKey: `herald.advice.${need}` };
    }
    const key = need === null ? undefined : ADVICE_BY_NEED[need];
    if (key !== undefined) return { adviceKey: key, adviceParams: { reach: span("tiles", wellReach) } };
    return need === null ? {} : { adviceKey: "herald.advice.need.else", adviceParams: { need: { key: need } } };
  };

  /** True when a road tile near a building's footprint lies under water. */
  const roadFloodedNear = (slot: number): boolean => {
    const { width, height, layers } = view.grid;
    const reach = tunables.floodedRoadReach;
    const x0 = Math.max(0, (buildings.x[slot] ?? 0) - reach);
    const y0 = Math.max(0, (buildings.y[slot] ?? 0) - reach);
    const x1 = Math.min(width - 1, (buildings.x[slot] ?? 0) + (buildings.w[slot] ?? 1) - 1 + reach);
    const y1 = Math.min(height - 1, (buildings.y[slot] ?? 0) + (buildings.h[slot] ?? 1) - 1 + reach);
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const tile = y * width + x;
        if ((layers.road[tile] ?? 0) !== 0 && (layers.flood[tile] ?? 0) !== 0) return true;
      }
    }
    return false;
  };

  /** The need of the step a house just fell from that it does not meet. */
  const lostNeed = (slot: number): HouseNeed | null => view.house(slot)?.nextNeeds?.find((line) => !line.met)?.need ?? null;

  /**
   * The water is back at its low level: said once, with the plots it never came to
   * (evening builder D-1): one message each, so that the card counts them and "show me"
   * leads to one of them. Called from the event that reports the level and from the daily
   * look: the core reports a level only when tiles go under or fall dry, so on a plain
   * whose lowest ground lies above the first step no event ever says "low water".
   */
  const floodGone = (out: HeraldMessage[]): void => {
    floodUp = false;
    floodSoonTold = false;
    out.push({ topic: "flood.gone", severity: "notice", textKey: "herald.flood.gone", adviceKey: "herald.flood.gone.advice" });
    const strength = view.flood.strengths[view.flood.strength];
    for (let slot = 0; slot < buildings.slots; slot++) {
      if (kindOf(slot)?.plot == null || isRubble(slot) || view.plot(slot)?.floodReachPermille !== 0) continue;
      out.push({
        topic: "flood.dryPlot", severity: "warning", textKey: "herald.flood.dryPlot", manyKey: "herald.flood.dryPlot.many",
        adviceKey: "herald.flood.dryPlot.advice", adviceParams: { strength: { key: strength?.nameKey ?? "" } }, place: placeOf(slot),
      });
    }
  };

  /**
   * The purse: "few rings left" and "on debt", each once per crossing (see the header).
   * Judged only when the purse has changed since it was last judged.
   */
  const purse = (out: HeraldMessage[]): void => {
    if (view.funds === purseSeen) return;
    purseSeen = view.funds;
    const city = view.city();
    if (city.sandbox) return;
    const allowance = view.mission.yearlyAllowance;
    const gift = view.mission.rescueGiftWaiting;
    const steps = nextStepWords(view, content) !== null;
    // A town that pays its own way looks to its tax and its wages, not to the Council.
    const earns = view.treasury() !== null;
    if (city.fundsState === "funds.debt") {
      // A town that falls straight into debt is told that, not also that rings are few.
      fundsLowTold = true;
      // Below the limit the town pays a loan back: that has a card of its own (own.loan, townCards.ts).
      if (earns && city.funds < city.debtLimit) {
        if (!fundsDebtTold) ended.push("fundsLow");
        fundsDebtTold = true;
        ended.push("fundsDebt");
        return;
      }
      if (!fundsDebtTold) {
        fundsDebtTold = true;
        ended.push("fundsLow");
        out.push({
          topic: "fundsDebt", severity: "warning", standing: 1,
          textKey: earns ? "herald.fundsDebt.town" : "herald.fundsDebt",
          adviceKey: gift > 0 ? "herald.fundsDebt.advice.gift" : earns ? "herald.fundsDebt.advice.town" : steps ? "herald.fundsDebt.advice.steps" : allowance > 0 ? "herald.fundsDebt.advice.allowance" : "herald.fundsDebt.advice",
          adviceParams: gift > 0 ? { limit: -city.debtLimit, amount: gift } : steps || earns ? { limit: -city.debtLimit } : allowance > 0 ? { limit: -city.debtLimit, amount: allowance } : { limit: -city.debtLimit },
          // A town with a purse of its own is told where its nearest rings lie (guide/earnings.ts).
          ...(earns && gift === 0 ? purseAdvice(view, content) : {}),
        });
      }
      return;
    }
    if (fundsDebtTold) ended.push("fundsDebt");
    fundsDebtTold = false;
    if (city.fundsState === "funds.low" && !fundsLowTold) {
      fundsLowTold = true;
      out.push({
        topic: "fundsLow", severity: "warning", standing: 1, textKey: "herald.fundsLow",
        ...(earns ? { adviceKey: "herald.fundsLow.advice.town" } : steps ? { adviceKey: "herald.fundsLow.advice.steps" } : allowance > 0 ? { adviceKey: "herald.fundsLow.advice.allowance", adviceParams: { amount: allowance } } : { adviceKey: "herald.fundsLow.advice" }),
      });
    } else if (city.funds * 100 >= city.lowFundsBelow * tunables.fundsFinePercent) {
      if (fundsLowTold) ended.push("fundsLow");
      fundsLowTold = false;
    }
  };

  const events = (batch: readonly SimEvent[]): HeraldMessage[] => {
    const out: HeraldMessage[] = [];
    const abandoned = new Set<number>();
    const fell = new Set<number>();
    const left = new Set<number>();
    /** The Council's grain of this batch, until the core's second report of it (goods entered a store) has gone by. */
    let fromCouncil: Extract<SimEvent, { readonly kind: "councilGrain" }> | null = null;
    /** Buildings that burnt down in this batch, by the id they had while they stood, with where their rubble lies. */
    const burnt = new Map<number, HeraldPlace>();
    /** And those that fell in from wear. */
    const fallen = new Map<number, HeraldPlace>();
    for (const event of batch) {
      if (event.kind === "houseAbandoned") abandoned.add(event.id);
      else if (event.kind === "houseTierChanged" && event.tier < event.previous) fell.add(event.id);
      else if (event.kind === "residentsChanged" && event.change < 0) left.add(event.id);
      else if (event.kind === "buildingBurnt" || event.kind === "buildingCollapsed") (event.kind === "buildingBurnt" ? burnt : fallen).set(event.previous, placeOfId(event.id) ?? { x: event.x, y: event.y, building: event.id });
    }
    for (const event of batch) {
      switch (event.kind) {
        case "residentsChanged": {
          const place = placeOfId(event.id);
          if (event.change > 0) {
            if (!memory.arrived) {
              memory.arrived = true;
              out.push(withPlace({
                topic: "arrived.first", severity: "notice", textKey: "herald.arrived.first", adviceKey: "herald.arrived.first.advice",
              }, place));
            } else {
              out.push(withPlace({ topic: "arrived", severity: "info", textKey: "herald.arrived", manyKey: "herald.arrived.many" }, place));
            }
          } else if (burnt.has(event.id)) {
            // The house burnt down under them: that, and not a step down, is why they left.
            out.push(withPlace({ topic: "left.fire", severity: "warning", textKey: "herald.left.fire", manyKey: "herald.left.fire.many", adviceKey: "herald.left.fire.advice" }, burnt.get(event.id)));
          } else if (event.cause === "leftCollapse") {
            out.push(withPlace({ topic: "left.collapse", severity: "warning", textKey: "herald.left.collapse", manyKey: "herald.left.collapse.many", adviceKey: "herald.left.collapse.advice" }, fallen.get(event.id) ?? place));
          } else if (event.cause === "leftSick") {
            const slot = buildings.slotOf(event.id);
            const { key, params } = slot < 0 ? healthHelp(view, content) ?? { key: "ui.care.help.healer" } : careCause(view, content, slot, "health");
            out.push(withPlace({ topic: "left.sick", severity: "warning", textKey: "herald.left.sick", manyKey: "herald.left.sick.many", adviceKey: key, ...(params === undefined ? {} : { adviceParams: params }) }, place));
          } else if (event.cause === "leftDiscontent") {
            out.push(withPlace({ topic: "left.unhappy", severity: "warning", textKey: "herald.left.unhappy", manyKey: "herald.left.unhappy.many", adviceKey: moodHelp(view, content).key }, place));
          } else if (event.cause === "leftHunger" || event.cause === "leftThirst") {
            // The want of the whole town took a family from a house that still stands.
            const topic = event.cause === "leftHunger" ? "left.hunger" : "left.thirst";
            out.push(withPlace({ topic, severity: "warning", textKey: `herald.${topic}`, manyKey: `herald.${topic}.many`, ...needAdvice(topic === "left.hunger" ? "need.food" : "need.water") }, place));
          } else if (abandoned.has(event.id) || event.cause === "leftBoth") {
            out.push(withPlace({
              topic: "left.noWaterNoFood", severity: "warning", textKey: "herald.left.noWaterNoFood", manyKey: "herald.left.noWaterNoFood.many",
              ...leavingAdvice(buildings.slotOf(event.id)),
            }, place));
          } else {
            const slot = buildings.slotOf(event.id);
            const need = slot < 0 ? null : lostNeed(slot);
            out.push(withPlace({ topic: `left.fell.${need ?? "none"}`, severity: "warning", textKey: "herald.left.fell", manyKey: "herald.left.fell.many", ...needAdvice(need, slot) }, place));
          }
          break;
        }
        case "houseTierChanged": {
          const place = placeOfId(event.id);
          if (event.tier > event.previous) {
            out.push(withPlace({ topic: `rose.${String(event.tier)}`, severity: "info", textKey: "herald.rose", textParams: tierName(event.tier), manyKey: "herald.rose.many" }, place));
          } else if (!left.has(event.id)) {
            // Nobody had to leave: the fall alone is the news.
            const slot = buildings.slotOf(event.id);
            const need = slot < 0 ? null : lostNeed(slot);
            out.push(withPlace({ topic: `fell.${need ?? "none"}`, severity: "notice", textKey: "herald.fell", textParams: tierName(event.tier), ...needAdvice(need, slot) }, place));
          }
          falling.delete(event.id);
          break;
        }
        case "houseAbandoned":
          if (dry.delete(event.id) && dry.size === 0) ended.push("houseDry");
          break;
        case "plotHarvested": {
          const place = placeOfId(event.id);
          const harvest: TextParams = { good: { key: content.goods[event.good]?.nameKey ?? "" }, amount: event.amount };
          if (event.amount <= 0) {
            out.push(withPlace({ topic: "harvest.none", severity: "notice", textKey: "herald.harvest.none", adviceKey: "herald.harvest.none.advice" }, place));
          } else if (!memory.harvested) {
            memory.harvested = true;
            out.push(withPlace({ topic: "harvest.first", severity: "notice", textKey: "herald.harvest.first", textParams: harvest, adviceKey: "herald.harvest.first.advice" }, place));
          } else {
            out.push(withPlace({ topic: "harvest", severity: "info", textKey: "herald.harvest", textParams: harvest, manyKey: "herald.harvest.many" }, place));
          }
          break;
        }
        case "goalChanged": {
          // A goal that was met and no longer holds is news (browser round 2, efficiency
          // player D-1: one rebuilt stall took 40 from the granary and the tick went away
          // without a word). The numbers are the core's own; the card goes when the goal holds again.
          const topic = `goal.lost.${String(event.goal)}`;
          const goal = view.goals()[event.goal];
          if (event.met) {
            ended.push(topic);
          } else if (goal !== undefined && view.tick > 0) {
            const good = goal.kind === "stock" ? content.goods[goal.good] : undefined;
            out.push(good !== undefined
              ? {
                  topic, severity: "notice", standing: 1, textKey: "herald.goal.lost.stock", textParams: { good: { key: good.nameKey }, value: goal.current, target: goal.target },
                  adviceKey: "herald.goal.lost.stock.advice", adviceParams: { good: { key: good.nameKey }, target: goal.target },
                }
              : { topic, severity: "notice", standing: 1, textKey: goal.kind === "population" ? "herald.goal.lost.population" : "herald.goal.lost", textParams: { value: goal.current, target: goal.target } });
          }
          break;
        }
        case "councilGrain":
          fromCouncil = event;
          out.push(withPlace({
            topic: "council.grain", severity: "notice", textKey: "herald.council.grain",
            textParams: { good: { key: content.goods[event.good]?.nameKey ?? "" }, amount: event.amount }, adviceKey: "herald.council.grain.advice",
          }, placeOfId(event.id)));
          break;
        case "goodsStored":
          storesHadFood ||= content.goods[event.good]?.category === "food";
          // The Council's grain was told by its own card just before.
          if (fromCouncil !== null && fromCouncil.id === event.id && fromCouncil.good === event.good && fromCouncil.amount === event.amount) {
            fromCouncil = null;
            break;
          }
          if (!memory.stored && content.goods[event.good]?.category === "food") {
            memory.stored = true;
            out.push(withPlace({
              topic: "stored.first", severity: "info", textKey: "herald.stored.first", textParams: { good: { key: content.goods[event.good]?.nameKey ?? "" } },
            }, placeOfId(event.id)));
          }
          break;
        case "floodForecast": {
          const strength = view.flood.strengths[event.strength];
          if (strength !== undefined) {
            out.push({
              topic: "flood.forecast", severity: "notice", textKey: "herald.flood.forecast", textParams: { strength: { key: strength.nameKey } },
              adviceKey: "herald.flood.forecast.advice",
            });
          }
          break;
        }
        case "floodChanged": {
          const up = event.level > view.flood.lowWaterLevel;
          if (up && !floodUp) out.push({ topic: "flood.came", severity: "notice", textKey: "herald.flood.came", adviceKey: "herald.flood.came.advice" });
          if (!up && floodUp) floodGone(out);
          floodUp = up;
          break;
        }
        case "fireRiskMarked":
          out.push(withPlace({
            ...signNoted("fireRisk"),
            topic: "fire.risk", severity: "warning", textKey: "herald.fire.risk", textParams: nameOf(event.building), manyKey: "herald.fire.risk.many",
            // What exactly the watch lacks at this building (refbook/watchFacts.ts), not only whether a post stands.
            ...fireRiskAdvice(event.id), standing: fireCount("fire.risk"),
          }, placeOfId(event.id)));
          break;
        case "fireStarted":
          out.push(withPlace({
            topic: "fire.burning", severity: "warning", textKey: "herald.fire.burning", textParams: nameOf(event.building), manyKey: "herald.fire.burning.many",
            adviceKey: `herald.fire.burning.advice.${watchKept()}`, adviceParams: fireDays, standing: fireCount("fire.burning"),
            // A fire does not wait behind other warnings for a place among the cards.
            pressing: true,
          }, placeOfId(event.id)));
          break;
        case "fireOut": {
          const slot = buildings.slotOf(event.id);
          out.push(withPlace({ topic: "fire.out", severity: "info", textKey: "herald.fire.out", textParams: nameOf(buildings.kind[slot] ?? -1), manyKey: "herald.fire.out.many" }, placeOfId(event.id)));
          break;
        }
        case "buildingBurnt":
          out.push(withPlace({
            topic: "fire.rubble", severity: "warning", textKey: "herald.fire.burnt", textParams: nameOf(event.building), manyKey: "herald.fire.burnt.many",
            adviceKey: `herald.fire.burnt.advice.${watchKept()}`, adviceParams: { percent: content.risk.rebuildCostPercent }, standing: fireCount("fire.rubble"),
          }, burnt.get(event.previous)));
          break;
        case "buildingRebuilt":
          if (event.after === "wear") out.push(...(care?.events(event) ?? []));
          else out.push(withPlace({ topic: "fire.rebuilt", severity: "info", textKey: "herald.fire.rebuilt", textParams: nameOf(event.building), manyKey: "herald.fire.rebuilt.many" }, placeOfId(event.id)));
          break;
        case "townWant": {
          const topic = `town.${event.want}`;
          if (event.months === 0) {
            ended.push(topic);
            // In a nearly empty town the card about the people says it all.
            if (view.trouble.fewMonths === 0) out.push({ topic: event.want === "famine" ? "town.fed" : "town.watered", severity: "notice", textKey: event.want === "famine" ? "herald.town.fed" : "herald.town.watered" });
            break;
          }
          if (view.trouble.fewMonths > 0) {
            ended.push(topic);
            break;
          }
          const row = view.annals().at(-1);
          const has = event.want === "famine" ? row?.fed : row?.watered;
          const percent = row === undefined || row.residents === 0 ? 0 : Math.floor(((has ?? 0) * 100) / row.residents);
          const left = row === undefined ? 0 : row.leftFire + row.leftHunger + row.leftThirst + row.leftBoth + row.leftFall + row.leftCleared + row.leftCollapse + row.leftSick + row.leftDiscontent;
          out.push({
            topic, severity: "warning", pressing: true, standing: 1,
            ...(event.monthsUntilLeaving > 0
              ? { textKey: `herald.town.${event.want}`, textParams: { percent, months: span("months", event.monthsUntilLeaving) } }
              : { textKey: `herald.town.${event.want}.leaving`, textParams: { percent, count: left } }),
            ...lackAdvice(event.want),
          });
          break;
        }
        case "townFew":
          if (event.monthsLeft === 0 && event.months > 0) break; // the town is lost: the last evening says it
          if (event.months === 0) {
            ended.push("town.few");
            out.push({ topic: "town.back", severity: "notice", textKey: "herald.town.few.over", textParams: people(event.residents) });
            break;
          }
          out.push({
            topic: "town.few", severity: "warning", pressing: true, standing: 1,
            ...(event.monthsLeft === 1
              ? { textKey: "herald.town.lastMonth", textParams: people(event.residents) }
              : { textKey: "herald.town.hardly", textParams: { ...people(event.residents), months: span("months", event.monthsLeft) } }),
            ...lackAdvice(null),
          });
          break;
        case "councilGift":
          if (event.reason === "council.gift.rescue") {
            out.push({ topic: "council.rescue", severity: "warning", textKey: "herald.council.rescue", textParams: { amount: event.amount }, adviceKey: "herald.council.rescue.advice" });
          } else {
            out.push({ topic: "council.allowance", severity: "info", textKey: "herald.council.allowance", textParams: { amount: event.amount } });
          }
          break;
        case "councilStepPaid": {
          const step = view.mission.councilSteps()[event.step];
          if (step === undefined) break;
          const next = nextStepWords(view, content);
          out.push({
            topic: `council.step.${String(event.step)}`, severity: "notice", textKey: `herald.council.step.${stepWord(content, step)}`,
            textParams: { ...stepParams(content, step), amount: event.amount },
            ...(next === null ? { adviceKey: "council.next.none" } : { adviceKey: next.key, adviceParams: next.params }),
          });
          break;
        }
        case "councilQuestionAsked":
          out.push({
            topic: "council.question.asked", severity: "notice", standing: 1, textKey: "herald.question.asked",
            adviceKey: "herald.question.asked.advice", adviceParams: { days: span("days", view.mission.question()?.daysToAnswer ?? 0) },
          });
          break;
        case "councilQuestionAnswered":
          ended.push("council.question.asked");
          if (event.late) out.push({ topic: "council.question.late", severity: "info", textKey: "herald.question.late" });
          break;
        case "councilQuestionMet":
        case "councilQuestionMissed": {
          const met = event.kind === "councilQuestionMet";
          out.push({
            topic: met ? "council.question.met" : "council.question.missed", severity: "notice",
            textKey: met ? `herald.question.met.${event.question}` : `herald.question.missed.${event.hungry ? "hungry" : event.question}`,
            textParams: { value: event.current, target: event.target, amount: event.amount },
          });
          break;
        }
        case "visitorsArrived": {
          const caller = callerOf(content, view).words;
          const visit = view.mission.visitors();
          // Whoever brings bread says first whether the town needs any: nobody has to open the shop out of duty.
          const bread = visit?.offer?.buys.find((ware) => ware.ware === "good");
          const { offer } = visit ?? {};
          // What they would buy: household ware when there is some to spare, and in a town in debt when there is any (D_naveth_buys_wares). Grain
          // when there is some to spare, in debt when there is more than the town eats until the harvest: nobody is told to sell the bread they will miss (D_fair_caravan_prices).
          const free = offer == null ? [] : quoteDeal(offer, [], []).sells.map((sell) => sell.all > 0);
          const state = caller === "" ? (offer?.sells.some((sell) => !sell.food) === true ? ".brings" : "") : caller === ".soku" ? (free.some(Boolean) ? ".spare" : ".none") : event.gift > 0 ? ".gift" : (bread?.need ?? 0) > 0 ? ".need" : ".enough";
          const debt = (offer?.ours ?? 0) < 0;
          const ready = offer?.sells.some((sell, i) => !sell.food && (free[i] === true || (debt && sell.inStore > 0))) === true;
          const grain = offer?.sells.some((sell, i) => sell.food && (free[i] === true || (debt && sell.inStore > sell.eaten))) === true;
          // Imrel's caravan buys household ware in mission 2 and grain alone in mission 1, where its words are the old ones (D_imrel_in_mission_2).
          const buysWare = offer?.sells.some((sell) => !sell.food) === true;
          const wares = caller === ".soku" || (caller === "" && !buysWare) || !(ready || grain) ? null : `herald.caravan.${ready ? (grain ? "both" : "wares") : "grain"}.${debt ? "debt" : "spare"}`;
          out.push(withPlace({
            topic: "caravan.here", severity: "notice", standing: 1, textKey: `herald.caravan.here${caller}`, adviceKey: `herald.caravan.here${caller}.advice${state}${wares === null ? "" : ".wares"}`,
            adviceParams: {
              days: span("days", visit?.daysLeft ?? 0), ...(caller === "" ? {} : { home: options.homeLine?.(caller) ?? "", gift: event.gift }),
              ...(wares === null ? {} : { wares: { key: wares, params: { purse: event.purse } } }),
            },
          }, placeOfId(event.store)));
          break;
        }
        case "visitorsAdmitted": {
          const months = view.mission.callers();
          const month = (index: number): TextParam => ({ key: content.calendar.months[index]?.nameKey ?? "book.val.none" });
          const other = months.find((one) => one.walkerKind !== event.walkerKind)?.months[0] ?? -1;
          out.push({ topic: "caravan.road", severity: "notice", textKey: "herald.caravan.road.soku", adviceKey: "herald.caravan.road.soku.advice", adviceParams: { month: month(event.month), other: month(other) } });
          break;
        }
        case "visitorsJoined": {
          const [first, second] = event.months.map((index): TextParam => ({ key: content.calendar.months[index]?.nameKey ?? "book.val.none" }));
          out.push({ topic: "caravan.road", severity: "notice", textKey: "herald.caravan.road.imrel", adviceKey: "herald.caravan.road.imrel.advice", adviceParams: { purse: event.purse, first: first ?? "", second: second ?? "" } });
          break;
        }
        case "visitorsBuy": {
          // These lines are about Naveth's caravan; no other has changed its terms yet.
          if (callerBy(content, view.mission.callers()[0]?.walkerKind ?? -1).words !== ".naveth") break;
          const key = !event.again ? "herald.caravan.buys" : event.purseOnly ? "herald.caravan.buys.purse" : "herald.caravan.buys.again";
          const [first, second] = (view.mission.callers()[0]?.months ?? []).map((index): TextParam => ({ key: content.calendar.months[index]?.nameKey ?? "book.val.none" }));
          const card = {
            topic: "caravan.buys", severity: "notice" as const, textKey: key, adviceKey: event.standing ? `${key}.advice.here` : `${key}.advice`,
            adviceParams: { purse: event.purse, first: first ?? "", second: second ?? "" },
          };
          out.push(event.standing ? withPlace(card, placeOfId(event.store)) : card);
          break;
        }
        case "visitorsTraded": {
          // In debt, or just out of it, the rings are what counts.
          const debt = event.sold === 0 ? null : event.funds < 0 ? "debt" : event.funds - event.sold + event.bought < 0 ? "clear" : null;
          if (event.stored > 0 && event.sold === 0) {
            out.push({ topic: "caravan.traded", severity: "notice", textKey: "herald.caravan.traded.stored", textParams: { units: event.stored, bought: event.bought }, adviceKey: "herald.caravan.got.stored" });
            break;
          }
          const got = event.jars > 0 ? (event.animals > 0 ? "both" : "treat") : event.animals > 0 ? "animals" : (debt ?? (event.stored > 0 ? "stored" : null));
          out.push({
            // As weighty as "they are here", so that the newest of the two is on top of the caravan's card.
            topic: "caravan.traded", severity: "notice", textKey: `herald.caravan.traded.${event.sold === 0 ? "bought" : event.bought === 0 ? "sold" : "both"}`,
            textParams: { units: event.units, sold: event.sold, bought: event.bought }, ...(got === "debt" ? { adviceParams: { debt: -event.funds } } : {}), ...(got === null ? {} : { adviceKey: got === "treat" && callerOf(content, view).words === ".soku" ? "herald.caravan.got.treat.soku" : `herald.caravan.got.${got}` }),
          });
          break;
        }
        case "guestsArrived": {
          const stay = view.mission.guests()?.daysLeft ?? 0;
          out.push(withPlace({ topic: "guests.here", severity: "notice", standing: 1, textKey: arrivedKey(content, event.walkerKind, event.visits), adviceKey: "herald.guests.advice", adviceParams: { days: span("days", stay) } }, placeOfId(event.store)));
          break;
        }
        case "guestsAnswered":
          ended.push("guests.here");
          // Their window has said it to the player; the log keeps it.
          out.push({ topic: "guests.answered", severity: "info", textKey: afterKey(content, event.walkerKind, event.choice, visitsOf(event.walkerKind)) });
          break;
        case "guestsLeft":
          ended.push("guests.here");
          out.push(event.reason === "time" ? { topic: "guests.left", severity: "info", textKey: leftKey(content, event.walkerKind, visitsOf(event.walkerKind)) }
            : { topic: "guests.left", severity: "notice", textKey: `herald.guests.left.${event.reason}`, adviceKey: `herald.guests.left.${event.reason}.advice` });
          break;
        case "visitorsLeft":
          ended.push("caravan.here", "caravan.buys");
          // Who buys nothing has no purse to speak of.
          out.push(event.reason === "time" && callerOf(content, view).words !== "" ? { topic: "caravan.left", severity: "info", textKey: `herald.caravan.left${callerOf(content, view).words}`, ...(callerOf(content, view).words === ".naveth" && event.next > 0 ? { adviceKey: "herald.caravan.left.next", adviceParams: { rings: event.next } } : {}) }
            : event.reason === "time" ? { topic: "caravan.left", severity: "info", textKey: "herald.caravan.left", adviceKey: "herald.caravan.left.next", adviceParams: { rings: event.next } }
            : { topic: "caravan.left", severity: "notice", textKey: `herald.caravan.left.${event.reason}`, adviceKey: `herald.caravan.left.${event.reason}.advice` });
          break;
        case "buildingRemoved":
          reported.delete(event.id);
          falling.delete(event.id);
          dry.delete(event.id);
          full.delete(event.id);
          noWay.delete(event.id);
          own?.removed(event.id);
          break;
        default:
          out.push(...(own?.events(event) ?? []), ...signedCare(care?.events(event) ?? []), ...familyEvents(event, placeOfId, content.families?.firstNames ?? []), ...(keepers?.events(event) ?? []), ...(works?.events(event) ?? []), ...(valley?.events(event) ?? []));
          if (event.kind === "familiesBegan") ended.push("families.offer");
          ended.push(...(care?.over() ?? []));
      }
    }
    purse(out);
    return out;
  };

  /**
   * What would bring hands to a building that has none. With no free place in the houses
   * the remedy is more lots. With free places standing empty it is not: then the question
   * is why no family takes them. First what the core says stops everybody (`view.arrivals`:
   * hunger, thirst, a mood below `housing.migrationMinMood`). Else, while a place with water is
   * free, families do come and only the calendar holds them (how many is settled when a month
   * begins): one dry lot at the edge of the town is no reason to dig (browser round 3, efficiency
   * player D-2). Water is named only when every free place lacks it.
   */
  const handsAdvice = (city: { readonly vacancy: number }): TextKey => {
    if (city.vacancy <= 0) return "herald.noWorkers.advice";
    const { hold } = view.arrivals();
    if (hold === "lowMood" || hold === "food" || hold === "water") return "herald.noWorkers.advice.noOneComes";
    const room = freeRoom(view, content, wellCouldReach);
    if (room.watered > 0) return "herald.noWorkers.advice.coming";
    // "Dig a well near those lots" is advice only where a well could reach one of them
    // (browser round 2, breaker D-7: it was given three times for houses beyond any well).
    if (room.dryLots > 0) return "herald.noWorkers.advice.needs";
    // Free places nobody can be sent to (no way leads there) are as good as none.
    if (room.dryLotsBeyond === 0) return "herald.noWorkers.advice";
    return carriersWaterLots(view, content) ? "herald.noWorkers.advice.needsFood.carried" : "herald.noWorkers.advice.needsFood";
  };

  /** The first card that goes with a sign of a kind also says what the sign is. */
  const signNoted = (kind: SignKind): Pick<HeraldMessage, "noteKey"> => {
    if (memory.signs[kind]) return {};
    memory.signs[kind] = true;
    return { noteKey: `herald.sign.${kind}` };
  };

  /** The cards about worn and sick houses, each with the word on its sign the first time. */
  const signedCare = (told: readonly HeraldMessage[]): HeraldMessage[] =>
    told.map((message) => (message.topic === "care.worn" ? { ...message, ...signNoted("worn") } : message.topic === "care.sick" ? { ...message, ...signNoted("sick") } : message));

  /** What helps a stall that has nothing to sell. */
  const stallAdvice = (slot: number): SignLine =>
    haulWords(view, content, slot, "supply")?.help ?? (memory.harvested || harvestMonth === null
      ? { key: "herald.stallEmpty.advice" }
      : { key: "herald.stallEmpty.advice.first", params: { month: { key: harvestMonth } } });

  const signAdvice = (slot: number, kind: SignKind): SignLine => {
    const of = ({ adviceKey, adviceParams }: Pick<HeraldMessage, "adviceKey" | "adviceParams">): SignLine =>
      ({ key: adviceKey ?? "", ...(adviceParams === undefined ? {} : { params: adviceParams }) });
    // The panel's own sentence on what the watch lacks at this building.
    if (kind === "fireRisk") return watchCauseLine(watchOver(view, content, slot));
    if (kind === "sick" && view.house(slot)?.inCare === true) return { key: "sign.sick.visited" };
    if (kind === "worn" || kind === "sick") {
      const { key, params } = careCause(view, content, slot, kind === "worn" ? "wear" : "health");
      return { key, ...(params === undefined ? {} : { params }) };
    }
    if (kind === "noGoods") return craftWords(view, content, slot)?.help ?? stallAdvice(slot);
    if (kind === "noRoad") return { key: roadFloodedNear(slot) ? "herald.roadFlooded.advice" : "herald.noRoad.advice" };
    const city = view.city();
    if (city.population === 0) return { key: "sign.noHands.empty" };
    if (city.employed < city.workforce) return { key: "sign.noHands.soon", params: { free: city.workforce - city.employed } };
    return of({ adviceKey: handsAdvice(city), adviceParams: { workforce: city.workforce, jobs: city.jobs } });
  };

  /** Explains each kind of sign that stands in the town for the first time: on a card of this look, or on one of its own. */
  const explainSigns = (out: HeraldMessage[], day: number): void => {
    for (const kind of SIGN_KINDS) {
      if (memory.signs[kind]) continue;
      const shown = (slot: number): boolean =>
        kindOf(slot)?.plot === null && signKinds(view, content, slot).includes(kind) && (kind !== "noHands" || (buildings.builtDay[slot] ?? 0) + signGraceDays < day);
      let first = 0;
      while (first < buildings.slots && !shown(first)) first += 1;
      if (first >= buildings.slots) continue;
      const card = out.findIndex((message) => SIGN_TOPICS[kind].some((topic) => message.topic === topic || message.topic.startsWith(`${topic}.`)));
      const noted = signNoted(kind).noteKey;
      // A workshop shows the stall's sign for its own reason, and in its own words.
      const noteKey = noted !== undefined && kind === "noGoods" && buildings.producer(first) !== null ? "herald.sign.noGoods.craft" : noted;
      const message = out[card];
      if (noteKey === undefined) continue;
      if (message !== undefined) out[card] = { ...message, noteKey };
      else {
        const { key, params } = signAdvice(first, kind);
        out.push({ topic: `sign:${kind}`, severity: "notice", textKey: noteKey, adviceKey: key, ...(params === undefined ? {} : { adviceParams: params }), place: placeOf(first) });
      }
    }
  };

  /** A report of a building that is not a house, as a message, or null for one that needs no card. */
  const reportMessage = (slot: number, kind: BuildingKindDef, report: BuildingReport, city: { readonly workforce: number; readonly jobs: number; readonly vacancy: number; readonly mood: number }): HeraldMessage | null => {
    const name: TextParams = { building: { key: kind.nameKey } };
    const place = placeOf(slot);
    switch (report) {
      case "report.noRoad":
        // A warning: it stays until a road is laid (it is retracted then) or it is dismissed.
        // A building may be placed away from a road (PRD FR-ROAD-03), so this card is what
        // keeps the player from forgetting it.
        return roadFloodedNear(slot)
          ? { topic: "roadFlooded", severity: "info", textKey: "herald.roadFlooded", textParams: name, adviceKey: "herald.roadFlooded.advice", place }
          : { topic: "noRoad", severity: "warning", textKey: "herald.noRoad", textParams: name, adviceKey: "herald.noRoad.advice", place };
      case "report.route.flooded":
        return { topic: "roadFlooded", severity: "info", textKey: "herald.roadFlooded", textParams: name, adviceKey: "herald.roadFlooded.advice", place };
      case "report.noWorkers":
      case "report.idle":
        // The fields took the hands of a shrine: that has a line of its own, with the way to the order of work.
        if (kind.service >= 0 && keepers?.speaksFor(kind.service) === true) return null;
        return {
          topic: "noWorkers", severity: "notice", textKey: "herald.noWorkers", textParams: name, manyKey: "herald.noWorkers.many",
          adviceKey: handsAdvice(city), adviceParams: { workforce: city.workforce, jobs: city.jobs }, place,
        };
      case "report.cart.nowhere": {
        const words = haulWords(view, content, slot, "cart");
        if (words === null) return null;
        const byRoad = words.fault === "apart" || words.fault === "far" || words.fault === "flooded";
        return {
          topic: byRoad ? `harvestStuck.${words.fault}` : "harvestStuck", severity: "warning",
          ...(byRoad ? { textKey: words.cause.key, ...(words.cause.params === undefined ? {} : { textParams: words.cause.params }) } : { textKey: "herald.harvestStuck" }),
          adviceKey: words.help?.key ?? "herald.harvestStuck.advice.none", ...(words.help?.params === undefined ? {} : { adviceParams: words.help.params }),
          place: words.place,
        };
      }
      case "report.plot.underWater":
        return { topic: "harvestUnderWater", severity: "info", textKey: "herald.harvestUnderWater", adviceKey: "herald.harvestUnderWater.advice", place };
      case "report.route.none":
        return { topic: "noRoute", severity: "notice", textKey: "herald.noRoute", textParams: name, adviceKey: "herald.noRoute.advice", place };
      case "report.store.nothing": {
        // A stall that still holds goods has something to sell: that the stores are empty is the stores' own card.
        if (buildings.stockTotal(slot) > 0) return null;
        const words = haulWords(view, content, slot, "supply");
        if (words === null) return null;
        const advice = stallAdvice(slot);
        return {
          // Food lies in a store and cannot get here: that is mended by the player and not by the next harvest.
          ...(words.fault === "noStore" ? { topic: "stallEmpty", severity: "notice" as const } : { topic: `stallCut.${words.fault}`, severity: "warning" as const }),
          textKey: words.fault === "noStore" ? "herald.stallEmpty" : `herald.stallCut.${words.fault}`,
          ...(words.cause.params === undefined ? {} : { textParams: words.cause.params }),
          adviceKey: advice.key, ...(advice.params === undefined ? {} : { adviceParams: advice.params }), place: words.place,
        };
      }
      case "report.store.held":
        return buildings.stockTotal(slot) > 0 ? null : { topic: "stallHeld", severity: "notice", textKey: "herald.works.held", adviceKey: "herald.works.reserve.advice", place };
      default:
        // Fire and rubble are not told from reports: they have their own states (see the header).
        return null;
    }
  };

  /** A report that is no news yet: hands are shared out once a day, and a town without people has none. */
  const tooEarly = (slot: number, report: BuildingReport | null, city: { readonly population: number; readonly workforce: number; readonly employed: number }, day: number): boolean =>
    (report === "report.noWorkers" || report === "report.idle")
    // Free hands in town mean the next sharing-out has not come yet (plots are sown on the
    // day the water leaves and get their hands a day later): "24 hands, 23 needed, 4
    // buildings without workers" was this (browser round 2, evening builder D-3).
    && (city.population === 0 || (buildings.builtDay[slot] ?? 0) >= day - 1 || city.employed < city.workforce);
  const isFull = (slot: number, kind: BuildingKindDef): boolean => kind.storage !== null && buildings.stockTotal(slot) >= kind.storage.capacity;
  /** The lasting states of a house with residents: without water and food, and about to fall. */
  const homeStates = (slot: number): { readonly dry: boolean; readonly failing: HouseNeed | null; readonly called: TextKey; readonly checksUntilFall: number } | null => {
    const house = view.house(slot);
    if (house === null) return null;
    // What has come back since the last monthly check is no trouble any more.
    const lack = lacksNow(house);
    return { dry: houseSupply(house, content).dry, failing: lack?.need ?? null, called: lack === null ? "" : needWords(content, lack).labelKey, checksUntilFall: house.checksUntilFall };
  };

  /** Units of food in a building. */
  const foodIn = (slot: number): number => {
    let units = 0;
    for (let good = 0; good < content.goods.length; good++) if (content.goods[good]?.category === "food") units += buildings.stock(slot, good);
    return units;
  };
  const isHousingFull = (city: ReturnType<SimView["city"]>): boolean => city.capacity > 0 && city.vacancy === 0 && city.population >= city.capacity;

  /** Counts every lasting state as it stands now. The scan tells by the same answers. */
  const standing = (): StandingState[] => {
    const found = new Map<string, Omit<StandingState, "topic">>();
    const stand = (topic: string, slot: number): void => {
      const known = found.get(topic);
      found.set(topic, known === undefined ? { count: 1, place: placeOf(slot) } : { ...known, count: known.count + 1 });
    };
    let food = 0;
    let stores = 0;
    const day = today();
    const city = view.city();
    for (let slot = 0; slot < buildings.slots; slot++) {
      const kind = kindOf(slot);
      if (kind === undefined) continue;
      const fire = fireState(slot);
      if (fire !== null) stand(fire, slot);
      // Rubble is nothing but rubble: it has no road to miss and no hands to want.
      if (isRubble(slot)) continue;
      if (kind.role === "house") {
        if ((buildings.residents[slot] ?? 0) === 0) {
          if (buildings.report(slot) === "report.route.none") stand("noWay", slot);
          continue;
        }
        const home = homeStates(slot);
        if (home?.dry === true) stand("houseDry", slot);
        if (home !== null && home.failing !== null) stand(`houseFalling.${home.failing}`, slot);
        continue;
      }
      if (kind.role === "storage") {
        if (isFull(slot, kind)) stand("storeFull", slot);
        if (storesFood(kind)) stores += 1;
        food += foodIn(slot);
      }
      const report = buildings.report(slot);
      if (report === null || tooEarly(slot, report, city, day)) continue;
      const message = reportMessage(slot, kind, report, city);
      // The place of a stuck harvest is the store at fault, which the message already names.
      if (message !== null) {
        const known = found.get(message.topic);
        found.set(message.topic, known === undefined ? { count: 1, place: message.place ?? placeOf(slot) } : { ...known, count: known.count + 1 });
      }
    }
    for (const { topic, ...state } of [...(own?.standing() ?? []), ...(care?.standing() ?? []), ...(keepers?.standing() ?? []), ...(valley?.standing() ?? [])]) found.set(topic, state);
    const one = (topic: string, state: Partial<StandingState> = {}): void => void found.set(topic, { count: 1, ...state });
    if (food === 0 && stores > 0 && city.population > 0) one("storesEmpty");
    if (isHousingFull(city)) one("housingFull");
    if (!city.sandbox) {
      const debt = city.fundsState === "funds.debt";
      // Below the limit the card of the loan speaks (own.loan).
      if (debt && !(view.treasury() !== null && city.funds < city.debtLimit)) one("fundsDebt");
      if (!debt && fundsLowTold) one("fundsLow");
    }
    view.goals().forEach((goal, index) => {
      if (!goal.met) one(`goal.lost.${String(index)}`, { textParams: { value: goal.current } });
    });
    // Who waits for the player, and for how long still.
    const days = (left: number): Partial<StandingState> => ({ adviceParams: { days: span("days", left) } });
    const visit = view.mission.visitors();
    if (visit?.stage === "standing") one("caravan.here", days(visit.daysLeft));
    const strangers = view.mission.guests();
    if (strangers?.stage === "standing" && strangers.answered < 0) one("guests.here", days(strangers.daysLeft));
    const question = view.mission.question();
    // The offer waits until it is taken; before its card was shown it is no news of the journal's.
    if (memory.offered && familyOffer(view, view.families()) !== null) one("families.offer");
    if (question?.taken === false) one("council.question.asked", days(question.daysToAnswer));
    // The town as a whole: one state each, with the place its card named.
    const { famineMonths, thirstMonths, fewMonths } = view.trouble;
    const whole = (topic: string, want: TownWant | null): void => void found.set(topic, { count: 1, place: lackAdvice(want).place, pressing: true });
    if (fewMonths > 0) whole("town.few", null);
    else {
      if (famineMonths > 0) whole("town.famine", "famine");
      if (thirstMonths > 0) whole("town.thirst", "thirst");
    }
    const burning = found.get("fire.burning");
    if (burning !== undefined) found.set("fire.burning", { ...burning, pressing: true });
    return [...found].map(([topic, state]) => ({ topic, ...state }));
  };

  /** `opened`: the first look at a town; the signs over its buildings are explained when they are news. */
  const scan = (opened = false): HeraldMessage[] => {
    const out: HeraldMessage[] = [];
    const day = today();
    const city = view.city();
    let storedFood = 0;
    let stores = 0;
    for (let slot = 0; slot < buildings.slots; slot++) {
      const kind = kindOf(slot);
      if (kind === undefined) continue;
      const id = buildings.idAt(slot);
      if (kind.role === "house") {
        const residents = buildings.residents[slot] ?? 0;
        if (residents === 0) {
          falling.delete(id);
          dry.delete(id);
          if (buildings.report(slot) === "report.route.none") {
            if (!noWay.has(id)) {
              noWay.add(id);
              out.push({ topic: "noWay", severity: "notice", textKey: "herald.noWay", adviceKey: "herald.noWay.advice", place: placeOf(slot) });
            }
          } else {
            noWay.delete(id);
          }
          continue;
        }
        const home = homeStates(slot);
        if (home === null) continue;
        if (home.dry) {
          if (!dry.has(id)) {
            dry.set(id, day);
            out.push({
              topic: "houseDry", severity: "warning", textKey: "herald.houseDry", textParams: { months: span("months", content.housing.abandonMonths) },
              manyKey: "herald.houseDry.many", ...leavingAdvice(slot), place: placeOf(slot),
            });
          }
        } else {
          dry.delete(id);
        }
        if (home.failing !== null) {
          if (!falling.has(id)) {
            falling.add(id);
            out.push({
              topic: `houseFalling.${home.failing}`, severity: "warning", textKey: "herald.houseFalling",
              textParams: { need: { key: home.called }, months: span("months", home.checksUntilFall) }, manyKey: "herald.houseFalling.many",
              ...needAdvice(home.failing, slot), place: placeOf(slot),
            });
          }
        } else {
          falling.delete(id);
        }
        continue;
      }
      if (kind.role === "storage") {
        if (storesFood(kind)) stores += 1;
        storedFood += foodIn(slot);
        const fullNow = isFull(slot, kind);
        if (fullNow && !full.has(id)) {
          full.add(id);
          const help = storesFood(kind) ? fullStoreAdvice(view, content, "herald.storeFull.advice") : { key: "herald.storeFull.advice.yard" };
          out.push({ topic: "storeFull", severity: "notice", textKey: "herald.storeFull", textParams: { building: { key: kind.nameKey } }, adviceKey: help.key, ...(help.params === undefined ? {} : { adviceParams: help.params }), place: placeOf(slot) });
        } else if (!fullNow) {
          full.delete(id);
        }
      }
      const report = buildings.report(slot);
      // A building placed today or yesterday has not had its share of hands yet, and a town
      // without people has none to give: neither is news.
      if (tooEarly(slot, report, city, day)) continue;
      // A crop that stays is told again when its cause changes: the advice is then another.
      // A stall is told when it has nothing left, not while it still hands out what it holds.
      const key = report === "report.cart.nowhere" ? `${report}:${buildings.cartBlock(slot)?.reason ?? ""}`
        : report === "report.store.nothing" ? `${report}:${buildings.stockTotal(slot) > 0 ? "some" : (buildings.supplyBlock(slot)?.reason ?? "")}` : (report ?? "");
      if (reported.get(id) === key) continue;
      reported.set(id, key);
      if (report === null) continue;
      const message = reportMessage(slot, kind, report, city);
      if (message !== null) out.push(message);
    }

    out.push(...(own?.look(day) ?? []), ...(keepers?.look() ?? []), ...(valley?.look() ?? []));
    const offer = !opened && !memory.offered ? familyOffer(view, view.families()) : null;
    if (offer !== null) {
      memory.offered = true;
      out.push(offer);
    }
    if (!opened) explainSigns(out, day);

    // The stores as a whole: food there was, and is no more.
    if (storedFood > 0) {
      if (storesEmptyTold) ended.push("storesEmpty");
      storesHadFood = true;
      storesEmptyTold = false;
    } else if (stores > 0 && storesHadFood && city.population > 0 && !storesEmptyTold) {
      storesEmptyTold = true;
      // Empty stores are not an empty town (browser round 2, first-time player D-2: a red
      // card "the granaries have run out of food" stood while the stall held 14 and every
      // house had food for 3 months). While stalls or larders hold food the card says where
      // the food is, by the same counts as the panels (`townFacts`, the census), and is no
      // warning; it is one only when nothing is left anywhere.
      const held = townFacts(view, content, wellCouldReach).stallFood;
      if (held > 0 || city.fedResidents > 0) {
        out.push({
          topic: "storesEmpty", severity: "notice", textKey: "herald.storesEmpty.elsewhere",
          adviceKey: harvestMonth === null ? "herald.storesEmpty.elsewhere.advice.noMonth" : "herald.storesEmpty.elsewhere.advice",
          adviceParams: { stalls: held, fed: city.fedResidents, residents: city.population, ...(harvestMonth === null ? {} : { month: { key: harvestMonth } }) },
        });
      } else {
        // Before the first harvest the food that ran out was the Council's grain: more plots would not have helped yet.
        out.push({
          topic: "storesEmpty", severity: "warning", textKey: "herald.storesEmpty",
          ...(memory.harvested || harvestMonth === null
            ? { adviceKey: "herald.storesEmpty.advice" }
            : { adviceKey: "herald.stallEmpty.advice.first", adviceParams: { month: { key: harvestMonth } } }),
        });
      }
    }

    purse(out);

    if (isHousingFull(city)) {
      if (!housingFullTold) {
        housingFullTold = true;
        out.push({ topic: "housingFull", severity: "notice", textKey: "herald.housingFull", adviceKey: "herald.housingFull.advice" });
      }
    } else if (city.vacancy > 0) {
      housingFullTold = false;
    }

    const flood = view.flood;
    if (flood.active && floodUp && flood.levelFp <= flood.lowWaterLevel * FP_ONE) floodGone(out);
    if (flood.active && !floodUp && !floodSoonTold) {
      const low = flood.lowWaterLevel * FP_ONE;
      for (let days = 1; days <= tunables.floodWarnDays; days++) {
        // One whole height step above low water is when the layer first shows water.
        if (flood.levelFpAt(view.tick + days * ticksPerDay) >= low + FP_ONE) {
          floodSoonTold = true;
          out.push({ topic: "flood.soon", severity: "notice", textKey: "herald.flood.soon", textParams: { days: span("days", days) }, adviceKey: "herald.flood.soon.advice" });
          break;
        }
      }
    }
    // Every message about a lasting state says how many buildings are in it now; and a state
    // that had buildings at the last look and has none now is over: its card need not stay.
    const states = standing();
    const stands = new Set(states.map((state) => state.topic));
    for (const topic of stoodAtLook) if (!stands.has(topic)) ended.push(topic);
    stoodAtLook = stands;
    for (let i = 0; i < out.length; i++) {
      const message = out[i];
      const state = message === undefined ? undefined : states.find((found) => found.topic === message.topic);
      if (message !== undefined && state !== undefined) out[i] = { ...message, standing: state.count };
    }
    return out;
  };

  return {
    events,
    look() {
      const day = today();
      if (day < lastLookDay + tunables.scanEveryDays && day >= lastLookDay) return [];
      lastLookDay = day;
      return scan();
    },
    prime() {
      lastLookDay = today();
      const found = scan(true).filter((message) => message.standing !== undefined);
      ended.length = 0;
      memory.arrived ||= view.city().population > 0;
      return found;
    },
    over: () => ended.splice(0),
    standing,
    dryDays(buildingId) {
      const since = dry.get(buildingId);
      return since === undefined ? null : Math.max(0, today() - since);
    },
    signAdvice,
    memory: () => ({ ...memory, signs: { ...memory.signs } }),
    remember(saved) {
      if (typeof saved !== "object" || saved === null) return;
      const raw = saved as Record<string, unknown>;
      memory.arrived ||= raw["arrived"] === true;
      memory.harvested ||= raw["harvested"] === true;
      memory.stored ||= raw["stored"] === true;
      memory.offered ||= raw["offered"] === true;
      const signs = raw["signs"];
      if (typeof signs === "object" && signs !== null) for (const kind of SIGN_KINDS) memory.signs[kind] ||= (signs as Record<string, unknown>)[kind] === true;
    },
  };
}
