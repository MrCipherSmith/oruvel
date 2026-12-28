// The bridge from the simulation to the interface: sampling rate, samples on events, the
// values it can and cannot read today, the build list, and the panel state it carries.
import { compileContent, loadContentFor, type MissionSpec } from "@rc/content";
import { keeperTexts, withKeepers } from "@rc/content/keepers";
import { rawMission2Content } from "@rc/content/mission-2";
import { createSim } from "@rc/sim-core";
import type { UiSample } from "@rc/ui";
import { describe, expect, it, vi } from "vitest";

import keepersBuildings from "../../../../packages/content/data/buildings/keepers.json";
import en from "../../../../packages/content/text/en.json";
import ru from "../../../../packages/content/text/ru.json";
import { createGameLoop } from "./gameLoop";
import { createSimBridge, type SimBridgeOptions } from "./simBridge";
import { content, fakeClock, manualFrames, mapFromRows, openLand, rowPath, testSim } from "./testSupport";

const mission = content.missions[0] as MissionSpec;
const catalogue: Readonly<Record<string, string>> = ru;

function setup(options: Partial<SimBridgeOptions> = {}, paused = false, own: ReturnType<typeof testSim> | null = null) {
  const sim = own ?? testSim(mapFromRows("bridge-test", [
    "..........ff~~",
    "..........ff~~",
    "..........ff~~",
    "..........ff~~",
    "..........ff~~",
    "..........ff~~",
    "..........ff~~",
    "..........ff~~",
  ]));
  const clock = fakeClock();
  const loop = createGameLoop({ sim, clock, scheduler: manualFrames(), tickMs: content.calendar.tickMs, paused });
  const bridge = createSimBridge({ sim, content, mission, loop, clock, ...options });
  const samples: UiSample[] = [];
  bridge.subscribe((sample) => samples.push(sample));
  loop.frame();
  const run = (totalMs: number, frameMs: number): void => {
    for (let passed = 0; passed < totalMs; passed += frameMs) {
      clock.advance(frameMs);
      loop.frame();
    }
  };
  const last = (): UiSample => samples[samples.length - 1] as UiSample;
  return { sim, clock, loop, bridge, samples, run, last };
}

describe("bridge sampling (UI-M5)", () => {
  it("sends the current sample to a new listener at once", () => {
    const { samples, bridge } = setup();
    expect(samples).toHaveLength(1);
    expect(bridge.calendar).toBe(content.calendar);
  });

  it("samples 4 to 10 times a second, not once a frame", () => {
    const { samples, run } = setup();
    const before = samples.length;
    run(2000, 1000 / 60);
    const perSecond = (samples.length - before) / 2;
    expect(perSecond).toBeGreaterThanOrEqual(4);
    expect(perSecond).toBeLessThanOrEqual(10);
  });

  it("samples in the very frame in which the town reported something", () => {
    const { samples, run, loop } = setup();
    run(1000, 20);
    const before = samples.length;
    loop.enqueue({ kind: "placeBuilding", building: "well", x: 2, y: 2 });
    run(20, 20); // no step yet: 20 ms is not a tick
    run(80, 20);
    // One tick has passed and applied the command: one extra sample, at once.
    expect(samples.length).toBeGreaterThan(before);
    expect(loop.tick).toBeGreaterThan(10);
  });

  it("keeps sampling while paused, so a paused town still answers the interface (FR-UI-10)", () => {
    const { samples, run, loop } = setup({}, true);
    const before = samples.length;
    run(1000, 20);
    expect(samples.length - before).toBeGreaterThanOrEqual(4);
    expect(loop.tick).toBe(0);
  });

  it("passes pause and speed to the loop and reports them back at once", () => {
    const { bridge, loop, last, run } = setup();
    bridge.setPaused(true);
    expect(loop.paused).toBe(true);
    expect(last().paused).toBe(true);
    expect(last().effectiveSpeed).toBe(0);
    bridge.setSpeed(4);
    bridge.setPaused(false);
    expect(loop.speed).toBe(4);
    expect(last().speed).toBe(4);
    expect(last().effectiveSpeed).toBe(4);
    // A machine too slow for 4x: the sample carries the speed really reached (FR-TIME-04).
    run(2000, 500);
    expect(last().effectiveSpeed).toBe(2);
  });

  it("stops listening when disposed", () => {
    const { bridge, samples, run } = setup();
    bridge.dispose();
    const before = samples.length;
    run(1000, 20);
    expect(samples.length).toBe(before);
  });
});

describe("bridge sample content", () => {
  it("reads the date from the view and moves with it", () => {
    const { last, run, sim } = setup();
    expect(last().year).toBe(1);
    expect(last().dayOfYear).toBe(0);
    const ticksPerDay = content.calendar.ticksPerDay;
    run(ticksPerDay * 3 * 100 + 300, 50);
    expect(last().dayOfYear).toBe(sim.view.date().dayOfYear);
    expect(last().dayOfYear).toBeGreaterThanOrEqual(3);
  });

  it("reads every value of the top bar from the simulation", () => {
    const { last, sim } = setup();
    const city = sim.view.city();
    expect(last().missing).toEqual([]);
    expect(last()).toMatchObject({ funds: city.funds, fundsMonthlyChange: 0, population: 0, vacancy: city.vacancy });
    expect(last().mood.steps).toBe(5);
    expect(last().goals).toEqual([]); // a city from a bare mission id has none
  });

  it("shows the mission's goals and what the ledger says about this month", () => {
    const sim = createSim(content, openLand(24, 16), mission, 7);
    const { last, loop } = setup({}, true, sim);
    expect(last().goals).toHaveLength(mission.goals.length);
    expect(last().goals.every((goal) => goal.labelKey in ru && goal.target > 0 && !goal.met)).toBe(true);
    loop.enqueue({ kind: "placeRoad", road: "road_dirt", path: rowPath(1, 6, 3) });
    loop.frame();
    expect(last().funds).toBe(mission.startFunds + sim.view.ledger().thisYearTotal);
    expect(last().fundsMonthlyChange).toBe(sim.view.ledger().thisYearTotal);
    expect(last().fundsMonthlyChange).toBeLessThan(0);
  });

  it("lets a reader replace a value", () => {
    const goal = { id: "population", labelKey: "goal.population.label", value: 12, target: 250, met: false };
    const { last } = setup({
      readings: { funds: () => 1500, population: () => 12, vacancy: () => 4, goals: () => [goal] },
    });
    expect(last().missing).toEqual([]);
    expect(last().funds).toBe(1500);
    expect(last().population).toBe(12);
    expect(last().goals).toEqual([goal]);
  });

  it("gives the Year Ring this year's river curve, the same list until the year or the forecast changes", () => {
    const { last, run, sim } = setup();
    const river = last().river;
    expect(river.levels).toHaveLength(60);
    expect(Math.max(...river.levels)).toBeGreaterThan(0);
    expect(Math.max(...river.levels)).toBeLessThanOrEqual(river.levelMax);
    expect(Math.min(...river.levels)).toBe(0);
    expect(river.levelMax).toBe(Math.max(...content.flood.strengths.map((strength) => strength.peakLevelSteps)));
    expect(sim.view.flood.forecast).toBe(-1);
    expect(river.forecast).toBeNull();
    // Sowing and harvest come from the plot kind's data.
    const plot = content.buildings.find((kind) => kind.plot !== null)?.plot;
    expect(river.sowingDay).toBe((content.calendar.seasons[plot?.growSeason ?? 0]?.firstMonth ?? 0) * content.calendar.daysPerMonth);
    expect(river.harvestDay).toBe((plot?.harvestMonth ?? 0) * content.calendar.daysPerMonth);
    run(1000, 50);
    expect(last().river).toBe(river);
  });

  it("reports the forecast after the Reading of the Marker", () => {
    const { last, sim, bridge } = setup();
    const perDay = content.calendar.ticksPerDay;
    const reading = (content.flood.forecastMonth * content.calendar.daysPerMonth + content.flood.forecastDay + 1) * perDay;
    for (let tick = 0; tick < reading; tick++) sim.step();
    bridge.sampleNow();
    const forecast = last().river.forecast;
    expect(sim.view.flood.forecast).toBeGreaterThanOrEqual(0);
    expect(forecast).toEqual({
      nameKey: sim.view.flood.strengths[sim.view.flood.forecast]?.nameKey,
      step: sim.view.flood.forecast + 1,
      steps: content.flood.strengths.length,
      seasonIndex: 0,
      confidencePercent: content.flood.forecastAccuracyPercent,
    });
  });
});

