// Saplings the Dorruvan left (systems/mission/guests.ts, "THE SAPLING"). One grows beside a building and adds its
// stamp to the ground around it, on top of the building's own (systems/desirability). It goes when that building is
// cleared, stays beside rubble, and is part of the derived layer when that is built from scratch.
import type { Grid } from "../../grid/grid";
import { resolveId } from "../../entities/stores";
import type { SimState } from "../../kernel/state";
import { stampGround } from "../desirability/desirability";
import { treeAt } from "./guest-state";
import type { TreeState } from "./guest-state";

function stamp(state: SimState, grid: Grid, layer: Int16Array, tree: TreeState, sign: number): void {
  const b = state.buildings;
  const slot = resolveId(b, tree.building);
  if (slot >= 0) stampGround(grid, layer, tree, b.x[slot] as number, b.y[slot] as number, b.w[slot] as number, b.h[slot] as number, sign);
}

export function plantTree(state: SimState, tree: TreeState): void {
  state.guests.trees.push(tree);
  stamp(state, state.grid, state.grid.layers.desirability, tree, 1);
}

/** Takes the sapling beside a building away, while the building still stands; null when there is none. */
export function fellTree(state: SimState, building: number): TreeState | null {
  const tree = treeAt(state.guests, building);
  if (tree === null) return null;
  stamp(state, state.grid, state.grid.layers.desirability, tree, -1);
  state.guests.trees = state.guests.trees.filter((other) => other !== tree);
  return tree;
}

/** Adds the stamps of all saplings to a layer that is built from scratch. */
export function stampTrees(state: SimState, grid: Grid, layer: Int16Array): void {
  const { trees } = state.guests;
  for (let i = 0; i < trees.length; i++) stamp(state, grid, layer, trees[i] as TreeState, 1);
}
