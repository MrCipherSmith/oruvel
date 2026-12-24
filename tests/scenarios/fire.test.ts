// M1-21: fire and the warden (PRD 7.11; FR-RISK-01, 02, 03, 05). Fixed seeds throughout: a
// fire starts by a chance drawn from the seeded `events` stream, so the same seed burns the
// same houses on the same ticks.
//
// The street: a valley 26 x 10 with a dirt path along row 5. Four house lots stand wall to
// wall north of it (north-west corners at x = 12, 14, 16, 18, y = 3; slots 0 to 3), a well
// touches the first of them from the north and a flood plot touches the last from the east.
// No watch post, unless a scenario adds one.
//
// Families come in the first days, so the first house gathers risk from the second monthly
// check on. The well's reach ends before the last lot: families settle there and leave again.
import { describe, expect, it } from "vitest";
import { RUIN_NONE, RUIN_REBUILT, RUIN_RUBBLE, WALKER_LEAVE, createSim, loadSim } from "../../packages/sim-core/src/index";
import type { SimEvent } from "../../packages/sim-core/src/index";
import { buildingAt, countRoads, demolishArea, placeBuilding, placeLots, placePlot, placeRoad, slotAt } from "./dsl";
import type { Town } from "./town";
import { TICKS_PER_DAY, TICKS_PER_MONTH, buildingKind, content, sandboxMission, townOf, valley } from "./town";

const risk = content.risk;
const HOUSE_RISE = buildingKind("house_lot").fireRisePerMonth;
const HOUSES = [12, 14, 16, 18] as const;
/** Monthly checks until a house shows the mark, and until it stands at the cap. */
const CHECKS_TO_MARK = Math.ceil(risk.markerAt / HOUSE_RISE);
const CHECKS_TO_CAP = Math.ceil(risk.eventAt / HOUSE_RISE);
/** The tick of the monthly check of slot 0 that brings its house to the cap: the first tick a fire can start. Its first check (tick 0) found the lot empty. */
const FIRST_FIRE_TICK = CHECKS_TO_CAP * TICKS_PER_MONTH;

function street(seed: number, ...more: ReturnType<typeof placeBuilding>[]): Town {
  const town = townOf(createSim(content, valley(20, 6, 10), sandboxMission("fair"), seed));
  expect(town.order(
    placeRoad("road_dirt", [0, 5], [19, 5]),
    placeLots("house_lot", 12, 3, 19, 4),
    placeBuilding("well", 12, 2),
    placePlot("flood_plot", 20, 2, 23, 5),
    ...more,
  )).toEqual([]);
  return town;
}

type Fire = Extract<SimEvent, { kind: "fireStarted" }> & { tick: number };
type Burnt = Extract<SimEvent, { kind: "buildingBurnt" }> & { tick: number };

function kindId(index: number): string {
  return content.buildings[index]?.id ?? "?";
}

