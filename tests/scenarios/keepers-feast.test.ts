// The feast of a Keeper (decisions D_keepers, D_keepers_feast; docs/planning/keepers.md, 2.6 and 8; rule in sim-core
// systems/keepers/feast.ts): the order and its price, the way, what counts and until when, the mood, the rings, the knot Feast Days.
// The town is that of keeper-town.ts: a street along row 7 to the plain, the river behind it, a granary in the middle.
import { describe, expect, it } from "vitest";
import type { ContentDb } from "../../packages/content/src/index";
import type { FeastAnswer } from "../../packages/sim-core/src/index";
import { placeRoad } from "./dsl";
import { KESTI, SHRINE, UMMELU, changed, keepers, kept, keptTown, months, setNumber, setStock, table } from "./keeper-town";
import { AT, fillGranary, onLine, slotOf2 } from "./purse-town";
import { DAYS_PER_MONTH, MONTHS, TICKS_PER_DAY, TICKS_PER_MONTH, TICKS_PER_YEAR, goodIndex, monthStart } from "./town";
import type { Town } from "./town";

const def = kept.keepers as NonNullable<ContentDb["keepers"]>;
const { feast } = def;
const LEAST = { rings: feast.leastHundreds * feast.ringsPerHundred, food: feast.leastHundreds * feast.foodPerHundred };
const hold = (keeper: string) => ({ kind: "holdFeast", keeper }) as const;
const feastOf = (town: Town, keeper = UMMELU): FeastAnswer => keepers(town)[keeper]?.feast as FeastAnswer;
const foodIn = (town: Town): number => { let sum = 0; for (let g = 0; g < kept.goods.length; g++) if (kept.goods[g]?.category === "food") sum += town.view.buildings.stock(slotOf2(town, AT.granary), g); return sum; };
const days = (town: Town, count: number): void => { town.run(town.view.tick + count * TICKS_PER_DAY); };
const until = (town: Town, kind: "feastSetOut" | "feastHeld", most = 60): void => {
  for (let i = 0; i < most * TICKS_PER_DAY && town.eventsOf(kind).length === 0; i++) town.run(town.view.tick + 1);
  expect(town.eventsOf(kind)).toHaveLength(1);
};
/** A road down to the river's edge: the street of the town ends where the plain begins. */
const TO_RIVER = placeRoad("road_dirt", [33, 7], [34, 7], [34, 9], [39, 9]);
/** The town in the third month of the dry half, with a way to the water, a full granary and both shrines. */
const base = keptTown([UMMELU, KESTI], ["ummelu", "kesti"]);
expect(base.order(TO_RIVER)).toEqual([]);
months(base, 5);
fillGranary(base);
const ready = (more: Parameters<typeof changed>[1] = () => undefined, db: ContentDb = kept): Town => changed(base, more, db);

