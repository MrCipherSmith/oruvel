// The sums of the Keepers (D_keepers; docs/planning/keepers.md, 2.2 and 2.4) for themselves; the rule in a town is tests/scenarios/keepers-day.test.ts.
import { describe, expect, it } from "vitest";
import { compileContent } from "@rc/content";
import { withKeepers } from "@rc/content/keepers";
import { rawMission2Content } from "@rc/content/mission-2";
import type { SimContext } from "../../kernel/state";
import { moreWork } from "./boons";
import type { KeeperRow } from "./keeper-state";
import { amountFor } from "./offering";
import { cordsAfter } from "./reckoning";

const content = compileContent(withKeepers(rawMission2Content));
const fish = content.goods.findIndex(({ id }) => id === "fish");
const amount = content.keepers?.keepers[0]?.boons.find(({ what }) => what === "output")?.amount ?? 0;
const withBond = (bond: number, tick = 0): SimContext => ({ content, state: { tick, keepers: [{ keeper: 0, bond } as KeeperRow] } }) as unknown as SimContext;

describe("the sums of the Keepers", () => {
  it("the offering is two units for every hundred residents, six at least", () => {
    expect([0, 200, 349, 350, 600, 700, 749, 900].map((residents) => amountFor(withBond(2), residents))).toEqual([6, 6, 6, 7, 12, 14, 14, 18]);
  });

  it("two or three times yes tie a cord, one holds, none loosens, within none and five", () => {
    expect([0, 1, 2, 3].map((yes) => [0, 2, 5].map((before) => cordsAfter(before, yes)))).toEqual([[0, 1, 4], [0, 2, 5], [1, 3, 5], [1, 3, 5]]);
  });

  it("the additional work of a jetty is exact over a hundred days, whatever its hands", () => {
    for (const hands of [1, 3, 5]) {
      let more = 0;
      for (let day = 0; day < 100; day++) more += moreWork(withBond(3, day * content.calendar.ticksPerDay), fish, hands);
      expect(more).toBe(hands * amount);
    }
    expect(moreWork(withBond(2), fish, 5)).toBe(0);
    expect(moreWork(withBond(5), content.goods.findIndex(({ id }) => id === "barley"), 5)).toBe(0);
  });
});
