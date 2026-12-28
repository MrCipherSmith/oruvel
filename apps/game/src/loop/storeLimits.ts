// What the steward told a store to keep of each good (PRD FR-STOR-02, 03; roadmap M3-44): the
// rows of its panel, and the commands behind them. The rule itself is the core's (`setGoodPolicy`);
// here it is read, and copied to the other stores of the same kind.
//
// Only a store with carters of its own has these rows (the goods yard): what lies over a lowered
// limit is carried away by them, and a granary has nobody to do it.

import type { ContentDb, MissionSpec } from "@rc/content";
import { RUIN_RUBBLE, type GoodPolicyAnswer, type SetGoodPolicyCommand, type SimView } from "@rc/sim-core";
import type { ReserveSample, StoreLimitRow, StoreLimitsSample } from "@rc/ui";

import type { GoodPicture } from "./cityReadings";
import { makesGood, storesGood } from "./goodChain";

export function goodPolicyCommand(view: SimView, slot: number, good: string, rule: GoodPolicyAnswer): SetGoodPolicyCommand {
  return { kind: "setGoodPolicy", x: view.buildings.x[slot] ?? 0, y: view.buildings.y[slot] ?? 0, good, policy: rule.policy, limit: rule.limit };
}

/** The other standing stores of the same kind. */
function sameKind({ buildings }: SimView, slot: number): number[] {
  const out: number[] = [];
  for (let other = 0; other < buildings.slots; other++) {
    if (other !== slot && buildings.alive[other] === 1 && buildings.ruin[other] !== RUIN_RUBBLE && buildings.kind[other] === buildings.kind[slot]) out.push(other);
  }
  return out;
}

/** The commands that bring one store to the rules of another; none where they agree. */
function toMatch(view: SimView, content: ContentDb, from: number, to: number): SetGoodPolicyCommand[] {
  return content.goods.flatMap((good, index) => {
    const rule = view.buildings.goodPolicy(from, index);
    const now = view.buildings.goodPolicy(to, index);
    return rule === null || now === null || (rule.policy === now.policy && rule.limit === now.limit) ? [] : [goodPolicyCommand(view, to, good.id, rule)];
  });
}

/** Gives every other store of its kind the rules of the one in `slot`. */
export const copyPolicies = (view: SimView, content: ContentDb, slot: number): SetGoodPolicyCommand[] =>
  sameKind(view, slot).flatMap((other) => toMatch(view, content, slot, other));

/** The rows of a store's panel; undefined for a building without them. `step`: units between two limits that can be chosen. */
export function storeLimits(view: SimView, content: ContentDb, mission: MissionSpec | null, picture: GoodPicture, slot: number, step: number): StoreLimitsSample | undefined {
  const { buildings } = view;
  const kind = content.buildings[buildings.kind[slot] ?? -1];
  if (content.town === null || kind?.storage == null || kind.storage.carters === 0) return undefined;
  const made = (good: number): boolean => content.buildings.some((maker, index) => (mission === null || mission.allowedBuildings.includes(index)) && makesGood(maker, good));
  const rows = content.goods.flatMap((good, index): StoreLimitRow[] => {
    const rule = storesGood(kind, content, index) ? buildings.goodPolicy(slot, index) : null;
    const units = buildings.stock(slot, index);
    if (rule === null || (units === 0 && rule.policy === "take" && !made(index))) return [];
    return [{
      good: good.id, goodKey: good.nameKey, picture: picture(good.id), units,
      limit: rule.policy === "limit" ? rule.limit : null, other: rule.policy === "refuse" || rule.policy === "empty" ? rule.policy : null,
    }];
  });
  const others = sameKind(view, slot);
  return {
    rows, choices: Array.from({ length: Math.floor(kind.storage.capacity / step) }, (_, index) => (index + 1) * step),
    others: others.length, differing: others.filter((other) => toMatch(view, content, slot, other).length > 0).length,
  };
}

/** What a store keeps back for a lean year (D_granary_reserve); undefined for one that cannot. */
export function storeReserve({ buildings, works }: SimView, slot: number, step: number): ReserveSample | undefined {
  const reserve = works.reserve(slot);
  if (reserve === null) return undefined;
  return {
    at: { x: buildings.x[slot] ?? 0, y: buildings.y[slot] ?? 0 }, units: reserve.units, held: reserve.held, open: works.reserves()?.open === true,
    choices: Array.from({ length: Math.floor(reserve.most / step) }, (_, index) => (index + 1) * step),
  };
}
