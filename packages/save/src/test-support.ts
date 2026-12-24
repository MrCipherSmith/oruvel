// Shared by the tests of this package only (not exported from the entry point): a city of
// realistic size built through the public API of the simulation core, and a few helpers.
import { loadBaseContent } from "@rc/content";
import type { ContentDb, MapDoc } from "@rc/content";
import { createSim, loadSim } from "@rc/sim-core";
import type { Command, SaveDoc, Sim } from "@rc/sim-core";
import type { SaveStamp } from "./envelope";

export const content: ContentDb = loadBaseContent();

const TERRAIN_IDS = ["land", "floodplain", "river", "rock", "dune", "marsh"];
const LAND = 0;
const FLOODPLAIN = 1;
const RIVER = 2;
const ROCK = 3;

/**
 * A valley map without any randomness: a river band across the middle with floodplain on
 * both banks, land elsewhere, and scattered rock outcrops in the northern strip.
 */
export function valleyMap(side: number): MapDoc {
  const terrain = new Uint8Array(side * side);
  const height = new Uint8Array(side * side);
  const mid = side >> 1;
  for (let y = 0; y < side; y++) {
    for (let x = 0; x < side; x++) {
      const bend = ((x >> 4) % 5) - 2;
      const fromRiver = Math.abs(y - mid - bend);
      let kind = LAND;
      if (fromRiver < 4) kind = RIVER;
      else if (fromRiver < 12) kind = FLOODPLAIN;
      else if (y < 8 && (x * 7 + y * 13) % 11 === 0) kind = ROCK;
      terrain[y * side + x] = kind;
      height[y * side + x] = kind === RIVER ? 0 : kind === FLOODPLAIN ? 1 : 2 + ((y >> 5) % 2);
    }
  }
  return { id: `valley-${String(side)}`, width: side, height: side, terrainIds: TERRAIN_IDS, layers: { terrain, height } };
}

function road(kind: string, y: number, x0: number, x1: number): Command {
  const path: number[] = [];
  for (let x = x0; x <= x1; x++) path.push(x, y);
  return { kind: "placeRoad", road: kind, path };
}

export interface BigCity {
  readonly sim: Sim;
  readonly roadTiles: number;
  readonly buildings: number;
}

/**
 * A large city: a street every fourth row away from the river, and a row of house lots,
 * wells, granaries and watch posts along each street. Run for `ticks` ticks afterwards so
 * that wardens are out on patrol and the random streams have moved.
 */
export function bigCity(side: number, ticks: number, seed = 20261223): BigCity {
  const sim = createSim(content, valleyMap(side), { id: "test-mission" }, seed);
  const mid = side >> 1;
  let street = 0;
  for (let y = 12; y + 3 < side; y += 4) {
    if (Math.abs(y - mid) < 24) continue; // keep clear of the river and its banks
    sim.enqueue(road(street % 3 === 0 ? "road_paved" : "road_dirt", y, 0, side - 1));
    let x = 0;
    let lot = 0;
    while (x + 2 <= side) {
      const pick = (lot + street) % 9;
      if (pick === 4) {
        sim.enqueue({ kind: "placeBuilding", building: "watch_post", x, y: y + 1 });
        sim.enqueue({ kind: "placeBuilding", building: "well", x, y: y + 2 });
        x += 1;
      } else if (pick === 7 && x + 2 <= side) {
        sim.enqueue({ kind: "placeBuilding", building: "granary", x, y: y + 1 });
        x += 2;
      } else {
        sim.enqueue({ kind: "placeBuilding", building: "house_lot", x, y: y + 1 });
        x += 2;
      }
      lot++;
    }
    street++;
  }
  const applied = sim.applyCommands();
  if (applied.rejected.length > 0) {
    const first = applied.rejected[0];
    throw new Error(`bigCity: ${String(applied.rejected.length)} commands rejected, first ${String(first?.reason)} at ${String(first?.x)},${String(first?.y)}`);
  }
  for (let i = 0; i < ticks; i++) sim.step();
  let roadTiles = 0;
  const roads = sim.view.grid.layers.road;
  for (let t = 0; t < roads.length; t++) if (roads[t] !== 0) roadTiles++;
  return { sim, roadTiles, buildings: sim.view.buildings.count };
}

/** A small city for tests that are about slots, not sizes. */
export function smallCity(ticks: number, seed = 7): Sim {
  return bigCity(48, ticks, seed).sim;
}

export function revive(doc: SaveDoc): Sim {
  return loadSim(content, doc);
}

/** Stamp with a caller-given time: tests never read a clock. */
export function stamp(createdAt: number, extra: Partial<SaveStamp> = {}): SaveStamp {
  return {
    gameVersion: "0.0.0-test",
    createdAt,
    slotKind: "auto",
    calendar: { yearIndex: 0, monthIndex: 0, dayIndex: 0 },
    population: 0,
    playtimeMs: 0,
    devCommandsUsed: false,
    ...extra,
  };
}

/** Hashes after each of `ticks` further steps. */
export function runOn(sim: Sim, ticks: number): number[] {
  const hashes: number[] = [];
  for (let i = 0; i < ticks; i++) {
    sim.step();
    hashes.push(sim.hash());
  }
  return hashes;
}
