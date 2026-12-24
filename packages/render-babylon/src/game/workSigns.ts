// What a building of the town does, seen from the street (docs/style-guide.md, "Signs of work"):
// a well that gives water to somebody has full jars on its rim and a bucket that goes down and up, a post
// that is manned has a warden on its platform and a stall that serves has a vendor at its counter
// (`posts`: the people layer draws them, as people). (Goods on a stall's counter
// and in a store's yard are models of their own, see `buildingStage`.) A building that
// stands idle has a sign over its roof: nobody works there, or no road leads there.
//
// The layer is a mirror of the view: which building works, and why not, is the simulation's
// answer (`buildings.report`). It is re-read once a day and after events that name a building
// or a road; between, only heights are written, for the few that move.

import type { ContentDb, ViewSignsDef } from "@rc/content";
import type { Material } from "@babylonjs/core/Materials/material.js";
import type { Scene } from "@babylonjs/core/scene.js";
import { RUIN_RUBBLE, type SimView } from "@rc/sim-core";

import { buildSoup } from "../spike/primitives.js";
import { worksNow } from "./buildingLayer.js";
import { buildingFacing } from "./facing.js";
import { footprintTop, type GroundField } from "./groundMath.js";
import { InstanceSet, createSourceMesh } from "./instanceSet.js";
import type { GameKit } from "./kit.js";
import { slotHex } from "./look.js";
import { SIGN_MODELS } from "./modelTable.js";

type SignName = keyof typeof SIGN_MODELS;
const NAMES = Object.keys(SIGN_MODELS) as SignName[];

/** Where a prop stands in its building's frame (the recipe's: x right, y up, z to the front). */
const AT: Readonly<Record<SignName, readonly [number, number, number]>> = {
  wellJar: [0, 0.31, 0],
  wellBucket: [-0.04, 0.4, 0.02],
  noHands: [0, 0, 0],
  noRoad: [0, 0, 0],
};

/** Somebody at their place of work: drawn by the people layer. */
export interface Post {
  readonly building: number;
  /** The walker kind the person belongs to. */
  readonly kind: "warden" | "vendor";
  /** Tile coordinates and the height of the floor there. */
  readonly x: number;
  readonly y: number;
  readonly floor: number;
  /** Facing in tile coordinates: the building's front. */
  readonly faceX: number;
  readonly faceY: number;
}

/** Where they stand in their building's frame: on the lookout before the canopy, and at the end of the counter. */
const POST_AT: Readonly<Record<Post["kind"], readonly [number, number, number]>> = { warden: [-0.08, 1.11, 0.04], vendor: [0.4, 0.05, 0.3] };

/**
 * Nobody stands in a burning building or on its rubble, and no work is shown there. The rules let a
 * post or a stall work on until it falls; the picture does not put a person in the flames.
 */
export function isAblazeOrRubble(buildings: { readonly burnDays: ArrayLike<number>; readonly ruin: ArrayLike<number> }, slot: number): boolean {
  return (buildings.burnDays[slot] ?? 0) > 0 || buildings.ruin[slot] === RUIN_RUBBLE;
}

/** Why a building stands idle, as the sign that says so; null while it works or has another trouble. */
export function idleSign(report: string | null): "noHands" | "noRoad" | null {
  return report === "report.noRoad" ? "noRoad" : report === "report.noWorkers" || report === "report.idle" ? "noHands" : null;
}

export class WorkSigns {
  private readonly sets = {} as Record<SignName, InstanceSet>;
  /** Height and quarter turns of each instance at rest. */
  private readonly heights = {} as Record<SignName, number[]>;
  /** Who stands at work now, in the order of the buildings. */
  readonly posts: Post[] = [];
  private lastTime = Number.NaN;

  constructor(
    scene: Scene, material: Material, kit: GameKit, private readonly content: ContentDb, private readonly field: GroundField, private readonly view: SimView,
    private readonly tuning: ViewSignsDef, private readonly heightOf: (id: number) => number,
  ) {
    for (const name of NAMES) {
      const source = kit.models.get(SIGN_MODELS[name]) ?? buildSoup([{ shape: "box", center: [0, 0.1, 0], size: [0.2, 0.2, 0.2], color: slotHex("blossom_pink") }], true);
      this.sets[name] = new InstanceSet(name, createSourceMesh(scene, `work:${name}`, source, material), source.triangles, 8);
      this.heights[name] = [];
    }
  }

  /** How many buildings carry a sign of idleness, and how many a sign of work. */
  get idle(): number {
    return this.sets.noHands.count + this.sets.noRoad.count;
  }

  get working(): number {
    return this.sets.wellJar.count + this.posts.length;
  }

