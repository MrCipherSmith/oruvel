// Orthographic camera with a fixed tilt and four headings 90 degrees apart (REN-M3). The
// engine's built-in camera inputs are removed; `CameraInput` below is the project's own.
//
// Zoom is one number: half of the visible height in world units. The four orthographic bounds
// are derived from it and the canvas aspect ratio.

import { ArcRotateCamera } from "@babylonjs/core/Cameras/arcRotateCamera.js";
import { Camera } from "@babylonjs/core/Cameras/camera.js";
import { Vector3 } from "@babylonjs/core/Maths/math.vector.js";
import type { Scene } from "@babylonjs/core/scene.js";

import type { MutableCameraPose } from "./cameraPath.js";
import type { CameraDescription, CameraPose } from "./sceneDescription.js";

const DEG = Math.PI / 180;
const CAMERA_DISTANCE = 400;

export class CameraRig {
  readonly camera: ArcRotateCamera;
  /** Current pose. Write through `setPose` or the goal methods. */
  readonly pose: MutableCameraPose;
  private readonly description: CameraDescription;
  private readonly mapSize: number;
  private readonly groundHeight: number;
  private zoomIndex: number;
  private goalZoom: number;
  private goalHeadingDeg: number;
  private aspect = 16 / 9;

  constructor(scene: Scene, description: CameraDescription, mapSize: number, groundHeight: number) {
    this.description = description;
    this.mapSize = mapSize;
    this.groundHeight = groundHeight;
    const shot = description.shot;
    this.pose = { gx: shot.gx, gy: shot.gy, zoom: shot.zoom, headingDeg: shot.headingDeg };
    this.zoomIndex = this.nearestZoomIndex(shot.zoom);
    this.goalZoom = shot.zoom;
    this.goalHeadingDeg = shot.headingDeg;
    const camera = new ArcRotateCamera(
      "city-camera",
      shot.headingDeg * DEG,
      description.tiltDeg * DEG,
      CAMERA_DISTANCE,
      new Vector3(shot.gx, groundHeight, shot.gy),
      scene,
    );
    camera.mode = Camera.ORTHOGRAPHIC_CAMERA;
    camera.minZ = 1;
    camera.maxZ = CAMERA_DISTANCE * 2.5;
    // Own input only (REN-M3): nothing of the built-in pointer, wheel or keyboard handling.
    camera.inputs.clear();
    this.camera = camera;
    this.apply();
  }

  /** Call when the canvas size changes. */
  setAspect(aspect: number): void {
    this.aspect = aspect;
    this.apply();
  }

  /** Jumps to a pose (harness, camera path). Also resets the eased goals. */
  setPose(pose: CameraPose): void {
    this.pose.gx = pose.gx;
    this.pose.gy = pose.gy;
    this.pose.zoom = pose.zoom;
    this.pose.headingDeg = pose.headingDeg;
    this.goalZoom = pose.zoom;
    this.goalHeadingDeg = pose.headingDeg;
    this.zoomIndex = this.nearestZoomIndex(pose.zoom);
    this.apply();
  }

  /** Moves the target along the screen axes by world-unit amounts measured on screen. */
  panScreen(right: number, up: number): void {
    const alpha = this.pose.headingDeg * DEG;
    // Horizontal view direction (from the camera towards the target) and the screen-right axis.
    const forwardX = -Math.cos(alpha);
    const forwardZ = -Math.sin(alpha);
    const rightX = forwardZ;
    const rightZ = -forwardX;
    // A step on the ground looks shorter on screen by cos(tilt).
    const depth = up / Math.cos(this.description.tiltDeg * DEG);
    this.pose.gx = Math.min(this.mapSize, Math.max(0, this.pose.gx + rightX * right + forwardX * depth));
    this.pose.gy = Math.min(this.mapSize, Math.max(0, this.pose.gy + rightZ * right + forwardZ * depth));
  }

  /** One fixed zoom step in (negative) or out (positive). */
  stepZoom(direction: number): void {
    const steps = this.description.zoomSteps;
    this.zoomIndex = Math.min(steps.length - 1, Math.max(0, this.zoomIndex + Math.sign(direction)));
    this.goalZoom = steps[this.zoomIndex] ?? this.goalZoom;
  }

