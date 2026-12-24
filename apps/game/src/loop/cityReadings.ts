// The numbers of the top bar, read from the simulation view: the ledger, mood and the
// mission's goals. Pure reading and arithmetic; the only thing kept between two calls is
// where the year's ledger stood when the month began.

import type { ContentDb } from "@rc/content";
import type { GoalAnswer, SimView } from "@rc/sim-core";
import type { GoalSample, MoodSample } from "@rc/ui";

import { stallGoods } from "../guide/townFacts";

/** Mood names of the catalogues, `mood.step.0` (worst) to `mood.step.4`. */
const MOOD_STEPS = 5;
/** The core's mood runs from 0 to this. */
const MOOD_MAX = 100;

/** The city's mood, 0 to 100, as one of five named steps of equal width. */
export function moodSample(mood: number): MoodSample {
  const index = Math.min(MOOD_STEPS - 1, Math.max(0, Math.floor((mood * MOOD_STEPS) / MOOD_MAX)));
  return { nameKey: `mood.step.${String(index)}`, step: index + 1, steps: MOOD_STEPS };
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

type GoalLabel = Pick<GoalSample, "id" | "labelKey" | "labelParams">;

function goalLabel(goal: GoalAnswer, index: number, content: ContentDb): GoalLabel {
  const id = `${goal.kind}-${String(index)}`;
  switch (goal.kind) {
    case "population":
      return { id, labelKey: "goal.population.label" };
    case "stock": {
      const good = content.goods[goal.good];
      // Food lies in granaries, and the label says so: the goal counts what the stores hold, not what stalls and houses hold.
      return good === undefined
        ? { id, labelKey: "goal.foodStock.label" }
        : { id, labelKey: good.category === "food" ? "goal.stock.label.food" : "goal.stock.label", labelParams: { good: { key: good.nameKey } } };
    }
    case "housing_tier":
      return { id, labelKey: "goal.housingTier.label", labelParams: { tier: { key: content.housing.tiers[goal.tier]?.nameKey ?? "" } } };
    case "funds":
      return { id, labelKey: "goal.funds.label" };
    case "promises_kept":
      return { id, labelKey: "goal.promisesKept.label" };
  }
}

/**
 * The city's goals as the interface shows them, with the core's own progress and verdict
 * (FR-MISS-03). The label objects stay the same from call to call: goals never change in a city.
 */
export function createGoalReader(view: Pick<SimView, "goals"> & Partial<Pick<SimView, "buildings" | "walkers">>, content: ContentDb): () => readonly GoalSample[] {
  const labels = view.goals().map((goal, index) => goalLabel(goal, index, content));
  return () =>
    view.goals().flatMap((goal, index) => {
      const label = labels[index];
      if (label === undefined) return [];
      // A goods goal says what it counts and what it leaves out (browser round 2, first-time
      // player D-2: "0 of 60" while the stall held 14): the stores only, with what the
      // stalls have now beside it, counted as the Herald and the houses' panels count it.
      const note = goal.kind === "stock" && view.buildings !== undefined && view.walkers !== undefined
        ? { noteKey: "goal.stock.note" as const, noteParams: { stalls: stallGoods({ buildings: view.buildings, walkers: view.walkers }, content, goal.good) } }
        : {};
      return [{ ...label, value: goal.current, target: goal.target, met: goal.met, ...note }];
    });
}
