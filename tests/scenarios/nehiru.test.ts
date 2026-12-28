// Nehiru (decision D_nehiru): the Keeper whose year goes from Dust to Dust, what he brings, the standing stone his feast goes to, and the
// toll of a silent Keeper. The town is that of keeper-town.ts with the documents of @rc/content/dovar and @rc/content/nehiru laid over its data.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { withDovar } from "../../packages/content/src/dovarSet";
import { compileContent } from "../../packages/content/src/index";
import type { ContentDb, RawContent } from "../../packages/content/src/index";
import { withNehiru } from "../../packages/content/src/nehiruSet";
import type { SimContext } from "../../packages/sim-core/src/kernel/state";
import { fallGrace, moreWork, tollNow } from "../../packages/sim-core/src/systems/keepers/boons";
import { rawKeepersContent } from "../../tools/settler/src/keepers";
import { demolishArea, placeBuilding } from "./dsl";
import { KESTI, PAINTED, SHRINE, UMMELU, changed, houses, keepers, kept, keptTown, months, setNumber } from "./keeper-town";
import { slotOf2 } from "./purse-town";
import { MONTHS, TICKS_PER_DAY, TICKS_PER_MONTH, TICKS_PER_YEAR } from "./town";
import type { Town } from "./town";
import { FAR_STAIR, content3, give, peopledTown, run, slotOf } from "./works-town";

const later = JSON.parse(readFileSync(new URL("../../tools/drafts/shared/later-kinds.json", import.meta.url), "utf8")) as { buildings: { id: string }[] };
const stone = { _note: "The standing stone, as the drafts have it.", kinds: later.buildings.filter(({ id }) => id === "statue_small") };
const raw = (): RawContent => {
  const set = rawKeepersContent();
  return withNehiru(withDovar({ ...set, buildingRules: [...set.buildingRules, stone] }));
};
const compiled = compileContent(raw());
const db: ContentDb = { ...compiled, missions: kept.missions, townRisk: kept.townRisk, housing: kept.housing };
const NEHIRU = 3;
const kind = (id: string): number => db.buildings.findIndex((one) => one.id === id);
const allowedBuildings = [...(kept.missions[0]?.allowedBuildings ?? []), kind("shrine_nehiru"), kind("statue_small")];
const town = (more: object = {}): Town => keptTown([UMMELU, KESTI, NEHIRU], ["ummelu"], { allowedBuildings, ...more }, db);
const dust = MONTHS.indexOf("dust");

describe("the year of Nehiru", () => {
  it("he asks on the first tick of Dust and in no other month, and has a bond from the start", () => {
    const place = town();
    expect(keepers(place)[2]).toMatchObject({ keeper: NEHIRU, bond: db.keepers?.bondStart });
    expect(place.order(placeBuilding("shrine_nehiru", ...SHRINE.kesti))).toEqual([]);
    while (place.view.tick < 3 * TICKS_PER_YEAR) months(place, 1);
    const days = place.eventsOf("reckoningHeld").filter(({ keeper }) => keeper === NEHIRU);
    expect(days.length).toBeGreaterThanOrEqual(2);
    for (const { tick } of days) expect(Math.floor((tick % TICKS_PER_YEAR) / TICKS_PER_MONTH)).toBe(dust);
  });
});

describe("the first day of Nehiru", () => {
  it.each([[192, 1], [191, 0]])("a shrine built %i days before it: %i answers", (days, count) => {
    const place = town();
    const day = 2 * (TICKS_PER_YEAR / TICKS_PER_DAY) + (dust * TICKS_PER_MONTH) / TICKS_PER_DAY;
    while (place.view.tick + TICKS_PER_MONTH <= (day - days) * TICKS_PER_DAY) months(place, 1);
    place.run((day - days) * TICKS_PER_DAY);
    expect(place.order(placeBuilding("shrine_nehiru", ...SHRINE.kesti))).toEqual([]);
    while (place.view.tick < day * TICKS_PER_DAY) months(place, 1);
    place.run(place.view.tick + 1);
    expect(place.eventsOf("reckoningHeld").filter(({ keeper }) => keeper === NEHIRU)).toHaveLength(count);
  });
});