describe("fire risk", () => {
  it("the data gives the numbers: a rate per kind, the mark, the cap, the chance, the burning and the spread", () => {
    expect(risk).toMatchObject({ markerAt: 60, eventAt: 100, eventChancePercentPerMonth: 8, fireBurnDays: 5, fireSpreadPercentPerDay: 10, fireSpreadAboveRisk: 60, rebuildCostPercent: 50 });
    expect(content.services[risk.fireService]?.id).toBe("fire_watch");
    expect(HOUSE_RISE).toBe(4);
    expect([buildingKind("well").fireRisePerMonth, buildingKind("flood_plot").fireRisePerMonth]).toEqual([0, 0]);
  });

  it("rises once a month by the kind's rate and shows the mark from the data's threshold on", () => {
    const town = street(1);
    const b = town.view.buildings;
    expect(Array.from(b.fireRisk as ArrayLike<number>).slice(0, 6)).toEqual([0, 0, 0, 0, 0, 0]);
    // Each building has its check on its own tick of the month (its slot). The first finds four empty lots.
    town.run(4);
    expect(Array.from(b.fireRisk as ArrayLike<number>).slice(0, 4)).toEqual([0, 0, 0, 0]);
    // By the second month people live in the first two houses.
    town.run(TICKS_PER_MONTH);
    expect(HOUSES.map((_, slot) => (b.residents[slot] ?? 0) > 0)).toEqual([true, true, false, false]);
    town.run(TICKS_PER_MONTH + 1);
    expect(Array.from(b.fireRisk as ArrayLike<number>).slice(0, 4)).toEqual([HOUSE_RISE, 0, 0, 0]);
    town.run(TICKS_PER_MONTH + 4);
    expect(Array.from(b.fireRisk as ArrayLike<number>).slice(0, 4)).toEqual([HOUSE_RISE, HOUSE_RISE, 0, 0]);
    town.run(CHECKS_TO_MARK * TICKS_PER_MONTH);
    expect(b.fireRisk[0]).toBe((CHECKS_TO_MARK - 1) * HOUSE_RISE);
    expect(b.fireMarked(0)).toBe(false);
    expect(town.eventsOf("fireRiskMarked")).toEqual([]);
    // The check that reaches the threshold reports the building, once.
    town.run(CHECKS_TO_MARK * TICKS_PER_MONTH + 4);
    expect(b.fireRisk[0]).toBe(risk.markerAt);
    expect(HOUSES.map((_, slot) => b.fireMarked(slot))).toEqual([true, true, false, false]);
    town.run(FIRST_FIRE_TICK - 1);
    const marks = town.eventsOf("fireRiskMarked").filter((e) => e.id < 2);
    expect(marks.map((e) => [e.tick, e.id, kindId(e.building), e.x, e.y])).toEqual(
      HOUSES.slice(0, 2).map((x, slot) => [CHECKS_TO_MARK * TICKS_PER_MONTH + slot, slot, "house_lot", x, 3]),
    );
    // Below the cap nothing ever catches fire, whatever the dice say.
    expect(town.eventsOf("fireStarted")).toEqual([]);
    expect(b.fireRisk[0]).toBe(risk.eventAt - HOUSE_RISE);
  });

  it("a kind with rate 0, a plot and a road never gather risk and never burn (FR-RISK-05)", () => {
    // Seed 4: with a fire starting 8 times in 100 at the cap, the three watered houses of this seed burn within 45 months.
    const town = street(4);
    const roads = countRoads(town.view);
    const well = slotAt(town.view, 12, 2);
    const plot = slotAt(town.view, 20, 2);
    const roadLayer = town.view.grid.layers.road;
    town.run(TICKS_PER_MONTH * 45);
    // Every house with a lasting family burnt down in this time, the well and the plot beside them did not.
    expect(town.eventsOf("buildingBurnt").length).toBe(3);
    expect([town.view.buildings.fireRisk[well], town.view.buildings.burnDays[well], town.view.buildings.ruin[well]]).toEqual([0, 0, RUIN_NONE]);
    expect([town.view.buildings.fireRisk[plot], town.view.buildings.burnDays[plot], town.view.buildings.ruin[plot]]).toEqual([0, 0, RUIN_NONE]);
    expect([buildingAt(town.view, content, 12, 2), buildingAt(town.view, content, 20, 2)]).toEqual(["well", "flood_plot"]);
    for (const kind of ["fireRiskMarked", "fireStarted", "buildingBurnt"] as const) {
      for (const event of town.eventsOf(kind)) {
        expect(kindId(event.building)).toBe("house_lot");
        // No fire is ever reported on a road tile, and the road is as it was laid.
        expect(roadLayer[event.y * town.view.grid.width + event.x]).toBe(0);
      }
    }
    expect(countRoads(town.view)).toBe(roads);
  });
});

