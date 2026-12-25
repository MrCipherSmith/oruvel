// The steps the Council pays for (decision D_council_pays_for_deeds), in the words of the
// catalogue: what is asked of the town, as one sentence for the Herald and the treasury's note,
// and as a label for the Almanac. The conditions, the numbers and what is paid come from the
// core (`view.mission.councilSteps()`); nothing is decided here.

import type { ContentDb, TextKey } from "@rc/content";
import type { CouncilStepAnswer, SimView } from "@rc/sim-core";
import type { TextParams } from "@rc/ui";

/** What a step asks, without how far the town has come. */
export type StepTerms = Pick<CouncilStepAnswer, "condition" | "good" | "residents" | "tier" | "target" | "rings">;
export interface StepWords {
  readonly key: TextKey;
  readonly params: TextParams;
}

/** The step's own numbers and the name of its good or its house, for any sentence about it. */
export const stepParams = (content: ContentDb, step: StepTerms): TextParams => ({
  target: step.target, residents: step.residents, amount: step.rings,
  good: { key: step.good < 0 ? "goal.foodStock.label" : (content.goods[step.good]?.nameKey ?? "") },
  ...(step.tier < 0 ? {} : { tier: { key: content.housing.tiers[step.tier]?.nameKey ?? "" } }),
});

/** Which sentence of a family speaks of the step: a stock of grain lies in the granaries, a ware in the goods yard. */
export const stepWord = (content: ContentDb, step: Pick<CouncilStepAnswer, "condition" | "good">): CouncilStepAnswer["condition"] | "ware" =>
  step.condition === "stock" && step.good >= 0 && content.goods[step.good]?.category !== "food" ? "ware" : step.condition;

/** The first step of the mission's list that can still be earned, or null. */
export const nextStep = (view: SimView): CouncilStepAnswer | null => view.mission.councilSteps().find((step) => step.open) ?? null;

/** "The Council will send the next rings when ...", or null when nothing is left to earn. */
export function nextStepWords(view: SimView, content: ContentDb): StepWords | null {
  const step = nextStep(view);
  return step === null ? null : { key: `council.next.${stepWord(content, step)}`, params: stepParams(content, step) };
}
