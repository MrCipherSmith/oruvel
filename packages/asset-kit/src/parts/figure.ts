// Figure parts: a standing person and the things people carry (rods, baskets, sacks, sheaves,
// hand-carts). A walker role is a recipe that puts a person and its props together.
//
// A person faces +Z. Its right hand is on the -X side, its left hand on the +X side.

import { Soup, type Vec3 } from "../geometry.js";
import { STYLE } from "../style.js";
import { box, capUp, circleRing, definePart, lathe, ledgeUp, rectRing, requireFeature, sides } from "./common.js";

export const figure = definePart({
  name: "figure",
  doc: "A standing person facing +Z, in chunky blocks: legs, kilt, tunic or long robe, arms, a large head, and a headcloth or a wide hat. The right hand is on the -X side.",
  params: {
    h: { min: 0.2, max: 2, def: STYLE.walkerHeight, doc: "height to the top of the head (a hat reaches higher)" },
    robe: { min: 0, max: 2, def: 1, int: true, doc: "0 kilt and bare chest, 1 tunic to the knee, 2 robe to the ground" },
    head: { min: 0, max: 2, def: 1, int: true, doc: "0 bare head, 1 headcloth with a flap down the neck, 2 wide sun hat" },
    armR: { min: 0, max: 2, def: 0, int: true, doc: "right arm (-X): 0 down, 1 held forward, 2 raised" },
    armL: { min: 0, max: 2, def: 0, int: true, doc: "left arm (+X): 0 down, 1 held forward, 2 raised" },
    sash: { min: 0, max: 1, def: 0, int: true, doc: "1 draws a coloured band at the waist" },
    stride: { min: 0, max: 0.2, def: 0.03, doc: "how far the left foot stands in front of the right" },
  },
  slots: { skin: "skin_tan", cloth: "linen_undyed", sash: "reed_dark", headwear: "linen_undyed", hair: "hair_dark" },
  build(p, s) {
    const soup = new Soup();
    const u = p.h / STYLE.walkerHeight;
    const thin = (v: number): number => Math.max(STYLE.minFeature, v * u);
    const legW = thin(0.055);
    const legD = thin(0.065);
    const arm = thin(0.045);
    const shoulderW = 0.17 * u;
    const bodyD = Math.max(STYLE.minFeature * 2, 0.11 * u);
    const hemW = (p.robe === 2 ? 0.21 : 0.2) * u;
    const hemD = (p.robe === 2 ? 0.16 : 0.14) * u;
    const yHem = p.robe === 2 ? 0 : 0.26 * p.h;
    const yWaist = 0.47 * p.h;
    const yShoulder = 0.7 * p.h;
    requireFeature(shoulderW, 2 * STYLE.minFeature, "figure shoulder width");

    if (p.robe !== 2) {
      const legX = 0.015 * u + legW / 2;
      box(soup, legX - legW / 2, legX + legW / 2, 0, yHem + 0.02 * p.h, p.stride / 2 - legD / 2, p.stride / 2 + legD / 2, s.skin, null);
      box(soup, -legX - legW / 2, -legX + legW / 2, 0, yHem + 0.02 * p.h, -p.stride / 2 - legD / 2, -p.stride / 2 + legD / 2, s.skin, null);
    }
    // Body: a skirt that widens to the hem, then the chest.
    const hem = rectRing(-hemW / 2, hemW / 2, -hemD / 2, hemD / 2, yHem);
    const waist = rectRing(-shoulderW / 2, shoulderW / 2, -bodyD / 2, bodyD / 2, yWaist);
    const shoulders = rectRing(-shoulderW / 2, shoulderW / 2, -bodyD / 2, bodyD / 2, yShoulder);
    sides(soup, hem, waist, s.cloth);
    sides(soup, waist, shoulders, p.robe === 0 ? s.skin : s.cloth);
    capUp(soup, shoulders, p.robe === 0 ? s.skin : s.cloth);
    if (p.sash === 1) {
      const out = 0.012 * u;
      const band = (y: number): Vec3[] => rectRing(-shoulderW / 2 - out, shoulderW / 2 + out, -bodyD / 2 - out, bodyD / 2 + out, y);
      const lo = yWaist - 0.035 * p.h;
      const hi = yWaist + 0.045 * p.h;
      sides(soup, band(lo), band(hi), s.sash);
      ledgeUp(soup, band(hi), rectRing(-shoulderW / 2, shoulderW / 2, -bodyD / 2, bodyD / 2, hi), s.sash);
    }

    const armAt = (side: number, pose: number): void => {
      const x0 = side * (shoulderW / 2);
      const x1 = side * (shoulderW / 2 + arm);
      const xa = Math.min(x0, x1);
      const xb = Math.max(x0, x1);
      if (pose === 0) box(soup, xa, xb, 0.36 * p.h, yShoulder - 0.01 * p.h, -arm / 2, arm / 2, s.skin, s.skin);
      else if (pose === 1) box(soup, xa, xb, 0.5 * p.h, 0.5 * p.h + arm, -arm / 2, 0.2 * u, s.skin, s.skin);
      else box(soup, xa, xb, 0.58 * p.h, 1.02 * p.h, -arm / 2, arm / 2, s.skin, s.skin);
    };
    armAt(-1, p.armR);
    armAt(1, p.armL);

    // Head: oversized, so that the headwear colour shows from far away.
    const headW = 0.13 * u;
    const yCrown = 0.9 * p.h;
    box(soup, -headW / 2, headW / 2, yShoulder, yCrown, -headW / 2, headW / 2, s.skin, null);
    const capW = headW + 0.016 * u;
    const top = p.head === 1 ? s.headwear : s.hair;
    box(soup, -capW / 2, capW / 2, yCrown - (p.head === 1 ? 0.04 * p.h : 0), p.h, -capW / 2, capW / 2, top, top);
    if (p.head === 1) {
      const flap = thin(0.04);
      box(soup, -capW / 2, capW / 2, 0.64 * p.h, yCrown, -capW / 2 - flap, -capW / 2, s.headwear, s.headwear);
    }
    if (p.head === 2) {
      const brim = circleRing(0.17 * u, 0.93 * p.h, 7);
      const peak: Vec3 = [0, 1.1 * p.h, 0];
      for (let i = 0; i < brim.length; i++) {
        const a = brim[i];
        const b = brim[(i + 1) % brim.length];
        if (a !== undefined && b !== undefined) soup.poly([a, peak, b], s.headwear);
      }
    }
    return soup;
  },
});

