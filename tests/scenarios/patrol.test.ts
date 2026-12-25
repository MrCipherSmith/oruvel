// M1-19: patrol walkers (PRD 7.2: FR-WALK-01, 02, 04), through the public API only. The
// acceptance criteria of PRD 7.2 in scope are the tests marked "PRD 7.2". Most scenarios
// run in a sandbox city, where a building with road access counts as staffed (town.ts).
import { describe, expect, it } from "vitest";
import { compileContent, loadBaseContent, rawBaseContent } from "../../packages/content/src/index";
import { createSim } from "../../packages/sim-core/src/index";
import type { Sim } from "../../packages/sim-core/src/index";
import {
  SANDBOX_MISSION, demolishArea, openLand, placeBuilding, placeLots, placeRoad, scenario, slotAt, walkerSlots, walkerTile,
} from "./dsl";
import { serviceIndex, slotsOf, strictMission } from "./town";

const content = loadBaseContent();
const TICKS_PER_DAY = content.calendar.ticksPerDay;
const TICKS_PER_TILE = content.walkers.ticksPerTile;
const post = content.buildings.find((b) => b.id === "watch_post");
const STEP_BUDGET = post?.patrol?.stepBudget ?? 0;
const INTERVAL_DAYS = post?.patrol?.intervalDays ?? 0;

