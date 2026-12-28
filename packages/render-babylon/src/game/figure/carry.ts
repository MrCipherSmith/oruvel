// What people carry and wear, and how it is held (pure). Who carries what is content
// (`data/figures.json`); this file says for each of those words which models it takes, which
// way of carrying the arms take up for it, and on which bone each model sits.
//
// Every carried or worn thing is drawn as instances of its own mesh (REN-X7): no bone is
// attached to anything. Its place is worked out from the rows of the pose table, so a
// staff goes with the hand and a cloth turns with the head. What hangs, swings.
//
// Places are in body heights, in the frame of the standing figure: x to its right, y up, z ahead.

import { STYLE } from "@rc/asset-kit";
import type { FigureCarry, FigureHat, FigureMeasures } from "@rc/content";

import { buildSoup } from "../../spike/primitives.js";
import type { SourceGeometry } from "../instanceSet.js";
import type { GameKit } from "../kit.js";
import { slotHex } from "../look.js";
import { CHEST, FOREARM_L, FOREARM_R, HEAD, HIPS } from "./body.js";
import { IN_ARMS, ON_SHOULDER, SEAT, TRAY, YOKE, type Style } from "./gait.js";
import { barkCup, barkHat, groundCloth, handLamp, sproutInHand } from "./guestThings.js";
import { clayPail, cordFrame, greatJar, healersBowl, herbBasket, longYoke, ON_BACK, shoulderLadder } from "./tradeThings.js";
import { blockSledge, handDrum, knotBoard, offeringBowl, shoulderLevers, storyStaff } from "./worksThings.js";
import { basketLid, headwear, lowSeat, ringStaff, roundCap, walkingStick } from "./wear.js";

/** The kit models people use, for the loader. */
export const PEOPLE_PROPS = {
  reedHat: "props/wear_reed_hat",
  staff: "props/carry_fire_staff",
  bucket: "props/carry_bucket",
  tray: "props/carry_tray",
  basketEmpty: "props/carry_basket_empty",
  basketFood: "props/carry_basket_food",
  jarFull: "props/carry_jar_full",
  jarDry: "props/carry_jar_dry",
  hoe: "props/carry_hoe",
  hoeWork: "props/work_hoe",
  sheaf: "props/carry_sheaf",
  sickle: "props/carry_sickle",
  bundleArrive: "props/carry_bundle_arrive",
  bundleLeave: "props/carry_bundle_leave",
  cartEmpty: "props/push_cart_empty",
  cartGrain: "props/push_cart_grain",
  cartJars: "props/push_cart_jars",
  cartClay: "props/push_cart_clay",
  cartReeds: "props/push_cart_reeds",
  cartBaskets: "props/push_cart_baskets",
} as const;

/** Made here, by code or out of kit models. */
const OWN_PROPS = ["yoke", "hungJarFull", "hungJarDry", "basketCovered", "handful", "armful", "wrap", "veil", "band", "roundCap", "ringStaff", "barkHat", "hornLamp", "sprout", "barkCup", "quiltMat", "barkMat", "feltMat", "longYoke", "greatJar", "herbBasket", "healersBowl", "ladder", "clayPail", "cordFrame", "stick", "seat", "handDrum", "knotBoard", "offeringBowl", "blockSledge", "shoulderLevers", "storyStaff"] as const;
export type PropName = keyof typeof PEOPLE_PROPS | (typeof OWN_PROPS)[number];
export const PROP_NAMES: readonly PropName[] = [...(Object.keys(PEOPLE_PROPS) as (keyof typeof PEOPLE_PROPS)[]), ...OWN_PROPS];

/**
 * How a thing follows its bone. "rigid": it turns with the bone. "upright": it goes with the
 * point but stays upright. "ground": it stands on the ground under the point. "hang": it hangs
 * from the point, swings, and comes to rest on the ground when the point is low enough.
 * "tool": the hoe or the sickle at work, whose place and angle are part of the clip.
 */
export type Attach = "rigid" | "upright" | "ground" | "hang" | "tool";

export interface Held {
  readonly prop: PropName;
  readonly bone: number;
  /** The point of the rest pose that holds the thing. */
  readonly at: readonly [number, number, number];
  readonly attach: Attach;
  /** "upright": how far under the point the thing's own origin is. "hang": the length from the point to the thing's foot. */
  readonly drop: number;
  /** "hang": which of `swingsOf` it follows. */
  readonly swing: number;
}

