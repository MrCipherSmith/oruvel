// "What do I do next" (PRD 7.15: no tutorial mode, the missions teach by doing).
// Six steps of a first hamlet, each checked against the town as it stands, in whatever
// order the player built it. The line is about the first step that is not done. Nothing
// here remembers anything: take a building away and its step is open again.
//
// What each step says is true to the rules as docs/playtest/owner-session-1.md found them:
// families walk in at the valley's entry and cross open ground, so no road has to start
// there; a house keeps its people while it has water or food; food comes only from a
// harvest that reached a granary and a stall.
//
// The first step already says that the town belongs by the plain and where the plain lies
// from the view: the opening view of the shipped mission shows ground no well can reach
// (the nearest ground with groundwater is 14 tiles from its middle), and a road laid there
// was paid for nothing. Where the plain lies is said once the view has been moved: until
// then the line carries the sentence on how the view is moved, and both would not fit the
// guide's place in a window of 1280 px. The step of the plot sends the player to ground the flood covers in
// every year, which the plot tool marks on the terrain as good, and says that a path has to lead there: "on the green
// floodplain by a road" led a newcomer to the top band of the plain, beside the first path,
// where the flood comes in about 3 years of 10 (browser round 2, first-time player D-1;
// decision D_food_and_fields).
//
// The watch post is the last step, and one exception to "the first step that is not done"
// (browser round 1, efficiency player D-1: a town of 201 burnt down to 36 and the guide had
// never come to its last step). Fire risk grows in every house from the day a family moves in, and
// nothing but a warden's round takes it away. So when the highest risk in a town without
// any watch post reaches `postAskPercentOfMark` of the fire mark, the watch post becomes the
// current step, whatever else is still open, with the risk in numbers.
// Hunger and thirst go before it: while a month of either is counted, the line says what is
// missing now (`lack`).

import type { BuildCategoryId, CouncilPage, GuideSample, GuideStep, TextParams } from "@rc/ui";
import type { ContentDb, TextKey } from "@rc/content";

import type { Earning } from "./earnings";
import type { IdleHall } from "./idleHall";
import type { OtherBank } from "./otherBank";
import type { ShrineStep } from "./shrineStep";
import type { ThriftStep } from "./thriftSteps";
import type { TradeStep } from "./tradeSteps";
import type { WorksStep } from "./worksSteps";
import { span, type TownFacts } from "./townFacts";
import { goalFields, TOWN_STEPS, cutOffOf, missingOf, orderWords, wordsOf, type FieldFacts } from "./townSteps";

export interface GuideTunables {
  /** Fire risk, in percent of the fire mark (`risk.markerAt`), at which the guide asks for a watch post ahead of every other step. */
  readonly postAskPercentOfMark: number;
  /** Real seconds for which the line stays open once every step is done; then it folds to its button. */
  readonly doneSeconds: number;
}

export const GUIDE_TUNABLES: GuideTunables = {
  // Half the mark. A house gains 4 a month (set-1 building data), shows the mark at 60 and
  // can catch fire at 100 (risk data): half the mark is 30, the eighth month of the oldest
  // house. A town founded in Mudfoot has had its first harvest by then, so the steps before
  // the post are normally done and the guide is not pulled away from food; and 17 months
  // are left before the first fire can start, time enough for a post of 30 rings and 3
  // workers. Lower would ask while the first families are still walking in; at the mark
  // itself the Herald's card already speaks.
  postAskPercentOfMark: 50,
  // The sentence that all six steps are done is news, and it used to stand under the goals for
  // the rest of the game. It gets the time of the Herald's longest card of news (`warningSeconds`,
  // 20 s: two sentences, read twice over), and the same time again when the player calls it back.
  doneSeconds: 20,
};

/** Whether a town's fire risk calls for the watch post now: no post stands and the risk has reached the asking level. */
export function postAsked(town: Pick<TownFacts, "posts" | "fireRiskTop">, markerAt: number, tunables: GuideTunables = GUIDE_TUNABLES): boolean {
  return town.posts === 0 && town.fireRiskTop > 0 && town.fireRiskTop * 100 >= markerAt * tunables.postAskPercentOfMark;
}

