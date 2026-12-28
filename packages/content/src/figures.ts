// How the people of the game view are built, dressed and moved (data/figures.json): the one
// table that a design sheet changes. For the picture only, so it is kept apart from ContentDb:
// `dataVersion`, which saves and replays record, does not depend on it.
//
// Colours are names of palette slots; this package does not know the palette, so the renderer's
// tests check them.

import raw from "../data/figures.json";
import { asArray, asBool, asEnum, asId, asInt, asObject, ContentError, rejectUnknownKeys, requireNote } from "./schema/validate";

export const FIGURE_BUILDS = ["adult", "child"] as const;
export type FigureBuild = (typeof FIGURE_BUILDS)[number];
/** One mesh each, in the order of the draw calls. */
export const FIGURE_CUTS = ["tunic", "dress", "kilt", "sash", "shawl", "apron", "child", "cape", "quilt", "pockets", "felt", "robe", "oldTunic", "oldDress"] as const;
export type FigureCut = (typeof FIGURE_CUTS)[number];
export const FIGURE_OVERS = ["none", "sash", "apron", "cape", "quilt", "pockets", "felt", "border"] as const;
export const FIGURE_SHAPES = ["man", "woman", "child"] as const;
export type FigureShapeName = (typeof FIGURE_SHAPES)[number];
export const FIGURE_HATS = ["none", "wrap", "veil", "band", "reedHat", "roundCap", "barkHat"] as const;
export type FigureHat = (typeof FIGURE_HATS)[number];
/** What a person can have with them. How each is held and moved is the renderer's `figure/carry.ts`. */
export const FIGURE_CARRIES = [
  "none", "staff", "tray", "cartEmpty", "cartGrain", "cartJars", "cartClay", "cartReeds", "cartBaskets", "basketOnHead", "coveredBasketOnHead", "jarOnHead", "hoe", "hoeWork", "bundleArrive", "bundleLeave",
  "jarInArms", "jarDip", "basketInArms", "foodInArms", "sheafInArms", "sheafWork", "sickle", "sickleWork", "yokeDry", "yokeFull", "ringStaff", "hornLamp", "hornLampFirst", "pullCart", "steerCart", "barkCup", "barkCupTaste",
  "greatYoke", "herbBasket", "ladder", "cordFrame", "stick", "stickSit",
  "drum", "knotBoard", "offering", "sledge", "levers", "storyStaff",
] as const;
export type FigureCarry = (typeof FIGURE_CARRIES)[number];
/** What a walker of the rules visibly has with it: the end of a text key, "street.thing.<name>". */
export const FIGURE_THINGS = ["fireStaff", "tray", "cart", "emptyCart", "basket", "emptyBasket", "belongings", "hoe", "packDonkeys", "lampBeast", "seedCart", "waterGoats", "greatJars", "herbs", "ladder", "cords", "drum", "knotBoard", "offering", "sledge", "levers", "storyStaff"] as const;
export type FigureThing = (typeof FIGURE_THINGS)[number];
export const FIGURE_GAITS = ["walk", "hurry", "loaded", "loadedHurry", "childWalk", "childRun"] as const;
export type FigureGaitName = (typeof FIGURE_GAITS)[number];

const MEASURES = ["hip", "knee", "ankle", "legApart", "waist", "neck", "shoulderOut", "shoulder", "elbow", "hand", "toe", "heel", "limb", "headWide"] as const;
/** Joints and thicknesses as shares of the figure's height. */
export type FigureMeasures = Readonly<Record<(typeof MEASURES)[number], number>>;

const GAIT_KEYS = ["stride", "duty", "front", "hipDrop", "bob", "bobPeak", "sway", "lift", "heelStrike", "toeOff", "lean", "twist", "armSwing", "elbow", "elbowFront"] as const;
/** One way of walking; the meaning of each number is with the renderer's `figure/gait.ts`. */
export type FigureGait = Readonly<Record<(typeof GAIT_KEYS)[number], number>> & {
  /** Loops a second at 1x above which the hurried gait is taken instead. */
  readonly loopsMax: number;
};

/** The outline of a body over its skeleton: half widths of the trunk, its depth as a share of them, and the hair. */
export interface FigureShape {
  readonly build: FigureBuild;
  readonly shoulders: number;
  readonly chest: number;
  readonly waist: number;
  readonly hips: number;
  readonly deep: number;
  readonly hair: "cap" | "knot";
}