const held = (prop: PropName, bone: number, at: readonly [number, number, number], attach: Attach, drop = 0, swing = 0): Held => ({ prop, bone, at, attach, drop, swing });

/** Half the length of the pole, and how far under it the foot of a jar hangs. */
const YOKE_HALF = 0.4;
const JAR_DROP = 0.5;
const BUCKET_DROP = 0.2;
/** The same of the water carrier, whose pole is longer and whose jars are greater; and the pail of the mender. */
const LONG_YOKE_HALF = 0.47;
const GREAT_JAR_DROP = 0.53;
const PAIL_DROP = 0.21;
/** A handful of cut stalks: its size as a share of a sheaf, and how high it is held. */
const HANDFUL = 0.5;
const HANDFUL_GRIP = 0.15;
/** What somebody who bends takes up from the ground: a sheaf low enough to leave the head free. */
const ARMFUL = 0.75;
const ARMFUL_GRIP = 0.32;
/** The point of a hand in the rest pose, a little inside the mitten. `side` is -1 for the left one. */
export const handAt = (m: FigureMeasures, side: number): readonly [number, number, number] => [side * m.shoulderOut, m.hand - 0.005, 0.012];
const YOKE_L: readonly [number, number, number] = [-YOKE_HALF + 0.02, YOKE.y, YOKE.z];
const YOKE_R: readonly [number, number, number] = [YOKE_HALF - 0.02, YOKE.y, YOKE.z];

/** The points things hang from and the length of each pendulum. Hung jars swing wider than a real load would: it has to be seen at 30 pixels. */
export const swingsOf = (m: FigureMeasures): readonly { readonly bone: number; readonly at: readonly [number, number, number]; readonly length: number; readonly gain: number }[] => [
  { bone: CHEST, at: YOKE_L, length: 0.4, gain: 1.8 },
  { bone: CHEST, at: YOKE_R, length: 0.4, gain: 1.8 },
  // A bucket in a swinging hand answers strongly by itself.
  { bone: FOREARM_L, at: handAt(m, -1), length: 0.16, gain: 0.45 },
  { bone: FOREARM_R, at: handAt(m, 1), length: 0.2, gain: 0.5 },
];

/** Swings per row of the clip table. */
export const SWING_COUNT = 4;

/** The length of the lamp of the Ilmeshta from the hand down to its foot. */
const LAMP_DROP = 0.24;
/** The cloth guests lay on the ground where they wait: under the first one and the one to the left. */
const MAT_AT: readonly [number, number, number] = [-0.24, 0, 0.02];
/** How high over its foot a staff is held. */
const STAFF_GRIP = 0.51;
/** The same of the stick of somebody old. */
const STICK_GRIP = 0.49;

/** What is worn on the head; the cloths are modelled in place. */
export const HATS: Readonly<Record<Exclude<FigureHat, "none">, Held>> = {
  wrap: held("wrap", HEAD, [0, 0, 0], "rigid"),
  veil: held("veil", HEAD, [0, 0, 0], "rigid"),
  band: held("band", HEAD, [0, 0, 0], "rigid"),
  roundCap: held("roundCap", HEAD, [0, 0, 0], "rigid"),
  reedHat: held("reedHat", HEAD, [0, 0.945, 0], "rigid"),
  barkHat: held("barkHat", HEAD, [0, 0, 0], "rigid"),
};

/** Headwear in colours of its own; the cloths take the wearer's. */
export const hasOwnColour = (hat: Held | null): boolean => hat === HATS.reedHat || hat === HATS.roundCap || hat === HATS.barkHat;

/** What a person does while they stand. */
export type StandClip = "stand" | "watch" | "serve" | "setDown" | "hoe" | "dip" | "reap" | "greetLamp" | "greetSeed" | "tend" | "offer" | "taste" | "sit";

export interface CarryLook {
  readonly style: Style;
  readonly walking: readonly Held[];
  readonly standing: readonly Held[];
  readonly stand: StandClip;
  /** Drawn on the ground before the person. */
  readonly pushes: PropName | null;
}

