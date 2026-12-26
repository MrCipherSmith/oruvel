// The hull of the river boats (mission 4 and later).

import { Soup, type Vec3 } from "../geometry.js";
import { STYLE } from "../style.js";
import { capUp, definePart, ledgeUp, sides, sidesInward } from "./common.js";

/** Points of a boat's outline seen from above, the bow at +Z, both ends pointed; heights rise towards the ends. */
function outline(halfWidth: number, halfLength: number, steps: number, height: number, rise: number): Vec3[] {
  const ring: Vec3[] = [];
  const n = steps * 2;
  for (let i = 0; i < n; i++) {
    // Clockwise from the bow over the starboard side, as `sides` expects a ring to run.
    const a = (i / n) * Math.PI * 2;
    const along = Math.cos(a);
    const aside = -Math.sin(a);
    const end = Math.abs(along);
    ring.push([halfWidth * aside * (1 - 0.35 * end * end), height + rise * end * end * end, halfLength * along]);
  }
  return ring;
}

export const hull = definePart({
  name: "hull",
  doc: "A river boat's hull, open on top, pointed at both ends and raised there; the bow towards +Z. Its base is the bottom of the boat: sink it for its draught. Put the load on the floor.",
  params: {
    w: { min: 0.2, max: 4, def: 0.54, doc: "greatest width along X" },
    l: { min: 0.5, max: 12, def: 1.7, doc: "length along Z" },
    h: { min: 0.08, max: 2, def: 0.17, doc: "height of the rim amidships" },
    rise: { min: 0, max: 2, def: 0.16, doc: "how much higher the rim is at the ends" },
    floor: { min: 0.02, max: 1, def: 0.09, doc: "height of the floor inside" },
    t: { min: STYLE.minFeature, max: 0.3, def: 0.05, doc: "thickness of the rim" },
    steps: { min: 4, max: 10, int: true, def: 7, doc: "faces along each side" },
  },
  slots: { side: "wood_warm", rim: "wood_dark", inside: "wood_dark", floor: "reed_dry" },
  build(p, s) {
    const soup = new Soup();
    if (p.floor >= p.h) throw new Error("hull: the floor is above the rim");
    const [x, z] = [p.w / 2, p.l / 2];
    if (x <= 2 * p.t) throw new Error("hull: too narrow for its rim");
    const rim = outline(x, z, p.steps, p.h, p.rise);
    const inner = outline(x - p.t, z - 2 * p.t, p.steps, p.h, p.rise);
    const floor = outline((x - p.t) * 0.86, (z - 2 * p.t) * 0.8, p.steps, p.floor, 0);
    const group = soup.group();
    sides(soup, outline(x * 0.66, z * 0.78, p.steps, 0, 0), rim, s.side, group);
    ledgeUp(soup, rim, inner, s.rim);
    sidesInward(soup, floor, inner, s.inside);
    capUp(soup, floor, s.floor);
    return soup;
  },
});
