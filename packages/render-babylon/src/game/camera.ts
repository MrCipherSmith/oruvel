// The city camera (REN-M3): orthographic, fixed tilt, four headings 90 degrees apart, fixed
// zoom steps. Zoom steps are whole screen pixels per world unit (docs/style-guide.md), so the
// orthographic bounds follow from the canvas height. The engine's own camera inputs are
// removed; the spike's `CameraInput` drives this rig through `CameraInputTarget`.
//
// Heading: the compass angle of the camera as seen from the target, in degrees from east
// towards north (the spike's convention). At 315 the eye stands in the south-east and looks
// north-west, so the south faces of buildings, where the kit puts their fronts, are in view.
//
// The rig also gives the pointer ray in plain numbers, for picking against the height field.

import { ArcRotateCamera } from "@babylonjs/core/Cameras/arcRotateCamera.js";
import { Camera } from "@babylonjs/core/Cameras/camera.js";
import { Vector3 } from "@babylonjs/core/Maths/math.vector.js";
import type { Scene } from "@babylonjs/core/scene.js";

import type { CameraInputTarget } from "../spike/cameraRig.js";

const DEG = Math.PI / 180;
const CAMERA_DISTANCE = 400;

/** Angle between the view direction and straight down (style guide: 55 degrees). */
export const CAMERA_TILT_DEG = 55;
export const CAMERA_HEADINGS_DEG: readonly number[] = [45, 135, 225, 315];
/** The heading that shows building fronts. */
export const DEFAULT_HEADING_DEG = 315;
/** Screen pixels per world unit, far to near (style guide). */
export const ZOOM_STEPS_PIXELS_PER_UNIT: readonly number[] = [16, 24, 36, 54, 81, 120];
export const DEFAULT_ZOOM_STEP = 2;

export interface PointerRay {
  ox: number;
  oy: number;
  oz: number;
  dx: number;
  dy: number;
  dz: number;
}

export class GameCamera implements CameraInputTarget {
  readonly camera: ArcRotateCamera;
  /** World-space pose; `zoom` is half of the visible height in world units. */
  readonly pose = { x: 0, z: 0, zoom: 10, headingDeg: DEFAULT_HEADING_DEG };
  zoomStep = DEFAULT_ZOOM_STEP;
  /** Height of the ground the camera aims at, in world units. */
  groundHeight = 0;
  private pixelsPerUnit = ZOOM_STEPS_PIXELS_PER_UNIT[DEFAULT_ZOOM_STEP] ?? 36;
  private goalPixelsPerUnit = this.pixelsPerUnit;
  private goalHeadingDeg = DEFAULT_HEADING_DEG;
  /** Off: zoom and heading go to their goals at once (the calm picture). */
  eased = true;
  /** Pixels right of and above the middle of the view that a zoom in progress keeps in place. */
  private anchorRight = 0;
  private anchorUp = 0;
  private viewWidth = 1280;
  private viewHeight = 720;
  private readonly mapWidth: number;
  private readonly mapDepth: number;

  constructor(scene: Scene, mapWidth: number, mapDepth: number) {
    this.mapWidth = mapWidth;
    this.mapDepth = mapDepth;
    this.pose.x = mapWidth / 2;
    this.pose.z = mapDepth / 2;
    const camera = new ArcRotateCamera("city-camera", DEFAULT_HEADING_DEG * DEG, CAMERA_TILT_DEG * DEG, CAMERA_DISTANCE, new Vector3(this.pose.x, 0, this.pose.z), scene);
    camera.mode = Camera.ORTHOGRAPHIC_CAMERA;
    camera.minZ = 1;
    camera.maxZ = CAMERA_DISTANCE * 2.5;
    // Own input only (REN-M3): nothing of the built-in pointer, wheel or keyboard handling.
    camera.inputs.clear();
    this.camera = camera;
    this.apply();
  }

  /** Call when the canvas size changes; sizes in CSS pixels. */
  setViewSize(width: number, height: number): void {
    this.viewWidth = Math.max(1, width);
    this.viewHeight = Math.max(1, height);
    this.apply();
  }

  /** Jumps to a place, zoom step and heading without easing. Missing fields stay as they are. */
  jump(x: number | undefined, z: number | undefined, zoomStep: number | undefined, headingDeg: number | undefined): void {
    if (x !== undefined) this.pose.x = Math.min(this.mapWidth, Math.max(0, x));
    if (z !== undefined) this.pose.z = Math.min(this.mapDepth, Math.max(0, z));
    if (zoomStep !== undefined) {
      this.zoomStep = Math.min(ZOOM_STEPS_PIXELS_PER_UNIT.length - 1, Math.max(0, Math.round(zoomStep)));
      this.goalPixelsPerUnit = ZOOM_STEPS_PIXELS_PER_UNIT[this.zoomStep] ?? this.goalPixelsPerUnit;
      this.pixelsPerUnit = this.goalPixelsPerUnit;
    }
    if (headingDeg !== undefined) {
      this.goalHeadingDeg = headingDeg;
      this.pose.headingDeg = headingDeg;
    }
    this.apply();
  }