const carry = (style: Style, walking: readonly Held[], stand: StandClip = "stand", standing = walking, pushes: PropName | null = null): CarryLook => ({ style, walking, standing, stand, pushes });
const onHead = (prop: PropName): CarryLook => carry("head", [held(prop, HEAD, [0, 1.075, 0], "upright")]);
const inArms = (prop: PropName, y: number = IN_ARMS.y): CarryLook => carry("arms", [held(prop, CHEST, [0, y, IN_ARMS.z], "upright")]);
const overShoulder = (prop: PropName): Held => held(prop, CHEST, [ON_SHOULDER.x, ON_SHOULDER.y, ON_SHOULDER.z], "rigid");
const yoke = (jar: PropName): CarryLook => carry("yoke", [held("yoke", CHEST, [0, YOKE.y, YOKE.z], "rigid"), held(jar, CHEST, YOKE_L, "hang", JAR_DROP, 0), held(jar, CHEST, YOKE_R, "hang", JAR_DROP, 1)], "setDown");

/** Fast on the back, by two straps. */
const onBack = (prop: PropName): Held => held(prop, CHEST, [0, ON_BACK.y, ON_BACK.z], "rigid");
const greatJars = [-1, 1].map((side) => held("greatJar", CHEST, [side * (LONG_YOKE_HALF - 0.02), YOKE.y, YOKE.z], "hang", GREAT_JAR_DROP, side < 0 ? 0 : 1));

/** What lies on the ground under those who wait: the place's, not a person's. */
export const GROUND_CLOTHS: readonly PropName[] = ["quiltMat", "barkMat", "feltMat"];
const mat = (prop: PropName, at = MAT_AT): Held => held(prop, CHEST, at, "ground", 1);
/** The sledge of a crew goes behind it, over the ground. */
const SLEDGE_AT: readonly [number, number, number] = [0, 0, -0.85];
const LAMP = (m: FigureMeasures): Held => held("hornLamp", FOREARM_R, handAt(m, 1), "hang", LAMP_DROP, 3);
const CUP_AT_BELT = held("barkCup", HIPS, [0.135, 0.4, 0.115], "rigid");

