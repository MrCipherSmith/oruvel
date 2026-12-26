// What the guests from far lands wear (pure; docs/design/far-guests.md): a coat quilted in broad cross bands with
// a collar that stands up to the ears, a coat sewn all over with pockets, and a short stiff cape of felt. They are
// laid over the same body as every garment of the town (`body.ts`). Each is one large shape that is told from
// above by its outline, then by one colour; none follows a real people's dress, a picture or a pattern.

import type { FigureMeasures, FigureShape, FigureCutDef } from "@rc/content";

import { bent, mix, only, shared, type Builder, type Point, type RingVertex, type Weight } from "./builder.js";

/** What a garment is laid over. */
export interface Garment {
  readonly b: Builder;
  readonly m: FigureMeasures;
  readonly shape: FigureShape;
  readonly cut: FigureCutDef;
  readonly simple: boolean;
  /** The bones of the trunk. */
  readonly hips: number;
  readonly chest: number;
  /** The weight of a skirt that follows the legs by so much. */
  readonly follow: (share: number) => (dx: number) => Weight;
  readonly ringAt: (y: number, rx: number, rz: number, weight: Weight | ((dx: number) => Weight), square?: number) => RingVertex[];
}

/** The weight of a long coat at a height: the chest's down to the waist, then more and more the legs'. */
function hangs({ m, cut, hips, chest, follow }: Garment, y: number): Weight | ((dx: number) => Weight) {
  if (y >= m.waist + 0.03) return only(chest);
  if (y >= m.hip - 0.02) return shared(hips, chest);
  return follow(0.72 * ((m.hip - y) / (m.hip - cut.hem)) ** 0.8);
}

/** The coat of the Ilmeshta: straight down to the ankles, every band a roll of its own; the accent is the lining that shows at the collar and the hem. */
export function quiltCoat(g: Garment, cord: string): void {
  const { b, m, shape, cut, simple, chest, ringAt } = g;
  const top = m.shoulder + 0.02;
  const bands = simple ? 3 : 6;
  const swell = simple ? 0.004 : 0.011;
  const wideAt = (y: number): number => mix(cut.hemWide, shape.shoulders + 0.012, (y - cut.hem) / (top - cut.hem));
  const deepAt = (y: number): number => mix(cut.hemDeep, shape.shoulders * shape.deep, (y - cut.hem) / (top - cut.hem));
  const level = (y: number, out: number): RingVertex[] => ringAt(y, wideAt(y) + out, deepAt(y) + out, hangs(g, y));
  b.sleeve(ringAt(m.neck, 0.08, 0.076, only(chest), 1), level(top, -swell), () => "cloth", b.group());
  for (let i = 0; i < bands; i++) {
    const [high, low] = [mix(top, cut.hem, i / bands), mix(top, cut.hem, (i + 1) / bands)];
    const roll = b.group();
    const middle = level((high + low) / 2, swell);
    b.sleeve(level(high, -swell), middle, () => "cloth", roll);
    b.sleeve(middle, level(low, -swell), () => "cloth", roll);
  }
  b.lid(level(cut.hem, -swell), simple ? "cloth-shade" : "accent-shade", false, 0);
  // The collar stands round the head like a cup: up to the ears behind and at the sides, open before the mouth.
  const tall = 1 - m.neck;
  const r = m.headWide;
  const cup = (share: number, wide: number, open: number): RingVertex[] =>
    bent(ringAt(m.neck + tall * share, wide * r, wide * r, only(chest), 1.25), (x, y, z) => [x, y - tall * open * Math.max(0, z / (r * wide)) ** 1.5, z]);
  const [foot, rim, lip, inner] = [cup(-0.16, 0.92, 0), cup(0.56, 1.42, 0.36), cup(0.58, 1.2, 0.36), cup(0.02, 0.98, 0)];
  b.sleeve(rim, foot, () => "cloth", b.group());
  b.sleeve(lip, rim, () => "accent", 0);
  if (simple) return;
  b.sleeve(inner, lip, () => "accent-shade", 0);
  // Three cords close it at the left side.
  for (const y of [0.55, 0.42, 0.29]) {
    const [z, x] = [deepAt(y) * 0.99 + swell + 0.006, -wideAt(y) * 0.42];
    const at = (dx: number, dy: number): RingVertex => ({ at: [x + dx, y + dy, z - Math.max(0, -dx) * 0.35], weight: weightAt(hangs(g, y), x) });
    b.faceToward([at(-0.062, -0.011), at(0.05, -0.011), at(0.05, 0.013), at(-0.062, 0.013)], [-0.2, 0, 1], cord, 0);
  }
}

const weightAt = (weight: Weight | ((dx: number) => Weight), x: number): Weight => (typeof weight === "function" ? weight(x) : weight);