describe("bridge build list (UI-S2)", () => {
  const ids = (sample: UiSample, category: string): string[] =>
    sample.build?.categories.find((found) => found.id === category)?.entries.map((entry) => entry.choice.id) ?? [];

  it("lists nine categories with only what the mission allows", () => {
    const { last } = setup();
    const build = last().build;
    expect(build?.categories.map((category) => category.id)).toEqual([
      "roads", "homes", "water_food", "fields", "materials_workshops", "stores_trade", "care", "worship", "works",
    ]);
    expect(ids(last(), "roads")).toEqual(mission.allowedRoads.map((index) => content.roads[index]?.id));
    const listed = build?.categories.flatMap((category) => category.entries).filter((entry) => entry.choice.kind === "building").map((entry) => entry.choice.id).sort();
    expect(listed).toEqual(mission.allowedBuildings.map((index) => content.buildings[index]?.id).sort());
    expect(ids(last(), "homes")).toEqual(["house_lot"]);
    expect(ids(last(), "worship")).toEqual([]);
  });

  it("a shrine stands with worship, not with the healer: the work it does says so (D_keepers)", () => {
    const kinds = keepersBuildings.kinds.map(({ id }) => id);
    const own = compileContent({ ...withKeepers(rawMission2Content), missions: rawMission2Content.missions.map((doc) => {
      const raw = doc as { readonly allowedBuildings: readonly string[] };
      return { ...raw, allowedBuildings: [...raw.allowedBuildings, ...kinds], keepers: { arrived: ["ummelu", "kesti"] } };
    }) });
    const ownMission = own.missions[0] as typeof mission;
    const sim = createSim(own, mapFromRows("bridge-keepers", Array.from({ length: 8 }, () => "..........ff~~")), ownMission, 7);
    const { last } = setup({ content: own, mission: ownMission }, false, sim);
    expect(ids(last(), "worship")).toEqual(kinds);
    expect(ids(last(), "care")).toContain("healer_hut");
    for (const entry of last().build?.categories.find(({ id }) => id === "worship")?.entries ?? []) expect({ ...catalogue, ...keeperTexts.ru }[entry.purposeKey]).toBeDefined();
  });

  it("takes cost and name from content: per tile for roads and drawn plots", () => {
    const { last } = setup();
    const entries = last().build?.categories.flatMap((category) => category.entries) ?? [];
    const of = (id: string) => entries.find((entry) => entry.choice.id === id);
    const well = content.buildings.find((kind) => kind.id === "well");
    const plot = content.buildings.find((kind) => kind.id === "flood_plot");
    expect(of("well")).toMatchObject({ nameKey: "building.well.name", purposeKey: "building.well.purpose", cost: well?.cost, costPer: "each", unmet: [] });
    expect(of("flood_plot")).toMatchObject({ cost: plot?.plot?.costPerTile, costPer: "tile" });
    expect(of("road_dirt")).toMatchObject({ choice: { kind: "road", id: "road_dirt" }, cost: content.roads[0]?.cost, costPer: "tile" });
  });

  it("marks what the purse cannot pay, and keeps the list until funds change", () => {
    let funds = 25;
    const { last, bridge } = setup({ readings: { funds: () => funds } });
    const granary = (): unknown => last().build?.categories.flatMap((category) => category.entries).find((entry) => entry.choice.id === "granary")?.unmet;
    const cost = content.buildings.find((kind) => kind.id === "granary")?.cost ?? 0;
    expect(granary()).toEqual([{ key: "ui.tray.unmet.funds", params: { missing: cost - 25 } }]);
    const list = last().build;
    bridge.sampleNow();
    expect(last().build).toBe(list);
    funds = 5000;
    bridge.sampleNow();
    expect(granary()).toEqual([]);
  });

  it("the granary's card says that the Council sends grain to the first one, as long as the grain waits and only in a mission that promises it", () => {
    const rows = Array.from({ length: 12 }, () => "..............ff~~");
    const purpose = (sample: UiSample): unknown => sample.build?.categories.flatMap((category) => category.entries).find((entry) => entry.choice.id === "granary")?.purposeKey;
    // The shell's test city promises nothing.
    expect(purpose(setup().last())).toBe("building.granary.purpose");
    const sim = createSim(content, mapFromRows("bridge-grain", rows), mission, 7);
    expect(sim.view.mission.councilGrainWaiting).toBe(mission.councilGrain);
    const { last, run, bridge } = setup({}, false, sim);
    expect(purpose(last())).toBe("building.granary.purpose.councilGrain");
    expect(catalogue["building.granary.purpose.councilGrain"]).toBeDefined();
    sim.enqueue({ kind: "placeRoad", road: "road_dirt", path: rowPath(1, 10, 5) });
    sim.enqueue({ kind: "placeBuilding", building: "granary", x: 4, y: 6 });
    expect(sim.applyCommands().rejected).toEqual([]);
    // The grain comes on the first tick of the next day; then the card is the plain one again.
    run(2 * content.calendar.ticksPerDay * content.calendar.tickMs, content.calendar.tickMs);
    bridge.sampleNow();
    expect(sim.view.tick - sim.view.start.startTick).toBeGreaterThan(content.calendar.ticksPerDay);
    expect(sim.view.mission.councilGrainWaiting).toBe(0);
    expect(purpose(last())).toBe("building.granary.purpose");
  });

  it("puts the key caps of the hotkey table on categories, cards and the undo chip", () => {
    const { last, bridge } = setup({ hotkeys: { category: (index) => String(index + 1), card: (slot) => "FV"[slot] ?? null, undo: "⌘Z", turnBuilding: "R" } });
    expect(last().build?.categories.map((category) => category.hotkey)).toEqual(["1", "2", "3", "4", "5", "6", "7", "8", "9"]);
    expect(last().build?.categories.find((category) => category.id === "stores_trade")?.entries.map((entry) => entry.hotkey)).toEqual(["F", "V"]);
    bridge.offerUndo("road.road_dirt.name");
    expect(last().undo).toEqual({ nameKey: "road.road_dirt.name", hotkey: "⌘Z" });
  });
});