export const rod = definePart({
  name: "rod",
  doc: "A straight stick that starts at the origin and rises, upright or leaning towards +Z: staffs, poles, hoe and tool handles. Its ends are level.",
  params: {
    len: { min: STYLE.minFeature, max: 3, def: 0.6, doc: "length" },
    t: { min: STYLE.minFeature, max: 0.3, def: STYLE.minFeature, doc: "thickness" },
    tilt: { min: 0, max: 75, def: 0, doc: "lean from the vertical towards +Z, in degrees" },
  },
  slots: { rod: "wood_warm", end: "wood_warm" },
  build(p, s) {
    const soup = new Soup();
    const rad = (p.tilt * Math.PI) / 180;
    const rise = p.len * Math.cos(rad);
    const reach = p.len * Math.sin(rad);
    const half = p.t / 2;
    // The level ends are stretched along the lean, so that the stick keeps its thickness.
    const zHalf = half / Math.cos(rad);
    sides(soup, rectRing(-half, half, -zHalf, zHalf, 0), rectRing(-half, half, reach - zHalf, reach + zHalf, rise), s.rod);
    capUp(soup, rectRing(-half, half, reach - zHalf, reach + zHalf, rise), s.end);
    return soup;
  },
});

export const basket = definePart({
  name: "basket",
  doc: "A round basket or bucket, wider at the top, filled to the rim: the load slot is its contents, or a dark slot for an empty one.",
  params: {
    r: { min: 0.05, max: 1, def: 0.1, doc: "radius at the rim" },
    h: { min: STYLE.minFeature, max: 1, def: 0.1, doc: "height" },
    taper: { min: 0.4, max: 1, def: 0.72, doc: "radius at the foot as a share of the rim's" },
    rim: { min: 0.02, max: 0.3, def: 0.025, doc: "width of the rim seen from above" },
    segs: { min: 5, max: 10, def: 6, int: true, doc: "sides" },
  },
  slots: { body: "reed_dry", rim: "reed_dark", load: "crop_gold" },
  build(p, s) {
    const soup = new Soup();
    requireFeature(2 * (p.r - p.rim), STYLE.minFeature, "basket opening");
    lathe(soup, [[p.r * p.taper, 0], [p.r, p.h]], p.segs, s.body, soup.group());
    ledgeUp(soup, circleRing(p.r, p.h, p.segs), circleRing(p.r - p.rim, p.h, p.segs), s.rim);
    capUp(soup, circleRing(p.r - p.rim, p.h, p.segs), s.load);
    return soup;
  },
});

