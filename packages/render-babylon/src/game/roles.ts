// What people look like (pure): the role table of the walkers and the errands and standing of
// the townspeople. Roles and their cues are those of the PRD's walker tables and the style
// guide's section 4: a headwear colour, a carried thing with an outline of its own, a tunic.
// Presentation only; no rule reads this.
//
// Every carried or worn thing is a kit model of its own (`assets/recipes/props/`), drawn as
// thin instances and placed beside the figure. Places are in figure heights, in the figure's
// frame: x to its right, y up, z forward.

import type { SlotName } from "@rc/asset-kit";

import type { Pose } from "./figure.js";
import { CARRY_BASKET_EMPTY, CARRY_BASKET_FOOD, CARRY_HOE, CARRY_HOE_WORK, CARRY_JAR_DRY, CARRY_JAR_FULL, CARRY_SHEAF, STREET_DOINGS } from "./streetLife.js";

export const PEOPLE_PROPS = {
  headcloth: "props/wear_headcloth",
  reedHat: "props/wear_reed_hat",
  staff: "props/carry_fire_staff",
  bucket: "props/carry_bucket",
  tray: "props/carry_tray",
  sack: "props/carry_sack",
  basketEmpty: "props/carry_basket_empty",
  basketFood: "props/carry_basket_food",
  jarFull: "props/carry_jar_full",
  jarDry: "props/carry_jar_dry",
  hoe: "props/carry_hoe",
  hoeWork: "props/work_hoe",
  sheaf: "props/carry_sheaf",
  bundleArrive: "props/carry_bundle_arrive",
  bundleLeave: "props/carry_bundle_leave",
  sledgeEmpty: "props/pull_sledge_empty",
  sledgeGrain: "props/pull_sledge_grain",
  sledgeJars: "props/pull_sledge_jars",
} as const;
export type PropName = keyof typeof PEOPLE_PROPS;
export const PROP_NAMES = Object.keys(PEOPLE_PROPS) as PropName[];

export interface CarriedProp {
  readonly prop: PropName;
  readonly at: readonly [number, number, number];
}

export interface PersonLook {
  readonly tunic: SlotName;
  readonly hat: "headcloth" | "reedHat" | null;
  /** Colour of the headcloth. */
  readonly cloth: SlotName;
  readonly pose: Pose;
  readonly carries: readonly CarriedProp[];
  /** Drawn over the ground behind the person, on its own height. */
  readonly pulls: PropName | null;
  readonly child?: boolean;
}

/** Where each thing is held, by the pose that holds it. */
const HOLD = {
  tray: { prop: "tray", at: [0, 0.58, 0.44] },
  staff: { prop: "staff", at: [0.21, 0, 0.27] },
  bucket: { prop: "bucket", at: [-0.27, 0.2, 0.02] },
  basketOnHead: { prop: "basketEmpty", at: [0, 1.04, 0] },
  sack: { prop: "sack", at: [0.13, 0.52, -0.3] },
  hoe: { prop: "hoe", at: [0.21, 0.59, 0.28] },
  hoeWork: { prop: "hoeWork", at: [0, 0, 0.74] },
  bundleArrive: { prop: "bundleArrive", at: [0.21, 0.59, 0.28] },
  bundleLeave: { prop: "bundleLeave", at: [0.21, 0.59, 0.28] },
  jarOnHead: { prop: "jarFull", at: [0, 1.04, 0] },
  jarInArms: { prop: "jarDry", at: [0, 0.46, 0.34] },
  basketInArms: { prop: "basketEmpty", at: [0, 0.52, 0.38] },
  foodInArms: { prop: "basketFood", at: [0, 0.52, 0.4] },
  sheafInArms: { prop: "sheaf", at: [0, 0.4, 0.34] },
} as const satisfies Record<string, CarriedProp>;

/** How far behind the person the middle of the sledge is, in figure heights: the rope's end meets the hands. */
export const SLEDGE_BEHIND = 1.2;

const look = (tunic: SlotName, hat: PersonLook["hat"], cloth: SlotName, pose: Pose, carries: readonly CarriedProp[] = [], pulls: PropName | null = null): PersonLook => ({ tunic, hat, cloth, pose, carries, pulls });

/** What a walker of the rules visibly has with it when it carries no counted goods: the end of a text key, "street.thing.<name>". */
export const WALKER_THINGS = ["fireStaff", "tray", "sledge", "emptySledge", "sack", "emptyBasket", "belongings", "hoe"] as const;
export type WalkerThing = (typeof WALKER_THINGS)[number];

export interface RoleLook {
  /** The words for what the figure holds, with a load and without one: kept beside the props, so that they change together. */
  readonly thing: { readonly loaded: WalkerThing; readonly empty: WalkerThing } | null;
  /** With a load, and without one. */
  readonly loaded: PersonLook;
  readonly empty: PersonLook;
  /** A family: who walks with the first person, and where (right, behind) in figure heights. */
  readonly with?: readonly { readonly look: PersonLook; readonly right: number; readonly behind: number }[];
}

const WARDEN = look("lime_wash", "headcloth", "accent_madder", "staff", [HOLD.staff, HOLD.bucket]);
const VENDOR = look("linen_undyed", "headcloth", "accent_saffron", "front", [HOLD.tray]);
const FIELD_HAND = look("palm_green", "reedHat", "reed_dry", "shoulder", [HOLD.hoe]);

