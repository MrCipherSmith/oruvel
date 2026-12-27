// Dalmuth played with what came to it last (D_footbridge, D_dovar_and_great_feasts): the plan of the mission with one of them at a time
// or with all, so that each can be weighed against the town that has none (`pnpm --filter @rc/settler dalmuth-ways`).
import type { SettlerPlan } from "./plan";

/**
 * "shipped" is the plan as it is. "dovar" adds his shrines; "feasts" adds those and a small feast for every day of a Keeper that would tie no
 * cord without one; "great" also a brewery, resin, and a great feast whenever the stores bear one. "bridge" is the other bank alone, and
 * "bridge-dovar", "bridge-feasts" and "bridge-great" are the same with the bread of the other bank. "bridge-brewery" is "bridge-feasts" with the
 * brewery of "bridge-great" and no great feast: it tells the price of the beer from the price of the feast.
 */
export const NEW_WAYS = ["shipped", "bridge", "dovar", "feasts", "great", "bridge-dovar", "bridge-feasts", "bridge-brewery", "bridge-great"] as const;
export type NewWay = (typeof NEW_WAYS)[number];

/** From when these are wanted, and the rings left after each: the numbers of the plan's other shrines and of its caravan rest. */
const BRIDGE = { road: "road_footbridge", atResidents: 450, keeps: 150, depth: 20 } as const;
const SHRINE = { building: "shrine_dovar", atResidents: 280, residentsEach: 325, most: 4, keeps: 60 } as const;
const FEAST_KEEPS = 100;
/** Great feasts need beer of the town's own and the resin of the Hollow. */
const BREWERY = { building: "brewery", atResidents: 450, residentsEach: 5000, most: 1, keeps: 100 } as const;
const BEER_KEPT = 60;
const RESIN = { good: "resin", policy: "import", units: 4, perHundred: 0, atResidents: 450 } as const;

export function newWayPlan(plan: SettlerPlan, way: NewWay): SettlerPlan {
  const part = way.replace("bridge-", "");
  const great = part === "great";
  const brews = part === "brewery" || great;
  const feasts = part === "feasts" || brews;
  const chains = [...(plan.chains ?? []), ...(part === "dovar" || feasts ? [SHRINE] : []), ...(brews ? [BREWERY] : [])];
  return {
    ...plan, chains,
    ...(way.startsWith("bridge") ? { bridge: BRIDGE } : {}),
    ...(feasts ? { feasts: { keeps: FEAST_KEEPS, great, onlyNeeded: true } } : {}),
    ...(brews ? { limits: [...(plan.limits ?? []), { building: "goods_yard", good: "beer", limit: BEER_KEPT }] } : {}),
    ...(great && plan.market !== undefined ? { market: { ...plan.market, goods: [...plan.market.goods, RESIN] } } : {}),
  };
}
