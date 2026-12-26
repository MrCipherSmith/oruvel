// What a clearing of a rectangle takes: every building it touches, whole, and its road tiles.
// The core answers with counts and a refund only (`view.canDemolish`), so the things are read
// here from the grid's occupant and road layers, by the same rule: one tile is enough.

import type { ContentDb } from "@rc/content";
import { PLOT_SOWN, type SimView } from "@rc/sim-core";

import type { ClearedKind, ClearedThing, ClearingLoss, DemolishCount, LostGood, TileRect } from "./ports";

/** Reads the things under a rectangle, row by row. */
export function clearedThings(view: Pick<SimView, "grid" | "buildings">, rect: TileRect): ClearedThing[] {
  const { grid, buildings } = view;
  const things: ClearedThing[] = [];
  const seen = new Set<number>();
  for (let y = Math.max(0, rect.y); y < Math.min(grid.height, rect.y + rect.h); y++) {
    for (let x = Math.max(0, rect.x); x < Math.min(grid.width, rect.x + rect.w); x++) {
      const tile = y * grid.width + x;
      const building = grid.layers.occupant[tile] ?? -1;
      if (building >= 0 && !seen.has(building)) {
        seen.add(building);
        const slot = buildings.slotOf(building);
        things.push({ building, x: buildings.x[slot] ?? x, y: buildings.y[slot] ?? y, w: buildings.w[slot] ?? 1, h: buildings.h[slot] ?? 1 });
      }
      if ((grid.layers.road[tile] ?? 0) !== 0) things.push({ building: -1, x, y, w: 1, h: 1 });
    }
  }
  return things;
}

function countKinds(view: SimView, content: ContentDb, things: readonly ClearedThing[]): ClearedKind[] {
  const buildings = content.buildings.map(() => 0);
  const roads = content.roads.map(() => 0);
  for (const thing of things) {
    const isRoad = thing.building < 0;
    const index = isRoad ? (view.grid.layers.road[thing.y * view.grid.width + thing.x] ?? 0) - 1 : (view.buildings.kind[view.buildings.slotOf(thing.building)] ?? -1);
    const counts = isRoad ? roads : buildings;
    counts[index] = (counts[index] ?? 0) + 1;
  }
  const named = (kinds: readonly { readonly nameKey: string }[], counts: readonly number[]): ClearedKind[] =>
    kinds.map((kind, i) => ({ nameKey: kind.nameKey, count: counts[i] ?? 0 })).filter((kind) => kind.count > 0);
  return [...named(content.buildings, buildings), ...named(content.roads, roads)];
}

/** What goes with the buildings: the core gives nothing of it back (`demolishBuilding`). A larder is left out, as the core's book does: it is used up already. */
function lossOf(view: SimView, content: ContentDb, things: readonly ClearedThing[]): ClearingLoss {
  const b = view.buildings;
  const goods = content.goods.map(() => 0);
  const harvest = content.goods.map(() => 0);
  const crops = content.goods.map(() => 0);
  let residents = 0;
  let workers = 0;
  let packAnimals = 0;
  for (const thing of things) {
    if (thing.building < 0) continue;
    const slot = b.slotOf(thing.building);
    residents += b.residents[slot] ?? 0;
    workers += b.staff[slot] ?? 0;
    packAnimals += b.packAnimal[slot] ?? 0;
    const plot = view.plot(slot);
    if (plot?.state === PLOT_SOWN && plot.good >= 0) crops[plot.good] = (crops[plot.good] ?? 0) + plot.expected;
    if (content.buildings[b.kind[slot] ?? -1]?.role === "house") continue;
    const into = plot === null ? goods : harvest;
    for (let good = 0; good < content.goods.length; good++) into[good] = (into[good] ?? 0) + b.stock(slot, good);
  }
  const named = (amounts: readonly number[]): LostGood[] =>
    content.goods.map((good, i) => ({ nameKey: good.nameKey, amount: amounts[i] ?? 0 })).filter(({ amount }) => amount > 0);
  return { goods: named(goods), harvest: named(harvest), crops: named(crops), residents, workers, ...(packAnimals > 0 ? { packAnimals } : {}) };
}

/** `ToolWorld.demolishCount` over the simulation. A pointer that rests or moves within a tile gets the last answer again. */
export function createDemolishCount(view: SimView, content: ContentDb): (rect: TileRect) => DemolishCount {
  let last: DemolishCount | null = null;
  let lastRect: TileRect = { x: 0, y: 0, w: 0, h: 0 };
  let lastTick = -1;
  let lastCommands = -1;
  /** A crop that would give something: it is lost like a stock, also in an hour when nobody works on it. */
  const cropStands = (slot: number): boolean => {
    const plot = view.plot(slot);
    return plot !== null && plot.state === PLOT_SOWN && plot.expected > 0;
  };
  return (rect) => {
    const tick = view.tick;
    const commands = view.commandLog.length;
    const sameRect = rect.x === lastRect.x && rect.y === lastRect.y && rect.w === lastRect.w && rect.h === lastRect.h;
    if (last !== null && sameRect && tick === lastTick && commands === lastCommands) return last;
    const { reason, buildings, roadTiles, refund, monument } = view.canDemolish(rect.x, rect.y, rect.x + rect.w - 1, rect.y + rect.h - 1);
    const things = clearedThings(view, rect);
    let occupiedHouses = 0;
    let inUse = 0;
    for (const thing of things) {
      if (thing.building < 0) continue;
      const slot = view.buildings.slotOf(thing.building);
      if ((view.buildings.residents[slot] ?? 0) > 0) occupiedHouses += 1;
      else if ((view.buildings.staff[slot] ?? 0) > 0 || view.buildings.stockTotal(slot) > 0 || cropStands(slot)) inUse += 1;
    }
    last = { ...(monument < 0 ? {} : { monument: content.buildings[view.buildings.kind[monument] ?? -1]?.nameKey ?? "" }), reason, buildings, roadTiles, occupiedHouses, inUse, refund, things, kinds: countKinds(view, content, things), lost: lossOf(view, content, things) };
    lastRect = rect;
    lastTick = tick;
    lastCommands = commands;
    return last;
  };
}
