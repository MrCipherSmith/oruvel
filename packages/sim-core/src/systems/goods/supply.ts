// Why no load goes between a store and a plot, a stall, a workshop or a yard now: read-only answers for the
// panels, the Herald and the signs (D_round_3_first_player). Nothing here is a rule and
// nothing here writes state. The rules are cartage.ts's: a load goes to the nearest storage
// that works, will do, and lies within `cartSearchLimit` road steps of any road tile the
// building touches. These answers say which part of that fails, one cause at a time, and
// where the break in the road is.
//
// The causes are ruled out in one order, looking first at the stores that would do if the
// road were right: a store that works is joined by road and too far away; only water stands
// on the way to it; no road joins it. Then a store that has no road of its own, one that has
// too few hands; and for a crop, stores that are all full. When no store is left to blame,
// there is none that takes the crop, or none that holds what the stall sells.
import type { BuildingKindDef } from "@rc/content";
import { RUIN_RUBBLE } from "../../entities/buildings";
import { NO_ENTITY, resolveId } from "../../entities/stores";
import type { SimContext } from "../../kernel/state";
import { acceptsCategory, doorTilesOf, firstGoodHeld, footprintDistance, hasRoadAccess, isWorking, kindOf, roomFor, surplusOf } from "../city/rules";
import { goodToBuy, hasBareShelf, readyToSend, unitsAsked } from "./cartage";
import { missingInput, recipeOf, unitsHeld } from "./production";

/** Why a crop that lies on a plot finds no store (text keys). */
export const CART_BLOCKS = [
  "report.cart.noStore",
  "report.cart.storeNoRoad",
  "report.cart.storeNoWorkers",
  "report.cart.storeFull",
  "report.cart.far",
  "report.cart.flooded",
  "report.cart.apart",
] as const;
export type CartBlockReason = (typeof CART_BLOCKS)[number];

/** Why a stall's buyer finds no store to fetch from (text keys). */
export const SUPPLY_BLOCKS = [
  "report.supply.noStore",
  "report.supply.storeNoRoad",
  "report.supply.storeNoWorkers",
  "report.supply.far",
  "report.supply.flooded",
  "report.supply.apart",
] as const;
export type SupplyBlockReason = (typeof SUPPLY_BLOCKS)[number];

/**
 * Why what a producer made finds no taker, a workshop or a store, and why a yard cannot send away
 * what it is told to (text keys).
 */
export const OUTPUT_BLOCKS = [
  "report.output.noStore",
  "report.output.storeNoRoad",
  "report.output.storeNoWorkers",
  "report.output.storeFull",
  "report.output.far",
  "report.output.flooded",
  "report.output.apart",
] as const;
export type OutputBlockReason = (typeof OUTPUT_BLOCKS)[number];

/** Why the input a workshop lacks does not come: from a yard that holds it or a building that makes it (text keys). */
export const INPUT_BLOCKS = [
  "report.input.noStore",
  "report.input.storeNoRoad",
  "report.input.storeNoWorkers",
  "report.input.far",
  "report.input.flooded",
  "report.input.apart",
] as const;
export type InputBlockReason = (typeof INPUT_BLOCKS)[number];

/** The good a building lacks for its next cycle, its next day with a tool or its next round, or -1. */
export function missingNeed(ctx: SimContext, slot: number): number {
  const { producer, consumes } = kindOf(ctx.content, ctx.state.buildings, slot);
  if (consumes !== null && unitsHeld(ctx, slot, consumes.good) < consumes.units) return consumes.good;
  if (producer === null) return -1;
  const good = missingInput(ctx, slot, recipeOf(ctx, slot, producer));
  if (good >= 0 || producer.upkeep === null) return good;
  return unitsHeld(ctx, slot, producer.upkeep.good) === 0 ? producer.upkeep.good : -1;
}

type Fault = "noStore" | "storeNoRoad" | "storeNoWorkers" | "storeFull" | "far" | "flooded" | "apart";

export interface HaulBlock {
  readonly fault: Fault;
  /** Slot of the store at fault, or -1. */
  readonly store: number;
  /** Road steps to it, when it is joined and too far away; else -1. */
  readonly steps: number;
}

