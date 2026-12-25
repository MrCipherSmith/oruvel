// Buildings (M1-28, REN-M4, REN-X1): one source mesh per model file, which is one per
// (kind, variant, stage), and every placed building a thin instance of it. The layer is a
// mirror: it changes only when the view is told about an event (REN-M9).
//
// A kind without a model, or whose model does not fit its footprint, is drawn as a plain box
// of the footprint, so missing art is visible instead of invisible.

import type { BuildingKindDef, ContentDb } from "@rc/content";
import type { Material } from "@babylonjs/core/Materials/material.js";
import type { Scene } from "@babylonjs/core/scene.js";
import { RUIN_RUBBLE, type SimView } from "@rc/sim-core";

import type { KitModel } from "../spike/kitGlb.js";
import { buildSoup } from "../spike/primitives.js";
import { buildingFacing } from "./facing.js";
import { footprintTop, tileTop, type GroundField } from "./groundMath.js";
import { InstanceSet, createSourceMesh, type SourceGeometry } from "./instanceSet.js";
import type { GameKit } from "./kit.js";
import { roofPoint, type RoofPoint } from "./signPlan.js";
import { BUILDING_MODELS, buildingModelFile, buildingStage, rubbleModelFile, secondBuild, type PlotMonths, type StageFacts } from "./modelTable.js";

/** Whether a building does its work now: nothing to complain about, and it does not burn. */
export function worksNow(view: SimView, slot: number): boolean {
  return view.buildings.report(slot) === null && view.buildings.efficiency(slot) > 0;
}

/** The stage of a building that burnt down: rubble of its footprint in place of its model. */
const STAGE_RUBBLE = -1;

interface BuildingRecord {
  set: number;
  /** One slot per instance: one for a model, one per footprint tile for flat pieces. */
  slots: number[];
  kind: number;
  stage: number;
  w: number;
  h: number;
}

function toHex(color: readonly [number, number, number]): string {
  return `#${color.map((c) => Math.round(Math.min(1, Math.max(0, c)) * 255).toString(16).padStart(2, "0")).join("")}`;
}

export class BuildingLayer {
  /** Kinds drawn as a fallback box at least once, by content id. */
  readonly fallbackKinds = new Set<string>();
  private readonly sets: InstanceSet[] = [];
  /** Height of each set's model above the ground it stands on. */
  private readonly heights: number[] = [];
  /** Where each set's model carries a sign, in its own frame. */
  private readonly roofs: RoofPoint[] = [];
  private readonly setByKey = new Map<string, number>();
  private readonly records = new Map<number, BuildingRecord>();
  private readonly scene: Scene;
  private readonly material: Material;
  private readonly kit: GameKit;
  private readonly content: ContentDb;
  private readonly field: GroundField;
  private readonly view: SimView;
  private readonly fallbackHex: string;
  private readonly storeLevels: readonly number[];
  /** Per slot: how a house of the lowest tier was seen last (0 other, 1 empty, 2 awaited, 3 lived in). */
  private seen = new Uint8Array(64);
  private total = 0;
  /** The geometry behind each set, and the sets whose sunk walls wait for an upload. */
  private readonly geometries: SourceGeometry[] = [];
  private readonly sunkSets = new Set<InstanceSet>();
  /** Whether a lot that was given up still shows its closed house: set by the layer that remembers it. */
  standsClosed: (id: number) => boolean = () => false;

  constructor(scene: Scene, material: Material, kit: GameKit, content: ContentDb, field: GroundField, view: SimView, fallbackColor: readonly [number, number, number], storeLevels: readonly number[]) {
    this.storeLevels = storeLevels;
    this.scene = scene;
    this.material = material;
    this.kit = kit;
    this.content = content;
    this.field = field;
    this.view = view;
    this.fallbackHex = toHex(fallbackColor);
  }

  get instanceCount(): number {
    return this.total;
  }

  get buildingCount(): number {
    return this.records.size;
  }

  /** Source meshes that have at least one instance: the draw calls of this layer. */
  get sourceMeshesInUse(): number {
    let used = 0;
    for (const set of this.sets) {
      if (set.count > 0) used++;
    }
    return used;
  }

  /** Mirrors a building that the simulation reported as added. */
  add(id: number): void {
    if (this.records.has(id)) {
      this.remove(id);
    }
    const buildings = this.view.buildings;
    const slot = buildings.slotOf(id);
    if (slot < 0) {
      return;
    }
    const kindIndex = buildings.kind[slot] ?? 0;
    const kind = this.content.buildings[kindIndex];
    if (!kind) {
      return;
    }
    const x = buildings.x[slot] ?? 0;
    const y = buildings.y[slot] ?? 0;
    // The size of this instance: a drawn plot has its own.
    const w = buildings.w[slot] ?? kind.w;
    const h = buildings.h[slot] ?? kind.h;
    const stage = this.stageOf(slot);
    const { field } = this;
    const model = this.modelFor(kind.id, w, h, stage);
    const record: BuildingRecord = { set: model.set, slots: [], kind: kindIndex, stage, w, h };
    const set = this.sets[model.set];
    if (!set) {
      return;
    }
    if (model.perTile) {
      for (let ty = y; ty < y + h; ty++) {
        for (let tx = x; tx < x + w; tx++) {
          record.slots.push(set.add(id, record.slots.length, tx + 0.5, tileTop(field, tx, ty), field.height - ty - 0.5, 0));
        }
      }
    } else {
      const top = footprintTop(field, x, y, w, h);
      record.slots.push(set.add(id, 0, x + w / 2, top, field.height - y - h / 2, this.facing(x, y, w, h)));
    }
    this.total += record.slots.length;
    this.records.set(id, record);
  }

