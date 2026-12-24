// D_families_take_the_road (FR-HOUS-02): families that come and families that leave go by
// road where there is one, and always arrive.
//
// The valley 24 x 12 is all land. Families come in at the corner (23, 11) and leave at (0, 11).
// The street runs along row 2 and turns down column 20, so the way by road is longer than the
// straight one.
import { describe, expect, it } from "vitest";
import type { MapDoc, MissionDef } from "../../packages/content/src/index";
import { WALKER_MIGRATE, createSim } from "../../packages/sim-core/src/index";
import { SANDBOX_MISSION, demolishArea, openLand, placeBuilding, placeLots, placeRoad, slotAt } from "./dsl";
import type { Town } from "./town";
import { TICKS_PER_DAY, TICKS_PER_MONTH, TICKS_PER_TILE, content, floodAlways, townOf, valley } from "./town";

const WIDTH = 24;
const map = (): MapDoc => ({ ...openLand(WIDTH, 12), entry: { x: 23, y: 11 }, exit: { x: 0, y: 11 } });
const LOT = [3, 3] as const;
const WELL = placeBuilding("well", 6, 3);

function valleyTown(...more: ReturnType<typeof placeRoad>[]): Town {
  const town = townOf(createSim(content, map(), SANDBOX_MISSION, 6));
  expect(town.order(
    placeRoad("road_dirt", [3, 2], [20, 2]), placeRoad("road_dirt", [20, 2], [20, 8]),
    placeLots("house_lot", LOT[0], LOT[1], LOT[0] + 1, LOT[1] + 1), ...more,
  )).toEqual([]);
  return town;
}

/** The tiles a walker stands on, tick by tick, and the one it was stepping to when it was gone; `each` is called before every tick. */
function follow(town: Town, id: number, each: (at: number, steps: number) => void = () => undefined): number[] {
  const { walkers } = town.view;
  const tiles: number[] = [];
  let still = 0;
  let next = -1;
  for (let slot = walkers.slotOf(id); slot >= 0; slot = walkers.slotOf(id)) {
    const at = walkers.fromTile[slot] ?? -1;
    still = tiles.at(-1) === at ? still + 1 : 0;
    // It never stands still for longer than a step and a wait in the path queue take.
    expect(still).toBeLessThan(TICKS_PER_TILE * 3);
    if (still === 0) tiles.push(at);
    next = walkers.toTile[slot] ?? -1;
    each(at, tiles.length);
    town.run(town.view.tick + 1);
  }
  if (tiles.at(-1) !== next) tiles.push(next);
  return tiles;
}

function firstFamily(town: Town): number {
  town.run(1);
  const id = town.eventsOf("walkerSpawned").find((e) => content.walkers.kinds[e.walker]?.id === "migrant_family")?.id ?? -1;
  expect(id).toBeGreaterThanOrEqual(0);
  expect(town.view.walkers.state[town.view.walkers.slotOf(id)]).toBe(WALKER_MIGRATE);
  return id;
}

const roadAt = (town: Town, tile: number): boolean => town.view.grid.layers.road[tile] !== 0;
const settled = (town: Town): number => town.view.buildings.residents[slotAt(town.view, LOT[0], LOT[1])] ?? 0;

