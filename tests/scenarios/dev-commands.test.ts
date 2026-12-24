// M1-48: the developer command group. Four commands for testing; any accepted one leaves a
// fact in the state that no command clears, readable from the view, so the shell can mark
// the save (FR-SAVE-16).
import { describe, expect, it } from "vitest";
import type { MissionDef } from "@rc/content";
import { DEV_COMMAND_KINDS, createSim, isDevCommand, loadSim, recordReplay, runReplay } from "../../packages/sim-core/src/index";
import type { Command } from "../../packages/sim-core/src/index";
import { demolishArea, placeBuilding, placeRoad, undoLastPlacement } from "./dsl";
import { TICKS_PER_DAY, TICKS_PER_MONTH, TICKS_PER_YEAR, TOWN, buildingKind, content, foundTown, strictMission, townOf, townSlot, valley } from "./town";

const BARLEY = content.goods.findIndex((good) => good.id === "barley");
const DAYS_PER_YEAR = TICKS_PER_YEAR / TICKS_PER_DAY;
const grant = (amount: number): Command => ({ kind: "devGrantFunds", amount });
const forward = (days: number): Command => ({ kind: "devFastForward", days });

describe("developer commands", () => {
  it("are a named group apart from the player's commands", () => {
    expect([...DEV_COMMAND_KINDS]).toEqual(["devGrantFunds", "devSetNextFlood", "devFillStorage", "devFastForward"]);
    expect([isDevCommand(grant(1)), isDevCommand(forward(1)), isDevCommand(undoLastPlacement()), isDevCommand(placeBuilding("well", 1, 1))]).toEqual([true, true, false, false]);
  });

  it("grant funds: the purse grows, the gift stands on its own ledger line", () => {
    const town = foundTown(strictMission(1500));
    const view = town.view;
    const funds = view.funds;
    expect(view.devCommandsUsed).toBe(false);
    expect(town.order(grant(250))).toEqual([]);
    expect(view.funds).toBe(funds + 250);
    expect(view.ledger().lines.find((line) => line.line === "ledger.gifts")?.thisYear).toBe(250);
    expect(view.ledger().thisYearTotal).toBe(view.funds - view.start.startFunds);
    expect(town.eventsOf("devCommandUsed").map((e) => e.command)).toEqual(["devGrantFunds"]);
    expect(view.devCommandsUsed).toBe(true);
  });

  it("set the next flood: the coming year's flood has the chosen strength, whatever the weights say", () => {
    // Every year of this mission is Fair by its weights.
    for (const [when, label] of [[10, "before the Reading"], [TICKS_PER_YEAR - 5, "after the Reading"]] as const) {
      const town = foundTown(strictMission(1500));
      const view = town.view;
      const ids = view.flood.strengths.map((strength) => strength.id);
      town.run(when);
      expect(town.order({ kind: "devSetNextFlood", strength: "generous" })).toEqual([]);
      expect(ids[view.flood.strength], label).toBe("fair");
      town.run(TICKS_PER_YEAR + 1);
      expect(ids[view.flood.strength], label).toBe("generous");
      // It is used once: the year after is drawn as always.
      town.run(2 * TICKS_PER_YEAR + 1);
      expect(ids[view.flood.strength], label).toBe("fair");
      expect(view.devCommandsUsed).toBe(true);
    }
  });

  it("fill a storage: the granary is full of the good, and the goal that counts it sees it", () => {
    const mission = { ...strictMission(1500), goals: [{ kind: "stock", good: BARLEY, atLeast: 60 }, { kind: "population", atLeast: 9999 }] } as MissionDef;
    const town = foundTown(mission);
    const view = town.view;
    const granary = townSlot(town, TOWN.granary);
    const capacity = buildingKind("granary").storage?.capacity ?? 0;
    expect(view.buildings.stock(granary, BARLEY)).toBe(0);
    // Any tile of the building names it.
    expect(town.order({ kind: "devFillStorage", x: TOWN.granary[0] + 1, y: TOWN.granary[1] + 2, good: "barley" })).toEqual([]);
    expect(view.buildings.stock(granary, BARLEY)).toBe(capacity);
    expect(town.eventsOf("goodsStored").map((e) => [e.id, e.good, e.amount])).toEqual([[view.buildings.idAt(granary), BARLEY, capacity]]);
    town.run(1);
    expect(view.goals()[0]).toMatchObject({ current: capacity, met: true });
    expect(town.sim.debugCheck()).toEqual([]);
    // A full storage takes no more.
    expect(town.order({ kind: "devFillStorage", x: TOWN.granary[0], y: TOWN.granary[1], good: "barley" })).toEqual(["reject.dev.notStorage"]);
  });

  it("fast-forward: the date moves on by whole days, and every tick of them is played", () => {
    const quick = foundTown(strictMission(1500));
    const slow = foundTown(strictMission(1500));
    // Both cities carry the developer mark, so that only the way the time passes differs.
    expect(quick.order(grant(1))).toEqual([]);
    expect(slow.order(grant(1))).toEqual([]);
    expect(quick.order(forward(30))).toEqual([]);
    expect(quick.view.tick).toBe(30 * TICKS_PER_DAY);
    expect(quick.view.date()).toMatchObject({ monthIndex: 1, dayIndex: 6, tickOfDay: 0 });
    slow.run(30 * TICKS_PER_DAY);
    expect(quick.sim.hash()).toBe(slow.sim.hash());
    expect(quick.view.city()).toEqual(slow.view.city());
    // What happened on the way is reported as events of the command.
    const kinds = (town: typeof quick): string[] => town.events.map((e) => e.event.kind).filter((kind) => kind !== "devCommandUsed");
    expect(kinds(quick)).toEqual(kinds(slow));
    expect(quick.eventsOf("residentsChanged").length).toBeGreaterThan(0);
    expect(quick.sim.debugCheck()).toEqual([]);
    // Orders queued behind it are carried out on the day it ends.
    expect(quick.order(forward(2), placeBuilding("well", 18, 10))).toEqual([]);
    expect(quick.view.tick).toBe(32 * TICKS_PER_DAY);
    const well = quick.view.buildings.slotOf(quick.view.grid.layers.occupant[10 * TOWN.width + 18] ?? -1);
    expect(quick.view.buildings.builtDay[well]).toBe(32);
    // A whole year at once is the most.
    expect(quick.order(forward(DAYS_PER_YEAR))).toEqual([]);
    expect(quick.view.tick).toBe((32 + DAYS_PER_YEAR) * TICKS_PER_DAY);
  });

  it("refuses values out of range and unknown names with a reason code, and a refused one leaves no mark", () => {
    const town = foundTown(strictMission(1500));
    const view = town.view;
    const hash = town.sim.hash();
    expect(town.order(grant(0), grant(-5), grant(2 ** 31 - 1))).toEqual(["reject.dev.badValue", "reject.dev.badValue", "reject.dev.badValue"]);
    expect(town.order(forward(0), forward(-1), forward(DAYS_PER_YEAR + 1))).toEqual(["reject.dev.badValue", "reject.dev.badValue", "reject.dev.badValue"]);
    expect(town.order({ kind: "devSetNextFlood", strength: "deluge" })).toEqual(["reject.dev.unknownStrength"]);
    expect(town.order(
      { kind: "devFillStorage", x: TOWN.granary[0], y: TOWN.granary[1], good: "moonstone" },
      { kind: "devFillStorage", x: -1, y: 0, good: "barley" },
      { kind: "devFillStorage", x: 0, y: 0, good: "barley" }, // open ground
      { kind: "devFillStorage", x: TOWN.post[0], y: TOWN.post[1], good: "barley" }, // not a storage
      { kind: "devFillStorage", x: 3, y: TOWN.street, good: "barley" }, // a road
    )).toEqual(["reject.dev.unknownGood", "reject.place.outOfBounds", "reject.dev.notStorage", "reject.dev.notStorage", "reject.dev.notStorage"]);
    for (const bad of [{ kind: "devGrantFunds", amount: 1.5 }, { kind: "devGrantFunds" }, { kind: "devFastForward", days: "3" }, { kind: "devSetNextFlood", strength: 3 }, { kind: "devFillStorage", x: 1, y: 1 }]) {
      expect(town.sim.enqueue(bad as never).reason).toBe("reject.command.malformed");
    }
    expect([view.devCommandsUsed, town.sim.hash(), view.tick, town.eventsOf("devCommandUsed").length]).toEqual([false, hash, 0, 0]);
  });
});

