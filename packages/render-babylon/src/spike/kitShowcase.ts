// Which grey-box meshes of the S1 scene can be replaced by built kit models, and the staged
// "close-up" corner where one copy of each stands with walkers beside it. Engine-free data and
// arithmetic: another engine can use the same table and the same layout.
//
// The scene description files are not changed by any of this. The replacement is a mode of the
// viewer (`?kit=1`), so the S1 budget scene keeps its 20 stand-ins of 300 to 1,200 triangles
// unless the mode is asked for.

import type { CameraPose, SpikeSceneDescription } from "./sceneDescription.js";

export interface KitModelSlot {
  /** Index into `buildingMeshes` of the stand-in that the model replaces. */
  readonly mesh: number;
  /** Path below the built-asset root (`assets/built/`), served by the app under `kit/`. */
  readonly file: string;
}

/** One model per footprint class of the scene (1x1: meshes 0-5, 2x2: 6-14, 3x3: 15-19). */
export const KIT_MODEL_SLOTS: readonly KitModelSlot[] = [
  { mesh: 0, file: "buildings/well.glb" },
  { mesh: 6, file: "buildings/house_lot_tier2.glb" },
  { mesh: 7, file: "buildings/house_lot_tier4.glb" },
  { mesh: 8, file: "buildings/kiln_working.glb" },
  { mesh: 15, file: "buildings/chalk_quarry.glb" },
];

/** A walker that stands still at a fixed place instead of following its path. */
export interface WalkerStation {
  readonly gx: number;
  readonly gy: number;
  readonly height: number;
  /** Unit direction the figure faces, in (east, north). */
  readonly faceEast: number;
  readonly faceNorth: number;
  /** Multiplies the figure's own scale. */
  readonly scale: number;
  /** Clip and frame offset to play, or null to keep the walker's own. */
  readonly clip: number | null;
  readonly frameOffset: number | null;
}

export interface ShowcasePlacement {
  readonly mesh: number;
  /** South-west tile of the footprint. */
  readonly gx: number;
  readonly gy: number;
  readonly turns: number;
  readonly height: number;
}

export interface KitShowcase {
  readonly placements: readonly ShowcasePlacement[];
  readonly stations: readonly WalkerStation[];
  readonly camera: CameraPose;
}

/**
 * The stations of the description's walker check row: `count` enlarged walkers in a west-to-east
 * row facing south, the first half on clip 0 and the second half on clip 1, with frame offsets
 * spread evenly over each loop.
 */
export function checkRowStations(description: SpikeSceneDescription): WalkerStation[] {
  const row = description.walkers.checkRow;
  const count = Math.min(row.count, description.walkers.count);
  const stations: WalkerStation[] = [];
  for (let i = 0; i < count; i++) {
    const clip = i < count / 2 ? 0 : 1;
    const frames = description.figure.clips[clip]?.frames ?? 1;
    stations.push({
      gx: row.gx + (i - (count - 1) / 2) * row.spacing,
      gy: row.gy,
      height: row.height,
      faceEast: 0,
      faceNorth: -1,
      scale: row.scale,
      clip,
      frameOffset: Math.floor(((i % (count / 2)) * frames) / (count / 2)),
    });
  }
  return stations;
}

/**
 * The close-up corner. It uses the empty block of the scene (the one the walker check row
 * stands in, 6x6 tiles inside its streets): two houses, the well and the kiln along the south
 * side, the quarry and the taller house behind them. All copies have 0 turns, so every front
 * (the kit's +z, the scene's south) faces the south street. The camera looks from the
 * south-east, which is the view of the asset contact sheets: front and right side visible.
 *
 * `doors` gives, per entry of `KIT_MODEL_SLOTS`, the model's door attach point in scene-local
 * space (x east, z north), or null. One walker at the scene's normal size stands 0.3 tiles in
 * front of each door, facing away from it; one more stands in the yard between the two rows.
 */
export function kitShowcase(description: SpikeSceneDescription, doors: ReadonlyArray<readonly [number, number, number] | null>): KitShowcase {
  const row = description.walkers.checkRow;
  // South-west tile of the 6x6 yard; the check row stands on its centre.
  const x0 = row.gx - 3;
  const y0 = row.gy - 3;
  const height = row.height;
  // Offsets inside the yard, in the order of KIT_MODEL_SLOTS: well, hut, courtyard house, kiln, quarry.
  const offsets: ReadonlyArray<readonly [number, number]> = [[3, 0], [0, 0], [4, 4], [4, 0], [0, 3]];
  const placements: ShowcasePlacement[] = [];
  const stations: WalkerStation[] = [];
  KIT_MODEL_SLOTS.forEach((slot, index) => {
    const offset = offsets[index];
    const footprint = description.buildingMeshes[slot.mesh]?.footprint ?? 1;
    if (!offset) {
      return;
    }
    const gx = x0 + offset[0];
    const gy = y0 + offset[1];
    placements.push({ mesh: slot.mesh, gx, gy, turns: 0, height });
    const door = doors[index] ?? [0, 0, -footprint / 2];
    stations.push({
      gx: gx + footprint / 2 + door[0],
      gy: gy + footprint / 2 + door[2] - 0.3,
      height,
      faceEast: 0,
      faceNorth: -1,
      scale: 1,
      clip: null,
      frameOffset: null,
    });
  });
  stations.push({ gx: x0 + 3.5, gy: y0 + 2.5, height, faceEast: 1, faceNorth: 0, scale: 1, clip: null, frameOffset: null });
  return {
    placements,
    stations,
    camera: { gx: x0 + 2, gy: y0 + 3.6, zoom: 3.5, headingDeg: 315 },
  };
}
