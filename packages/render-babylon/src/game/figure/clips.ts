// The clips of the people, worked out once into rows of matrices (pure): one row per frame, one
// matrix per bone. The shader reads the rows from a texture and the processor reads the same
// numbers to place what people carry. Both builds, adult and child, share one table.

import { FIGURE_GAITS, type FigureBuild, type FigureGait, type FigureGaitName, type FiguresDef } from "@rc/content";

import { FOREARM_R, rigOf } from "./body.js";
import { handAt, SWING_COUNT, swingsOf, type Held, type StandClip } from "./carry.js";
import {
  dipPose, HOE_TILT, hoePose, lampPose, offerPose, reapPose, seedPose, servePose, setDownPose, sitPose, standPose, stoopDepth, STYLES, talkPose, tastePose, tendPose, walkPose, watchPose, type Style, type Tool,
} from "./gait.js";
import { emptyPose, movePoint, multiply, rowLength, skinMatrices, turnAndShift, type Pose, type Rig } from "./rig.js";

export interface Clip {
  readonly name: string;
  readonly build: FigureBuild;
  readonly frames: number;
  readonly firstRow: number;
  /** Body heights covered by one loop; 0 for a clip that stands. */
  readonly stride: number;
  /** Ticks of one loop of a standing clip. */
  readonly ticks: number;
}

export interface ClipTable {
  readonly rigs: Readonly<Record<FigureBuild, Rig>>;
  readonly clips: readonly Clip[];
  /** All rows, `rowLength` numbers each; bones of both builds are the same in number and order. */
  readonly rows: Float32Array;
  readonly rowCount: number;
  readonly rowLength: number;
  /** Per row, per swing, two angles in radians: forward and to the side. */
  readonly swings: Float32Array;
  /** Per row the matrix of the tool at work (the hoe, or the sickle in the right hand). */
  readonly tools: Float32Array;
}

/** The styles whose arms are busy with a load: they take the loaded gait. */
const LOADED = new Set<Style>(["tray", "head", "shoulder", "arms", "yoke", "push", "pull"]);
const WALK_FRAMES = 32;
const STAND_FRAMES = 48;
/** The guests' own moments are slow: fewer rows, for the table has an end. */
const GUEST_FRAMES = 36;
/** Who sits hardly moves: a frame every quarter of a second is enough, for the layer goes evenly from one to the next. */
const SIT_FRAMES = 22;
/** For the swing of hung things: the pace of a walker in body heights a second at 1x. */
const PACE = 1.3;
const TICKS_PER_SECOND = 10;

/** Which gait a build takes with its arms in a style, at a pace in body heights a second: the hurried one when the steps of the other would scurry. */
export function gaitFor(figures: FiguresDef, build: FigureBuild, style: Style, pace: number): FigureGaitName {
  const [calm, hurried]: readonly [FigureGaitName, FigureGaitName] = build === "child" ? ["childWalk", "childRun"] : LOADED.has(style) ? ["loaded", "loadedHurry"] : ["walk", "hurry"];
  const gait = figures.gaits[calm];
  return pace / gait.stride > gait.loopsMax ? hurried : calm;
}

export const walkName = (gait: FigureGaitName, style: Style): string => `${gait}-${style}`;
export type StandName = StandClip | "talk";
export const standName = (build: FigureBuild, stand: StandName, style: Style): string => (stand === "stand" ? `${build}-stand-${style}` : `${build}-${stand}`);

interface Plan {
  readonly name: string;
  readonly build: FigureBuild;
  readonly frames: number;
  readonly stride: number;
  readonly ticks: number;
  readonly pose: (t: number, pose: Pose, tool: Tool) => void;
  /** 1 where a hung jar stands on the ground and cannot swing. */
  readonly still?: (t: number) => number;
}

