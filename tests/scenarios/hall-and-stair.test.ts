// Two helps for the beginner (D_hall_after_baskets, D_stair_gets_its_bricks): in mission 2 the tax hall waits for the first
// baskets or a hundred people, and in mission 3 the reeds go to the brickyard first and the bricks to the stair from any yard.
import { describe, expect, it } from "vitest";
import { HALL_FROM_PEOPLE } from "../../apps/game/src/guide/townSteps";
import { worksSteps } from "../../apps/game/src/guide/worksSteps";
import { loadContentFor } from "../../packages/content/src/index";
import type { MissionSpec } from "../../packages/content/src/index";
import en from "../../packages/content/text/en.json";
import ru from "../../packages/content/text/ru.json";
import worksEn from "../../packages/content/text/works.en.json";
import worksRu from "../../packages/content/text/works.ru.json";
import { createSim, loadSim } from "../../packages/sim-core/src/index";
import type { Command } from "../../packages/sim-core/src/index";
import { mapFromRows, placeBuilding, placeRoad, slotAt } from "./dsl";
import type { Point } from "./dsl";
import { mission2, quiet2 } from "./purse-town";
import { TICKS_PER_DAY, townOf, valley } from "./town";
import type { Town } from "./town";
import { good3, mission3, plain3, terms } from "./works-town";

const content2 = await loadContentFor("m02_clay_and_reed");
const shipped2 = content2.missions[0] as MissionSpec;
const HALL: Point = [4, 8];
const TOO_SOON = "reject.mission.hallTooSoon";

describe("the hall of mission 2 (D_hall_after_baskets)", () => {
  const start = (): Town => {
    const town = townOf(createSim(content2, valley(34, 6, 14), mission2({ councilSteps: shipped2.councilSteps }), 11), content2);
    expect(town.order(placeRoad("road_dirt", [0, 7], [33, 7]), placeBuilding("granary", 16, 8))).toEqual([]);
    return town;
  };
  type Doc = ReturnType<Town["sim"]["serialize"]>;
  const changed = (town: Town, change: (doc: Doc) => void): Town => {
    const doc = town.sim.serialize();
    change(doc);
    return townOf(loadSim(content2, doc), content2);
  };
  const hall = placeBuilding("steward_hall", ...HALL);

  it("is refused with its own reason in a new town, and nothing else is", () => {
    const town = start();
    expect(town.view.mission.hallOpen()).toBe(false);
    expect(town.view.canPlaceBuilding("steward_hall", ...HALL)).toBe(TOO_SOON);
    expect(town.order(hall)).toEqual([TOO_SOON]);
    expect(town.order(placeBuilding("reckoner_office", 8, 8))).toEqual([]);
  });

  it("opens with the paid deed of the baskets, and with no other", () => {
    const steps = shipped2.councilSteps;
    const baskets = content2.goods.findIndex(({ id }) => id === "baskets");
    const at = steps.findIndex((step) => step.kind === "stock" && step.good === baskets);
    const paid = (bits: number): Town => changed(start(), (doc) => { (doc.city as { councilStepsPaid: number }).councilStepsPaid = bits; });
    expect(at).toBeGreaterThanOrEqual(0);
    expect(paid(((1 << steps.length) - 1) & ~(1 << at)).order(hall)).toEqual([TOO_SOON]);
    expect(paid(1 << at).order(hall)).toEqual([]);
  });

  it("opens with as many people as the guide waits for", () => {
    expect(shipped2.hallFrom?.residents).toBe(HALL_FROM_PEOPLE);
    const granary = (town: Town): number => slotAt(town.view, 16, 8);
    const people = (count: number): Town => {
      const town = start();
      const slot = granary(town);
      return changed(town, ({ buildings: { columns } }) => { (columns["residents"] as Uint16Array)[slot] = count; });
    };
    expect(people(HALL_FROM_PEOPLE - 1).order(hall)).toEqual([TOO_SOON]);
    expect(people(HALL_FROM_PEOPLE).order(hall)).toEqual([]);
  });

  it("waits for nothing where the mission does not say so", () => {
    expect(mission3.hallFrom).toBeUndefined();
    const town = townOf(createSim(quiet2, valley(34, 6, 14), mission2(), 11), quiet2);
    expect(town.view.mission.hallOpen()).toBe(true);
  });
});