describe("the developer mark", () => {
  it("is set by the first accepted developer command and is never cleared: not by play, by undo, by clearing, by victory or by a save", () => {
    for (const command of [grant(1), forward(1), { kind: "devSetNextFlood", strength: "low" }, { kind: "devFillStorage", x: TOWN.granary[0], y: TOWN.granary[1], good: "barley" }] as Command[]) {
      const mission = { ...strictMission(1500), goals: [{ kind: "funds", atLeast: 1 }] } as MissionDef;
      const town = foundTown(mission);
      const view = town.view;
      expect(view.devCommandsUsed).toBe(false);
      expect(town.sim.serialize().city.devCommandsUsed).toBe(0);
      const clean = town.sim.hash();
      expect(town.order(command)).toEqual([]);
      expect(view.devCommandsUsed, command.kind).toBe(true);
      expect(town.eventsOf("devCommandUsed").map((e) => e.command)).toEqual([command.kind]);
      // The fact is part of the state: such a city never hashes as a clean one.
      if (command.kind === "devSetNextFlood") expect(town.sim.hash()).not.toBe(clean);
      expect(town.order(placeBuilding("well", 18, 10), undoLastPlacement(), demolishArea(0, 0, TOWN.width - 1, TOWN.height - 1))).toEqual([]);
      town.run(view.tick + 2 * TICKS_PER_MONTH);
      expect(view.mission.status).toBe("won");
      expect(town.order({ kind: "continueMission", choice: "stayAndGovern" }, { kind: "continueMission", choice: "moveOn" })).toEqual([]);
      expect(view.devCommandsUsed).toBe(true);
      const doc = town.sim.serialize();
      expect(doc.city.devCommandsUsed).toBe(1);
      const loaded = loadSim(content, doc);
      expect([loaded.view.devCommandsUsed, loaded.hash()]).toEqual([true, town.sim.hash()]);
      loaded.step();
      expect(loaded.view.devCommandsUsed).toBe(true);
      expect(town.fork().fork().view.devCommandsUsed).toBe(true);
    }
  });

  it("a save cannot carry a mark of any other value", () => {
    const town = foundTown(strictMission(1500));
    const doc = town.sim.serialize();
    for (const value of [2, -1, 0.5]) {
      expect(() => loadSim(content, { ...doc, city: { ...doc.city, devCommandsUsed: value } })).toThrow("load.");
    }
  });

  it("a replay that holds developer commands plays back to the same hash, fast-forward included", () => {
    const map = valley(20, 6, TOWN.height);
    const mission = strictMission(1500);
    const sim = createSim(content, map, mission, 23);
    const town = townOf(sim);
    expect(town.order(placeRoad("road_dirt", [0, TOWN.street], [19, TOWN.street]), placeBuilding("granary", TOWN.granary[0], TOWN.granary[1]))).toEqual([]);
    town.run(50);
    expect(town.order(grant(40), { kind: "devFillStorage", x: TOWN.granary[0], y: TOWN.granary[1], good: "barley" })).toEqual([]);
    // A checkpoint is the hash at the start of a tick, before that tick's orders.
    town.run(60);
    const first = { tick: sim.view.tick, hash: sim.hash() };
    town.run(90);
    expect(town.order(forward(3), placeBuilding("watch_post", TOWN.post[0], TOWN.post[1]))).toEqual([]);
    expect(sim.view.tick).toBe(90 + 3 * TICKS_PER_DAY);
    town.run(250);
    const second = { tick: sim.view.tick, hash: sim.hash() };
    town.run(400);
    const replay = recordReplay(sim, [first, second]);
    expect(replay.commands.map((entry) => [entry.tick, entry.command.kind])).toEqual([
      [0, "placeRoad"], [0, "placeBuilding"], [50, "devGrantFunds"], [50, "devFillStorage"], [90, "devFastForward"], [90 + 3 * TICKS_PER_DAY, "placeBuilding"],
    ]);
    const result = runReplay(content, map, mission, JSON.parse(JSON.stringify(replay)) as typeof replay);
    expect(result.problem).toBeNull();
    expect(result.ok).toBe(true);
    expect(result.rejected).toEqual([]);
    expect(result.checkpoints.map((c) => [c.tick, c.actual])).toEqual([[first.tick, first.hash], [second.tick, second.hash]]);
    expect(result.finalHash).toBe(sim.hash());
  });
});
