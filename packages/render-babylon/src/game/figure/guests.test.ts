import { loadFigures, loadPackAnimals } from "@rc/content";
import { describe, expect, it } from "vitest";

import { EMPTY_KIT } from "../kit.js";
import type { SkinnedGeometry } from "./builder.js";
import { GROUND_CLOTHS, propGeometry } from "./carry.js";
import { heldMatrix } from "./clips.js";
import { DONKEY_LEGS, LEGS } from "./donkeyBody.js";
import { buildFigures } from "./figures.js";
import { GIFT_TREE_TALL, giftTree } from "./giftTree.js";
import { CART_BAR, CART_RAIL } from "./guestBeasts.js";
import { movePoint } from "./rig.js";

const def = loadFigures();
const pack = loadPackAnimals();
const set = buildFigures(def);
const { table, beasts } = set;
const GUESTS = ["ilmeshta", "dorruvan", "berrolum"] as const;

const axis = (list: Float32Array, k: number): number[] => Array.from(list).filter((_, i) => i % 3 === k);
const width = (list: Float32Array): number => Math.max(...axis(list, 0)) - Math.min(...axis(list, 0));
/** The largest half width of a body between two heights. */
const halfAt = ({ positions: p }: { readonly positions: Float32Array }, low: number, high: number): number => {
  let most = 0;
  for (let i = 0; i < p.length; i += 3) if ((p[i + 1] ?? 0) >= low && (p[i + 1] ?? 0) <= high) most = Math.max(most, Math.abs(p[i] ?? 0));
  return most;
};
const pointAt = (row: number, bone: number, at: readonly [number, number, number]): [number, number, number] => {
  const out: [number, number, number] = [0, 0, 0];
  movePoint(table.rows, row * table.rowLength + bone * 16, at[0], at[1], at[2], out);
  return out;
};
const bodyOf = (cut: string): SkinnedGeometry => {
  const found = set.bodies.find((body) => body.cut === cut);
  if (found === undefined) throw new Error(cut);
  return found.full;
};

describe("the guests from far lands", () => {
  it("are told by one large shape each, which nobody of the town has", () => {
    const { adult } = def.measures;
    const folk = def.townsfolk.cuts.map(bodyOf);
    // The hat is wider than any shoulders; the cape is wider at the elbow than any garment there; the coat goes lower and stays wide.
    const hat = width(propGeometry(EMPTY_KIT, "barkHat", adult).positions);
    for (const body of folk) {
      expect(hat).toBeGreaterThan(2 * halfAt(body, 0.6, 0.7) * 1.3);
      expect(halfAt(bodyOf("felt"), 0.47, 0.6)).toBeGreaterThan(halfAt(body, 0.47, 0.6) * 1.25);
      expect(halfAt(bodyOf("quilt"), 0.08, 0.13)).toBeGreaterThan(halfAt(body, 0.08, 0.13) * 1.25);
    }
    for (const id of GUESTS) expect(def.kinds[id]?.tall, id).toBeGreaterThan(1);
  });

  it("wear no accent of a service, and a cloth of their own colour lies under them only while they stand", () => {
    for (const id of GUESTS) {
      const kind = def.kinds[id];
      for (const one of [kind, ...(kind?.company ?? [])]) for (const slot of [one?.cloth, one?.accent]) expect(slot?.startsWith("accent_"), id).toBe(false);
      const { walking, standing } = set.kinds.get(id)?.[0]?.loaded.look ?? { walking: [], standing: [] };
      const mats = (things: typeof walking): number => things.filter((thing) => GROUND_CLOTHS.includes(thing.prop)).length;
      expect([mats(walking), mats(standing)], id).toEqual([0, 1]);
    }
  });

  it("greet: the lamp is lifted to the face and lowered again, the cup is held out", () => {
    const lift = set.bearings.hornLamp;
    const lamp = lift.look.standing[0];
    if (lamp === undefined) throw new Error("no lamp");
    const m = new Float32Array(16);
    const heights = Array.from({ length: lift.stand.frames }, (_, frame) => {
      heldMatrix(table, lamp, lift.stand.firstRow + frame, m);
      return m[13] ?? 0;
    });
    expect(Math.min(...heights)).toBeLessThan(0.5);
    expect(Math.max(...heights)).toBeGreaterThan(0.8);
    const cup = set.bearings.barkCup;
    const held = cup.look.standing[0];
    if (held === undefined) throw new Error("no cup");
    const reach = Array.from({ length: cup.stand.frames }, (_, frame) => {
      heldMatrix(table, held, cup.stand.firstRow + frame, m);
      return m[14] ?? 0;
    });
    expect(Math.max(...reach) - Math.min(...reach)).toBeGreaterThan(0.05);
  });
});

