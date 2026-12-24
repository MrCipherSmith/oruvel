// A person of the game in one still pose as plain geometry (pure): for a screen that shows
// people without running a town, such as the title. No engine, no layer, no simulation; the
// caller makes a mesh of it on its own lit material that shows vertex colours.
//
// This is a public entry of the package (`figureStill`, `FIGURE_STILL_KINDS`): the options and
// the frame of the result are to stay as they are when the figures themselves change.

import { FIGURE_CUTS, FIGURE_HATS, type FigureCarry, type FigureCut, type FigureHat } from "@rc/content";

import type { SourceGeometry } from "../instanceSet.js";
import type { GameKit } from "../kit.js";
import type { Rgb } from "../look.js";
import { MASK_ACCENT, MASK_CLOTH, MASK_SKIN, type SkinnedGeometry } from "./body.js";
import { HATS, mergeGeometry, propGeometry, CART_AHEAD, SACK_GOODS, type Held } from "./carry.js";
import { heldMatrix, type ClipTable } from "./clips.js";
import { buildFigures, colorOf, hatOf, type Bearing, type Dress, type FigureSet } from "./figures.js";
import { movePoint } from "./rig.js";

let shared: FigureSet | null = null;
const figures = (): FigureSet => (shared ??= buildFigures());

/** Everybody `figureStill` can show: the walker kinds of the content, a townsperson and a child. */
export const FIGURE_STILL_KINDS = (): readonly string[] => [...figures().kinds.keys(), "townsperson", "child"];

export interface FigureStill {
  /** One of `FIGURE_STILL_KINDS()`. */
  readonly kind: string;
  /** "work" is what the kind does while it stands: the watch, serving, hoeing, setting a load down; without such a moment it stands. */
  readonly pose: "walk" | "stand" | "work" | "talk";
  /** Where in the loop of the pose, 0 up to 1. Default 0. */
  readonly phase?: number;
  /** With a load, for a kind that comes with and without one. Default true. */
  readonly loaded?: boolean;
  /** For a kind with a loaded cart: the good on it. Grain travels in sacks, as on the map; anything else, or nothing named, in jars. */
  readonly good?: string;
  /** For a family: which of its people, 0 the first one. Default 0. */
  readonly member?: number;
  /** For "townsperson": what they carry, and their clothes. Colours are palette slots. */
  readonly carry?: FigureCarry;
  readonly cut?: FigureCut;
  readonly cloth?: string;
  readonly accent?: string;
  readonly hat?: FigureHat;
  readonly hatCloth?: string;
  /** Which of the skin tones, 0 or 1. Default 0. */
  readonly skin?: number;
}

function posed(table: ClipTable, body: SkinnedGeometry, row: number, dress: Dress, skin: Rgb): SourceGeometry {
  const vertices = body.positions.length / 3;
  const positions = new Float32Array(vertices * 3);
  const normals = new Float32Array(vertices * 3);
  const colors = new Float32Array(vertices * 4);
  const point: [number, number, number] = [0, 0, 0];
  const origin: [number, number, number] = [0, 0, 0];
  for (let v = 0; v < vertices; v++) {
    const at = (list: Float32Array, i: number): number => list[v * 3 + i] ?? 0;
    for (let k = 0; k < 2; k++) {
      const weight = body.boneWeights[v * 4 + k] ?? 0;
      if (weight === 0) continue;
      const bone = row * table.rowLength + (body.boneIndices[v * 4 + k] ?? 0) * 16;
      movePoint(table.rows, bone, at(body.positions, 0), at(body.positions, 1), at(body.positions, 2), point);
      for (let i = 0; i < 3; i++) positions[v * 3 + i] = at(positions, i) + (point[i] ?? 0) * weight;
      movePoint(table.rows, bone, 0, 0, 0, origin);
      movePoint(table.rows, bone, at(body.normals, 0), at(body.normals, 1), at(body.normals, 2), point);
      for (let i = 0; i < 3; i++) normals[v * 3 + i] = at(normals, i) + ((point[i] ?? 0) - (origin[i] ?? 0)) * weight;
    }
    const length = Math.hypot(at(normals, 0), at(normals, 1), at(normals, 2)) || 1;
    for (let i = 0; i < 3; i++) normals[v * 3 + i] = at(normals, i) / length;
    const mask = body.colors[v * 4 + 3] ?? 0;
    const worn = mask === MASK_CLOTH ? dress.cloth : mask === MASK_ACCENT ? dress.accent : mask === MASK_SKIN ? skin : null;
    for (let i = 0; i < 3; i++) colors[v * 4 + i] = (body.colors[v * 4 + i] ?? 0) * (worn?.[i] ?? 1);
    colors[v * 4 + 3] = 1;
  }
  return { positions, normals, colors, indices: body.indices, triangles: body.triangles };
}

