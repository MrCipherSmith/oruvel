// Roads (M1-28): every road tile is one thin instance of one of the six joining path pieces
// of its road kind, chosen and turned from the tile's four neighbours by the asset kit's own
// table; where the road climbs to a higher tile a ramp takes its place or lies on it
// (`roadShape.ts`). The layer keeps a per-tile mirror and is updated only for the rectangle a
// "roadsChanged" event names, grown by one tile because a neighbour's piece changes too.

import type { ContentDb } from "@rc/content";
import type { Material } from "@babylonjs/core/Materials/material.js";
import type { Scene } from "@babylonjs/core/scene.js";

import { buildSoup } from "../spike/primitives.js";
import { PILE_LEVELS } from "./decks.js";
import { PATH_PIECE_ORDER, tileTop, type GroundField, type LayerLike } from "./groundMath.js";
import { InstanceSet, createSourceMesh, type SourceGeometry } from "./instanceSet.js";
import type { GameKit } from "./kit.js";
import { FALLBACK_ROAD, RAMP_MODELS, ROAD_MODELS } from "./modelTable.js";
import { emptyRoadShape, roadShapeAt, steepenRamp, type RoadShape } from "./roadShape.js";

const PIECES = PATH_PIECE_ORDER.length;
/** Shapes of a road kind: the flat pieces, then the two ramps. */
const WHOLE_RAMP = PIECES;
const SHORT_RAMP = PIECES + 1;
const SHAPES = PIECES + 2;
/** Height steps are bytes, so a ramp climbs less than this many levels. */
const LEVELS = 256;
/** Instances a tile can have: its own piece, and a short ramp per side. */
const PARTS = 5;

/** The kit's ramp of a road kind for a climb of `levels`, or null when the kit has none. */
export function rampGeometry(kit: GameKit, kindId: string, whole: boolean, levels: number, heightStep: number): SourceGeometry | null {
  const fallback = RAMP_MODELS[FALLBACK_ROAD];
  for (const files of [RAMP_MODELS[kindId], fallback]) {
    const model = files ? kit.models.get(whole ? files.whole : files.short) : undefined;
    if (model) return steepenRamp(model, levels, heightStep);
  }
  return null;
}

export class RoadLayer {
  /** Road kind ids drawn with another kind's pieces or with a flat slab, for the dev overlay. */
  readonly fallbackKinds = new Set<string>();
  /** Instance sets by `setKey`; most kinds and climbs of a city never occur. */
  private readonly sets = new Map<number, InstanceSet>();
  /** Per tile and part: 0 = nothing, else 1 + set key * 4 + turns. */
  private readonly code: Int32Array;
  private readonly slot: Int32Array;
  private readonly shape: RoadShape = emptyRoadShape();
  private readonly wanted = new Int32Array(PARTS);
  private readonly scene: Scene;
  private readonly material: Material;
  private readonly kit: GameKit;
  private readonly content: ContentDb;
  private readonly field: GroundField;
  private readonly road: () => LayerLike;
  private total = 0;
  private ramps = 0;

  /** `field`: the ground with the bridges' planks (decks.ts). */
  constructor(scene: Scene, material: Material, kit: GameKit, content: ContentDb, field: GroundField, road: () => LayerLike) {
    this.scene = scene;
    this.material = material;
    this.kit = kit;
    this.content = content;
    this.field = field;
    this.road = road;
    this.code = new Int32Array(field.width * field.height * PARTS);
    this.slot = new Int32Array(field.width * field.height * PARTS);
  }

  get instanceCount(): number {
    return this.total;
  }

  /** How many of the instances are ramps. */
  get rampCount(): number {
    return this.ramps;
  }

  get sourceMeshesInUse(): number {
    let used = 0;
    for (const set of this.sets.values()) {
      if (set.count > 0) used++;
    }
    return used;
  }

  /** Brings the pieces of a tile rectangle (corners inclusive) in line with the road layer. */
  refreshRect(x0: number, y0: number, x1: number, y1: number): void {
    const { width, height } = this.field;
    const road = this.road();
    const { shape, wanted } = this;
    for (let y = Math.max(0, y0); y <= Math.min(height - 1, y1); y++) {
      for (let x = Math.max(0, x0); x <= Math.min(width - 1, x1); x++) {
        const t = y * width + x;
        const value = road[t] ?? 0;
        wanted.fill(0);
        if (value !== 0) {
          roadShapeAt(road, this.field, x, y, shape);
          const kind = value - 1;
          wanted[0] = shape.ramp > 0
            ? 1 + setKey(kind, WHOLE_RAMP, shape.ramp) * 4 + shape.rampSide
            : 1 + setKey(kind, shape.piece, 0) * 4 + shape.turns;
          for (let side = 0; side < 4; side++) {
            const levels = shape.arms[side] ?? 0;
            if (levels > 0) wanted[1 + side] = 1 + setKey(kind, SHORT_RAMP, levels) * 4 + side;
          }
        }
        for (let part = 0; part < PARTS; part++) this.place(t, part, x, y, wanted[part] ?? 0);
      }
    }
  }

