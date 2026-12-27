// The first page of the town's sheet, the overview of the town (D_stores_and_overview; PRD
// FR-COUN-01, 03, 05, 06): what is most urgent now, what holds each goal back, who lives here,
// what the mood is made of, and this year beside the last. It is worked out from the samples of
// the other pages and from the view, so that it never says another number than they do.
//
// Which matter is urgent and where it leads is a list in the data (data/town-sheet.json). Here
// is only how each of its facts is read from the town.

import type { AdviceFact, ContentDb, MissionSpec, TownSheetDef } from "@rc/content";
import type { AnnalMonth, SimView } from "@rc/sim-core";
import type { AdviceSample, FamiliesSample, GoalHoldSample, KnotSample, MoodReasonSample, ReasonLine, TextParams, TownOverviewSample, TownSample, TownYearRow } from "@rc/ui";

import { hallWithoutHands, reckonerMissing } from "../guide/idleHall";
import { stallGoods, tenthsToHarvest } from "../guide/townFacts";
import { moodParts } from "../refbook/careFacts";
import { storedUnits } from "./cityReadings";
import { highestTier } from "./goodChain";
import { tierHold } from "./tierHold";
import { siteHoldLine } from "./townWorks";
import { lastHarvests, type Home } from "./townStores";

export interface OverviewReaderOptions {
  readonly view: SimView;
  readonly content: ContentDb;
  readonly mission: MissionSpec | null;
  readonly tuning: TownSheetDef;
}

/** What the other pages say of the same town. */
export type OtherPages = Omit<TownSample, "overview">;

/** A fact with the numbers its text names. */
interface Fact { readonly value: number; readonly params?: TextParams }

/** The page that goes further for each part of the mood. */
const MOOD_PAGES = { unpaid: "treasury", water: "care", food: "stores", work: "hands", tax: "treasury", wage: "treasury", healer: "care", keepers: "keepers", feast: "keepers" } as const;

