// The people who walk on the bank in the title's picture (docs/style-guide.md, "People of the
// title"): the people of the map, `figureWalk` of the renderer, written down as one small file.
// The title draws without the engine and before the town is read, so it can neither load the
// renderer nor work out thirty clips to show five walkers: it gets the mesh of each person once,
// and what the bones do in `FRAMES` steps of one loop, and bends the mesh itself.
//
// Output: `title/people.bin` and, for the last screen of a lost town, `title/leaving.bin` under the
// built assets, all numbers little-endian. The one reader is
// `packages/ui/src/components/title/titlePeople.ts`.
//   4 bytes        length of the table that follows
//   the table      JSON (`TitlePeopleTable`), filled up with spaces to a multiple of 4
//   per person     int16   3 a vertex            place / SCALE
//                  int16   4 a bone and frame    turn as a quaternion x, y, z, w / 32767
//                  int16   3 a bone and frame    shift / SCALE
//                  uint16  1 a corner            vertex
//                  int8    3 a vertex            normal / 127
//                  uint8   3 a vertex            colour, sRGB
//                  uint8   2 a vertex            bones
//                  uint8   1 a vertex            share of the first bone / 255
//                  filled up with zeros to a multiple of 4
//
// The renderer's x runs to a person's right, the title's to their left when they look along +z:
// everything is written with x turned round, so that a load stays in the hand it is in.

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { figureCompany, figureWalk, type FigureStill, type FigureWalk, type GameKit } from "@rc/render-babylon/people";
import { loadPeopleKit } from "./portraits.js";

export const TITLE_PEOPLE_SCHEMA = 1;
export const TITLE_PEOPLE_FILE = "title/people.bin";
/** The family that walks away on the last screen of a town that was lost: a file of its own, so that the title does not load them. */
export const LEAVING_PEOPLE_FILE = "title/leaving.bin";
/** Half of the map's 32 frames: between two of them the picture goes over from one to the other, which moves a planted foot by less than a hundredth of the figure's height. */
const FRAMES = 16;
/** Places run up to four heights to every side; one step is an eight-thousandth of a height. */
const SCALE = 8000;
/** The title loaded about 99 kB for the dolls it showed before; its people may not cost more. */
const MOST_BYTES = 99_000;

/** Who walks there. A carter hauls grain, as in the first mission. */
export const TITLE_WALKERS: readonly Pick<FigureStill, "kind" | "good">[] = [{ kind: "vendor" }, { kind: "carter", good: "barley" }, { kind: "buyer" }, { kind: "field_hand" }, { kind: "migrant_family" }];
export const LEAVING_WALKERS: readonly Pick<FigureStill, "kind" | "good">[] = [{ kind: "leaving_family" }];
const FILES = [[TITLE_PEOPLE_FILE, TITLE_WALKERS], [LEAVING_PEOPLE_FILE, LEAVING_WALKERS]] as const;

export interface TitlePersonRow {
  readonly walker: string;
  /** Where they walk beside the walker, in heights of an adult. */
  readonly right: number;
  readonly behind: number;
  /** Heights covered by one loop. */
  readonly stride: number;
  readonly vertices: number;
  readonly corners: number;
  readonly bones: number;
}

export interface TitlePeopleTable {
  readonly schema: typeof TITLE_PEOPLE_SCHEMA;
  readonly frames: number;
  readonly scale: number;
  readonly people: readonly TitlePersonRow[];
}

const MIRROR = [-1, 1, 1] as const;

/** The turn of a matrix (a point multiplied from the left) as a quaternion. */
function turnOf(m: Float32Array, o: number): [number, number, number, number] {
  const at = (row: number, column: number): number => m[o + row * 4 + column] ?? 0;
  const trace = at(0, 0) + at(1, 1) + at(2, 2);
  let q: [number, number, number, number];
  if (trace > 0) q = [at(1, 2) - at(2, 1), at(2, 0) - at(0, 2), at(0, 1) - at(1, 0), trace + 1];
  else if (at(0, 0) >= at(1, 1) && at(0, 0) >= at(2, 2)) q = [1 + at(0, 0) - at(1, 1) - at(2, 2), at(0, 1) + at(1, 0), at(0, 2) + at(2, 0), at(1, 2) - at(2, 1)];
  else if (at(1, 1) >= at(2, 2)) q = [at(0, 1) + at(1, 0), 1 + at(1, 1) - at(0, 0) - at(2, 2), at(1, 2) + at(2, 1), at(2, 0) - at(0, 2)];
  else q = [at(0, 2) + at(2, 0), at(1, 2) + at(2, 1), 1 + at(2, 2) - at(0, 0) - at(1, 1), at(0, 1) - at(1, 0)];
  const length = Math.hypot(...q);
  return [q[0] / length, q[1] / length, q[2] / length, q[3] / length];
}

const whole = (value: number, by: number): number => {
  const step = Math.round(value * by);
  if (Math.abs(step) > 32767) throw new Error(`title people: ${String(value)} is out of reach`);
  return step;
};