/** Where two road networks come nearest to each other. */
export interface RoadGapAnswer {
  /** The first tile without a road on the shortest way across, counted from the first building's roads. */
  readonly x: number;
  readonly y: number;
  /** Tiles of road that are missing on that way. */
  readonly tiles: number;
  /**
   * The building that stands in the street, when moving it out of the way costs less than the
   * way round it: x and y are then the first tile under it. -1 for open ground.
   */
  readonly building: number;
}

export interface Supply {
  /** Why the crop in a slot is not carted away; null when it can be, or when there is none. */
  cart(slot: number): HaulBlock | null;
  /** Why the buyer of the stall in a slot is not sent; null when a store would serve it, or for any other kind. */
  buy(slot: number): HaulBlock | null;
  /** Why the output of the producer in a slot has no way out; null while it has one, or while too little lies there to send. */
  output(slot: number): HaulBlock | null;
  /** Why what the workshop, quarry or post in a slot lacks (`missingNeed`) cannot come; null when nothing is missing, or when a yard or a maker in reach will bring it. */
  input(slot: number): HaulBlock | null;
  /** Why the goods yard in a slot cannot send away what it holds against the steward's rule; null when it can, or holds nothing like that. */
  send(slot: number): HaulBlock | null;
  /**
   * The cheapest way between the roads of two buildings: across open ground, or through one
   * building that stands in the street between them (a well dug on the line of a path cut a
   * player's town in two, and the way round it was 14 tiles). Null when a road joins them
   * already, when one of them has no road, or when there is neither.
   */
  gap(slot: number, other: number): RoadGapAnswer | null;
}