describe("bridge panel state", () => {
  it("queues the interface's commands through the loop: at once while paused", () => {
    const { bridge, sim } = setup({}, true);
    bridge.enqueueCommand({ kind: "placeRoad", road: "road_dirt", path: rowPath(1, 6, 3) });
    expect(sim.view.grid.layers.road[3 * sim.view.grid.width + 4]).toBeGreaterThan(0);
    expect(sim.view.tick).toBe(0);
  });

  it("shows a refusal at once and takes it away after its time (FR-UI-04)", () => {
    const { bridge, last, run, samples } = setup();
    const before = samples.length;
    bridge.showRefusal("reject.road.terrain", 300, 200);
    expect(samples.length).toBe(before + 1);
    expect(last().refusal).toMatchObject({ reasonKey: "reject.road.terrain", x: 300, y: 200 });
    const first = last().refusal?.id;
    bridge.showRefusal("ui.refuse.plotTooSmall", 10, 20, { min: 2 });
    expect(last().refusal?.id).not.toBe(first);
    expect(last().refusal?.reasonParams).toEqual({ min: 2 });
    run(3900, 100);
    expect(last().refusal).not.toBeNull();
    run(200, 100);
    expect(last().refusal).toBeNull();
  });

  it("takes a refusal away when the interface says a touch followed it, and does nothing without one", () => {
    const { bridge, last, samples } = setup();
    bridge.dismissRefusal?.();
    const before = samples.length;
    bridge.dismissRefusal?.();
    expect(samples.length).toBe(before);
    bridge.showRefusal("reject.road.terrain", 300, 200);
    expect(last().refusal).not.toBeNull();
    bridge.dismissRefusal?.();
    expect(last().refusal).toBeNull();
  });

  it("carries the draft a tap left on the map, and the camera's and the draft's requests to the shell; the shell may be connected in parts", () => {
    const { bridge, last } = setup();
    expect(last().draft ?? null).toBeNull();
    bridge.setDraft({ stretches: true, points: 1 });
    expect(last().draft).toEqual({ stretches: true, points: 1 });
    bridge.setDraft({ stretches: true, points: 2 });
    expect(last().draft).toEqual({ stretches: true, points: 2 });
    bridge.setDraft(null);
    expect(last().draft ?? null).toBeNull();
    const asked: string[] = [];
    bridge.connectShell({ undoLast: () => void asked.push("undo") });
    // A second part does not take the first away.
    bridge.connectShell({
      turnView: (direction) => void asked.push(`turn ${String(direction)}`),
      zoomView: (direction) => void asked.push(`zoom ${String(direction)}`),
      confirmDraft: () => void asked.push("confirm"),
      discardDraft: () => void asked.push("discard"),
    });
    bridge.turnView?.(1);
    bridge.zoomView?.(-1);
    bridge.confirmDraft?.();
    bridge.discardDraft?.();
    bridge.undoLast?.();
    expect(asked).toEqual(["turn 1", "zoom -1", "confirm", "discard", "undo"]);
  });

  it("offers the undo for 20 seconds or until it is cleared (FR-ROAD-08)", () => {
    const { bridge, last, run } = setup();
    bridge.offerUndo("building.well.name");
    run(19_900, 100);
    expect(last().undo?.nameKey).toBe("building.well.name");
    run(200, 100);
    expect(last().undo).toBeNull();
    bridge.offerUndo("building.well.name");
    bridge.clearUndo();
    expect(last().undo).toBeNull();
    // ... or until it would be refused (breaker D-7 of mission 2).
    let unused = true;
    bridge.offerUndo("building.well.name", undefined, () => unused);
    run(1_000, 100);
    expect(last().undo?.nameKey).toBe("building.well.name");
    unused = false;
    run(100, 100);
    expect(last().undo).toBeNull();
  });

  it("carries tool, selection and confirmation, and passes the interface's requests to the shell", () => {
    const { bridge, last } = setup();
    const asked: unknown[] = [];
    bridge.connectShell({
      chooseTool: (choice) => asked.push(["tool", choice]),
      undoLast: () => asked.push("undo"),
      answerConfirm: (accepted) => asked.push(["confirm", accepted]),
      select: (selection) => asked.push(["select", selection]),
      inspectorAction: (selection, action) => asked.push([action, selection]),
    });
    bridge.chooseTool?.({ kind: "road", id: "road_dirt" });
    bridge.undoLast?.();
    bridge.answerConfirm?.(true);
    bridge.select?.(null);
    bridge.inspectorAction?.({ kind: "building", id: 3 }, "demolish");
    bridge.showLens?.("food"); // no handler yet: must not throw
    expect(asked).toEqual([["tool", { kind: "road", id: "road_dirt" }], "undo", ["confirm", true], ["select", null], ["demolish", { kind: "building", id: 3 }]]);
    // The interface's request alone changes nothing: the shell decides and tells the bridge.
    expect(last().tool).toBeNull();
    bridge.setTool({ kind: "road", id: "road_dirt" });
    bridge.setSelection({ kind: "tile", x: 1, y: 2 });
    bridge.askConfirm({ titleKey: "ui.confirm.demolish.title", lines: [], acceptKey: "ui.confirm.demolish.accept", declineKey: "ui.confirm.demolish.decline" });
    expect(last().tool).toEqual({ choice: { kind: "road", id: "road_dirt" } });
    expect(last().selection).toEqual({ kind: "tile", x: 1, y: 2 });
    expect(last().confirm?.titleKey).toBe("ui.confirm.demolish.title");
    bridge.clearConfirm();
    expect(last().confirm).toBeNull();
  });
});

describe("bridge victory (FR-MISS-05)", () => {
  // A mission whose goal holds from the start: the core notices it at its next check.
  const easy: MissionSpec = { ...mission, goals: [{ kind: "funds", atLeast: 1 }] };
  const winnable = () => createSim(content, openLand(12, 8), easy, 5);
  const untilWon = (town: ReturnType<typeof setup>): void => {
    for (let i = 0; i < 60 && town.sim.view.mission.status === "playing"; i++) town.run(1000, 50);
  };

  it("stops the town when the goals are met, offers to stay, and goes on after the answer", () => {
    const town = setup({ mission: easy }, false, winnable());
    expect(town.last().victory).toBeNull();
    untilWon(town);
    expect(town.last().victory).toEqual({ missionKey: mission.titleKey, canMoveOn: false });
    expect(town.loop.paused).toBe(true);
    town.bridge.enqueueCommand({ kind: "continueMission", choice: "stayAndGovern" });
    town.run(50, 50);
    expect(town.last().victory).toBeNull();
    expect(town.loop.paused).toBe(false);
    expect(town.sim.view.mission.status).toBe("governing");
  });

  it("after 'stay and govern' the goals are gone from the core, and the numbers they were about stay (D_compact_top_bar)", () => {
    // Both of the mission's own goals, small enough to hold from the start, and one the view has no number for.
    const two: MissionSpec = { ...mission, goals: mission.goals.map((goal) => (goal.kind === "population" || goal.kind === "stock" ? { ...goal, atLeast: 0 } : goal)) };
    const town = setup({ mission: two, goodPicture: (id) => `kit/${id}.png` }, false, createSim(content, openLand(12, 8), two, 5));
    expect(town.last().missionDone).toBeNull();
    expect(town.last().goals.map((goal) => [goal.kind, goal.picture])).toEqual([["population", undefined], ["stock", "kit/barley.png"]]);
    untilWon(town);
    expect(town.last().missionDone).toBeNull();
    town.bridge.enqueueCommand({ kind: "continueMission", choice: "stayAndGovern" });
    town.run(50, 50);
    expect(town.last().goals).toEqual([]);
    const figures = town.last().missionDone?.figures ?? [];
    expect(figures).toMatchObject([
      { id: "population-0", kind: "population", labelKey: "goal.population.label", value: 0 },
      { id: "stock-1", kind: "stock", picture: "kit/barley.png", labelKey: "goal.stock.label.food", value: 0, noteKey: "goal.stock.note" },
    ]);
    for (const figure of figures) expect(figure).not.toHaveProperty("target");
  });

  it("shows the card again when the city was saved while it was open", () => {
    const town = setup({ mission: easy }, false, winnable());
    untilWon(town);
    const again = setup({ mission: easy }, false, town.sim);
    expect(again.last().victory).not.toBeNull();
    expect(again.loop.paused).toBe(true);
  });

  it("offers to move on when there is a mission after this one", () => {
    const town = setup({ mission: easy, nextMissionKey: "mission.m02_clay_and_reed.title" }, false, winnable());
    untilWon(town);
    expect(town.last().victory).toMatchObject({ canMoveOn: true, nextMissionKey: "mission.m02_clay_and_reed.title" });
  });
});