describe("fire", () => {
  it("starts only at the cap, on a building's monthly check, and the same seed burns the same houses", () => {
    const fires = (seed: number): Fire[] => {
      const town = street(seed);
      town.run(TICKS_PER_MONTH * 45);
      return town.eventsOf("fireStarted");
    };
    const first = fires(1);
    expect(first.map((e) => [e.tick, e.id, e.spreadFrom])).toEqual([[FIRST_FIRE_TICK, 0, -1], [35521, 1, -1]]);
    expect(fires(1)).toEqual(first);
    expect(fires(7).map((e) => [e.tick, e.id, e.spreadFrom])).toEqual([[24961, 1, -1], [25040, 2, 1], [25040, 0, 1]]);
    for (const seed of [1, 2, 3, 4, 5, 6, 7]) {
      for (const fire of fires(seed)) {
        expect(fire.tick).toBeGreaterThanOrEqual(FIRST_FIRE_TICK);
        const slot = fire.id & 0xffff;
        // A fire of its own starts on the building's monthly check; a spread one on the first tick of a day.
        if (fire.spreadFrom < 0) expect(fire.tick % TICKS_PER_MONTH).toBe(slot);
        else expect(fire.tick % TICKS_PER_DAY).toBe(0);
      }
    }
  });

  it("burns for the data's days, then leaves rubble that keeps the kind and the footprint", () => {
    const town = street(1);
    const view = town.view;
    town.run(FIRST_FIRE_TICK);
    expect(view.buildings.residents[0]).toBe(5);
    expect(view.buildings.burnDays[0]).toBe(0);
    town.run(FIRST_FIRE_TICK + 1);
    expect(view.buildings.burnDays[0]).toBe(risk.fireBurnDays);
    expect(view.buildings.report(0)).toBe("report.fire.burning");
    // One day shorter with each day change.
    for (let day = 1; day < risk.fireBurnDays; day++) {
      town.run(FIRST_FIRE_TICK + day * TICKS_PER_DAY + 1);
      expect(view.buildings.burnDays[0]).toBe(risk.fireBurnDays - day);
      expect(view.buildings.ruin[0]).toBe(RUIN_NONE);
    }
    const burnTick = FIRST_FIRE_TICK + risk.fireBurnDays * TICKS_PER_DAY;
    town.run(burnTick);
    expect(town.eventsOf("buildingBurnt")).toEqual([]);
    const oldId = view.buildings.idAt(0);
    const walkersBefore = view.walkers.count;
    town.run(burnTick + 1);
    const burnt = town.eventsOf("buildingBurnt");
    expect(burnt.length).toBe(1);
    const event = burnt[0] as Burnt;
    expect([event.tick, event.previous, kindId(event.building), event.x, event.y]).toEqual([burnTick, oldId, "house_lot", 12, 3]);
    expect(event.id).not.toBe(oldId);
    // The old building is reported gone and the rubble added, just before the fire's own event.
    const atBurn = town.events.filter((e) => e.tick === burnTick).map((e) => e.event);
    const removed = atBurn.findIndex((e) => e.kind === "buildingRemoved" && e.id === oldId);
    const added = atBurn.findIndex((e) => e.kind === "buildingAdded" && e.id === event.id);
    expect(removed).toBeGreaterThanOrEqual(0);
    expect(added).toBeGreaterThan(removed);
    expect(atBurn.findIndex((e) => e.kind === "buildingBurnt")).toBe(added + 1);
    // Rubble: the same kind on the same four tiles, under the new id.
    const rubble = view.buildings.slotOf(event.id);
    expect(view.buildings.slotOf(oldId)).toBe(-1);
    expect([view.buildings.ruin[rubble], kindId(view.buildings.kind[rubble] ?? -1), view.buildings.x[rubble], view.buildings.y[rubble], view.buildings.w[rubble], view.buildings.h[rubble]])
      .toEqual([RUIN_RUBBLE, "house_lot", 12, 3, 2, 2]);
    for (const [x, y] of [[12, 3], [13, 3], [12, 4], [13, 4]] as const) expect(view.grid.layers.occupant[y * view.grid.width + x]).toBe(event.id);
    expect([view.buildings.fireRisk[rubble], view.buildings.burnDays[rubble]]).toEqual([0, 0]);
    // The people left on foot; what the house held is lost.
    const left = town.eventsOf("residentsChanged").filter((e) => e.tick === burnTick && e.id === oldId);
    expect(left.map((e) => [e.residents, e.change])).toEqual([[0, -5]]);
    expect(view.walkers.count).toBe(walkersBefore + 1);
    const family = Array.from(view.walkers.state as ArrayLike<number>).findIndex((state, slot) => view.walkers.alive[slot] === 1 && state === WALKER_LEAVE);
    expect(view.walkers.amount[family]).toBe(5);
    expect([view.buildings.residents[rubble], view.buildings.stockTotal(rubble)]).toEqual([0, 0]);
    expect(town.sim.debugCheck()).toEqual([]);
  });

  it("rubble houses nobody, works for nobody, pays nothing back, and does not burn again", () => {
    const town = street(1);
    const view = town.view;
    town.run(FIRST_FIRE_TICK + risk.fireBurnDays * TICKS_PER_DAY);
    const before = view.city();
    town.run(FIRST_FIRE_TICK + risk.fireBurnDays * TICKS_PER_DAY + 1);
    const rubble = slotAt(view, 12, 3);
    expect(view.buildings.ruin[rubble]).toBe(RUIN_RUBBLE);
    expect(view.buildings.report(rubble)).toBe("report.fire.rubble");
    expect([view.buildings.hasRoadAccess(rubble), view.buildings.workersNeeded(rubble), view.buildings.refund(rubble)]).toEqual([false, 0, 0]);
    expect(view.city().capacity).toBe(before.capacity - (content.housing.tiers[0]?.capacity ?? 0));
    expect(view.house(rubble)?.residents).toBe(0);
    // Years on, nobody has moved in and its risk has not moved.
    town.run(TICKS_PER_MONTH * 45);
    expect([view.buildings.ruin[rubble], view.buildings.residents[rubble], view.buildings.arriving[rubble], view.buildings.fireRisk[rubble]]).toEqual([RUIN_RUBBLE, 0, 0, 0]);
    expect(town.eventsOf("fireStarted").filter((e) => e.id === view.buildings.idAt(rubble))).toEqual([]);
    // Clearing rubble is allowed and pays nothing.
    expect(view.canDemolish(12, 3, 13, 4)).toMatchObject({ reason: null, buildings: 1, refund: 0 });
    const funds = view.funds;
    expect(town.order(demolishArea(12, 3, 13, 4))).toEqual([]);
    expect(buildingAt(view, content, 12, 3)).toBeNull();
    expect(view.funds).toBe(funds);
  });

  it("spreads only to a touching building whose own risk is above the data's threshold", () => {
    // A fire leaps 10 times in 100 a day, so not every seed sees one leap: all seeds together must.
    let spreads = 0;
    for (const seed of [1, 2, 3, 4, 5, 6, 7]) {
      const town = street(seed);
      const view = town.view;
      // A lot placed late touches the first house from the west: its risk stays far below the threshold.
      town.run(22000);
      expect(town.order(placeLots("house_lot", 10, 3, 11, 4))).toEqual([]);
      const late = slotAt(view, 10, 3);
      const lateId = view.buildings.idAt(late);
      while (view.tick < TICKS_PER_MONTH * 38) {
        const riskBefore = Array.from(view.buildings.fireRisk as ArrayLike<number>);
        const burningBefore = Array.from(view.buildings.burnDays as ArrayLike<number>);
        const xBefore = Array.from(view.buildings.x as ArrayLike<number>);
        const tick = view.tick;
        for (const event of town.sim.step().events) {
          if (event.kind !== "fireStarted" || event.spreadFrom < 0) continue;
          spreads++;
          // The low half of an id is its slot (the source may burn down in this same step).
          const from = event.spreadFrom & 0xffff;
          const to = event.id & 0xffff;
          expect(tick % TICKS_PER_DAY).toBe(0);
          expect(burningBefore[from]).toBeGreaterThan(0);
          expect(riskBefore[to]).toBeGreaterThan(risk.fireSpreadAboveRisk);
          // Wall to wall: the two lots lie side by side in the row.
          expect(Math.abs((xBefore[from] ?? 0) - (xBefore[to] ?? 0))).toBe(2);
        }
      }
      // The late lot stood beside a burning house for days and never caught fire.
      expect(view.buildings.slotOf(lateId)).toBe(late);
      expect([view.buildings.ruin[late], view.buildings.burnDays[late]]).toEqual([RUIN_NONE, 0]);
      expect(view.buildings.fireRisk[late]).toBeLessThanOrEqual(risk.fireSpreadAboveRisk);
    }
    expect(spreads).toBeGreaterThan(0);
  });

  it("does not spread across a gap: buildings that do not touch catch no fire from each other", () => {
    for (const seed of [1, 6, 7]) {
      const town = townOf(createSim(content, valley(20, 6, 10), sandboxMission("fair"), seed));
      // Four lots with a free column between each two, and wells that keep people in them.
      expect(town.order(
        placeRoad("road_dirt", [0, 5], [19, 5]),
        placeLots("house_lot", 2, 3, 3, 4), placeLots("house_lot", 5, 3, 6, 4), placeLots("house_lot", 8, 3, 9, 4), placeLots("house_lot", 11, 3, 12, 4),
        placeBuilding("well", 4, 2), placeBuilding("well", 10, 2),
      )).toEqual([]);
      town.run(TICKS_PER_MONTH * 45);
      const fires = town.eventsOf("fireStarted");
      expect(fires.length).toBeGreaterThan(0);
      expect(fires.filter((e) => e.spreadFrom >= 0)).toEqual([]);
    }
  });

  it("is state: a save taken while a house burns plays on exactly as the city does", () => {
    const town = street(7);
    town.run(25100); // three houses burn, two of them caught it from the one between them
    expect(Array.from(town.view.buildings.burnDays as ArrayLike<number>).slice(0, 4).filter((days) => days > 0).length).toBe(3);
    const loaded = loadSim(content, town.sim.serialize());
    expect(loaded.hash()).toBe(town.sim.hash());
    for (let i = 0; i < 2000; i++) {
      town.sim.step();
      loaded.step();
      if (i % 100 === 0) expect(loaded.hash()).toBe(town.sim.hash());
    }
    expect(loaded.hash()).toBe(town.sim.hash());
    // All three burnt down; the empty lot at the end of the row stood wall to wall with the fire and took none.
    expect(Array.from(loaded.view.buildings.ruin as ArrayLike<number>).slice(0, 4)).toEqual([RUIN_RUBBLE, RUIN_RUBBLE, RUIN_RUBBLE, RUIN_NONE]);
  });
});

