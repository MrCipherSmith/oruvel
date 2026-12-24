// What a building of the town does, seen from the street (docs/style-guide.md, "Signs of work"):
// a well that gives water to somebody has full jars on its rim and a bucket that goes down and up, a post
// that is manned has a warden on its platform who looks around. (Goods on a stall's counter
// and in a store's yard are models of their own, see `buildingStage`.) A building that
// stands idle has a sign over its roof: nobody works there, or no road leads there.
//
// The layer is a mirror of the view: which building works, and why not, is the simulation's
// answer (`buildings.report`). It is re-read once a day and after events that name a building
// or a road; between, only heights and one angle are written, for the few that move.

import type { ContentDb, ViewSignsDef } from "@rc/content";
import type { Material } from "@babylonjs/core/Materials/material.js";
import type { Scene } from "@babylonjs/core/scene.js";
import type { SimView } from "@rc/sim-core";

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
  watch: [-0.08, 1.11, 0.06],
  noHands: [0, 0, 0],
  noRoad: [0, 0, 0],
};

/** Why a building stands idle, as the sign that says so; null while it works or has another trouble. */
export function idleSign(report: string | null): "noHands" | "noRoad" | null {
  return report === "report.noRoad" ? "noRoad" : report === "report.noWorkers" || report === "report.idle" ? "noHands" : null;
}

export class WorkSigns {
  private readonly sets = {} as Record<SignName, InstanceSet>;
  /** Height and quarter turns of each instance at rest. */
  private readonly heights = {} as Record<SignName, number[]>;
  private readonly turns: number[] = [];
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
    return this.sets.wellJar.count + this.sets.watch.count;
  }

  refresh(): void {
    const { buildings } = this.view;
    for (const name of NAMES) {
      this.sets[name].clear();
      this.heights[name].length = 0;
    }
    this.turns.length = 0;
    for (let slot = 0; slot < buildings.slots; slot++) {
      if (buildings.alive[slot] !== 1) continue;
      const kind = this.content.buildings[buildings.kind[slot] ?? -1];
      if (kind === undefined || kind.role === "house" || kind.plot !== null) continue;
      const sign = idleSign(buildings.report(slot));
      if (sign !== null) {
        const over = this.heightOf(buildings.idAt(slot)) + (this.tuning.signGap + (buildings.fireMarked(slot) ? this.tuning.signOverFire : 0)) / 100;
        this.put(sign, slot, over);
      } else if (worksNow(this.view, slot)) {
        if (kind.role === "water_source" && this.watersSomebody(slot)) {
          this.put("wellJar", slot, 0);
          this.put("wellBucket", slot, 0);
        } else if (kind.role === "service_post") this.put("watch", slot, 0);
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

  private put(name: SignName, slot: number, lift: number): void {
    const { buildings, grid } = this.view;
    const x = buildings.x[slot] ?? 0;
    const y = buildings.y[slot] ?? 0;
    const w = buildings.w[slot] ?? 1;
    const h = buildings.h[slot] ?? 1;
    const turns = buildingFacing(grid, x, y, w, h);
    const [right, up, front] = AT[name];
    const c = turns === 0 ? 1 : turns === 2 ? -1 : 0;
    const s = turns === 1 ? 1 : turns === 3 ? -1 : 0;
    const height = footprintTop(this.field, x, y, w, h) + up + lift;
    // The recipe's front (+z) is the south, the world's z is the north.
    this.sets[name].add(buildings.idAt(slot), 0, x + w / 2 + right * c - front * s, height, this.field.height - y - h / 2 - right * s - front * c, turns);
    this.heights[name].push(height);
    if (name === "watch") this.turns.push(turns);
  }

  /** Every frame: the few things that move. Nothing is allocated, and nothing is written while time stands. */
  update(renderTime: number): void {
    if (renderTime === this.lastTime) return;
    this.lastTime = renderTime;
    const { tuning } = this;
    this.sway("wellBucket", renderTime, tuning.dipHundredths, -tuning.dip / 200, 1);
    this.sway("noHands", renderTime, tuning.bobHundredths, tuning.bob / 100, 0);
    this.sway("noRoad", renderTime, tuning.bobHundredths, tuning.bob / 100, 0);
    const { instancer, count } = this.sets.watch;
    if (count === 0) return;
    const reach = (tuning.watchDegrees * Math.PI) / 180;
    for (let i = 0; i < count; i++) {
      const angle = ((this.turns[i] ?? 0) * Math.PI) / 2 + reach * Math.sin(phase(renderTime, tuning.watchHundredths, i));
      const o = i * 16;
      const c = Math.cos(angle);
      const s = Math.sin(angle);
      instancer.matrices[o] = c;
      instancer.matrices[o + 2] = -s;
      instancer.matrices[o + 8] = s;
      instancer.matrices[o + 10] = c;
    }
    instancer.commit();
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
