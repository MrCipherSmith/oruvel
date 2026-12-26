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
import { GROUND_CLOTHS, hasOwnColour, mergeGeometry, propGeometry, CART_AHEAD, cartLoadOf, type Held } from "./carry.js";
import { heldMatrix, type ClipTable } from "./clips.js";
import { buildFigures, colorOf, hatOf, type Bearing, type Dress, type FigureSet } from "./figures.js";
import { movePoint } from "./rig.js";

let shared: FigureSet | null = null;
export const figures = (): FigureSet => (shared ??= buildFigures());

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
  /** For a kind with a loaded cart: the good on it. Grain, clay, reeds and baskets travel as on the map; anything else, or nothing named, in jars. */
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

/** The body's shades under the colours of the clothes and the skin. */
function worn(body: SkinnedGeometry, dress: Pick<Dress, "cloth" | "accent">, skin: Rgb): Float32Array {
  const colors = new Float32Array(body.colors.length);
  for (let c = 0; c < colors.length; c += 4) {
    const mask = body.colors[c + 3] ?? 0;
    const over = mask === MASK_CLOTH ? dress.cloth : mask === MASK_ACCENT ? dress.accent : mask === MASK_SKIN ? skin : null;
    for (let i = 0; i < 3; i++) colors[c + i] = (body.colors[c + i] ?? 0) * (over?.[i] ?? 1);
    colors[c + 3] = 1;
  }
  return colors;
}

/** The matrix that moves nothing. */
const STILL: Readonly<Float32Array> = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);

/** A body in one row of the table, in its colours. */
export function posed(table: ClipTable, body: SkinnedGeometry, row: number, dress: Pick<Dress, "cloth" | "accent">, skin: Rgb): SourceGeometry {
  const vertices = body.positions.length / 3;
  const positions = new Float32Array(vertices * 3);
  const normals = new Float32Array(vertices * 3);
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
  }
  return { positions, normals, colors: worn(body, dress, skin), indices: body.indices, triangles: body.triangles };
}