export interface FigureCutDef {
  readonly shape: FigureShapeName;
  readonly hem: number;
  readonly hemWide: number;
  readonly hemDeep: number;
  /**
   * The accent over the tunic: a cloth over the left shoulder and down the left of the skirt, the front of the skirt, or a cape
   * round both shoulders. The guests from far lands: a quilted coat with a high collar, a coat sewn over with pockets whose
   * flaps are the accent, or a short stiff cape of felt in the accent. "border": a broad band along the hem and a belt.
   */
  readonly over: (typeof FIGURE_OVERS)[number];
  /** Whether the chest is of the same cloth as the skirt or of plain linen. */
  readonly chest: "cloth" | "linen";
  /** Down to the wrist, or none: bare arms. */
  readonly sleeves: "none" | "long";
  /** Sandals and bare legs, boots of thick felt, or boots of birch bark up to the knee. */
  readonly feet: "sandal" | "felt" | "birch";
  /** Dark as everybody's, or grey: somebody old. */
  readonly hair: "dark" | "grey";
}

export interface FigureDress {
  readonly cut: FigureCut;
  /** Palette slots. */
  readonly cloth: string;
  readonly accent: string;
  readonly hat: FigureHat;
}

export interface FigureKind extends FigureDress {
  readonly carry: { readonly loaded: FigureCarry; readonly empty: FigureCarry };
  readonly thing: { readonly loaded: FigureThing; readonly empty: FigureThing };
  /** Their height as a share of an adult's of the town. */
  readonly tall: number;
  /** Who walks with the first person: to the right and behind, in heights of an adult. */
  readonly company: readonly (FigureDress & {
    readonly carry: FigureCarry;
    readonly right: number;
    readonly behind: number;
    /** Behind along the way the first one came, not across a corner of it: whoever goes behind a cart. */
    readonly inFile: boolean;
  })[];
}

export interface FiguresDef {
  readonly skin: readonly string[];
  readonly hair: string;
  /** Of somebody old. */
  readonly grey: string;
  readonly sandal: string;
  readonly cord: string;
  readonly linen: string;
  /** Shares: 1 is the whole. */
  readonly childShare: number;
  readonly sizeSpread: number;
  readonly blendTicks: number;
  readonly fadeTicks: number;
  /** Tiles. */
  readonly doorStep: number;
  readonly corner: number;
  readonly laneFrom: number;
  readonly laneTo: number;
  readonly yokeShare: number;
  /** Pixels per tile under which the simple body is drawn. */
  readonly farBelow: number;
  readonly watchHeight: number;
  readonly measures: Readonly<Record<FigureBuild, FigureMeasures>>;
  readonly shapes: Readonly<Record<FigureShapeName, FigureShape>>;
  readonly cuts: Readonly<Record<FigureCut, FigureCutDef>>;
  readonly gaits: Readonly<Record<FigureGaitName, FigureGait>>;
  readonly kinds: Readonly<Record<string, FigureKind>>;
  readonly townsfolk: { readonly cuts: readonly FigureCut[]; readonly tunics: readonly (readonly string[])[]; readonly cloths: readonly string[]; readonly waterCloth: string;
    /** Somebody old: their garments, and their height as a share of an adult's. */
    readonly old: { readonly cuts: readonly FigureCut[]; readonly tall: number };
  };
}

const PATH = "figures";
const DRESS_KEYS = ["cut", "cloth", "accent", "hat"] as const;

/** An object with exactly these keys, each read by `read`. */
function record<K extends string, V>(value: unknown, path: string, keys: readonly K[], read: (value: unknown, path: string) => V): Readonly<Record<K, V>> {
  const doc = asObject(value, path);
  rejectUnknownKeys(doc, path, keys);
  return Object.fromEntries(keys.map((key) => [key, read(doc[key], `${path}.${key}`)])) as Record<K, V>;
}

const thousandth = (low: number, high: number) => (value: unknown, path: string): number => asInt(value, path, low, high) / 1000;
const listOf = <T>(value: unknown, path: string, read: (value: unknown, path: string) => T): readonly T[] => asArray(value, path, 1).map((entry, i) => read(entry, `${path}[${String(i)}]`));

