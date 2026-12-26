// The bodies of the people (pure). They are this project's own design, made by code like
// every other model: rings laid one over another and joined into sleeves ("lofts"), so a limb
// tapers, a tunic flares and a joint bends without a gap. The look is the style guide's: chunky,
// toy-like, flat palette colours, a large head. The guide for the proportions, the clothes and the
// outlines are the project's own design sheets, `docs/planning/art/figure-sheets/`; they were
// looked at, and no point of a body is measured, traced or converted from them.
//
// The measures of a build (adult, child), the shape of a body (man, woman, child) and the cut of the
// garment come from the content table `data/figures.json`; every cut is one mesh. Each has a full body and a simple one for the far
// zoom steps, on the same skeleton and the same clips.
//
// Every vertex follows one or two bones. The ring at a joint is shared half and half, which
// is what lets an elbow or a knee bend smoothly.
//
// The figure is 1 unit tall, faces +z, and its left side is at -x.

import type { FigureCutDef, FigureMeasures, FigureShape } from "@rc/content";

import { bent, Builder, mix, only, ring, shared, type Paint, type RingVertex, type SkinnedGeometry, type Weight } from "./builder.js";
import { feltCape, pocketFlaps, quiltCoat, type Garment } from "./guestGarments.js";
import type { Rig } from "./rig.js";

export { bent, Builder, MASK_ACCENT, MASK_CLOTH, MASK_OWN, MASK_SKIN, only, ring, type RingVertex, type SkinnedGeometry } from "./builder.js";

export const HIPS = 0;
export const CHEST = 1;
export const HEAD = 2;
export const UPPER_ARM_L = 3;
export const FOREARM_L = 4;
export const UPPER_ARM_R = 5;
export const FOREARM_R = 6;
export const THIGH_L = 7;
export const SHIN_L = 8;
export const FOOT_L = 9;
export const THIGH_R = 10;
export const SHIN_R = 11;
export const FOOT_R = 12;

/** The skeleton of a build. */
export function rigOf(m: FigureMeasures): Rig {
  const { shoulderOut, legApart } = m;
  return {
    bones: [
      { name: "hips", parent: -1, pivot: [0, m.hip, 0] },
      { name: "chest", parent: HIPS, pivot: [0, m.waist, 0] },
      { name: "head", parent: CHEST, pivot: [0, m.neck, 0] },
      { name: "upper_arm.l", parent: CHEST, pivot: [-shoulderOut, m.shoulder, 0] },
      { name: "forearm.l", parent: UPPER_ARM_L, pivot: [-shoulderOut, m.elbow, 0] },
      { name: "upper_arm.r", parent: CHEST, pivot: [shoulderOut, m.shoulder, 0] },
      { name: "forearm.r", parent: UPPER_ARM_R, pivot: [shoulderOut, m.elbow, 0] },
      { name: "thigh.l", parent: HIPS, pivot: [-legApart, m.hip, 0] },
      { name: "shin.l", parent: THIGH_L, pivot: [-legApart, m.knee, 0] },
      { name: "foot.l", parent: SHIN_L, pivot: [-legApart, m.ankle, 0] },
      { name: "thigh.r", parent: HIPS, pivot: [legApart, m.hip, 0] },
      { name: "shin.r", parent: THIGH_R, pivot: [legApart, m.knee, 0] },
      { name: "foot.r", parent: SHIN_R, pivot: [legApart, m.ankle, 0] },
    ],
  };
}

/** The colours that are the same on everybody, as "#rrggbb" from the palette. */
export interface BodyColors {
  readonly hair: string;
  /** The hair of somebody old. */
  readonly grey: string;
  readonly sandal: string;
  /** The cord round the waist. */
  readonly cord: string;
  /** The chest of a kilt, whose skirt alone takes the person's colour. */
  readonly linen: string;
  /** Boots of thick felt; boots of birch bark, and the strokes on them. */
  readonly felt: string;
  readonly birch: string;
  readonly stroke: string;
  /** What looks out of a pocket. */
  readonly sprout: string;
}