export function createSupply(ctx: SimContext): Supply {
  const grid = ctx.state.grid;
  const width = grid.width;
  const height = grid.height;
  const steps = new Int32Array(width * height);
  const via = new Int32Array(width * height);
  const queue = new Int32Array(width * height);
  const doors: number[] = [];

  /** Road steps from the road tiles of a building to every road tile it is joined to. `dry` leaves out what lies under water. */
  const walk = (slot: number, dry: boolean): number => {
    const { road, flood } = grid.layers;
    steps.fill(-1);
    let head = 0;
    let tail = 0;
    const n = doorTilesOf(ctx, slot, doors);
    for (let k = 0; k < n; k++) {
      const t = doors[k] as number;
      steps[t] = 0;
      queue[tail++] = t;
    }
    while (head < tail) {
      const t = queue[head++] as number;
      const x = t % width;
      const next = (steps[t] as number) + 1;
      for (let side = 0; side < 4; side++) {
        const to = side === 0 ? t - width : side === 1 ? (x + 1 < width ? t + 1 : -1) : side === 2 ? t + width : x > 0 ? t - 1 : -1;
        if (to < 0 || to >= steps.length || steps[to] !== -1 || road[to] === 0 || (dry && flood[to] !== 0)) continue;
        steps[to] = next;
        queue[tail++] = to;
      }
    }
    return tail;
  };
  /** The fewest steps of the last walk to a road tile of a building, or -1. */
  const stepsTo = (slot: number): number => {
    const n = doorTilesOf(ctx, slot, doors);
    let best = -1;
    for (let k = 0; k < n; k++) {
      const here = steps[doors[k] as number] as number;
      if (here >= 0 && (best < 0 || here < best)) best = here;
    }
    return best;
  };
  const apart = (a: number, c: number): number => {
    const b = ctx.state.buildings;
    return footprintDistance(
      b.x[a] as number, b.y[a] as number, b.w[a] as number, b.h[a] as number,
      b.x[c] as number, b.y[c] as number, b.w[c] as number, b.h[c] as number,
    );
  };

  /** One cause for a building and the stores that would do for it. */
  const block = (slot: number, wanted: (store: number, kind: BuildingKindDef) => boolean, full: number): HaulBlock | null => {
    const b = ctx.state.buildings;
    const limit = ctx.content.walkers.cartSearchLimit;
    const ready: number[] = [];
    let noRoad = -1;
    let noHands = -1;
    for (let i = 0; i < b.highWater; i++) {
      if (b.alive[i] !== 1 || b.ruin[i] === RUIN_RUBBLE) continue;
      const kind = kindOf(ctx.content, b, i);
      if (i === slot || !wanted(i, kind)) continue;
      if (!hasRoadAccess(ctx, i)) {
        if (noRoad < 0) noRoad = i;
      } else if (!isWorking(ctx, i)) {
        if (noHands < 0) noHands = i;
      } else {
        ready.push(i);
      }
    }
    /** The nearest of the ready stores by the last walk; -1 when it reached none. */
    const nearest = (): { store: number; steps: number } => {
      let store = -1;
      let best = -1;
      for (const candidate of ready) {
        const here = stepsTo(candidate);
        if (here < 0 || (best >= 0 && here >= best)) continue;
        best = here;
        store = candidate;
      }
      return { store, steps: best };
    };
    if (ready.length > 0) {
      walk(slot, true);
      const joined = nearest();
      if (joined.store >= 0 && joined.steps <= limit) return null;
      walk(slot, false);
      const wet = nearest();
      if (wet.store >= 0 && wet.steps <= limit) return { fault: "flooded", store: wet.store, steps: -1 };
      if (joined.store >= 0) return { fault: "far", store: joined.store, steps: joined.steps };
      if (wet.store >= 0) return { fault: "far", store: wet.store, steps: wet.steps };
      let store = ready[0] as number;
      for (const candidate of ready) if (apart(slot, candidate) < apart(slot, store)) store = candidate;
      return { fault: "apart", store, steps: -1 };
    }
    if (noRoad >= 0) return { fault: "storeNoRoad", store: noRoad, steps: -1 };
    if (noHands >= 0) return { fault: "storeNoWorkers", store: noHands, steps: -1 };
    return full >= 0 ? { fault: "storeFull", store: full, steps: -1 } : { fault: "noStore", store: -1, steps: -1 };
  };

  /**
   * The one building between two road tiles that face each other across it, the first network
   * being the first `reached` tiles of `queue` and the second `target`: the narrowest. Homes
   * are left where they are, and so are plots and the two buildings that are asked about.
   */
  const inTheStreet = (reached: number, target: Uint8Array, slot: number, other: number, maxStep: number): (RoadGapAnswer & { readonly cost: number }) | null => {
    const { occupant, height: ground } = grid.layers;
    const b = ctx.state.buildings;
    let best: (RoadGapAnswer & { readonly cost: number }) | null = null;
    for (let k = 0; k < reached; k++) {
      const from = queue[k] as number;
      const x = from % width;
      const y = (from / width) | 0;
      for (let side = 0; side < 4; side++) {
        const dx = side === 1 ? 1 : side === 3 ? -1 : 0;
        const dy = side === 0 ? -1 : side === 2 ? 1 : 0;
        let tx = x + dx;
        let ty = y + dy;
        if (tx < 0 || ty < 0 || tx >= width || ty >= height) continue;
        const first = ty * width + tx;
        const id = occupant[first] as number;
        if (id === NO_ENTITY) continue;
        const at = resolveId(b, id);
        if (at < 0 || at === slot || at === other) continue;
        const kind = kindOf(ctx.content, b, at);
        if (kind.role === "house" || kind.plot !== null) continue;
        let tiles = 0;
        while (tx >= 0 && ty >= 0 && tx < width && ty < height && occupant[ty * width + tx] === id) {
          tiles += 1;
          tx += dx;
          ty += dy;
        }
        if (tx < 0 || ty < 0 || tx >= width || ty >= height) continue;
        const to = ty * width + tx;
        const level = ground[first] as number;
        if (target[to] !== 1 || Math.abs(level - (ground[from] as number)) > maxStep || Math.abs(level - (ground[to] as number)) > maxStep) continue;
        if (best === null || tiles < best.tiles) best = { x: first % width, y: (first / width) | 0, tiles, building: id, cost: kind.cost };
      }
    }
    return best;
  };

  /** One cause for a good that is to leave the building: no store takes it, and with `workshops` nobody asks for it either. */
  const outgoing = (slot: number, good: number, workshops: boolean): HaulBlock | null => {
    const category = ctx.content.goods[good]?.category;
    const b = ctx.state.buildings;
    let full = -1;
    for (let i = 0; i < b.highWater && full < 0; i++) {
      if (i === slot || b.alive[i] !== 1 || b.ruin[i] === RUIN_RUBBLE) continue;
      const storage = kindOf(ctx.content, b, i).storage;
      if (storage !== null && acceptsCategory(storage.accepts, category) && roomFor(ctx, i, good) === 0) full = i;
    }
    return block(slot, (other) => roomFor(ctx, other, good) > 0 || (workshops && unitsAsked(ctx, other, good) > 0), full);
  };

  return {
    cart(slot) {
      const good = firstGoodHeld(ctx.state, slot);
      const kind = kindOf(ctx.content, ctx.state.buildings, slot);
      if (good < 0 || kind.producer !== null || kind.storage !== null) return null;
      return outgoing(slot, good, true);
    },
    output(slot) {
      const producer = kindOf(ctx.content, ctx.state.buildings, slot).producer;
      if (producer === null || !readyToSend(ctx, slot)) return null;
      return outgoing(slot, recipeOf(ctx, slot, producer).output.good, true);
    },
    input(slot) {
      const good = missingNeed(ctx, slot);
      if (good < 0) return null;
      return block(slot, (other, kind) => {
        if (kind.producer !== null) return recipeOf(ctx, other, kind.producer).output.good === good;
        return kind.storage !== null && kind.storage.carters > 0 && unitsHeld(ctx, other, good) > 0;
      }, -1);
    },
    send(slot) {
      for (let good = 0; good < ctx.content.goods.length; good++) if (surplusOf(ctx.state, slot, good) > 0) return outgoing(slot, good, true);
      return null;
    },
    buy(slot) {
      const vendor = kindOf(ctx.content, ctx.state.buildings, slot).vendor;
      return vendor === null || !hasBareShelf(ctx, slot) ? null : block(slot, (store) => goodToBuy(ctx, slot, store, false) >= 0, -1);
    },
    gap(slot, other) {
      const { road, occupant, terrain, height: ground } = grid.layers;
      // Every road tile the other building is joined to will do.
      const target = new Uint8Array(width * height);
      const goals = walk(other, false);
      for (let k = 0; k < goals; k++) target[queue[k] as number] = 1;
      let reached = walk(slot, false);
      if (goals === 0 || reached === 0) return null;
      for (let k = 0; k < reached; k++) if (target[queue[k] as number] === 1) return null;
      let maxStep = 0;
      for (const kind of ctx.content.roads) if (kind.maxStep > maxStep) maxStep = kind.maxStep;
      const street = inTheStreet(reached, target, slot, other, maxStep);
      const through: RoadGapAnswer | null = street === null ? null : { x: street.x, y: street.y, tiles: street.tiles, building: street.building };
      const tilePrice = ctx.content.roads[0]?.cost ?? 0;
      // Outward from every road tile the first building is joined to (they stand in `queue`),
      // over tiles that have a road or could take one.
      for (let k = 0; k < reached; k++) steps[queue[k] as number] = 0;
      let head = 0;
      while (head < reached) {
        const t = queue[head++] as number;
        if (target[t] === 1) {
          let missing = 0;
          let first = -1;
          for (let at = t; steps[at] !== 0; at = via[at] as number) {
            if (road[at] !== 0) continue;
            missing += 1;
            first = at;
          }
          if (street !== null && street.cost + street.tiles * tilePrice < missing * tilePrice) return through;
          return { x: first % width, y: (first / width) | 0, tiles: missing, building: NO_ENTITY };
        }
        const x = t % width;
        for (let side = 0; side < 4; side++) {
          const to = side === 0 ? t - width : side === 1 ? (x + 1 < width ? t + 1 : -1) : side === 2 ? t + width : x > 0 ? t - 1 : -1;
          if (to < 0 || to >= steps.length || steps[to] !== -1) continue;
          if (road[to] === 0 && (occupant[to] !== NO_ENTITY || ctx.content.terrain[terrain[to] as number]?.roadable !== true)) continue;
          const rise = (ground[to] as number) - (ground[t] as number);
          if (rise > maxStep || -rise > maxStep) continue;
          steps[to] = (steps[t] as number) + 1;
          via[to] = t;
          queue[reached++] = to;
        }
      }
      return through;
    },
  };
}
