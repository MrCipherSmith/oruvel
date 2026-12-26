// Guidance joined to a running town: the letter, the guide, the entry's name, the Herald's
// cards with "show me", the answer about a house, and what a save keeps.
import type { MissionSpec } from "@rc/content";
import { createSim } from "@rc/sim-core";
import type { GuidanceSample, SelectionRef } from "@rc/ui";
import { describe, expect, it } from "vitest";

import { createGameLoop } from "../loop/gameLoop";
import { content, fakeClock, manualFrames, mapFromRows, rowPath, testSim } from "../loop/testSupport";
import { createGuidance, type GuidanceOptions } from "./guidance";

const mission = content.missions[0] as MissionSpec;
const rows = Array.from({ length: 16 }, () => `${".".repeat(26)}ffff~~`);
const TICK_MS = content.calendar.tickMs;

function setup(options: Partial<GuidanceOptions> = {}) {
  const sim = testSim(mapFromRows("guidance-test", rows));
  const clock = fakeClock();
  const loop = createGameLoop({ sim, clock, scheduler: manualFrames(), tickMs: TICK_MS });
  const moved: { x: number; y: number }[] = [];
  const selected: (SelectionRef | null)[] = [];
  const guidance = createGuidance({
    view: sim.view, content, mission, loop, clock, continued: false,
    moveView: (x, y) => moved.push({ x, y }),
    select: (selection) => selected.push(selection),
    ...options,
  });
  const samples: GuidanceSample[] = [];
  guidance.subscribe((sample) => samples.push(sample));
  /** Game days at 4x: a frame a tick. */
  const days = (count: number): void => {
    loop.setSpeed(4);
    for (let tick = 0; tick < count * content.calendar.ticksPerDay; tick++) {
      clock.advance(TICK_MS / 4);
      loop.frame();
    }
  };
  /** Seconds in a paused game: the Herald's card has real time. */
  const seconds = (count: number): void => {
    loop.setPaused(true);
    for (let i = 0; i < count * 10; i++) {
      clock.advance(100);
      loop.frame();
    }
    loop.setPaused(false);
  };
  const last = (): GuidanceSample => samples[samples.length - 1] as GuidanceSample;
  return { sim, clock, loop, guidance, samples, moved, selected, days, seconds, last };
}

describe("the Council's letter", () => {
  it("is open in a new city and names the mission's two goals in numbers", () => {
    const { last } = setup();
    const letter = last().letter;
    expect(letter).toMatchObject({ open: true, titleKey: mission.titleKey, bodyKey: "mission.m01_first_furrow.letter" });
    const population = mission.goals.find((goal) => goal.kind === "population");
    const stock = mission.goals.find((goal) => goal.kind === "stock");
    expect(letter?.bodyParams).toEqual({ residents: population?.atLeast, stock: stock?.atLeast });
    expect(letter?.goals.map((goal) => goal.target)).toEqual([population?.atLeast, stock?.atLeast]);
  });

  it("gets out of the way when the map is pressed, and can be opened again", () => {
    const { guidance, last } = setup();
    guidance.mapPressed();
    expect(last().letter?.open).toBe(false);
    guidance.setLetterOpen(true);
    expect(last().letter?.open).toBe(true);
  });

  it("is not shown again in a city that came from a save", () => {
    expect(setup({ continued: true }).last().letter?.open).toBe(false);
  });
});

