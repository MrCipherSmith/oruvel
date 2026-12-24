// The person of the game view: one low-poly figure whose poses are baked into a texture (see
// `spike/walkers.ts` for the technique). It is this project's own design, in blocks: a broad
// tunic to the knee, a large head and dark hair, so that it reads at 12 pixels. What tells
// one role from another is not part of it: headwear and carried things are separate kit
// models set beside it (roles.ts, peopleLayer.ts).
//
// The figure is 1 unit tall without headwear; its size on the map is a tunable (street-life.json).

import type { FigureClip, FigureDescription, FigureTrack } from "../spike/sceneDescription.js";
import { slotHex } from "./look.js";

/** Poses of the arms and body; each exists walking and standing. */
export const POSES = ["free", "head", "front", "shoulder", "staff", "pull", "talk", "work"] as const;
export type Pose = (typeof POSES)[number];

/** Frames of one loop; the layer picks the frame itself, from the simulation's time. */
export const POSE_FRAMES = 24;
/** How far the hips rise and fall while walking, in figure heights: carried things follow it. */
export const WALK_BOB = 0.018;

const HIPS = 0;
const CHEST = 1;
const HEAD = 2;
const ARM_L = 3;
const ARM_R = 4;
const THIGH_L = 5;
const THIGH_R = 6;
const SHIN_L = 7;
const SHIN_R = 8;

function sway(bone: number, channel: FigureTrack["channel"], offset: number, amplitude = 0, phase = 0, cycles = 1): FigureTrack {
  return { bone, channel, offset, amplitude, phase, cycles };
}

/** Arms and body. Negative `rx` lifts an arm forward; `rz` of the left arm is outward when negative. */
function poseTracks(pose: Pose, walking: boolean): FigureTrack[] {
  const swing = walking ? 30 : 2;
  const left = sway(ARM_L, "rx", 0, swing, 0.5);
  switch (pose) {
    case "head":
      // One hand steadies what stands on the head, the other swings.
      return [left, sway(ARM_R, "rx", -160, 3, 0, 2), sway(ARM_R, "rz", -14)];
    case "front":
      return [sway(ARM_L, "rx", -62, 2, 0, 2), sway(ARM_R, "rx", -62, 2, 0, 2)];
    case "shoulder":
      return [left, sway(ARM_R, "rx", -62, 3, 0, 2)];
    case "staff":
      return [sway(ARM_L, "rx", 0, walking ? 5 : 0, 0.5), sway(ARM_L, "rz", -8), sway(ARM_R, "rx", -54, 4, 0)];
    case "pull":
      return [sway(CHEST, "rx", 14, 2, 0, 2), sway(ARM_L, "rx", 40, 3, 0.5), sway(ARM_R, "rx", 40, 3, 0), sway(ARM_L, "rz", 22), sway(ARM_R, "rz", -22)];
    case "talk":
      return [sway(ARM_L, "rx", -10, 6, 0.3), sway(ARM_R, "rx", -58, 26, 0, 2), sway(HEAD, "rx", 3, 7, 0.1), sway(HEAD, "ry", 0, 8, 0.4)];
    case "work":
      return [sway(CHEST, "rx", 26, 10, 0), sway(ARM_L, "rx", -58, 18, 0), sway(ARM_R, "rx", -48, 18, 0), sway(ARM_L, "rz", 16), sway(ARM_R, "rz", -16)];
    default:
      return [left, sway(ARM_R, "rx", 0, swing, 0), sway(CHEST, "ry", 0, walking ? 7 : 0, 0), sway(HEAD, "ry", 0, walking ? 4 : 14, 0.5)];
  }
}

function legs(pose: Pose, walking: boolean): FigureTrack[] {
  if (!walking) {
    // The feet a little apart; one leg forward for the work with the hoe.
    const apart = pose === "work" ? 16 : 0;
    return [sway(THIGH_L, "rx", -apart), sway(THIGH_R, "rx", apart), sway(THIGH_L, "rz", -3), sway(THIGH_R, "rz", 3)];
  }
  const stride = pose === "free" ? 34 : 28;
  return [
    sway(THIGH_L, "rx", 0, stride, 0),
    sway(THIGH_R, "rx", 0, stride, 0.5),
    sway(SHIN_L, "rx", 20, 20, 0.2),
    sway(SHIN_R, "rx", 20, 20, 0.7),
    sway(HIPS, "ty", 0, WALK_BOB, 0, 2),
  ];
}

