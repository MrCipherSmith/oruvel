// The guide's steps in a mission with partner towns (D_mission_4): the building that receives them, the first route, the
// rule that says what may leave, and the word given to neighbours who ask. The order is the one in which each is of use to
// the next: a route cannot be opened before somebody can receive it, and without a rule a caravan leaves as it came.
//
// The first three stand before the steps of great works, because a caravan pays for what those ask. The last one
// takes years and stands behind them (guide.ts keeps the order of the list).

import type { ContentDb, MissionSpec, TextKey } from "@rc/content";
import type { SimView } from "@rc/sim-core";
import type { BuildCategoryId, CouncilPage, TextParams } from "@rc/ui";

import type { TownFacts } from "./townFacts";

export interface TradeStep {
  readonly id: "receive" | "route" | "goods" | "word";
  readonly nameKey: TextKey;
  readonly done: boolean;
  readonly lineKey: TextKey;
  readonly lineParams?: TextParams;
  readonly category: BuildCategoryId;
  /** The page where the step is taken; without one it is taken in the dock's category. */
  readonly page?: CouncilPage;
}

/** The steps of trade, without the last one. Empty in a mission without routes. */
export function tradeSteps(view: SimView, content: ContentDb, mission: MissionSpec | null, town: Pick<TownFacts, "standing">): TradeStep[] {
  const trade = view.mission.trade();
  if (trade === null) return [];
  const posts = content.buildings.filter((kind, index) => kind.storage?.trades != null && (mission === null || mission.allowedBuildings.includes(index)));
  const [first] = posts;
  if (first === undefined) return [];
  const steps: TradeStep[] = [{
    id: "receive", nameKey: "guide.trade.receive.name", done: posts.some(({ id }) => (town.standing.get(id) ?? 0) > 0), category: "stores_trade",
    lineKey: "guide.trade.receive", lineParams: { building: { key: first.nameKey } },
  }];
  // The cheapest that could be opened now; while none can, the cheapest of all.
  const closed = trade.routes.filter((route) => !route.open).sort((a, b) => a.cost - b.cost);
  const next = closed.find((route) => route.refused === null) ?? closed[0];
  steps.push({
    id: "route", nameKey: "guide.trade.route.name", done: trade.routes.some((route) => route.open), category: "stores_trade", page: "trade", lineKey: "guide.trade.route",
    ...(next === undefined ? {} : { lineParams: { place: { key: `place.${next.partner}.name` }, rings: { key: "ui.status.rings", count: next.cost } } }),
  });
  steps.push({ id: "goods", nameKey: "guide.trade.goods.name", done: trade.policies.some((row) => row.policy !== "none"), category: "stores_trade", page: "trade", lineKey: "guide.trade.goods" });
  return steps;
}

/** The step of the Kept Word, where the mission's goals ask for promises kept; null elsewhere. */
export function wordStep(view: SimView, mission: MissionSpec | null): TradeStep | null {
  const goal = mission?.goals.find((one) => one.kind === "promises_kept");
  const word = view.mission.word();
  if (goal?.kind !== "promises_kept" || word === null) return null;
  return {
    id: "word", nameKey: "guide.trade.word.name", done: word.kept >= goal.atLeast, category: "stores_trade", page: "requests",
    lineKey: "guide.trade.word", lineParams: { kept: word.kept, target: goal.atLeast },
  };
}
