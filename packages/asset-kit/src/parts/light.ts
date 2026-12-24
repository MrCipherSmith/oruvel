// Light parts: awnings, timber frames, storage jars.

import { Soup, type Vec3 } from "../geometry.js";
import { STYLE } from "../style.js";
import { box, capUp, circleRing, definePart, lathe } from "./common.js";

const DIM = { min: STYLE.minFeature, max: 12 } as const;

export const awning = definePart({
  name: "awning",
  doc: "A sloping cloth or mat on poles. Its high back edge lies on z = 0 (put it against a wall); it reaches out towards +Z. With 4 poles it is a free-standing canopy.",
  params: {
    w: { ...DIM, def: 0.8, doc: "width along X" },
    d: { ...DIM, def: 0.5, doc: "reach along Z" },
    h: { ...DIM, def: 0.62, doc: "height of the back edge" },
    drop: { min: 0, max: 2, def: 0.1, doc: "how much lower the front edge is" },
    thick: { min: 0.02, max: 0.3, def: STYLE.minFeature, doc: "cloth thickness" },
    pole: { min: STYLE.minFeature, max: 0.3, def: 0.05, doc: "pole thickness" },
    poles: { min: 0, max: 4, def: 2, int: true, doc: "0 none, 2 at the front, 4 at front and back" },
    stripes: { min: 1, max: 12, def: 1, int: true, doc: "strips across the width; odd strips use the stripe slot" },
  },
  slots: { cloth: "linen_undyed", stripe: "reed_dry", pole: "wood_warm" },
  build(p, s) {
    const soup = new Soup();
    if (p.poles !== 0 && p.poles !== 2 && p.poles !== 4) throw new Error("awning: poles must be 0, 2 or 4");
    if (p.h - p.drop - p.thick < STYLE.minFeature) throw new Error("awning: the front edge is too low");
    const yb = p.h;
    const yf = p.h - p.drop;
    for (let i = 0; i < p.stripes; i++) {
      const xa = -p.w / 2 + (i * p.w) / p.stripes;
      const xb = -p.w / 2 + ((i + 1) * p.w) / p.stripes;
      const slot = i % 2 === 0 ? s.cloth : s.stripe;
      soup.polyToward([[xa, yb, 0], [xa, yf, p.d], [xb, yf, p.d], [xb, yb, 0]], [0, 1, 0], slot);
      soup.polyToward([[xa, yb - p.thick, 0], [xa, yf - p.thick, p.d], [xb, yf - p.thick, p.d], [xb, yb - p.thick, 0]], [0, -1, 0], slot);
      soup.polyToward([[xa, yf - p.thick, p.d], [xb, yf - p.thick, p.d], [xb, yf, p.d], [xa, yf, p.d]], [0, 0, 1], slot);
      soup.polyToward([[xa, yb - p.thick, 0], [xb, yb - p.thick, 0], [xb, yb, 0], [xa, yb, 0]], [0, 0, -1], slot);
      if (i === 0) {
        soup.polyToward([[xa, yb - p.thick, 0], [xa, yf - p.thick, p.d], [xa, yf, p.d], [xa, yb, 0]], [-1, 0, 0], slot);
      }
      if (i === p.stripes - 1) {
        soup.polyToward([[xb, yb - p.thick, 0], [xb, yf - p.thick, p.d], [xb, yf, p.d], [xb, yb, 0]], [1, 0, 0], slot);
      }
    }
    const poleAt = (x: number, z: number): void => {
      const top = yb - (p.drop * z) / p.d - p.thick;
      box(soup, x - p.pole / 2, x + p.pole / 2, 0, top, z - p.pole / 2, z + p.pole / 2, s.pole, null);
    };
    const px = p.w / 2 - p.pole;
    if (p.poles >= 2) {
      poleAt(-px, p.d - p.pole);
      poleAt(px, p.d - p.pole);
    }
    if (p.poles === 4) {
      poleAt(-px, p.pole);
      poleAt(px, p.pole);
    }
    return soup;
  },
});