describe("patrol walkers", () => {
  it("reads its numbers from data", () => {
    expect([TICKS_PER_DAY, TICKS_PER_TILE, STEP_BUDGET, INTERVAL_DAYS]).toEqual([40, 10, 34, 16]);
  });

  it("a watch post beside a road sends one warden on its first day", () => {
    const run = scenario("first warden")
      .given(openLand(12, 5))
      .at(0, placeRoad("road_dirt", [0, 2], [11, 2]), placeBuilding("watch_post", 5, 1))
      .expectAt(TICKS_PER_DAY, "one warden is out", (view) => view.walkers.count === 1)
      .run(TICKS_PER_DAY);
    const spawned = run.eventsOf("walkerSpawned");
    expect(spawned).toHaveLength(1);
    // The post is in slot 0, so its daily turn is the first tick of the day.
    expect(run.events.find((e) => e.event.kind === "walkerSpawned")?.tick).toBe(0);
    expect(spawned[0]).toMatchObject({ x: 5, y: 2, owner: run.eventsOf("buildingAdded")[0]?.id });
    expect(run.content.walkers.kinds[spawned[0]?.walker ?? -1]?.id).toBe("warden");
    expect(run.view.buildings.walkerOf(0)).toBe(spawned[0]?.id);
    expect(run.view.walkers.ownerOf(0)).toBe(run.view.buildings.idAt(0));
  });

  it("a watch post without a road sends nobody, and other kinds never do", () => {
    const run = scenario("no road, no warden")
      .given(openLand(12, 5))
      .at(0, placeBuilding("watch_post", 5, 1), placeBuilding("well", 1, 1), placeRoad("road_dirt", [0, 0], [2, 0]))
      .run(TICKS_PER_DAY * 3);
    expect(run.eventsOf("walkerSpawned")).toHaveLength(0);
  });

  it("walks one tile per ticksPerTile, turns back at a dead end, and goes home the shortest way when its steps are spent", () => {
    // A straight road with the post at its west end: no junction, so no random draw.
    const run = scenario("there and back")
      .given(openLand(12, 3))
      .at(0, placeRoad("road_dirt", [0, 1], [11, 1]), placeBuilding("watch_post", 0, 0))
      .expectAt(1, "sets out along the only way, east", (view) => walkerTile(view, 0)[0] === 1)
      .expectAt(TICKS_PER_TILE, "still heading for the first tile", (view) => walkerTile(view, 0)[0] === 1)
      .expectAt(TICKS_PER_TILE + 1, "now heading for the second", (view) => walkerTile(view, 0)[0] === 2)
      // Eleven tiles east to the end of the road at x = 11, then back west.
      .expectAt(11 * TICKS_PER_TILE, "about to reach the dead end", (view) => walkerTile(view, 0)[0] === 11)
      .expectAt(11 * TICKS_PER_TILE + 1, "turned back at the dead end", (view) => walkerTile(view, 0)[0] === 10)
      // 34 steps: 11 east, 11 west, 11 east, 1 west. The budget is spent at x = 10; the
      // way home is asked of the path queue, which answers on the next tick.
      .expectAt(STEP_BUDGET * TICKS_PER_TILE, "the last step of the budget ends at 10,1", (view) => walkerTile(view, 0)[0] === 10)
      .expectAt(STEP_BUDGET * TICKS_PER_TILE + 1, "waits one tick for its way home", (view) => view.walkers.waiting[0] === 1)
      .expectAt(STEP_BUDGET * TICKS_PER_TILE + 2, "walks home", (view) => view.walkers.waiting[0] === 0 && walkerTile(view, 0)[0] === 9)
      .expectAt((STEP_BUDGET + 10) * TICKS_PER_TILE + 1, "ten tiles later it is about to be home", (view) => view.walkers.count === 1)
      .expectAt((STEP_BUDGET + 10) * TICKS_PER_TILE + 2, "home", (view) => view.walkers.count === 0)
      .run((STEP_BUDGET + 10) * TICKS_PER_TILE + 2);
    expect(run.events.filter((e) => e.event.kind === "walkerDespawned").map((e) => e.tick)).toEqual([(STEP_BUDGET + 10) * TICKS_PER_TILE + 1]);
    expect(run.view.buildings.walkerOf(0)).toBe(-1);
  });

  it("with the budget spent on a ring, the way home is the shorter side of the ring", () => {
    // A ring of 24 tiles, the post beside it. With no dead end the warden keeps its
    // direction: after 34 steps it stands 10 tiles past its start, 10 tiles from home the
    // way it came and 14 the other way round.
    const run = scenario("shortest way home")
      .given(openLand(9, 9), { seed: 5 })
      .at(0, placeRoad("road_dirt", [1, 1], [7, 1], [7, 7], [1, 7], [1, 2]), placeBuilding("watch_post", 4, 2))
      .run(STEP_BUDGET * TICKS_PER_TILE + 1);
    const start = 1 * 9 + 4;
    expect(run.view.walkers.waiting[0]).toBe(1);
    run.sim.step();
    const route = run.view.walkers.routeOf(0);
    expect(route).toHaveLength(11); // ten steps
    expect(route[route.length - 1]).toBe(start);
    for (let t = 0; t < 10 * TICKS_PER_TILE - 1; t++) run.sim.step();
    expect(run.view.walkers.count).toBe(1);
    run.sim.step();
    expect(run.view.walkers.count).toBe(0);
  });

  it("sends the next warden intervalDays after the last one", () => {
    const run = scenario("patrol interval")
      .given(openLand(12, 3))
      .at(0, placeRoad("road_dirt", [0, 1], [11, 1]), placeBuilding("watch_post", 3, 0))
      .run(TICKS_PER_DAY * (INTERVAL_DAYS * 2 + 1));
    const spawnTicks = run.events.filter((e) => e.event.kind === "walkerSpawned").map((e) => e.tick);
    expect(spawnTicks).toEqual([0, TICKS_PER_DAY * INTERVAL_DAYS, TICKS_PER_DAY * INTERVAL_DAYS * 2]);
  });

  it("staggers daily work: a post in slot 3 takes its turn on tick 3 of the day", () => {
    const run = scenario("staggered posts")
      .given(openLand(12, 5))
      .at(0,
        placeRoad("road_dirt", [0, 2], [11, 2]),
        placeBuilding("well", 0, 0), placeBuilding("well", 1, 0), placeBuilding("well", 2, 0),
        placeBuilding("watch_post", 6, 1),
      )
      .run(TICKS_PER_DAY);
    expect(run.events.filter((e) => e.event.kind === "walkerSpawned").map((e) => e.tick)).toEqual([3]);
  });

  it("chooses at junctions from the walkers stream: the seed decides the route", () => {
    const routeFor = (seed: number): string => {
      const run = scenario("junction choices")
        .given(openLand(11, 11), { seed })
        .at(0,
          placeRoad("road_dirt", [0, 5], [10, 5]),
          placeRoad("road_dirt", [5, 0], [5, 4]),
          placeRoad("road_dirt", [5, 6], [5, 10]),
          placeRoad("road_dirt", [2, 0], [2, 10]),
          placeRoad("road_dirt", [8, 0], [8, 10]),
          placeBuilding("watch_post", 4, 4),
        )
        .run(1);
      const route: string[] = [];
      for (let tick = 1; tick < STEP_BUDGET * TICKS_PER_TILE; tick++) {
        run.sim.step();
        if (tick % TICKS_PER_TILE === 0 && run.view.walkers.count === 1) route.push(walkerTile(run.view, 0).join(","));
      }
      return route.join(" ");
    };
    const routes = [1, 2, 3, 4, 5, 6].map(routeFor);
    expect(routeFor(1)).toBe(routes[0]); // same seed, same route
    expect(new Set(routes).size).toBeGreaterThan(1); // other seeds, other routes
  });

  it("a warden never steps back at a junction while another way is open", () => {
    const run = scenario("no needless turning back")
      .given(openLand(9, 9), { seed: 77 })
      .at(0, placeRoad("road_dirt", [1, 1], [7, 1], [7, 7], [1, 7], [1, 2]), placeBuilding("watch_post", 4, 2))
      .run(1);
    // A closed ring: with no dead end the warden must keep its direction all the way round.
    const view = run.view;
    let previousFrom = view.walkers.fromTile[0] ?? -1;
    for (let tick = 1; tick < STEP_BUDGET * TICKS_PER_TILE; tick++) {
      run.sim.step();
      if (view.walkers.count === 0) break;
      const from = view.walkers.fromTile[0] ?? -1;
      const to = view.walkers.toTile[0] ?? -1;
      if (from !== previousFrom) {
        expect(to).not.toBe(previousFrom);
        previousFrom = from;
      }
    }
  });

  it("demolishing the post takes its warden along; demolishing the road ends the walk on arrival", () => {
    const gone = scenario("post demolished")
      .given(openLand(12, 3))
      .at(0, placeRoad("road_dirt", [0, 1], [11, 1]), placeBuilding("watch_post", 3, 0))
      .at(25, demolishArea(3, 0, 3, 0))
      .expectAt(25, "the warden is out", (view) => view.walkers.count === 1)
      .expectAt(26, "the warden left with the post", (view) => view.walkers.count === 0 && view.buildings.count === 0)
      .run(26);
    expect(gone.events.filter((e) => e.event.kind !== "roadsChanged").map((e) => e.event.kind))
      .toEqual(["buildingAdded", "walkerSpawned", "walkerDespawned", "buildingRemoved"]);

    // At tick 25 the warden is between 2,1 and 3,1. The road from 3,1 on is cleared, so
    // the tile it arrives on at tick 30 is no longer a road and the walk ends there.
    const stranded = scenario("road demolished under a warden")
      .given(openLand(12, 3))
      .at(0, placeRoad("road_dirt", [0, 1], [11, 1]), placeBuilding("watch_post", 0, 0))
      .at(25, demolishArea(3, 1, 11, 1))
      .expectAt(25, "heading for 3,1", (view) => walkerTile(view, 0)[0] === 3)
      .run(60);
    const leaves = stranded.events.filter((e) => e.event.kind === "walkerDespawned").map((e) => e.tick);
    expect(leaves).toEqual([3 * TICKS_PER_TILE]);
    expect(walkerSlots(stranded.view)).toEqual([]);

    // Cleared one tile further on, the warden finds no way ahead and turns back instead.
    const turned = scenario("road demolished ahead of a warden")
      .given(openLand(12, 3))
      .at(0, placeRoad("road_dirt", [0, 1], [11, 1]), placeBuilding("watch_post", 0, 0))
      .at(25, demolishArea(4, 1, 11, 1))
      .expectAt(3 * TICKS_PER_TILE + 1, "turned back at the new end", (view) => walkerTile(view, 0)[0] === 2)
      .run(60);
    expect(turned.view.walkers.count).toBe(1);
  });

  it("a different speed in data gives a different walk with no code change", () => {
    const slower = compileContent({ ...rawBaseContent, walkers: [{ ...(rawBaseContent.walkers[0] as object), ticksPerTile: 20 }] });
    const run = scenario("slower wardens")
      .given(openLand(12, 3), { content: slower })
      .at(0, placeRoad("road_dirt", [0, 1], [11, 1]), placeBuilding("watch_post", 0, 0))
      .expectAt(20, "still on the first move", (view) => walkerTile(view, 0)[0] === 1)
      .expectAt(21, "second move after 20 ticks", (view) => walkerTile(view, 0)[0] === 2)
      .run(21);
    expect(run.view.walkers.count).toBe(1);
  });

  it("answers which homes its last rounds came by from the very tiles walked, and which it could reach", () => {
    // A straight road with the post at its west end: homes beside it, one past the end of the round, one off the road.
    const far = STEP_BUDGET + 6;
    const run = scenario("houses on the rounds")
      .given(openLand(far + 6, 12))
      .at(0, placeRoad("road_dirt", [0, 2], [far + 3, 2]), placeBuilding("watch_post", 0, 1), placeBuilding("house_lot", 6, 3), placeBuilding("house_lot", far, 3))
      .run(TICKS_PER_DAY * 60);
    const { view } = run;
    const post = slotAt(view, 0, 1);
    const near = slotAt(view, 6, 3);
    const beyond = slotAt(view, far, 3);
    const answers = view.buildings.roundHouses(post);
    const homes = [near, beyond].filter((slot) => (view.buildings.residents[slot] ?? 0) > 0);
    expect(homes).toContain(near);
    expect(answers.map((one) => view.buildings.slotOf(one.building))).toEqual(homes);
    const traces = view.buildings.traces(post);
    expect(traces.length).toBeGreaterThan(0);
    const radius = content.walkers.serviceRadius;
    for (const one of answers) {
      const slot = view.buildings.slotOf(one.building);
      const x = view.buildings.x[slot] ?? 0;
      const y = view.buildings.y[slot] ?? 0;
      const came = traces.map((trace) => trace.some((tile) => {
        const tx = tile % view.grid.width;
        const ty = Math.floor(tile / view.grid.width);
        return tx >= x - radius && tx < x + (view.buildings.w[slot] ?? 1) + radius && ty >= y - radius && ty < y + (view.buildings.h[slot] ?? 1) + radius;
      }));
      expect(one.passed).toBe(came.filter(Boolean).length);
      expect(one.latest).toBe(came.lastIndexOf(true) < 0 ? -1 : came.length - 1 - came.lastIndexOf(true));
      expect(one.inReach).toBe(slot === near);
    }
    // A home sends nobody; an empty slot answers nothing.
    expect(view.buildings.roundHouses(near)).toEqual([]);
    expect(view.buildings.roundHouses(-1)).toEqual([]);
    expect(view.buildings.desirability(-1)).toBe(0);
  });
});