export interface GuideFacts {
  readonly town: TownFacts;
  /** Tiles a house lot may stand from its road. */
  readonly lotReach: number;
  /** Tiles a well reaches. */
  readonly wellReach: number;
  /** Name of the month of the harvest, or null. */
  readonly harvestMonth: TextKey | null;
  /**
   * Where the flood plain lies from what the player sees now, as the key of a sentence
   * ("guide.where.<side>"), or absent: the steps that send the player to the plain say it.
   */
  readonly where?: TextKey;
  /** True until the player has moved the view once: the guide then says how it is moved. */
  readonly moveHint?: boolean;
  /** Tiles from the flood plain within which groundwater lies: the well step says it. */
  readonly groundwaterNear?: number;
  /** True where carriers bring water to a lot nobody lives in, too. */
  readonly carriersWaterLots?: boolean;
  /**
   * Set when the town's fire risk calls for the watch post now (`postAsked`): the highest
   * risk in town and the risk at which fires start. The post is then the current step.
   */
  readonly fire?: { readonly risk: number; readonly cap: number };
  /**
   * Plots that lie on ground every flood of this city covers (`floodOutlook.chance`), when
   * the shell can tell. The step of the plot is done only when there is such a plot: nine
   * plots on the highest band of the plain fed a town for one year (browser round 2,
   * first-time player D-1), and the guide had called its step done.
   */
  readonly plotsOnSureGround?: number;
  /**
   * False when no road lies where a well could serve a house beside it. The first step asks
   * for a road by the plain: a piece of path in the desert does not do it (browser round 3,
   * first-time player D-6). Absent: not asked.
   */
  readonly roadByPlain?: boolean;
  /**
   * What the town lacks while a month of famine or thirst is counted (lost/missing.ts), with the
   * step it belongs to. Nothing presses more: that step is then the current one, also when it
   * was done before, and the line says what is wrong (browser round 3: the guide asked for a
   * watch post while the town starved).
   */
  readonly lack?: { readonly step: string; readonly key: TextKey; readonly params?: TextParams };
  /** Residents the mission asks for: the step of the plot then says how many fields they need. */
  readonly goalPeople?: number;
  /** Tiles a plot may lie from its road. */
  readonly plotReach?: number;
  /**
   * Set while the Council still holds grain for the town's first granary: how much, and of
   * what. The step of the granary then says so, so that the player knows before building.
   */
  readonly councilGrain?: { readonly amount: number; readonly good: TextKey };
  /**
   * Set in a town that pays its own way: it has steps of its own after the first six
   * (townSteps.ts), its step of the plot counts the fields its people need, and its first
   * watch post is lent.
   */
  readonly own?: {
    readonly content: ContentDb; readonly fields: FieldFacts;
    /** A plot made now is cut only next year (`sownTooLate`). */
    readonly tooLate?: boolean;
    /** The fields that are missing should lie across the river: the step of the plot then asks for a footbridge (`otherBank`). */
    readonly otherBank?: OtherBank | null;
    /** The tax hall stands idle for want of people: the step of the purse is then open again and asks for more homes. */
    readonly idleHall?: IdleHall | null;
    /** The nearest rings (earnings.ts). A hall without a reckoner makes the step of the purse the current one. */
    readonly earning?: Earning | null;
    /** True while the Council still pays for the first baskets and fewer than `HALL_FROM_PEOPLE` live here: the step of the baskets is not done before. */
    readonly deedWaits?: boolean;
    readonly funds?: number;
    /** What comes before more workplaces (guidance.ts): rings that lie ready (`free`: before the court as well), too few hands for the places there are, or a purse in debt. */
    readonly first?: { readonly free: boolean; readonly line: Pick<StepLine, "lineKey" | "lineParams" | "category" | "page"> } | null;
    /** What holds back the houses a goal asks for, as a sentence: told when every step is done. */
    readonly homesHold?: { readonly key: TextKey; readonly params?: TextParams } | null;
    /** Families who came with the founding and wait for a lot; 0 or absent when none does. */
    readonly founders?: number;
    /** The first shrine, in a town with Keepers that has one or can carry one (`shrineStep`); null while nobody should think of it. */
    readonly shrine?: ShrineStep | null;
    /** Fish, a second crop, stone and the monument, in a mission of great works (`worksSteps`); empty elsewhere. */
    readonly works?: readonly WorksStep[];
    /** A grove, food kept back, silt for the fields and the drying floor, in a mission of thin years (`thriftSteps`); empty elsewhere. */
    readonly thrift?: readonly ThriftStep[];
    /** Partner towns: the building that receives them, a route, a rule (`tradeSteps`), and the promises a goal asks for (`wordStep`). */
    readonly trade?: readonly TradeStep[];
    readonly word?: TradeStep | null;
  };
}