export const sack = definePart({
  name: "sack",
  doc: "A cloth sack: tied at the neck, or open with its contents heaped above the rim.",
  params: {
    r: { min: 0.06, max: 1, def: 0.09, doc: "radius at the belly" },
    h: { min: 0.06, max: 2, def: 0.17, doc: "height of the cloth" },
    open: { min: 0, max: 1, def: 0, int: true, doc: "1 for an open sack that shows its load" },
    segs: { min: 5, max: 10, def: 6, int: true, doc: "sides" },
  },
  slots: { cloth: "linen_undyed", tie: "reed_dark", load: "crop_gold" },
  build(p, s) {
    const soup = new Soup();
    const smooth = soup.group();
    if (p.open === 1) {
      lathe(soup, [[0.8 * p.r, 0], [p.r, 0.38 * p.h], [0.94 * p.r, p.h]], p.segs, s.cloth, smooth);
      ledgeUp(soup, circleRing(0.94 * p.r, p.h, p.segs), circleRing(0.74 * p.r, p.h, p.segs), s.cloth);
      const heap = soup.group();
      lathe(soup, [[0.74 * p.r, p.h], [0.34 * p.r, 1.12 * p.h]], p.segs, s.load, heap);
      capUp(soup, circleRing(0.34 * p.r, 1.12 * p.h, p.segs), s.load);
      return soup;
    }
    requireFeature(0.7 * p.r, STYLE.minFeature, "sack neck");
    lathe(soup, [[0.8 * p.r, 0], [p.r, 0.32 * p.h], [0.9 * p.r, 0.62 * p.h], [0.35 * p.r, 0.8 * p.h]], p.segs, s.cloth, smooth);
    lathe(soup, [[0.35 * p.r, 0.8 * p.h], [0.35 * p.r, 0.87 * p.h]], p.segs, s.tie, soup.group());
    lathe(soup, [[0.35 * p.r, 0.87 * p.h], [0.58 * p.r, p.h]], p.segs, s.cloth, soup.group());
    capUp(soup, circleRing(0.58 * p.r, p.h, p.segs), s.cloth);
    return soup;
  },
});

export const sheaf = definePart({
  name: "sheaf",
  doc: "A standing sheaf of cut grain: stalks tied at the waist, a head of ears above.",
  params: {
    r: { min: STYLE.minFeature, max: 1, def: 0.08, doc: "radius of the head of ears" },
    h: { min: 0.1, max: 2, def: 0.26, doc: "height" },
    segs: { min: 5, max: 10, def: 6, int: true, doc: "sides" },
  },
  slots: { stalk: "reed_dry", band: "reed_dark", ear: "crop_gold" },
  build(p, s) {
    const soup = new Soup();
    lathe(soup, [[0.85 * p.r, 0], [0.5 * p.r, 0.4 * p.h]], p.segs, s.stalk, soup.group());
    lathe(soup, [[0.5 * p.r, 0.4 * p.h], [0.5 * p.r, 0.5 * p.h]], p.segs, s.band, soup.group());
    lathe(soup, [[0.5 * p.r, 0.5 * p.h], [p.r, 0.84 * p.h], [0.72 * p.r, p.h]], p.segs, s.ear, soup.group());
    capUp(soup, circleRing(0.72 * p.r, p.h, p.segs), s.ear);
    return soup;
  },
});

