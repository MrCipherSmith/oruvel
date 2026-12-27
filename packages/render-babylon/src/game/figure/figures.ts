// The people of the game as the drawing layers need them (pure): the table of `data/figures.json`
// with its colours looked up, the bodies, the clips and the ways of carrying joined together.

import { slotIndex, type SlotName } from "@rc/asset-kit";
import { FIGURE_CUTS, loadFigures, type FigureBuild, type FigureCarry, type FigureCut, type FigureDress, type FiguresDef, type FigureThing } from "@rc/content";

import { slotColor, slotHex, type Rgb } from "../look.js";
import { figureBody, type SkinnedGeometry } from "./body.js";
import { carryLooks, HATS, type CarryLook, type Held } from "./carry.js";
import { bakeClips, gaitFor, standName, walkName, type Clip, type ClipTable } from "./clips.js";
import { withDonkey, type Beasts, type Donkey } from "./donkey.js";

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
  /** Behind along the way of the first one: whoever steers a cart, or goes in a procession. */
  readonly inFile: boolean;
  /** Height beside an adult of the town. */
  readonly tall: number;
}

export interface FigureSet {
  readonly def: FiguresDef;
  readonly table: ClipTable;
  /** The animal that goes behind a drover, and what goes behind the guests from far lands; their rows are the last ones of the table. */
  readonly donkey: Donkey;
  readonly beasts: Beasts;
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
  const { table, donkey, beasts } = withDonkey(bakeClips(def));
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
  const member = (from: FigureDress, loaded: FigureCarry, empty: FigureCarry, right = 0, behind = 0, inFile = false, tall = 1): Member => {
    const child = def.shapes[def.cuts[from.cut].shape].build === "child";
    return { dress: dressOf(from), loaded: child ? childFree : bearings[loaded], empty: child ? childFree : bearings[empty], right, behind, inFile, tall };
  };
  const kinds = new Map<string, readonly Member[]>();
  for (const [id, kind] of Object.entries(def.kinds)) {
    kinds.set(id, [member(kind, kind.carry.loaded, kind.carry.empty, 0, 0, false, kind.tall), ...kind.company.map((other) => member(other, other.carry, other.carry, other.right, other.behind, other.inFile, kind.tall))]);
  }
  const colors = { hair: slotHex(slot(def.hair)), grey: slotHex(slot(def.grey)), sandal: slotHex(slot(def.sandal)), cord: slotHex(slot(def.cord)), linen: slotHex(slot(def.linen)), felt: slotHex("soil_wet"), birch: slotHex("lime_wash"), stroke: slotHex("soil_wet"), sprout: slotHex("reed_green") };
  return {
    def, table, donkey, beasts, bearings, childFree, kinds,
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
