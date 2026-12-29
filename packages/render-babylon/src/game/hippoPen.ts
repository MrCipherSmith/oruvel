// The pen with the hippos that dance when they are clicked (D_hippo_pen). For the picture only: the simulation knows nothing of
// it, and the shell says where it stands. Its own clock runs in real time, so that they dance in a paused town too;
// what they do between two dances stands still with the town like everything else.
//
// A view without a pen has no mesh for it, and a frame costs one question.

import type { Material } from "@babylonjs/core/Materials/material.js";
import type { Mesh } from "@babylonjs/core/Meshes/mesh.js";
import type { Scene } from "@babylonjs/core/scene.js";
import type { HippoPenDef } from "@rc/content";

import { ThinInstancer } from "../spike/thinInstancer.js";
import { footprintTop, type GroundField } from "./groundMath.js";
import { hippoBody, hippoHead, hippoJaw, hippoLeg, hippoPenGround, POOL } from "./hippoParts.js";
import { blendFrom, copyPose, dancing, dozing, newPose, nodding, placeHippo, resting } from "./hippoPose.js";
import { createSourceMesh } from "./instanceSet.js";

/** Where the animals stand from the middle of the pen (x east, z north), which way they look, and how deep they stand: the second bathes. */
const PLACES = [
  { x: -0.55, z: 0.42, yaw: 2.5, deep: 0 },
  { x: POOL.x, z: POOL.z - 0.04, yaw: 3.9, deep: 0.13 },
  { x: 0.18, z: -0.72, yaw: 1.2, deep: 0 },
] as const;
/** How near a click must be to the middle of an animal, in tiles as the screen shows them. */
const REACH = 0.55;

/** Seconds in which they go over from what a click found them at into what it makes them do. */
const TURN_OVER = 0.35;

type Projector = (x: number, y: number, z: number, out: [number, number]) => void;
interface Shapes { readonly ground: Mesh; readonly bodies: ThinInstancer; readonly heads: ThinInstancer; readonly jaws: ThinInstancer; readonly legs: ThinInstancer }

export class HippoPen {
  /** Less movement: they nod and stay on all fours. */
  calm = false;
  private place: { readonly x: number; readonly y: number } | null = null;
  private shapes: Shapes | null = null;
  /** Seconds since the dance or the rest began; below 0 for neither. */
  private at = -1;
  private tired = false;
  private clicks = 0;
  private readonly pose = newPose();
  /** Each animal's pose of the last frame, the one it had at the last click, and the seconds since that. */
  private readonly last = PLACES.map(newPose);
  private readonly before = PLACES.map(newPose);
  private since = TURN_OVER;
  private readonly spot: [number, number] = [0, 0];

  constructor(private readonly scene: Scene, private readonly material: Material, private readonly field: GroundField, private readonly def: HippoPenDef) {}

  get shown(): boolean {
    return this.place !== null;
  }

  /** What they do now. */
  get doing(): "none" | "dozing" | "dancing" | "resting" {
    return this.place === null ? "none" : this.at < 0 ? "dozing" : this.tired ? "resting" : "dancing";
  }

  /** The tiles under the pen, corners inclusive, or null. */
  get tiles(): { readonly x0: number; readonly y0: number; readonly x1: number; readonly y1: number } | null {
    const { place, def } = this;
    return place === null ? null : { x0: place.x, y0: place.y, x1: place.x + def.side - 1, y1: place.y + def.side - 1 };
  }

  put(place: { readonly x: number; readonly y: number } | null): void {
    this.place = place === null ? null : { x: place.x, y: place.y };
    this.at = -1;
    this.tired = false;
    this.clicks = 0;
    const shapes = this.shapes ?? (place === null ? null : this.build());
    if (shapes === null) return;
    shapes.ground.setEnabled(place !== null);
    for (const part of [shapes.bodies, shapes.heads, shapes.jaws, shapes.legs]) part.mesh.setEnabled(place !== null);
    if (place === null) return;
    const middle = this.middle();
    shapes.ground.position.set(middle.x, middle.y, middle.z);
  }

