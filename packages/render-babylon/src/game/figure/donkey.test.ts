import { isSlotName } from "@rc/asset-kit";
import { loadPackAnimals } from "@rc/content";
import { describe, expect, it } from "vitest";

import type { SkinnedGeometry } from "./body.js";
import { DONKEY_LEGS, DONKEY_REACH, HOOF_HALF, LEG_OUT, LEGS, MUZZLE, TAIL, EAR } from "./donkeyBody.js";
import { DONKEY_DUTY, DONKEY_STRIDE } from "./donkeyGait.js";
import { leadRope } from "./donkeyLead.js";
import { donkeyStill } from "./donkeyStills.js";
import { buildFigures } from "./figures.js";
import { movePoint } from "./rig.js";

const set = buildFigures();
const { table, donkey } = set;
const forms: readonly (readonly [string, SkinnedGeometry])[] = [
  ["jars", donkey.loaded.jars.full], ["jars, simple", donkey.loaded.jars.simple], ["sacks", donkey.loaded.sacks.full], ["sacks, simple", donkey.loaded.sacks.simple], ["pots", donkey.loaded.pots.full], ["pots, simple", donkey.loaded.pots.simple], ["bare", donkey.bare.full], ["bare, simple", donkey.bare.simple],
];
const { walk, stand } = donkey;

function pointAt(row: number, bone: number, at: readonly [number, number, number]): [number, number, number] {
  const out: [number, number, number] = [0, 0, 0];
  movePoint(table.rows, row * table.rowLength + bone * 16, at[0], at[1], at[2], out);
  return out;
}

/** The sole of a leg in a frame of the walk: its toe, its middle and its heel. */
const soleOf = (leg: number, row: number): readonly [number, number, number][] => {
  const { side, z } = DONKEY_LEGS[leg] ?? { side: 1, z: [0, 0, 0] };
  return [HOOF_HALF, 0, -HOOF_HALF].map((dz) => pointAt(row, LEGS + leg * 2 + 1, [side * LEG_OUT, 0, z[2] + dz]));
};
/** Whether a leg should stand at a frame: its phase is a quarter of the loop behind the one before. */
const stands = (leg: number, frame: number): boolean => {
  const t = frame / walk.frames - leg * 0.25;
  return t - Math.floor(t) < DONKEY_DUTY - 1e-6;
};