export const frame = definePart({
  name: "frame",
  doc: "Two posts and a beam across X, with an optional hanging line: hoists, drying racks, gates. The silhouette cue of a workshop.",
  params: {
    w: { ...DIM, def: 0.8, doc: "span along X" },
    h: { ...DIM, def: 0.9, doc: "height" },
    t: { min: STYLE.minFeature, max: 0.5, def: 0.06, doc: "timber thickness" },
    hang: { min: 0, max: 6, def: 0, doc: "length of a line hanging from the middle of the beam (0 for none)" },
  },
  slots: { wood: "wood_warm", line: "reed_dark" },
  build(p, s) {
    const soup = new Soup();
    if (p.w < 3 * p.t) throw new Error("frame: the span is too short for two posts");
    if (p.h <= 2 * p.t) throw new Error("frame: too low for posts under the beam");
    if (p.hang > p.h - p.t) throw new Error("frame: the line would reach below the ground");
    const half = p.t / 2;
    const xPost = p.w / 2 - half;
    box(soup, -xPost - half, -xPost + half, 0, p.h - p.t, -half, half, s.wood, null);
    box(soup, xPost - half, xPost + half, 0, p.h - p.t, -half, half, s.wood, null);
    box(soup, -p.w / 2, p.w / 2, p.h - p.t, p.h, -half, half, s.wood, s.wood);
    if (p.hang > 0) {
      const q = STYLE.minFeature / 2;
      box(soup, -q, q, p.h - p.t - p.hang, p.h - p.t, -q, q, s.line, null);
    }
    return soup;
  },
});

export const storageJar = definePart({
  name: "storage_jar",
  doc: "A round storage jar with a dark mouth. Rows of jars are the silhouette cue of storage.",
  params: {
    r: { min: 0.06, max: 1.5, def: 0.14, doc: "radius at the belly" },
    h: { min: 0.1, max: 3, def: 0.34, doc: "height" },
    segs: { min: 6, max: 16, def: 8, int: true, doc: "sides" },
  },
  slots: { body: "terracotta", rim: "mud_brick_dark", mouth: "opening_dark" },
  build(p, s) {
    const soup = new Soup();
    const smooth = soup.group();
    lathe(soup, [[0.5 * p.r, 0], [p.r, 0.42 * p.h], [0.9 * p.r, 0.68 * p.h], [0.5 * p.r, 0.86 * p.h]], p.segs, s.body, smooth);
    lathe(soup, [[0.5 * p.r, 0.86 * p.h], [0.62 * p.r, p.h]], p.segs, s.rim, smooth);
    capUp(soup, circleRing(0.62 * p.r, p.h, p.segs), s.mouth);
    return soup;
  },
});

export const toppledJar = definePart({
  name: "toppled_jar",
  doc: "An empty jar lying on its side, its dark mouth towards +Z: a house or a store that has run dry.",
  params: {
    r: { min: 0.06, max: 1.5, def: 0.12, doc: "radius at the belly" },
    len: { min: 0.1, max: 3, def: 0.3, doc: "length from foot to mouth" },
    segs: { min: 6, max: 16, def: 8, int: true, doc: "sides" },
  },
  slots: { body: "terracotta", rim: "mud_brick_dark", mouth: "opening_dark" },
  build(p, s) {
    const soup = new Soup();
    const smooth = soup.group();
    lathe(soup, [[0.5 * p.r, 0], [p.r, 0.42 * p.len], [0.9 * p.r, 0.68 * p.len], [0.5 * p.r, 0.86 * p.len]], p.segs, s.body, smooth);
    lathe(soup, [[0.5 * p.r, 0.86 * p.len], [0.72 * p.r, p.len]], p.segs, s.rim, smooth);
    capUp(soup, circleRing(0.72 * p.r, p.len, p.segs), s.mouth);
    // The foot, which nobody sees under a standing jar.
    soup.poly(circleRing(0.5 * p.r, 0, p.segs), s.body);
    // A quarter turn about X lays it down: up becomes forward.
    for (let i = 0; i < soup.pos.length; i += 3) {
      const y = soup.pos[i + 1] ?? 0;
      soup.pos[i + 1] = p.r - (soup.pos[i + 2] ?? 0);
      soup.pos[i + 2] = y - p.len / 2;
    }
    return soup;
  },
});