describe("what goes behind them", () => {
  const forms = Object.entries(beasts).flatMap(([name, { form, free }]) => [[name, form], [`${name}, free`, free]] as const);

  it.each(forms)("%s: keeps the budget of a figure, stands on the ground and shows its outside", (_, { full, simple }) => {
    expect(full.triangles).toBeLessThan(620);
    expect(simple.triangles).toBeLessThan(full.triangles * 0.63);
    for (const { positions: p, indices } of [full, simple]) {
      expect(Math.min(...axis(p, 1))).toBeGreaterThan(-0.02);
      expect(Math.min(...axis(p, 1))).toBeLessThan(0.03);
      let volume = 0;
      for (let t = 0; t < indices.length; t += 3) {
        const at = (corner: number, k: number): number => p[(indices[t + corner] ?? 0) * 3 + k] ?? 0;
        const cross = (k: number): number => at(1, (k + 1) % 3) * at(2, (k + 2) % 3) - at(1, (k + 2) % 3) * at(2, (k + 1) % 3);
        volume += at(0, 0) * cross(0) + at(0, 1) * cross(1) + at(0, 2) * cross(2);
      }
      expect(volume).toBeLessThan(0);
    }
  });

  it("has outlines of its own: the woolly one is broad and low before, the goat narrow and small", () => {
    const [woolly, goat, donkey] = [beasts.woolly.form.full.positions, beasts.goat.free.full.positions, set.donkey.bare.full.positions];
    expect(width(woolly)).toBeGreaterThan(width(donkey) * 2);
    expect(Math.max(...axis(woolly, 1))).toBeLessThan(0.8);
    expect(width(goat) * (pack.animals["berrolum"]?.sizes[0] ?? 1)).toBeLessThan(width(donkey));
    // Kids are smaller than the grown ones, and carry nothing.
    const sizes = pack.animals["berrolum"]?.sizes ?? [];
    expect(sizes.at(-1)).toBe(Math.min(...sizes));
    expect(pack.animals["berrolum"]?.free).toBe(1);
  });

  it("lives at the end of the people's table, within what every machine takes", () => {
    const clips = [beasts.woolly.stand, beasts.goat.stand, beasts.seedCart.walk];
    clips.forEach((clip, i) => {
      const next = clips[i + 1]?.firstRow ?? table.rowCount;
      expect(clip.firstRow + clip.frames + (clip.open === true ? 1 : 0)).toBe(next);
    });
    expect(table.rowCount).toBeLessThanOrEqual(2048);
    expect(table.rows.every(Number.isFinite)).toBe(true);
  });

  it("rests and waits without a jump, and three of the goat's hooves stay where they stand", () => {
    for (const { stand } of [beasts.woolly, beasts.goat]) {
      for (let frame = 0; frame < stand.frames; frame++) {
        for (let bone = 0; bone < 13; bone++) {
          const [x, y, z] = set.donkey.rig.bones[bone]?.pivot ?? [0, 0, 0];
          const a = pointAt(stand.firstRow + frame, bone, [x, y - 0.1, z]);
          const b = pointAt(stand.firstRow + ((frame + 1) % stand.frames), bone, [x, y - 0.1, z]);
          expect(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), `${String(bone)} at ${String(frame)}`).toBeLessThan(0.12);
        }
      }
    }
    const { stand } = beasts.goat;
    const still = DONKEY_LEGS.filter(({ side, z }, leg) => {
      const at = (frame: number): [number, number, number] => pointAt(stand.firstRow + frame, LEGS + leg * 2 + 1, [side * 0.062, 0, z[2]]);
      const first = at(0);
      return Array.from({ length: stand.frames }, (_, frame) => at(frame)).every((now) => Math.hypot(now[1] - first[1], now[2] - first[2]) < 0.002);
    });
    expect(still.length).toBe(3);
  });

  it("turns the wheels by as much as the cart goes, and a spoke's turn closes the loop", () => {
    const { walk } = beasts.seedCart;
    const rim: readonly [number, number, number] = [0.272, 0, 0];
    const step = walk.stride / walk.frames;
    const [now, next] = [pointAt(walk.firstRow, 1, rim), pointAt(walk.firstRow + 1, 1, rim)];
    // Where the wheel touches the ground it goes back by what the cart goes ahead.
    expect(next[2] - now[2]).toBeCloseTo(-step, 3);
    expect(Math.abs(next[1])).toBeLessThan(0.002);
  });

  it("puts the bar of the cart into the hands that draw it and the rail before those that steer it", () => {
    const { first } = pack.animals["dorruvan"] ?? { first: 0 };
    const steers = def.kinds["dorruvan"]?.company[0];
    expect(steers?.inFile).toBe(true);
    expect(Math.abs(first - CART_BAR - 0.1)).toBeLessThan(0.05);
    expect(Math.abs((steers?.behind ?? 0) - (first - CART_RAIL) - 0.2)).toBeLessThan(0.05);
  });
});

describe("the sapling", () => {
  it("is as tall as an adult, and its foot leaves the bed and the yard free", () => {
    const { positions: p, triangles } = giftTree();
    expect(Math.max(...axis(p, 1))).toBeGreaterThan(GIFT_TREE_TALL * 0.95);
    expect(Math.max(...axis(p, 1))).toBeLessThan(1.1);
    for (let i = 0; i < p.length; i += 3) if ((p[i + 1] ?? 0) < 0.1) expect(Math.hypot(p[i] ?? 0, p[i + 2] ?? 0)).toBeLessThan(0.18);
    expect(triangles).toBeLessThan(620);
  });
});