describe("a lot nobody lives in (D_empty_lots_do_not_burn)", () => {
  /** The street as a save, with some columns of its buildings changed. */
  function edited(town: Town, change: (columns: Record<"fireRisk" | "burnDays" | "residents", { [slot: number]: number }>) => void): Town {
    const doc = structuredClone(town.sim.serialize());
    change(doc.buildings.columns as never);
    return townOf(loadSim(content, doc));
  }

  it("gathers no risk, shows no mark and never burns, however long it lies there", () => {
    // The road is taken up again: nobody can come.
    const town = townOf(createSim(content, valley(20, 6, 10), sandboxMission("fair"), 4));
    expect(town.order(placeRoad("road_dirt", [0, 5], [19, 5]), placeLots("house_lot", 12, 3, 19, 4), demolishArea(0, 5, 19, 5))).toEqual([]);
    for (let month = 1; month <= 45; month++) {
      town.run(month * TICKS_PER_MONTH);
      for (let slot = 0; slot < 4; slot++) expect([town.view.buildings.fireRisk[slot], town.view.buildings.fireMarked(slot), town.view.buildings.canCatchFire(slot)]).toEqual([0, false, false]);
    }
    expect(town.eventsOf("fireRiskMarked")).toEqual([]);
    expect(town.eventsOf("fireStarted")).toEqual([]);
  });

  it("loses its risk with the last of the family, and the next family starts from nothing", () => {
    const town = street(1);
    const b = town.view.buildings;
    const last = 3;
    const moves = (): readonly { tick: number; change: number }[] => town.eventsOf("residentsChanged").filter((e) => (e.id & 0xffff) === last);
    while (!moves().some((e) => e.change < 0)) {
      if ((b.residents[last] ?? 0) === 0) expect(b.fireRisk[last]).toBe(0);
      town.run(town.view.tick + 1);
    }
    // They lived there over a monthly check or more, and the risk went on the tick they left.
    expect(b.residents[last]).toBe(0);
    expect(b.fireRisk[last]).toBe(0);
    while ((b.residents[last] ?? 0) === 0) town.run(town.view.tick + 1);
    expect(b.fireRisk[last]).toBe(0);
    town.run(town.view.tick + TICKS_PER_MONTH);
    expect(b.fireRisk[last]).toBe(HOUSE_RISE);
  });

  it("takes no fire from a burning neighbour, even one an older save left with risk on it", () => {
    let days = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const start = street(seed);
      start.run(TICKS_PER_MONTH + 10);
      expect(start.view.buildings.residents[2]).toBe(0);
      const town = edited(start, (columns) => {
        columns.fireRisk[2] = risk.eventAt;
        columns.burnDays[1] = risk.fireBurnDays;
      });
      for (let day = 0; day < risk.fireBurnDays; day++, days++) {
        town.run(town.view.tick + TICKS_PER_DAY);
        expect(town.view.buildings.burnDays[2]).toBe(0);
      }
    }
    expect(days).toBe(12 * risk.fireBurnDays);
  });

  it("of an older save is right after its next monthly check", () => {
    const start = street(1);
    start.run(TICKS_PER_MONTH + 10);
    const town = edited(start, (columns) => { columns.fireRisk[2] = risk.eventAt; });
    expect(town.view.buildings.canCatchFire(2)).toBe(false);
    town.run(2 * TICKS_PER_MONTH + 3);
    expect([town.view.buildings.fireRisk[2], town.view.buildings.fireMarked(2)]).toEqual([0, false]);
    expect(town.eventsOf("fireRiskMarked")).toEqual([]);
  });

  it("burns on when its family leaves a house already on fire", () => {
    const start = street(1);
    start.run(TICKS_PER_MONTH + 10);
    const town = edited(start, (columns) => {
      columns.burnDays[1] = risk.fireBurnDays;
      columns.residents[1] = 0;
    });
    town.run(town.view.tick + risk.fireBurnDays * TICKS_PER_DAY);
    expect(town.eventsOf("buildingBurnt").map((e) => [e.x, e.y])).toEqual([[HOUSES[1], 3]]);
  });
});