describe("families take the road", () => {
  it("a family walks over open ground to the road's end and by road to its lot", () => {
    const town = valleyTown(WELL);
    const tiles = follow(town, firstFamily(town));
    const joined = tiles.findIndex((tile) => roadAt(town, tile));
    expect(tiles[joined]).toBe(8 * WIDTH + 20);
    expect(tiles.slice(joined).every((tile) => roadAt(town, tile))).toBe(true);
    // To the street tile that gives the lot its access.
    expect(tiles.at(-1)).toBe(2 * WIDTH + 3);
    expect(settled(town)).toBeGreaterThan(0);
    expect(town.sim.debugCheck()).toEqual([]);
  });

  it("a family that leaves keeps to the road to where it ends", () => {
    // No well: the first family gives up the lot after a time.
    const town = valleyTown();
    const gone = (): number => town.eventsOf("walkerSpawned").find((e) => content.walkers.kinds[e.walker]?.id === "leaving_family")?.id ?? -1;
    while (gone() < 0 && town.view.tick < TICKS_PER_MONTH * 24) town.run(town.view.tick + 1);
    const tiles = follow(town, gone());
    expect(tiles.at(-1)).toBe(11 * WIDTH);
    const off = tiles.findIndex((tile) => !roadAt(town, tile));
    expect(tiles.slice(off).some((tile) => roadAt(town, tile))).toBe(false);
  });

  it("the road is taken up while they walk: they go on over open ground and arrive", () => {
    const town = valleyTown(WELL);
    let cut = false;
    const tiles = follow(town, firstFamily(town), (at) => {
      if (cut || at !== 2 * WIDTH + 15) return;
      cut = true;
      expect(town.order(demolishArea(4, 2, 12, 2))).toEqual([]);
    });
    expect(cut).toBe(true);
    expect(tiles.at(-1)).toBe(2 * WIDTH + 3);
    expect(settled(town)).toBeGreaterThan(0);
  });

  it("a building put in their way is walked around", () => {
    const town = valleyTown(WELL);
    let built = false;
    const id = firstFamily(town);
    const tiles = follow(town, id, (at) => {
      if (built || at !== 2 * WIDTH + 15) return;
      built = true;
      expect(town.order(demolishArea(10, 2, 11, 2))).toEqual([]);
      expect(town.order(placeBuilding("well", 10, 2))).toEqual([]);
    });
    expect(built).toBe(true);
    expect(tiles).not.toContain(2 * WIDTH + 10);
    expect(settled(town)).toBeGreaterThan(0);
  });

  it("a save with families on the way goes on exactly as the city does", () => {
    const town = valleyTown(WELL);
    town.run(60);
    expect(town.view.walkers.count).toBeGreaterThan(0);
    const again = town.fork();
    town.run(TICKS_PER_MONTH);
    again.run(TICKS_PER_MONTH);
    expect(again.sim.hash()).toBe(town.sim.hash());
    expect(settled(again)).toBeGreaterThan(0);
  });

  it("caught by the flood on the plain, families wade out and still arrive", () => {
    // The street crosses the plain (columns 10 to 19) to lots on the land; families come in at the plain's far edge.
    const doc = { ...valley(10, 10, 10), entry: { x: 19, y: 9 }, exit: { x: 0, y: 9 } };
    const town = townOf(createSim(content, doc, { id: "families-flood", ...floodAlways("generous") } as MissionDef, 3));
    const { grid, walkers, buildings } = town.view;
    // The tick on which the water reaches the street, read from a twin of this town.
    const twin = town.fork();
    while (twin.view.grid.layers.flood[5 * grid.width + 15] === 0) twin.run(twin.view.tick + 1);
    const rising = twin.view.tick;
    town.run(rising - rising % TICKS_PER_DAY - TICKS_PER_DAY);
    expect(town.order(placeRoad("road_dirt", [0, 5], [19, 5]), placeBuilding("well", 4, 2), placeLots("house_lot", 0, 3, 9, 4))).toEqual([]);
    const from = town.view.tick;
    town.run(from + 1);
    let wet = 0;
    const caught = new Set<number>();
    while (town.view.tick < rising + 30 * TICKS_PER_DAY) {
      for (let slot = 0; slot < walkers.slots; slot++) {
        if (walkers.alive[slot] !== 1 || walkers.state[slot] !== WALKER_MIGRATE) continue;
        if (grid.layers.flood[walkers.fromTile[slot] ?? 0] !== 0) { wet++; caught.add(walkers.idAt(slot)); }
      }
      town.run(town.view.tick + 1);
    }
    expect(caught.size).toBeGreaterThan(0);
    expect(wet).toBeLessThan(caught.size * TICKS_PER_TILE * 30);
    const arrived = town.eventsOf("residentsChanged").filter((e) => e.change > 0).length;
    const sent = town.eventsOf("walkerSpawned").filter((e) => content.walkers.kinds[e.walker]?.id === "migrant_family").length;
    expect(arrived).toBe(sent);
    for (let slot = 0; slot < buildings.slots; slot++) expect(buildings.arriving[slot]).toBe(0);
    expect(town.sim.debugCheck()).toEqual([]);
  });
});