function dressOf(doc: Readonly<Record<string, unknown>>, path: string): FigureDress {
  return {
    cut: asEnum(doc["cut"], `${path}.cut`, FIGURE_CUTS),
    cloth: asId(doc["cloth"], `${path}.cloth`),
    accent: asId(doc["accent"], `${path}.accent`),
    hat: asEnum(doc["hat"], `${path}.hat`, FIGURE_HATS),
  };
}

function kindOf(value: unknown, path: string): FigureKind {
  const doc = asObject(value, path);
  rejectUnknownKeys(doc, path, [...DRESS_KEYS, "carry", "thing", "tall", "company"]);
  const company = doc["company"] === undefined ? [] : listOf(doc["company"], `${path}.company`, (entry, at) => {
    const other = asObject(entry, at);
    rejectUnknownKeys(other, at, [...DRESS_KEYS, "carry", "right", "behind", "inFile"]);
    return {
      ...dressOf(other, at), carry: asEnum(other["carry"], `${at}.carry`, FIGURE_CARRIES),
      right: asInt(other["right"], `${at}.right`, -200, 200) / 100, behind: asInt(other["behind"], `${at}.behind`, -200, 400) / 100,
      inFile: other["inFile"] === undefined ? false : asBool(other["inFile"], `${at}.inFile`),
    };
  });
  return {
    ...dressOf(doc, path),
    carry: record(doc["carry"], `${path}.carry`, ["loaded", "empty"], (entry, at) => asEnum(entry, at, FIGURE_CARRIES)),
    thing: record(doc["thing"], `${path}.thing`, ["loaded", "empty"], (entry, at) => asEnum(entry, at, FIGURE_THINGS)),
    tall: doc["tall"] === undefined ? 1 : asInt(doc["tall"], `${path}.tall`, 80, 130) / 100,
    company,
  };
}

function gaitOf(value: unknown, path: string): FigureGait {
  const { loopsMax, ...shares } = record(value, path, [...GAIT_KEYS, "loopsMax"], (entry, at) => asInt(entry, at, 0, 100_000));
  const gait = Object.fromEntries(GAIT_KEYS.map((key) => [key, shares[key] / 1000])) as Record<(typeof GAIT_KEYS)[number], number>;
  if (gait.stride <= 0 || gait.duty < 0.2 || gait.duty > 0.8) throw new ContentError(path, "a gait needs a stride, and a duty from 200 to 800");
  return { ...gait, loopsMax: loopsMax / 100 };
}