describe("the guide", () => {
  it("follows the town as it is built, and can be put away", () => {
    const { sim, loop, guidance, last } = setup();
    expect(last().guide).toMatchObject({ current: "road", dismissed: false });
    loop.setPaused(true);
    loop.enqueue({ kind: "placeRoad", road: "road_dirt", path: rowPath(2, 24, 8) });
    loop.frame();
    expect(Array.from(sim.view.grid.layers.road).some((kind) => kind !== 0)).toBe(true);
    expect(last().guide?.current).toBe("lots");
    guidance.setGuideDismissed(true);
    expect(last().guide?.dismissed).toBe(true);
  });

  it("is gone once the mission is won and while the player governs on: it speaks of goals, and there are none left (D_compact_top_bar)", () => {
    const easy: MissionSpec = { ...mission, goals: [{ kind: "funds", atLeast: 1 }] };
    const sim = createSim(content, mapFromRows("guidance-won", rows), easy, 5);
    const clock = fakeClock();
    const loop = createGameLoop({ sim, clock, scheduler: manualFrames(), tickMs: TICK_MS });
    const guidance = createGuidance({ view: sim.view, content, mission: easy, loop, clock, continued: false, moveView: () => undefined, select: () => undefined });
    const samples: GuidanceSample[] = [];
    guidance.subscribe((sample) => samples.push(sample));
    const last = (): GuidanceSample => samples[samples.length - 1] as GuidanceSample;
    expect(last().guide).not.toBeNull();
    const frames = (count: number): void => {
      for (let i = 0; i < count; i++) {
        clock.advance(TICK_MS);
        loop.frame();
      }
    };
    for (let i = 0; i < 400 && sim.view.mission.status === "playing"; i++) frames(20);
    expect(sim.view.mission.status).toBe("won");
    frames(20);
    expect(last().guide).toBeNull();
    loop.enqueue({ kind: "continueMission", choice: "stayAndGovern" });
    loop.setPaused(false);
    frames(20);
    expect(sim.view.mission.status).toBe("governing");
    expect(last().guide).toBeNull();
  });

  it("starts put away where the window is too low for it, and the save keeps only what the player chose", () => {
    const low = setup({ guideStartsFolded: true });
    expect(low.last().guide).toMatchObject({ current: "road", dismissed: true });
    // Folded by the window, not by the player: the save does not say "put away".
    expect((low.guidance.saved() as { guideDismissed: boolean }).guideDismissed).toBe(false);
    low.guidance.setGuideDismissed(false);
    expect(low.last().guide?.dismissed).toBe(false);
    expect((low.guidance.saved() as { guideDismissed: boolean }).guideDismissed).toBe(false);
    low.guidance.setGuideDismissed(true);
    expect(low.last().guide?.dismissed).toBe(true);
    expect((low.guidance.saved() as { guideDismissed: boolean }).guideDismissed).toBe(true);
    // A save in which the guide was on screen opens folded all the same in a low window.
    expect(setup({ guideStartsFolded: true, saved: { guideDismissed: false } }).last().guide?.dismissed).toBe(true);
  });

  it("is not offered outside the first mission", () => {
    expect(setup({ mission: { ...mission, order: 2 } }).last().guide).toBeNull();
    expect(setup({ mission: null }).last()).toMatchObject({ guide: null, letter: null });
  });
});

describe("the valley's entry", () => {
  it("is named while the pointer rests on it, and not elsewhere", () => {
    const { sim, guidance, loop, clock, last } = setup();
    const width = sim.view.grid.width;
    const entry = { x: sim.view.entryTile % width, y: Math.floor(sim.view.entryTile / width) };
    const frame = (): void => {
      clock.advance(16);
      loop.frame();
    };
    guidance.pointerAt({ x: 300, y: 200, tile: entry });
    frame();
    expect(last().placeLabel).toEqual({ x: 300, y: 200, nameKey: "guide.entry.name", noteKey: "guide.entry.note" });
    guidance.pointerAt({ x: 500, y: 400, tile: { x: 12, y: 9 } });
    frame();
    expect(last().placeLabel).toBeNull();
    guidance.pointerAt({ x: 300, y: 200, tile: entry });
    guidance.pointerAt(null);
    frame();
    expect(last().placeLabel).toBeNull();
  });
});

describe("a townsperson under the pointer", () => {
  it("is named by the home and the errand, and not once the house is gone", () => {
    const { sim, guidance, loop, clock, last } = setup();
    const frame = (): void => {
      clock.advance(16);
      loop.frame();
    };
    loop.setPaused(true);
    loop.enqueue({ kind: "placeRoad", road: "road_dirt", path: rowPath(4, 8, 4) });
    loop.enqueue({ kind: "placeBuilding", building: "house_lot", x: 5, y: 5 });
    const house = sim.view.grid.layers.occupant[5 * sim.view.grid.width + 5] ?? -1;
    expect(house).toBeGreaterThanOrEqual(0);
    const tile = { x: 7, y: 5 };
    guidance.pointerAt({ x: 300, y: 200, tile, resident: { house, child: false, doing: "toWell" } });
    frame();
    const home = { key: content.housing.tiers[0]?.nameKey };
    expect(last().placeLabel).toEqual({ x: 300, y: 200, nameKey: "street.resident.name", nameParams: { home }, noteKey: "street.doing.toWell" });
    guidance.pointerAt({ x: 300, y: 200, tile, resident: { house, child: true, doing: "toWell" } });
    frame();
    expect(last().placeLabel).toMatchObject({ nameKey: "street.child.name" });
    guidance.pointerAt({ x: 300, y: 200, tile, resident: { house: house + 1000, child: false, doing: "toWell" } });
    frame();
    expect(last().placeLabel).toBeNull();
  });
});

