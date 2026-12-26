// Works lodges, crews and the stages of a monument (PRD 7.8: FR-MONU-01 to 05, 08, 09; decision D_works; rule in sim-core
// systems/works). The town is works-town.ts: a sandbox with a street, so that the crews have their hands.
import { describe, expect, it } from "vitest";
import { TRADES } from "../../packages/content/src/index";
import { WALKER_HAUL, WALKER_WORK, recordReplay, runReplay } from "../../packages/sim-core/src/index";
import { demolishArea, placeBuilding } from "./dsl";
import { AT, LAND, changed, content3, give, good3, lodge, mission3, plain3, run, setWorks, site, slotOf, stair, terms, worksMap, worksTown } from "./works-town";
import { TICKS_PER_YEAR } from "./town";
import type { Town } from "./town";

const kind = content3.buildings.find((building) => building.id === "marker_stair");
const stages = kind?.monument?.stages ?? [];
const [earth, , finish] = stages as [(typeof stages)[number], (typeof stages)[number], (typeof stages)[number]];
const blockYard = placeBuilding("block_yard", AT.blockYard[0], AT.blockYard[1]);
const walkersIn = (town: Town, task: number): number => {
  const { walkers } = town.view;
  let count = 0;
  for (let w = 0; w < walkers.slots; w++) if (walkers.alive[w] === 1 && walkers.state[w] === task) count++;
  return count;
};
/** A stair whose running stage is the given one, with nothing done on it. */
const atStage = (town: Town, stage: number): Town => setWorks(town, AT.stair, "stage", stage);

describe("the data", () => {
  it("gives the stair three stages of the three trades, and one lodge the hands of three crews", () => {
    expect(stages.map((stage) => stage.trade)).toEqual([...TRADES]);
    expect(content3.buildings.find((building) => building.role === "lodge")?.workers).toBe(3 * (content3.works?.crewSize ?? 0));
    expect(earth.materials).toEqual([{ good: good3("bricks"), units: 30 }]);
  });

  it("lets a monument neither burn nor wear: a site that fell in would take years of work with it", () => {
    const index = content3.buildings.findIndex((building) => building.id === "marker_stair");
    expect(kind?.fireRisePerMonth).toBe(0);
    expect(content3.townRisk?.wear.risePerMonth[index]).toBe(0);
    expect(content3.townRisk?.wear.risePerMonth[content3.buildings.findIndex((building) => building.id === "works_lodge")]).toBeGreaterThan(0);
  });
});

describe("the site (FR-MONU-01, 08)", () => {
  it("stands on level ground by the river, once in a town, and costs nothing by itself", () => {
    const town = worksTown([]);
    expect(town.order(placeBuilding("marker_stair", 20, 9))).toEqual(["reject.site.bank"]);
    expect(town.order(placeBuilding("marker_stair", LAND - 2, 9))).toEqual(["reject.site.uneven"]);
    expect(town.order(stair)).toEqual([]);
    expect(town.order(placeBuilding("marker_stair", AT.stair[0], 2))).toEqual(["reject.site.second"]);
    expect(kind?.cost).toBe(0);
  });

  it("shows what every stage takes from the first day", () => {
    const answer = site(worksTown([stair]));
    expect(answer).toMatchObject({ stage: 0, complete: false, paused: false, hold: "noMaterial", waitsFor: good3("bricks"), daysLeft: -1 });
    expect(answer.stages.map(({ trade, labour, percent }) => [trade, labour, percent])).toEqual(stages.map(({ trade, labour }) => [trade, labour, 0]));
    expect(answer.stages[1]?.materials).toEqual([{ good: good3("chalk_block"), needed: 24, held: 0, underWay: 0 }]);
  });

  it("goes at the pace of the slower of material and labour, and names it", () => {
    const whole = setWorks(give(worksTown([stair, lodge]), AT.stair, "bricks", 30), AT.stair, "labour", 60);
    expect(site(whole).stages[0]).toMatchObject({ percent: 50, labourDone: 60 });
    expect(site(whole)).toMatchObject({ behind: "labour" });
    // Of 120 shifts, 15 of 30 bricks are work for 60.
    const half = setWorks(give(worksTown([stair, lodge]), AT.stair, "bricks", 15), AT.stair, "labour", 60);
    run(half, 20);
    expect(site(half)).toMatchObject({ behind: "material", hold: "noMaterial" });
    expect(site(half).stages[0]).toMatchObject({ percent: 50, labourDone: 60 });
  });

  it("paused for a year it keeps all it has, and its lodge needs nobody", () => {
    const town = setWorks(give(worksTown([stair, lodge]), AT.stair, "bricks", 20), AT.stair, "labour", 17);
    expect(town.order({ kind: "pauseSite", x: AT.stair[0], y: AT.stair[1], paused: true })).toEqual([]);
    run(town, 240);
    expect(site(town)).toMatchObject({ paused: true, hold: "paused" });
    expect(site(town).stages[0]).toMatchObject({ labourDone: 17, materials: [{ held: 20 }] });
    expect(town.view.buildings.workersNeeded(slotOf(town, AT.lodge))).toBe(0);
    expect(town.order({ kind: "pauseSite", x: AT.stair[0], y: AT.stair[1], paused: false })).toEqual([]);
    run(town, 24);
    expect(site(town).stages[0]?.labourDone).toBeGreaterThan(17);
  });

  it("says why nothing goes on, one cause at a time", () => {
    const bricks = (town: Town): Town => give(town, AT.stair, "bricks", 30);
    expect(site(bricks(worksTown([stair]))).hold).toBe("noLodge");
    const lifting = (orders: Parameters<typeof worksTown>[0]): Town => { const town = atStage(worksTown([stair, lodge, ...orders]), 1); run(town, 8); return town; };
    expect(site(lifting([]))).toMatchObject({ hold: "noYard", waitsFor: good3("chalk_block") });
    expect(site(lifting([blockYard]))).toMatchObject({ hold: "noBlock", waitsFor: good3("chalk_block") });
    const named = bricks(worksTown([stair, lodge]));
    expect(named.order({ kind: "setLodge", x: AT.lodge[0], y: AT.lodge[1], trades: ["lift", "lift", "finish"], fieldsFirst: true })).toEqual([]);
    run(named, 3);
    expect(site(named).hold).toBe("otherTrade");
  });
});