export function compileFigures(value: unknown): FiguresDef {
  const doc = asObject(value, PATH);
  requireNote(doc, PATH);
  rejectUnknownKeys(doc, PATH, [
    "_note", "skin", "hair", "grey", "sandal", "cord", "linen", "childShare", "sizeSpread", "blendTicks", "fadeTicks", "doorStep", "cornerHundredths", "laneFrom", "laneTo", "yokePercent",
    "farBelow", "watchHeight", "measures", "shapes", "cuts", "gaits", "kinds", "townsfolk",
  ]);
  const int = (key: string, low: number, high: number): number => asInt(doc[key], `${PATH}.${key}`, low, high);
  const measures = record(doc["measures"], `${PATH}.measures`, FIGURE_BUILDS, (entry, path) => {
    const m = record(entry, path, MEASURES, thousandth(-500, 3000));
    const rising = [0, m.ankle, m.knee, m.hip, m.waist, m.elbow, m.shoulder, m.neck, 1];
    rising.forEach((height, i) => {
      if (i > 0 && height <= (rising[i - 1] ?? 0)) throw new ContentError(path, "ankle, knee, hip, waist, elbow, shoulder and neck must rise");
    });
    return m;
  });
  const kinds = asObject(doc["kinds"], `${PATH}.kinds`);
  const folk = asObject(doc["townsfolk"], `${PATH}.townsfolk`);
  rejectUnknownKeys(folk, `${PATH}.townsfolk`, ["cuts", "tunics", "cloths", "waterCloth", "old"]);
  const old = asObject(folk["old"], `${PATH}.townsfolk.old`);
  rejectUnknownKeys(old, `${PATH}.townsfolk.old`, ["cuts", "tall"]);
  const laneFrom = int("laneFrom", 0, 45);
  const laneTo = int("laneTo", laneFrom, 45);
  return {
    skin: listOf(doc["skin"], `${PATH}.skin`, asId),
    hair: asId(doc["hair"], `${PATH}.hair`),
    grey: asId(doc["grey"], `${PATH}.grey`),
    sandal: asId(doc["sandal"], `${PATH}.sandal`),
    cord: asId(doc["cord"], `${PATH}.cord`),
    linen: asId(doc["linen"], `${PATH}.linen`),
    childShare: int("childShare", 30, 100) / 100,
    sizeSpread: int("sizeSpread", 0, 15) / 100,
    blendTicks: int("blendTicks", 1, 20),
    fadeTicks: int("fadeTicks", 1, 20),
    doorStep: int("doorStep", 0, 100) / 100,
    corner: int("cornerHundredths", 1, 90) / 100,
    laneFrom: laneFrom / 100,
    laneTo: laneTo / 100,
    yokeShare: int("yokePercent", 0, 100) / 100,
    farBelow: int("farBelow", 0, 1000),
    watchHeight: int("watchHeight", 20, 200) / 100,
    measures,
    shapes: record(doc["shapes"], `${PATH}.shapes`, FIGURE_SHAPES, (entry, path) => {
      const shape = asObject(entry, path);
      rejectUnknownKeys(shape, path, ["build", "shoulders", "chest", "waist", "hips", "deep", "hair"]);
      const wide = (key: string): number => thousandth(50, 400)(shape[key], `${path}.${key}`);
      return {
        build: asEnum(shape["build"], `${path}.build`, FIGURE_BUILDS),
        shoulders: wide("shoulders"), chest: wide("chest"), waist: wide("waist"), hips: wide("hips"),
        deep: thousandth(300, 1500)(shape["deep"], `${path}.deep`),
        hair: asEnum(shape["hair"], `${path}.hair`, ["cap", "knot"]),
      };
    }),
    cuts: record(doc["cuts"], `${PATH}.cuts`, FIGURE_CUTS, (entry, path) => {
      const cut = asObject(entry, path);
      rejectUnknownKeys(cut, path, ["shape", "hem", "hemWide", "hemDeep", "over", "chest", "sleeves", "feet", "hair"]);
      return {
        shape: asEnum(cut["shape"], `${path}.shape`, FIGURE_SHAPES),
        hem: thousandth(60, 400)(cut["hem"], `${path}.hem`),
        hemWide: thousandth(100, 400)(cut["hemWide"], `${path}.hemWide`),
        hemDeep: thousandth(80, 400)(cut["hemDeep"], `${path}.hemDeep`),
        over: asEnum(cut["over"], `${path}.over`, FIGURE_OVERS),
        chest: asEnum(cut["chest"], `${path}.chest`, ["cloth", "linen"]),
        // Nobody of the valley has either.
        sleeves: cut["sleeves"] === undefined ? "none" : asEnum(cut["sleeves"], `${path}.sleeves`, ["none", "long"]),
        feet: cut["feet"] === undefined ? "sandal" : asEnum(cut["feet"], `${path}.feet`, ["sandal", "felt", "birch"]),
        hair: cut["hair"] === undefined ? "dark" : asEnum(cut["hair"], `${path}.hair`, ["dark", "grey"]),
      };
    }),
    gaits: record(doc["gaits"], `${PATH}.gaits`, FIGURE_GAITS, gaitOf),
    kinds: Object.fromEntries(Object.keys(kinds).map((id) => [asId(id, `${PATH}.kinds`), kindOf(kinds[id], `${PATH}.kinds.${id}`)])),
    townsfolk: {
      cuts: listOf(folk["cuts"], `${PATH}.townsfolk.cuts`, (entry, path) => asEnum(entry, path, FIGURE_CUTS)),
      tunics: listOf(folk["tunics"], `${PATH}.townsfolk.tunics`, (entry, path) => listOf(entry, path, asId)),
      cloths: listOf(folk["cloths"], `${PATH}.townsfolk.cloths`, asId),
      waterCloth: asId(folk["waterCloth"], `${PATH}.townsfolk.waterCloth`),
      old: { cuts: listOf(old["cuts"], `${PATH}.townsfolk.old.cuts`, (entry, path) => asEnum(entry, path, FIGURE_CUTS)), tall: asInt(old["tall"], `${PATH}.townsfolk.old.tall`, 60, 110) / 100 },
    },
  };
}

/** Raw document of the shipped data; tests copy and alter it. */
export const rawFigures: unknown = raw;

export function loadFigures(): FiguresDef {
  return compileFigures(raw);
}