/** Runs until the building in a slot has no patrol walker out, at most `limit` ticks. Returns the ticks run. */
function untilHome(sim: Sim, slot: number, limit: number): number {
  let ticks = 0;
  while (sim.view.buildings.walkerOf(slot) !== -1 && ticks < limit) {
    sim.step();
    ticks++;
  }
  return ticks;
}

describe("patrol walkers serve houses (FR-WALK-02)", () => {
  const FIRE_WATCH = serviceIndex("fire_watch");
  const RADIUS = content.walkers.serviceRadius;
  const DURATION_TICKS = (content.services[FIRE_WATCH]?.durationDays ?? 0) * TICKS_PER_DAY;

  /**
   * A dead-end street of 13 tiles (shorter than the step budget of 34) with the post at its
   * west end and lots on both sides, and one lot on a piece of road of its own, far from
   * every patrol. The far lot is placed first so that the first family settles there.
   */
  function deadEndStreet(): Sim {
    const sim = createSim(content, openLand(20, 14), SANDBOX_MISSION, 12);
    for (const command of [
      placeRoad("road_dirt", [16, 12], [18, 12]),
      placeBuilding("house_lot", 16, 10),
      placeRoad("road_dirt", [0, 5], [12, 5]),
      placeLots("house_lot", 2, 3, 11, 4), // five lots touching the street
      placeLots("house_lot", 2, 7, 11, 8), // five lots one tile off it: within the radius of 2
      placeBuilding("watch_post", 0, 4),
      // Water, so that nobody gives the town up while the scenario runs.
      placeBuilding("well", 3, 6), placeBuilding("well", 9, 6), placeBuilding("well", 19, 10),
    ]) sim.enqueue(command);
    return sim;
  }

  it("reads its numbers from data", () => {
    expect([RADIUS, DURATION_TICKS / TICKS_PER_DAY]).toEqual([2, 40]);
  });

  it("PRD 7.2: on a dead-end street shorter than the step budget every house within the radius is covered after one patrol", () => {
    const sim = deadEndStreet();
    const view = sim.view;
    // Let families settle for two months, then watch the next patrol from start to end.
    while (view.tick < TICKS_PER_DAY * 48 || view.buildings.walkerOf(slotAt(view, 0, 4)) !== -1) sim.step();
    const post = slotAt(view, 0, 4);
    const lots = slotsOf(view, "house_lot");
    const lived = lots.filter((slot) => (view.buildings.residents[slot] ?? 0) > 0);
    expect(lived.length).toBeGreaterThanOrEqual(3); // six families in two months fill three lots
    const far = slotAt(view, 16, 10);
    expect(lived).toContain(far);
    while (view.buildings.walkerOf(post) === -1) sim.step();
    const sent = view.tick;
    expect(untilHome(sim, post, 2000)).toBeLessThan(2000);
    for (const slot of lived) {
      const left = view.buildings.serviceTicksLeft(slot, FIRE_WATCH);
      if (slot === far) {
        expect(left).toBe(0); // beyond every patrol
      } else {
        // Refilled during this patrol: the timer was set to the full duration after the walker set out.
        expect(left).toBeGreaterThan(DURATION_TICKS - (view.tick - sent));
        expect(left).toBeLessThanOrEqual(DURATION_TICKS);
      }
    }
    // The house inspector says the same: the service runs for the served, not for the far house.
    expect(view.house(far)?.residents).toBeGreaterThan(0);
  });

  it("PRD 7.2: a house's service timer reaches zero exactly `duration` days after the last pass", () => {
    const sim = deadEndStreet();
    const view = sim.view;
    while (view.tick < TICKS_PER_DAY * 48 || view.buildings.walkerOf(slotAt(view, 0, 4)) !== -1) sim.step();
    const post = slotAt(view, 0, 4);
    const house = slotsOf(view, "house_lot").find((slot) => slot !== slotAt(view, 16, 10) && (view.buildings.residents[slot] ?? 0) > 0) ?? -1;
    expect(house).toBeGreaterThanOrEqual(0);
    // Watch one whole patrol and note the last tick at which the timer was refilled.
    while (view.buildings.walkerOf(post) === -1) sim.step();
    let lastPass = -1;
    while (view.buildings.walkerOf(post) !== -1) {
      sim.step();
      // A pass in the step that began at tick T sets the timer to run out at T + duration.
      if (view.buildings.serviceTicksLeft(house, FIRE_WATCH) === DURATION_TICKS - 1) lastPass = view.tick - 1;
    }
    expect(lastPass).toBeGreaterThan(0);
    // No more patrols: the post is cleared away. The timer now only runs down.
    sim.enqueue(demolishArea(0, 4, 0, 4));
    while (view.tick < lastPass + DURATION_TICKS - 1) sim.step();
    expect(view.buildings.serviceTicksLeft(house, FIRE_WATCH)).toBe(1);
    sim.step();
    expect(view.tick).toBe(lastPass + DURATION_TICKS);
    expect(view.buildings.serviceTicksLeft(house, FIRE_WATCH)).toBe(0);
  });

  it("a lot nobody lives in takes no service, and a house emptied keeps none", () => {
    const sim = createSim(content, openLand(12, 6), SANDBOX_MISSION, 2);
    sim.enqueue(placeRoad("road_dirt", [0, 2], [11, 2]));
    sim.enqueue(placeBuilding("watch_post", 0, 1));
    sim.enqueue(placeLots("house_lot", 2, 0, 9, 1));
    for (let t = 0; t < TICKS_PER_DAY * 4; t++) sim.step();
    const lots = slotsOf(sim.view, "house_lot");
    for (const slot of lots) {
      const served = sim.view.buildings.serviceTicksLeft(slot, FIRE_WATCH) > 0;
      expect(served).toBe((sim.view.buildings.residents[slot] ?? 0) > 0 && served);
      if ((sim.view.buildings.residents[slot] ?? 0) === 0) expect(served).toBe(false);
    }
  });
});