/** The coat of the Dorruvan: down to the knee, wider below, in even rows a small pocket on every side of it, each under a dark flap. Out of two of them something green looks. */
export function pocketFlaps(g: Garment, sprout: string): void {
  const { b, m, shape, cut, simple, chest, ringAt } = g;
  const top = m.shoulder + 0.02;
  const level = (y: number, out = 0): RingVertex[] => {
    const share = (y - cut.hem) / (top - cut.hem);
    return ringAt(y, mix(cut.hemWide, shape.shoulders + 0.014, share) + out, mix(cut.hemDeep, shape.shoulders * shape.deep, share) + out, hangs(g, y));
  };
  const cloth = b.group();
  const rings = [ringAt(m.neck + 0.03, 0.095, 0.09, only(chest), 1), level(top), ...(simple ? [] : [level(m.waist)]), level(cut.hem)];
  for (let i = 0; i + 1 < rings.length; i++) b.sleeve(rings[i] ?? [], rings[i + 1] ?? [], () => "cloth", cloth);
  b.lid(level(cut.hem), "cloth-shade", false, 0);
  for (const y of simple ? [0.42] : [0.6, 0.475, 0.35]) {
    const high = simple ? 0.09 : 0.034;
    const [upper, lower] = [level(y, 0.005), level(y - high, 0.014)];
    for (let side = 0; side < upper.length; side++) {
      const next = (side + 1) % upper.length;
      const [a, c, d, e] = [upper[side], upper[next], lower[next], lower[side]];
      if (!a || !c || !d || !e) continue;
      const out: Point = [a.at[0] + c.at[0], 0, a.at[2] + c.at[2]];
      const between = (p: RingVertex, q: RingVertex, share: number): RingVertex => ({ at: [mix(p.at[0], q.at[0], share), p.at[1], mix(p.at[2], q.at[2], share)], weight: share < 0.5 ? p.weight : q.weight });
      // The middle row stands over the gaps of the two others: straight columns would read as a chequered cloth.
      const [from, to] = simple ? [0.17, 0.83] : y === 0.475 ? [0.48, 0.9] : [0.14, 0.56];
      const [low, sink] = [y - high * 2.5, 0.01];
      const under = (p: RingVertex): RingVertex => ({ at: [p.at[0] * (1 + sink), low, p.at[2] * (1 + sink)], weight: p.weight });
      // The pocket is a shade of the coat, the flap over it the accent.
      if (!simple) b.faceToward([between(e, d, from), between(e, d, to), under(between(e, d, to)), under(between(e, d, from))], out, "cloth-dim", 0);
      b.faceToward([between(a, c, from), between(a, c, to), between(e, d, to), between(e, d, from)], out, "accent", 0);
      // On the chest, before the left and the right shoulder.
      if (simple || y < 0.55 || !(side === 2 || side === 4)) continue;
      const stem = between(a, c, 0.5);
      const leaf = (dx: number, dy: number): RingVertex => ({ at: [stem.at[0] + dx, stem.at[1] + dy, stem.at[2] + 0.012 + dy * 0.2], weight: stem.weight });
      b.faceToward([leaf(0, 0), leaf(0.03, 0.04), leaf(0.012, 0.085), leaf(-0.022, 0.05)], [0, 0.3, 1], sprout, 0);
    }
  }
}

/** The cape of the Berrolum: one stiff sheet of felt from the neck out over the elbows, so stiff that it stands off the body; its cut edge is pale. */
export function feltCape(g: Garment, edge: string): void {
  const { b, m, shape, simple, chest, ringAt } = g;
  const sheet = (y: number, reach: number, deep: number, rise: number): RingVertex[] =>
    bent(ringAt(y, reach, reach * deep, only(chest), 1.3), (x, at, z) => [x, at + rise * Math.max(0, z), z]);
  const collar = ringAt(m.neck + 0.045, 0.118, 0.114, only(chest), 1);
  const neck = ringAt(m.neck - 0.005, 0.105, 0.1, only(chest), 1);
  const shoulder = sheet(m.shoulder + 0.046, shape.shoulders + 0.122, 1, 0);
  // Higher before the hands, so that a forearm comes out under its edge and not through it.
  const wide = shape.shoulders + 0.21;
  const [rim, foot] = [sheet(m.elbow + 0.012, wide, 0.88, 0.4), sheet(m.elbow - 0.022, wide + 0.008, 0.88, 0.4)];
  const felt = b.group();
  if (!simple) b.sleeve(collar, neck, () => "accent", 0);
  b.sleeve(simple ? collar : neck, shoulder, () => "accent", felt);
  b.sleeve(shoulder, rim, () => "accent", felt);
  b.sleeve(rim, foot, () => edge, 0);
  b.lid(foot, "accent-shade", false, 0);
}