  /** Quarter turn to the next (1) or previous (-1) heading. */
  stepHeading(direction: number): void {
    const base = this.description.headingsDeg[0] ?? 45;
    const index = Math.round((this.goalHeadingDeg - base) / 90) + Math.sign(direction);
    this.goalHeadingDeg = base + index * 90;
  }

  /** World units per CSS pixel at the current zoom. */
  unitsPerPixel(canvasHeight: number): number {
    return (2 * this.pose.zoom) / Math.max(1, canvasHeight);
  }

  /** Eases zoom and heading towards their goals. `dt` in seconds. */
  update(dt: number): void {
    const k = 1 - Math.exp(-dt * 10);
    this.pose.zoom += (this.goalZoom - this.pose.zoom) * k;
    this.pose.headingDeg += (this.goalHeadingDeg - this.pose.headingDeg) * k;
    if (Math.abs(this.goalHeadingDeg - this.pose.headingDeg) < 0.02) {
      this.pose.headingDeg = this.goalHeadingDeg;
    }
    if (Math.abs(this.goalZoom - this.pose.zoom) < 0.002) {
      this.pose.zoom = this.goalZoom;
    }
    this.apply();
  }

  private nearestZoomIndex(zoom: number): number {
    let best = 0;
    let bestDistance = Number.POSITIVE_INFINITY;
    this.description.zoomSteps.forEach((step, index) => {
      const distance = Math.abs(step - zoom);
      if (distance < bestDistance) {
        best = index;
        bestDistance = distance;
      }
    });
    return best;
  }

  private apply(): void {
    const camera = this.camera;
    camera.alpha = this.pose.headingDeg * DEG;
    camera.beta = this.description.tiltDeg * DEG;
    camera.radius = CAMERA_DISTANCE;
    camera.target.copyFromFloats(this.pose.gx, this.groundHeight, this.pose.gy);
    const halfHeight = this.pose.zoom;
    const halfWidth = halfHeight * this.aspect;
    camera.orthoTop = halfHeight;
    camera.orthoBottom = -halfHeight;
    camera.orthoLeft = -halfWidth;
    camera.orthoRight = halfWidth;
  }
}

export type ScrollMode = "zoom" | "pan";

/** What `CameraInput` needs from a camera rig; the game view's rig offers the same members. */
export interface CameraInputTarget {
  /** `zoom` is half of the visible height in world units. */
  readonly pose: { readonly zoom: number };
  panScreen(right: number, up: number): void;
  stepZoom(direction: number): void;
  stepHeading(direction: number): void;
  unitsPerPixel(canvasHeight: number): number;
}

/**
 * The project's own camera input: drag to pan, wheel or pinch to zoom in fixed steps, keys to
 * pan (arrows, WASD) and to turn (Q, E). With scroll mode "pan" a two-finger scroll moves the
 * view and only a pinch (wheel event with ctrlKey) zooms.
 */
export class CameraInput {
  scrollMode: ScrollMode;
  private readonly rig: CameraInputTarget;
  private readonly canvas: HTMLCanvasElement;
  private readonly keys = new Set<string>();
  private dragging = false;
  private lastX = 0;
  private lastY = 0;
  private wheelSum = 0;

  constructor(rig: CameraInputTarget, canvas: HTMLCanvasElement, scrollMode: ScrollMode) {
    this.rig = rig;
    this.canvas = canvas;
    this.scrollMode = scrollMode;
    canvas.addEventListener("pointerdown", this.onPointerDown);
    canvas.addEventListener("pointermove", this.onPointerMove);
    canvas.addEventListener("pointerup", this.onPointerUp);
    canvas.addEventListener("pointercancel", this.onPointerUp);
    canvas.addEventListener("wheel", this.onWheel, { passive: false });
    canvas.addEventListener("contextmenu", this.onContextMenu);
    window.addEventListener("keydown", this.onKeyDown);
    window.addEventListener("keyup", this.onKeyUp);
    window.addEventListener("blur", this.onBlur);
  }