describe("the Herald in a running town", () => {
  const dryTown = (context: ReturnType<typeof setup>): void => {
    context.loop.enqueue({ kind: "placeRoad", road: "road_dirt", path: rowPath(2, 24, 8) });
    context.loop.enqueue({ kind: "placeLots", building: "house_lot", x0: 4, y0: 6, x1: 5, y1: 7 });
  };

  it("shows a card when a family leaves, says why, and leads to the house", () => {
    const context = setup();
    dryTown(context);
    const leftLine = () => context.last().herald.log.find((entry) => entry.topic === "left.noWaterNoFood");
    for (let day = 0; day < content.calendar.daysPerMonth * (content.housing.abandonMonths + 2) && leftLine() === undefined; day++) context.days(1);
    const line = leftLine();
    expect(line).toMatchObject({ severity: "warning", textKey: "herald.left.noWaterNoFood", adviceKey: "herald.advice.noWaterNoFood.far", hasPlace: true });
    // The warning "its people will leave" is over when they have left; it is in the log.
    expect(context.last().herald.log.find((entry) => entry.topic === "houseDry")).toMatchObject({ over: true });
    // The card that stood when they left has its time to the end; theirs comes after it.
    for (let waited = 0; waited < 10 && context.last().herald.card?.id !== line?.id; waited++) context.seconds(1);
    expect(context.last().herald.card?.id).toBe(line?.id);
    // It is counted by the bell when it goes there, five seconds later.
    const before = context.last().herald.unread;
    context.seconds(5);
    expect([context.last().herald.card, context.last().herald.unread]).toEqual([null, before + 1]);

    context.guidance.showLine(line?.id ?? -1);
    expect(context.moved).toEqual([{ x: 4, y: 6 }]);
    expect(context.selected).toEqual([{ kind: "building", id: context.sim.view.buildings.idAt(0) }]);

    // Who went to the place has read of it.
    context.seconds(1);
    expect(context.last().herald.unread).toBe(before);

    context.guidance.showLog(true);
    expect(context.last().herald.unread).toBe(0);
    expect(context.last().herald.log.filter((entry) => entry.fresh === true)).toHaveLength(before);
  });

  it("answers about a house: its people will leave, and for how long it has been so", () => {
    const context = setup();
    dryTown(context);
    context.days(content.calendar.daysPerMonth + 6);
    const id = context.sim.view.buildings.idAt(0);
    const needs = context.guidance.houseNeeds(id);
    expect(needs).toMatchObject({ state: "warning", verdictKey: "guide.house.verdict.leaving", sinceKey: "guide.house.since.days" });
    expect(context.guidance.houseNeeds(9999)).toBeNull();
  });

  it("keeps its log, the guide's state and the first-time flags in the save, and takes them back", () => {
    const context = setup();
    dryTown(context);
    context.guidance.setGuideDismissed(true);
    context.days(content.calendar.daysPerMonth * 2);
    const saved: unknown = JSON.parse(JSON.stringify(context.guidance.saved()));
    const before = context.last().herald.log.map((line) => [line.topic, line.count]);
    expect(before.length).toBeGreaterThan(0);

    const clock = fakeClock();
    const loop = createGameLoop({ sim: context.sim, clock, scheduler: manualFrames(), tickMs: TICK_MS });
    const again = createGuidance({ view: context.sim.view, content, mission, loop, clock, continued: true, saved, moveView: () => undefined, select: () => undefined });
    const sample = again.sample();
    expect(sample.herald.log.map((line) => [line.topic, line.count])).toEqual(before);
    expect(sample.guide?.dismissed).toBe(true);
    // The first family is not announced a second time.
    for (let tick = 0; tick < content.calendar.ticksPerDay * 3; tick++) {
      clock.advance(TICK_MS);
      loop.frame();
    }
    expect(again.sample().herald.log.filter((line) => line.topic === "arrived.first")).toHaveLength(1);
  });

  it("a town opened without its log has what goes on in it under \"now\", and no card tells it again", () => {
    const context = setup();
    dryTown(context);
    context.days(content.calendar.daysPerMonth);
    const clock = fakeClock();
    const loop = createGameLoop({ sim: context.sim, clock, scheduler: manualFrames(), tickMs: TICK_MS });
    const again = createGuidance({ view: context.sim.view, content, mission, loop, clock, continued: true, moveView: () => undefined, select: () => undefined });
    const { herald } = again.sample();
    expect(herald.log.filter((line) => line.topic === "houseDry").map((line) => line.open)).toEqual([true]);
    expect([herald.card, herald.unread, herald.gravest]).toEqual([null, 0, "warning"]);
  });
});

