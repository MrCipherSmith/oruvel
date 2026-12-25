import { loadDesignCap } from "@rc/content";
import { describe, expect, it } from "vitest";
import { budgetOf } from "./budget";
import { PLAN_VARIANTS, parsePlan, planVariant } from "./plan";
import { balanceCsv } from "./report";
import { runSettler } from "./run";
import { loadWorld } from "./world";

const world = await loadWorld();
const TICKS_PER_DAY = world.start.content.calendar.ticksPerDay;

describe("settler plan", () => {
  it("names only what mission 1 allows", () => {
    const { content, mission } = world.start;
    const { house, well, granary, stall, post, plot, road } = world.plan;
    for (const id of [house, well, granary, stall, post, plot]) {
      expect(mission.allowedBuildings, id).toContain(content.buildings.findIndex((b) => b.id === id));
    }
    expect(mission.allowedRoads).toContain(content.roads.findIndex((r) => r.id === road));
  });

  it("refuses a bad field by name", () => {
    expect(() => parsePlan({ ...world.plan, reserveFunds: "much" })).toThrow(/reserveFunds/);
    expect(() => parsePlan({ ...world.plan, lots: { ...world.plan.lots, perStep: 0 } })).toThrow(/lots\.perStep/);
    expect(() => parsePlan({ ...world.plan, streets: { ...world.plan.streets, offsets: [6] } })).toThrow(/offsets/);
    expect(() => parsePlan(null)).toThrow(/version/);
  });
});

describe("careless plans of the balance tool (decision D_fire_milder_and_council_grain)", () => {
  it("are the shipped plan with fewer watch posts, a post at the end of a street, or rubble left lying", () => {
    expect(PLAN_VARIANTS).toEqual(["shipped", "no-post", "bad-post", "newcomer", "guided", "no-stall", "stalls-off", "newcomer-stalls-off", "spend-all-at-once", "waste-all-at-once"]);
    expect(planVariant(world.plan, "shipped")).toBe(world.plan);
    expect(planVariant(world.plan, "no-post").careless).toEqual({ maxPosts: 0 });
    expect(planVariant(world.plan, "bad-post").careless).toEqual({ maxPosts: 1, postAtStreetEnd: true });
    expect(planVariant(world.plan, "shipped", false).careless).toEqual({ rebuild: false });
    expect(parsePlan(planVariant(world.plan, "bad-post", false)).careless).toEqual({ maxPosts: 1, postAtStreetEnd: true, rebuild: false });
    expect(() => parsePlan({ ...world.plan, careless: { maxPosts: -1 } })).toThrow(/careless/);
    expect(() => parsePlan({ ...world.plan, careless: { rebuild: "no" } })).toThrow(/careless/);
  });

  it("the plans of decision D_food_and_fields: fields where the old guide pointed, where the new one points, and towns that keep food from the stalls", () => {
    expect(planVariant(world.plan, "newcomer").careless).toEqual({ fields: "edge" });
    expect(planVariant(world.plan, "guided").careless).toEqual({ fields: "sure" });
    expect(planVariant(world.plan, "stalls-off").careless).toEqual({ stallsOffAtHarvest: true });
    expect(planVariant(world.plan, "newcomer-stalls-off").careless).toEqual({ fields: "edge", stallsOffAtHarvest: true });
    const noStall = planVariant(world.plan, "no-stall");
    expect(noStall.careless).toEqual({ maxStalls: 0 });
    // Lots for the whole population goal at the first housing step: a house that is not fed never rises.
    const goal = world.start.mission.goals.find((found) => found.kind === "population");
    const firstStep = world.start.content.housing.tiers[0]?.capacity ?? 0;
    expect(noStall.lots.max * firstStep).toBeGreaterThanOrEqual(goal?.kind === "population" ? goal.atLeast : Infinity);
    expect(() => parsePlan({ ...world.plan, careless: { fields: "anywhere" } })).toThrow(/careless/);
    expect(() => parsePlan({ ...world.plan, careless: { maxStalls: -1 } })).toThrow(/careless/);
    expect(parsePlan(planVariant(world.plan, "newcomer-stalls-off")).careless).toEqual({ fields: "edge", stallsOffAtHarvest: true });
  });

  it("the plans of decision D_council_pays_for_deeds: rings spent on the first day do not buy the town, and the town still reaches the Council's first deeds", () => {
    const { report } = runSettler({ ...world, plan: planVariant(world.plan, "spend-all-at-once") }, 1, { years: 1 });
    const cost = 910;
    const day1 = report.built[0];
    expect(day1?.day).toBe(1);
    // The whole purse and what may be lent, and still under two thirds of the plan the goals ask for.
    expect(day1?.spent).toBeGreaterThan(world.start.mission.startFunds - 40);
    expect((day1?.spent ?? Infinity) * 3).toBeLessThan(cost * 2);
    expect(report.lowestFunds).toBeGreaterThanOrEqual(world.start.mission.debtLimit ?? 0);
    expect(report.steps.filter((step) => step.day !== null).length).toBeGreaterThanOrEqual(4);
    // Rings thrown away on paths: the allowance of the first turn of the year still reaches a deed.
    const wasted = runSettler({ ...world, plan: planVariant(world.plan, "waste-all-at-once") }, 1, { years: 2 }).report;
    expect(wasted.built[0]?.standing["house_lot"] ?? 0).toBe(0);
    expect(wasted.steps.filter((step) => step.day !== null).length).toBeGreaterThanOrEqual(3);
  }, 120000);

  it("two years of each field plan on the shipped map: the newcomer's plots lie above the usual flood, the guided ones under every flood", () => {
    const plotKind = world.start.content.buildings.findIndex((kind) => kind.id === world.plan.plot);
    const reachOfPlots = (variant: "newcomer" | "guided"): { plots: number; sure: number } => {
      const { sim, report } = runSettler({ ...world, plan: planVariant(world.plan, variant) }, 1, { years: 2 });
      expect(report.refusedCommands).toEqual({});
      const view = sim.view;
      const weakest = view.flood.weights().findIndex((weight) => weight > 0);
      const reach = view.flood.reach(weakest);
      const b = view.buildings;
      let plots = 0;
      let sure = 0;
      for (let slot = 0; slot < b.slots; slot++) {
        if (b.alive[slot] !== 1 || b.kind[slot] !== plotKind) continue;
        plots += 1;
        let covered = true;
        for (let y = b.y[slot] ?? 0; y < (b.y[slot] ?? 0) + (b.h[slot] ?? 0); y++) {
          for (let x = b.x[slot] ?? 0; x < (b.x[slot] ?? 0) + (b.w[slot] ?? 0); x++) covered &&= reach[y * view.grid.width + x] === 1;
        }
        if (covered) sure += 1;
      }
      return { plots, sure };
    };
    const newcomer = reachOfPlots("newcomer");
    expect(newcomer.plots).toBeGreaterThanOrEqual(4);
    expect(newcomer.sure).toBe(0);
    const guided = reachOfPlots("guided");
    expect(guided.plots).toBeGreaterThanOrEqual(4);
    expect(guided.sure).toBe(guided.plots);
  });

  it("a year of each: no post is placed, or exactly one, and the shipped plan places its own", () => {
    const post = world.start.content.buildings.findIndex((kind) => kind.id === world.plan.post);
    const posts = (variant: (typeof PLAN_VARIANTS)[number]): number => {
      const { sim, report } = runSettler({ ...world, plan: planVariant(world.plan, variant) }, 1, { years: 1 });
      expect(report.refusedCommands).toEqual({});
      const b = sim.view.buildings;
      let count = 0;
      for (let slot = 0; slot < b.slots; slot++) if (b.alive[slot] === 1 && b.kind[slot] === post) count++;
      return count;
    };
    expect(posts("no-post")).toBe(0);
    expect(posts("bad-post")).toBe(1);
    expect(posts("shipped")).toBeGreaterThanOrEqual(1);
  });
});