describe("bridge fire answers (FR-RISK-01, FR-RISK-03)", () => {
  it("names the risk, the mark, the fire and the rubble of one house, and what rebuilding costs", () => {
    const { bridge, loop, sim } = setup({}, true, testSim(openLand(12, 8), 3));
    loop.enqueue({ kind: "placeRoad", road: "road_dirt", path: rowPath(1, 8, 3) });
    loop.enqueue({ kind: "placeBuilding", building: "house_lot", x: 4, y: 4 });
    loop.enqueue({ kind: "placeBuilding", building: "well", x: 6, y: 4 });
    const buildings = sim.view.buildings;
    const idNow = (): number => sim.view.grid.layers.occupant[4 * sim.view.grid.width + 4] ?? -1;
    const ask = () => bridge.inspect?.({ kind: "building", id: idNow() });
    const house = idNow();
    bridge.setSelection({ kind: "building", id: house });
    // Nobody lives there yet: nothing to burn, and no line about it.
    expect(ask()).not.toHaveProperty("fireRisk");
    const until = (done: () => boolean): void => {
      for (let tick = 0; tick < 200_000 && !done(); tick++) sim.step();
      expect(done()).toBe(true);
    };
    until(() => (buildings.residents[buildings.slotOf(house)] ?? 0) > 0);
    expect(ask()?.fireRisk).toEqual({ percent: 0, marked: false });
    until(() => buildings.fireMarked(buildings.slotOf(house)));
    // No watch post stands in this town, and the panel says that this is what is missing (D_reference_book).
    expect(ask()?.fireRisk).toEqual({ percent: 60, marked: true, causeKey: "ui.watch.cause.noPost", causeParams: {} });
    until(() => (buildings.burnDays[buildings.slotOf(house)] ?? 0) > 0);
    expect(ask()).toMatchObject({ slot: "house", stateKey: "ui.inspector.state.burning", reason: { key: "report.fire.burning" } });
    expect(ask()).not.toHaveProperty("fireRisk");
    loop.setPaused(false);
    until(() => idNow() !== house);
    const cost = Math.floor(((content.buildings.find((kind) => kind.id === "house_lot")?.cost ?? 0) * content.risk.rebuildCostPercent) / 100);
    expect(ask()).toMatchObject({
      slot: "building", titleKey: "building.house_lot.name", stateKey: "ui.inspector.state.ruin", reason: { key: "report.fire.rubble" },
      actions: ["rebuild", "demolish"], rebuild: { cost, reasonKey: null },
    });
    expect(ask()?.fireRisk).toBeUndefined();
    loop.setPaused(true);
    loop.enqueue({ kind: "rebuild", x: 4, y: 4 });
    expect(ask()).toMatchObject({ slot: "house" });
    expect(ask()).not.toHaveProperty("fireRisk");
  });

  it("keeps the drawer on a building that burns down", () => {
    const { bridge, loop, sim, run, last } = setup({}, false, testSim(openLand(12, 8), 3));
    loop.enqueue({ kind: "placeRoad", road: "road_dirt", path: rowPath(1, 8, 3) });
    loop.enqueue({ kind: "placeBuilding", building: "house_lot", x: 4, y: 4 });
    loop.enqueue({ kind: "placeBuilding", building: "well", x: 6, y: 4 });
    loop.setSpeed(4);
    run(200, 50);
    const idNow = (): number => sim.view.grid.layers.occupant[4 * sim.view.grid.width + 4] ?? -1;
    const house = idNow();
    const slot = sim.view.buildings.slotOf(house);
    for (let tick = 0; tick < 200_000 && sim.view.buildings.burnDays[slot] === 0; tick++) sim.step();
    expect(sim.view.buildings.burnDays[slot]).toBeGreaterThan(0);
    bridge.setSelection({ kind: "building", id: house });
    for (let i = 0; i < 400 && idNow() === house; i++) run(200, 50);
    expect(idNow()).not.toBe(house);
    run(50, 50);
    expect(last().selection).toEqual({ kind: "building", id: idNow() });
  });
});

