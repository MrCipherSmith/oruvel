// The numbers of the top bar, read from the simulation view: the ledger, mood and the
// mission's goals. Pure reading and arithmetic; the only thing kept between two calls is
// where the year's ledger stood when the month began.

import type { ContentDb, MissionSpec } from "@rc/content";
import type { GoalAnswer, SimView } from "@rc/sim-core";
import type { DoneFigure, FoodCellSample, GoalSample, MissionDoneSample, MoodSample } from "@rc/ui";

import { stallGoods } from "../guide/townFacts";

/** Mood names of the catalogues, `mood.step.0` (worst) to `mood.step.4`. */
const MOOD_STEPS = 5;
/** The core's mood runs from 0 to this. */
const MOOD_MAX = 100;

/** The best word for a town that food or water does not reach, or that has no food at all: "Uneasy". */
const WANT_STEP = 1;
/** The best word while the food will not last until the harvest: "Calm". */
const SHORT_STEP = 2;

/**
 * The city's mood, 0 to 100, as one of five named steps of equal width. `want`: food or water
 * does not reach the town, by the core's own rule of famine and thirst. Work alone lifts the
 * number of a starving town to 70, and the top bar called it content (D_round_3_first_player):
 * the word is then "Uneasy" at best. The number and the rules that use it stay what they are.
 *
 * `food`: how the town's food stands (foodOutlook.ts). Six sessions of play read "Joyful" over an
 * empty granary (D_food_seen_ahead): the word goes no higher than "Calm" while the food falls
 * short of the harvest, and "Uneasy" once there is none; `heldKey` says so in the mood's note.
 */
export function moodSample(mood: number, want = false, food: Pick<FoodCellSample, "state" | "gone"> | null = null): MoodSample {
  const own = Math.min(MOOD_STEPS - 1, Math.max(0, Math.floor((mood * MOOD_STEPS) / MOOD_MAX)));
  const byFood = food?.gone === true ? WANT_STEP : food?.state === "short" ? SHORT_STEP : MOOD_STEPS - 1;
  const index = Math.min(own, want ? WANT_STEP : MOOD_STEPS - 1, byFood);
  const held = index < own && index === byFood ? { heldKey: food?.gone === true ? "ui.status.mood.held.gone" : "ui.status.mood.held.short" } : {};
  return { nameKey: `mood.step.${String(index)}`, step: index + 1, steps: MOOD_STEPS, ...held };
}

/** Follows the yearly ledger through the months: what this month has added to it so far. */
export interface MonthlyChange {
  /** Notes the sum of this year's ledger lines in a month and returns the change of that month so far. */
  note(date: { readonly yearIndex: number; readonly monthIndex: number }, thisYearTotal: number): number;
}

/**
 * `startMonth` is the month in which the city was founded (years * months of a year + month).
 * A city that is loaded in the middle of a month shows the change since it was loaded: the
 * ledger has a sum per year and none per month.
 */
export function createMonthlyChange(monthsPerYear: number, startMonth: number): MonthlyChange {
  let month = -1;
  let year = -1;
  let atStart = 0;
  let last = 0;
  return {
    note({ yearIndex, monthIndex }, thisYearTotal) {
      const now = yearIndex * monthsPerYear + monthIndex;
      if (now !== month) {
        // A year's first month, and the city's first, begin with an empty ledger. Another month
        // begins with what the ledger was last seen to hold, or with what it holds on loading.
        if (monthIndex === 0 || now === startMonth || (year >= 0 && year !== yearIndex)) atStart = 0;
        else atStart = month < 0 ? thisYearTotal : last;
        month = now;
        year = yearIndex;
      }
      last = thisYearTotal;
      return thisYearTotal - atStart;
    },
  };
}

/** The address of a good's picture in the game's kit, by the good's id, or null. */
export type GoodPicture = (goodId: string) => string | null;

type GoalLabel = Pick<GoalSample, "id" | "kind" | "picture" | "labelKey" | "labelParams">;

function goalLabel(goal: Pick<GoalAnswer, "kind" | "good" | "tier" | "strand" | "knot" | "building">, index: number, content: ContentDb, picture: GoodPicture): GoalLabel {
  const { kind } = goal;
  const id = `${kind}-${String(index)}`;
  switch (kind) {
    case "population":
      return { id, kind, labelKey: "goal.population.label" };
    case "stock": {
      const good = content.goods[goal.good];
      // Food lies in granaries, and the label says so: the goal counts what the stores hold, not what stalls and houses hold.
      return good === undefined
        ? { id, kind, labelKey: "goal.foodStock.label" }
        : { id, kind, picture: picture(good.id), labelKey: good.category === "food" ? "goal.stock.label.food" : "goal.stock.label", labelParams: { good: { key: good.nameKey } } };
    }
    case "housing_tier":
      return { id, kind, labelKey: "goal.housingTier.label", labelParams: { tier: { key: content.housing.tiers[goal.tier]?.nameKey ?? "" } } };
    case "funds":
      return { id, kind, labelKey: "goal.funds.label" };
    case "promises_kept":
      return { id, kind, labelKey: "goal.promisesKept.label" };
    case "strand":
      return { id, kind, labelKey: "goal.strand.label", labelParams: { strand: { key: content.strands?.strands[goal.strand]?.nameKey ?? "" } } };
    case "knot":
      return { id, kind, labelKey: "goal.knot.label", labelParams: { knot: { key: content.strands?.knots[goal.knot]?.nameKey ?? "" } } };
    case "monument":
      return { id, kind, labelKey: "goal.monument.label", labelParams: { building: { key: content.buildings[goal.building]?.nameKey ?? "" } } };
  }
}

