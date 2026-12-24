// What the panels say about the watch (D_reference_book): the cause a house with the fire
// sign is given, with its distance, and the round of a patrol building in numbers. Towns are
// built by commands on small maps; nothing here asks the rule how it decides.

import { textCatalogues, type MissionSpec } from "@rc/content";
import { createSim, type Command, type Sim } from "@rc/sim-core";
import { createFormatter } from "@rc/ui";
import { describe, expect, it } from "vitest";

import { content, mapFromRows, openLand, rowPath, testSim } from "../loop/testSupport";
import { bookTopicOf, roundNotes, roundOf, watchAdviceKey, watchCauseLine, watchOver, watchPosts } from "./watchFacts";

const post = content.buildings.find((kind) => kind.id === "watch_post");
const BUDGET = post?.patrol?.stepBudget ?? 0;
const RADIUS = content.walkers.serviceRadius;
const ru = createFormatter("ru", textCatalogues.ru);

function town(commands: readonly Command[], sim: Sim = testSim(openLand(64, 16))): Sim {
  for (const command of commands) sim.enqueue(command);
  sim.step();
  return sim;
}
const slotAt = (sim: Sim, x: number, y: number): number => sim.view.buildings.slotOf(sim.view.grid.layers.occupant[y * sim.view.grid.width + x] ?? -1);
const road = (x0: number, x1: number, y: number): Command => ({ kind: "placeRoad", road: "road_dirt", path: rowPath(x0, x1, y) });
const lot = (x: number, y: number): Command => ({ kind: "placeBuilding", building: "house_lot", x, y });
const watchPost = (x: number, y: number): Command => ({ kind: "placeBuilding", building: "watch_post", x, y });
/** A mission with a purse and without free hands: a post in it has nobody until families come. */
const strict = (): Sim => createSim(content, mapFromRows("watch-strict", Array.from({ length: 16 }, () => ".".repeat(64))), { id: "watch-strict", startFunds: 3000 } as unknown as MissionSpec, 7);

describe("why nobody takes the fire risk off a building", () => {
  it("no post in the town", () => {
    const sim = town([road(1, 20, 3), lot(4, 4)]);
    expect(watchPosts(sim.view, content)).toEqual([]);
    const verdict = watchOver(sim.view, content, slotAt(sim, 4, 4));
    expect(verdict).toMatchObject({ cause: "noPost", post: -1 });
    expect(watchCauseLine(verdict)).toEqual({ key: "ui.watch.cause.noPost", params: {} });
    expect(watchAdviceKey(verdict.cause)).toBe("herald.fire.risk.advice.noPost");
  });

  it("a post that no road touches", () => {
    const sim = town([road(1, 20, 3), lot(4, 4), watchPost(8, 8)]);
    expect(watchOver(sim.view, content, slotAt(sim, 4, 4))).toMatchObject({ cause: "noRoad", post: slotAt(sim, 8, 8) });
    expect(roundOf(sim.view, content, slotAt(sim, 8, 8))).toMatchObject({ block: "road", roadTiles: 0, inReach: 0 });
    expect(roundNotes(roundOf(sim.view, content, slotAt(sim, 8, 8)) as never).map((note) => note.key)).toEqual(["ui.inspector.round.watch", "ui.inspector.round.blocked.road"]);
  });

  it("a post without hands, with how many it has and needs", () => {
    const sim = town([road(1, 20, 3), lot(4, 4), watchPost(8, 4)], strict());
    const verdict = watchOver(sim.view, content, slotAt(sim, 4, 4));
    expect(verdict).toMatchObject({ cause: "noHands", staff: 0, need: post?.workers });
    expect(watchCauseLine(verdict).params).toEqual({ staff: 0, need: post?.workers });
    expect(ru.t(watchCauseLine(verdict).key, watchCauseLine(verdict).params)).toContain(`не хватает работников (0 из ${String(post?.workers)})`);
    const notes = roundNotes(roundOf(sim.view, content, slotAt(sim, 8, 4)) as never);
    expect(notes[1]).toEqual({ key: "ui.inspector.round.blocked.hands", params: { walker: { key: "walker.warden.name" }, staff: 0, need: post?.workers }, warn: true });
  });

  it("a road that does not join the post's road", () => {
    const sim = town([road(1, 20, 3), watchPost(2, 4), road(1, 20, 10), lot(4, 11)]);
    expect(watchOver(sim.view, content, slotAt(sim, 4, 11))).toMatchObject({ cause: "apart", steps: -1, budget: BUDGET });
  });

  it("a round that ends short of the building: the distance by road against the steps he takes", () => {
    // The post's road tile is (2,3); the lot at (50,4) is looked after from road tiles 48 to 53 of the same row.
    const sim = town([road(1, 60, 3), watchPost(2, 4), lot(50, 4)]);
    const verdict = watchOver(sim.view, content, slotAt(sim, 50, 4));
    const nearest = 50 - RADIUS - 2;
    expect(nearest).toBeGreaterThan(BUDGET);
    expect(verdict).toMatchObject({ cause: "far", steps: nearest, budget: BUDGET, staff: post?.workers, need: post?.workers });
    expect(watchCauseLine(verdict).params).toEqual({ steps: { key: "book.n.tiles", count: nearest }, budget: { key: "book.n.tiles", count: BUDGET } });
    expect(ru.t(watchCauseLine(verdict).key, watchCauseLine(verdict).params)).toContain(`досюда ${String(nearest)} клеток дороги, а он проходит только ${String(BUDGET)} клетки`);
  });

  it("a round that reaches: the watchman has only not come this way yet", () => {
    const sim = town([road(1, 60, 3), watchPost(2, 4), lot(20, 4)]);
    const verdict = watchOver(sim.view, content, slotAt(sim, 20, 4));
    expect(verdict).toMatchObject({ cause: "seldom", steps: 20 - RADIUS - 2, budget: BUDGET, every: post?.patrol?.intervalDays });
    expect(Object.keys(watchCauseLine(verdict).params).sort()).toEqual(["budget", "days", "steps"]);
  });

  it("of two posts the one that works and reaches decides, not the one without a road", () => {
    const sim = town([road(1, 60, 3), lot(20, 4), watchPost(30, 9), watchPost(24, 4)]);
    expect(watchOver(sim.view, content, slotAt(sim, 20, 4))).toMatchObject({ cause: "seldom", post: slotAt(sim, 24, 4) });
  });

  it("every cause has its sentence for the panel and for the Herald in both languages, with the same numbers", () => {
    for (const cause of ["noPost", "noRoad", "noHands", "apart", "far", "seldom", "seldomSlow"] as const) {
      for (const language of ["ru", "en"] as const) {
        expect(textCatalogues[language][`ui.watch.cause.${cause}`], cause).toBeTypeOf("string");
        // The Herald's advice about several buildings is the same sentence: one cause, said once.
        if (cause !== "noPost") expect(textCatalogues[language][watchAdviceKey(cause)], cause).toBe(textCatalogues[language][`ui.watch.cause.${cause}`]);
        else expect(textCatalogues[language][watchAdviceKey(cause)], cause).toBeTypeOf("string");
      }
    }
  });
});

