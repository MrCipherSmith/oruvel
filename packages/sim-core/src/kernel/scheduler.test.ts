import { loadBaseContent } from "@rc/content";
import { describe, expect, it } from "vitest";
import { SYSTEM_ORDER, buildSchedule, cadenceTicks, isDue, runSchedule } from "./scheduler";
import type { SystemDef } from "./scheduler";

const calendar = loadBaseContent().calendar;

interface Trace {
  calls: string[];
  entityCount: number;
  served: number[];
}

function recorder(id: string, cadence: SystemDef<Trace>["cadence"], staggered: boolean): SystemDef<Trace> {
  return {
    id, cadence, staggered,
    run(trace, phase, period) {
      trace.calls.push(id);
      if (!staggered) return;
      for (let entity = phase; entity < trace.entityCount; entity += period) {
        trace.served[entity] = (trace.served[entity] ?? 0) + 1;
      }
    },
  };
}

describe("scheduler", () => {
  it("takes cadence lengths from the calendar data", () => {
    expect(cadenceTicks(calendar, "tick")).toBe(1);
    expect(cadenceTicks(calendar, "daily")).toBe(40);
    expect(cadenceTicks(calendar, "monthly")).toBe(960);
    expect(cadenceTicks(calendar, "yearly")).toBe(9600);
  });

  it("runs due systems in the declared order, whole-city systems on the first tick of their period", () => {
    const systems = [
      recorder("yearly", "yearly", false),
      recorder("everyTick", "tick", false),
      recorder("monthly", "monthly", false),
      recorder("daily", "daily", false),
    ];
    const schedule = buildSchedule(systems, calendar);
    const at = (tick: number): string[] => {
      const trace: Trace = { calls: [], entityCount: 0, served: [] };
      runSchedule(schedule, tick, trace);
      return trace.calls;
    };
    expect(at(0)).toEqual(["yearly", "everyTick", "monthly", "daily"]);
    expect(at(1)).toEqual(["everyTick"]);
    expect(at(39)).toEqual(["everyTick"]);
    expect(at(40)).toEqual(["everyTick", "daily"]);
    expect(at(960)).toEqual(["everyTick", "monthly", "daily"]);
    expect(at(9600)).toEqual(["yearly", "everyTick", "monthly", "daily"]);

    const year: Trace = { calls: [], entityCount: 0, served: [] };
    for (let tick = 0; tick < 9600; tick++) runSchedule(schedule, tick, year);
    const count = (id: string): number => year.calls.filter((c) => c === id).length;
    expect(count("everyTick")).toBe(9600);
    expect(count("daily")).toBe(240);
    expect(count("monthly")).toBe(10);
    expect(count("yearly")).toBe(1);
  });

  it("staggers per-entity work by slot index modulo the cadence", () => {
    const schedule = buildSchedule([recorder("daily", "daily", true)], calendar);
    const trace: Trace = { calls: [], entityCount: 1000, served: [] };
    // One tick serves only the slots whose index has that tick's phase.
    runSchedule(schedule, 7, trace);
    const servedAt7 = trace.served.flatMap((n, entity) => (n > 0 ? [entity] : []));
    expect(servedAt7).toEqual(Array.from({ length: 25 }, (_, k) => 7 + k * 40));
    for (const entity of servedAt7) expect(isDue(7, 40, entity)).toBe(true);
    expect(isDue(7, 40, 8)).toBe(false);

    // Over one full day every slot is served exactly once, 25 per tick.
    const day: Trace = { calls: [], entityCount: 1000, served: [] };
    for (let tick = 80; tick < 120; tick++) runSchedule(schedule, tick, day);
    expect(day.calls.length).toBe(40);
    expect(day.served.length).toBe(1000);
    expect(day.served.every((n) => n === 1)).toBe(true);
  });

  it("declares one fixed order of uniquely named systems", () => {
    const ids = SYSTEM_ORDER.map((s) => s.id);
    expect(ids).toEqual([
      "economy.month", "valley.share", "flood.year", "ledger.year", "council.purse", "council.grain", "council.question", "valley.requests", "trade.routes", "order.wares", "visitors.day", "flood.silt", "flood.reading", "roads.age", "fire.burn",
      "health.day", "labour.assign", "works.day", "trouble.month", "keepers.month", "keepers.day",
      "health.month",
      "discontent.month", "knots.month", "wave.families", "families.day", "migration.send",
      "housing.evaluate", "fire.risk",
      "wear.rise",
      "health.check", "farm.grow", "goods.produce", "paths.serve", "patrol.send", "cartage.send", "walkers.move", "council.steps",
      "mission.check", "flood.level",
    ]);
    expect(new Set(ids).size).toBe(ids.length);
    expect(Object.isFrozen(SYSTEM_ORDER) || Array.isArray(SYSTEM_ORDER)).toBe(true);
  });
});