/** A body with its garment. `simple` is the one for the far zoom steps: under a half of the triangles, the same outline. */
export function figureBody(m: FigureMeasures, shape: FigureShape, cut: FigureCutDef, colors: BodyColors, simple: boolean): SkinnedGeometry {
  const b = new Builder();
  const all = (color: Paint | string) => (): string => color;
  /** Joins rings from the top down. */
  const loft = (rings: readonly (readonly RingVertex[])[], colorOf: (band: number, side: number) => string, group: number): void => {
    for (let i = 0; i + 1 < rings.length; i++) b.sleeve(rings[i] ?? [], rings[i + 1] ?? [], (side) => colorOf(i, side), group);
  };
  const thick = m.limb;

  // ---- Legs: thigh, knee, ankle, bare below the hem; then a foot on a sole that can pivot on heel and toe.
  for (const side of [-1, 1]) {
    const thigh = side < 0 ? THIGH_L : THIGH_R;
    const shin = side < 0 ? SHIN_L : SHIN_R;
    const foot = side < 0 ? FOOT_L : FOOT_R;
    const x = side * m.legApart;
    const sides = simple ? 4 : 6;
    const legRing = (y: number, z: number, rx: number, rz: number, weight: Weight): RingVertex[] => ring(sides, x, y, z, rx * thick, rz * thick, weight);
    // Narrow at the top, so that a swinging thigh stays inside the skirt.
    const top = legRing(m.hip - 0.03, 0, 0.046, 0.06, only(thigh));
    // Under a robe or an apron nobody sees a knee, and a full one would come through the cloth.
    const slim = cut.over === "border" ? 0.45 : cut.over === "apron" ? 0.6 : 1;
    const knee = legRing(m.knee, 0.004, 0.066 * slim, 0.072 * slim, shared(thigh, shin));
    const ankle = legRing(m.ankle + 0.022, 0, 0.056, 0.06, only(shin));
    if (cut.feet === "birch") {
      // Boots of bark up to the knee, straight and stiff, with a cuff that stands off the leg and dark strokes across.
      const cuff = legRing(m.knee - 0.008, 0.004, 0.08, 0.086, only(shin));
      const boot = legRing(m.ankle + 0.022, 0, 0.066, 0.07, only(shin));
      b.sleeve(top, knee, all("skin"), b.group());
      b.sleeve(cuff, boot, all(colors.birch), simple ? b.group() : -1);
      b.lid(cuff, colors.birch, true, 0);
      if (!simple) {
        for (const [y, dx, half, look] of [[0.186, 0.014, 0.024, 1], [0.142, -0.018, 0.02, 1], [0.104, 0.012, 0.022, 1], [0.17, 0, 0.026, 0], [0.118, 0.01, 0.022, 0]] as const) {
          const out = 0.079 * thick;
          const stroke = (along: number, dy: number): RingVertex => ({ at: look === 1 ? [x + dx + along, y + dy, out] : [x + side * out * 0.93, y + dy, dx + along], weight: only(shin) });
          b.faceToward([stroke(-half, -0.006), stroke(half, -0.006), stroke(half, 0.008), stroke(-half, 0.008)], look === 1 ? [0, 0, 1] : [side, 0, 0], colors.stroke, 0);
        }
      }
    } else loft([top, knee, ankle], all(cut.feet === "felt" ? colors.felt : "skin"), b.group());
    const shoe = cut.feet === "felt" ? colors.felt : cut.feet === "birch" ? colors.birch : colors.sandal;
    // The foot: heel, instep, toe. The sides of the sole and the strap over the instep are the sandal's.
    const w = 0.058 * thick;
    const corner = (dx: number, y: number, z: number): RingVertex => ({ at: [x + dx, y, z], weight: only(foot) });
    const heel = [corner(-w, 0, m.heel), corner(w, 0, m.heel), corner(w, 0.066, m.heel + 0.008), corner(-w, 0.066, m.heel + 0.008)];
    const instep = [corner(-w - 0.004, 0, 0.045), corner(w + 0.004, 0, 0.045), corner(w + 0.004, 0.07, 0.045), corner(-w - 0.004, 0.07, 0.045)];
    const toe = [corner(-w, 0, m.toe), corner(w, 0, m.toe), corner(w, 0.034, m.toe), corner(-w, 0.034, m.toe)];
    if (simple) b.sleeve(heel, toe, all(shoe), 0);
    else {
      b.sleeve(heel, instep, all(shoe), 0);
      b.sleeve(instep, toe, (s) => (s === 2 && cut.feet === "sandal" ? "skin" : shoe), 0);
    }
    b.lid(heel, shoe, true, 0);
    b.lid(toe, shoe, false, 0);
  }

  // ---- Garment: a sleeveless tunic. The hem follows the legs; a cord parts the skirt from the chest.
  const follow = (share: number) => (dx: number): Weight => (dx < -0.04 ? shared(HIPS, THIGH_L, share) : dx > 0.04 ? shared(HIPS, THIGH_R, share) : only(HIPS));
  // A hem under the knee goes farther with the leg than one over it.
  const long = cut.hem < m.knee;
  const trunkSides = simple ? 6 : 8;
  // Of eight sides 2 to 4 are the front and 4 the left front; of six, 2 is the front and 3 the left front.
  const isFront = (s: number): boolean => (simple ? s === 2 : s >= 2 && s <= 4);
  const isLeftFront = (s: number): boolean => s === (simple ? 3 : 4);
  const trunkRing = (y: number, rx: number, rz: number, weight: Weight | ((dx: number) => Weight), square = 1.7): RingVertex[] => ring(trunkSides, 0, y, 0, rx, rz, weight, square);
  const deep = shape.deep;
  const hem = trunkRing(cut.hem, cut.hemWide, cut.hemDeep, follow(long ? 0.72 : 0.6));
  const middleY = (cut.hem + m.hip) / 2 + 0.01;
  const middle = trunkRing(middleY, (cut.hemWide + shape.hips) / 2, (cut.hemDeep + shape.hips * deep) / 2, follow(long ? 0.4 : 0.25));
  const cordFoot = trunkRing(m.waist - 0.012, shape.waist + 0.006, shape.waist * deep + 0.006, shared(HIPS, CHEST));
  const cordTop = trunkRing(m.waist + 0.024, shape.waist + 0.006, shape.waist * deep + 0.006, only(CHEST));
  const chest = trunkRing(mix(m.waist, m.shoulder, 0.66), shape.chest, shape.chest * deep, only(CHEST));
  const shoulders = trunkRing(m.shoulder + 0.012, shape.shoulders, shape.shoulders * deep * 0.94, only(CHEST), 1.6);
  const collar = trunkRing(m.neck + 0.004, 0.074, 0.07, only(CHEST), 1);
  const garment: Garment = { b, m, shape, cut, simple, hips: HIPS, chest: CHEST, follow, ringAt: trunkRing };
  const coat = cut.over === "quilt" || cut.over === "pockets";
  const skirtColor = (band: number, s: number): string =>
    (cut.over === "border" && !simple && band === 2) || (cut.over === "apron" && isFront(s)) || (cut.over === "sash" && isLeftFront(s)) ? "accent" : "cloth";
  const top: Paint | string = cut.chest === "linen" ? colors.linen : "cloth";
  if (!coat) {
    // A robe has a broad band along its hem, where a tunic only ends.
    const share = 0.4;
    const border = cut.over === "border" ? [middle.map((v, i): RingVertex => ({ at: [0, 1, 2].map((k) => mix(v.at[k] ?? 0, hem[i]?.at[k] ?? 0, 1 - share)) as unknown as RingVertex["at"], weight: hem[i]?.weight ?? v.weight }))] : [];
    loft(simple ? [cordFoot, hem] : [cordFoot, middle, ...border, hem], skirtColor, b.group());
    b.sleeve(cordTop, cordFoot, all(cut.over === "border" ? "accent" : colors.cord), 0);
    loft(simple ? [collar, shoulders, cordTop] : [collar, shoulders, chest, cordTop], all(top), b.group());
  }
  if (!simple && !coat) {
    // The shaded inside of the skirt.
    b.lid(hem, "cloth-shade", false, 0);
    // The two ends of the cord hang before the skirt.
    const front = shape.waist * deep + 0.012;
    const low = Math.max(cut.hem + 0.05, m.waist - 0.17);
    const share = (m.waist - low) / Math.max(0.01, m.waist - cut.hem);
    const lowFront = mix(front, cut.hemDeep + 0.012, share);
    for (const [x, lean] of [[-0.004, -0.018], [0.022, 0.012]] as const) {
      const at = (dx: number, y: number, z: number): RingVertex => ({ at: [x + dx, y, z], weight: only(HIPS) });
      b.faceToward([at(-0.011, m.waist + 0.005, front), at(0.011, m.waist + 0.005, front), at(lean + 0.013, low, lowFront), at(lean - 0.013, low, lowFront)], [0, 0, 1], colors.cord, 0);
    }
  }
  if (cut.over === "quilt") quiltCoat(garment, colors.linen);
  if (cut.over === "pockets") pocketFlaps(garment, colors.sprout);
  if (cut.over === "felt") feltCape(garment, colors.birch);
  if (cut.over === "sash") {
    // A cloth over the left shoulder: its edge runs from the bare right shoulder across the chest to the left hip.
    // From above, where the game looks from, the covered shoulder is a block of the accent colour.
    const covered = (x: number, reach: number): number => Math.max(0, Math.min(1, 0.5 - x / (2 * reach)));
    const wrap = shape.shoulders + 0.075;
    const upper = bent(trunkRing(m.shoulder + 0.03, 1, 1, only(CHEST), 1.3), (x, y, z) => {
      const c = covered(x, 1);
      return [x * mix(0.09, wrap - 0.025, c), y + 0.012 * c, z * mix(0.085, shape.chest * deep + 0.008, c)];
    });
    const edge = bent(trunkRing(0, 1, 1, only(CHEST), 1.3), (x, _, z) => {
      const c = covered(x, 1);
      return [x * mix(0.11, wrap, c), mix(m.shoulder + 0.026, m.waist + 0.03, c), z * (shape.chest * deep + mix(0.012, 0.026, c))];
    });
    loft([trunkRing(m.neck + 0.014, 0.08, 0.077, only(CHEST), 1), upper, edge], all("accent"), b.group());
    b.lid(edge, "accent-shade", false, 0);
  }
  if (cut.over === "cape") {
    // A traveller's cape of two layers round both shoulders: short before the hands, longer down the back.
    const tier = (y: number, reach: number, rise: number): RingVertex[] => bent(trunkRing(y, 1, 1, only(CHEST), 1.35), (x, at, z) => {
      const ahead = Math.max(0, z);
      return [x * reach, at + rise * ahead, z * reach * (z > 0 ? 0.62 : 0.7)];
    });
    const neck = trunkRing(m.neck + 0.022, 0.092, 0.088, only(CHEST), 1);
    const upper = tier(m.shoulder - 0.06, shape.shoulders + 0.16, 0.05);
    const inner = tier(m.shoulder - 0.05, shape.shoulders + 0.125, 0.05);
    const lower = tier(m.waist - 0.01, shape.shoulders + 0.18, 0.13);
    // Broad stripes run down the lower layer: from the game's height they tell it from every plain cloth of the town.
    const stripes = (_: number, side: number): string => (side % 2 === 0 ? "cloth" : "accent");
    if (simple) loft([neck, tier(m.shoulder + 0.02, shape.shoulders + 0.105, 0.01), lower], (band, side) => (band === 0 ? "accent" : stripes(band, side)), b.group());
    else {
      loft([neck, tier(m.shoulder + 0.034, shape.shoulders + 0.1, 0.01), upper], all("accent"), b.group());
      b.lid(upper, "accent-shade", false, 0);
      loft([inner, lower], stripes, b.group());
    }
    b.lid(lower, "accent-shade", false, 0);
  }

  // ---- Arms: bare, thick and short, with an elbow and a mitten of a hand.
  for (const side of [-1, 1]) {
    const upper = side < 0 ? UPPER_ARM_L : UPPER_ARM_R;
    const fore = side < 0 ? FOREARM_L : FOREARM_R;
    const x = side * m.shoulderOut;
    const sides = simple ? 4 : 5;
    const sleeved = cut.sleeves === "long";
    // A padded sleeve is thicker than an arm; a hand is a hand.
    const full = sleeved && cut.over === "quilt" ? 1.28 : sleeved ? 1.12 : 1;
    const armRing = (y: number, z: number, rx: number, rz: number, weight: Weight, wide = full): RingVertex[] => ring(sides, x, y, z, rx * thick * wide, rz * thick * wide, weight);
    const arm = b.group();
    const cap = armRing(m.shoulder + 0.022, 0, 0.034, 0.042, only(upper));
    const round = armRing(m.shoulder - 0.012, 0, 0.054, 0.062, only(upper));
    const elbow = armRing(m.elbow, -0.003, 0.051, 0.056, shared(upper, fore));
    const wrist = armRing(m.hand + 0.045, 0, 0.045, 0.049, only(fore));
    const palm = armRing(m.hand + 0.008, 0.004, 0.056, 0.06, only(fore), 1);
    const tips = armRing(m.hand - 0.034, 0.006, 0.046, 0.05, only(fore), 1);
    const covered = sleeved ? "cloth" : "skin";
    b.lid(cap, covered, true, arm);
    if (sleeved) {
      // The sleeve ends over the hand, which looks out of it.
      const cuff = armRing(m.hand + 0.03, 0, 0.05, 0.054, only(fore));
      loft(simple ? [cap, elbow, cuff] : [cap, round, elbow, cuff], all("cloth"), arm);
      if (!simple) b.lid(cuff, "cloth-shade", false, 0);
      loft([palm, tips], all("skin"), b.group());
    } else loft(simple ? [cap, elbow, tips] : [cap, round, elbow, wrist, palm, tips], all("skin"), arm);
    b.lid(tips, "skin", false, arm);
  }

  // ---- Head: a third of the figure. A blocky face under a cap of hair that is a body of its own.
  const tall = 1 - m.neck;
  const r = m.headWide;
  const headSides = simple ? 6 : 8;
  const up = (share: number): number => m.neck + tall * share;
  const headRing = (share: number, z: number, rx: number, rz: number, weight: Weight, square = 1): RingVertex[] => ring(headSides, 0, up(share), z, rx * r, rz * r, weight, square);
  const face = b.group();
  loft([
    headRing(0.8, 0, 0.93, 0.92, only(HEAD), 1.5), headRing(0.3, 0, 0.93, 0.92, only(HEAD), 1.5),
    headRing(0.03, 0.004, 0.76, 0.76, only(HEAD), 1.3), headRing(-0.08, 0, 0.42, 0.42, shared(CHEST, HEAD)),
  ], all("skin"), face);
  // The cap: from the crown down to a fringe, over the ears at the sides, to the nape at the back.
  const hair = b.group();
  const hairColor = cut.hair === "grey" ? colors.grey : colors.hair;
  const crown = headRing(1, -0.01, 0.66, 0.68, only(HEAD));
  const parting = shape.hair === "knot" ? 0.8 : 0.72;
  const fringe = bent(headRing(0, -0.01, 1.05, 1.05, only(HEAD), 1.4), (x, _, z) => {
    const ahead = z / (r * 1.05);
    return [x, up(ahead > 0.7 ? parting : ahead > 0.1 ? 0.6 : ahead > -0.6 ? 0.28 : 0.1), z];
  });
  loft([crown, headRing(0.86, -0.01, 1.03, 1.04, only(HEAD), 1.3), fringe], all(hairColor), hair);
  b.lid(crown, hairColor, true, hair);
  if (shape.hair === "knot") {
    // The woman's hair is gathered low at the back.
    const knot = b.group();
    const sides = simple ? 4 : 6;
    const knotRing = (share: number, size: number): RingVertex[] => ring(sides, 0, up(share), -r * 1.02, r * size, r * size, only(HEAD));
    const lid = knotRing(0.42, 0.2);
    const foot = knotRing(0.02, 0.2);
    loft(simple ? [lid, foot] : [lid, knotRing(0.22, 0.36), foot], all(colors.hair), knot);
    b.lid(lid, colors.hair, true, knot);
    b.lid(foot, colors.hair, false, knot);
  }
  if (!simple) {
    // Ears, a nose, two dark eyes and their brows, for the closest steps. They also say which way a figure looks.
    for (const side of [-1, 1]) b.block([side < 0 ? -r * 1.14 : r * 0.9, up(0.24), -r * 0.16], [side < 0 ? -r * 0.9 : r * 1.14, up(0.5), r * 0.2], "skin", only(HEAD), [side < 0 ? "+x" : "-x"]);
    const plane = r * 0.92 + 0.001;
    const at = (x: number, share: number, z: number): RingVertex => ({ at: [x, up(share), z], weight: only(HEAD) });
    const tip = at(0, 0.25, plane + r * 0.22);
    const bridge = at(0, 0.5, plane - 0.003);
    const wing = (side: number): RingVertex => at(side * r * 0.14, 0.24, plane - 0.003);
    b.faceToward([bridge, wing(-1), tip], [-1, 0.2, 0.4], "skin", 0);
    b.faceToward([bridge, wing(1), tip], [1, 0.2, 0.4], "skin", 0);
    b.faceToward([wing(-1), wing(1), tip], [0, -1, 0], "skin", 0);
    for (const side of [-1, 1]) {
      const mark = (low: number, high: number, half: number, color: string): void => {
        const x = side * r * 0.42;
        b.faceToward([at(x - half, low, plane), at(x + half, low, plane), at(x + half, high, plane), at(x - half, high, plane)], [0, 0, 1], color, 0);
      };
      mark(0.36, 0.52, r * 0.1, colors.hair);
      mark(0.57, 0.63, r * 0.22, hairColor);
    }
  }
  return b.build();
}