describe("bridge inspector query", () => {
  it("answers for a tile from the grid layers", () => {
    const { bridge, loop } = setup({}, true);
    loop.enqueue({ kind: "placeRoad", road: "road_dirt", path: rowPath(1, 6, 3) });
    expect(bridge.inspect?.({ kind: "tile", x: 4, y: 3 })).toMatchObject({
      slot: "tile", titleKey: "terrain.land.name", terrainKey: "terrain.land.name", roadKey: "road.road_dirt.name", x: 4, y: 3, height: 6, waterDepth: 0,
    });
    expect(bridge.inspect?.({ kind: "tile", x: 10, y: 0 })).toMatchObject({ terrainKey: "terrain.floodplain.name", roadKey: null });
    expect(bridge.inspect?.({ kind: "tile", x: 99, y: 0 })).toBeNull();
  });

  it("offers to turn what has a front: not a plot, and in hand not house lots, which are laid out many at a time", () => {
    const { bridge, loop, sim, last } = setup({ hotkeys: { category: () => null, card: () => null, undo: null, turnBuilding: "R" } }, true);
    loop.enqueue({ kind: "placeRoad", road: "road_dirt", path: rowPath(1, 9, 3) });
    loop.enqueue({ kind: "placePlot", building: "flood_plot", x0: 10, y0: 2, x1: 11, y1: 3 });
    const plot = sim.view.grid.layers.occupant[2 * sim.view.grid.width + 10] ?? -1;
    expect(bridge.inspect?.({ kind: "building", id: plot })).toMatchObject({ slot: "plot", actions: ["demolish"] });
    const turnOf = (id: string): unknown => {
      bridge.setTool({ kind: "building", id });
      return last().tool?.turn;
    };
    expect(turnOf("granary")).toEqual({ hotkey: "R" });
    expect(["house_lot", "flood_plot"].map(turnOf)).toEqual([undefined, undefined]);
    bridge.setTool({ kind: "road", id: "road_dirt" });
    expect(last().tool).toEqual({ choice: { kind: "road", id: "road_dirt" } });
    let turned = 0;
    bridge.connectShell({ turnTool: () => void (turned += 1) });
    bridge.turnTool?.();
    expect(turned).toBe(1);
  });

  it("answers for buildings by role", () => {
    const { bridge, loop, sim } = setup({}, true);
    loop.enqueue({ kind: "placeRoad", road: "road_dirt", path: rowPath(1, 8, 3) });
    loop.enqueue({ kind: "placeBuilding", building: "watch_post", x: 2, y: 4 });
    loop.enqueue({ kind: "placeBuilding", building: "house_lot", x: 4, y: 4 });
    const idAt = (x: number, y: number): number => sim.view.grid.layers.occupant[y * sim.view.grid.width + x] ?? -1;
    const post = content.buildings.find((kind) => kind.id === "watch_post");
    expect(bridge.inspect?.({ kind: "building", id: idAt(2, 4) })).toEqual({
      slot: "building", titleKey: "building.watch_post.name", stateKey: "ui.inspector.state.working", actions: ["turn", "demolish"], walker: null,
      reason: null, fireRisk: { percent: 0, marked: false },
      workers: { have: 3, need: content.buildings.find((kind) => kind.id === "watch_post")?.workers },
      // How its watchman's round is chosen and what it reaches (D_reference_book): the numbers are the data's.
      bookTopic: "watch",
      notes: [
        {
          key: "ui.inspector.round.watch",
          params: {
            walker: { key: "walker.warden.name" }, days: { key: "guide.span.days", count: post?.patrol?.intervalDays },
            steps: { key: "book.n.tiles", count: post?.patrol?.stepBudget }, radius: { key: "guide.span.tiles", count: content.walkers.serviceRadius },
          },
        },
        // The house lot beside the road is the one other building his round can keep (the post itself is not counted).
        { key: "ui.inspector.round.reach.watch", params: { count: 1, houses: 1 } },
      ],
    });
    const house = bridge.inspect?.({ kind: "building", id: idAt(4, 4) });
    expect(house).toMatchObject({
      slot: "house", titleKey: "building.house_lot.name", stateKey: "ui.inspector.state.vacant", actions: ["turn", "demolish"],
      tierKey: content.housing.tiers[0]?.nameKey, residents: 0, capacity: content.housing.tiers[0]?.capacity,
    });
    expect(house?.slot === "house" ? house.next?.tierKey : null).toBe(content.housing.tiers[1]?.nameKey);
    // Every line of the drawer has a text and an id of its own.
    const lines = house?.slot === "house" ? [...(house.needs ?? []), ...(house.next?.lines ?? [])] : [];
    expect(lines.length).toBeGreaterThan(0);
    for (const line of lines) expect(ru, line.labelKey).toHaveProperty([line.labelKey]);
    // A demolished building no longer answers: the drawer closes.
    const gone = idAt(2, 4);
    loop.enqueue({ kind: "demolishArea", x0: 2, y0: 4, x1: 2, y1: 4 });
    expect(bridge.inspect?.({ kind: "building", id: gone })).toBeNull();
    expect(bridge.inspect?.({ kind: "walker", id: 12345 })).toBeNull();
  });

  it("answers for a plot and a store", () => {
    const { bridge, loop, sim } = setup({}, true);
    const idAt = (x: number, y: number): number => sim.view.grid.layers.occupant[y * sim.view.grid.width + x] ?? -1;
    loop.enqueue({ kind: "placeRoad", road: "road_dirt", path: rowPath(1, 9, 3) });
    loop.enqueue({ kind: "placePlot", building: "flood_plot", x0: 10, y0: 0, x1: 11, y1: 3 });
    loop.enqueue({ kind: "placeBuilding", building: "granary", x: 4, y: 4 });
    const plot = bridge.inspect?.({ kind: "building", id: idAt(10, 0) });
    expect(plot).toMatchObject({ slot: "plot", tiles: 8, stateKey: "ui.inspector.plot.state.idle", cropKey: "good.barley.name" });
    const factors = plot?.slot === "plot" ? plot.factors : null;
    expect(factors?.fertility).toBeGreaterThanOrEqual(0);
    expect(factors?.fertility).toBeLessThanOrEqual(100);
    expect(bridge.inspect?.({ kind: "building", id: idAt(4, 4) })).toMatchObject({ slot: "building", stock: [] });
  });

  it("offers to follow the townsperson whose house a click opened, and to stop", () => {
    const { bridge, loop, sim } = setup();
    loop.enqueue({ kind: "placeRoad", road: "road_dirt", path: rowPath(1, 8, 3) });
    loop.enqueue({ kind: "placeBuilding", building: "house_lot", x: 2, y: 4 });
    sim.step();
    const id = sim.view.buildings.idAt(0);
    expect(bridge.inspect?.({ kind: "building", id })).toMatchObject({ slot: "house", actions: ["turn", "demolish"] });
    const person = { kind: "building", id, resident: 1 } as const;
    expect(bridge.inspect?.(person)).toMatchObject({ slot: "house", actions: ["follow", "turn", "demolish"] });
    bridge.setFollowed(person);
    expect(bridge.inspect?.(person)).toMatchObject({ following: true });
    expect(bridge.inspect?.({ ...person, resident: 2 })).not.toHaveProperty("following");
  });

  it("answers for a walker with its role and its home", () => {
    const { bridge, loop, sim } = setup({ carriesKey: (kind, loaded) => `street.thing.${kind}.${loaded ? "loaded" : "empty"}` });
    loop.enqueue({ kind: "placeRoad", road: "road_dirt", path: rowPath(1, 8, 3) });
    loop.enqueue({ kind: "placeBuilding", building: "watch_post", x: 2, y: 4 });
    const walkers = sim.view.walkers;
    for (let tick = 0; tick < 4000 && walkers.count === 0; tick++) sim.step();
    expect(walkers.count).toBeGreaterThan(0);
    let slot = 0;
    while (walkers.alive[slot] !== 1) slot += 1;
    const id = walkers.idAt(slot);
    const answer = bridge.inspect?.({ kind: "walker", id });
    expect(answer).toMatchObject({ slot: "walker", titleKey: "walker.warden.name", roleKey: "walker.warden.name", load: { goodKey: null, amount: 0 }, targetKey: "ui.inspector.walker.round", actions: ["follow"] });
    expect(answer?.slot === "walker" ? answer.home : null).toEqual({ nameKey: "building.watch_post.name", ref: { kind: "building", id: walkers.ownerOf(slot) } });
    // The figure has a pole and a bucket: the panel names them instead of "carries nothing".
    expect(answer?.slot === "walker" ? answer.carriesKey : null).toBe("street.thing.warden.empty");
    bridge.setFollowed({ kind: "walker", id });
    expect(bridge.inspect?.({ kind: "walker", id })).toMatchObject({ following: true });
    // And the post names the walker it has out.
    const post = bridge.inspect?.({ kind: "building", id: walkers.ownerOf(slot) });
    expect(post?.slot === "building" ? post.walker : null).toEqual({ nameKey: "walker.warden.name", ref: { kind: "walker", id } });
  });
});

