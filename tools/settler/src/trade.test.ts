// What the settler buys of a caravan that brings bread (D_naveth_caravan): the three policies of trade.ts, on an offer alone.
import type { SimView, VisitorOffer } from "@rc/sim-core";
import { describe, expect, it } from "vitest";
import { dealOfToday, type TradePolicy } from "./trade";

const GOODS = { goods: [{ id: "barley" }, { id: "baskets" }] };
const offer = (ours: number, need: number): VisitorOffer => ({
  theirs: 0, ours, owed: 0, sells: [], buys: [{ ware: "good", price: 4, room: 60, residents: 0, mood: 0, days: 0, handsWithout: 0, handsWith: 0, good: 0, load: 60, need }],
});
const bought = (policy: TradePolicy, ours: number, need: number, keep = 100): number => {
  const command = dealOfToday(GOODS, { mission: { visitors: () => ({ offer: offer(ours, need) }) } } as unknown as SimView, policy, keep);
  return command?.kind === "tradeWithVisitors" ? (command.buy[0]?.units ?? 0) : 0;
};

describe("the settler and the bread of a caravan", () => {
  it("buys what is missing and keeps its reserve, or what \"all\" chooses, or everything", () => {
    expect((["off", "need", "button", "load"] as const).map((policy) => bought(policy, 1000, 25))).toEqual([0, 25, 25, 60]);
    expect((["need", "button", "load"] as const).map((policy) => bought(policy, 140, 25))).toEqual([10, 25, 35]);
    expect((["need", "button", "load"] as const).map((policy) => bought(policy, 1000, 0))).toEqual([0, 0, 60]);
    expect((["need", "button", "load"] as const).map((policy) => bought(policy, -50, 25))).toEqual([0, 0, 0]);
  });
});

describe("the settler and the baskets a caravan buys (D_naveth_buys_wares)", () => {
  const ware = { good: 1, price: 5, food: false, inStore: 40, at: [40, 0, 0], carried: true, homes: 30, forOrder: true, eaten: 0, beyond: 0, goal: 0, question: 0 } as const;
  const deal = (policy: TradePolicy, ours: number, inStore = 40) =>
    dealOfToday(GOODS, { mission: { visitors: () => ({ offer: { ...offer(ours, 25), theirs: 120, sells: [{ ...ware, inStore }] } }) } } as unknown as SimView, policy, 100);

  it("sells what the homes can spare, or all their purse pays for, in debt too; bread it buys as before", () => {
    const sold = (units: number) => ({ kind: "tradeWithVisitors", sell: [{ good: "baskets", units }], buy: [] });
    expect([deal("wares", -300), deal("strip", -300)]).toEqual([sold(10), sold(24)]);
    expect(deal("wares", 1000, 20)).toEqual({ kind: "tradeWithVisitors", sell: [], buy: [{ ware: "good", units: 25 }] });
    expect(deal("wares", -300, 20)).toBeNull();
    expect(deal("need", 1000)).toMatchObject({ sell: [] });
  });

  it("sells grain as \"all\" does or to the last sack, after the ware, and buys none back (D_fair_caravan_prices)", () => {
    const grain = { ...ware, good: 0, price: 3, food: true, homes: 0, forOrder: false, eaten: 20, beyond: 5 } as const;
    const both = (policy: TradePolicy, inStore: number) =>
      dealOfToday(GOODS, { mission: { visitors: () => ({ offer: { ...offer(1000, 25), theirs: 120, sells: [{ ...grain, inStore }, ware] } }) } } as unknown as SimView, policy, 100);
    const sold = (barley: number, baskets: number) => ({ kind: "tradeWithVisitors", sell: [{ good: "barley", units: barley }, { good: "baskets", units: baskets }], buy: [] });
    expect((["wares", "grain", "strip"] as const).map((policy) => both(policy, 40))).toEqual([sold(15, 10), sold(23, 10), { ...sold(0, 24), sell: [{ good: "baskets", units: 24 }] }]);
    const poor = (policy: TradePolicy) => dealOfToday(GOODS, { mission: { visitors: () => ({ offer: { ...offer(1000, 25), theirs: 0, sells: [{ ...grain, inStore: 40 }] } }) } } as unknown as SimView, policy, 100);
    expect([poor("wares")?.kind, poor("grain")]).toEqual(["tradeWithVisitors", null]);
  });
});
