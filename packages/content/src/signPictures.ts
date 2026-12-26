// The pictures of the signs over buildings (data/sign-pictures.json), as flat shapes that both
// sides can draw: the renderer as triangles over the roofs, the interface as polygons of an
// SVG. One source, so that the sign in the reference book is the sign on the map.
//
// Everything is worked out here once: arcs become outlines, the plate with its pointer
// becomes three polygons, and every outline is cut into triangles. The frame of the result is
// the sign's own: the tip of the pointer is (0, 0), x to the right, y UP, and the side of the
// plate's face is 1.
//
// Picture only, kept apart from ContentDb like the other view data. Colours are names of
// palette slots; this package does not know the palette, the renderer's tests hold the names to it.

import raw from "../data/sign-pictures.json";
import { asArray, asId, asObject, ContentError, rejectUnknownKeys, requireNote } from "./schema/validate";

/** What a sign over a building says: nobody works here, no road leads here, fire may break out here (it does not burn yet), a stall here has nothing to sell, the walls here are worn, people here are ill. */
export const SIGN_KINDS = ["noHands", "noRoad", "fireRisk", "noGoods", "worn", "sick"] as const;
export type SignKind = (typeof SIGN_KINDS)[number];

/** Every sign that has a picture: those over buildings, and the one over a caravan at the granary, which is no trouble (D_visiting_caravan), and the one over guests from a far land (D_far_guests). */
export const SIGN_PICTURES = [...SIGN_KINDS, "caravan", "guests"] as const;
export type SignPictureKind = (typeof SIGN_PICTURES)[number];

/** A full sign, or the small one of a building that waits behind others for the same thing. */
export const SIGN_FORMS = ["full", "small"] as const;
export type SignForm = (typeof SIGN_FORMS)[number];

/** One flat shape in one colour. */
export interface SignShape {
  /** Palette slot. */
  readonly slot: string;
  /** The outline: x, y, x, y, ... */
  readonly points: readonly number[];
  /** Corners of its triangles, as indices of points. */
  readonly triangles: readonly number[];
}

export interface SignPicture {
  /** The plate (edge, rim, face), then the picture: later shapes lie over earlier ones. */
  readonly shapes: readonly SignShape[];
}

export interface SignPicturesDef {
  readonly pictures: Readonly<Record<SignPictureKind, Readonly<Record<SignForm, SignPicture>>>>;
  /** Of every sign, in sides of its face: from the tip up to the face, and how far rim and edge stand out around it. */
  readonly pointer: number;
  readonly border: number;
}

/** Units of a picture's square. */
const SQUARE = 64;
/** Degrees of one straight piece of an arc or a corner. */
const ARC_STEP = 15;
/** The longest arc: a whole ring is no simple outline, and is drawn as two halves. */
const ARC_MOST = 330;

function asNumber(value: unknown, path: string, min: number, max: number): number {
  if (typeof value !== "number" || !Number.isFinite(value)) throw new ContentError(path, "expected a number");
  if (value < min || value > max) throw new ContentError(path, `expected a value from ${String(min)} to ${String(max)}`);
  return value;
}

const pair = (value: unknown, path: string): [number, number] => {
  const both = asArray(value, path, 2);
  return [asNumber(both[0], `${path}[0]`, 0, SQUARE), asNumber(both[1], `${path}[1]`, 0, SQUARE)];
};

/** Twice the signed area of an outline. */
function turning(points: readonly number[]): number {
  let area = 0;
  for (let i = 0; i < points.length; i += 2) {
    const j = (i + 2) % points.length;
    area += (points[i] ?? 0) * (points[j + 1] ?? 0) - (points[j] ?? 0) * (points[i + 1] ?? 0);
  }
  return area;
}

