// The placement ghost (M1-28, FR-UI-03): a translucent copy of the model that would be
// placed, tinted by the answer the simulation gave, plus a highlight of the footprint tiles
// through the ground-state texture (a hatch marks a refusal and another a warning, so
// validity is not told by colour alone). The ghost holds no rule: it is told "allowed",
// "allowed with a warning" or "refused" (REN-X5).

import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial.js";
import { Color3 } from "@babylonjs/core/Maths/math.color.js";
import type { Scene } from "@babylonjs/core/scene.js";

import { writeTurnedMatrix } from "../spike/buildings.js";
import { ThinInstancer } from "../spike/thinInstancer.js";
import { footprintTop, mainLevel, tileTop, type GroundField } from "./groundMath.js";
import { HIGHLIGHT_BLOCKED, HIGHLIGHT_CLEAR, HIGHLIGHT_NONE, HIGHLIGHT_OFF_LEVEL, HIGHLIGHT_OK, HIGHLIGHT_ON_LEVEL, HIGHLIGHT_WARN, type GroundState, type HighlightMark } from "./groundState.js";
import { createSourceMesh, type SourceGeometry } from "./instanceSet.js";
import type { GameLook } from "./look.js";
import type { PlannedRamp } from "./roadShape.js";

export interface GhostShape {
  /** Names the geometry; one ghost mesh is kept per key. */
  readonly key: string;
  readonly source: SourceGeometry;
  /** True when the geometry is a one-tile piece repeated over the footprint. */
  readonly perTile: boolean;
}

/** What the simulation said about the place: the ghost's tint and its footprint follow it. "uneven": refused, because the ground is not level. */
export type GhostVerdict = "ok" | "warned" | "blocked" | "uneven";

/** The marks of a footprint that is refused for its levels: which tiles are off the level of the others. */
export function levelMarks(field: GroundField, x: number, y: number, w: number, h: number): HighlightMark[] {
  const level = mainLevel(field, x, y, w, h);
  if (level < 0) return [{ x, y, w, h, code: HIGHLIGHT_BLOCKED }];
  const marks: HighlightMark[] = [{ x, y, w, h, code: HIGHLIGHT_ON_LEVEL }];
  for (let ty = y; ty < y + h; ty++) {
    for (let tx = x; tx < x + w; tx++) {
      if (tx >= 0 && ty >= 0 && tx < field.width && ty < field.height && field.steps[ty * field.width + tx] !== level) marks.push({ x: tx, y: ty, w: 1, h: 1, code: HIGHLIGHT_OFF_LEVEL });
    }
  }
  return marks;
}

export class Ghost {
  readonly material: StandardMaterial;
  private readonly meshes = new Map<string, ThinInstancer>();
  private readonly scene: Scene;
  private readonly field: GroundField;
  private readonly groundState: GroundState;
  private readonly okColor: Color3;
  private readonly blockedColor: Color3;
  private readonly warnedColor: Color3;
  private current: ThinInstancer | null = null;
  /** The highlighted footprint, or w = 0. */
  private fx = 0;
  private fy = 0;
  private fw = 0;
  private fh = 0;

  constructor(scene: Scene, field: GroundField, groundState: GroundState, look: GameLook) {
    this.scene = scene;
    this.field = field;
    this.groundState = groundState;
    this.okColor = new Color3(...look.ghostOk);
    this.blockedColor = new Color3(...look.ghostBlocked);
    this.warnedColor = new Color3(...look.ghostWarned);
    const material = new StandardMaterial("ghost", scene);
    material.specularColor = Color3.Black();
    material.alpha = 0.7;
    material.maxSimultaneousLights = 2;
    this.material = material;
  }

  get visible(): boolean {
    return this.fw > 0;
  }

  show(shape: GhostShape, x: number, y: number, w: number, h: number, turns: number, verdict: GhostVerdict): void {
    this.hide();
    const tint = verdict === "ok" ? this.okColor : verdict === "warned" ? this.warnedColor : this.blockedColor;
    this.material.diffuseColor.copyFrom(tint);
    this.material.emissiveColor.copyFrom(tint).scaleInPlace(0.22);
    let instancer = this.meshes.get(shape.key);
    if (!instancer) {
      const mesh = createSourceMesh(this.scene, `ghost:${shape.key}`, shape.source, this.material);
      instancer = new ThinInstancer(mesh, shape.perTile ? 36 : 1);
      this.meshes.set(shape.key, instancer);
    }
    const { field } = this;
    let n = 0;
    if (shape.perTile) {
      instancer.ensureCapacity(w * h);
      for (let ty = y; ty < y + h; ty++) {
        for (let tx = x; tx < x + w; tx++) {
          writeTurnedMatrix(instancer.matrices, n++, tx + 0.5, tileTop(field, tx, ty) + 0.01, field.height - ty - 0.5, 0);
        }
      }
    } else {
      writeTurnedMatrix(instancer.matrices, n++, x + w / 2, footprintTop(field, x, y, w, h) + 0.01, field.height - y - h / 2, turns);
    }
    instancer.count = n;
    instancer.commit();
    instancer.refreshBounds();
    instancer.mesh.setEnabled(true);
    this.current = instancer;
    this.fx = x;
    this.fy = y;
    this.fw = w;
    this.fh = h;
    if (verdict === "uneven") this.groundState.setHighlights(levelMarks(field, x, y, w, h));
    else this.groundState.setHighlight(x, y, x + w - 1, y + h - 1, verdict === "ok" ? HIGHLIGHT_OK : verdict === "warned" ? HIGHLIGHT_WARN : HIGHLIGHT_BLOCKED);
  }