describe("what the first-time player found: panels (docs/playtest/browser-round-1/first-time-player.md)", () => {
  const idAt = (sim: ReturnType<typeof testSim>, x: number, y: number): number => sim.view.grid.layers.occupant[y * sim.view.grid.width + x] ?? -1;

  it("D-9: a well's panel says what it does, how far it reaches and how many houses it serves", () => {
    const { bridge, loop, sim } = setup({}, true);
    loop.enqueue({ kind: "placeRoad", road: "road_dirt", path: rowPath(1, 8, 3) });
    loop.enqueue({ kind: "placeBuilding", building: "well", x: 6, y: 5 });
    const radius = content.buildings.find((kind) => kind.id === "well")?.water?.radius;
    const well = { kind: "building", id: idAt(sim, 6, 5) } as const;
    // Before: title and the demolish button, and nothing between them.
    expect(bridge.inspect?.(well)).toMatchObject({
      slot: "building", titleKey: "building.well.name", workers: { have: 0, need: 0 }, walker: null,
      purposeKey: "ui.inspector.building.waterSource", purposeParams: { reach: { key: "guide.span.tiles", count: radius } }, housesServed: 0,
    });
    loop.enqueue({ kind: "placeLots", building: "house_lot", x0: 2, y0: 4, x1: 5, y1: 5 });
    expect(bridge.inspect?.(well)).toMatchObject({ housesServed: 2 });
    // A building that is no water source has neither line.
    loop.enqueue({ kind: "placeBuilding", building: "watch_post", x: 7, y: 1 });
    const post = bridge.inspect?.({ kind: "building", id: idAt(sim, 7, 1) });
    expect(post).not.toHaveProperty("purposeKey");
    expect(post).not.toHaveProperty("housesServed");
    for (const key of ["ui.inspector.building.waterSource", "ui.inspector.building.serves", "ui.inspector.building.servesNone"]) expect(ru).toHaveProperty([key]);
  });

  it("D-8: the tile of the valley's entry answers with the entry's own name and note, not as open ground", () => {
    const { bridge, sim } = setup({}, true);
    const width = sim.view.grid.width;
    const entry = { x: sim.view.entryTile % width, y: Math.floor(sim.view.entryTile / width) };
    expect(bridge.inspect?.({ kind: "tile", ...entry })).toMatchObject({
      slot: "tile", titleKey: "guide.entry.name", noteKey: "guide.entry.note", terrainKey: "terrain.land.name", ...entry,
    });
    const other = bridge.inspect?.({ kind: "tile", x: entry.x + (entry.x + 3 < width ? 3 : -3), y: entry.y });
    expect(other).toMatchObject({ titleKey: "terrain.land.name" });
    expect(other).not.toHaveProperty("noteKey");
  });

  it("D-2: a plot whose crop stays names the granary's own cause and links to the granary", () => {
    const sim = createSim(content, mapFromRows("bridge-stuck", Array.from({ length: 12 }, () => `${".".repeat(14)}ffff~~`)), { id: "bridge-strict", startFunds: 3000, firstFloodStrength: 0, floodWeights: [1, 0, 0, 0, 0] } as never, 7);
    const { bridge, loop, run } = setup({}, false, sim);
    loop.enqueue({ kind: "placeRoad", road: "road_dirt", path: rowPath(1, 13, 6) });
    loop.enqueue({ kind: "placeLots", building: "house_lot", x0: 8, y0: 4, x1: 11, y1: 5 });
    loop.enqueue({ kind: "placeBuilding", building: "well", x: 12, y: 4 });
    loop.enqueue({ kind: "placePlot", building: "flood_plot", x0: 14, y0: 5, x1: 17, y1: 8 });
    // One free row between the granary and the road.
    loop.enqueue({ kind: "placeBuilding", building: "granary", x: 3, y: 8 });
    loop.setSpeed(4);
    const plot = (): number => idAt(sim, 14, 5);
    const reason = () => {
      const answer = bridge.inspect?.({ kind: "building", id: plot() });
      return answer?.slot === "plot" ? answer.reason : null;
    };
    for (let day = 0; day < 2 * content.calendar.daysPerMonth * content.calendar.months.length && reason()?.key !== "report.cart.storeNoRoad"; day++) {
      run(content.calendar.ticksPerDay * content.calendar.tickMs / 4, content.calendar.tickMs / 4);
    }
    const granary = idAt(sim, 3, 8);
    expect(sim.view.buildings.report(sim.view.buildings.slotOf(plot()))).toBe("report.cart.nowhere");
    // Before: "no store has room" here, "nobody to work" on the card, "no road" on the granary.
    expect(reason()).toEqual({ key: "report.cart.storeNoRoad", showMe: { select: { kind: "building", id: granary } } });
    expect(bridge.inspect?.({ kind: "building", id: granary })).toMatchObject({ reason: { key: "report.noRoad" } });
  });
});

