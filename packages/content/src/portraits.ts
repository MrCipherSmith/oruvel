// The portraits of people in the Almanac (data/portraits.json): who stands in each picture, how,
// and from where it is seen. `pnpm assets` draws them (tools/portraits)
// from the people of the map. For pictures only: no rule and no part of the running game reads it.

import raw from "../data/portraits.json";
import { FIGURE_CARRIES, FIGURE_CUTS, FIGURE_HATS, type FigureCarry, type FigureCut, type FigureHat } from "./figures";
import { asArray, asEnum, asId, asInt, asObject, ContentError, rejectUnknownKeys, requireNote } from "./schema/validate";

export const PORTRAIT_POSES = ["walk", "stand", "work", "talk"] as const;
export type PortraitPose = (typeof PORTRAIT_POSES)[number];

/** Who is no person in the portraits. */
export const PACK_DONKEY = "pack_donkey";

/** One person of a portrait. The words are those of the table of figures. */
export interface PortraitPerson {
  /** A walker kind, "townsperson", "child", or "pack_donkey": the animal of pack-animals.json. */
  readonly kind: string;
  /** Of a family: which of its people. Of a donkey: which of the file's. */
  readonly member?: number;
  /** Of a carter: the id of the good on the cart. */
  readonly good?: string;
  readonly pose: PortraitPose;
  /** Where in the loop of the pose, 0 up to 1. */
  readonly phase: number;
  /** What a townsperson carries and wears; a walker kind has its own. */
  readonly carry?: FigureCarry;
  readonly cut?: FigureCut;
  readonly cloth?: string;
  readonly accent?: string;
  readonly hat?: FigureHat;
  readonly hatCloth?: string;
  /** Degrees the person is turned to their own right, and where they stand: heights of an adult to the right of the middle, and ahead of it. */
  readonly turn: number;
  readonly right: number;
  readonly ahead: number;
}

export interface PortraitDef {
  /** Where the eye stands: degrees from straight ahead towards the people's right, and above the ground. */
  readonly turn: number;
  readonly lift: number;
  /** Heights of an adult from which up the picture is framed, 0 for a whole figure: a face for a small place. What lies lower is cut by the picture's edge. */
  readonly bust: number;
  readonly people: readonly PortraitPerson[];
}

export interface PortraitsDef {
  /** Side of the pictures in pixels. */
  readonly side: number;
  /** Clear margin round the people, as a share of the side. */
  readonly margin: number;
  readonly light: {
    /** Where the sun stands: degrees to the right of the eye, and above the ground. */
    readonly sunTurn: number;
    readonly sunLift: number;
    /** The sun and the sky as multiples of the style guide's. */
    readonly sun: number;
    readonly sky: number;
    /** From how many sides the sky is asked for. */
    readonly skyRays: number;
    /** How dark the shadow on the ground is, 0 to 1, and its palette slot. */
    readonly shadow: number;
    readonly shadowSlot: string;
  };
  readonly portraits: Readonly<Record<string, PortraitDef>>;
}

const PATH = "portraits";

function personOf(value: unknown, path: string): PortraitPerson {
  const doc = asObject(value, path);
  rejectUnknownKeys(doc, path, ["kind", "member", "good", "pose", "phase", "carry", "cut", "cloth", "accent", "hat", "hatCloth", "turn", "right", "ahead"]);
  const int = (key: string, low: number, high: number): number => (doc[key] === undefined ? 0 : asInt(doc[key], `${path}.${key}`, low, high));
  const kind = asId(doc["kind"], `${path}.kind`);
  const dressed = ["carry", "cut", "cloth", "accent", "hat", "hatCloth"].some((key) => doc[key] !== undefined);
  // A walker is dressed and loaded by the table of figures alone, or a portrait could differ from the map.
  if (kind === PACK_DONKEY && doc["pose"] !== "walk" && doc["pose"] !== "stand") throw new ContentError(path, "a donkey walks or stands");
  if (dressed && kind !== "townsperson" && kind !== "child") throw new ContentError(path, "only a townsperson or a child is dressed here");
  return {
    kind,
    pose: asEnum(doc["pose"], `${path}.pose`, PORTRAIT_POSES),
    phase: int("phase", 0, 999) / 1000,
    turn: int("turn", -180, 180),
    right: int("right", -200, 200) / 100,
    ahead: int("ahead", -200, 200) / 100,
    ...(doc["member"] === undefined ? {} : { member: asInt(doc["member"], `${path}.member`, 0, 9) }),
    ...(doc["good"] === undefined ? {} : { good: asId(doc["good"], `${path}.good`) }),
    ...(doc["carry"] === undefined ? {} : { carry: asEnum(doc["carry"], `${path}.carry`, FIGURE_CARRIES) }),
    ...(doc["cut"] === undefined ? {} : { cut: asEnum(doc["cut"], `${path}.cut`, FIGURE_CUTS) }),
    ...(doc["cloth"] === undefined ? {} : { cloth: asId(doc["cloth"], `${path}.cloth`) }),
    ...(doc["accent"] === undefined ? {} : { accent: asId(doc["accent"], `${path}.accent`) }),
    ...(doc["hat"] === undefined ? {} : { hat: asEnum(doc["hat"], `${path}.hat`, FIGURE_HATS) }),
    ...(doc["hatCloth"] === undefined ? {} : { hatCloth: asId(doc["hatCloth"], `${path}.hatCloth`) }),
  };
}

export function compilePortraits(value: unknown): PortraitsDef {
  const doc = asObject(value, PATH);
  requireNote(doc, PATH);
  rejectUnknownKeys(doc, PATH, ["_note", "side", "margin", "light", "portraits"]);
  const light = asObject(doc["light"], `${PATH}.light`);
  rejectUnknownKeys(light, `${PATH}.light`, ["sunTurn", "sunLift", "sun", "sky", "skyRays", "shadow", "shadowSlot"]);
  const lit = (key: string, low: number, high: number): number => asInt(light[key], `${PATH}.light.${key}`, low, high);
  const portraits = asObject(doc["portraits"], `${PATH}.portraits`);
  return {
    side: asInt(doc["side"], `${PATH}.side`, 64, 512),
    margin: asInt(doc["margin"], `${PATH}.margin`, 1, 30) / 100,
    light: {
      sunTurn: lit("sunTurn", -180, 180), sunLift: lit("sunLift", 5, 85), sun: lit("sun", 0, 400) / 100, sky: lit("sky", 0, 400) / 100,
      skyRays: lit("skyRays", 1, 200), shadow: lit("shadow", 0, 100) / 100, shadowSlot: asId(light["shadowSlot"], `${PATH}.light.shadowSlot`),
    },
    portraits: Object.fromEntries(Object.keys(portraits).map((id) => {
      const path = `${PATH}.portraits.${id}`;
      const portrait = asObject(portraits[id], path);
      rejectUnknownKeys(portrait, path, ["turn", "lift", "bust", "people"]);
      return [asId(id, `${PATH}.portraits`), {
        turn: asInt(portrait["turn"], `${path}.turn`, -180, 180),
        lift: asInt(portrait["lift"], `${path}.lift`, 1, 80),
        bust: portrait["bust"] === undefined ? 0 : asInt(portrait["bust"], `${path}.bust`, 1, 90) / 100,
        people: asArray(portrait["people"], `${path}.people`, 1).map((person, i) => personOf(person, `${path}.people[${String(i)}]`)),
      }];
    })),
  };
}

/** Raw document of the shipped data; tests copy and alter it. */
export const rawPortraits: unknown = raw;

export function loadPortraits(): PortraitsDef {
  return compilePortraits(raw);
}