  panScreen(right: number, up: number): void {
    const alpha = this.pose.headingDeg * DEG;
    // Horizontal view direction (from the camera towards the target) and the screen-right axis.
    const forwardX = -Math.cos(alpha);
    const forwardZ = -Math.sin(alpha);
    // A step on the ground looks shorter on screen by cos(tilt).
    const depth = up / Math.cos(CAMERA_TILT_DEG * DEG);
    this.pose.x = Math.min(this.mapWidth, Math.max(0, this.pose.x + forwardZ * right + forwardX * depth));
    this.pose.z = Math.min(this.mapDepth, Math.max(0, this.pose.z - forwardX * right + forwardZ * depth));
  }

  /**
   * One fixed zoom step out (positive) or in (negative). The ground under the anchor, given in
   * pixels right of and above the middle of the view, stays under it while the zoom eases.
   */
  stepZoom(direction: number, anchorRight = 0, anchorUp = 0): void {
    this.anchorRight = anchorRight;
    this.anchorUp = anchorUp;
    this.zoomStep = Math.min(ZOOM_STEPS_PIXELS_PER_UNIT.length - 1, Math.max(0, this.zoomStep - Math.sign(direction)));
    this.goalPixelsPerUnit = ZOOM_STEPS_PIXELS_PER_UNIT[this.zoomStep] ?? this.goalPixelsPerUnit;
  }

  /** Quarter turn to the next (1) or previous (-1) heading. */
  stepHeading(direction: number): void {
    const base = CAMERA_HEADINGS_DEG[0] ?? 45;
    const index = Math.round((this.goalHeadingDeg - base) / 90) + Math.sign(direction);
    this.goalHeadingDeg = base + index * 90;
  }

  unitsPerPixel(canvasHeight: number): number {
    return (2 * this.pose.zoom) / Math.max(1, canvasHeight);
  }

  /** True while zoom or heading are still easing towards their goals. */
  get moving(): boolean {
    return this.pixelsPerUnit !== this.goalPixelsPerUnit || this.pose.headingDeg !== this.goalHeadingDeg;
  }

  /** Eases zoom and heading towards their goals. `dt` in seconds. */
  update(dt: number): void {
    const k = this.eased ? 1 - Math.exp(-dt * 10) : 1;
    const before = this.pixelsPerUnit;
    this.pixelsPerUnit += (this.goalPixelsPerUnit - this.pixelsPerUnit) * k;
    this.pose.headingDeg += (this.goalHeadingDeg - this.pose.headingDeg) * k;
    if (Math.abs(this.goalHeadingDeg - this.pose.headingDeg) < 0.02) {
      // Keep the stored heading inside one turn once the turn has ended.
      this.goalHeadingDeg = ((this.goalHeadingDeg % 360) + 360) % 360;
      this.pose.headingDeg = this.goalHeadingDeg;
    }
    if (Math.abs(this.goalPixelsPerUnit - this.pixelsPerUnit) < 0.01) {
      this.pixelsPerUnit = this.goalPixelsPerUnit;
    }
    if (this.pixelsPerUnit !== before) {
      const shrink = 1 / before - 1 / this.pixelsPerUnit;
      this.panScreen(this.anchorRight * shrink, this.anchorUp * shrink);
    }
    this.apply();
  }

  /**
   * The ray under a pointer position given in CSS pixels from the canvas's top-left corner.
   * Orthographic: every ray has the view direction; only its origin moves across the screen.
   */
  pointerRay(cssX: number, cssY: number, out: PointerRay): void {
    const alpha = this.pose.headingDeg * DEG;
    const beta = CAMERA_TILT_DEG * DEG;
    // Unit vector from the target to the eye, and the screen axes in the world.
    const ex = Math.cos(alpha) * Math.sin(beta);
    const ey = Math.cos(beta);
    const ez = Math.sin(alpha) * Math.sin(beta);
    const rightX = -Math.sin(alpha);
    const rightZ = Math.cos(alpha);
    const upX = -Math.cos(alpha) * Math.cos(beta);
    const upY = Math.sin(beta);
    const upZ = -Math.sin(alpha) * Math.cos(beta);
    const halfHeight = this.pose.zoom;
    const halfWidth = (halfHeight * this.viewWidth) / this.viewHeight;
    const sx = ((2 * cssX) / this.viewWidth - 1) * halfWidth;
    const sy = (1 - (2 * cssY) / this.viewHeight) * halfHeight;
    out.ox = this.pose.x + rightX * sx + upX * sy + ex * CAMERA_DISTANCE;
    out.oy = this.groundHeight + upY * sy + ey * CAMERA_DISTANCE;
    out.oz = this.pose.z + rightZ * sx + upZ * sy + ez * CAMERA_DISTANCE;
    out.dx = -ex;
    out.dy = -ey;
    out.dz = -ez;
  }

  private apply(): void {
    const camera = this.camera;
    camera.alpha = this.pose.headingDeg * DEG;
    camera.beta = CAMERA_TILT_DEG * DEG;
    camera.radius = CAMERA_DISTANCE;
    camera.target.copyFromFloats(this.pose.x, this.groundHeight, this.pose.z);
    const halfHeight = this.viewHeight / (2 * this.pixelsPerUnit);
    const halfWidth = (halfHeight * this.viewWidth) / this.viewHeight;
    this.pose.zoom = halfHeight;
    camera.orthoTop = halfHeight;
    camera.orthoBottom = -halfHeight;
    camera.orthoLeft = -halfWidth;
    camera.orthoRight = halfWidth;
  }
}
