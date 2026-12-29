import { describe, expect, it } from "vitest";

import { loadFun } from "@rc/content";

import { hippoBody, hippoHead, hippoJaw, hippoLeg, hippoPenGround } from "./hippoParts.js";
import { blendFrom, dancing, dozing, HIP, joint, newPose, nodding, placeHippo, resting, times } from "./hippoPose.js";

const { hippoPen: def } = loadFun();
const buffers = () => ({ bodies: new Float32Array(16), heads: new Float32Array(16), jaws: new Float32Array(16), legs: new Float32Array(64) });
const at = (m: Float32Array, x: number, y: number, z: number, offset = 0): number[] =>
  [0, 1, 2].map((c) => x * (m[offset + c] ?? 0) + y * (m[offset + 4 + c] ?? 0) + z * (m[offset + 8 + c] ?? 0) + (m[offset + 12 + c] ?? 0));

function posed(change: (pose: ReturnType<typeof newPose>) => void, size = 1) {
  const pose = newPose();
  change(pose);
  const parts = buffers();
  placeHippo(pose, { x: 5, y: 1, z: 7, yaw: 0, size }, 0, parts.bodies, parts.heads, parts.jaws, parts.legs);
  return parts;
}

describe("the hippos of the pen", () => {
  it("stand on their soles, nose ahead, at their size", () => {
    for (const size of def.sizes) {
      const { heads, legs } = posed(() => undefined, size);
      for (let leg = 0; leg < 4; leg++) expect(at(legs, 0, -0.2, 0, leg * 16)[1]).toBeCloseTo(1, 5);
      expect(at(heads, 0, 0, 0.4)[2]).toBeGreaterThan(7 + 0.6 * size);
    }
  });

  it("dance on their hind legs: the head rises, the hips stay over the feet", () => {
    const flat = posed(() => undefined);
    const up = posed((pose) => { pose.upright = 1; });
    expect(at(up.heads, 0, 0, 0)[1]).toBeGreaterThan((at(flat.heads, 0, 0, 0)[1] ?? 0) + 0.25);
    expect(at(up.legs, 0, -0.2, 0, 32)).toEqual(at(flat.legs, 0, -0.2, 0, 32));
    expect(at(up.bodies, 0, HIP.y, HIP.z)[1]).toBeCloseTo(1 + HIP.y, 5);
  });

  it("begin and end a dance and a rest as they stood, and end one full turn where it began", () => {
    for (const [move, length] of [[dancing, def.dance], [resting, def.rest], [nodding, def.dance]] as const) {
      for (const moment of [0.001, length - 0.001]) {
        const [idle, pose] = [newPose(), newPose()];
        dozing(3, 1, idle);
        dozing(3, 1, pose);
        move(moment, length, pose);
        expect(pose.upright).toBeLessThan(0.01);
        expect(pose.head).toBeCloseTo(idle.head, 1);
        expect(Math.cos(pose.spin)).toBeCloseTo(1, 5);
      }
    }
  });

  it("stay on all fours for who wants less movement", () => {
    for (let t = 0; t < def.dance; t += 0.1) {
      const pose = newPose();
      nodding(t, def.dance, pose);
      expect([pose.upright, pose.lift, pose.roll, pose.spin]).toEqual([0, 0, 0, 0]);
    }
  });

  it("go over from one pose into another without a jump", () => {
    const [from, to] = [newPose(), newPose()];
    from.upright = 1;
    from.spin = 6;
    blendFrom(from, 0, to);
    expect(to.upright).toBe(1);
    expect(Math.cos(to.spin)).toBeCloseTo(Math.cos(6), 5);
    expect(Math.abs(to.spin)).toBeLessThan(Math.PI);
  });

  it("turn as the engine does: about y, the nose goes to the east", () => {
    const [m, still, out] = [new Float32Array(16), new Float32Array(16), new Float32Array(16)];
    times(joint(0, 0, Math.PI / 2, 0, 0, 0, m), joint(0, 0, 0, 1, 2, 3, still), out);
    const [x, y, z] = at(out, 0, 0, 1);
    expect(x).toBeCloseTo(2, 5);
    expect(y).toBeCloseTo(2, 5);
    expect(z).toBeCloseTo(3, 5);
  });

  it("cost no more than a few people do, and stay inside their pen", () => {
    const one = hippoBody().triangles + hippoHead().triangles + hippoJaw().triangles + hippoLeg().triangles * 4;
    expect(one).toBeLessThan(1100);
    const ground = hippoPenGround(def.side);
    expect(ground.triangles).toBeLessThan(900);
    for (let i = 0; i < ground.positions.length; i += 3) {
      expect(Math.max(Math.abs(ground.positions[i] ?? 0), Math.abs(ground.positions[i + 2] ?? 0))).toBeLessThan(def.side / 2);
    }
  });
});