describe("what Nehiru brings", () => {
  it("a house waits one check more from three cords and two more from five, and says how many are left", () => {
    // A painted house whose shrine is taken away: once the visit has run out it lacks a need, and the checks begin.
    const base = town({ keepers: [UMMELU, KESTI, NEHIRU] });
    const grown = (): number => houses(base.view).find((slot) => base.view.buildings.tier[slot] === PAINTED) ?? -1;
    for (let m = 0; m < 24 && grown() < 0; m++) months(base, 1);
    const slot = grown();
    expect(slot).toBeGreaterThanOrEqual(0);
    const waits = (cords: number): number[] => {
      const place = changed(base, (doc) => { setNumber(doc.systems.keepers, "bond", cords, 2); }, db);
      expect(place.order(demolishArea(...SHRINE.ummelu, ...SHRINE.ummelu))).toEqual([]);
      const left: number[] = [];
      for (let m = 0; m < 14; m++) {
        months(place, 1);
        place.run(place.view.tick + 1);
        if ((place.view.buildings.tier[slot] as number) < PAINTED) break;
        const house = place.view.house(slot);
        if (house?.warning === true) left.push(house.checksUntilFall);
      }
      return left;
    };
    expect([waits(2), waits(3), waits(5)]).toEqual([[2, 1], [3, 2, 1], [4, 3, 2, 1]]);
  });

  it("the crews of a great work do fifteen in a hundred more from three cords", () => {
    const shifts = (cords: number): number => {
      const ruled: ContentDb = { ...content3, keepers: content3.keepers === null ? null : { ...content3.keepers, keepers: content3.keepers.keepers.map((one, i) => (i === 0 ? { ...one, boons: db.keepers?.keepers[NEHIRU]?.boons ?? [] } : one)) }, missions: content3.missions.map((one) => ({ ...one, lowYear: null })) };
      const place = peopledTown(300, [placeBuilding("marker_stair", ...FAR_STAIR), placeBuilding("works_lodge", 34, 9)], { keepers: [0] }, ruled);
      const kept3 = changed(place, (doc) => { setNumber(doc.systems.keepers, "bond", cords, 0); }, ruled);
      const ready = give(kept3, FAR_STAIR, "bricks", 30, ruled);
      run(ready, 90);
      return ready.view.works.site(slotOf(ready, FAR_STAIR))?.stages[0]?.labourDone ?? -1;
    };
    const [plain, more] = [shifts(2), shifts(3)];
    expect(plain).toBeGreaterThan(20);
    expect(Math.abs(more - Math.floor((plain * 115) / 100))).toBeLessThanOrEqual(1);
  });
});

describe("the feast of Nehiru", () => {
  it("goes to a road tile beside the standing stone, which needs no road of its own; without a stone it is refused before anything is paid", () => {
    const place = town();
    expect(place.order(placeBuilding("shrine_nehiru", ...SHRINE.kesti))).toEqual([]);
    months(place, 1);
    const { funds } = place.view;
    expect(place.order({ kind: "holdFeast", keeper: "nehiru" })).toEqual(["reject.feast.noPlace"]);
    expect(place.view.funds).toBe(funds);
    expect(place.order(placeBuilding("statue_small", 19, 9))).toEqual([]);
    expect(place.order({ kind: "holdFeast", keeper: "nehiru" })).toEqual([]);
    for (let day = 0; day < 40 && place.eventsOf("feastHeld").length === 0; day++) place.run(place.view.tick + TICKS_PER_DAY);
    expect(place.eventsOf("feastHeld")).toMatchObject([{ keeper: NEHIRU, reached: true }]);
    expect(slotOf2(place, [19, 9])).toBeGreaterThanOrEqual(0);
  });
});

describe("the toll of silence", () => {
  const FISH = db.goods.findIndex(({ id }) => id === "fish");
  const tolled: ContentDb = { ...db, missions: db.missions.map((one) => ({ ...one, silentToll: 5 })) };
  const place = (content: ContentDb, cords: number, day = 0): SimContext => ({ content, state: { tick: day * TICKS_PER_DAY, missionId: content.missions[0]?.id, keepers: [{ keeper: UMMELU, bond: cords }] } }) as unknown as SimContext;
  const inHundredDays = (content: ContentDb, cords: number): number => Array.from({ length: 100 }, (_, day) => moreWork(place(content, cords, day), FISH, 3)).reduce((sum, one) => sum + one, 0);

  it("a silent Keeper's own work yields five in a hundred less, exactly, and one cord ends it", () => {
    expect([inHundredDays(tolled, 0), inHundredDays(tolled, 1), inHundredDays(tolled, 3)]).toEqual([-15, 0, 90]);
    expect(tollNow(place(tolled, 0), "harvest")).toBe(0);
  });

  it("is nothing in a mission that does not name it", () => {
    expect(inHundredDays(db, 0)).toBe(0);
  });

  it("a silent Keeper leaves the houses the patience of the data", () => {
    const silent = { ...place(tolled, 0), state: { ...place(tolled, 0).state, keepers: [{ keeper: NEHIRU, bond: 0 }] } } as unknown as SimContext;
    expect(fallGrace(silent)).toBe(db.housing.fallGraceMonths);
  });
});

describe("the data of Nehiru", () => {
  it("his year is the whole year, and the block of a mission names the toll", () => {
    expect(db.keepers?.keepers[NEHIRU]?.months).toHaveLength(MONTHS.length);
    const one = (toll: unknown) => (): ContentDb => {
      const set = raw();
      const lists = (given: unknown) => given as { allowedBuildings: string[] };
      return compileContent({ ...set, missions: set.missions.map((given) => ({ ...lists(given), allowedBuildings: [...lists(given).allowedBuildings, "shrine_dovar", "shrine_nehiru", "statue_small"], keepers: { arrived: ["ummelu", "kesti", "dovar", "nehiru"], silentToll: toll } })) });
    };
    expect(one(5)().missions[0]).toMatchObject({ keepers: [0, 1, 2, 3], silentToll: 5 });
    expect(one(0)).toThrow(/silentToll/);
  });
});