describe("the warden", () => {
  it("resets the risk of every building it passes: a watched street never shows a mark and never burns", () => {
    const town = street(1, placeBuilding("watch_post", 6, 4));
    const view = town.view;
    let highest = 0;
    while (view.tick < TICKS_PER_MONTH * 45) {
      town.run(view.tick + TICKS_PER_DAY);
      for (let slot = 0; slot < view.buildings.slots; slot++) highest = Math.max(highest, view.buildings.fireRisk[slot] ?? 0);
    }
    expect(highest).toBeGreaterThan(0);
    expect(highest).toBeLessThan(risk.markerAt);
    expect(town.eventsOf("fireRiskMarked")).toEqual([]);
    expect(town.eventsOf("fireStarted")).toEqual([]);
    expect(town.eventsOf("buildingBurnt")).toEqual([]);
    expect(view.city().population).toBeGreaterThanOrEqual(15);
  });

  it("puts a fire out when it reaches the house in time, and the house stands", () => {
    const town = street(1);
    const view = town.view;
    town.run(FIRST_FIRE_TICK + 1);
    expect(view.buildings.burnDays[0]).toBe(risk.fireBurnDays);
    const id = view.buildings.idAt(0);
    // A watch post goes up beside the street; its warden reaches the burning house before it falls.
    expect(town.order(placeBuilding("watch_post", 10, 6))).toEqual([]);
    town.run(FIRST_FIRE_TICK + risk.fireBurnDays * TICKS_PER_DAY + 2);
    const out = town.eventsOf("fireOut");
    expect(out.map((e) => e.id)).toContain(id);
    const warden = view.walkers.slotOf(out[0]?.by ?? -1);
    expect(content.walkers.kinds[view.walkers.kind[warden] ?? -1]?.id).toBe("warden");
    expect(view.buildings.slotOf(id)).toBe(0);
    expect([view.buildings.burnDays[0], view.buildings.ruin[0], view.buildings.residents[0]]).toEqual([0, RUIN_NONE, 5]);
    expect(town.eventsOf("buildingBurnt").filter((e) => e.previous === id)).toEqual([]);
  });
});