describe("the stair of mission 3 gets its bricks (D_stair_gets_its_bricks)", () => {
  const [LAND, ROAD] = [110, 8];
  const STAIR: Point = [114, 9];
  const YARD: Point = [6, 9];
  const map = mapFromRows("long-valley", new Array<string>(18).fill(".".repeat(LAND) + "f".repeat(8) + "~~~"));
  const long = (...orders: Command[]): Town => {
    const town = townOf(createSim(plain3, map, terms({ startFunds: undefined }), 5), plain3);
    expect(town.order(placeRoad("road_dirt", [0, ROAD], [LAND + 7, ROAD]), ...orders)).toEqual([]);
    return town;
  };
  const stair = placeBuilding("marker_stair", ...STAIR);
  const yard = placeBuilding("goods_yard", ...YARD);
  const fill = (good: string): Command => ({ kind: "devFillStorage", x: YARD[0], y: YARD[1], good }) as Command;
  const held = (town: Town, at: Point, good: string): number => town.view.buildings.stock(slotAt(town.view, ...at), good3(good));
  const site = (town: Town) => town.view.works.site(slotAt(town.view, ...STAIR));
  const days = (town: Town, count: number): void => town.run(town.view.tick + count * TICKS_PER_DAY);
  const [WEAVER, BRICKS]: [Point, Point] = [[12, 9], [30, 9]];
  const weaver = placeBuilding("basket_weaver", ...WEAVER);
  const brickyard = placeBuilding("brickyard", ...BRICKS);

  it("from a yard that lies farther than a carter goes for anything else", () => {
    expect(STAIR[0] - YARD[0]).toBeGreaterThan(plain3.walkers.cartSearchLimit);
    const town = long(yard, stair, fill("bricks"));
    days(town, 160);
    expect(held(town, STAIR, "bricks")).toBe(site(town)?.stages[0]?.materials[0]?.needed);
  });

  it("and until it has them the reeds go to the brickyard before the weaver", () => {
    /** Where the first load of reeds goes. */
    const first = (...more: Command[]): string => {
      const town = long(yard, weaver, brickyard, ...more, fill("reeds"));
      for (let day = 0; day < 40; day++) {
        days(town, 1);
        if (held(town, WEAVER, "reeds") > 0) return "weaver";
        if (held(town, BRICKS, "reeds") > 0) return "brickyard";
      }
      return "nowhere";
    };
    expect(first()).toBe("weaver");
    expect(first(stair)).toBe("brickyard");
    expect(first(stair, { kind: "pauseSite", x: STAIR[0], y: STAIR[1], paused: true })).toBe("weaver");
  });

  it("and the guide says what the bricks wait for", () => {
    const line = (town: Town) => worksSteps(town.view, plain3, mission3, { standing: new Map([["works_lodge", 1], ["marker_stair", 1]]) }).find(({ id }) => id === "stair");
    expect(line(long(stair))).toMatchObject({ lineKey: "works.hold.noMaker", lineParams: { good: { key: "good.bricks.name" }, building: { key: "building.brickyard.name" } } });
    const idle = long(stair, brickyard);
    days(idle, 2);
    expect(line(idle)).toMatchObject({ lineKey: "works.hold.makerWaits", lineParams: { building: { key: "building.brickyard.name" } } });
  });

  it("with words for all of it in both languages", () => {
    for (const texts of [ru, en] as Record<string, string>[]) for (const key of [TOO_SOON, "ui.tray.unmet.hall"]) expect(texts[key]).toBeDefined();
    for (const texts of [worksRu, worksEn] as Record<string, string>[]) for (const key of ["works.hold.makerWaits", "works.hold.noMaker"]) expect(texts[key]).toBeDefined();
  });
});