export const ridgeRoof = definePart({
  name: "ridge_roof",
  doc: "A pitched reed roof with its ridge along Z and a gable at each end; with no eave wall it stands on the ground as an A-frame shelter. The front (+Z) gable can have a dark opening, and a ridge pole can stick out at both ends.",
  params: {
    w: { ...DIM, def: 0.8, doc: "span along X" },
    d: { ...DIM, def: 0.9, doc: "length along Z" },
    h: { ...DIM, def: 0.5, doc: "height of the ridge above the eaves" },
    eave: { min: 0, max: 6, def: 0, doc: "height of the side walls under the eaves (0 for an A-frame)" },
    courses: { min: 1, max: 6, def: 2, int: true, doc: "bands on each slope; every second band uses the roofAlt slot" },
    door: { min: 0, max: 6, def: 0.26, doc: "width of the opening in the front gable (0 for none)" },
    doorH: { ...DIM, def: 0.28, doc: "height of the opening" },
    pole: { min: 0, max: 0.3, def: 0.05, doc: "thickness of the ridge pole (0 for none)" },
    over: { min: 0, max: 1, def: 0.06, doc: "how far the ridge pole sticks out past each gable" },
  },
  slots: { roof: "reed_dry", roofAlt: "reed_dark", gable: "reed_dark", opening: "opening_dark", pole: "wood_warm" },
  build(p, s) {
    const soup = new Soup();
    const x = p.w / 2;
    const z = p.d / 2;
    const top = p.eave + p.h;
    /** Height of the roof line over a point at distance `ax` from the ridge. */
    const roofY = (ax: number): number => p.eave + p.h * (1 - ax / x);
    for (const side of [-1, 1]) {
      for (let c = 0; c < p.courses; c++) {
        const a0 = x * (1 - c / p.courses);
        const a1 = x * (1 - (c + 1) / p.courses);
        soup.polyToward(
          [[side * a0, roofY(a0), -z], [side * a0, roofY(a0), z], [side * a1, roofY(a1), z], [side * a1, roofY(a1), -z]],
          [side, 1, 0], c % 2 === 0 ? s.roof : s.roofAlt,
        );
      }
      if (p.eave > 0) {
        soup.polyToward([[side * x, 0, -z], [side * x, 0, z], [side * x, p.eave, z], [side * x, p.eave, -z]], [side, 0, 0], s.gable);
      }
    }
    const gable = (zz: number): Vec3[] => p.eave > 0
      ? [[-x, 0, zz], [x, 0, zz], [x, p.eave, zz], [0, top, zz], [-x, p.eave, zz]]
      : [[-x, 0, zz], [x, 0, zz], [0, top, zz]];
    soup.polyToward(gable(-z), [0, 0, -1], s.gable);
    if (p.door === 0) {
      soup.polyToward(gable(z), [0, 0, 1], s.gable);
    } else {
      const o = p.door / 2;
      if (p.door < STYLE.minFeature) throw new Error("ridge_roof: the opening is under the minimum feature size");
      if (o >= x || roofY(o) - p.doorH < STYLE.minFeature) throw new Error("ridge_roof: the opening does not fit under the roof line");
      const front: Vec3 = [0, 0, 1];
      for (const side of [-1, 1]) {
        const jamb: Vec3[] = [[side * x, 0, z], [side * o, 0, z], [side * o, roofY(o), z]];
        if (p.eave > 0) jamb.push([side * x, p.eave, z]);
        soup.polyToward(jamb, front, s.gable);
      }
      soup.polyToward([[-o, p.doorH, z], [o, p.doorH, z], [o, roofY(o), z], [0, top, z], [-o, roofY(o), z]], front, s.gable);
      soup.polyToward([[-o, 0, z], [o, 0, z], [o, p.doorH, z], [-o, p.doorH, z]], front, s.opening);
    }
    if (p.pole > 0) {
      if (p.pole < STYLE.minFeature) throw new Error("ridge_roof: the ridge pole is under the minimum feature size");
      const t = p.pole / 2;
      box(soup, -t, t, top - t, top + t, -z - p.over, z + p.over, s.pole, s.pole);
    }
    return soup;
  },
});