export const handCart = definePart({
  name: "hand_cart",
  doc: "A two-wheeled hand-cart: a bed with low boards on three sides, open towards -Z, where two handles reach back to the person who pushes it towards +Z. Put the load on the bed.",
  params: {
    w: { min: 0.12, max: 2, def: 0.26, doc: "width of the bed along X" },
    l: { min: 0.12, max: 2, def: 0.32, doc: "length of the bed along Z" },
    bed: { min: 0.08, max: 1, def: 0.15, doc: "height of the top of the bed" },
    wheel: { min: 0.05, max: 0.6, def: 0.085, doc: "wheel radius" },
    board: { min: 0, max: 0.4, def: 0.05, doc: "height of the side boards (0 for a flat bed)" },
    handle: { min: 0, max: 1, def: 0.15, doc: "length of the handles behind the bed (0 for none)" },
    t: { min: STYLE.minFeature, max: 0.2, def: STYLE.minFeature, doc: "thickness of bed, boards, wheels and handles" },
  },
  slots: { wood: "wood_warm", floor: "reed_dry", wheel: "wood_dark" },
  build(p, s) {
    const soup = new Soup();
    const x = p.w / 2;
    const z = p.l / 2;
    if (p.bed - p.t < STYLE.minFeature) throw new Error("hand_cart: the bed is too low");
    if (p.w < 3 * p.t) throw new Error("hand_cart: the bed is too narrow for its boards");
    box(soup, -x, x, p.bed - p.t, p.bed, -z, z, s.wood, s.floor);
    if (p.board > 0) {
      requireFeature(p.board, STYLE.minFeature, "hand_cart board height");
      box(soup, -x, -x + p.t, p.bed, p.bed + p.board, -z, z, s.wood, s.wood);
      box(soup, x - p.t, x, p.bed, p.bed + p.board, -z, z, s.wood, s.wood);
      // The front board stands between the side boards, so its two ends are never seen.
      soup.polyToward([[-x + p.t, p.bed, z], [x - p.t, p.bed, z], [x - p.t, p.bed + p.board, z], [-x + p.t, p.bed + p.board, z]], [0, 0, 1], s.wood);
      soup.polyToward([[-x + p.t, p.bed, z - p.t], [x - p.t, p.bed, z - p.t], [x - p.t, p.bed + p.board, z - p.t], [-x + p.t, p.bed + p.board, z - p.t]], [0, 0, -1], s.wood);
      soup.polyToward([[-x + p.t, p.bed + p.board, z - p.t], [x - p.t, p.bed + p.board, z - p.t], [x - p.t, p.bed + p.board, z], [-x + p.t, p.bed + p.board, z]], [0, 1, 0], s.wood);
    }
    if (p.handle > 0) {
      requireFeature(p.handle, STYLE.minFeature, "hand_cart handle length");
      // A handle ends flat against the bed, so that end is not drawn.
      const back = -z - p.handle;
      const low = p.bed - p.t;
      for (const [left, right] of [[-x, -x + p.t], [x - p.t, x]] as const) {
        soup.polyToward([[left, low, back], [right, low, back], [right, p.bed, back], [left, p.bed, back]], [0, 0, -1], s.wood);
        soup.polyToward([[left, low, back], [left, low, -z], [left, p.bed, -z], [left, p.bed, back]], [-1, 0, 0], s.wood);
        soup.polyToward([[right, low, back], [right, low, -z], [right, p.bed, -z], [right, p.bed, back]], [1, 0, 0], s.wood);
        soup.polyToward([[left, p.bed, back], [right, p.bed, back], [right, p.bed, -z], [left, p.bed, -z]], [0, 1, 0], s.wood);
      }
    }
    // Wheels: eight-sided discs on the X axis, one corner on the ground.
    const segs = 8;
    for (const side of [-1, 1]) {
      const inner = side * x;
      const outer = side * (x + p.t);
      const ring = (xx: number): Vec3[] => {
        const points: Vec3[] = [];
        for (let i = 0; i < segs; i++) {
          const a = -Math.PI / 2 + (i / segs) * Math.PI * 2;
          points.push([xx, p.wheel + p.wheel * Math.sin(a), p.wheel * Math.cos(a)]);
        }
        return points;
      };
      const a = ring(inner);
      const b = ring(outer);
      for (let i = 0; i < segs; i++) {
        const a0 = a[i], a1 = a[(i + 1) % segs], b0 = b[i], b1 = b[(i + 1) % segs];
        if (a0 === undefined || a1 === undefined || b0 === undefined || b1 === undefined) continue;
        const mid: Vec3 = [0, (a0[1] + a1[1]) / 2 - p.wheel, (a0[2] + a1[2]) / 2];
        soup.polyToward([a0, a1, b1, b0], mid, s.wheel);
      }
      // The inner side of a wheel lies in the shade under the bed and is not drawn.
      soup.polyToward(b, [side, 0, 0], s.wheel);
    }
    return soup;
  },
});
