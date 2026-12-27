// What the settler does in a town with trade routes and neighbours who ask (D_mission_4): which route it opens and when, the
// rule it sets for each good, and whether it takes a request on and sends what was promised. The buildings that receive the routes
// are lines of the plan's `chains`.
import type { ContentDb } from "@rc/content";
import type { Command, SimView } from "@rc/sim-core";

export const REQUEST_POLICIES = ["decline", "take", "weigh"] as const;
export type RequestPolicy = (typeof REQUEST_POLICIES)[number];

export interface MarketPlan {
  /** Partners by plain id, in the order they are wanted: from so many residents on, and while so many rings are left afterwards. */
  readonly routes: readonly { readonly partner: string; readonly atResidents: number; readonly keeps: number }[];
  /**
   * One rule for each good: "export" sells what lies above, "import" buys up to, `units` and `perHundred` more for every
   * hundred residents. `atResidents`: before that it is not traded. Goods that are not named are never traded.
   */
  readonly goods: readonly { readonly good: string; readonly policy: "import" | "export"; readonly units: number; readonly perHundred: number; readonly atResidents: number }[];
  /** "weigh" takes on what the stores hold a good part of already, or what the town makes or can buy. */
  readonly requests: RequestPolicy;
}

/** A rule is only set anew when it would move by so much: a steward does not turn it every day. */
const RULE_STEP = 20;
/** Part of a request that must lie in the stores for "weigh", as one part in this many. */
const WEIGH_SHARE = 2;

/** One order about routes, rules or a request, or null when all stands as the plan wants it. */
export function marketOrder(content: ContentDb, view: SimView, plan: MarketPlan): Command | null {
  const people = view.city().population;
  const request = view.mission.request();
  const market = view.mission.trade();
  if (request !== null) {
    if (!request.taken) {
      const buys = market?.policies.some((row) => row.good === request.good && row.policy === "import") === true;
      const take = plan.requests === "take" || (plan.requests === "weigh" && (buys || request.stored * WEIGH_SHARE >= request.units));
      return { kind: "answerRequest", take };
    }
    if (request.ready > 0) return { kind: "sendRequest", units: request.ready };
  }
  if (market === null) return null;
  for (const { partner, atResidents, keeps } of plan.routes) {
    const route = market.routes.find((row) => row.partner === partner);
    if (route === undefined) throw new Error(`settler plan names the partner "${partner}", whom the mission does not have`);
    if (!route.open && people >= atResidents && route.refused === null && view.funds - route.cost >= keeps) return { kind: "openRoute", partner };
  }
  for (const { good, policy, units, perHundred, atResidents } of plan.goods) {
    const row = market.policies.find((entry) => content.goods[entry.good]?.id === good);
    if (row === undefined) throw new Error(`settler plan trades "${good}", which no partner does`);
    const wanted = people < atResidents ? "none" : policy;
    const mark = wanted === "none" ? 0 : units + RULE_STEP * Math.trunc((perHundred * people) / (100 * RULE_STEP));
    if (row.policy !== wanted || Math.abs(row.units - mark) >= RULE_STEP) return { kind: "setTradePolicy", good, policy: wanted, units: mark };
  }
  return null;
}
