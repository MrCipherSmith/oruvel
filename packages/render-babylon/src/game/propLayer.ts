// Props from the map's decor layer (palms, reeds, rocks): thin instances per prop model. The
// decor layer is static map data handed to the view at creation; a prop is hidden while a
// road or a building stands on its tile and comes back when the tile is free again. That is
// checked only for the tiles an event names (REN-M9).

import type { Material } from "@babylonjs/core/Materials/material.js";
import type { Scene } from "@babylonjs/core/scene.js";
import type { SimView } from "@rc/sim-core";

import { buildSoup } from "../spike/primitives.js";
import { tileHash, tileTop, type GroundField } from "./groundMath.js";
import { InstanceSet, createSourceMesh } from "./instanceSet.js";
import type { GameKit } from "./kit.js";
import { PROP_MODELS } from "./modelTable.js";

/** The map's decor layer: 0 = nothing, else index into `ids` plus one. Plain data. */
export interface DecorLayer {
  readonly ids: readonly string[];
  readonly layer: ArrayLike<number>;
}

export class PropLayer {
  /** Decor ids drawn as a stand-in because they have no model, for the dev overlay. */
  readonly fallbackKinds = new Set<string>();
  private readonly sets: InstanceSet[] = [];
  /** First set index of each decor id, and its number of variants. */
  private readonly firstSet: number[] = [];
  private readonly variants: number[] = [];
  /** Per tile: 0 = not shown, else set index plus one. */
  private readonly shown: Int32Array;
  private readonly slot: Int32Array;
  private readonly decor: DecorLayer;
  private readonly field: GroundField;
  private readonly view: SimView;
  private total = 0;
  /** Ground something stands on that the simulation knows nothing of (the hippo pen), corners inclusive. */
  private kept: { readonly x0: number; readonly y0: number; readonly x1: number; readonly y1: number } | null = null;

  constructor(scene: Scene, material: Material, kit: GameKit, field: GroundField, view: SimView, decor: DecorLayer, standIn: readonly [string, string]) {
    this.decor = decor;
    this.field = field;
    this.view = view;
    this.shown = new Int32Array(field.width * field.height);
    this.slot = new Int32Array(field.width * field.height);
    for (const id of decor.ids) {
      const models = (PROP_MODELS[id] ?? []).map((file) => kit.models.get(file)).filter((model) => model !== undefined);
      this.firstSet.push(this.sets.length);
      if (models.length === 0) {
        this.fallbackKinds.add(id);
        // A decor id without a model: a low two-box stand-in, plainly not a finished prop.
        const soup = buildSoup(
          [
            { shape: "box", center: [-0.05, 0.09, 0.02], size: [0.34, 0.18, 0.3], topScale: 0.7, color: standIn[0] },
            { shape: "box", center: [0.1, 0.13, -0.06], size: [0.22, 0.26, 0.22], topScale: 0.6, color: standIn[1] },
          ],
          true,
        );
        this.sets.push(new InstanceSet(`prop:${id}`, createSourceMesh(scene, `prop:${id}`, soup, material), soup.triangles));
        this.variants.push(1);
        continue;
      }
      models.forEach((model, variant) => {
        this.sets.push(new InstanceSet(`prop:${id}:${String(variant)}`, createSourceMesh(scene, `prop:${model.name}`, model, material), model.triangles));
      });
      this.variants.push(models.length);
    }
  }

  get instanceCount(): number {
    return this.total;
  }

  get sourceMeshesInUse(): number {
    let used = 0;
    for (const set of this.sets) {
      if (set.count > 0) used++;
    }
    return used;
  }

  /** Shows or hides the props of a tile rectangle (corners inclusive) by what stands there now. */
  refreshRect(x0: number, y0: number, x1: number, y1: number): void {
    const { width, height } = this.field;
    const { road, occupant } = this.view.grid.layers;
    const { kept } = this;
    for (let y = Math.max(0, y0); y <= Math.min(height - 1, y1); y++) {
      for (let x = Math.max(0, x0); x <= Math.min(width - 1, x1); x++) {
        const t = y * width + x;
        const decor = this.decor.layer[t] ?? 0;
        if (decor === 0) {
          continue;
        }
        const free = (road[t] ?? 0) === 0 && (occupant[t] ?? -1) < 0 && !(kept !== null && x >= kept.x0 && x <= kept.x1 && y >= kept.y0 && y <= kept.y1);
        const current = this.shown[t] ?? 0;
        if (free && current === 0) {
          const kind = decor - 1;
          const count = this.variants[kind] ?? 0;
          if (count === 0) {
            continue;
          }
          const setIndex = (this.firstSet[kind] ?? 0) + Math.floor(tileHash(x, y, 1) * count);
          const set = this.sets[setIndex];
          if (!set) {
            continue;
          }
          // A fixed, small offset and turn per tile, so that props do not stand in rows.
          const dx = (tileHash(x, y, 2) - 0.5) * 0.3;
          const dz = (tileHash(x, y, 3) - 0.5) * 0.3;
          this.slot[t] = set.add(t, 0, x + 0.5 + dx, tileTop(this.field, x, y), height - y - 0.5 + dz, Math.floor(tileHash(x, y, 4) * 4));
          this.shown[t] = setIndex + 1;
          this.total++;
        } else if (!free && current !== 0) {
          const set = this.sets[current - 1];
          const slot = this.slot[t] ?? 0;
          if (set?.removeAt(slot)) {
            this.slot[set.owner[slot] ?? 0] = slot;
          }
          this.shown[t] = 0;
          this.total--;
        }
      }
    }
  }

  /** Keeps a rectangle clear of props, or none with null; the one before gets its props back. */
  keepClear(rect: PropLayer["kept"]): void {
    const before = this.kept;
    this.kept = rect;
    for (const one of [before, rect]) if (one !== null) this.refreshRect(one.x0, one.y0, one.x1, one.y1);
    this.flush();
  }

  resync(): void {
    for (const set of this.sets) {
      set.clear();
    }
    this.shown.fill(0);
    this.total = 0;
    this.refreshRect(0, 0, this.field.width - 1, this.field.height - 1);
  }

  flush(): void {
    for (const set of this.sets) {
      set.flush();
    }
  }
}
