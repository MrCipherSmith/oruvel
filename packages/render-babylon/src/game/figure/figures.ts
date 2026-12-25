// The people of the game as the drawing layers need them (pure): the table of `data/figures.json`
// with its colours looked up, the bodies, the clips and the ways of carrying joined together.

import { slotIndex, type SlotName } from "@rc/asset-kit";
import { FIGURE_CUTS, loadFigures, type FigureBeast, type FigureBuild, type FigureCarry, type FigureCut, type FigureDress, type FiguresDef, type FigureThing } from "@rc/content";

import { slotColor, slotHex, type Rgb } from "../look.js";
import { figureBody, type SkinnedGeometry } from "./body.js";
import { carryLooks, HATS, type CarryLook, type Held } from "./carry.js";
import { bakeClips, gaitFor, standName, walkName, type Clip, type ClipTable } from "./clips.js";

/** A colour of the table; throws for a word that is not a palette slot. */
const slot = (name: string): SlotName => {
  slotIndex(name);
  return name as SlotName;
};
export const colorOf = (name: string): Rgb => slotColor(slot(name));

/** A way of carrying with its clips. */
export interface Bearing {
  readonly look: CarryLook;
  readonly build: FigureBuild;
  readonly calm: Clip;
  readonly hurried: Clip;
  /** Body heights a second above which the hurried clip is taken. */
  readonly calmPace: number;
  readonly stand: Clip;
}

export interface Dress {
  /** Index into `FIGURE_CUTS`. */
  readonly cut: number;
  readonly cloth: Rgb;
  readonly accent: Rgb;
  readonly hat: Held | null;
}

/** One person of a walker kind: how they are dressed, what they carry, and where they walk beside the first one. */
export interface Member {
  readonly dress: Dress;
  readonly loaded: Bearing;
  readonly empty: Bearing;
  readonly right: number;
  readonly behind: number;
  /** An animal that is led, or null for a person. It is always there, however little the walker carries. Until it has a body of its own it is drawn as this person: THE place to put the model in. */
  readonly beast: FigureBeast | null;
}

export interface FigureSet {
  readonly def: FiguresDef;
  readonly table: ClipTable;
  readonly bodies: readonly { readonly cut: FigureCut; readonly full: SkinnedGeometry; readonly simple: SkinnedGeometry }[];
  /** Per carry word, for an adult. */
  readonly bearings: Readonly<Record<FigureCarry, Bearing>>;
  readonly talk: Bearing;
  readonly childFree: Bearing;
  readonly childTalk: Bearing;
  /** By walker kind: the first is the walker itself. */
  readonly kinds: ReadonlyMap<string, readonly Member[]>;
  readonly plain: readonly Member[];
  readonly skins: readonly Rgb[];
}

export const hatOf = (name: FigureDress["hat"]): Held | null => (name === "none" ? null : HATS[name]);

export function buildFigures(def: FiguresDef = loadFigures()): FigureSet {
  const table = bakeClips(def);
  const clip = (name: string): Clip => {
    const found = table.clips.find((one) => one.name === name);
    if (found === undefined) throw new Error(`figures: no clip "${name}"`);
    return found;
  };
  const bearing = (build: FigureBuild, look: CarryLook, stand: Clip): Bearing => {
    const calm = gaitFor(def, build, look.style, 0);
    const hurried = gaitFor(def, build, look.style, Infinity);
    return { look, build, calm: clip(walkName(calm, look.style)), hurried: clip(walkName(hurried, look.style)), calmPace: def.gaits[calm].loopsMax * def.gaits[calm].stride, stand };
  };
  const looks = carryLooks(def.measures.adult);
  const bearings = Object.fromEntries(
    Object.entries(looks).map(([name, look]) => [name, bearing("adult", look, clip(standName("adult", look.stand, look.style)))]),
  ) as Record<FigureCarry, Bearing>;
  const childFree = bearing("child", looks.none, clip(standName("child", "stand", "free")));

  const dressOf = (from: FigureDress): Dress => ({ cut: FIGURE_CUTS.indexOf(from.cut), cloth: colorOf(from.cloth), accent: colorOf(from.accent), hat: hatOf(from.hat) });
  const member = (from: FigureDress, loaded: FigureCarry, empty: FigureCarry, right = 0, behind = 0, beast: FigureBeast | null = null): Member => {
    const child = def.shapes[def.cuts[from.cut].shape].build === "child";
    return { dress: dressOf(from), loaded: child ? childFree : bearings[loaded], empty: child ? childFree : bearings[empty], right, behind, beast };
  };
  const kinds = new Map<string, readonly Member[]>();
  for (const [id, kind] of Object.entries(def.kinds)) {
    kinds.set(id, [member(kind, kind.carry.loaded, kind.carry.empty), ...kind.company.map((other) => member(other, other.carry, other.carry, other.right, other.behind, other.beast))]);
  }
  const colors = { hair: slotHex(slot(def.hair)), sandal: slotHex(slot(def.sandal)), cord: slotHex(slot(def.cord)), linen: slotHex(slot(def.linen)) };
  return {
    def, table, bearings, childFree, kinds,
    talk: bearing("adult", looks.none, clip("adult-talk")),
    childTalk: bearing("child", looks.none, clip("child-talk")),
    bodies: FIGURE_CUTS.map((cut) => {
      const spec = def.cuts[cut];
      const shape = def.shapes[spec.shape];
      const measures = def.measures[shape.build];
      return { cut, full: figureBody(measures, shape, spec, colors, false), simple: figureBody(measures, shape, spec, colors, true) };
    }),
    // A kind the table does not know: plain clothes and no prop, so that new content shows up and visibly lacks its look.
    plain: [member({ cut: "tunic", cloth: "chalkstone_shade", accent: "accent_white", hat: "none" }, "none", "none")],
    skins: def.skin.map(colorOf),
  };
}

let shipped: FiguresDef | null = null;

/** What a walker of a kind visibly has with it (the end of a text key, "street.thing.<name>"), or null for a kind the table does not know. */
export function walkerThing(kindId: string, loaded: boolean): WalkerThing | null {
  shipped ??= loadFigures();
  const thing = shipped.kinds[kindId]?.thing;
  return thing === undefined ? null : loaded ? thing.loaded : thing.empty;
}
export type WalkerThing = FigureThing;