/** How an adult of these measures carries each thing. */
export const carryLooks = (m: FigureMeasures): Readonly<Record<FigureCarry, CarryLook>> => ({
  none: carry("free", []),
  staff: carry(
    "staff",
    [held("staff", FOREARM_R, handAt(m, 1), "upright", 0.51), held("bucket", FOREARM_L, handAt(m, -1), "hang", BUCKET_DROP, 2)],
    "watch",
    // At the watch the staff and the bucket stand on the ground.
    [held("staff", FOREARM_R, handAt(m, 1), "ground"), held("bucket", FOREARM_L, [-0.3, 0, 0.1], "ground", 1)],
  ),
  tray: carry("tray", [held("tray", CHEST, [0, TRAY.y, TRAY.z], "upright")], "serve"),
  cartEmpty: carry("push", [], "stand", [], "cartEmpty"),
  cartGrain: carry("push", [], "stand", [], "cartGrain"),
  cartJars: carry("push", [], "stand", [], "cartJars"),
  cartClay: carry("push", [], "stand", [], "cartClay"),
  cartReeds: carry("push", [], "stand", [], "cartReeds"),
  cartBaskets: carry("push", [], "stand", [], "cartBaskets"),
  basketOnHead: onHead("basketEmpty"),
  coveredBasketOnHead: onHead("basketCovered"),
  jarOnHead: onHead("jarFull"),
  hoe: carry("shoulder", [overShoulder("hoe")]),
  hoeWork: carry("shoulder", [overShoulder("hoe")], "hoe", [held("hoeWork", CHEST, [0, 0, 0], "tool")]),
  bundleArrive: carry("shoulder", [overShoulder("bundleArrive")]),
  bundleLeave: carry("shoulder", [overShoulder("bundleLeave")]),
  jarInArms: inArms("jarDry"),
  jarDip: { ...inArms("jarDry"), stand: "dip" },
  basketInArms: inArms("basketEmpty", IN_ARMS.y + 0.03),
  foodInArms: inArms("basketFood", IN_ARMS.y + 0.03),
  sheafInArms: inArms("sheaf", IN_ARMS.y - 0.04),
  // Sheaves are taken up from the ground and stood up again.
  sheafWork: carry("arms", [held("armful", CHEST, [0, IN_ARMS.y + 0.12, IN_ARMS.z + 0.04], "upright", ARMFUL_GRIP)], "dip"),
  sickle: carry("free", [held("sickle", FOREARM_R, handAt(m, 1), "rigid")]),
  sickleWork: carry("free", [held("sickle", FOREARM_R, handAt(m, 1), "rigid")], "reap", [held("sickle", CHEST, [0, 0, 0], "tool"), held("handful", FOREARM_L, handAt(m, -1), "upright", HANDFUL_GRIP)]),
  yokeDry: yoke("hungJarDry"),
  yokeFull: yoke("hungJarFull"),
  // The guests from far lands (docs/design/far-guests.md). What they do while they stand is their waiting and their greeting in one loop.
  hornLamp: carry("lamp", [LAMP(m)], "greetLamp"),
  hornLampFirst: carry("lamp", [LAMP(m)], "greetLamp", [LAMP(m), mat("quiltMat")]),
  // The cart itself goes in the file behind (`guestBeasts.ts`): one draws it by the bar, the other steers it from behind.
  pullCart: carry("pull", [], "greetSeed", [held("sprout", FOREARM_R, handAt(m, 1), "upright", -0.05), mat("barkMat", [0, 0, 0.1])]),
  steerCart: carry("push", [], "tend"),
  barkCup: carry("free", [CUP_AT_BELT], "offer", [held("barkCup", FOREARM_R, handAt(m, 1), "upright", 0.02), mat("feltMat")]),
  barkCupTaste: carry("free", [CUP_AT_BELT], "taste", [held("barkCup", FOREARM_R, handAt(m, 1), "upright", 0.02)]),
  // Four trades of the second town (`tradeThings.ts`). They walk and stand as others of the town do.
  greatYoke: carry("yoke", [held("longYoke", CHEST, [0, YOKE.y, YOKE.z], "rigid"), ...greatJars], "setDown"),
  herbBasket: carry("free", [onBack("herbBasket")], "offer", [onBack("herbBasket"), held("healersBowl", FOREARM_R, handAt(m, 1), "upright", -0.01)]),
  ladder: carry("shoulder", [overShoulder("ladder"), held("clayPail", FOREARM_L, handAt(m, -1), "hang", PAIL_DROP, 2)]),
  cordFrame: carry("free", [onBack("cordFrame")]),
  // The people of the third town (`worksThings.ts`).
  drum: inArms("handDrum", IN_ARMS.y + 0.06),
  knotBoard: inArms("knotBoard", IN_ARMS.y + 0.08),
  offering: carry("head", [held("offeringBowl", HEAD, [0, 1.02, 0], "upright")]),
  sledge: carry("pull", [held("blockSledge", CHEST, SLEDGE_AT, "ground", 1)]),
  levers: carry("shoulder", [overShoulder("shoulderLevers")]),
  // The teller of the fifth town: held as the drover holds his staff.
  storyStaff: carry("staff", [held("storyStaff", FOREARM_R, handAt(m, 1), "upright", STAFF_GRIP)]),
  // The drover's: it walks with the right hand as the warden's pole does.
  ringStaff: carry("staff", [held("ringStaff", FOREARM_R, handAt(m, 1), "upright", STAFF_GRIP)]),
  // Somebody old. Sitting, the stick stands on the ground and the seat is under them.
  stick: carry("staff", [held("stick", FOREARM_R, handAt(m, 1), "upright", STICK_GRIP)]),
  stickSit: carry("staff", [held("stick", FOREARM_R, handAt(m, 1), "upright", STICK_GRIP)], "sit", [held("stick", FOREARM_R, handAt(m, 1), "ground"), held("seat", HIPS, [0, 0, SEAT.z], "ground", 1)]),
});

/** The top of the seat: under the hips by the thickness of a thigh. */
const SEAT_TOP = SEAT.y - 0.055;

/** The goods a cart shows as themselves, by good id (grain as sacks); everything else travels in jars. */
export const CART_LOADS = { barley: "cartGrain", clay: "cartClay", reeds: "cartReeds", baskets: "cartBaskets" } as const;
export const cartLoadOf = (good: string): (typeof CART_LOADS)[keyof typeof CART_LOADS] | null =>
  Object.hasOwn(CART_LOADS, good) ? CART_LOADS[good as keyof typeof CART_LOADS] : null;