describe("the purse, the people and the plot's promise in the sample (browser round 1: efficiency player D-2, D-3; evening builder D-8)", () => {
  const ROWS = Array.from({ length: 12 }, () => "..............ffff~~");
  const strict = (funds: number) => createSim(content, mapFromRows("bridge-strict", ROWS), { id: "bridge-strict", startFunds: funds } as never, 7);

  it("a sandbox city has no purse to speak of; a city with a purse says what is owed and what is left to the Council's limit", () => {
    expect(setup().last().purse).toBeNull();
    const { loop, last, bridge } = setup({}, true, strict(15));
    const limit = -content.economy.debtLimit;
    // This mission's file names no yearly allowance; its town earns nothing of its own (D_reference_book).
    expect(last().purse).toEqual({ owed: 0, limit, left: 15 + limit, gift: content.economy.rescueGift, allowance: 0, stock: true, selective: false, next: null });
    // Bought in a pause: the purse stands below zero at once, and the sample says so before any tick.
    loop.enqueue({ kind: "placeBuilding", building: "well", x: 12, y: 4 });
    loop.frame();
    bridge.sampleNow();
    expect(last().funds).toBe(-5);
    expect(last().purse).toEqual({ owed: 5, limit, left: limit - 5, gift: content.economy.rescueGift, allowance: 0, stock: true, selective: false, next: null });
  });

  it("a mission that pays for deeds names the next one with how far the town is, and marks per building what cannot be paid", () => {
    const well = content.buildings.findIndex((kind) => kind.id === "well");
    const { loop, last, bridge } = setup({}, true, createSim(content, mapFromRows("bridge-strict", ROWS), {
      id: "bridge-deeds", startFunds: 9, debtLimit: -100, debtOnlyFor: [well], rescueGift: 0, yearlyAllowance: 130,
      councilSteps: [{ kind: "watered", atLeast: 10, rings: 70 }, { kind: "population", atLeast: 50, rings: 90 }],
    } as never, 7));
    expect(last().purse).toMatchObject({ owed: 0, limit: 100, left: 109, gift: 0, selective: true, next: { key: "council.next.watered", params: { target: 10, amount: 70 }, current: 0, target: 10 } });
    const unmet = (id: string): unknown => last().build?.categories.flatMap((category) => category.entries).find((entry) => entry.choice.id === id)?.unmet;
    expect(unmet("well")).toEqual([]);
    expect(unmet("house_lot")).toEqual([{ key: "ui.tray.unmet.funds", params: { missing: 1 } }]);
    expect(unmet("road_dirt")).toEqual([]);
    loop.enqueue({ kind: "placeBuilding", building: "well", x: 12, y: 4 });
    loop.frame();
    bridge.sampleNow();
    // In debt nothing but the lent-for kinds can be bought: what is missing counts the debt as well.
    expect(unmet("road_dirt")).toEqual([{ key: "ui.tray.unmet.funds", params: { missing: 14 } }]);
    expect(unmet("well")).toEqual([]);
  });

  it("counts who came and who left in the game month, and names the rule's inputs and the one thing that would bring more", () => {
    const { loop, last, run, sim } = setup({}, false, strict(3000));
    expect(last().people).toMatchObject({ came: 0, left: 0, holdKey: "ui.people.hold.noLots", raiseKey: "ui.people.raise.lots", minMood: content.housing.migrationMinMood, maxFamilies: content.housing.migrationMaxFamiliesPerMonth });
    loop.enqueue({ kind: "placeRoad", road: "road_dirt", path: rowPath(2, 12, 6) });
    loop.enqueue({ kind: "placeLots", building: "house_lot", x0: 2, y0: 4, x1: 3, y1: 5 });
    loop.setSpeed(4);
    const monthMs = (content.calendar.tickMs / 4) * content.calendar.ticksPerDay * content.calendar.daysPerMonth;
    // The first family comes in the first month.
    for (let i = 0; i < 40 && sim.view.city().population === 0; i++) run(monthMs / 20, content.calendar.tickMs / 4);
    const people = last().people;
    expect(sim.view.city().population).toBeGreaterThan(0);
    expect(people?.came).toBe(sim.view.city().population);
    expect(people?.left).toBe(0);
    expect(people?.mood).toBe(sim.view.city().mood);
    expect(people?.familiesIfMonthBegan).toBe(sim.view.arrivals().ifMonthBegan);
    expect(people?.daysToMonth).toBe(content.calendar.daysPerMonth - sim.view.date().dayIndex);
    // The house stands far from any well: water is what weighs most on the mood.
    expect(people).toMatchObject({ raiseKey: "ui.people.raise.water", raiseParams: { count: sim.view.city().dryResidents } });
    // One family short of the most: no advice about a mood that is as good as it needs to be.
    const { migrationMaxFamiliesPerMonth: max } = content.housing;
    const answer = sim.view.arrivals();
    const spy = vi.spyOn(sim.view, "arrivals").mockReturnValue({ ...answer, hold: "mood", ifMonthBegan: max - 1 });
    run(monthMs / 20, content.calendar.tickMs / 4);
    expect(last().people).toMatchObject({ holdKey: "ui.people.hold.near", holdParams: { max }, raiseKey: "ui.people.raise.wait" });
    spy.mockReturnValue({ ...answer, hold: "mood", ifMonthBegan: max - 2 });
    run(monthMs / 20, content.calendar.tickMs / 4);
    expect(last().people?.holdKey).toBe("ui.people.hold.mood");
    spy.mockRestore();
    // A new month starts the count again.
    run(monthMs, content.calendar.tickMs / 4);
    run(monthMs, content.calendar.tickMs / 4);
    expect((last().people?.came ?? 0) + (last().people?.left ?? 0)).toBeLessThanOrEqual(sim.view.city().population + 8);
    for (const key of ["lots", "wetLots", "water", "food", "work", "none", "noOne", "wait"]) expect((ru as Record<string, string>)[`ui.people.raise.${key}`], key).toBeDefined();
    for (const key of ["lost", "food", "water", "lowMood", "noLots", "fewLots", "dryLots", "dryLots.some", "mood", "near", "limit"]) expect((ru as Record<string, string>)[`ui.people.hold.${key}`], key).toBeDefined();
  });

  it("with lots enough and nobody yet, it says when the first come", () => {
    const { loop, last, sim } = setup({}, true, strict(3000));
    loop.enqueue({ kind: "placeRoad", road: "road_dirt", path: rowPath(2, 12, 6) });
    loop.enqueue({ kind: "placeLots", building: "house_lot", x0: 2, y0: 4, x1: 11, y1: 5 });
    loop.frame();
    expect(last().people).toMatchObject({ holdKey: null, raiseKey: "ui.people.raise.noOne", familiesIfMonthBegan: sim.view.arrivals().ifMonthBegan, familiesOnTheWay: 0 });
    expect(last().people?.familiesIfMonthBegan).toBeGreaterThan(0);
  });

  it("families who came with the founding wait for lots and for no month (mission 2)", async () => {
    const own = await loadContentFor("m02_clay_and_reed");
    const mission = own.missions[0] as MissionSpec;
    const sim = createSim(own, mapFromRows("bridge-strict", ROWS), { ...mission, id: "bridge-founders" } as never, 7);
    const { last, loop } = setup({ content: own, mission }, true, sim);
    expect(last().people).toMatchObject({ familiesDue: mission.foundingFamilies, founders: true, holdKey: null, raiseKey: "ui.people.raise.founders" });
    // With lots by a road they are on their way day by day: nothing is said of the start of a month (breaker D-11 of mission 2).
    loop.enqueue({ kind: "placeRoad", road: "road_dirt", path: rowPath(0, 13, 6) });
    loop.enqueue({ kind: "placeLots", building: "house_lot", x0: 4, y0: 4, x1: 11, y1: 5 });
    loop.frame();
    expect(sim.view.city().vacancy).toBeGreaterThan(0);
    expect(last().people).toMatchObject({ familiesDue: mission.foundingFamilies, founders: true, holdKey: null, raiseKey: "ui.people.raise.founders.go" });
  });

  it("when every place is taken, free places are the one thing", () => {
    const { loop, last, run, sim } = setup({}, false, strict(3000));
    loop.enqueue({ kind: "placeRoad", road: "road_dirt", path: rowPath(2, 13, 6) });
    loop.enqueue({ kind: "placeLots", building: "house_lot", x0: 11, y0: 4, x1: 12, y1: 5 });
    loop.enqueue({ kind: "placeBuilding", building: "well", x: 13, y: 4 });
    loop.setSpeed(4);
    const monthMs = (content.calendar.tickMs / 4) * content.calendar.ticksPerDay * content.calendar.daysPerMonth;
    for (let i = 0; i < 8 && (sim.view.city().population === 0 || sim.view.city().vacancy > 0); i++) run(monthMs, content.calendar.tickMs / 4);
    expect([sim.view.city().population > 0, sim.view.city().vacancy]).toEqual([true, 0]);
    expect(last().people).toMatchObject({ raiseKey: "ui.people.raise.lots", holdKey: "ui.people.hold.noLots", familiesIfMonthBegan: 0 });
  });

  it("the building that cuts a street says so in its own panel, as the card that leads to it does; with the street mended, or beside it, it says nothing", () => {
    const rows = Array.from({ length: 20 }, () => ".".repeat(40));
    const { sim, loop, bridge } = setup({}, true, createSim(content, mapFromRows("bridge-street", rows), { id: "bridge-street" }, 7));
    const wall = [1, 2, 3, 4].flatMap((step) => [10 - step, 10 + step]).map((y) => ({ kind: "placeBuilding" as const, building: "food_stall", x: 20, y }));
    for (const command of [
      { kind: "placeRoad" as const, road: "road_dirt", path: rowPath(0, 19, 10) }, { kind: "placeRoad" as const, road: "road_dirt", path: rowPath(21, 39, 10) },
      { kind: "placeBuilding" as const, building: "well", x: 20, y: 10 }, { kind: "placeBuilding" as const, building: "well", x: 5, y: 9 }, ...wall,
      { kind: "placeBuilding" as const, building: "granary", x: 0, y: 11 }, { kind: "placeBuilding" as const, building: "food_stall", x: 37, y: 11 },
      { kind: "devFillStorage" as const, x: 0, y: 11, good: "barley" },
    ]) loop.enqueue(command);
    loop.frame();
    const idAt = (x: number, y: number): number => sim.view.grid.layers.occupant[y * sim.view.grid.width + x] ?? -1;
    const notes = (x: number, y: number): unknown => (bridge.inspect?.({ kind: "building", id: idAt(x, y) }) as { notes?: unknown } | null)?.notes;
    expect(notes(20, 10)).toEqual([{ key: "herald.haul.advice.apart.building", params: { building: { key: "building.well.name" } }, warn: true }]);
    expect(notes(5, 9)).toBeUndefined();
    const well = idAt(20, 10);
    // The wall is opened beside the well: a way round it.
    loop.enqueue({ kind: "demolishArea", x0: 20, y0: 9, x1: 20, y1: 9 });
    loop.enqueue({ kind: "placeRoad", road: "road_dirt", path: [19, 10, 19, 9, 20, 9, 21, 9, 21, 10] });
    loop.frame();
    expect((bridge.inspect?.({ kind: "building", id: well }) as { notes?: unknown } | null)?.notes).toBeUndefined();
  });

  it("the plot's card carries the largest side, and no other card does", () => {
    const { last } = setup();
    const entries = last().build?.categories.flatMap((category) => category.entries) ?? [];
    const largest = content.buildings.find((kind) => kind.id === "flood_plot")?.plot?.maxSide;
    expect(entries.filter((entry) => entry.maxSide !== undefined).map((entry) => [entry.choice.id, entry.maxSide])).toEqual([["flood_plot", largest]]);
  });

  it("a plot in a town of nobody promises nothing, names the yield of a full crew apart, the hands it would get, the flood and the missing granary", () => {
    const { loop, bridge } = setup({}, true, strict(3000));
    loop.enqueue({ kind: "placeRoad", road: "road_dirt", path: rowPath(2, 13, 6) });
    loop.enqueue({ kind: "placePlot", building: "flood_plot", x0: 14, y0: 2, x1: 17, y1: 5 });
    loop.frame();
    const strictView = bridge.inspect?.({ kind: "building", id: 0 });
    expect(strictView).toMatchObject({ slot: "plot", expectedYield: 0, feeds: 0, hands: { have: 0, need: 4, idle: true }, factors: { staffing: 0 } });
    if (strictView?.slot !== "plot") throw new Error("not a plot");
    expect(strictView.yieldAtFullCrew).toBeGreaterThanOrEqual(0);
    const notes = (strictView.notes ?? []).map((note) => note.key);
    expect(notes[0]?.startsWith("ui.flood.plot.year.")).toBe(true);
    expect(notes).toContain("ui.inspector.plot.note.noStore");
    // With a granary by the road the last note goes.
    loop.enqueue({ kind: "placeBuilding", building: "granary", x: 4, y: 7 });
    loop.frame();
    const after = bridge.inspect?.({ kind: "building", id: 0 });
    expect(after?.slot === "plot" ? (after.notes ?? []).map((note) => note.key) : []).not.toContain("ui.inspector.plot.note.noStore");
  });

  it("browser round 2, first-time player D-1: a plot's panel says why fertility falls and what to do, with the rules' own numbers; as a warning where the flood does not come every year", () => {
    // Two columns at the Generous peak and two at the Fair peak; floods are Fair or Generous, so the lower pair is covered every year.
    const strengths = content.flood.strengths;
    const peak = (id: string): number => content.flood.lowWaterLevel + (strengths.find((strength) => strength.id === id)?.peakLevelSteps ?? 0);
    const map = mapFromRows("bridge-bands", ROWS);
    const height = Uint8Array.from(map.layers.height);
    for (let y = 0; y < map.height; y++) [peak("generous"), peak("generous"), peak("fair"), peak("fair")].forEach((level, i) => (height[y * map.width + 14 + i] = level));
    const sim = createSim(content, { ...map, layers: { ...map.layers, height } }, {
      id: "bridge-bands", startFunds: 3000, firstFloodStrength: strengths.findIndex((strength) => strength.id === "fair"),
      floodWeights: strengths.map((strength) => ({ fair: 5, generous: 3 } as Record<string, number>)[strength.id] ?? 0),
    } as never, 7);
    const { loop, bridge } = setup({}, true, sim);
    loop.enqueue({ kind: "placeRoad", road: "road_dirt", path: rowPath(2, 17, 6) });
    loop.enqueue({ kind: "placePlot", building: "flood_plot", x0: 14, y0: 4, x1: 15, y1: 5 });
    loop.enqueue({ kind: "placePlot", building: "flood_plot", x0: 16, y0: 4, x1: 17, y1: 5 });
    loop.frame();
    const idAt = (x: number, y: number): number => sim.view.grid.layers.occupant[y * sim.view.grid.width + x] ?? -1;
    const notesOf = (x: number): { key: string; params?: unknown; warn?: boolean }[] => {
      const panel = bridge.inspect?.({ kind: "building", id: idAt(x, 4) });
      return panel?.slot === "plot" ? [...(panel.notes ?? [])] : [];
    };
    expect(idAt(14, 4)).toBeGreaterThanOrEqual(0);
    expect(idAt(16, 4)).toBeGreaterThanOrEqual(0);
    const numbers = { spend: content.buildings.find((kind) => kind.plot !== null)?.plot?.harvestSpendPercent, keep: content.flood.fertilityCarryOverPercent };
    expect(numbers.spend).toBeGreaterThan(0);
    expect(notesOf(14).find((note) => note.key.startsWith("ui.inspector.plot.note.silt"))).toEqual({ key: "ui.inspector.plot.note.silt.unsure", params: numbers, warn: true });
    expect(notesOf(16).find((note) => note.key.startsWith("ui.inspector.plot.note.silt"))).toEqual({ key: "ui.inspector.plot.note.silt.sure", params: numbers });
    for (const texts of [ru, en] as Record<string, string>[]) {
      for (const key of ["ui.inspector.plot.note.silt.sure", "ui.inspector.plot.note.silt.unsure"]) {
        expect(texts[key], key).toContain("{spend}");
      }
      expect(texts["ui.inspector.plot.note.silt.unsure"]).toContain("{keep}");
    }
  });

  it("browser round 2, breaker D-7: a stall whose buyer found the granary empty is not 'idle, goods missing' while it holds goods itself; it says that it hands out its last stock", () => {
    const sim = createSim(content, mapFromRows("bridge-strict", ROWS), { id: "bridge-grain", startFunds: 3000, councilGrain: 20 } as never, 7);
    const { loop, bridge, run } = setup({}, false, sim);
    loop.enqueue({ kind: "placeRoad", road: "road_dirt", path: rowPath(2, 13, 6) });
    loop.enqueue({ kind: "placeLots", building: "house_lot", x0: 8, y0: 4, x1: 13, y1: 5 });
    loop.enqueue({ kind: "placeBuilding", building: "well", x: 13, y: 3 });
    loop.enqueue({ kind: "placeBuilding", building: "granary", x: 3, y: 7 });
    loop.enqueue({ kind: "placeBuilding", building: "food_stall", x: 8, y: 7 });
    loop.setSpeed(4);
    const b = sim.view.buildings;
    const slotOfKind = (id: string): number => {
      for (let slot = 0; slot < b.slots; slot++) if (b.alive[slot] === 1 && content.buildings[b.kind[slot] ?? -1]?.id === id) return slot;
      return -1;
    };
    const dayMs = (content.calendar.tickMs / 4) * content.calendar.ticksPerDay;
    const stall = (): number => slotOfKind("food_stall");
    const panel = (): unknown => bridge.inspect?.({ kind: "building", id: b.idAt(stall()) });
    // Until the buyer has fetched the Council's grain and come back from an empty granary while the stall still holds some.
    let seen = false;
    for (let day = 0; day < 6 * content.calendar.daysPerMonth && !seen; day++) {
      run(dayMs, content.calendar.tickMs / 4);
      seen = stall() >= 0 && b.report(stall()) === "report.store.nothing" && b.stockTotal(stall()) > 0;
    }
    expect(seen).toBe(true);
    expect(panel()).toMatchObject({ slot: "building", reason: null, purposeKey: "ui.inspector.vendor.lastStock" });
    expect((panel() as { stateKey: string | null }).stateKey).not.toBe("ui.inspector.state.idle");
    expect((panel() as { stock: { amount: number }[] }).stock[0]?.amount).toBeGreaterThan(0);
    // When the stall is empty too, the panel names what is missing: no granary holds food.
    for (let day = 0; day < 12 * content.calendar.daysPerMonth && b.stockTotal(stall()) > 0; day++) run(dayMs, content.calendar.tickMs / 4);
    expect(b.stockTotal(stall())).toBe(0);
    if (b.report(stall()) === "report.store.nothing") {
      expect(panel()).toMatchObject({ reason: { key: "report.supply.noStore" } });
      expect(panel()).not.toHaveProperty("purposeKey");
    }
    for (const texts of [ru, en] as Record<string, string>[]) expect(texts["ui.inspector.vendor.lastStock"]).toBeDefined();
  });
});