function plansOf(figures: FiguresDef): Plan[] {
  const plans: Plan[] = [];
  for (const name of FIGURE_GAITS) {
    const gait: FigureGait = figures.gaits[name];
    const build: FigureBuild = name.startsWith("child") ? "child" : "adult";
    const loaded = name.startsWith("loaded");
    const m = figures.measures[build];
    for (const style of STYLES) {
      if (build === "child" ? style !== "free" : LOADED.has(style) !== loaded) continue;
      // More turn in the shoulders under a pole, so that its ends go to and fro and the jars answer.
      const used = style === "yoke" ? { ...gait, twist: gait.twist * 1.7 } : gait;
      plans.push({ name: walkName(name, style), build, frames: WALK_FRAMES, stride: gait.stride, ticks: 0, pose: (t, pose) => { walkPose(m, used, t, style, pose); } });
    }
  }
  const { adult, child } = figures.measures;
  const stand = (name: string, build: FigureBuild, ticks: number, pose: Plan["pose"], still?: Plan["still"], frames = STAND_FRAMES): void => {
    plans.push({ name, build, frames, stride: 0, ticks, pose, ...(still === undefined ? {} : { still }) });
  };
  for (const style of STYLES) stand(standName("adult", "stand", style), "adult", 44, (t, pose) => { standPose(adult, t, style, pose); });
  stand("adult-talk", "adult", 40, (t, pose) => { talkPose(adult, t, pose); });
  stand("adult-watch", "adult", 64, (t, pose) => { watchPose(adult, t, pose); });
  stand("adult-serve", "adult", 46, (t, pose) => { servePose(adult, t, pose); });
  stand("adult-setDown", "adult", 64, (t, pose) => { setDownPose(adult, t, pose); }, stoopDepth);
  stand("adult-dip", "adult", 56, (t, pose) => { dipPose(adult, t, pose); });
  stand("adult-hoe", "adult", 18, (t, pose, tool) => { hoePose(adult, t, pose, tool); });
  stand("adult-reap", "adult", 36, (t, pose, tool) => { reapPose(adult, t, pose, tool); });
  for (const [name, ticks, pose] of [["greetLamp", 90, lampPose], ["greetSeed", 80, seedPose], ["tend", 70, tendPose], ["offer", 76, offerPose], ["taste", 84, tastePose]] as const) {
    stand(standName("adult", name, "free"), "adult", ticks, (t, out) => { pose(adult, t, out); }, undefined, GUEST_FRAMES);
  }
  stand("adult-sit", "adult", 90, (t, pose) => { sitPose(adult, t, pose); }, undefined, SIT_FRAMES);
  stand(standName("child", "stand", "free"), "child", 30, (t, pose) => { standPose(child, t, "free", pose); });
  stand("child-talk", "child", 26, (t, pose) => { talkPose(child, t, pose); });
  return plans;
}

/** Gravity in body heights per second squared, for a body of 1.7 m. */
const GRAVITY = 9.81 / 1.7;

/**
 * The swing of a pendulum whose top follows `path` (z and x per frame, one loop of `seconds`):
 * the steady answer after some loops, as two angles per frame.
 */
function swingOf(path: Float32Array, frames: number, seconds: number, length: number, gain: number, out: Float32Array, start: number, stride: number): void {
  const steps = 16;
  const frameTime = seconds / frames;
  const dt = frameTime / steps;
  const at = (frame: number, axis: number): number => path[((frame + frames) % frames) * 2 + axis] ?? 0;
  for (let axis = 0; axis < 2; axis++) {
    let angle = 0;
    let speed = 0;
    for (let frame = 0; frame < frames * 10; frame++) {
      const f = frame % frames;
      // The top's acceleration between this frame and the next, by differences.
      const push = (at(f + 1, axis) - 2 * at(f, axis) + at(f - 1, axis)) / (frameTime * frameTime);
      for (let step = 0; step < steps; step++) {
        speed += (-(GRAVITY / length) * Math.sin(angle) - 1.6 * speed - (push / length) * Math.cos(angle)) * dt;
        angle += speed * dt;
      }
      out[start + f * stride + axis] = Math.max(-0.4, Math.min(0.4, angle * gain));
    }
  }
}