  /** Applies held keys. `dt` in seconds. */
  update(dt: number): void {
    if (this.keys.size === 0) {
      return;
    }
    const speed = this.rig.pose.zoom * 1.4 * dt;
    let right = 0;
    let up = 0;
    if (this.keys.has("ArrowLeft") || this.keys.has("KeyA")) right -= speed;
    if (this.keys.has("ArrowRight") || this.keys.has("KeyD")) right += speed;
    if (this.keys.has("ArrowUp") || this.keys.has("KeyW")) up += speed;
    if (this.keys.has("ArrowDown") || this.keys.has("KeyS")) up -= speed;
    if (right !== 0 || up !== 0) {
      this.rig.panScreen(right, up);
    }
  }

  dispose(): void {
    const canvas = this.canvas;
    canvas.removeEventListener("pointerdown", this.onPointerDown);
    canvas.removeEventListener("pointermove", this.onPointerMove);
    canvas.removeEventListener("pointerup", this.onPointerUp);
    canvas.removeEventListener("pointercancel", this.onPointerUp);
    canvas.removeEventListener("wheel", this.onWheel);
    canvas.removeEventListener("contextmenu", this.onContextMenu);
    window.removeEventListener("keydown", this.onKeyDown);
    window.removeEventListener("keyup", this.onKeyUp);
    window.removeEventListener("blur", this.onBlur);
  }

  private readonly onPointerDown = (event: PointerEvent): void => {
    this.dragging = true;
    this.lastX = event.clientX;
    this.lastY = event.clientY;
    this.canvas.setPointerCapture(event.pointerId);
  };

  private readonly onPointerMove = (event: PointerEvent): void => {
    if (!this.dragging) {
      return;
    }
    const scale = this.rig.unitsPerPixel(this.canvas.clientHeight);
    // The ground follows the pointer: dragging right moves the view target to the left.
    this.rig.panScreen(-(event.clientX - this.lastX) * scale, (event.clientY - this.lastY) * scale);
    this.lastX = event.clientX;
    this.lastY = event.clientY;
  };

  private readonly onPointerUp = (event: PointerEvent): void => {
    this.dragging = false;
    if (this.canvas.hasPointerCapture(event.pointerId)) {
      this.canvas.releasePointerCapture(event.pointerId);
    }
  };

  private readonly onWheel = (event: WheelEvent): void => {
    event.preventDefault();
    // Browsers report a trackpad pinch as a wheel event with ctrlKey set.
    if (this.scrollMode === "pan" && !event.ctrlKey) {
      const scale = this.rig.unitsPerPixel(this.canvas.clientHeight);
      this.rig.panScreen(event.deltaX * scale, -event.deltaY * scale);
      return;
    }
    // Accumulate small deltas into fixed zoom steps.
    this.wheelSum += event.deltaY * (event.ctrlKey ? 4 : 1);
    const threshold = 60;
    while (Math.abs(this.wheelSum) >= threshold) {
      const direction = Math.sign(this.wheelSum);
      this.rig.stepZoom(direction);
      this.wheelSum -= direction * threshold;
    }
  };

  private readonly onContextMenu = (event: Event): void => {
    event.preventDefault();
  };

  private readonly onKeyDown = (event: KeyboardEvent): void => {
    if (event.repeat) {
      return;
    }
    if (event.code === "KeyQ") {
      this.rig.stepHeading(-1);
    } else if (event.code === "KeyE") {
      this.rig.stepHeading(1);
    } else if (event.code === "Equal" || event.code === "NumpadAdd") {
      this.rig.stepZoom(-1);
    } else if (event.code === "Minus" || event.code === "NumpadSubtract") {
      this.rig.stepZoom(1);
    } else {
      this.keys.add(event.code);
    }
  };

  private readonly onKeyUp = (event: KeyboardEvent): void => {
    this.keys.delete(event.code);
  };

  private readonly onBlur = (): void => {
    this.keys.clear();
    this.dragging = false;
  };
}