describe("crews (FR-MONU-02 to 05)", () => {
  it("walk to the site, work in shifts, and end the stage with the material used up", () => {
    const town = give(worksTown([stair, lodge]), AT.stair, "bricks", 30);
    run(town, 2);
    expect(town.view.works.lodge(slotOf(town, AT.lodge))?.crews.map(({ trade, learning, out }) => [trade, learning, out])).toEqual(new Array(3).fill(["earth", 0, true]));
    run(town, 5);
    expect(walkersIn(town, WALKER_WORK)).toBe(3);
    // 120 shifts of three days and one of rest for three crews: 160 days, and the way there.
    run(town, 150);
    expect(site(town).stage).toBe(0);
    run(town, 15);
    expect(town.eventsOf("monumentStageDone")).toMatchObject([{ stage: 0, complete: false, first: true }]);
    expect(site(town)).toMatchObject({ stage: 1 });
    expect(town.view.buildings.stock(slotOf(town, AT.stair), good3("bricks"))).toBe(0);
  });

  it("learn another trade in the lodge for the days the data says; the first costs nothing", () => {
    const town = give(worksTown([stair, lodge]), AT.stair, "bricks", 30);
    run(town, 1);
    const next = atStage(town, 2);
    run(next, 6);
    const crews = next.view.works.lodge(slotOf(next, AT.lodge))?.crews ?? [];
    expect(crews.every((crew) => crew.trade === "finish" || crew.out)).toBe(true);
    expect(Math.max(...crews.map((crew) => crew.learning))).toBeGreaterThan(0);
    expect(Math.max(...crews.map((crew) => crew.learning))).toBeLessThanOrEqual(content3.works?.retrainDays ?? 0);
    run(next, 20);
    expect(site(next).stages[2]?.labourDone).toBeGreaterThan(0);
  });

  it("carry the blocks themselves, one a sledge, from the block yard, and a cart never does", () => {
    const town = give(atStage(worksTown([stair, lodge, blockYard]), 1), AT.blockYard, "chalk_block", 24);
    let most = 0;
    let hauled = 0;
    for (let day = 0; day < 60; day++) {
      run(town, 1);
      const { walkers } = town.view;
      for (let w = 0; w < walkers.slots; w++) if (walkers.alive[w] === 1 && walkers.goodOf(w) === good3("chalk_block")) {
        expect(walkers.state[w]).toBe(WALKER_HAUL);
        most = Math.max(most, walkers.amount[w] as number);
        hauled++;
      }
    }
    expect([most, hauled > 0]).toEqual([1, true]);
    // 24 hauls of 16 tiles, half as fast on the way back, and 80 shifts for three crews; the wet months lie between.
    run(town, 260);
    expect(town.eventsOf("monumentStageDone")).toMatchObject([{ stage: 1, complete: false }]);
  });

  it("come from every lodge: two do the work in half the time", () => {
    const daysOf = (orders: Parameters<typeof worksTown>[0]): number => {
      const town = give(worksTown([stair, ...orders]), AT.stair, "bricks", 30);
      for (let day = 0; day < 240; day++) { run(town, 1); if (site(town).stage > 0) return day; }
      return 240;
    };
    const [one, two] = [daysOf([lodge]), daysOf([lodge, placeBuilding("works_lodge", AT.secondLodge[0], AT.secondLodge[1])])];
    expect(two / one).toBeGreaterThan(0.45);
    expect(two / one).toBeLessThan(0.6);
  });
});