function same(thing: WalkerThing): { readonly loaded: WalkerThing; readonly empty: WalkerThing } {
  return { loaded: thing, empty: thing };
}

export const ROLE_LOOKS: Readonly<Record<string, RoleLook>> = {
  warden: { thing: same("fireStaff"), loaded: WARDEN, empty: WARDEN },
  vendor: { thing: same("tray"), loaded: VENDOR, empty: VENDOR },
  carter: {
    thing: { loaded: "sledge", empty: "emptySledge" },
    loaded: look("wood_warm", "headcloth", "linen_undyed", "pull", [], "sledgeJars"),
    empty: look("wood_warm", "headcloth", "linen_undyed", "pull", [], "sledgeEmpty"),
  },
  buyer: {
    thing: { loaded: "sack", empty: "emptyBasket" },
    loaded: look("accent_copper_green", "headcloth", "accent_copper_green", "shoulder", [HOLD.sack]),
    empty: look("accent_copper_green", "headcloth", "accent_copper_green", "head", [HOLD.basketOnHead]),
  },
  migrant_family: family("linen_undyed", "blossom_pink", "bundleArrive", "jarOnHead"),
  leaving_family: family("chalkstone_shade", "granite_dark", "bundleLeave", null),
  field_hand: { thing: same("hoe"), loaded: FIELD_HAND, empty: FIELD_HAND },
};

function family(tunic: SlotName, cloth: SlotName, bundle: "bundleArrive" | "bundleLeave", second: "jarOnHead" | null): RoleLook {
  const first = look(tunic, "headcloth", cloth, "shoulder", [HOLD[bundle]]);
  return {
    thing: same("belongings"),
    loaded: first,
    empty: first,
    // The child of arriving people runs ahead, that of leaving people walks at the side.
    with: [
      { look: second === null ? look(tunic, "headcloth", cloth, "free") : look(tunic, "headcloth", cloth, "head", [HOLD[second]]), right: -0.5, behind: 0.25 },
      { look: { ...look(tunic, "headcloth", cloth, "free"), child: true }, right: second === null ? 0.5 : -0.2, behind: second === null ? 0.4 : -0.6 },
    ],
  };
}

/** A kind the table does not know: plain clothes and no prop, so that new content shows up and visibly lacks its look. */
export const PLAIN_ROLE: RoleLook = { thing: null, loaded: look("chalkstone_shade", null, "accent_white", "free"), empty: look("chalkstone_shade", null, "accent_white", "free") };

/** What a walker of a kind visibly has with it, or null for a kind that is drawn with empty hands. */
export function walkerThing(kindId: string, loaded: boolean): WalkerThing | null {
  const thing = ROLE_LOOKS[kindId]?.thing ?? null;
  return thing === null ? null : loaded ? thing.loaded : thing.empty;
}

/** The good a sledge shows as sheaves; everything else travels in jars. */
export const SHEAF_GOODS: readonly string[] = ["barley"];
export const CARTER_WITH_GRAIN = look("wood_warm", "headcloth", "linen_undyed", "pull", [], "sledgeGrain");

/** A child's height as a share of an adult's. */
export const CHILD_SHARE = 0.66;

export interface ErrandLook {
  readonly walking: Pose;
  readonly standing: Pose;
  readonly carries: readonly CarriedProp[];
}
const FREE: ErrandLook = { walking: "free", standing: "free", carries: [] };
const TALK: ErrandLook = { walking: "free", standing: "talk", carries: [] };
const CARRIED: Readonly<Record<number, ErrandLook>> = {
  [CARRY_JAR_DRY]: { walking: "front", standing: "front", carries: [HOLD.jarInArms] },
  [CARRY_JAR_FULL]: { walking: "head", standing: "head", carries: [HOLD.jarOnHead] },
  [CARRY_BASKET_EMPTY]: { walking: "front", standing: "front", carries: [HOLD.basketInArms] },
  [CARRY_BASKET_FOOD]: { walking: "front", standing: "front", carries: [HOLD.foodInArms] },
  [CARRY_HOE]: { walking: "shoulder", standing: "shoulder", carries: [HOLD.hoe] },
  [CARRY_HOE_WORK]: { walking: "shoulder", standing: "work", carries: [HOLD.hoeWork] },
  [CARRY_SHEAF]: { walking: "front", standing: "front", carries: [HOLD.sheafInArms] },
};
const TALKING = new Set<number>([STREET_DOINGS.indexOf("talk"), STREET_DOINGS.indexOf("visit"), STREET_DOINGS.indexOf("fire")]);

export function errandLook(carry: number, doing: number): ErrandLook {
  return CARRIED[carry] ?? (TALKING.has(doing) ? TALK : FREE);
}

/**
 * Standing by clothes: the tunics of each house tier, from undyed reed and earth tones in the
 * shelters to bright linen in the best houses. No accent colour: those belong to the services.
 */
export const TIER_TUNICS: readonly (readonly SlotName[])[] = [
  ["soil_dry", "reed_dark", "mud_brick_mid"],
  ["reed_dry", "terracotta", "linen_undyed"],
  ["linen_undyed", "reed_green", "terracotta"],
  ["lime_wash", "river_clear", "granite_pink"],
];
export const TIER_CLOTHS: readonly SlotName[] = ["linen_undyed", "linen_undyed", "lime_wash", "accent_white"];