/** How far ahead of the person the middle of the cart's bed is, in body heights: the handles end in the hands. */
export const CART_AHEAD = 0.84;

// ------------------------------------------------------------------ models

/** Kit models are made for a figure of `walkerHeight` and face the south; the figure is 1 tall and faces the north. */
function forFigure(source: SourceGeometry, scale: number, dy: number): SourceGeometry {
  const by = scale / STYLE.walkerHeight;
  const positions = new Float32Array(source.positions.length);
  const normals = new Float32Array(source.normals);
  for (let i = 0; i < positions.length; i += 3) {
    positions[i] = -(source.positions[i] ?? 0) * by;
    positions[i + 1] = (source.positions[i + 1] ?? 0) * by + dy;
    positions[i + 2] = -(source.positions[i + 2] ?? 0) * by;
    normals[i] = -(source.normals[i] ?? 0);
    normals[i + 2] = -(source.normals[i + 2] ?? 0);
  }
  return { ...source, positions, normals };
}

export function mergeGeometry(parts: readonly SourceGeometry[]): SourceGeometry {
  const vertices = parts.reduce((sum, part) => sum + part.positions.length / 3, 0);
  const positions = new Float32Array(vertices * 3);
  const normals = new Float32Array(vertices * 3);
  const colors = new Float32Array(vertices * 4);
  const indices = new Uint32Array(parts.reduce((sum, part) => sum + part.indices.length, 0));
  let v = 0;
  let i = 0;
  for (const part of parts) {
    positions.set(part.positions, v * 3);
    normals.set(part.normals, v * 3);
    colors.set(part.colors, v * 4);
    for (let k = 0; k < part.indices.length; k++) indices[i + k] = (part.indices[k] ?? 0) + v;
    v += part.positions.length / 3;
    i += part.indices.length;
  }
  return { positions, normals, colors, indices, triangles: indices.length / 3 };
}

const block = (center: [number, number, number], size: [number, number, number], slot: "wood_dark" | "reed_dark" | "blossom_pink" | "crop_gold"): SourceGeometry =>
  buildSoup([{ shape: "box", center, size, color: slotHex(slot) }], true);