describe("the pack donkey", () => {
  it("lives in the people's table: its rows follow theirs, and the texture stays within what every machine takes", () => {
    const people = Math.max(...table.clips.map((clip) => clip.firstRow + clip.frames));
    expect(walk.firstRow).toBe(people);
    expect(stand.firstRow + stand.frames).toBe(set.beasts.woolly.stand.firstRow);
    expect(table.rows.length).toBe(table.rowCount * table.rowLength);
    expect(table.rows.every(Number.isFinite)).toBe(true);
    expect(donkey.rig.bones.length * 16).toBe(table.rowLength);
    expect(table.rowCount).toBeLessThanOrEqual(2048);
  });

  it("keeps the budget of a figure, and is about half of it from afar", () => {
    for (const { full, simple } of [donkey.loaded.jars, donkey.loaded.sacks, donkey.loaded.pots, donkey.bare]) {
      expect(full.triangles).toBeLessThan(620);
      expect(simple.triangles).toBeLessThan(full.triangles * 0.63);
    }
    expect(leadRope().triangles).toBeLessThanOrEqual(30);
  });

  it.each(forms)("%s: stands on the ground, as large as it says, and shows its outside", (_, { positions: p, indices, boneWeights }) => {
    const axis = (k: number): number[] => Array.from(p).filter((__, i) => i % 3 === k);
    expect(Math.min(...axis(1))).toBeCloseTo(0, 5);
    // Ears and all it is no taller than its drover; its back is at his waist or a little over.
    expect(Math.max(...axis(1))).toBeGreaterThan(0.95);
    expect(Math.max(...axis(1))).toBeLessThan(1.1);
    expect(Math.max(...axis(2))).toBeLessThanOrEqual(DONKEY_REACH.ahead + 0.01);
    expect(Math.min(...axis(2))).toBeGreaterThanOrEqual(-DONKEY_REACH.behind - 0.05);
    expect(Math.max(...axis(0).map(Math.abs))).toBeLessThanOrEqual(DONKEY_REACH.loaded + 0.02);
    let volume = 0;
    for (let t = 0; t < indices.length; t += 3) {
      const at = (corner: number, k: number): number => p[(indices[t + corner] ?? 0) * 3 + k] ?? 0;
      const cross = (k: number): number => at(1, (k + 1) % 3) * at(2, (k + 2) % 3) - at(1, (k + 2) % 3) * at(2, (k + 1) % 3);
      volume += at(0, 0) * cross(0) + at(0, 1) * cross(1) + at(0, 2) * cross(2);
    }
    // The engine's frame is left-handed: outward faces run the other way round.
    expect(volume / 6).toBeLessThan(-0.02);
    expect(boneWeights.every((weight) => weight >= 0 && weight <= 1)).toBe(true);
  });

  it("walks in four beats: two or three hooves on the ground at any moment, each down for its share", () => {
    for (let frame = 0; frame < walk.frames; frame++) {
      const down = DONKEY_LEGS.filter((_, leg) => Math.min(...soleOf(leg, walk.firstRow + frame).map(([, y]) => y)) < 0.006).length;
      expect(down, String(frame)).toBeGreaterThanOrEqual(2);
      expect(down, String(frame)).toBeLessThan(4);
      DONKEY_LEGS.forEach((_, leg) => {
        const low = Math.min(...soleOf(leg, walk.firstRow + frame).map(([, y]) => y));
        expect(low, `leg ${String(leg)} at ${String(frame)}`).toBeGreaterThan(-0.006);
        if (stands(leg, frame)) expect(low).toBeLessThan(0.006);
      });
    }
  });

  it("does not slide: a hoof that stands goes back by just what the animal goes ahead", () => {
    const step = DONKEY_STRIDE / walk.frames;
    DONKEY_LEGS.forEach((_, leg) => {
      let slide = 0;
      for (let frame = 0; frame < walk.frames; frame++) {
        if (!stands(leg, frame) || !stands(leg, frame + 1)) continue;
        const now = soleOf(leg, walk.firstRow + frame)[1];
        const next = soleOf(leg, walk.firstRow + ((frame + 1) % walk.frames))[1];
        slide += Math.abs((next?.[2] ?? 0) - (now?.[2] ?? 0) + step);
      }
      expect(slide / DONKEY_STRIDE, String(leg)).toBeLessThan(0.05);
    });
  });

  it("bends its knees ahead and its hocks behind", () => {
    DONKEY_LEGS.forEach(({ side, fore, z }, leg) => {
      for (let frame = 0; frame < walk.frames; frame++) {
        const row = walk.firstRow + frame;
        const top = pointAt(row, LEGS + leg * 2, [side * LEG_OUT, 0.455, z[0]]);
        const knee = pointAt(row, LEGS + leg * 2 + 1, [side * LEG_OUT, 0.222, z[1]]);
        const hoof = pointAt(row, LEGS + leg * 2 + 1, [side * LEG_OUT, 0, z[2]]);
        const share = (top[1] - knee[1]) / (top[1] - hoof[1]);
        const ahead = knee[2] - (top[2] + (hoof[2] - top[2]) * share);
        if (fore) expect(ahead, `${String(leg)} ${String(frame)}`).toBeGreaterThan(-0.004);
        else expect(ahead, `${String(leg)} ${String(frame)}`).toBeLessThan(0.004);
      }
    });
  });

  it.each([["walk", walk, 0.09], ["stand", stand, 0.09]] as const)("%s: the loop closes and nothing jumps", (_, clip, most) => {
    for (let frame = 0; frame < clip.frames; frame++) {
      for (let bone = 0; bone < donkey.rig.bones.length; bone++) {
        const [x, y, z] = donkey.rig.bones[bone]?.pivot ?? [0, 0, 0];
        const a = pointAt(clip.firstRow + frame, bone, [x, y - 0.1, z]);
        const b = pointAt(clip.firstRow + ((frame + 1) % clip.frames), bone, [x, y - 0.1, z]);
        expect(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), `${String(bone)} at ${String(frame)}`).toBeLessThan(most);
      }
    }
  });

  it("stands on four hooves that do not move, while an ear, the tail and the head do now and then", () => {
    const range = (bone: number, at: readonly [number, number, number]): number => {
      let most = 0;
      const first = pointAt(stand.firstRow, bone, at);
      for (let frame = 1; frame < stand.frames; frame++) {
        const now = pointAt(stand.firstRow + frame, bone, at);
        most = Math.max(most, Math.hypot(now[0] - first[0], now[1] - first[1], now[2] - first[2]));
      }
      return most;
    };
    DONKEY_LEGS.forEach(({ side, z }, leg) => {
      expect(range(LEGS + leg * 2 + 1, [side * LEG_OUT, 0, z[2]])).toBeLessThan(1e-4);
      for (const [, y] of soleOf(leg, stand.firstRow)) expect(Math.abs(y)).toBeLessThan(0.02);
    });
    expect(range(MUZZLE, [0, 0.63, 0.64])).toBeGreaterThan(0.08);
    expect(range(TAIL, [0, 0.2, -0.43])).toBeGreaterThan(0.08);
    expect(range(EAR, [-0.09, 1.05, 0.355])).toBeGreaterThan(0.08);
  });

  it("wears slots of the palette, and no colour that means a service", () => {
    const { coats, blankets, yardCoat } = loadPackAnimals();
    for (const slot of [...coats, ...blankets, yardCoat]) {
      expect(isSlotName(slot), slot).toBe(true);
      expect(slot.startsWith("accent_"), slot).toBe(false);
    }
  });

  it("can be drawn without the engine", () => {
    for (const pose of ["walk", "stand"] as const) {
      const { positions, colors, indices, triangles } = donkeyStill({ pose, phase: 0.4, loaded: pose === "walk", coat: 1 });
      expect(positions.every(Number.isFinite)).toBe(true);
      expect(colors.every((value) => value >= 0 && value <= 1)).toBe(true);
      expect(indices.length).toBe(triangles * 3);
    }
  });
});