type Town = Pick<SimView, "buildings" | "walkers">;

/**
 * What a goods goal counts and what it leaves out (browser round 2, first-time player D-2: "0 of
 * 60" while the stall held 14): the stores only, with what the stalls have now beside it, counted
 * as the Herald and the houses' panels count it.
 */
const stockNote = (town: Town, content: ContentDb, good: number): Pick<GoalSample, "noteKey" | "noteParams"> =>
  ({ noteKey: "goal.stock.note", noteParams: { stalls: stallGoods(town, content, good) } });

/**
 * The city's goals as the interface shows them, with the core's own progress and verdict
 * (FR-MISS-03). The label objects stay the same from call to call: goals never change in a city.
 */
export function createGoalReader(view: Pick<SimView, "goals"> & Partial<Town>, content: ContentDb, picture: GoodPicture = () => null): () => readonly GoalSample[] {
  const labels = view.goals().map((goal, index) => goalLabel(goal, index, content, picture));
  return () =>
    view.goals().flatMap((goal, index) => {
      const label = labels[index];
      if (label === undefined) return [];
      const { buildings, walkers } = view;
      const note = goal.kind === "stock" && buildings !== undefined && walkers !== undefined ? stockNote({ buildings, walkers }, content, goal.good) : {};
      return [{ ...label, value: goal.current, target: goal.target, met: goal.met, ...note }];
    });
}

/** Units of a good (of every food, for -1) in the town's stores, as a goods goal of the core counts them. */
export function storedUnits(buildings: SimView["buildings"], content: ContentDb, good: number): number {
  let units = 0;
  for (let slot = 0; slot < buildings.slots; slot++) {
    if (buildings.alive[slot] !== 1 || content.buildings[buildings.kind[slot] ?? -1]?.storage == null) continue;
    for (let index = 0; index < content.goods.length; index++) {
      if (good >= 0 ? index === good : content.goods[index]?.category === "food") units += buildings.stock(slot, index);
    }
  }
  return units;
}

/**
 * After "stay and govern" the core holds no goals any more. What the mission's goals counted is
 * then read from the town itself, without a target, so that the numbers the player watched do not
 * go away without a word (D_compact_top_bar). Null while the mission is played and in a city without one.
 */
export function createDoneReader(view: Pick<SimView, "mission" | "city" | "works"> & Town, content: ContentDb, mission: MissionSpec | null, picture: GoodPicture = () => null): () => MissionDoneSample | null {
  if (mission === null) return () => null;
  const labels = mission.goals.map((goal, index) =>
    goalLabel({ kind: goal.kind, good: goal.kind === "stock" ? goal.good : -1, tier: goal.kind === "housing_tier" ? goal.tier : -1, strand: goal.kind === "strand" ? goal.strand : -1, knot: goal.kind === "knot" ? goal.knot : -1, building: goal.kind === "monument" ? goal.building : -1 }, index, content, picture));
  const inHouses = (tier: number): number => {
    const { buildings } = view;
    let people = 0;
    for (let slot = 0; slot < buildings.slots; slot++) if (buildings.alive[slot] === 1 && (buildings.tier[slot] ?? -1) >= tier) people += buildings.residents[slot] ?? 0;
    return people;
  };
  return () => {
    if (view.mission.status !== "governing") return null;
    const figures = mission.goals.flatMap((goal, index): DoneFigure[] => {
      const label = labels[index];
      if (label === undefined) return [];
      switch (goal.kind) {
        case "population":
          return [{ ...label, value: view.city().population }];
        case "stock":
          return [{ ...label, value: storedUnits(view.buildings, content, goal.good), ...stockNote(view, content, goal.good) }];
        case "housing_tier":
          return [{ ...label, value: inHouses(goal.tier) }];
        case "funds":
          return [{ ...label, value: view.city().funds }];
        case "strand":
          return view.mission.strands().filter((strand) => strand.strand === goal.strand).map((strand) => ({ ...label, value: strand.tied }));
        case "knot":
          return [{ ...label, value: view.mission.strands().some((strand) => strand.knots.some((one) => one.knot === goal.knot && one.tied)) ? 1 : 0 }];
        case "monument": {
          const { buildings, works } = view;
          let complete = 0;
          for (let slot = 0; slot < buildings.slots; slot++) if (buildings.alive[slot] === 1 && buildings.kind[slot] === goal.building && works.site(slot)?.complete === true) complete = 1;
          return [{ ...label, value: complete }];
        }
        // The view keeps no count of promises outside a goal.
        case "promises_kept":
          return [];
      }
    });
    return { figures };
  };
}