describe("the order", () => {
  it("is paid at once and whole, by the size of the town", () => {
    const town = ready();
    const [funds, food, people] = [town.view.funds, foodIn(town), town.view.city().population];
    expect(people).toBeLessThanOrEqual(feast.leastHundreds * 100);
    expect(feastOf(town)).toMatchObject({ ...LEAST, refused: null, held: false, stage: "none", moodDays: 0 });
    expect(town.order(hold("ummelu"))).toEqual([]);
    const day = Math.floor(town.view.tick / TICKS_PER_DAY) + feast.prepDays;
    expect([town.view.funds, foodIn(town)]).toEqual([funds - LEAST.rings, food - LEAST.food]);
    expect(town.eventsOf("feastSet")).toMatchObject([{ keeper: UMMELU, ...LEAST, day }]);
    expect(feastOf(town)).toMatchObject({ stage: "preparing", day, walker: -1, held: false });
    expect(town.view.city().moodFeast).toBe(0);
    expect(town.fork().sim.hash()).toBe(town.sim.hash());
  });

  it("costs more for every started hundred", () => {
    // The same rule for made-up towns: as many hundreds as are begun.
    const price = (residents: number): number => {
      const small: ContentDb = { ...kept, keepers: { ...def, feast: { ...feast, leastHundreds: 1, ringsPerHundred: residents } } };
      return feastOf(ready(undefined, small)).rings / residents;
    };
    expect(price(20)).toBe(Math.ceil(base.view.city().population / 100));
  });

  it("takes the most plentiful food first, then the next", () => {
    const [barley, lentils] = [goodIndex("barley"), goodIndex("lentils")];
    const town = ready((doc) => {
      const granary = slotOf2(base, AT.granary);
      setStock(doc, granary, barley, LEAST.food - 3);
      const { stock } = doc.stores;
      stock.slots = Int32Array.from([...stock.slots, granary]);
      stock.columns = Uint8Array.from([...stock.columns, lentils]);
      stock.values = Uint16Array.from([...stock.values, 5]);
      const rows = Array.from(stock.slots, (slot, i) => [slot, stock.columns[i] as number, stock.values[i] as number]).sort((a, b) => (a[0] as number) - (b[0] as number) || (a[1] as number) - (b[1] as number));
      stock.slots = Int32Array.from(rows, (row) => row[0] as number);
      stock.columns = Uint8Array.from(rows, (row) => row[1] as number);
      stock.values = Uint16Array.from(rows, (row) => row[2] as number);
    });
    expect(town.order(hold("ummelu"))).toEqual([]);
    const left = (good: number): number => town.view.buildings.stock(slotOf2(town, AT.granary), good);
    expect([left(barley), left(lentils)]).toEqual([0, 2]);
  });

  it("is refused before anything is taken, each time with its reason", () => {
    const refused = (town: Town, reason: string, keeper = "ummelu"): void => {
      const before = town.sim.hash();
      expect(town.view.mission.canHoldFeast(keeper)).toBe(reason);
      expect(town.order(hold(keeper))).toEqual([reason]);
      expect(town.sim.hash()).toBe(before);
    };
    refused(ready(), "reject.keepers.notHere", "somebody");
    const short = ready((doc) => { doc.city.funds = LEAST.rings - 1; });
    refused(short, "reject.funds.short");
    expect(ready((doc) => { doc.city.funds = LEAST.rings; }).order(hold("ummelu"))).toEqual([]);
    refused(ready((doc) => { setStock(doc, slotOf2(base, AT.granary), goodIndex("barley"), LEAST.food - 1); }), "reject.feast.food");
    const busy = ready();
    expect(busy.order(hold("kesti"))).toEqual([]);
    refused(busy, "reject.feast.running");
    const [x, y] = SHRINE.ummelu;
    const bare = ready();
    expect(bare.order({ kind: "demolishArea", x0: x, y0: y, x1: x, y1: y + 1 })).toEqual([]);
    refused(bare, "reject.feast.noShrine");
    const dry = keptTown([UMMELU, KESTI], ["ummelu", "kesti"]);
    refused(dry, "reject.feast.noPlace");
    const apart = ready();
    expect(apart.order({ kind: "demolishArea", x0: 33, y0: 7, x1: 33, y1: 7 })).toEqual([]);
    refused(apart, "reject.feast.noRoute");
  });
});