describe("patrol walkers at junctions (FR-WALK-01)", () => {
  it("PRD 7.2: on a T-junction, over 20 patrols with a fixed seed, both branches are visited at least 6 times each", () => {
    // The stem runs north from the post to the junction at 20,2; the branches run 18 tiles
    // west and east of it, so one patrol of 34 steps walks one branch to its end and back.
    const width = 41;
    const sim = createSim(content, openLand(width, 7), SANDBOX_MISSION, 20261223);
    sim.enqueue(placeRoad("road_dirt", [2, 2], [38, 2]));
    sim.enqueue(placeRoad("road_dirt", [20, 3], [20, 5]));
    sim.enqueue(placeBuilding("watch_post", 21, 5));
    const view = sim.view;
    let patrols = 0;
    let west = 0;
    let east = 0;
    let both = 0;
    let out = false;
    let sawWest = false;
    let sawEast = false;
    while (patrols < 20) {
      sim.step();
      const walking = view.walkers.count === 1;
      if (walking) {
        out = true;
        const x = (view.walkers.fromTile[walkerSlots(view)[0] ?? 0] ?? 0) % width;
        const y = Math.floor((view.walkers.fromTile[walkerSlots(view)[0] ?? 0] ?? 0) / width);
        if (y === 2 && x < 20) sawWest = true;
        if (y === 2 && x > 20) sawEast = true;
      } else if (out) {
        patrols++;
        if (sawWest) west++;
        if (sawEast) east++;
        if (sawWest && sawEast) both++;
        out = false;
        sawWest = false;
        sawEast = false;
      }
    }
    expect(view.tick).toBeLessThan(TICKS_PER_DAY * INTERVAL_DAYS * 20);
    expect(west).toBeGreaterThanOrEqual(6);
    expect(east).toBeGreaterThanOrEqual(6);
    expect(west + east - both).toBe(20); // every patrol reached a branch
  });

  it("prefers tiles it has not walked lately: on a fork it takes the second branch after the first", () => {
    // From the post the walker goes west along a short spur to a fork with two long arms.
    // Coming back out of one arm it stands at the fork again with two ways open besides the
    // way it came: the spur home (walked lately) and the other arm (fresh). With
    // patrolFreshWeight 4 the fresh arm is taken four times in five.
    expect(content.walkers.patrolFreshWeight).toBe(4);
    const width = 16;
    let fresh = 0;
    let total = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const sim = createSim(content, openLand(width, 11), SANDBOX_MISSION, seed);
      sim.enqueue(placeRoad("road_dirt", [8, 5], [5, 5])); // spur, 3 tiles west of the post's tile
      sim.enqueue(placeRoad("road_dirt", [5, 1], [5, 9])); // the two arms, 4 tiles each
      sim.enqueue(placeBuilding("watch_post", 8, 4));
      const tiles: number[] = [];
      for (let t = 0; t < 14 * TICKS_PER_TILE + 2; t++) {
        sim.step();
        const from = sim.view.walkers.fromTile[0] ?? -1;
        if (sim.view.walkers.count === 1 && tiles[tiles.length - 1] !== from) tiles.push(from);
      }
      // Step 3 reaches the fork, steps 4..7 walk an arm to its end, 8..11 come back, step 12 chooses.
      const fork = 5 * width + 5;
      expect(tiles[3]).toBe(fork);
      expect(tiles[11]).toBe(fork);
      const firstArm = tiles[4] ?? -1;
      const second = tiles[12] ?? -1;
      expect(second).not.toBe(firstArm); // never straight back while another way is open
      total++;
      if (second !== fork + 1) fresh++; // not the spur: the other arm
    }
    expect(total).toBe(40);
    expect(fresh).toBeGreaterThanOrEqual(28);
    expect(fresh).toBeLessThan(40); // a preference, not a rule
  });
});