describe("a complete monument (FR-MONU-09)", () => {
  const nearly = (): Town => setWorks(give(atStage(worksTown([stair, lodge]), 2), AT.stair, "bricks", 30), AT.stair, "labour", finish.labour - 1);
  const done = nearly();
  run(done, 20);

  it("lifts the ground around it, helps the Reading, and holds its lodge no longer", () => {
    expect(done.eventsOf("monumentStageDone")).toMatchObject([{ stage: 2, complete: true }]);
    expect(site(done)).toMatchObject({ stage: 3, complete: true, hold: null, behind: null });
    const tile = (AT.stair[1] - 3) * done.view.grid.width + AT.stair[0];
    const before = nearly();
    expect((done.view.grid.layers.desirability[tile] as number) - (before.view.grid.layers.desirability[tile] as number)).toBeGreaterThan(0);
    expect(done.view.flood.accuracyPercent - before.view.flood.accuracyPercent).toBe(kind?.monument?.readingBonus);
    run(done, 2);
    expect(done.view.buildings.workersNeeded(slotOf(done, AT.lodge))).toBe(0);
  });

  it("ties First Stone and Standing Work, and the goal of the mission", () => {
    const strandOf = (town: Town) => town.view.mission.strands().find((strand) => plain3.strands?.strands[strand.strand]?.id === "memory");
    const town = setWorks(give(atStage(worksTown([stair, lodge], { goals: mission3.goals }), 2), AT.stair, "bricks", 30), AT.stair, "labour", finish.labour - 1);
    run(town, 20);
    expect(town.view.goals().find((goal) => goal.kind === "monument")).toMatchObject({ met: true, current: 1, target: 1 });
    run(town, 72);
    const memory = strandOf(town);
    const names = memory?.knots.filter((knot) => knot.tied).map((knot) => plain3.strands?.knots[knot.knot]?.id);
    // Two of the three knots the goal asks for: the third is Heard, which no stair ties.
    expect(names).toEqual(["first_stone", "standing_work"]);
    expect(memory?.knots.find((knot) => plain3.strands?.knots[knot.knot]?.id === "heard")).toMatchObject({ tied: false });
    expect(town.view.mission.status).toBe("playing");
  });

  it("goes only when the command names it", () => {
    const [x, y] = AT.stair;
    const town = done.fork();
    expect(town.view.canDemolish(x, y, x, y).monument).toBe(slotOf(town, AT.stair));
    expect(town.order(demolishArea(x, y, x, y))).toEqual(["reject.demolish.monument"]);
    expect(town.order({ ...demolishArea(x, y, x, y), monument: true } as Parameters<Town["order"]>[0])).toEqual([]);
    expect(town.view.flood.accuracyPercent).toBe(nearly().view.flood.accuracyPercent);
    // An unfinished one is cleared like any site.
    expect(worksTown([stair]).order(demolishArea(x, y, x, y))).toEqual([]);
  });

  it("First Stone alone holds for three years after a stage, and then slips", () => {
    const early = changed(worksTown([stair]), ({ systems: { works } }) => { for (const name of ["firstStageDay", "lastStageDay"]) works.numbers[works.names.indexOf(name)] = 3 * 24 + 1; });
    const knot = plain3.strands?.knots.findIndex(({ id }) => id === "first_stone") ?? -1;
    const stands = (): unknown => early.view.mission.strands().flatMap((strand) => strand.knots).find((one) => one.knot === knot);
    expect(stands()).toMatchObject({ holds: true, value: 1, bound: 1 });
    early.run(early.view.tick + 3 * TICKS_PER_YEAR + 40);
    expect(stands()).toMatchObject({ holds: false, hold: "oldStage" });
  }, 60_000);
});

describe("saves and replays", () => {
  it("a town in the middle of a shift goes on as if it had not been saved", () => {
    const town = give(atStage(worksTown([stair, lodge, blockYard]), 1), AT.blockYard, "chalk_block", 24);
    run(town, 33);
    const copy = town.fork();
    expect(copy.sim.hash()).toBe(town.sim.hash());
    for (const one of [town, copy]) run(one, 100);
    expect(copy.sim.hash()).toBe(town.sim.hash());
  });

  it("a replay of the same orders is the same town", () => {
    const town = worksTown([stair, lodge]);
    town.order({ kind: "setLodge", x: AT.lodge[0], y: AT.lodge[1], trades: ["earth", "lift", "finish"], fieldsFirst: false });
    run(town, 30);
    expect(town.view.works.lodge(slotOf(town, AT.lodge))).toMatchObject({ tradesNamed: true, fieldsFirst: false });
    const replay = recordReplay(town.sim, [{ tick: town.view.tick, hash: town.sim.hash() }]);
    expect(runReplay(plain3, worksMap(), terms({ startFunds: undefined }), replay)).toMatchObject({ ok: true });
  });
});
