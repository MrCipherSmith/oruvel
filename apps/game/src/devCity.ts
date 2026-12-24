// A scripted city for the save spike (M0-26): a square valley map without any randomness,
// and streets with a few building kinds laid through the public command API of the core.
// Spike scaffolding only: real maps come from the map pipeline, real cities from the player.

import type { ContentDb, MapDoc } from "@rc/content";
import { createSim, type Command, type Sim } from "@rc/sim-core";

export const DEV_CITY_MIN_SIDE = 16;
export const DEV_CITY_MAX_SIDE = 1024;

export interface DevCity {
  readonly sim: Sim;
  readonly side: number;
  readonly seed: number;
  /** Commands of the script that the core refused (none are expected). */
  readonly rejected: number;
}

function terrainIndex(content: ContentDb, id: string): number {
  const index = content.terrain.findIndex((kind) => kind.id === id);
  return index < 0 ? 0 : index;
}

/** The river's west bank at row `y`: the middle of the map, swaying by a few tiles. */
function riverStart(side: number, y: number): number {
  const sway = Math.abs(((y >> 2) % 12) - 6) - 3;
  return (side >> 1) - (side >> 5) - 1 + sway;
}

/**
 * Open land in the west, a floodplain strip, the river down the middle, and the same
 * mirrored in the east.
 */
function devMap(content: ContentDb, side: number): MapDoc {
  const land = terrainIndex(content, "land");
  const floodplain = terrainIndex(content, "floodplain");
  const river = terrainIndex(content, "river");
  const terrain = new Uint8Array(side * side);
  const height = new Uint8Array(side * side);
  const riverWidth = Math.max(2, side >> 4);
  const plainWidth = Math.max(2, side >> 3);
  for (let y = 0; y < side; y++) {
    const west = riverStart(side, y);
    for (let x = 0; x < side; x++) {
      const fromRiver = x < west ? west - x : x >= west + riverWidth ? x - (west + riverWidth) + 1 : 0;
      const kind = fromRiver === 0 ? river : fromRiver <= plainWidth ? floodplain : land;
      terrain[y * side + x] = kind;
      height[y * side + x] = kind === river ? 0 : kind === floodplain ? 1 : 2;
    }
  }
  return { id: `dev-valley-${String(side)}`, width: side, height: side, terrainIds: content.terrain.map((kind) => kind.id), layers: { terrain, height } };
}

/** Streets every sixth row on the west bank, with lots, wells and watch posts below each. */
function devCommands(side: number): Command[] {
  const commands: Command[] = [];
  const lastColumn = (side >> 1) - (side >> 5) - (side >> 3) - 8;
  let street = 0;
  for (let y = 2; y + 3 < side && lastColumn > 4; y += 6) {
    const path: number[] = [];
    for (let x = 1; x <= lastColumn; x++) {
      path.push(x, y);
    }
    commands.push({ kind: "placeRoad", road: street % 2 === 0 ? "road_dirt" : "road_paved", path });
    let lot = 0;
    for (let x = 1; x + 1 <= lastColumn; x += 3) {
      const pick = (lot + street) % 6;
      commands.push({ kind: "placeBuilding", building: pick === 2 ? "well" : pick === 4 ? "watch_post" : "house_lot", x, y: y + 1 });
      lot++;
    }
    street++;
  }
  return commands;
}

export function createDevCity(content: ContentDb, side: number, seed: number): DevCity {
  const size = Math.min(DEV_CITY_MAX_SIDE, Math.max(DEV_CITY_MIN_SIDE, Math.trunc(side)));
  const sim = createSim(content, devMap(content, size), { id: "dev-save-spike" }, seed | 0);
  for (const command of devCommands(size)) {
    sim.enqueue(command);
  }
  return { sim, side: size, seed: seed | 0, rejected: sim.applyCommands().rejected.length };
}