function moved(source: SourceGeometry, matrix: Readonly<Float32Array>, tint: Rgb | null): SourceGeometry {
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

interface Clothed {
  readonly bearing: Bearing;
  readonly dress: Dress;
  readonly hatTint: Rgb;
}

/** Who is meant: how they carry, and their clothes. Throws for an unknown kind. */
function clothed(set: FigureSet, still: Omit<FigureStill, "pose" | "phase">): Clothed {
  const members = set.kinds.get(still.kind);
  if (members !== undefined) {
    const member = members[still.member ?? 0];
    if (member === undefined) throw new Error(`figureStill: "${still.kind}" has no person ${String(still.member)}`);
    let bearing = still.loaded === false ? member.empty : member.loaded;
    const cart = still.good === undefined ? null : cartLoadOf(still.good);
    if (bearing === set.bearings.cartJars && cart !== null) bearing = set.bearings[cart];
    return { bearing, dress: member.dress, hatTint: member.dress.accent };
  }
  const child = still.kind === "child";
  if (!child && still.kind !== "townsperson") throw new Error(`figureStill: unknown kind "${still.kind}"`);
  const hat = still.hat ?? (child ? "none" : "wrap");
  if (!FIGURE_HATS.includes(hat)) throw new Error(`figureStill: no hat "${hat}"`);
  return {
    bearing: child ? set.childFree : set.bearings[still.carry ?? "none"],
    dress: { cut: FIGURE_CUTS.indexOf(child ? "child" : (still.cut ?? "tunic")), cloth: colorOf(still.cloth ?? "linen_undyed"), accent: colorOf(still.accent ?? "reed_dark"), hat: hatOf(hat) },
    hatTint: colorOf(still.hatCloth ?? "linen_undyed"),
  };
}

/** The cloths of the head take their colour from the clothes; the straw hat has its own. */
const hatColour = (hat: Held, tint: Rgb): Rgb | null => (hasOwnColour(hat) ? null : tint);

/**
 * A person with what they wear and carry, as one coloured mesh: an adult is one unit tall and a
 * child as much shorter as in the game; the feet stand at the origin, the face looks to +z, y is up.
 * `kit` gives the models of what they carry (`loadGameKit`). Throws for an unknown kind.
 */
export function figureStill(kit: GameKit, still: FigureStill): SourceGeometry {
  const set = figures();
  const { table, def } = set;
  const { bearing, dress, hatTint } = clothed(set, still);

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
  if (dress.hat !== null) put(dress.hat, hatColour(dress.hat, hatTint));
  if (still.pose !== "talk") {
    // What stands on the ground at work is held in the hand when the person only stands.
    for (const thing of still.pose === "work" ? bearing.look.standing : bearing.look.walking) if (!GROUND_CLOTHS.includes(thing.prop)) put(thing, null);
    if (bearing.look.pushes !== null) {
      matrix.set(STILL);
      matrix[14] = CART_AHEAD;
      parts.push(moved(propGeometry(kit, bearing.look.pushes, def.measures.adult), matrix, null));
    }
  }
  const whole = mergeGeometry(parts);
  if (small) for (let i = 0; i < whole.positions.length; i++) whole.positions[i] = (whole.positions[i] ?? 0) * def.childShare;
  return whole;
}

/** A person who walks, for a caller that moves them itself: a mesh, and what its bones do over one loop of two steps. */
export interface FigureWalk {
  /** The person standing in the rest pose; what they wear and carry stands in the frame of its own bone. */
  readonly geometry: SourceGeometry;
  /** Two bone numbers a vertex, and the share of the first of them. */
  readonly bones: Uint8Array;
  readonly shares: Float32Array;
  readonly boneCount: number;
  readonly frames: number;
  /** Frame after frame, bone after bone: a turn and a shift as 16 numbers, a point multiplied from the left. */
  readonly matrices: Float32Array;
  /** How far one loop carries them, in heights of an adult: with this the feet do not slide. */
  readonly stride: number;
}

/**
 * The same person as `figureStill` in the pose "walk", with the whole loop in `frames` even steps:
 * frame f posed by hand is `figureStill` at the phase f / frames.
 */
export function figureWalk(kit: GameKit, still: Omit<FigureStill, "pose" | "phase">, frames: number): FigureWalk {
  const set = figures();
  const { table, def } = set;
  const { bearing, dress, hatTint } = clothed(set, still);
  const clip = bearing.calm;
  if (!Number.isInteger(clip.frames / frames)) throw new Error(`figureWalk: ${String(clip.frames)} frames cannot be told in ${String(frames)}`);
  const body = set.bodies[dress.cut]?.full;
  if (body === undefined) throw new Error("figureWalk: no such garment");
  const skin = set.skins[still.skin ?? 0] ?? [1, 1, 1];
  const parts: SourceGeometry[] = [{ positions: body.positions, normals: body.normals, colors: worn(body, dress, skin), indices: body.indices, triangles: body.triangles }];
  const held: { readonly thing: Held | null; readonly geometry: SourceGeometry }[] = [];
  const take = (thing: Held, tint: Rgb | null): void => {
    held.push({ thing, geometry: moved(propGeometry(kit, thing.prop, def.measures.adult), STILL, tint) });
  };
  if (dress.hat !== null) take(dress.hat, hatColour(dress.hat, hatTint));
  for (const thing of bearing.look.walking) take(thing, null);
  if (bearing.look.pushes !== null) held.push({ thing: null, geometry: moved(propGeometry(kit, bearing.look.pushes, def.measures.adult), STILL, null) });
  parts.push(...held.map((one) => one.geometry));

  const whole = mergeGeometry(parts);
  const vertices = whole.positions.length / 3;
  const own = table.rowLength / 16;
  const bones = new Uint8Array(vertices * 2);
  const shares = new Float32Array(vertices).fill(1);
  let v = 0;
  for (; v < body.positions.length / 3; v++) {
    bones[v * 2] = body.boneIndices[v * 4] ?? 0;
    bones[v * 2 + 1] = body.boneIndices[v * 4 + 1] ?? 0;
    shares[v] = body.boneWeights[v * 4] ?? 1;
  }
  held.forEach(({ geometry }, index) => {
    for (let i = 0; i < geometry.positions.length / 3; i++, v++) bones.fill(own + index, v * 2, v * 2 + 2);
  });

  const boneCount = own + held.length;
  const matrices = new Float32Array(frames * boneCount * 16);
  const matrix = new Float32Array(16);
  for (let f = 0; f < frames; f++) {
    const row = clip.firstRow + (f * clip.frames) / frames;
    matrices.set(table.rows.subarray(row * table.rowLength, (row + 1) * table.rowLength), f * boneCount * 16);
    held.forEach(({ thing }, index) => {
      if (thing === null) {
        matrix.set(STILL);
        matrix[14] = CART_AHEAD;
      } else heldMatrix(table, thing, row, matrix);
      matrices.set(matrix, (f * boneCount + own + index) * 16);
    });
  }
  const share = bearing.build === "child" ? def.childShare : 1;
  if (share !== 1) {
    for (let i = 0; i < whole.positions.length; i++) whole.positions[i] = (whole.positions[i] ?? 0) * share;
    for (let m = 0; m < matrices.length; m += 16) for (let k = 12; k < 15; k++) matrices[m + k] = (matrices[m + k] ?? 0) * share;
  }
  return { geometry: whole, bones, shares, boneCount, frames, matrices, stride: clip.stride * share };
}

/** Where a family's people walk beside its first one, in heights of an adult: to the right and behind. One place for a kind that walks alone. */
export function figureCompany(kind: string): readonly { readonly right: number; readonly behind: number }[] {
  const members = figures().kinds.get(kind);
  if (members === undefined) throw new Error(`figureCompany: unknown kind "${kind}"`);
  return members.map(({ right, behind }) => ({ right, behind }));
}