describe("the procession", () => {
  it("sets out after the days of preparation, stands at the water, and goes home", () => {
    const town = ready();
    expect(town.order(hold("ummelu"))).toEqual([]);
    const { day } = feastOf(town);
    until(town, "feastSetOut");
    expect(Math.floor((town.view.tick - 1) / TICKS_PER_DAY)).toBe(day);
    const { walker } = feastOf(town);
    expect(feastOf(town)).toMatchObject({ stage: "walking", held: false });
    until(town, "feastHeld");
    const [event] = town.eventsOf("feastHeld");
    expect(event).toMatchObject({ keeper: UMMELU, reached: true });
    const { width, layers } = town.view.grid;
    const river = table[UMMELU]?.feastPlace;
    if (river?.at !== "water") throw new Error("Ummelu's feast goes to the water");
    const near = Math.min(...Array.from(layers.terrain, (terrain, t) => (terrain === river.terrain ? Math.max(Math.abs((t % width) - ((event?.tile ?? 0) % width)), Math.abs(Math.trunc(t / width) - Math.trunc((event?.tile ?? 0) / width))) : 999)));
    expect(near).toBeLessThanOrEqual(river.reach);
    expect(feastOf(town)).toMatchObject({ stage: "standing", held: true, walker });
    days(town, feast.standDays);
    expect(feastOf(town).stage).toBe("homeward");
    days(town, 30);
    expect(feastOf(town)).toMatchObject({ stage: "none", walker: -1, held: true });
    expect(town.sim.debugCheck()).toEqual([]);
  });

  it("goes to the granary for Kesti", () => {
    const town = ready();
    expect(town.order(hold("kesti"))).toEqual([]);
    until(town, "feastHeld");
    const tile = town.eventsOf("feastHeld")[0]?.tile ?? -1;
    const { width } = town.view.grid;
    const [x, y] = AT.granary;
    expect([tile % width >= x - 1, Math.trunc(tile / width)]).toEqual([true, y - 1]);
  });

  it("a feast that was paid for counts, though the road is cut under way, or before it sets out, or the shrine is gone", () => {
    const cut = { kind: "demolishArea", x0: 34, y0: 7, x1: 34, y1: 9 } as const;
    const [x, y] = SHRINE.ummelu;
    for (const [when, what] of [["feastSetOut", cut], [null, cut], [null, { kind: "demolishArea", x0: x, y0: y, x1: x, y1: y + 1 }]] as const) {
      const town = ready();
      expect(town.order(hold("ummelu"))).toEqual([]);
      if (when !== null) until(town, when);
      expect(town.order(what)).toEqual([]);
      until(town, "feastHeld");
      expect(town.eventsOf("feastHeld")).toMatchObject([{ keeper: UMMELU, reached: false }]);
      expect(feastOf(town).held).toBe(true);
      days(town, 30);
      expect(feastOf(town)).toMatchObject({ stage: "none", held: true });
      expect(town.eventsOf("feastHeld")).toHaveLength(1);
    }
  });

  it("is the same town after a save in every stage", () => {
    const town = ready();
    expect(town.order(hold("ummelu"))).toEqual([]);
    const seen = new Set<string>();
    while (feastOf(town).stage !== "none") {
      const { stage } = feastOf(town);
      if (!seen.has(stage)) {
        seen.add(stage);
        const other = town.fork();
        expect(other.sim.hash()).toBe(town.sim.hash());
        other.run(other.view.tick + 20 * TICKS_PER_DAY);
        const here = changed(town, () => undefined);
        here.run(here.view.tick + 20 * TICKS_PER_DAY);
        expect(other.sim.hash()).toBe(here.sim.hash());
      }
      days(town, 1);
    }
    expect([...seen]).toEqual(["preparing", "walking", "standing", "homeward"].filter((stage) => seen.has(stage)));
    expect(seen.size).toBeGreaterThanOrEqual(3);
  });
});

describe("what it counts for", () => {
  /** The town some days before the first tick of Kesti's day in the second year. */
  const before = (count: number): Town => {
    const town = keptTown([UMMELU, KESTI], ["ummelu", "kesti"]);
    const day = monthStart("sickle", 1);
    months(town, MONTHS.length);
    while (town.view.tick + TICKS_PER_MONTH < day - count * TICKS_PER_DAY) months(town, 1);
    fillGranary(town);
    town.run(day - count * TICKS_PER_DAY);
    return town;
  };

  it("ordered on the last day the page names it counts for this day of answer, a day later for the next", () => {
    const early = before(2 * DAYS_PER_MONTH);
    const { lastDay } = feastOf(early, KESTI);
    const day = monthStart("sickle", 1);
    expect(lastDay).toBeLessThan(day / TICKS_PER_DAY - feast.prepDays);
    expect(lastDay).toBeGreaterThan(day / TICKS_PER_DAY - def.offering.fixedDaysBefore);
    for (const [on, feasted] of [[lastDay, true], [lastDay + 1, false]] as const) {
      const town = early.fork();
      // The very end of the day: the last tick on which it can be ordered.
      town.run(on * TICKS_PER_DAY + TICKS_PER_DAY - 1);
      expect(town.order(hold("kesti"))).toEqual([]);
      town.run(day + 1);
      expect(town.eventsOf("reckoningHeld").filter(({ keeper, tick }) => keeper === KESTI && tick >= day)).toMatchObject([{ feasted }]);
      expect(town.eventsOf("reckoningHeld").at(-1)?.keeper).toBe(KESTI);
      days(town, 3);
      expect(feastOf(town, KESTI).held).toBe(!feasted);
    }
  });

  it("answers for its own Keeper only", () => {
    const town = ready();
    expect(town.order(hold("kesti"))).toEqual([]);
    until(town, "feastHeld");
    expect([feastOf(town, UMMELU).held, feastOf(town, KESTI).held]).toEqual([false, true]);
    expect(keepers(town).map(({ next }) => next?.feasted)).toEqual([false, true]);
  });
});