describe("the clock while the Council's letter is read (first-time player D-7)", () => {
  it("stands from the first frame of a new city, and runs at the speed it had when the letter is closed", () => {
    const sim = testSim(mapFromRows("guidance-test", rows));
    const clock = fakeClock();
    const loop = createGameLoop({ sim, clock, scheduler: manualFrames(), tickMs: TICK_MS });
    loop.setSpeed(2);
    // Before: the town ran 21 days behind the letter.
    expect(loop.paused).toBe(false);
    const guidance = createGuidance({ view: sim.view, content, mission, loop, clock, continued: false, time: loop, moveView: () => undefined, select: () => undefined });
    expect(guidance.sample().letter?.open).toBe(true);
    expect(loop.paused).toBe(true);
    const frames = (count: number): void => {
      for (let i = 0; i < count; i++) {
        clock.advance(TICK_MS);
        loop.frame();
      }
    };
    frames(50);
    expect(sim.view.tick).toBe(0);
    guidance.setLetterOpen(false);
    expect(loop.paused).toBe(false);
    expect(loop.speed).toBe(2);
    frames(10);
    expect(sim.view.tick).toBeGreaterThan(0);

    // Opened again from the Goals: it stands again, and goes on when the map is pressed.
    guidance.setLetterOpen(true);
    const at = sim.view.tick;
    expect(loop.paused).toBe(true);
    frames(20);
    expect(sim.view.tick).toBe(at);
    guidance.mapPressed();
    expect(guidance.sample().letter?.open).toBe(false);
    expect(loop.paused).toBe(false);
  });

  it("does not start a clock the player had stopped, and stops nothing in a city that came from a save", () => {
    const { loop, guidance } = setup({ continued: true });
    const sim = testSim(mapFromRows("guidance-test", rows));
    const clock = fakeClock();
    const own = createGameLoop({ sim, clock, scheduler: manualFrames(), tickMs: TICK_MS });
    const saved = createGuidance({ view: sim.view, content, mission, loop: own, clock, continued: true, time: own, moveView: () => undefined, select: () => undefined });
    expect(own.paused).toBe(false);
    own.setPaused(true);
    saved.setLetterOpen(true);
    saved.setLetterOpen(false);
    expect(own.paused).toBe(true);
    // Without a clock to stop (the guide's own tests) the letter opens and closes as before.
    guidance.setLetterOpen(true);
    expect(loop.paused).toBe(false);
  });
});

