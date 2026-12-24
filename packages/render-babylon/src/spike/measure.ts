// Measurement harness for S1 (M0-20): plays the scripted camera path and records frame times
// and draw calls. Frame time is the time between the starts of two consecutive frames, so it
// includes waiting for the display. Buffers are sized before the run; the per-frame callback
// does not allocate.

import { evaluateCameraPath, type MutableCameraPose } from "./cameraPath.js";
import { percentile, summarizeFrameTimes, type FrameSummary } from "./frameStats.js";
import type { SpikeSceneDescription } from "./sceneDescription.js";
import type { SpikeView } from "./spikeView.js";

export interface MeasureOptions {
  /** Real seconds one pass over the 60 s path takes. 60 = full run, about 10 = smoke run. */
  readonly passSeconds: number;
  /** Total real seconds. Longer than `passSeconds` repeats the path (soak). */
  readonly totalSeconds: number;
}

export interface MeasureResult {
  readonly scene: string;
  readonly passSeconds: number;
  readonly totalSeconds: number;
  readonly frameTime: FrameSummary;
  /** Largest frame time after the first 5 seconds of the run (S1 "no frame over 100 ms"). */
  readonly maxFrameAfter5sMs: number;
  /** JavaScript time spent in one frame (scene update plus draw submission), without waiting. */
  readonly cpuFrame: FrameSummary;
  readonly drawCalls: { readonly min: number; readonly median: number; readonly max: number };
  readonly triangles: { readonly median: number; readonly max: number };
  /** p95 frame time per full minute of the run; shows drift in a soak. */
  readonly p95PerMinuteMs: readonly number[];
  readonly thinInstanceSetBufferCalls: number;
  readonly buildingInstances: number;
  readonly walkerInstances: number;
  readonly walkerTechnique: string;
  readonly renderWidth: number;
  readonly renderHeight: number;
}

export function runCameraPath(view: SpikeView, description: SpikeSceneDescription, options: MeasureOptions): Promise<MeasureResult> {
  const path = description.camera.path;
  const capacity = Math.ceil(options.totalSeconds * 250) + 1024;
  const frameTimes = new Float32Array(capacity);
  const frameAt = new Float32Array(capacity);
  const cpuTimes = new Float32Array(capacity);
  const drawCalls = new Uint16Array(capacity);
  const triangles = new Uint32Array(capacity);
  const pose: MutableCameraPose = { gx: 0, gy: 0, zoom: 1, headingDeg: 0 };
  let count = 0;
  let startMs = -1;

  return new Promise((resolve) => {
    view.cameraDriven = true;
    view.onFrame = (frameMs, nowMs) => {
      if (startMs < 0) {
        // The first callback only starts the clock: its frame time belongs to the time before.
        startMs = nowMs;
      } else if (count < capacity) {
        // Stats still hold the numbers of the frame that just ended.
        frameTimes[count] = frameMs;
        frameAt[count] = nowMs - startMs;
        cpuTimes[count] = view.stats.cpuFrameMs;
        drawCalls[count] = view.stats.drawCalls;
        triangles[count] = view.stats.triangles;
        count++;
      }
      const elapsed = (nowMs - startMs) / 1000;
      if (elapsed >= options.totalSeconds) {
        view.onFrame = null;
        view.cameraDriven = false;
        resolve(finish());
        return;
      }
      const pathTime = ((elapsed % options.passSeconds) / options.passSeconds) * path.durationSeconds;
      evaluateCameraPath(path.keys, pathTime, pose);
      view.setCameraPose(pose);
    };
  });

  function finish(): MeasureResult {
    let maxAfter5s = 0;
    for (let i = 0; i < count; i++) {
      if ((frameAt[i] ?? 0) > 5000 && (frameTimes[i] ?? 0) > maxAfter5s) {
        maxAfter5s = frameTimes[i] ?? 0;
      }
    }
    const p95PerMinute: number[] = [];
    const minutes = Math.floor(options.totalSeconds / 60);
    let cursor = 0;
    for (let minute = 0; minute < minutes; minute++) {
      const begin = cursor;
      while (cursor < count && (frameAt[cursor] ?? 0) < (minute + 1) * 60000) {
        cursor++;
      }
      const sorted = Float32Array.from(frameTimes.subarray(begin, cursor)).sort();
      p95PerMinute.push(Math.round(percentile(sorted, 95) * 100) / 100);
    }
    const sortedDraws = Uint16Array.from(drawCalls.subarray(0, count)).sort();
    const sortedTriangles = Uint32Array.from(triangles.subarray(0, count)).sort();
    return {
      scene: description.name,
      passSeconds: options.passSeconds,
      totalSeconds: options.totalSeconds,
      frameTime: summarizeFrameTimes(frameTimes, count),
      maxFrameAfter5sMs: Math.round(maxAfter5s * 100) / 100,
      cpuFrame: summarizeFrameTimes(cpuTimes, count),
      drawCalls: {
        min: sortedDraws[0] ?? 0,
        median: percentile(sortedDraws, 50),
        max: sortedDraws[sortedDraws.length - 1] ?? 0,
      },
      triangles: { median: percentile(sortedTriangles, 50), max: sortedTriangles[sortedTriangles.length - 1] ?? 0 },
      p95PerMinuteMs: p95PerMinute,
      thinInstanceSetBufferCalls: view.stats.thinInstanceSetBufferCalls,
      buildingInstances: view.stats.buildingInstances,
      walkerInstances: view.stats.walkerInstances,
      walkerTechnique: view.stats.walkerTechnique,
      renderWidth: view.stats.renderWidth,
      renderHeight: view.stats.renderHeight,
    };
  }
}