interface StepLine {
  readonly id: string;
  readonly nameKey: TextKey;
  readonly done: boolean;
  readonly lineKey: TextKey;
  readonly lineParams?: TextParams;
  readonly category: BuildCategoryId;
  /** The page of the town's sheet where the line is acted upon, in place of the dock category. */
  readonly page?: CouncilPage;
}

/**
 * Lots that take in so many founding families. An empty lot is filled before the next is begun, so
 * families share: to ask for a lot for each made players buy twice what was lived in (breaker D-3
 * of mission 2).
 */
function lotsFor(families: number, { housing }: ContentDb): number {
  const together = Math.max(1, Math.ceil((housing.tiers[0]?.capacity ?? 1) / housing.migrationFamilySize));
  return Math.ceil(families / together);
}

function steps(facts: GuideFacts): StepLine[] {
  const { town } = facts;
  /** A sentence on where the plain lies, or nothing: the texts have a gap for it. */
  const where = facts.where === undefined ? "" : { key: facts.where };
  const month: TextParams = { month: facts.harvestMonth === null ? "" : { key: facts.harvestMonth }, where };
  /** Houses a well reaches or could reach. */
  const withinWells = town.houses - town.housesBeyondWells;
  /** Empty lots matter when they are all there is: no place with water is free for the next family. */
  const onlyDryLots = town.room.watered === 0 ? town.room.emptyDryLots : 0;
  const noGranary = town.storages === 0;
  const noStall = town.stalls === 0;
  return [
    { id: "road", nameKey: "guide.step.road.name", done: town.roadTiles > 0 && facts.roadByPlain !== false, lineKey: town.roadTiles > 0 ? "guide.step.road.far" : "guide.step.road", lineParams: { reach: span("tiles", facts.lotReach), where: facts.moveHint === true ? "" : where }, category: "roads" },
    { id: "lots", nameKey: "guide.step.lots.name", done: town.houses > 0, category: "homes",
      ...(facts.own !== undefined && (facts.own.founders ?? 0) > 0 ? { lineKey: "guide.step.lots.founders", lineParams: { families: facts.own.founders ?? 0, lots: lotsFor(facts.own.founders ?? 0, facts.own.content), where } } : { lineKey: "guide.step.lots", lineParams: { where } }) },
    town.wells === 0
      ? {
          // With houses that no well could ever reach, "dig a well near the houses" would be false advice.
          // The button beside the line opens what the line asks for (first-time player D-12):
          // lots nearer the plain in the first case, the well in the second.
          id: "well", nameKey: "guide.step.well.name", done: false,
          ...(town.houses > 0 && withinWells === 0
            ? { lineKey: "guide.step.wellFar", lineParams: { where }, category: "homes" as const }
            : { lineKey: "guide.step.well", lineParams: { reach: span("tiles", facts.wellReach) }, category: "water_food" as const }),
        }
      : town.homesWellCouldServe === 0 && onlyDryLots > 0
      ? {
          // Nobody lives without water, but the next family would have to, or would not come.
          id: "well", nameKey: "guide.step.well.name", done: false, category: "water_food",
          lineKey: "guide.step.wellMore.empty", lineParams: { lots: { key: "guide.dryLots", count: onlyDryLots }, near: span("tiles", facts.groundwaterNear ?? 0) },
        }
      : {
          // Houses beyond any well are the Herald's and the inspector's matter, not this step's,
          // and an empty lot without water is nobody's while places with water are free: it held
          // this line for months (browser round 3, efficiency player D-2). So the step is done
          // when every lived-in house a well could reach has water. The number in the
          // line is the number of lots whose panel says "water: no" (`housesWithoutWater`), with
          // those that are lived in beside it, so that it agrees with the panels and with the
          // Herald's card.
          id: "well", nameKey: "guide.step.well.name", done: town.homesWellCouldServe === 0, category: "water_food",
          lineKey: town.housesBeyondWells > 0 ? (facts.carriersWaterLots === true ? "guide.step.wellMore.far.carried" : "guide.step.wellMore.far") : "guide.step.wellMore",
          lineParams: { houses: span("houses", town.housesWithoutWater), homes: town.homesWithoutWater, beyond: town.housesBeyondWells, near: span("tiles", facts.groundwaterNear ?? 0) },
        },
    // With plots, but none where the flood surely comes, the step is open again and says why.
    town.plots > 0 && facts.plotsOnSureGround === 0
      ? { id: "plot", nameKey: "guide.step.plot.name", done: false, lineKey: "guide.step.plot.high", lineParams: { count: town.plots, reach: span("tiles", facts.plotReach ?? 0) }, category: "water_food" }
      : facts.own?.otherBank != null && town.plots > 0 && facts.own.fields.have < facts.own.fields.need
        ? {
            id: "plot", nameKey: "guide.step.plot.name", done: false, category: "roads", lineKey: "guide.step.plot.otherBank",
            lineParams: { feeds: facts.own.fields.feeds, here: facts.own.fields.people, more: facts.own.fields.need - facts.own.fields.have, left: facts.own.otherBank.left },
          }
      : facts.own !== undefined && town.plots > 0
        ? {
            id: "plot", nameKey: "guide.step.plot.name", done: facts.own.fields.have >= facts.own.fields.need, category: "water_food",
            lineKey: facts.own.tooLate === true ? "guide.step.plot.more.late" : "guide.step.plot.more",
            lineParams: { feeds: facts.own.fields.feeds, here: facts.own.fields.people, have: facts.own.fields.have, need: facts.own.fields.need, ...month, ...facts.own.fields.goal },
          }
      : facts.own !== undefined
        ? { id: "plot", nameKey: "guide.step.plot.name", done: false, lineKey: "guide.step.plot.own", lineParams: { ...month, reach: span("tiles", facts.plotReach ?? 0), ...facts.own.fields.goal }, category: "water_food" }
      : { id: "plot", nameKey: "guide.step.plot.name", done: town.plots > 0, lineKey: (facts.goalPeople ?? 0) > 0 ? "guide.step.plot.goal" : "guide.step.plot", lineParams: { ...month, reach: span("tiles", facts.plotReach ?? 0), ...((facts.goalPeople ?? 0) > 0 ? { people: facts.goalPeople ?? 0, fields: goalFields(facts.goalPeople ?? 0) } : {}) }, category: "water_food" },
    {
      id: "store", nameKey: "guide.step.store.name", done: !noGranary && !noStall, category: "stores_trade",
      // The Council's grain waits for a granary: both lines that ask for one say so.
      ...(noGranary && facts.councilGrain !== undefined
        ? { lineKey: noStall ? "guide.step.store.grain" : "guide.step.granary.grain", lineParams: { amount: facts.councilGrain.amount, good: { key: facts.councilGrain.good } } }
        : { lineKey: noGranary && noStall ? "guide.step.store" : noGranary ? "guide.step.granary" : "guide.step.stall" }),
    },
    {
      id: "post", nameKey: "guide.step.post.name", done: town.posts > 0, category: "care",
      ...(facts.fire === undefined ? { lineKey: facts.own === undefined ? "guide.step.post" : "guide.step.post.lent" } : { lineKey: "guide.step.post.risk", lineParams: { risk: facts.fire.risk, cap: facts.fire.cap } }),
    },
    ...(facts.own === undefined ? [] : ownSteps(facts.own, town)),
    ...(facts.own?.shrine == null ? [] : [{
      id: "shrine", nameKey: "guide.step.shrine.name", done: facts.own.shrine.done, category: "worship" as const, lineKey: "guide.step.shrine",
      lineParams: { building: { key: facts.own.shrine.building }, keeper: { key: facts.own.shrine.keeper }, good: { key: facts.own.shrine.good }, workers: facts.own.shrine.workers },
    }]),
    ...(facts.own?.trade ?? []),
    ...(facts.own?.works ?? []),
    ...(facts.own?.thrift ?? []),
    ...(facts.own?.word == null ? [] : [facts.own.word]),
  ];
}