  hide(): void {
    if (this.current) {
      this.current.mesh.setEnabled(false);
      this.current = null;
    }
    if (this.fw > 0) {
      this.groundState.setHighlight(this.fx, this.fy, this.fx + this.fw - 1, this.fy + this.fh - 1, HIGHLIGHT_NONE);
      this.fw = 0;
      this.fh = 0;
    }
  }
}

/**
 * The ramps of a road that is being drawn: the same pieces the road will get, translucent and in
 * the ghost's two tints, so that the player sees where the road will climb before paying for it.
 */
export class RampGhost {
  private readonly meshes = new Map<string, ThinInstancer>();
  private readonly scene: Scene;
  private readonly field: GroundField;
  private readonly materials: readonly [StandardMaterial, StandardMaterial];
  private readonly geometry: (whole: boolean, levels: number) => SourceGeometry | null;

  constructor(scene: Scene, field: GroundField, look: GameLook, geometry: (whole: boolean, levels: number) => SourceGeometry | null) {
    this.scene = scene;
    this.field = field;
    this.geometry = geometry;
    const tinted = (name: string, tint: readonly [number, number, number]): StandardMaterial => {
      const material = new StandardMaterial(name, scene);
      material.specularColor = Color3.Black();
      material.alpha = 0.7;
      material.maxSimultaneousLights = 2;
      material.diffuseColor = new Color3(...tint);
      material.emissiveColor = new Color3(...tint).scaleInPlace(0.22);
      return material;
    };
    this.materials = [tinted("ghost-ramp-ok", look.ghostOk), tinted("ghost-ramp-blocked", look.ghostBlocked)];
  }

  /** Shows these ramps and no others. Returns how many are shown. */
  show(ramps: readonly PlannedRamp[], allowed: (ramp: PlannedRamp) => boolean): number {
    for (const instancer of this.meshes.values()) instancer.count = 0;
    let shown = 0;
    for (const ramp of ramps) {
      const instancer = this.meshFor(ramp.whole, ramp.levels, allowed(ramp));
      if (!instancer) continue;
      const slot = instancer.count;
      instancer.ensureCapacity(slot + 1);
      const { x, y } = ramp;
      writeTurnedMatrix(instancer.matrices, slot, x + 0.5, tileTop(this.field, x, y) + 0.01, this.field.height - y - 0.5, ramp.side);
      instancer.count = slot + 1;
      shown++;
    }
    for (const instancer of this.meshes.values()) {
      // A mesh with zero thin instances would be drawn once as an ordinary mesh: switch it off.
      instancer.mesh.setEnabled(instancer.count > 0);
      if (instancer.count > 0) {
        instancer.commit();
        instancer.refreshBounds();
      }
    }
    return shown;
  }

  private meshFor(whole: boolean, levels: number, allowed: boolean): ThinInstancer | null {
    const key = `${whole ? "ramp" : "ramp_short"}:${String(levels)}:${allowed ? "ok" : "blocked"}`;
    const known = this.meshes.get(key);
    if (known) return known;
    const source = this.geometry(whole, levels);
    if (!source) return null;
    const instancer = new ThinInstancer(createSourceMesh(this.scene, `ghost:${key}`, source, this.materials[allowed ? 0 : 1]), 8);
    this.meshes.set(key, instancer);
    return instancer;
  }
}

/** One rectangle of a preview and the simulation's verdict on it. */
export interface AreaPiece {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly allowed: boolean;
  /** Refused because the ground is not level: the tiles on another level are marked. */
  readonly uneven?: boolean;
}

/** A tile rectangle without a verdict. */
export type AreaRect = Omit<AreaPiece, "allowed" | "uneven">;

/**
 * The preview of a drag (a road's path, a plot, a block of lots, an area to clear): the tiles
 * it covers, highlighted like the ghost's footprint. Refused tiles are hatched as well.
 */
export class AreaPreview {
  private readonly groundState: GroundState;
  private shown: readonly AreaRect[] = [];

  constructor(groundState: GroundState, private readonly field: GroundField) {
    this.groundState = groundState;
  }

  /** `clearing`: footprints that a clearing would remove; they are drawn over the pieces. */
  show(pieces: readonly AreaPiece[], clearing: readonly AreaRect[] = []): void {
    if (this.shown.length === 0 && pieces.length === 0 && clearing.length === 0) {
      return;
    }
    this.groundState.setHighlights([
      ...this.shown.map((piece) => ({ ...piece, code: HIGHLIGHT_NONE })),
      ...pieces.flatMap((piece) => (piece.uneven === true && !piece.allowed ? levelMarks(this.field, piece.x, piece.y, piece.w, piece.h) : [{ ...piece, code: piece.allowed ? HIGHLIGHT_OK : HIGHLIGHT_BLOCKED }])),
      ...clearing.map((piece) => ({ ...piece, code: HIGHLIGHT_CLEAR })),
    ]);
    this.shown = clearing.length === 0 ? pieces : [...pieces, ...clearing];
  }
}

/**
 * The tiles of a road being drawn, or an empty list when the preview is about something else.
 * A preview does not say which tool it belongs to; only a road's comes as single tiles in a
 * row, each beside the next (a plot and an area to clear are one rectangle, a lot is 2x2). A
 * single tile apart from the others is a mark on the ground, not road.
 */
export function roadTilesOf(pieces: readonly AreaPiece[]): readonly AreaPiece[] {
  if (!pieces.every((piece) => piece.w === 1 && piece.h === 1)) return [];
  const beside = (a: AreaPiece, b: AreaPiece | undefined): boolean => b !== undefined && Math.abs(a.x - b.x) + Math.abs(a.y - b.y) === 1;
  return pieces.filter((piece, i) => beside(piece, pieces[i - 1]) || beside(piece, pieces[i + 1]));
}