describe("the mood", () => {
  it("is higher for its days, and a second feast begins them anew without adding up", () => {
    const town = ready();
    expect(town.order(hold("kesti"))).toEqual([]);
    until(town, "feastHeld");
    expect(town.view.city().moodFeast).toBe(feast.mood);
    expect(feastOf(town).moodDays).toBe(feast.moodDays);
    days(town, 10);
    fillGranary(town);
    expect(town.order(hold("ummelu"))).toEqual([]);
    while (town.eventsOf("feastHeld").length < 2) town.run(town.view.tick + 1);
    expect([town.view.city().moodFeast, feastOf(town).moodDays]).toEqual([feast.mood, feast.moodDays]);
    const last = Math.floor((town.view.tick - 1) / TICKS_PER_DAY);
    while (Math.floor(town.view.tick / TICKS_PER_DAY) < last + feast.moodDays) {
      expect(town.view.city().moodFeast).toBe(feast.mood);
      if (town.view.tick % TICKS_PER_MONTH === 0) fillGranary(town);
      days(town, 1);
    }
    town.run((last + feast.moodDays) * TICKS_PER_DAY + 1);
    expect(town.view.city().moodFeast).toBe(0);
  });

  it("is counted in the town's mood", () => {
    const town = ready();
    const plain = town.view.city();
    const glad = ready((doc) => { setNumber(doc.systems.keepers, "heldDay", Math.floor(base.view.tick / TICKS_PER_DAY) + 1); }).view.city();
    expect(glad.mood).toBe(Math.min(100, plain.mood + feast.mood));
  });
});

describe("the rings", () => {
  it("stand on a line of their own, and all lines sum to what the purse changed by", () => {
    const town = ready();
    const at = (): number => town.view.funds - town.view.ledger().thisYearTotal;
    const start = at();
    expect(town.order(hold("ummelu"))).toEqual([]);
    expect(at()).toBe(start);
    const line = (): { thisYear: number; lastYear: number } | undefined => town.view.ledger().lines.find((one) => one.line === "ledger.feasts");
    expect(line()).toMatchObject({ thisYear: -LEAST.rings, lastYear: 0 });
    town.run((Math.floor(town.view.tick / TICKS_PER_YEAR) + 1) * TICKS_PER_YEAR + 1);
    expect(line()).toMatchObject({ thisYear: 0, lastYear: -LEAST.rings });
    expect(onLine(town.view, "ledger.tax").thisYear).toBeGreaterThanOrEqual(0);
  });
});

describe("the knot Feast Days", () => {
  const knot = kept.strands?.knots.findIndex(({ id }) => id === "feast_days") ?? -1;

  it("is tied by two feasts within its months and comes loose when they are over", () => {
    const town = keptTown([UMMELU, KESTI], ["ummelu", "kesti"], { knots: [knot] });
    months(town, 3);
    const stand = (one: Town): unknown => one.view.mission.strands().flatMap(({ knots }) => knots)[0];
    expect(stand(town)).toMatchObject({ knot, tied: false, holds: false, value: 0, bound: 2, hold: "feasts" });
    const today = Math.floor(town.view.tick / TICKS_PER_DAY) + 1;
    const held = (heldDay: number, heldBefore: number, other = 0): Town => changed(town, ({ systems }) => {
      setNumber(systems.keepers, "heldDay", heldDay);
      setNumber(systems.keepers, "heldBefore", heldBefore);
      setNumber(systems.keepers, "heldDay", other, KESTI);
    });
    expect(stand(held(today, 0))).toMatchObject({ holds: false, value: 1 });
    expect(stand(held(today, today - 20))).toMatchObject({ holds: true, value: 2 });
    const both = held(today, 0, today - 20);
    expect(stand(both)).toMatchObject({ holds: true, value: 2 });
    months(both, 2);
    both.run(both.view.tick + 1);
    expect(stand(both)).toMatchObject({ tied: true });
    months(both, 13);
    expect(stand(both)).toMatchObject({ tied: false, value: 0 });
  });
});

describe("a town without Keepers", () => {
  it("knows no feast", () => {
    const town = keptTown([UMMELU], []);
    expect(town.order(hold("kesti"))).toEqual(["reject.keepers.notHere"]);
    expect(town.order(hold("ummelu"))).toEqual(["reject.feast.noShrine"]);
  });
});