  /** Whether the mirror has road on a tile. */
  has(x: number, y: number): boolean {
    return (this.code[(y * this.field.width + x) * PARTS] ?? 0) !== 0;
  }

  /** Tells which instances draw the road of a tile: its piece and its ramps. */
  visit(x: number, y: number, take: (set: InstanceSet, slot: number) => void): void {
    const first = (y * this.field.width + x) * PARTS;
    for (let at = first; at < first + PARTS; at++) {
      const code = this.code[at] ?? 0;
      const set = code === 0 ? undefined : this.sets.get((code - 1) >> 2);
      if (set) take(set, this.slot[at] ?? 0);
    }
  }

  resync(): void {
    for (const set of this.sets.values()) {
      set.clear();
    }
    this.code.fill(0);
    this.total = 0;
    this.ramps = 0;
    this.refreshRect(0, 0, this.field.width - 1, this.field.height - 1);
  }

  flush(): void {
    for (const set of this.sets.values()) {
      set.flush();
    }
  }

  /** Makes one part of a tile what it should be. */
  private place(tile: number, part: number, x: number, y: number, wanted: number): void {
    const at = tile * PARTS + part;
    const current = this.code[at] ?? 0;
    if (wanted === current) {
      return;
    }
    if (current !== 0) {
      this.removeAt(at, (current - 1) >> 2);
    }
    if (wanted !== 0) {
      const key = (wanted - 1) >> 2;
      this.slot[at] = this.setFor(key).add(tile, part, x + 0.5, tileTop(this.field, x, y) - (this.isDeck(key) ? PILE_LEVELS * this.field.heightStep : 0), this.field.height - y - 0.5, (wanted - 1) & 3);
      this.total++;
      if (isRampKey(key)) this.ramps++;
    }
    this.code[at] = wanted;
  }

  /** A piece of a bridge is measured from the foot of its piles. */
  private isDeck(key: number): boolean {
    return !isRampKey(key) && (this.content.roads[Math.floor(key / LEVELS / SHAPES)]?.bridge ?? null) !== null;
  }

  private removeAt(at: number, key: number): void {
    const set = this.sets.get(key);
    if (!set) {
      return;
    }
    const slot = this.slot[at] ?? 0;
    if (set.removeAt(slot)) {
      this.slot[(set.owner[slot] ?? 0) * PARTS + (set.part[slot] ?? 0)] = slot;
    }
    this.total--;
    if (isRampKey(key)) this.ramps--;
  }

  private setFor(key: number): InstanceSet {
    const known = this.sets.get(key);
    if (known) {
      return known;
    }
    const levels = key % LEVELS;
    const shape = Math.floor(key / LEVELS) % SHAPES;
    const kindId = this.content.roads[Math.floor(key / LEVELS / SHAPES)]?.id ?? "";
    const geometry = isRampKey(key) ? this.rampFor(kindId, shape === WHOLE_RAMP, levels) : this.flatFor(kindId, shape);
    const name = `road:${kindId}:${PATH_PIECE_ORDER[shape] ?? `${shape === WHOLE_RAMP ? "ramp" : "ramp_short"}:${String(levels)}`}`;
    const set = new InstanceSet(name, createSourceMesh(this.scene, name, geometry, this.material), geometry.triangles);
    this.sets.set(key, set);
    return set;
  }

  private flatFor(kindId: string, piece: number): SourceGeometry {
    const file = ROAD_MODELS[kindId]?.[piece];
    const fallbackFile = ROAD_MODELS[FALLBACK_ROAD]?.[piece];
    let model = file ? this.kit.models.get(file) : undefined;
    if (!model) {
      this.fallbackKinds.add(kindId);
      model = fallbackFile ? this.kit.models.get(fallbackFile) : undefined;
    }
    // Without any path model: a flat slab, so that roads never vanish.
    return model ?? buildSoup([{ shape: "box", center: [0, 0.02, 0], size: [0.7, 0.04, 0.7], color: "#ab8e68" }], true);
  }

  private rampFor(kindId: string, whole: boolean, levels: number): SourceGeometry {
    if (!RAMP_MODELS[kindId]) this.fallbackKinds.add(kindId);
    const { heightStep } = this.field;
    const model = rampGeometry(this.kit, kindId, whole, levels, heightStep);
    if (model) return model;
    // Without a ramp model: two steps up to the edge, so that the road still leads somewhere.
    this.fallbackKinds.add(kindId);
    const rise = levels * heightStep;
    return buildSoup(
      [
        { shape: "box", center: [0, rise / 4, -0.125], size: [0.7, rise / 2, 0.25], color: "#ab8e68" },
        { shape: "box", center: [0, rise / 2, -0.375], size: [0.7, rise, 0.25], color: "#ab8e68" },
      ],
      true,
    );
  }
}

function setKey(kind: number, shape: number, levels: number): number {
  return (kind * SHAPES + shape) * LEVELS + levels;
}

function isRampKey(key: number): boolean {
  return Math.floor(key / LEVELS) % SHAPES >= WHOLE_RAMP;
}