function moved(source: SourceGeometry, matrix: Float32Array, tint: Rgb | null): SourceGeometry {
  const positions = new Float32Array(source.positions.length);
  const normals = new Float32Array(source.normals.length);
  const colors = new Float32Array(source.colors);
  const point: [number, number, number] = [0, 0, 0];
  for (let i = 0; i < positions.length; i += 3) {
    movePoint(matrix, 0, source.positions[i] ?? 0, source.positions[i + 1] ?? 0, source.positions[i + 2] ?? 0, point);
    positions.set(point, i);
    movePoint(matrix, 0, source.normals[i] ?? 0, source.normals[i + 1] ?? 0, source.normals[i + 2] ?? 0, point);
    for (let k = 0; k < 3; k++) normals[i + k] = (point[k] ?? 0) - (matrix[12 + k] ?? 0);
  }
  for (let c = 0; c < colors.length; c += 4) {
    if (tint !== null) for (let k = 0; k < 3; k++) colors[c + k] = (colors[c + k] ?? 0) * (tint[k] ?? 1);
    colors[c + 3] = 1;
  }
  return { positions, normals, colors, indices: source.indices, triangles: source.triangles };
}

/**
 * A person with what they wear and carry, as one coloured mesh: an adult is one unit tall and a
 * child as much shorter as in the game; the feet stand at the origin, the face looks to +z, y is up.
 * `kit` gives the models of what they carry (`loadGameKit`). Throws for an unknown kind.
 */
export function figureStill(kit: GameKit, still: FigureStill): SourceGeometry {
  const set = figures();
  const { table, def } = set;
  const members = set.kinds.get(still.kind);
  const child = still.kind === "child";
  let bearing: Bearing;
  let dress: Dress;
  let hatTint: Rgb;
  if (members !== undefined) {
    const member = members[still.member ?? 0];
    if (member === undefined) throw new Error(`figureStill: "${still.kind}" has no person ${String(still.member)}`);
    bearing = still.loaded === false ? member.empty : member.loaded;
    if (bearing === set.bearings.cartJars && still.good !== undefined && SACK_GOODS.includes(still.good)) bearing = set.bearings.cartGrain;
    dress = member.dress;
    hatTint = dress.accent;
  } else if (child || still.kind === "townsperson") {
    bearing = child ? set.childFree : set.bearings[still.carry ?? "none"];
    const hat = still.hat ?? (child ? "none" : "wrap");
    if (!FIGURE_HATS.includes(hat)) throw new Error(`figureStill: no hat "${hat}"`);
    dress = { cut: FIGURE_CUTS.indexOf(child ? "child" : (still.cut ?? "tunic")), cloth: colorOf(still.cloth ?? "linen_undyed"), accent: colorOf(still.accent ?? "reed_dark"), hat: hatOf(hat) };
    hatTint = colorOf(still.hatCloth ?? "linen_undyed");
  } else throw new Error(`figureStill: unknown kind "${still.kind}"`);

  const small = bearing.build === "child";
  const named = (name: string) => table.clips.find((clip) => clip.name === name);
  const quiet = small ? set.childFree.stand : (named(`adult-stand-${bearing.look.style}`) ?? bearing.stand);
  const talk = small ? set.childTalk.stand : set.talk.stand;
  const clip = still.pose === "walk" ? bearing.calm : still.pose === "work" ? bearing.stand : still.pose === "talk" ? talk : quiet;
  const phase = still.phase ?? 0;
  const row = clip.firstRow + (Math.floor((phase - Math.floor(phase)) * clip.frames) % clip.frames);

  const body = set.bodies[dress.cut]?.full;
  if (body === undefined) throw new Error("figureStill: no such garment");
  const parts: SourceGeometry[] = [posed(table, body, row, dress, set.skins[still.skin ?? 0] ?? [1, 1, 1])];
  const matrix = new Float32Array(16);
  const put = (thing: Held, tint: Rgb | null): void => {
    heldMatrix(table, thing, row, matrix);
    parts.push(moved(propGeometry(kit, thing.prop, def.measures.adult), matrix, tint));
  };
  if (dress.hat !== null) put(dress.hat, dress.hat === HATS.reedHat ? null : hatTint);
  if (still.pose !== "talk") {
    // What stands on the ground at work is held in the hand when the person only stands.
    for (const thing of still.pose === "work" ? bearing.look.standing : bearing.look.walking) put(thing, null);
    if (bearing.look.pushes !== null) {
      matrix.fill(0);
      matrix[0] = matrix[5] = matrix[10] = matrix[15] = 1;
      matrix[14] = CART_AHEAD;
      parts.push(moved(propGeometry(kit, bearing.look.pushes, def.measures.adult), matrix, null));
    }
  }
  const whole = mergeGeometry(parts);
  if (small) for (let i = 0; i < whole.positions.length; i++) whole.positions[i] = (whole.positions[i] ?? 0) * def.childShare;
  return whole;
}