/** What a town that pays its own way needs beside a hamlet (townSteps.ts). */
function ownSteps({ content, idleHall = null, earning = null, deedWaits = false, funds = 0, first = null }: NonNullable<GuideFacts["own"]>, town: TownFacts): StepLine[] {
  const cost = (id: string): number => content.buildings.find((kind) => kind.id === id)?.cost ?? 0;
  return TOWN_STEPS.map((step): StepLine => {
    if (step.id === "purse" && idleHall !== null) {
      return { id: step.id, nameKey: "guide.step.purse.name", done: false, category: "homes", lineKey: "guide.step.purse.noHands", lineParams: { building: { key: idleHall.building } } };
    }
    const cutOff = cutOffOf(step, town);
    if (cutOff !== null) return { id: step.id, nameKey: `guide.step.${step.id}.name`, done: false, category: "roads", lineKey: "guide.step.cutOff", lineParams: { building: { key: wordsOf(content, cutOff.id).name } } };
    const missing = missingOf(step, town);
    const begun = missing !== step.kinds[0];
    const words = missing === null ? null : wordsOf(content, missing.id);
    // Everything stands, and no basket was paid for yet: the line says what holds them up, or how many there are.
    // The yard comes last: it is asked for when there is ware for it (earnings.ts).
    if (step.id === "craft" && deedWaits && (missing === null || (missing === step.kinds.at(-1) && earning !== null && earning.id !== "yard"))) {
      const { key, params, category, page } = earning ?? { key: orderWords(content.missions[0], "guide.step.craft"), params: {}, category: undefined, page: undefined };
      return { id: step.id, nameKey: "guide.step.craft.name", done: false, category: category ?? "homes", ...(page === undefined ? {} : { page }), lineKey: key, lineParams: params };
    }
    if (step.id === "purse" && missing !== null && !begun) {
      const price = step.kinds.reduce((sum, { id }) => sum + ((town.standing.get(id) ?? 0) > 0 ? 0 : cost(id)), 0);
      return { id: step.id, nameKey: "guide.step.purse.name", done: false, category: missing.category, lineKey: funds < price ? "guide.step.purse.lent" : "guide.step.purse", lineParams: { price, owed: price - funds } };
    }
    // Court and hall earn; what comes after them only asks for more hands, and waits until the town has some.
    if (first !== null && missing !== null && step.id !== "craft" && step.id !== "purse" && (first.free || missing.id !== TOWN_STEPS.find(({ id }) => id === "care")?.kinds[0]?.id)) {
      return { id: step.id, nameKey: `guide.step.${step.id}.name`, done: false, ...first.line };
    }
    if (missing?.lineKey !== undefined) return { id: step.id, nameKey: `guide.step.${step.id}.name`, done: false, category: missing.category, lineKey: orderWords(content.missions[0], missing.lineKey) };
    return {
      id: step.id, nameKey: `guide.step.${step.id}.name`, done: missing === null, category: missing?.category ?? "care",
      ...(words === null || !begun ? { lineKey: orderWords(content.missions[0], `guide.step.${step.id}`) } : { lineKey: "guide.step.next", lineParams: { building: { key: words.name }, purpose: { key: words.purpose } } }),
    };
  });
}