/** Clip index of a pose. */
export function clipOf(pose: Pose, walking: boolean): number {
  return POSES.indexOf(pose) * 2 + (walking ? 0 : 1);
}

export function gameFigure(): FigureDescription {
  const skin = slotHex("mud_brick_dark");
  const hair = slotHex("opening_dark");
  const linen = slotHex("linen_undyed");
  const sandal = slotHex("wood_dark");
  const clips: FigureClip[] = POSES.flatMap((pose) =>
    [true, false].map((walking) => ({
      name: `${pose}-${walking ? "walk" : "stand"}`,
      frames: POSE_FRAMES,
      framesPerSecond: POSE_FRAMES,
      tracks: [...legs(pose, walking), ...poseTracks(pose, walking)],
    })),
  );
  return {
    name: "game-figure-v1",
    scale: 1,
    bones: [
      { name: "hips", parent: -1, pivot: [0, 0.44, 0] },
      { name: "chest", parent: HIPS, pivot: [0, 0.48, 0] },
      { name: "head", parent: CHEST, pivot: [0, 0.77, 0] },
      { name: "arm.l", parent: CHEST, pivot: [-0.205, 0.74, 0] },
      { name: "arm.r", parent: CHEST, pivot: [0.205, 0.74, 0] },
      { name: "thigh.l", parent: HIPS, pivot: [-0.08, 0.44, 0] },
      { name: "thigh.r", parent: HIPS, pivot: [0.08, 0.44, 0] },
      { name: "shin.l", parent: THIGH_L, pivot: [-0.08, 0.23, 0] },
      { name: "shin.r", parent: THIGH_R, pivot: [0.08, 0.23, 0] },
    ],
    parts: [
      { bone: HIPS, center: [0, 0.36, 0], size: [0.36, 0.2, 0.25], color: "tint" },
      { bone: HIPS, center: [0, 0.47, 0], size: [0.33, 0.05, 0.22], color: linen },
      { bone: CHEST, center: [0, 0.63, 0], size: [0.32, 0.28, 0.2], color: "tint" },
      { bone: HEAD, center: [0, 0.875, 0], size: [0.21, 0.21, 0.2], color: skin },
      { bone: HEAD, center: [0, 0.965, -0.015], size: [0.235, 0.07, 0.235], color: hair },
      { bone: ARM_L, center: [-0.205, 0.69, 0], size: [0.11, 0.13, 0.13], color: "tint" },
      { bone: ARM_R, center: [0.205, 0.69, 0], size: [0.11, 0.13, 0.13], color: "tint" },
      { bone: ARM_L, center: [-0.205, 0.54, 0], size: [0.08, 0.24, 0.09], color: skin },
      { bone: ARM_R, center: [0.205, 0.54, 0], size: [0.08, 0.24, 0.09], color: skin },
      { bone: THIGH_L, center: [-0.08, 0.33, 0], size: [0.11, 0.22, 0.12], color: skin },
      { bone: THIGH_R, center: [0.08, 0.33, 0], size: [0.11, 0.22, 0.12], color: skin },
      { bone: SHIN_L, center: [-0.08, 0.14, 0], size: [0.1, 0.2, 0.11], color: skin },
      { bone: SHIN_R, center: [0.08, 0.14, 0], size: [0.1, 0.2, 0.11], color: skin },
      { bone: SHIN_L, center: [-0.08, 0.025, 0.03], size: [0.11, 0.05, 0.18], color: sandal },
      { bone: SHIN_R, center: [0.08, 0.025, 0.03], size: [0.11, 0.05, 0.18], color: sandal },
    ],
    clips,
    tints: [],
  };
}