  remove(id: number): void {
    const record = this.records.get(id);
    if (!record) {
      return;
    }
    const set = this.sets[record.set];
    if (set) {
      // Highest slot first, so that a swap never moves one of this building's own instances
      // into a slot that is still to be removed.
      const slots = record.slots.slice().sort((a, b) => b - a);
      for (const slot of slots) {
        if (set.removeAt(slot)) {
          const moved = this.records.get(set.owner[slot] ?? -1);
          if (moved) {
            moved.slots[set.part[slot] ?? 0] = slot;
          }
        }
      }
    }
    this.total -= record.slots.length;
    this.records.delete(id);
  }

  /**
   * Re-reads one building after an event that names it: when its state now asks for another
   * stage model (a house tier, a plot's growth), the instance moves to that source mesh.
   */
  refresh(id: number): void {
    const record = this.records.get(id);
    const slot = this.view.buildings.slotOf(id);
    if (slot < 0) {
      this.remove(id);
      return;
    }
    if (!record || record.stage !== this.stageOf(slot) || record.kind !== (this.view.buildings.kind[slot] ?? 0)) {
      this.add(id);
    }
  }

  /**
   * Finds the lots whose people came, left or set out since the last call: no event names a lot
   * when a family sets out for it. Called with every sync; it only compares three columns.
   */
  refreshLots(): boolean {
    const { buildings } = this.view;
    if (this.seen.length < buildings.slots) {
      const grown = new Uint8Array(buildings.slots * 2);
      grown.set(this.seen);
      this.seen = grown;
    }
    let changed = false;
    for (let slot = 0; slot < buildings.slots; slot++) {
      const isLot = buildings.alive[slot] === 1 && (buildings.tier[slot] ?? 0) <= 0 && this.content.buildings[buildings.kind[slot] ?? 0]?.role === "house";
      const now = !isLot ? 0 : (buildings.residents[slot] ?? 0) > 0 ? 3 : (buildings.arriving[slot] ?? 0) > 0 ? 2 : 1;
      if (this.seen[slot] === now) continue;
      this.seen[slot] = now;
      if (now === 0) continue;
      this.refresh(buildings.idAt(slot));
      changed = true;
    }
    return changed;
  }

  /** Re-reads every building: once a day, because crops change their look with the month and stores with their stock. */
  refreshAll(): void {
    for (const id of [...this.records.keys()]) {
      this.refresh(id);
    }
  }

  /** The footprint a mirrored building was drawn with, or null. Still known while its removal is handled. */
  sizeOf(id: number): { readonly w: number; readonly h: number } | null {
    return this.records.get(id) ?? null;
  }

  /** Whether a building is one model on the highest tile of its footprint, not a flat piece on each tile. */
  isLevel(id: number): boolean {
    return this.records.get(id)?.slots.length === 1;
  }

  /** Tells which instances draw a building; nothing for a building that is not mirrored. */
  visit(id: number, take: (set: InstanceSet, slot: number) => void): void {
    const record = this.records.get(id);
    const set = record === undefined ? undefined : this.sets[record.set];
    if (!record || !set) return;
    for (const slot of record.slots) take(set, slot);
  }

  /** How high a mirrored building reaches above its ground, or 0 for one that is not drawn. */
  heightOf(id: number): number {
    return this.heights[this.records.get(id)?.set ?? -1] ?? 0;
  }

  /** The model a mirrored building is drawn with, or null: where a fire looks for its roofs and doors. */
  modelOf(id: number): { readonly key: string; readonly geometry: SourceGeometry } | null {
    const at = this.records.get(id)?.set ?? -1;
    const set = this.sets[at];
    const geometry = this.geometries[at];
    return set === undefined || geometry === undefined ? null : { key: set.name, geometry };
  }

  /** Lets a building sink by a share of its height, or stand again with 0: walls that a fire brings down. */
  sink(id: number, share: number): void {
    const record = this.records.get(id);
    const set = record === undefined ? undefined : this.sets[record.set];
    if (!record || !set) return;
    for (const slot of record.slots) set.instancer.matrices[slot * 16 + 5] = 1 - share;
    this.sunkSets.add(set);
  }

  /** Uploads what `sink` wrote. */
  commitSunk(): void {
    if (this.sunkSets.size === 0) return;
    for (const set of this.sunkSets) if (set.count > 0) set.instancer.commit();
    this.sunkSets.clear();
  }

  /** The point of its roof on which a mirrored building's sign stands, in the model's own frame; null for one that is not drawn. */
  roofOf(id: number): RoofPoint | null {
    return this.roofs[this.records.get(id)?.set ?? -1] ?? null;
  }