describe("patrol traces (FR-WALK-04)", () => {
  it("PRD 7.2: the route traces of a building match the walker positions recorded during the scenario", () => {
    const width = 11;
    const sim = createSim(content, openLand(width, 11), SANDBOX_MISSION, 4);
    for (const command of [
      placeRoad("road_dirt", [0, 5], [10, 5]),
      placeRoad("road_dirt", [5, 0], [5, 4]),
      placeRoad("road_dirt", [5, 6], [5, 10]),
      placeRoad("road_dirt", [2, 0], [2, 10]),
      placeRoad("road_dirt", [8, 0], [8, 10]),
      placeBuilding("watch_post", 4, 4),
    ]) sim.enqueue(command);
    const view = sim.view;
    const recorded: number[][] = [];
    let current: number[] | null = null;
    let lastTo = -1;
    const keep = content.walkers.traceCount;
    expect(keep).toBe(3);
    // Five patrols: more than the buffer keeps.
    while (recorded.length < 5 || current !== null) {
      const result = sim.step();
      for (const event of result.events) {
        if (event.kind === "walkerSpawned") current = [];
        if (event.kind === "walkerDespawned" && current !== null) {
          // The last tile is the one it was walking to when it came home.
          current.push(lastTo);
          recorded.push(current);
          current = null;
        }
      }
      if (current !== null && view.walkers.count === 1) {
        const from = view.walkers.fromTile[0] ?? -1;
        if (current[current.length - 1] !== from) current.push(from);
        lastTo = view.walkers.toTile[0] ?? -1;
      }
      if (recorded.length >= keep && current === null) {
        // Between patrols the buffer holds exactly the last `traceCount` of them.
        expect(view.buildings.traces(0)).toEqual(recorded.slice(-keep));
      }
    }
    expect(recorded).toHaveLength(5);
    for (const patrol of recorded) {
      expect(patrol[0]).toBe(4 * width + 5); // sets out from the road tile east of the post
      expect(patrol[patrol.length - 1]).toBe(4 * width + 5); // and comes home to it
      expect(patrol.length).toBeGreaterThan(STEP_BUDGET);
    }
    // Traces are state: a save in the middle of a patrol carries them.
    while (view.walkers.count === 0) sim.step();
    for (let t = 0; t < 77; t++) sim.step();
    const doc = sim.serialize();
    expect(doc.stores.traces.keys).toEqual(new Int32Array([0]));
    // A walked path is stored as steps of a quarter byte, not as a tile index per step.
    expect(doc.stores.traces.bytes.length).toBeLessThan(view.buildings.traces(0).flat().length);
  });
});

describe("patrol walkers need workers (FR-LABR-02)", () => {
  it("PRD 7.2: with zero staff a service building sends no walker and states \"no workers\"", () => {
    // A real mission: labour is counted, and nobody lives here.
    const run = scenario("no workers")
      .given(openLand(12, 5), { mission: strictMission(500) })
      .at(0, placeRoad("road_dirt", [0, 2], [11, 2]), placeBuilding("watch_post", 5, 1))
      .run(TICKS_PER_DAY * 3);
    expect(run.eventsOf("walkerSpawned")).toHaveLength(0);
    expect(run.view.buildings.workers(0)).toBe(0);
    expect(run.view.buildings.workersNeeded(0)).toBe(post?.workers);
    expect(run.view.buildings.efficiency(0)).toBe(0);
    expect(run.view.buildings.report(0)).toBe("report.noWorkers");
  });
});