describe("the Council's question of the year (decision D_council_question)", () => {
  const play = (questions?: "decline" | "ignore" | "take" | "weigh") =>
    runSettler({ ...world, plan: questions === undefined ? world.plan : { ...world.plan, questions } }, 1, { years: 2 }).report;

  const days = (report: ReturnType<typeof play>): unknown => [report.built, report.yearly, report.early, report.finalFunds];

  it("a town that says no plays day for day as one that lets the letter lie, and one that takes it on is run otherwise", () => {
    const [silent, declining, taking] = [play(), play("decline"), play("take")];
    for (const report of [silent, declining, taking]) {
      expect(report.refusedCommands).toEqual({});
      expect(report.questions.map((question) => question.year)).toEqual([2]);
    }
    expect(silent.questions[0]?.end).toBe("declined");
    expect(declining.questions[0]?.end).toBe("declined");
    expect(days(declining)).toEqual(days(silent));
    expect(["met", "missed"]).toContain(taking.questions[0]?.end);
    expect(days(taking)).not.toEqual(days(declining));
  });

  it("saying yes and changing nothing changes nothing but the rings", () => {
    const declining = play("decline");
    const ignoring = play("ignore");
    const ended = ignoring.questions[0];
    expect(["met", "missed"]).toContain(ended?.end);
    expect(ignoring.built).toEqual(declining.built);
  });

  it("refuses a policy it does not know", () => {
    expect(() => parsePlan({ ...world.plan, questions: "sometimes" })).toThrow(/questions/);
  });
});