/** Steps of the first six that ask for more of what the town has, and so for rings. */
const COSTING_STEPS: ReadonlySet<string> = new Set(["lots", "well", "plot"]);

/** The guide for a town: of the first mission, or with `own` of a town that pays its own way. */
export function missionGuide(facts: GuideFacts, dismissed: boolean): GuideSample {
  const { lack } = facts;
  // A step that was done and whose work has stopped is open again, with the reason; one that was never done says its own words.
  const all = steps(facts).map((step): StepLine =>
    lack === undefined || step.id !== lack.step || !step.done
      ? step
      : { id: step.id, nameKey: step.nameKey, category: step.category, done: false, lineKey: lack.key, ...(lack.params === undefined ? {} : { lineParams: lack.params }) });
  const pressing = lack === undefined ? undefined : all.find((step) => step.id === lack.step);
  // Fire does not wait for the steps before it (see the header), but hunger and thirst go before fire.
  // Nor does a hall that waits for its reckoner: every month without him costs the whole tax.
  // Nor does a granary that was switched off and forgotten: the advice to let it rest is the guide's own (earnings.ts).
  const store = all.find((step) => step.id === "store");
  const { earning = null } = facts.own ?? {};
  const asleep: StepLine | undefined = store === undefined || earning?.key !== "earn.off.store" ? undefined
    : { id: "store", nameKey: store.nameKey, category: store.category, page: "stores", done: false, lineKey: earning.key, lineParams: earning.params };
  // In debt a way to rings that costs none goes before one more lot, well or field: those wait for rings anyway. Not before the first of them.
  const { first = null, funds = 0 } = facts.own ?? {};
  const craft = all.find((step) => step.id === "craft");
  const costs = all.find((step) => !step.done);
  const freeFirst: StepLine | undefined = funds < 0 && first?.free === true && craft !== undefined && costs !== undefined && COSTING_STEPS.has(costs.id) && facts.town.wells > 0 && facts.town.plots > 0
    ? { id: craft.id, nameKey: craft.nameKey, done: false, ...first.line } : undefined;
  const current = asleep ?? pressing ?? (facts.fire === undefined ? undefined : all.find((step) => step.id === "post" && !step.done))
    ?? (facts.own?.earning?.id === "reckoner" ? all.find((step) => step.id === "purse" && !step.done) : undefined) ?? freeFirst ?? costs;
  const list: GuideStep[] = all.map(({ id, nameKey, done }) => ({ id, nameKey, done }));
  const hint = facts.moveHint === true ? { hintKey: "guide.hint.moveView" } : {};
  const hold = facts.own?.homesHold ?? null;
  // With every step done a town in debt still hears where its nearest rings lie.
  const owes = facts.own?.first != null && (facts.own.funds ?? 0) < 0 ? facts.own.first.line : null;
  if (current === undefined && owes !== null) return { steps: list, current: null, lineKey: owes.lineKey, ...(owes.lineParams === undefined ? {} : { lineParams: owes.lineParams }), ...hint, category: null, dismissed };
  if (current === undefined) {
    return {
      steps: list, current: null, ...(hold !== null ? { lineKey: "guide.done.homes", lineParams: { hold: { key: hold.key, ...(hold.params === undefined ? {} : { params: hold.params }) } } } : { lineKey: facts.own === undefined ? "guide.done" : "guide.done.own" }),
      ...hint, category: null, dismissed,
    };
  }
  return {
    steps: list, current: current.id, lineKey: current.lineKey, ...(current.lineParams === undefined ? {} : { lineParams: current.lineParams }),
    ...hint, category: current.page === undefined ? current.category : null, ...(current.page === undefined ? {} : { page: current.page }), dismissed,
  };
}

/**
 * The finished line folds by itself after `doneSeconds` of the interface's clock (D_compact_top_bar).
 * A step that opens again brings the line back, and the player's own "put away" stays what it was:
 * the fold is not a choice of the player and is never saved.
 */
export function createDoneFold(): { fold(sample: GuideSample, nowMs: number): GuideSample; calledBack(nowMs: number): void } {
  // Since when the line has said that every step is done; null while a step is open. A town that
  // is opened with all of them done has no news to tell: it starts folded.
  let sinceMs: number | null = Number.NEGATIVE_INFINITY;
  return {
    fold(sample, nowMs) {
      if (sample.current !== null) sinceMs = null;
      else sinceMs ??= nowMs;
      return sinceMs !== null && nowMs - sinceMs >= GUIDE_TUNABLES.doneSeconds * 1000 ? { ...sample, dismissed: true } : sample;
    },
    calledBack(nowMs) {
      if (sinceMs !== null) sinceMs = nowMs;
    },
  };
}
