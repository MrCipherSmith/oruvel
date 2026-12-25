// What the settler buys of a caravan that brings bread (D_naveth_caravan): the three policies of trade.ts, on an offer alone.
import type { SimView, VisitorOffer } from "@rc/sim-core";
import { describe, expect, it } from "vitest";
import { dealOfToday, type TradePolicy } from "./trade";

const GOODS = { goods: [{ id: "barley" }] };
const offer = (ours: number, need: number): VisitorOffer => ({
  theirs: 0, ours, sells: [], buys: [{ ware: "good", price: 4, room: 60, residents: 0, mood: 0, days: 0, handsWithout: 0, handsWith: 0, good: 0, load: 60, need }],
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