  refresh(): void {
    const { buildings } = this.view;
    for (const name of NAMES) {
      this.sets[name].clear();
      this.heights[name].length = 0;
    }
    this.posts.length = 0;
    for (let slot = 0; slot < buildings.slots; slot++) {
      if (buildings.alive[slot] !== 1) continue;
      const kind = this.content.buildings[buildings.kind[slot] ?? -1];
      if (kind === undefined || kind.role === "house" || kind.plot !== null) continue;
      if (isAblazeOrRubble(buildings, slot)) continue;
      const sign = idleSign(buildings.report(slot));
      if (sign !== null) {
        const over = this.heightOf(buildings.idAt(slot)) + (this.tuning.signGap + (buildings.fireMarked(slot) ? this.tuning.signOverFire : 0)) / 100;
        this.put(sign, slot, over);
      } else if (worksNow(this.view, slot)) {
        if (kind.role === "water_source" && this.watersSomebody(slot)) {
          this.put("wellJar", slot, 0);
          this.put("wellBucket", slot, 0);
        } else if (kind.role === "service_post") this.man("warden", slot);
        else if (kind.role === "vendor" && buildings.stockTotal(slot) > 0) this.man("vendor", slot);
      }
    }
    for (const name of NAMES) this.sets[name].flush();
    this.lastTime = Number.NaN;
  }

  /** Whether anybody lives on the ground a water source serves: beside empty lots alone nobody draws. */
  private watersSomebody(source: number): boolean {
    const { buildings } = this.view;
    const reach = buildings.reach(source);
    if (reach === null) return false;
    for (let slot = 0; slot < buildings.slots; slot++) {
      if (buildings.alive[slot] !== 1 || (buildings.residents[slot] ?? 0) === 0) continue;
      const x = buildings.x[slot] ?? 0;
      const y = buildings.y[slot] ?? 0;
      if (x < reach.x + reach.w && x + (buildings.w[slot] ?? 1) > reach.x && y < reach.y + reach.h && y + (buildings.h[slot] ?? 1) > reach.y) return true;
    }
    return false;
  }

  /** A place in a building's frame (x right, z to the front) as tile coordinates, into `spot`; returns the quarter turns. */
  private readonly spot = { x: 0, y: 0, floor: 0 };
  private locate(slot: number, right: number, front: number): number {
    const { buildings, grid } = this.view;
    const x = buildings.x[slot] ?? 0;
    const y = buildings.y[slot] ?? 0;
    const w = buildings.w[slot] ?? 1;
    const h = buildings.h[slot] ?? 1;
    const turns = buildingFacing(grid, x, y, w, h);
    const c = turns === 0 ? 1 : turns === 2 ? -1 : 0;
    const s = turns === 1 ? 1 : turns === 3 ? -1 : 0;
    // The recipe's front (+z) is the south, as is the tile's y.
    this.spot.x = x + w / 2 + right * c - front * s;
    this.spot.y = y + h / 2 + right * s + front * c;
    this.spot.floor = footprintTop(this.field, x, y, w, h);
    return turns;
  }

  private put(name: SignName, slot: number, lift: number): void {
    const [right, up, front] = AT[name];
    const turns = this.locate(slot, right, front);
    const { x, y, floor } = this.spot;
    const height = floor + up + lift;
    this.sets[name].add(this.view.buildings.idAt(slot), 0, x, height, this.field.height - y, turns);
    this.heights[name].push(height);
  }

  private man(kind: Post["kind"], slot: number): void {
    const [right, up, front] = POST_AT[kind];
    const turns = this.locate(slot, right, front);
    const { x, y, floor } = this.spot;
    this.posts.push({ building: this.view.buildings.idAt(slot), kind, x, y, floor: floor + up, faceX: turns === 1 ? -1 : turns === 3 ? 1 : 0, faceY: turns === 0 ? 1 : turns === 2 ? -1 : 0 });
  }

  /** Every frame: the few things that move. Nothing is allocated, and nothing is written while time stands. */
  update(renderTime: number): void {
    if (renderTime === this.lastTime) return;
    this.lastTime = renderTime;
    const { tuning } = this;
    this.sway("wellBucket", renderTime, tuning.dipHundredths, -tuning.dip / 200, 1);
    this.sway("noHands", renderTime, tuning.bobHundredths, tuning.bob / 100, 0);
    this.sway("noRoad", renderTime, tuning.bobHundredths, tuning.bob / 100, 0);
  }

  private sway(name: SignName, renderTime: number, period: number, by: number, middle: number): void {
    const { instancer, count } = this.sets[name];
    if (count === 0) return;
    const heights = this.heights[name];
    for (let i = 0; i < count; i++) instancer.matrices[i * 16 + 13] = (heights[i] ?? 0) + by * (middle + Math.sin(phase(renderTime, period, i)));
    instancer.commit();
  }
}

/** Not all in step: each instance a little behind the one before it. */
function phase(renderTime: number, period: number, i: number): number {
  return ((renderTime * 100) / period + i * 0.37) * 2 * Math.PI;
}