describe("mission 1 on ground with steps", () => {
  it("is won by the scripted settler, on the day of the simulation's own event", () => {
    const { report, sim } = runSettler(world, 1, { years: 4 });
    expect(report.wonTick).toBe(sim.view.mission.wonTick);
    expect(report.wonDay).not.toBeNull();
    expect(report.goals.every((goal) => goal.day !== null && goal.day <= (report.wonDay ?? -1))).toBe(true);
    expect(report.refusedCommands).toEqual({});
    // TR-10, NFR-PERF-06: the town that won stays under 80 % of both caps.
    expect(report.peakFigures.all).toBeGreaterThanOrEqual(report.peakAtVictory?.figures ?? Infinity);
    expect(budgetOf(report, loadDesignCap()).filter((line) => line.over)).toEqual([]);
  });
});

describe("one year of mission 1", () => {
  const result = runSettler(world, 1, { years: 1 });

  it("houses people without an invariant error or a refused command", () => {
    const { report, sim } = result;
    expect(report.invariantProblems).toEqual([]);
    expect(report.refusedCommands).toEqual({});
    expect(sim.view.city().population).toBeGreaterThan(0);
    const b = sim.view.buildings;
    expect(Array.from({ length: b.slots }, (_, i) => b.residents[i] ?? 0).some((people) => people > 0)).toBe(true);
    expect(report.yearly).toHaveLength(1);
    // The year's ledger adds up to what the purse changed by; the mission has no income.
    const year = report.yearly[0];
    expect(Object.values(year?.ledger ?? {}).reduce((sum, rings) => sum + rings, 0)).toBe((year?.funds ?? 0) - sim.view.start.startFunds);
  });

  it("reports the Council's grain, the first fed house and the first harvest of the first year, and no fire", () => {
    const { early, fireHarm, finalFunds } = result.report;
    const grain = world.start.mission.councilGrain;
    expect(grain).toBeGreaterThan(0);
    // The plan places the granary on the first day; the grain comes the next morning, and a stall takes it round before the harvest.
    expect([early.councilGrainDay, early.councilGrainUnits]).toEqual([1, grain]);
    expect(early.firstHarvestDay).not.toBeNull();
    expect(early.firstFedDay).not.toBeNull();
    expect(early.firstFedDay ?? 0).toBeLessThan(early.firstHarvestDay ?? 0);
    // The first year of play ends on day 168: one of the three marks has been reached.
    expect(early.residentsAfter).toHaveLength(1);
    expect(early.meanMood).toBeGreaterThan(0);
    expect(fireHarm).toMatchObject({ firstFireDay: null, housesBurnt: 0 });
    expect(finalFunds).toBe(result.sim.view.funds);
  });

  it("decides once a day and logs what it gave", () => {
    expect(result.log.length).toBeGreaterThan(0);
    expect(result.log.every((d) => d.tick % TICKS_PER_DAY === 0)).toBe(true);
    const given = result.log.filter((d) => d.command !== null);
    expect(given).toHaveLength(result.report.commands);
    expect(given.map((d) => d.command)).toEqual(result.sim.view.commandLog.map((entry) => entry.command));
    expect(result.sim.view.funds).toBeGreaterThanOrEqual(world.plan.reserveFunds);
  });

  it("gives the same report again, and after a save and load in the middle of a day", () => {
    expect(runSettler(world, 1, { years: 1 }).report).toEqual(result.report);
    expect(runSettler(world, 1, { years: 1, saveAtTick: 4813 }).report).toEqual(result.report);
    expect(balanceCsv([result.report]).split("\n")).toHaveLength(3);
  });
});

describe("a caravan that visits (decision D_visiting_caravan)", () => {
  const play = (trade?: "off" | "spare" | "treats" | "all") => runSettler({ ...world, plan: trade === undefined ? world.plan : { ...world.plan, trade } }, 1, { years: 3 }).report;

  it("comes three times by the end of year 3; nobody trades unless the plan says so, and a town that says no plays like one that does not answer", () => {
    const [silent, off, treats] = [play(), play("off"), play("treats")];
    for (const report of [silent, off, treats]) {
      expect(report.refusedCommands).toEqual({});
      expect(report.visits.map((visit) => [visit.year, visit.monthIndex])).toEqual([[2, 8], [3, 4], [3, 8]]);
    }
    expect(off.visits.every((visit) => visit.sold === 0 && visit.bought === 0)).toBe(true);
    expect([off.built, off.finalFunds]).toEqual([silent.built, silent.finalFunds]);
    expect(treats.visits.some((visit) => visit.sold > 0 || visit.jars > 0)).toBe(true);
    for (const visit of treats.visits) expect(visit.sold).toBeLessThanOrEqual(visit.purse + visit.bought);
  });

  it("refuses a policy it does not know", () => {
    expect(() => parsePlan({ ...world.plan, trade: "barter" })).toThrow(/trade/);
  });
});