/** Cuts a simple polygon into triangles, ear by ear. Throws when it crosses itself. */
export function triangulate(points: readonly number[], path = "polygon"): number[] {
  const at = (i: number): [number, number] => [points[i * 2] ?? 0, points[i * 2 + 1] ?? 0];
  const side = (a: number, b: number, c: number): number => {
    const [ax, ay] = at(a);
    const [bx, by] = at(b);
    const [cx, cy] = at(c);
    return (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
  };
  const left = Array.from({ length: points.length / 2 }, (_, i) => i);
  if (turning(points) < 0) left.reverse();
  const out: number[] = [];
  while (left.length > 3) {
    const n = left.length;
    const ear = left.findIndex((b, i) => {
      const a = left[(i + n - 1) % n] ?? 0;
      const c = left[(i + 1) % n] ?? 0;
      if (side(a, b, c) <= 0) return false;
      return left.every((p) => p === a || p === b || p === c || side(a, b, p) < 0 || side(b, c, p) < 0 || side(c, a, p) < 0);
    });
    if (ear < 0) throw new ContentError(path, "expected a polygon that does not cross itself");
    out.push(left[(ear + n - 1) % n] ?? 0, left[ear] ?? 0, left[(ear + 1) % n] ?? 0);
    left.splice(ear, 1);
  }
  if (side(left[0] ?? 0, left[1] ?? 0, left[2] ?? 0) < 0) throw new ContentError(path, "expected a polygon that does not cross itself");
  return [...out, ...left];
}

/** A stroke along a part of a circle: the outer line there, the inner line back. */
function arcOutline(x: number, y: number, r: number, from: number, to: number, width: number): number[] {
  const pieces = Math.max(1, Math.ceil((to - from) / ARC_STEP));
  const along = (radius: number, i: number): [number, number] => {
    const angle = ((from + ((to - from) * i) / pieces) * Math.PI) / 180;
    return [x + Math.cos(angle) * radius, y + Math.sin(angle) * radius];
  };
  const out: number[] = [];
  for (let i = 0; i <= pieces; i++) out.push(...along(r + width / 2, i));
  for (let i = pieces; i >= 0; i--) out.push(...along(r - width / 2, i));
  return out;
}

interface Plate {
  readonly side: number;
  readonly corner: number;
  readonly pointerWidth: number;
  readonly pointerHeight: number;
}

/** The plate with its pointer, `grow` units larger on every side; the tip of the face's own outline is (0, 0), y up. */
function plateOutline(plate: Plate, grow: number): number[] {
  const half = plate.side / 2 + grow;
  const low = plate.pointerHeight - grow;
  const high = plate.pointerHeight + plate.side + grow;
  const r = plate.corner + grow;
  // The pointer's flanks move out by `grow` measured across them, so that the rim is as wide there.
  const flank = Math.hypot(plate.pointerWidth / 2, plate.pointerHeight);
  const tip = (-grow * flank) / (plate.pointerWidth / 2);
  const foot = (plate.pointerWidth / 2) * ((low - tip) / plate.pointerHeight);
  const out: number[] = [0, tip, foot, low];
  for (const [cx, cy, from] of [[half - r, low + r, -90], [half - r, high - r, 0], [r - half, high - r, 90], [r - half, low + r, 180]] as const) {
    for (let angle = from; angle <= from + 90; angle += ARC_STEP) out.push(cx + Math.cos((angle * Math.PI) / 180) * r, cy + Math.sin((angle * Math.PI) / 180) * r);
  }
  out.push(-foot, low);
  return out;
}

export function compileSignPictures(value: unknown): SignPicturesDef {
  const path = "sign-pictures";
  const doc = asObject(value, path);
  requireNote(doc, path);
  rejectUnknownKeys(doc, path, ["_note", "plate", "signs"]);

  const plateDoc = asObject(doc["plate"], `${path}.plate`);
  rejectUnknownKeys(plateDoc, `${path}.plate`, ["side", "corner", "pointerWidth", "pointerHeight", "rim", "edge", "face", "rimColour", "edgeColour"]);
  const measure = (key: string, min: number, max: number): number => asNumber(plateDoc[key], `${path}.plate.${key}`, min, max);
  const plate: Plate = { side: measure("side", SQUARE, 200), corner: measure("corner", 1, 32), pointerWidth: measure("pointerWidth", 4, 60), pointerHeight: measure("pointerHeight", 4, 100) };
  const rim = measure("rim", 1, 20);
  const edge = measure("edge", 0, 20);
  const face = asId(plateDoc["face"], `${path}.plate.face`);
  const rimColour = asId(plateDoc["rimColour"], `${path}.plate.rimColour`);
  const edgeColour = asId(plateDoc["edgeColour"], `${path}.plate.edgeColour`);

  const shape = (slot: string, points: readonly number[], at: string): SignShape => ({ slot, points: points.map((part) => part / plate.side), triangles: triangulate(points, at) });
  /** From a picture's square (y down) to the plate's frame. */
  const onPlate = (points: readonly number[]): number[] =>
    points.map((part, i) => (i % 2 === 0 ? part - SQUARE / 2 : plate.pointerHeight + plate.side / 2 + SQUARE / 2 - part));

  const picture = (drawn: unknown, at: string): SignPicture => ({
    shapes: [
      shape(edgeColour, plateOutline(plate, rim + edge), at),
      shape(rimColour, plateOutline(plate, rim), at),
      shape(face, plateOutline(plate, 0), at),
      ...asArray(drawn, at, 1).map((entry, i): SignShape => {
        const where = `${at}[${String(i)}]`;
        const one = asObject(entry, where);
        if (one["poly"] !== undefined) {
          rejectUnknownKeys(one, where, ["poly", "points"]);
          return shape(asId(one["poly"], `${where}.poly`), onPlate(asArray(one["points"], `${where}.points`, 3).flatMap((point, p) => pair(point, `${where}.points[${String(p)}]`))), where);
        }
        rejectUnknownKeys(one, where, ["arc", "at", "r", "from", "to", "width"]);
        const [x, y] = pair(one["at"], `${where}.at`);
        const width = asNumber(one["width"], `${where}.width`, 1, SQUARE);
        const r = asNumber(one["r"], `${where}.r`, width / 2, SQUARE);
        const from = asNumber(one["from"], `${where}.from`, -360, 360);
        const to = asNumber(one["to"], `${where}.to`, from + 1, from + ARC_MOST);
        return shape(asId(one["arc"], `${where}.arc`), onPlate(arcOutline(x, y, r, from, to, width)), where);
      }),
    ],
  });

  const signs = asObject(doc["signs"], `${path}.signs`);
  rejectUnknownKeys(signs, `${path}.signs`, SIGN_PICTURES);
  const pictures = {} as Record<SignPictureKind, Record<SignForm, SignPicture>>;
  for (const kind of SIGN_PICTURES) {
    const at = `${path}.signs.${kind}`;
    const sign = asObject(signs[kind], at);
    rejectUnknownKeys(sign, at, SIGN_FORMS);
    pictures[kind] = { full: picture(sign["full"], `${at}.full`), small: picture(sign["small"], `${at}.small`) };
  }
  return { pictures, pointer: plate.pointerHeight / plate.side, border: (rim + edge) / plate.side };
}

/** Raw document of the shipped data; tests copy and alter it. */
export const rawSignPictures: unknown = raw;

let shipped: SignPicturesDef | null = null;
/** The shipped pictures; worked out once. */
export function loadSignPictures(): SignPicturesDef {
  shipped ??= compileSignPictures(raw);
  return shipped;
}