/** The model of a thing for an adult one unit tall that faces +z, of the measures `m`. Headwear, the pole and the cords are made here; the rest is the kit's. */
export function propGeometry(kit: GameKit, name: PropName, m: FigureMeasures): SourceGeometry {
  const fromKit = (prop: keyof typeof PEOPLE_PROPS, scale = 1, dy = 0): SourceGeometry => {
    const model = kit.models.get(PEOPLE_PROPS[prop]);
    return model === undefined ? block([0, dy + 0.05, 0], [0.1, 0.1, 0.1], "blossom_pink") : forFigure(model, scale, dy);
  };
  switch (name) {
    case "wrap":
    case "veil":
    case "band":
      return headwear(name, m);
    case "roundCap":
      return roundCap(m, slotHex("reed_dry"), slotHex("terracotta"));
    case "ringStaff":
      return ringStaff({ wood: slotHex("wood_warm"), ring: slotHex("wood_dark"), cord: slotHex("linen_undyed"), gourd: slotHex("crop_gold") });
    case "stick":
      return walkingStick(slotHex("wood_dark"));
    case "seat":
      return lowSeat(SEAT_TOP, slotHex("reed_dry"), slotHex("reed_dark"));
    case "barkHat":
      return barkHat(m, slotHex("wood_warm"), slotHex("wood_dark"), slotHex("soil_wet"));
    case "hornLamp":
      return handLamp({ frame: slotHex("hair_dark"), horn: slotHex("crop_gold"), light: slotHex("lime_wash"), cord: slotHex("reed_dry") }, LAMP_DROP);
    case "sprout":
      return sproutInHand(slotHex("wood_dark"), slotHex("reed_green"));
    case "barkCup":
      return barkCup(slotHex("lime_wash"), slotHex("soil_wet"), slotHex("river_clear"));
    // The colour of each people's clothes lies on the ground under them.
    case "quiltMat":
      return groundCloth(slotHex("reed_dry"), slotHex("night_teal"), slotHex("river_mid"));
    case "barkMat":
      return groundCloth(slotHex("wood_warm"), slotHex("wood_dark"), slotHex("marsh_olive"));
    case "feltMat":
      return groundCloth(slotHex("lime_wash"), slotHex("felt_grey"), slotHex("chalkstone_shade"));
    case "longYoke":
      return longYoke(LONG_YOKE_HALF, slotHex("wood_dark"), slotHex("reed_dry"));
    case "greatJar":
      return greatJar({ clay: slotHex("lime_wash"), band: slotHex("accent_turquoise"), water: slotHex("river_clear"), cord: slotHex("reed_dark") }, GREAT_JAR_DROP);
    case "herbBasket":
      return herbBasket(m, { reed: slotHex("reed_dry"), rim: slotHex("reed_dark"), strap: slotHex("wood_dark"), leaf: slotHex("palm_green"), young: slotHex("floodplain_green"), bloom: slotHex("lime_wash") });
    case "healersBowl":
      return healersBowl(slotHex("lime_wash"), slotHex("reed_green"));
    case "ladder":
      return shoulderLadder(slotHex("wood_dark"), slotHex("reed_dry"));
    case "clayPail":
      return clayPail({ wood: slotHex("wood_warm"), rim: slotHex("wood_dark"), clay: slotHex("mud_brick_dark") }, PAIL_DROP);
    case "cordFrame":
      return cordFrame(m, { wood: slotHex("wood_dark"), cords: [slotHex("lime_wash")], ring: slotHex("copper_metal"), strap: slotHex("wood_dark") });
    case "handDrum":
      return handDrum({ wood: slotHex("wood_warm"), band: slotHex("accent_indigo"), skin: slotHex("lime_wash") });
    case "knotBoard":
      return knotBoard({ wood: slotHex("wood_dark"), cords: [slotHex("accent_saffron"), slotHex("lime_wash")], knot: slotHex("accent_madder") });
    case "offeringBowl":
      return offeringBowl({ bowl: slotHex("accent_white"), rim: slotHex("gold_leaf"), gift: slotHex("reed_green") });
    case "blockSledge":
      return blockSledge({ runner: slotHex("wood_dark"), block: slotHex("chalkstone_shade"), top: slotHex("chalkstone_pale"), rope: slotHex("reed_dark") });
    case "shoulderLevers":
      return shoulderLevers(slotHex("wood_warm"), slotHex("wood_dark"));
    case "storyStaff":
      return storyStaff({ wood: slotHex("wood_dark"), cords: [slotHex("accent_indigo"), slotHex("accent_saffron"), slotHex("accent_madder"), slotHex("lime_wash")], knot: slotHex("wood_warm") });
    case "basketCovered":
      return mergeGeometry([fromKit("basketEmpty", 1.15), basketLid(0.3, 0.25, slotHex("reed_dry"), slotHex("reed_dark"))]);
    case "handful":
      return fromKit("sheaf", HANDFUL);
    case "armful":
      return fromKit("sheaf", ARMFUL);
    case "bucket":
      // Hung from the hand by a short cord: the origin is the hand.
      return mergeGeometry([fromKit(name, 0.9, -BUCKET_DROP), block([0, -0.02, 0], [0.014, 0.05, 0.014], "reed_dark")]);
    case "yoke":
      return mergeGeometry([
        block([0, 0, 0], [YOKE_HALF * 2, 0.03, 0.036], "wood_dark"),
        block([-YOKE_HALF + 0.02, 0.004, 0], [0.03, 0.042, 0.046], "reed_dark"),
        block([YOKE_HALF - 0.02, 0.004, 0], [0.03, 0.042, 0.046], "reed_dark"),
      ]);
    case "hungJarFull":
    case "hungJarDry": {
      // The origin is the end of the pole; the foot of the jar hangs `JAR_DROP` under it.
      const jar = 0.6;
      const top = -JAR_DROP + (0.2 / STYLE.walkerHeight) * jar;
      return mergeGeometry([fromKit(name === "hungJarFull" ? "jarFull" : "jarDry", jar, -JAR_DROP), block([0, top / 2, 0], [0.012, -top, 0.012], "reed_dark")]);
    }
    default:
      return fromKit(name);
  }
}