export function bakeClips(figures: FiguresDef): ClipTable {
  const rigs = { adult: rigOf(figures.measures.adult), child: rigOf(figures.measures.child) };
  const length = rowLength(rigs.adult);
  const plans = plansOf(figures);
  const rowCount = plans.reduce((sum, plan) => sum + plan.frames, 0);
  const rows = new Float32Array(rowCount * length);
  const swingStride = SWING_COUNT * 2;
  const swings = new Float32Array(rowCount * swingStride);
  const tools = new Float32Array(rowCount * 16);
  const pose = emptyPose(rigs.adult);
  const world = new Float32Array(length);
  const point: [number, number, number] = [0, 0, 0];
  const clips: Clip[] = [];
  let firstRow = 0;
  for (const plan of plans) {
    const { frames } = plan;
    const tool: Tool = { tilt: HOE_TILT, y: 0, z: 0, hand: null };
    for (let frame = 0; frame < frames; frame++) {
      plan.pose(frame / frames, pose, tool);
      skinMatrices(rigs[plan.build], pose, world, rows, (firstRow + frame) * length);
      if (tool.hand !== null) {
        const [x, y, z] = handAt(figures.measures[plan.build], 1);
        movePoint(rows, (firstRow + frame) * length + FOREARM_R * 16, x, y, z, point);
        turnAndShift(0, 0, tool.hand.roll, 0, 0, 0, rolled, 0);
        turnAndShift(tool.hand.pitch, tool.hand.yaw, 0, point[0], point[1], point[2], joined, 0);
        multiply(rolled, 0, joined, 0, tools, (firstRow + frame) * 16);
        continue;
      }
      // The handle leans back towards the hands: the model has its own lean already.
      turnAndShift(HOE_TILT - tool.tilt, 0, 0, 0.015, tool.y, tool.z, tools, (firstRow + frame) * 16);
    }
    const seconds = plan.stride > 0 ? plan.stride / PACE : plan.ticks / TICKS_PER_SECOND;
    swingsOf(figures.measures.adult).forEach((swing, index) => {
      const path = new Float32Array(frames * 2);
      for (let frame = 0; frame < frames; frame++) {
        movePoint(rows, (firstRow + frame) * length + swing.bone * 16, swing.at[0], swing.at[1], swing.at[2], point);
        path[frame * 2] = point[2];
        path[frame * 2 + 1] = point[0];
      }
      swingOf(path, frames, seconds, swing.length, swing.gain, swings, firstRow * swingStride + index * 2, swingStride);
    });
    if (plan.still !== undefined) {
      for (let frame = 0; frame < frames; frame++) {
        const free = 1 - Math.min(1, plan.still(frame / frames) * 1.5);
        for (let i = 0; i < swingStride; i++) swings[(firstRow + frame) * swingStride + i] = (swings[(firstRow + frame) * swingStride + i] ?? 0) * free;
      }
    }
    clips.push({ name: plan.name, build: plan.build, frames, firstRow, stride: plan.stride, ticks: plan.ticks });
    firstRow += frames;
  }
  return { rigs, clips, rows, rowCount, rowLength: length, swings, tools };
}

const rolled = new Float32Array(16);
const joined = new Float32Array(16);
const point: [number, number, number] = [0, 0, 0];

/** Where a held thing is in one row, as a matrix in the figure's own frame (feet at 0, one unit tall). `out` may not be shared with the table. */
export function heldMatrix(table: ClipTable, thing: Held, row: number, out: Float32Array): void {
  const bone = row * table.rowLength + thing.bone * 16;
  const [x, y, z] = thing.at;
  switch (thing.attach) {
    case "rigid":
      turnAndShift(0, 0, 0, x, y, z, joined, 0);
      multiply(joined, 0, table.rows, bone, out, 0);
      return;
    case "tool":
      for (let i = 0; i < 16; i++) out[i] = table.tools[row * 16 + i] ?? 0;
      return;
    case "ground":
      // With a drop of 1 the place is fixed beside the feet; else it is under the hand.
      if (thing.drop > 0) turnAndShift(0, 0, 0, x, 0, z, out, 0);
      else {
        movePoint(table.rows, bone, x, y, z, point);
        turnAndShift(0, 0, 0, point[0], 0, point[2], out, 0);
      }
      return;
    case "upright":
      movePoint(table.rows, bone, x, y, z, point);
      // A staff touches the ground at the lowest point of its way and never goes into it.
      turnAndShift(0, 0, 0, point[0], Math.max(0, point[1] - thing.drop), point[2], out, 0);
      return;
    case "hang": {
      movePoint(table.rows, bone, x, y, z, point);
      const swing = row * SWING_COUNT * 2 + thing.swing * 2;
      const down = point[1] <= thing.drop;
      // Forward is a turn about x against the usual sense, sideways a turn about z.
      turnAndShift(down ? 0 : -(table.swings[swing] ?? 0), 0, down ? 0 : (table.swings[swing + 1] ?? 0), point[0], Math.max(thing.drop, point[1]), point[2], out, 0);
    }
  }
}
