// Dev statistics overlay (REN-M13): live frame time, draw calls and instance counts. Text is
// rebuilt four times a second from a ring buffer that is filled without allocating.

import type { SpikeStats } from "@rc/render-babylon/spike";

const WINDOW = 240;

export class StatsOverlay {
  private readonly element: HTMLElement;
  private readonly ring = new Float32Array(WINDOW);
  private readonly scratch = new Float32Array(WINDOW);
  private filled = 0;
  private cursor = 0;
  private lastText = 0;

  constructor(element: HTMLElement) {
    this.element = element;
    element.hidden = false;
  }

  /** Call once per frame. */
  sample(frameMs: number, nowMs: number, stats: SpikeStats, sceneName: string): void {
    this.ring[this.cursor] = frameMs;
    this.cursor = (this.cursor + 1) % WINDOW;
    this.filled = Math.min(WINDOW, this.filled + 1);
    if (nowMs - this.lastText < 250) {
      return;
    }
    this.lastText = nowMs;
    const sorted = this.scratch.subarray(0, this.filled);
    sorted.set(this.ring.subarray(0, this.filled));
    sorted.sort();
    const median = sorted[Math.floor(this.filled * 0.5)] ?? 0;
    const p95 = sorted[Math.min(this.filled - 1, Math.floor(this.filled * 0.95))] ?? 0;
    this.element.textContent = [
      `scene ${sceneName}  ${stats.renderWidth}x${stats.renderHeight}`,
      `frame ${median.toFixed(1)} ms median  ${p95.toFixed(1)} ms p95  (${(1000 / Math.max(0.01, median)).toFixed(0)} fps)`,
      `cpu   ${stats.cpuFrameMs.toFixed(2)} ms`,
      `draw calls ${stats.drawCalls}  meshes ${stats.activeMeshes}  triangles ${stats.triangles}`,
      `buildings ${stats.buildingInstances} of ${stats.buildingSourceMeshes} meshes  walkers ${stats.walkerInstances} (${stats.walkerTechnique})`,
      `thinInstanceSetBuffer calls ${stats.thinInstanceSetBufferCalls}`,
      `time ${stats.renderTime.toFixed(1)} s  target ${stats.targetGx.toFixed(1)},${stats.targetGy.toFixed(1)}  zoom ${stats.zoom.toFixed(1)}  heading ${stats.headingDeg.toFixed(0)}`,
    ].join("\n");
  }
}
