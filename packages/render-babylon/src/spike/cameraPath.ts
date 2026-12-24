// Scripted camera path evaluation (pure). Between two keys every value is interpolated with
// smoothstep, so the camera eases in and out of each move.

import type { CameraKey } from "./sceneDescription.js";

export interface MutableCameraPose {
  gx: number;
  gy: number;
  zoom: number;
  headingDeg: number;
}

/** Writes the pose at path time `t` (seconds) into `out`. Times outside the path are clamped. */
export function evaluateCameraPath(keys: readonly CameraKey[], t: number, out: MutableCameraPose): void {
  const first = keys[0];
  const last = keys[keys.length - 1];
  if (!first || !last) {
    return;
  }
  let a = first;
  let b = last;
  if (t <= first.t) {
    b = first;
  } else if (t >= last.t) {
    a = last;
  } else {
    for (let i = 1; i < keys.length; i++) {
      const key = keys[i];
      const previous = keys[i - 1];
      if (key && previous && t <= key.t) {
        a = previous;
        b = key;
        break;
      }
    }
  }
  const span = b.t - a.t;
  const linear = span > 0 ? Math.min(1, Math.max(0, (t - a.t) / span)) : 0;
  const eased = linear * linear * (3 - 2 * linear);
  out.gx = a.gx + (b.gx - a.gx) * eased;
  out.gy = a.gy + (b.gy - a.gy) * eased;
  out.zoom = a.zoom + (b.zoom - a.zoom) * eased;
  out.headingDeg = a.headingDeg + (b.headingDeg - a.headingDeg) * eased;
}