describe("a patrol building's round in numbers", () => {
  it("counts the road he can stand on, the buildings beside it, and gives the ground as rows", () => {
    const sim = town([road(1, 60, 3), watchPost(2, 4), lot(20, 4), lot(50, 4)]);
    const facts = roundOf(sim.view, content, slotAt(sim, 2, 4));
    // From (2,3) he can walk one tile west and BUDGET tiles east.
    expect(facts).toMatchObject({ watch: true, budget: BUDGET, radius: RADIUS, everyFull: post?.patrol?.intervalDays, every: post?.patrol?.intervalDays, block: "none", roadTiles: BUDGET + 2, inReach: 1, housesInReach: 1 });
    const ground = facts?.ground ?? [];
    // Rows 1 to 5 (the road's row and RADIUS each side), each one run from the map's edge to RADIUS past his last tile.
    expect(ground).toEqual([1, 2, 3, 4, 5].map((y) => ({ x: 0, y, w: 2 + BUDGET + RADIUS + 1, h: 1 })));
    // (His first round has begun in the first tick, so a third line already counts what he passed.)
    expect(roundNotes(facts as never).slice(0, 2)).toEqual([
      { key: "ui.inspector.round.watch", params: { walker: { key: "walker.warden.name" }, days: { key: "guide.span.days", count: post?.patrol?.intervalDays }, steps: { key: "book.n.tiles", count: BUDGET }, radius: { key: "guide.span.tiles", count: RADIUS } } },
      { key: "ui.inspector.round.reach.watch", params: { count: 1, houses: 1 } },
    ]);
  });

  it("after rounds were walked says how many of the buildings in reach he passed", () => {
    const sim = town([road(1, 12, 3), watchPost(2, 4), lot(6, 4)]);
    const days = (post?.patrol?.intervalDays ?? 0) * 3 + 20;
    for (let tick = 0; tick < days * content.calendar.ticksPerDay; tick++) sim.step();
    const facts = roundOf(sim.view, content, slotAt(sim, 2, 4));
    expect(facts?.rounds).toBeGreaterThan(0);
    expect(facts).toMatchObject({ inReach: 1, passed: 1 });
    expect(roundNotes(facts as never).at(-1)).toEqual({ key: "ui.inspector.round.passed", params: { rounds: facts?.rounds, passed: 1, count: 1 } });
  });

  it("a building that sends nobody has no round, and each kind's panel knows its page of the Almanac", () => {
    const sim = town([road(1, 20, 3), lot(4, 4)]);
    expect(roundOf(sim.view, content, slotAt(sim, 4, 4))).toBeNull();
    const topic = (id: string) => bookTopicOf(content.buildings.find((kind) => kind.id === id) as never, content);
    expect(["watch_post", "well", "flood_plot", "granary", "food_stall", "house_lot"].map(topic)).toEqual(["watch", "water", "plots", "food", "food", null]);
  });

  it("every sentence of a round is in both catalogues", () => {
    for (const key of ["watch", "vendor", "blocked.road", "blocked.hands", "blocked.goods", "slow", "reach.watch", "reach.vendor", "reachNone.watch", "reachNone.vendor", "passed"]) {
      expect(textCatalogues.ru[`ui.inspector.round.${key}`], key).toBeTypeOf("string");
      expect(textCatalogues.en[`ui.inspector.round.${key}`], key).toBeTypeOf("string");
    }
  });
});