describe("one count of houses without water on the whole screen (breaker D-5, first-time player D-3)", () => {
  it("the guide's line, the Herald's card and the houses' own panels agree, and follow the map while the clock stands", () => {
    const context = setup();
    const { sim, loop, guidance, last, clock } = context;
    loop.enqueue({ kind: "placeRoad", road: "road_dirt", path: rowPath(2, 24, 8) });
    // Six lots, none with water: four beyond any well, two that a well could reach. The one well stands too far south of them.
    // One of the two is marked first, so that people live in it: an empty lot alone does not hold the line about water while others are free.
    loop.enqueue({ kind: "placeLots", building: "house_lot", x0: 18, y0: 6, x1: 19, y1: 7 });
    loop.enqueue({ kind: "placeLots", building: "house_lot", x0: 4, y0: 6, x1: 11, y1: 7 });
    loop.enqueue({ kind: "placeLots", building: "house_lot", x0: 20, y0: 6, x1: 21, y1: 7 });
    loop.enqueue({ kind: "placeBuilding", building: "well", x: 24, y: 14 });
    context.days(content.calendar.daysPerMonth * 2);

    const panels = (): { withoutWater: number; lived: number; dry: number } => {
      let withoutWater = 0;
      let lived = 0;
      let dry = 0;
      const b = sim.view.buildings;
      for (let slot = 0; slot < b.slots; slot++) {
        if (b.alive[slot] !== 1 || content.buildings[b.kind[slot] ?? -1]?.role !== "house") continue;
        const needs = guidance.houseNeeds(b.idAt(slot));
        const water = needs?.lines.find((need) => need.id === "water");
        if (water?.met !== false) continue;
        withoutWater += 1;
        if ((b.residents[slot] ?? 0) === 0) continue;
        lived += 1;
        if (needs?.lines.find((need) => need.id === "food")?.met === false) dry += 1;
      }
      return { withoutWater, lived, dry };
    };
    const frame = (): void => {
      clock.advance(600);
      loop.frame();
    };
    const guideCount = (): unknown => last().guide?.lineParams;
    // The open line of the log, which the card shows too.
    const card = () => last().herald.log.find((line) => line.topic === "houseDry" && line.open === true);

    frame();
    const before = panels();
    expect(before.withoutWater).toBe(6);
    expect(before.dry).toBeGreaterThanOrEqual(2);
    // Before: the line said 2 (only those a well could reach), the card a running total, the panels 6.
    expect(last().guide?.lineKey).toBe("guide.step.wellMore.far");
    expect(guideCount()).toEqual({ houses: { key: "guide.span.houses", count: before.withoutWater }, homes: before.lived, beyond: 4, near: { key: "guide.span.tiles", count: content.flood.groundwaterDistance } });
    expect(card()).toMatchObject({ count: before.dry, standing: true });

    // The clock stands; the player clears two of the far lots. All three follow at the next count.
    loop.setPaused(true);
    loop.enqueue({ kind: "demolishArea", x0: 4, y0: 6, x1: 7, y1: 7 });
    frame();
    const after = panels();
    expect(after.withoutWater).toBe(4);
    expect(after.dry).toBeLessThan(before.dry);
    expect(guideCount()).toEqual({ houses: { key: "guide.span.houses", count: 4 }, homes: after.lived, beyond: 2, near: { key: "guide.span.tiles", count: content.flood.groundwaterDistance } });
    expect(card()?.count ?? 0).toBe(after.dry);
    // The other far lots cleared and a well dug by the last two: no house is without water, and the line
    // is over at once although no game day has passed.
    loop.enqueue({ kind: "demolishArea", x0: 8, y0: 6, x1: 11, y1: 7 });
    loop.enqueue({ kind: "placeBuilding", building: "well", x: 22, y: 5 });
    frame();
    expect(panels()).toEqual({ withoutWater: 0, lived: 0, dry: 0 });
    expect(card()).toBeUndefined();
    expect(last().herald.log.some((line) => line.topic === "houseDry")).toBe(true);
    expect(last().guide?.lineKey).not.toMatch(/^guide\.step\.well/);
  });
});

describe("where the green land lies, and how the view is moved (the first-time player's worst confusions)", () => {
  it("the guide's line about lots says on which side of the screen the plain is, and the hint about the view goes once it was moved", () => {
    // The view looks at the west of the map; the plain is in the east: off the right edge.
    let centre = { x: 6, y: 8 };
    const context = setup({
      viewCentre: () => centre,
      whereOnScreen: (x, y) => ({ x: 0.5 + (x - centre.x) / 20, y: 0.5 + (y - centre.y) / 20 }),
    });
    const { loop, guidance, last, clock } = context;
    loop.setPaused(true);
    loop.enqueue({ kind: "placeRoad", road: "road_dirt", path: rowPath(2, 24, 8) });
    const frame = (): void => {
      clock.advance(600);
      loop.frame();
    };
    frame();
    expect(last().guide).toMatchObject({ current: "lots", lineKey: "guide.step.lots", lineParams: { where: { key: "guide.where.right" } }, hintKey: "guide.hint.moveView" });
    // The player moves the view to the plain: it is on screen, and the hint has done its work.
    centre = { x: 24, y: 8 };
    guidance.viewMoved();
    frame();
    expect(last().guide).toMatchObject({ lineParams: { where: { key: "guide.where.here" } } });
    expect(last().guide?.hintKey).toBeUndefined();
    // Turned so that the plain is below the lower edge.
    centre = { x: 24, y: 8 };
    const turned = setup({ viewCentre: () => centre, whereOnScreen: () => ({ x: 0.5, y: 1.4 }) });
    turned.loop.setPaused(true);
    turned.loop.enqueue({ kind: "placeRoad", road: "road_dirt", path: rowPath(2, 24, 8) });
    turned.clock.advance(600);
    turned.loop.frame();
    expect(turned.last().guide?.lineParams).toMatchObject({ where: { key: "guide.where.down" } });
    // And a save remembers that the view was moved.
    expect(guidance.saved()).toMatchObject({ viewMoved: true });
  });
});

