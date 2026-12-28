// The inspector's answer to "why are people leaving, what does this house need" (FR-HOUS-05,
// FR-HOUS-06, FR-UI-05). A model over the core's own house answer: it adds no rule, it says
// in one sentence what the core's numbers mean for the people of the house, and which
// building would mend what fails.
//
// The rules behind the sentences (docs/playtest/owner-session-1.md):
//  - a house whose people have neither water nor food at `abandonMonths` monthly checks in
//    a row is left by all of them; one of the two is enough to stay;
//  - a house above the lowest step falls one step when a need of its step fails at
//    `fallGraceMonths` checks in a row, and those who no longer fit leave;
//  - food comes from a stall's vendor, who takes it from a granary, which gets it from a
//    harvest; a well gives water to houses within its reach.

import type { ContentDb, TextKey } from "@rc/content";
import type { HouseAnswer } from "@rc/sim-core";
import type { HouseNeedLine, HouseNeedsSample, TextParams } from "@rc/ui";

import { lacksNow, needWords } from "./needWords";
import { houseSupply, span, type TownFacts } from "./townFacts";

export interface HouseNeedsFacts {
  readonly house: HouseAnswer;
  readonly content: ContentDb;
  readonly town: TownFacts;
  /** Game days for which the house has been seen without water and food, or null. */
  readonly dryDays: number | null;
  /** True when a well could be dug near enough to reach the house. */
  readonly groundwaterNear: boolean;
  /** True where carriers bring water to a lot nobody lives in, too. */
  readonly carriersWaterLots?: boolean;
  /** Tiles a well reaches. */
  readonly wellReach: number;
  /** The highest step houses reach in this mission, as a tier index, or -1 for no limit. */
  readonly maxTier: number;
  /** True when a family found no way to this lot. */
  readonly noWay: boolean;
  /** The city's mood, and the mood below which nobody comes. */
  readonly mood: number;
  /** Name of the month of the harvest, or null. */
  readonly harvestMonth: TextKey | null;
}

/** Months of food in a larder, from the core's tenths of a month per good. */
function foodMonths(house: HouseAnswer, content: ContentDb): number {
  let tenths = 0;
  for (const held of house.larder) if (content.goods[held.good]?.category === "food") tenths += held.monthsTenths;
  return tenths / 10;
}

/** What stands between this house and food: the first missing link of the chain from field to larder. */
function foodFix(facts: HouseNeedsFacts): { readonly key: TextKey; readonly params?: TextParams } {
  const { town } = facts;
  if (town.plots === 0) return { key: "guide.fix.food.plot" };
  if (town.storages === 0) return { key: "guide.fix.food.granary" };
  if (town.stalls === 0) return { key: "guide.fix.food.stall" };
  if (town.storedFood + town.stallFood === 0) {
    return facts.harvestMonth === null ? { key: "guide.fix.food.wait" } : { key: "guide.fix.food.harvest", params: { month: { key: facts.harvestMonth } } };
  }
  // "The town has food" would be false of the granaries when only the stalls hold some
  // (browser round 2, first-time player D-2): say where it lies, by the town's own counts.
  if (town.storedFood === 0) return { key: "guide.fix.food.vendor.stallOnly", params: { stalls: town.stallFood } };
  return { key: "guide.fix.food.vendor" };
}

export function houseNeedsModel(facts: HouseNeedsFacts): HouseNeedsSample {
  const { house, content } = facts;
  const housing = content.housing;
  // The same answer the guide's line and the Herald's card count by.
  const { water, food } = houseSupply(house, content);
  const fix = foodFix(facts);
  /** Whole months of food in the larder. */
  const months = Math.floor(foodMonths(house, content));
  const lines: HouseNeedLine[] = [
    {
      id: "water", labelKey: "need.water", met: water,
      stateKey: water ? (house.waterLevel > 1 ? "guide.house.water.carried" : "guide.house.water.yes") : "guide.house.water.no",
      fixKey: water ? null : facts.groundwaterNear ? "guide.fix.well" : facts.carriersWaterLots === true ? "guide.fix.wellNoGroundwater.carried" : "guide.fix.wellNoGroundwater",
      ...(water ? {} : { fixParams: { reach: span("tiles", facts.wellReach) } }),
    },
    {
      id: "food", labelKey: "need.food", met: food,
      stateKey: !food ? "guide.house.food.no" : months >= 1 ? "guide.house.food.yes" : "guide.house.food.low",
      ...(food && months >= 1 ? { stateParams: { months: span("months", months) } } : {}),
      fixKey: food ? null : fix.key,
      ...(food || fix.params === undefined ? {} : { fixParams: fix.params }),
    },
  ];

  if (house.residents === 0) {
    const verdictKey: TextKey = facts.noWay
      ? "guide.house.verdict.noWay"
      : house.arriving > 0
        ? "guide.house.verdict.awaited"
        : facts.mood < housing.migrationMinMood
          ? "guide.house.verdict.noOneComes"
          : "guide.house.verdict.vacant";
    return { state: "empty", verdictKey, sinceKey: null, lines };
  }
  if (!water && !food) {
    const left = Math.max(1, housing.abandonMonths - Math.floor((facts.dryDays ?? 0) / content.calendar.daysPerMonth));
    return {
      state: "warning", verdictKey: "guide.house.verdict.leaving", verdictParams: { months: span("months", left) },
      // "For 0 days" says nothing: the line appears from the second day.
      ...(facts.dryDays === null || facts.dryDays < 1 ? { sinceKey: null } : { sinceKey: "guide.house.since.days", sinceParams: { days: span("days", facts.dryDays) } }),
      lines,
    };
  }
  if (house.warning && house.failingNeed !== null) {
    const lack = lacksNow(house);
    if (lack === null) return { state: "fine", verdictKey: "guide.house.verdict.recovering", sinceKey: null, lines };
    const failed = housing.fallGraceMonths - house.checksUntilFall;
    return {
      state: "warning", verdictKey: "guide.house.verdict.falling", verdictParams: { need: { key: needWords(content, lack).labelKey }, months: span("months", house.checksUntilFall) },
      sinceKey: "guide.house.since.checks", sinceParams: { count: failed, limit: housing.fallGraceMonths },
      lines,
    };
  }
  if (!water || !food) {
    return { state: "fine", verdictKey: water ? "guide.house.verdict.waterOnly" : "guide.house.verdict.foodOnly", sinceKey: null, lines };
  }
  const canRise = house.nextNeeds !== null && (facts.maxTier < 0 || house.tier < facts.maxTier) && house.nextNeeds.every((line) => line.met);
  if (canRise) {
    return { state: "fine", verdictKey: "guide.house.verdict.rising", verdictParams: { months: span("months", Math.max(1, house.riseChecksNeeded - house.riseChecks)) }, sinceKey: null, lines };
  }
  return { state: "fine", verdictKey: "guide.house.verdict.content", sinceKey: null, lines };
}