  /** Rebuilds the whole mirror from the view: at creation and after a load, never per frame. */
  resync(): void {
    for (const set of this.sets) {
      set.clear();
    }
    this.records.clear();
    this.total = 0;
    const buildings = this.view.buildings;
    for (let slot = 0; slot < buildings.slots; slot++) {
      if (buildings.alive[slot] === 1) {
        this.add(buildings.idAt(slot));
      }
    }
  }

  flush(): void {
    for (const set of this.sets) {
      set.flush();
    }
  }

  /** The geometry a ghost of this kind shows: the first stage's model, or the fallback box. */
  ghostGeometry(kindId: string, w: number, h: number): { readonly key: string; readonly source: KitModel | ReturnType<typeof buildSoup>; readonly perTile: boolean } {
    const picked = buildingModelFile(kindId, 0);
    const model = picked ? this.kit.models.get(picked.file) : undefined;
    if (picked && model && this.fits(model, w, h, picked.perTile)) {
      return { key: picked.file, source: model, perTile: picked.perTile };
    }
    return { key: `box:${w}x${h}`, source: this.fallbackSoup(w, h), perTile: false };
  }

  /** Quarter turns that point the front (south at 0) to a side with a road, south first. */
  facing(x: number, y: number, w: number, h: number): number {
    return buildingFacing(this.view.grid, x, y, w, h);
  }

  private stageOf(slot: number): number {
    const buildings = this.view.buildings;
    const kind = this.content.buildings[buildings.kind[slot] ?? 0];
    if (!kind) return 0;
    if (buildings.ruin[slot] === RUIN_RUBBLE) return STAGE_RUBBLE;
    const plot: PlotMonths | null =
      kind.plot === null ? null : { first: this.content.calendar.seasons[kind.plot.growSeason]?.firstMonth ?? 0, harvest: kind.plot.harvestMonth };
    const facts: StageFacts = {
      state: buildings.state[slot] ?? 0, tier: buildings.tier[slot] ?? 0, month: this.view.date().monthIndex,
      residents: buildings.residents[slot] ?? 0, arriving: buildings.arriving[slot] ?? 0, closed: this.standsClosed(buildings.idAt(slot)),
      stockPercent: this.stockPercent(slot, kind), works: kind.role === "vendor" && worksNow(this.view, slot),
      hands: buildings.efficiency(slot) >= Math.max(1, this.content.labour.minEfficiencyPercent),
      secondBuild: secondBuild(buildings.x[slot] ?? 0, buildings.y[slot] ?? 0),
    };
    return buildingStage(kind.role, facts, plot, this.storeLevels, BUILDING_MODELS[kind.id]?.byHands === true);
  }

  /** How full a store or a stall is; the last unit still counts as one percent. */
  private stockPercent(slot: number, kind: BuildingKindDef): number {
    const room = kind.storage?.capacity ?? kind.vendor?.stockRoom ?? 0;
    const held = room > 0 ? this.view.buildings.stockTotal(slot) : 0;
    return held === 0 ? 0 : Math.min(100, Math.max(1, Math.floor((held * 100) / room)));
  }

  private fits(model: KitModel, w: number, h: number, perTile: boolean): boolean {
    return perTile ? model.footprint[0] === 1 && model.footprint[1] === 1 : model.footprint[0] === w && model.footprint[1] === h;
  }

  private fallbackSoup(w: number, h: number): ReturnType<typeof buildSoup> {
    return buildSoup([{ shape: "box", center: [0, 0.3, 0], size: [w - 0.2, 0.6, h - 0.2], color: this.fallbackHex }], true);
  }

  private modelFor(kindId: string, w: number, h: number, stage: number): { set: number; perTile: boolean } {
    const rubble = stage === STAGE_RUBBLE ? rubbleModelFile(w, h) : null;
    const picked = rubble === null ? buildingModelFile(kindId, stage) : { file: rubble, perTile: false };
    const model = picked ? this.kit.models.get(picked.file) : undefined;
    if (picked && model && this.fits(model, w, h, picked.perTile)) {
      return { set: this.setFor(picked.file, () => model), perTile: picked.perTile };
    }
    this.fallbackKinds.add(kindId);
    return { set: this.setFor(`box:${w}x${h}`, () => this.fallbackSoup(w, h)), perTile: false };
  }

  private setFor(key: string, source: () => KitModel | ReturnType<typeof buildSoup>): number {
    const known = this.setByKey.get(key);
    if (known !== undefined) {
      return known;
    }
    const geometry = source();
    const set = new InstanceSet(key, createSourceMesh(this.scene, `building:${key}`, geometry, this.material), geometry.triangles);
    this.sets.push(set);
    this.geometries.push(geometry);
    let top = 0;
    for (let i = 1; i < geometry.positions.length; i += 3) top = Math.max(top, geometry.positions[i] ?? 0);
    this.heights.push(top);
    this.roofs.push(roofPoint(geometry.positions, geometry.indices));
    this.setByKey.set(key, this.sets.length - 1);
    return this.sets.length - 1;
  }
}