  /** A click on them: they dance, anew if they dance already; after too many they sit down, and take no notice till they have rested. */
  cheer(): void {
    if (this.place === null || (this.tired && this.at >= 0)) return;
    this.clicks = this.at < 0 ? 1 : this.clicks + 1;
    this.last.forEach((pose, i) => copyPose(pose, this.before[i] ?? pose));
    this.since = 0;
    if (this.clicks >= this.def.tiredClicks) {
      this.tired = true;
      this.at = 0;
      return;
    }
    // Who is on their hind legs already goes on from there and does not get up twice.
    this.at = this.at < 0 ? 0 : Math.min(this.at, 0.6 + this.latest);
  }

  /** `dt`: real seconds since the last frame; `time`: seconds of the town's picture; the viewer's place in the world. */
  update(dt: number, time: number, viewerX: number, viewerZ: number): void {
    const { shapes, def, pose } = this;
    if (this.place === null || shapes === null) return;
    const length = this.tired ? def.rest : def.dance;
    if (this.at >= 0) {
      this.at += dt;
      if (this.at >= length + this.latest) {
        this.at = -1;
        this.tired = false;
        this.clicks = 0;
      }
    }
    this.since += dt;
    const middle = this.middle();
    def.sizes.forEach((size, i) => {
      const spot = PLACES[i] ?? PLACES[0];
      const at = this.at < 0 ? -1 : this.at - i * def.late;
      dozing(time, i, pose);
      if (this.calm) nodding(at, length, pose);
      else if (this.tired) resting(at, length, pose);
      else dancing(at, length, pose);
      const [last, before] = [this.last[i], this.before[i]];
      if (before !== undefined) blendFrom(before, this.since / TURN_OVER, pose);
      if (last !== undefined) copyPose(pose, last);
      const [x, z] = [middle.x + spot.x, middle.z + spot.z];
      // The shorter way round to the player.
      const away = Math.atan2(viewerX - x, viewerZ - z) - spot.yaw;
      const turn = Math.atan2(Math.sin(away), Math.cos(away));
      placeHippo(
        pose, { x, y: middle.y - spot.deep * (1 - 0.6 * pose.upright), z, yaw: spot.yaw + turn * pose.towards, size }, i,
        shapes.bodies.matrices, shapes.heads.matrices, shapes.jaws.matrices, shapes.legs.matrices,
      );
    });
    for (const part of [shapes.bodies, shapes.heads, shapes.jaws, shapes.legs]) part.commit();
  }

  /** Whether one of the animals is drawn under a point of the screen. */
  under(clientX: number, clientY: number, project: Projector): boolean {
    if (this.place === null) return false;
    const { spot, def } = this;
    const middle = this.middle();
    return def.sizes.some((size, i) => {
      const place = PLACES[i] ?? PLACES[0];
      const [x, y, z] = [middle.x + place.x, middle.y + 0.4 * size, middle.z + place.z];
      project(x, y, z, spot);
      const [atX, atY] = spot;
      project(x, y + 1, z, spot);
      // A standing length is seen at the slant; the reach is counted by it.
      return Math.hypot(clientX - atX, clientY - atY) <= Math.abs(atY - spot[1]) * REACH * (0.5 + size / 2);
    });
  }

  private get latest(): number {
    return (this.def.sizes.length - 1) * this.def.late;
  }

  private middle(): { readonly x: number; readonly y: number; readonly z: number } {
    const { field, def: { side } } = this;
    const { x, y } = this.place ?? { x: 0, y: 0 };
    return { x: x + side / 2, y: footprintTop(field, x, y, side, side), z: field.height - y - side / 2 };
  }

  private build(): Shapes {
    const count = this.def.sizes.length;
    const part = (name: string, geometry: ReturnType<typeof hippoBody>, each: number): ThinInstancer => {
      const mesh = createSourceMesh(this.scene, name, geometry, this.material);
      // Its instances move in every frame: the bounds of the first would hide the others.
      mesh.alwaysSelectAsActiveMesh = true;
      const instancer = new ThinInstancer(mesh, count * each);
      instancer.count = count * each;
      return instancer;
    };
    this.shapes = {
      ground: createSourceMesh(this.scene, "hippo-pen", hippoPenGround(this.def.side), this.material),
      bodies: part("hippo-body", hippoBody(), 1), heads: part("hippo-head", hippoHead(), 1), jaws: part("hippo-jaw", hippoJaw(), 1), legs: part("hippo-leg", hippoLeg(), 4),
    };
    return this.shapes;
  }
}