describe("the guide never stays on a step the game refuses (browser round 1, evening builder D-2)", () => {
  it("with every dry house beyond any well, the water step is done, the guide goes on to the plot, and the Herald and the house's panel say the same: only food helps", () => {
    const context = setup();
    context.loop.setPaused(true);
    // Lots far in the west, where there is no groundwater; a well by the plain that reaches none of them.
    context.loop.enqueue({ kind: "placeRoad", road: "road_dirt", path: rowPath(2, 24, 8) });
    context.loop.enqueue({ kind: "placeLots", building: "house_lot", x0: 4, y0: 6, x1: 7, y1: 7 });
    context.loop.enqueue({ kind: "placeBuilding", building: "well", x: 22, y: 5 });
    context.loop.frame();
    context.clock.advance(1000);
    context.loop.frame();
    const guide = context.last().guide;
    expect(guide?.steps.find((step) => step.id === "well")?.done).toBe(true);
    expect(guide?.current).toBe("plot");
    // A well beside them is what the game refuses: there is no groundwater there.
    expect(context.sim.view.groundwater()[6 * context.sim.view.grid.width + 8]).toBe(0);
    context.loop.setPaused(false);
    context.days(content.calendar.daysPerMonth + 6);
    const needs = context.guidance.houseNeeds(context.sim.view.buildings.idAt(0));
    expect(JSON.stringify(needs)).toContain("guide.fix.wellNoGroundwater");
    expect(context.last().herald.log.find((line) => line.topic === "houseDry")?.adviceKey).toBe("herald.advice.noWaterNoFood.far");
    expect(context.last().guide?.current).not.toBe("well");
  });
});

describe("the guide asks for a watch post before fire can start (browser round 1, efficiency player D-1)", () => {
  it("in a town without a post the post becomes the current step when the oldest house's risk reaches half the mark, with the risk in numbers", () => {
    const context = setup();
    context.loop.enqueue({ kind: "placeRoad", road: "road_dirt", path: rowPath(2, 24, 8) });
    context.loop.enqueue({ kind: "placeLots", building: "house_lot", x0: 18, y0: 6, x1: 21, y1: 7 });
    context.loop.enqueue({ kind: "placeBuilding", building: "well", x: 22, y: 5 });
    const rise = content.buildings.find((kind) => kind.id === "house_lot")?.fireRisePerMonth ?? 1;
    const askAt = content.risk.markerAt / 2;
    context.days(content.calendar.daysPerMonth * (Math.ceil(askAt / rise) - 1));
    expect(context.last().guide?.current).toBe("plot");
    context.days(content.calendar.daysPerMonth + 2);
    const guide = context.last().guide;
    expect(guide).toMatchObject({ current: "post", lineKey: "guide.step.post.risk", category: "care" });
    expect(guide?.lineParams).toMatchObject({ cap: content.risk.eventAt });
    expect(Number(guide?.lineParams?.["risk"])).toBeGreaterThanOrEqual(askAt);
  });
});

describe("what guidance hands on to the voice", () => {
  it("tells of the letter being opened and closed, the first time from the start of a new city", () => {
    const letters: boolean[] = [];
    const { guidance } = setup({ onLetter: (open) => letters.push(open) });
    expect(letters).toEqual([true]);
    guidance.mapPressed();
    guidance.setLetterOpen(true);
    guidance.setLetterOpen(true);
    guidance.setLetterOpen(false);
    expect(letters).toEqual([true, false, true, false]);
    const continued: boolean[] = [];
    setup({ continued: true, onLetter: (open) => continued.push(open) });
    expect(continued).toEqual([]);
  });

  it("hands on a step's events with the watch's messages, and every frame's look", () => {
    const heard: { events: string[]; topics: string[] }[] = [];
    let looks = 0;
    const context = setup({
      heard: (events, messages) => heard.push({ events: events.map((event) => event.kind), topics: messages.map((message) => message.topic) }),
      looked: () => void (looks += 1),
    });
    context.guidance.setLetterOpen(false);
    context.loop.enqueue({ kind: "placeRoad", road: "road_dirt", path: rowPath(2, 24, 8) });
    context.loop.enqueue({ kind: "placeLots", building: "house_lot", x0: 20, y0: 6, x1: 21, y1: 7 });
    context.loop.enqueue({ kind: "placeBuilding", building: "well", x: 22, y: 5 });
    context.days(content.calendar.daysPerMonth);
    expect(heard.some((batch) => batch.events.includes("buildingAdded"))).toBe(true);
    const arrival = heard.find((batch) => batch.topics.includes("arrived.first"));
    expect(arrival?.events).toContain("residentsChanged");
    expect(looks).toBeGreaterThan(content.calendar.daysPerMonth);
  });
});