function packed(walk: FigureWalk): { readonly bytes: Buffer; readonly vertices: number; readonly corners: number } {
  const { geometry, bones, shares, matrices, boneCount, frames } = walk;
  // Vertices that are the same in the file are written once.
  const known = new Map<string, number>();
  const kept: number[][] = [];
  const order = Array.from(geometry.indices, (v) => {
    const row = [
      ...MIRROR.map((side, k) => whole((geometry.positions[v * 3 + k] ?? 0) * side, SCALE)),
      ...MIRROR.map((side, k) => Math.round((geometry.normals[v * 3 + k] ?? 0) * side * 127)),
      ...[0, 1, 2].map((k) => Math.round(Math.min(1, geometry.colors[v * 4 + k] ?? 0) * 255)),
      bones[v * 2] ?? 0, bones[v * 2 + 1] ?? 0, Math.round((shares[v] ?? 1) * 255),
    ];
    const key = row.join();
    let index = known.get(key);
    if (index === undefined) {
      index = kept.length;
      known.set(key, index);
      kept.push(row);
    }
    return index;
  });
  const turns: number[] = [];
  const shifts: number[] = [];
  for (let m = 0; m < frames * boneCount; m++) {
    const [x, y, z, w] = turnOf(matrices, m * 16);
    turns.push(...[x, -y, -z, w].map((value) => whole(value, 32767)));
    MIRROR.forEach((side, k) => shifts.push(whole((matrices[m * 16 + 12 + k] ?? 0) * side, SCALE)));
  }
  const pairs = [...kept.flatMap((row) => row.slice(0, 3)), ...turns, ...shifts];
  const singles = [...kept.flatMap((row) => row.slice(3, 6)), ...kept.flatMap((row) => row.slice(6, 9)), ...kept.flatMap((row) => row.slice(9, 11)), ...kept.map((row) => row[11] ?? 0)];
  const bytes = Buffer.alloc(Math.ceil((pairs.length * 2 + order.length * 2 + singles.length) / 4) * 4);
  let at = 0;
  for (const value of pairs) at = bytes.writeInt16LE(value, at);
  for (const value of order) at = bytes.writeUInt16LE(value, at);
  for (const value of singles) at = bytes.writeUInt8(value & 255, at);
  return { bytes, vertices: kept.length, corners: order.length };
}

/** The file as bytes: the same people and frames give the same bytes. */
export function titlePeople(kit: GameKit, walkers = TITLE_WALKERS): Buffer {
  const people: TitlePersonRow[] = [];
  const blocks: Buffer[] = [];
  for (const walker of walkers) {
    figureCompany(walker.kind).forEach(({ right, behind }, member) => {
      const walk = figureWalk(kit, { ...walker, member }, FRAMES);
      const { bytes, vertices, corners } = packed(walk);
      blocks.push(bytes);
      people.push({ walker: walker.kind, right, behind, stride: Math.round(walk.stride * 1e4) / 1e4, vertices, corners, bones: walk.boneCount });
    });
  }
  const table: TitlePeopleTable = { schema: TITLE_PEOPLE_SCHEMA, frames: FRAMES, scale: SCALE, people };
  const text = Buffer.from(JSON.stringify(table));
  const filled = Buffer.alloc(Math.ceil(text.length / 4) * 4, " ");
  text.copy(filled);
  const length = Buffer.alloc(4);
  length.writeUInt32LE(filled.length);
  return Buffer.concat([length, filled, ...blocks]);
}

/** Writes the files and gives the size of the title's in bytes. */
export function buildTitlePeople(builtDir: string): number {
  const kit = loadPeopleKit(builtDir);
  const [title] = FILES.map(([name, walkers]) => {
    const file = join(builtDir, name);
    const bytes = titlePeople(kit, walkers);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, bytes);
    return bytes.length;
  });
  return title ?? 0;
}

/** The checks the built files must pass; an empty list means none failed. */
export function lintTitlePeople(builtDir: string): string[] {
  return FILES.flatMap(([name, walkers]) => lintFile(builtDir, name, walkers));
}

function lintFile(builtDir: string, name: string, walkers: typeof TITLE_WALKERS): string[] {
  let bytes: Buffer;
  let table: TitlePeopleTable;
  try {
    bytes = readFileSync(join(builtDir, name));
    table = JSON.parse(bytes.toString("utf8", 4, 4 + bytes.readUInt32LE(0))) as TitlePeopleTable;
  } catch (e) {
    return [`[title-people] ${name} is missing or unreadable: ${(e as Error).message}`];
  }
  const issues: string[] = [];
  if (bytes.length > MOST_BYTES) issues.push(`[title-people-size] ${String(bytes.length)} bytes; the title may load ${String(MOST_BYTES)} for its people`);
  for (const { kind } of walkers) if (!table.people.some((person) => person.walker === kind)) issues.push(`[title-people] nobody of "${kind}"`);
  const wanted = table.people.reduce((sum, one) => sum + Math.ceil((one.vertices * 15 + one.corners * 2 + one.bones * table.frames * 14) / 4) * 4, 4 + bytes.readUInt32LE(0));
  if (wanted !== bytes.length) issues.push(`[title-people] ${String(bytes.length)} bytes where the table tells of ${String(wanted)}`);
  return issues;
}
