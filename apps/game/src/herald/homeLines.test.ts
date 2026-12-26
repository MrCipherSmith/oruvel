// Which line from home the caravan of the player's other town brings (D_naveth_caravan, D_soku_bend_caravan).
import { describe, expect, it } from "vitest";

import { createHomeLines, type HomeTown } from "./homeLines";

const NOTE = { year: 4, residents: 512 };
const hear = (lines: ReturnType<typeof createHomeLines>, times: number, from: HomeTown = ".naveth"): string[] =>
  Array.from({ length: times }, () => ((lines.next(from) as { key: string }).key).replace("herald.caravan.home.", ""));
const ALL = ["barley", "baskets", "granary", "mosquitoes", "regards", "residents", "year"];

describe("the line from home", () => {
  it("does not repeat before all were told, nor twice running, in an order of the town's own", () => {
    const orders = new Set<string>();
    for (let seed = 0; seed < 20; seed++) {
      const lines = createHomeLines(seed, null, NOTE);
      lines.sentBaskets();
      const heard = hear(lines, 21);
      for (const from of [0, 7, 14]) expect([...heard.slice(from, from + 7)].sort()).toEqual(ALL);
      heard.forEach((line, i) => expect(line).not.toBe(heard[i - 1]));
      orders.add(heard.slice(0, 7).join());
    }
    expect(orders.size).toBeGreaterThan(10);
  });

  it("tells a fact only where it is known", () => {
    expect(new Set(hear(createHomeLines(3, null, null), 12))).toEqual(new Set(["barley", "granary", "mosquitoes", "regards"]));
    expect(new Set(hear(createHomeLines(3, null, { year: 4, residents: null }), 12))).toEqual(new Set(["barley", "granary", "mosquitoes", "regards", "year"]));
    const lines = createHomeLines(3, { told: [1, 2, 3, 4, 7] }, NOTE);
    expect(lines.next(".naveth")).toEqual({ key: "herald.caravan.home.residents", params: { count: 512 } });
  });

  it("the people of each town tell their own, and one town's lines do not use up the other's", () => {
    const lines = createHomeLines(5, null, NOTE);
    const soku = ["began", "clay", "count", "reeds", "regards", "residents", "year"].map((name) => `soku.${name}`);
    expect(hear(lines, 7, ".soku").sort()).toEqual(soku);
    expect(hear(lines, 6).sort()).toEqual(ALL.filter((name) => name !== "baskets"));
    const again = hear(lines, 14, ".soku");
    for (const from of [0, 7]) expect(again.slice(from, from + 7).sort()).toEqual(soku);
    expect(new Set(hear(createHomeLines(3, null, null), 12, ".soku"))).toEqual(new Set(soku.slice(0, 5)));
  });

  it("goes on from what was kept, with the note the town was given first, and starts anew from anything else", () => {
    const lines = createHomeLines(11, null, NOTE);
    hear(lines, 3);
    const other = createHomeLines(11, JSON.parse(JSON.stringify(lines.memory())), { year: 9, residents: 1 });
    expect(other.memory()).toEqual(lines.memory());
    expect(hear(other, 9)).toEqual(hear(lines, 9));
    for (const odd of [undefined, 5, "x", { told: "1", note: 4, baskets: 1 }, { told: [99, null, 1.5] }]) {
      expect(createHomeLines(11, odd, null).memory()).toEqual({ note: null, told: [], baskets: false });
    }
  });
});