describe("rebuild", () => {
  function burntStreet(): Town {
    const town = street(1);
    town.run(FIRST_FIRE_TICK + risk.fireBurnDays * TICKS_PER_DAY + 1);
    expect(town.view.buildings.ruin[slotAt(town.view, 12, 3)]).toBe(RUIN_RUBBLE);
    return town;
  }
  const price = buildingKind("house_lot").cost;
  const cost = Math.trunc((price * risk.rebuildCostPercent) / 100);

  it("restores rubble as the building it was for the data's share of the cost, booked as a repair", () => {
    const town = burntStreet();
    const view = town.view;
    const rubble = slotAt(view, 12, 3);
    const id = view.buildings.idAt(rubble);
    expect(view.canRebuild(13, 4)).toEqual({ reason: null, cost });
    const funds = view.funds;
    const repairsBefore = view.ledger().lines.find((line) => line.line === "ledger.repairs")?.thisYear;
    expect(town.order({ kind: "rebuild", x: 13, y: 4 })).toEqual([]);
    expect(view.funds).toBe(funds - cost);
    expect(view.ledger().lines.find((line) => line.line === "ledger.repairs")?.thisYear).toBe((repairsBefore ?? 0) - cost);
    expect(town.eventsOf("buildingRebuilt").map((e) => [e.id, kindId(e.building), e.x, e.y, e.cost])).toEqual([[id, "house_lot", 12, 3, cost]]);
    // The same building row, sound again, standing since today.
    expect([view.buildings.slotOf(id), view.buildings.ruin[rubble], view.buildings.report(rubble)]).toEqual([rubble, RUIN_REBUILT, null]);
    expect(view.buildings.builtDay[rubble]).toBe(Math.floor(view.tick / TICKS_PER_DAY));
    expect(view.buildings.hasRoadAccess(rubble)).toBe(true);
    // Clearing it in the refund window pays back a share of what the rebuilding cost, not of a new house.
    expect(view.buildings.refund(rubble)).toBe(Math.trunc((cost * content.economy.refundPercent) / 100));
    expect(view.canRebuild(13, 4)).toEqual({ reason: "reject.rebuild.nothingThere", cost: 0 });
    // Families come back as to any vacant lot.
    expect(view.buildings.residents[rubble]).toBe(0);
    town.run(view.tick + 2 * TICKS_PER_MONTH);
    expect(view.buildings.residents[rubble]).toBeGreaterThan(0);
    expect(town.sim.debugCheck()).toEqual([]);
  });

  it("is refused where there is no rubble, outside the valley, and when the purse cannot pay", () => {
    const town = burntStreet();
    const view = town.view;
    const hash = town.sim.hash();
    expect(town.order({ kind: "rebuild", x: 16, y: 3 })).toEqual(["reject.rebuild.nothingThere"]); // a sound house
    expect(town.order({ kind: "rebuild", x: 12, y: 2 })).toEqual(["reject.rebuild.nothingThere"]); // the well
    expect(town.order({ kind: "rebuild", x: 0, y: 0 })).toEqual(["reject.rebuild.nothingThere"]); // open ground
    expect(town.order({ kind: "rebuild", x: 3, y: 5 })).toEqual(["reject.rebuild.nothingThere"]); // the road
    expect(town.order({ kind: "rebuild", x: -1, y: 3 })).toEqual(["reject.place.outOfBounds"]);
    expect(town.sim.enqueue({ kind: "rebuild", x: 1.5, y: 3 } as never).reason).toBe("reject.command.malformed");
    expect(town.sim.hash()).toBe(hash);
    expect(view.canRebuild(16, 3).reason).toBe("reject.rebuild.nothingThere");
    // The same city held to its purse: one ring short of what the debt limit allows, and exactly at it.
    const doc = town.sim.serialize();
    const short = loadSim(content, { ...doc, city: { ...doc.city, sandbox: 0, funds: content.economy.debtLimit + cost - 1 } });
    short.enqueue({ kind: "rebuild", x: 12, y: 3 });
    expect(short.applyCommands().rejected.map((r) => r.reason)).toEqual(["reject.funds.short"]);
    expect(short.view.canRebuild(12, 3).reason).toBe("reject.funds.short");
    const enough = loadSim(content, { ...doc, city: { ...doc.city, sandbox: 0, funds: content.economy.debtLimit + cost } });
    enough.enqueue({ kind: "rebuild", x: 12, y: 3 });
    expect(enough.applyCommands().rejected).toEqual([]);
  });
});