export function createOverviewReader({ view, content, mission, tuning }: OverviewReaderOptions): (pages: OtherPages, homes: readonly Home[]) => TownOverviewSample {
  const { calendar, housing } = content;
  const yearLong = calendar.months.length;
  const highest = highestTier(content, mission);
  const months = (count: number) => ({ key: "guide.span.months", count });

  const factsOf = (pages: OtherPages): Readonly<Record<AdviceFact, Fact>> => {
    const { trouble } = view;
    const { food, goods } = pages.stores;
    const { treasury, hands, care, crown, keepers, requests, order, wave } = pages;
    const famine = trouble.famineMonths;
    const short = famine > 0 || food.harvestTenths === null || food.state !== "short" ? 0 : food.harvestTenths - food.allTenths;
    const missing = treasury === null || treasury.loan !== null ? 0 : Math.max(treasury.unpaid, treasury.lastUnpaid);
    const unsent = order === null || order.taken === null ? 0 : Math.max(0, order.taken - order.sent);
    const slipping = crown?.strands.flatMap((strand) => strand.knots).filter((knot) => knot.state === "slipping") ?? [];
    const loosening = keepers?.keepers.filter((keeper) => keeper.outcome?.kind === "loosen" && keeper.daysLeft !== null && keeper.daysLeft <= (content.keepers?.offering.fixedDaysBefore ?? 0)) ?? [];
    const request = requests?.open ?? null;
    const waiting = Math.max(0, ...goods.map((row) => row.waiting));
    const waited = goods.find((row) => row.waiting === waiting);
    const lack = wave === null ? 0 : Math.max(0, wave.families - wave.places);
    const troubled = view.care();
    return {
      famine: { value: famine },
      thirst: { value: trouble.thirstMonths },
      // Said in whole months, and never as none: half a month short is "about one".
      foodShortTenths: { value: short, params: { months: months(Math.max(1, Math.round(short / 10))) } },
      wagesMissing: { value: missing, params: { rings: { key: "ui.status.rings", count: missing } } },
      hallIdle: { value: reckonerMissing(view, content) !== null || hallWithoutHands(view, content) !== null || view.treasury()?.hall === "idle" ? 1 : 0 },
      unhappyMonths: { value: troubled?.discontentMonths ?? 0, params: { mood: view.city().mood } },
      sickHomes: { value: care?.sick ?? 0 },
      healthLowMonths: { value: troubled?.health.lowMonths ?? 0, params: { score: care?.score ?? 0 } },
      knotsSlipping: { value: slipping.length, params: { knot: { key: slipping[0]?.nameKey ?? "" }, months: months(Math.max(1, (slipping[0]?.monthsNeeded ?? 0) - (slipping[0]?.months ?? 0))) } },
      // From the notice on: before it a cord that would come loose is no news, there is time.
      cordsLoosening: { value: loosening.length, params: { keeper: { key: loosening[0]?.nameKey ?? "" }, days: { key: "guide.span.days", count: loosening[0]?.daysLeft ?? 0 } } },
      orderAsked: { value: order !== null && order.taken === null ? 1 : 0, params: { units: order?.asked ?? 0 } },
      orderUnsent: { value: order !== null && order.daysLeft <= tuning.orderPressingDays ? unsent : 0, params: { units: unsent, days: { key: "guide.span.days", count: order?.daysLeft ?? 0 } } },
      requestAsked: { value: request?.taken === false ? 1 : 0, params: { place: { key: request?.fromKey ?? "" } } },
      requestUnsent: { value: request?.taken === true && request.daysLeft <= tuning.orderPressingDays ? request.units - request.sent : 0, params: { place: { key: request?.fromKey ?? "" }, units: (request?.units ?? 0) - (request?.sent ?? 0), days: { key: "guide.span.days", count: request?.daysLeft ?? 0 } } },
      familiesWithoutPlace: { value: lack },
      homesWaiting: { value: waiting, params: { homes: waiting, good: { key: waited?.nameKey ?? "" } } },
      vacantPlaces: { value: hands.manyVacant ? hands.vacant : 0 },
      idleHands: { value: hands.manyIdle ? hands.idle : 0 },
      wornBuildings: { value: care?.worn ?? 0 },
    };
  };

  const adviceOf = (pages: OtherPages): AdviceSample[] => {
    const facts = factsOf(pages);
    return tuning.advice.flatMap(({ id, fact, atLeast, page, opens }) => {
      const { value, params } = facts[fact];
      // A page this town does not have now is no advice.
      const there = page === "stores" || page === "hands" || pages[page] !== null;
      return value < atLeast || !there ? [] : [{ id, page, opens, line: { key: `council.advice.${id}`, params: { value, ...params }, showMe: { page } } }];
    }).slice(0, tuning.adviceMost);
  };

  const knotHold = (knot: KnotSample | undefined): ReasonLine | null =>
    knot === undefined ? null : { key: knot.state === "tying" ? "council.hold.knot.tying" : "council.hold.knot", params: { knot: { key: knot.nameKey } }, showMe: { page: "crown" } };

  const holdsOf = (pages: OtherPages, homes: readonly Home[]): GoalHoldSample[] =>
    view.goals().flatMap((goal, index): GoalHoldSample[] => {
      if (goal.met) return [];
      const id = `${goal.kind}-${String(index)}`;
      const said = (line: ReasonLine | null): GoalHoldSample[] => (line === null ? [] : [{ goal: id, line }]);
      switch (goal.kind) {
        case "housing_tier":
          return said(tierHold(view, content, goal.tier, homes, highest));
        case "strand": {
          const strand = pages.crown?.strands.find((one) => one.id === content.strands?.strands[goal.strand]?.id);
          const loose = strand?.knots.filter((knot) => knot.state !== "tied") ?? [];
          return said(knotHold(loose.find((one) => one.id === pages.crown?.next) ?? loose[0]));
        }
        case "knot":
          return said(knotHold(pages.crown?.strands.flatMap((strand) => strand.knots).find((knot) => knot.id === content.strands?.knots[goal.knot]?.id)));
        case "monument": {
          const { buildings } = view;
          let standing = -1;
          for (let slot = 0; slot < buildings.slots; slot++) if (buildings.alive[slot] === 1 && buildings.kind[slot] === goal.building) standing = slot;
          const building = { key: content.buildings[goal.building]?.nameKey ?? "" };
          const site = view.works.site(standing);
          const hold = site === null ? null : siteHoldLine(view, content, site);
          if (hold !== null) return said({ ...hold, showMe: { select: { kind: "building", id: buildings.idAt(standing) } } });
          return said(standing < 0 ? { key: "council.help.build", params: { building } } : { key: "council.hold.monument", params: { building }, showMe: { select: { kind: "building", id: buildings.idAt(standing) } } });
        }
        case "stock":
          return said({ key: "council.hold.stock", showMe: { page: "stores" } });
        case "funds":
          return pages.treasury === null ? [] : said({ key: "council.hold.funds", showMe: { page: "treasury" } });
        // Who holds families back is said by the people's note, in its own words (`PeopleSample.holdKey`).
        case "population":
        case "promises_kept":
          return [];
      }
    });

  const moodOf = (): TownOverviewSample["mood"] => {
    const { mood } = view.city();
    const parts = moodParts(view, content);
    const lifts = parts.filter((part) => part.points > 0).sort((a, b) => b.points - a.points);
    const drags = parts.filter((part) => part.short > 0).sort((a, b) => b.short - a.short);
    const reason = (id: keyof typeof MOOD_PAGES, points: number): MoodReasonSample => ({ id, nameKey: `council.mood.${id}`, points, page: MOOD_PAGES[id] });
    const [drag] = drags;
    // The strongest that pulls it down is always one of the two: it is the one the steward can change.
    const chosen = [
      ...(drag === undefined ? [] : [reason(drag.id, -drag.short)]),
      ...lifts.filter((part) => part.id !== drag?.id).slice(0, drag === undefined ? 2 : 1).map((part) => reason(part.id, part.points)),
    ];
    return { value: mood, reasons: chosen };
  };

  const familiesOf = (): FamiliesSample | null => {
    const families = view.families();
    if (families === null || families.stage === "later") return null;
    if (families.stage === "open") return { stage: "open", won: view.mission.wonTick >= 0 };
    const { children, grown, old, seekers, first, lastYear, sinceYear } = families;
    return { stage: "on", children, grown, old, seekers, first, lastYear: view.date().yearIndex + 1 > sinceYear ? lastYear : null };
  };

  const yearsOf = (annals: readonly AnnalMonth[]): readonly TownYearRow[] | null => {
    const { yearIndex, monthIndex } = view.date();
    // The end of the month before this one a year ago: the same day of the calendar, to a month.
    const then = annals.find((row) => row.month === yearIndex * yearLong + monthIndex - yearLong - 1);
    if (then === undefined) return null;
    const running = tenthsToHarvest(content, view.date()) === 0 ? view.goodsBook().filter((row) => content.buildings.some((kind) => kind.plot?.crops.some((crop) => crop.good === row.good) === true)).reduce((sum, row) => sum + row.madeNow, 0) : 0;
    const harvest = lastHarvests(annals, yearLong, yearIndex, running);
    const row = (id: string, now: number | null, last: number | null): TownYearRow => ({ id, nameKey: `council.years.${id}`, now, last });
    return [
      row("residents", view.city().population, then.residents),
      row("harvest", harvest.last, harvest.before),
      row("food", storedUnits(view.buildings, content, -1) + stallGoods(view, content, -1), then.food),
      row("funds", view.city().funds, then.funds),
    ];
  };

  return (pages, homes) => {
    const annals = view.annals();
    const month = annals[annals.length - 1];
    const tiers = housing.tiers.map((tier) => ({ tierKey: tier.nameKey, homes: 0, residents: 0 }));
    for (const { house } of homes) {
      const tier = tiers[house.tier];
      if (tier === undefined) continue;
      tier.homes += 1;
      tier.residents += house.residents;
    }
    const left = month === undefined ? 0
      : month.leftFire + month.leftHunger + month.leftThirst + month.leftBoth + month.leftFall + month.leftCleared + month.leftCollapse + month.leftSick + month.leftDiscontent;
    return {
      advice: adviceOf(pages), holds: holdsOf(pages, homes),
      residents: view.city().population, tiers: tiers.filter((tier) => tier.homes > 0),
      lastMonth: month === undefined ? null : { came: month.came, left },
      families: familiesOf(),
      mood: moodOf(), years: yearsOf(annals),
    };
  };
}
