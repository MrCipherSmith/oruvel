// The boats of the river routes (D_trade_routes): walkers of the rules that go over open water, drawn as one model each.
//
// A boat floats: its height is that of the water of this frame, less its draught. It goes in a straight line from tile to tile, as the
// rules have it, and its bow comes round by so much a tick (`turnTowards`), so that a bend is a curve to the eye and a boat that
// sets out again turns about before the quay. Only the simulation's time counts, so a paused game shows boats that lie still.
//
// The model is fetched only for a mission that has boats (modelTable.ts). While it is not here, no boat is drawn; it is made as soon as
// the file has come. Without boats a frame costs one look at the list of walkers.

import type { Material } from "@babylonjs/core/Materials/material.js";
import type { Scene } from "@babylonjs/core/scene.js";
import type { ContentDb } from "@rc/content";
import type { SimView } from "@rc/sim-core";

import { ThinInstancer } from "../spike/thinInstancer.js";
import { WATER_SURFACE_LIFT_STEPS, worldX, worldZ, type GroundField } from "./groundMath.js";
import { createSourceMesh } from "./instanceSet.js";
import type { GameKit } from "./kit.js";
import { BOAT_MODELS } from "./modelTable.js";

/** How deep a boat lies in the water, in tiles. */
const DRAUGHT = 0.05;
/** Radians a tick: a quarter turn in about nine tenths of a tile. */
const TURN = Math.PI / 18;
/** How near a click must be to the middle of a boat, in tiles as the screen shows them. */
const REACH = 0.7;

type Projector = (x: number, y: number, z: number, out: [number, number]) => void;
interface Boat { yaw: number; tick: number; x: number; y: number; z: number; seen: number }

/** A heading that comes round to another by the shorter way, by `most` at the most. */
export function turnTowards(yaw: number, goal: number, most: number): number {
  const full = Math.PI * 2;
  let away = (goal - yaw) % full;
  if (away > Math.PI) away -= full;
  if (away <= -Math.PI) away += full;
  return Math.abs(away) <= most ? goal : yaw + Math.sign(away) * most;
}

export class BoatLayer {
  private instancer: ThinInstancer | null = null;
  private readonly kinds: readonly (string | undefined)[];
  private readonly any: boolean;
  private readonly boats = new Map<number, Boat>();
  private readonly ticksPerTile: number;
  private readonly spot: [number, number] = [0, 0];
  private frame = 0;

  constructor(private readonly scene: Scene, private readonly material: Material, private readonly kit: GameKit, private readonly field: GroundField, private readonly view: SimView, content: ContentDb) {
    this.kinds = content.walkers.kinds.map(({ id }) => BOAT_MODELS[id]);
    this.any = this.kinds.some((file) => file !== undefined);
    this.ticksPerTile = Math.max(1, content.walkers.ticksPerTile);
  }

  get count(): number {
    return this.instancer?.count ?? 0;
  }

  private source(): ThinInstancer | null {
    if (this.instancer !== null) return this.instancer;
    const file = this.kinds.find((one) => one !== undefined);
    const model = file === undefined ? undefined : this.kit.models.get(file);
    if (model === undefined) return null;
    const mesh = createSourceMesh(this.scene, "boats", model, this.material);
    // Its instances move in every frame: the bounds of the first would hide the others.
    mesh.alwaysSelectAsActiveMesh = true;
    mesh.setEnabled(false);
    this.instancer = new ThinInstancer(mesh, 4);
    return this.instancer;
  }

  /** `alpha`: how far the frame is into the tick. `levelSteps`: the water of this frame. */
  update(alpha: number, levelSteps: number): void {
    if (!this.any) return;
    const instancer = this.source();
    if (instancer === null) return;
    const { walkers, tick } = this.view;
    const { field, boats } = this;
    const { width } = field;
    const now = tick + alpha;
    this.frame++;
    const top = (levelSteps + WATER_SURFACE_LIFT_STEPS) * field.heightStep - DRAUGHT;
    let count = 0;
    for (let slot = 0; slot < walkers.slots; slot++) {
      if (walkers.alive[slot] !== 1 || this.kinds[walkers.kind[slot] ?? 0] === undefined) continue;
      const from = walkers.fromTile[slot] ?? 0;
      const to = walkers.toTile[slot] ?? from;
      const [fromX, toX] = [from % width, to % width];
      const [fromY, toY] = [(from - fromX) / width, (to - toX) / width];
      const share = from === to ? 0 : Math.max(0, ((walkers.progress[slot] ?? 0) - 1 + alpha) / this.ticksPerTile);
      const id = walkers.idAt(slot);
      // The view looks along +x to the east and +z to the north; a model's front is to the south.
      const goal = from === to ? null : Math.atan2(-(toX - fromX), toY - fromY);
      let boat = boats.get(id);
      if (boat === undefined) {
        boat = { yaw: goal ?? 0, tick: now, x: 0, y: 0, z: 0, seen: 0 };
        boats.set(id, boat);
      }
      if (goal !== null) boat.yaw = turnTowards(boat.yaw, goal, Math.max(0, now - boat.tick) * TURN);
      boat.tick = now;
      boat.seen = this.frame;
      boat.x = worldX(fromX + (toX - fromX) * share);
      boat.y = top;
      boat.z = worldZ(field, fromY + (toY - fromY) * share);
      instancer.ensureCapacity(count + 1);
      const { matrices } = instancer;
      const o = count * 16;
      const [c, s] = [Math.cos(boat.yaw), Math.sin(boat.yaw)];
      matrices.fill(0, o, o + 16);
      matrices[o] = c;
      matrices[o + 2] = -s;
      matrices[o + 5] = 1;
      matrices[o + 8] = s;
      matrices[o + 10] = c;
      matrices[o + 12] = boat.x;
      matrices[o + 13] = boat.y;
      matrices[o + 14] = boat.z;
      matrices[o + 15] = 1;
      count++;
    }
    for (const [id, boat] of boats) if (boat.seen !== this.frame) boats.delete(id);
    if (count === 0 && instancer.count === 0) return;
    instancer.count = count;
    instancer.mesh.setEnabled(count > 0);
    if (count > 0) instancer.commit();
  }

  /** The walker's id of the boat drawn under a point of the screen, or -1. */
  boatAt(clientX: number, clientY: number, project: Projector): number {
    const { spot } = this;
    let best = -1;
    let nearest = Infinity;
    for (const [id, boat] of this.boats) {
      project(boat.x, boat.y + 0.2, boat.z, spot);
      const [x, y] = spot;
      project(boat.x, boat.y + 1.2, boat.z, spot);
      const tile = Math.abs(y - spot[1]);
      const away = Math.hypot(clientX - x, clientY - y);
      if (away > tile * REACH || away >= nearest) continue;
      best = id;
      nearest = away;
    }
    return best;
  }
}
