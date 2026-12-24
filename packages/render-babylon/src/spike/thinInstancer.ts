// Project-owned thin-instance buffers (REN-M4, REN-M5, REN-X4).
//
// Each instancer owns pre-sized Float32Arrays. Adding or removing an instance writes into the
// arrays, sets `thinInstanceCount` and calls `thinInstanceBufferUpdated`. `thinInstanceSetBuffer`
// is called only when the instancer is created and when its capacity grows (doubling); the
// module-level counter lets the dev overlay and the harness prove that.

import "@babylonjs/core/Meshes/thinInstanceMesh.js";
import type { Mesh } from "@babylonjs/core/Meshes/mesh.js";

let setBufferCalls = 0;

/** Number of `thinInstanceSetBuffer` calls made by all instancers since page load. */
export function thinInstanceSetBufferCalls(): number {
  return setBufferCalls;
}

export interface ExtraInstanceBuffer {
  readonly kind: string;
  readonly stride: number;
}

export class ThinInstancer {
  readonly mesh: Mesh;
  /** 16 floats per instance. Write here, then call `commit`. */
  matrices: Float32Array;
  /** Extra per-instance buffers in the order given to the constructor. */
  readonly extras: Float32Array[] = [];
  count = 0;
  capacity: number;
  private readonly extraKinds: readonly ExtraInstanceBuffer[];

  constructor(mesh: Mesh, capacity: number, extraKinds: readonly ExtraInstanceBuffer[] = []) {
    this.mesh = mesh;
    this.capacity = Math.max(1, capacity);
    this.extraKinds = extraKinds;
    // Bounds are refreshed by the owner after structural changes (REN-M6), not on every write.
    mesh.doNotSyncBoundingInfo = true;
    this.matrices = new Float32Array(this.capacity * 16);
    for (const extra of extraKinds) {
      this.extras.push(new Float32Array(this.capacity * extra.stride));
    }
    this.bind();
  }

  /** Makes room for `needed` instances. Returns true when the buffers were re-created. */
  ensureCapacity(needed: number): boolean {
    if (needed <= this.capacity) {
      return false;
    }
    let capacity = this.capacity;
    while (capacity < needed) {
      capacity *= 2;
    }
    const matrices = new Float32Array(capacity * 16);
    matrices.set(this.matrices);
    this.matrices = matrices;
    this.extraKinds.forEach((extra, index) => {
      const grown = new Float32Array(capacity * extra.stride);
      const old = this.extras[index];
      if (old) {
        grown.set(old);
      }
      this.extras[index] = grown;
    });
    this.capacity = capacity;
    this.bind();
    return true;
  }

  /** Uploads the matrix buffer for the current count. */
  commit(): void {
    this.mesh.thinInstanceCount = this.count;
    this.mesh.thinInstanceBufferUpdated("matrix");
  }

  /** Uploads one extra buffer after its contents changed. */
  commitExtra(index: number): void {
    const extra = this.extraKinds[index];
    if (extra) {
      this.mesh.thinInstanceBufferUpdated(extra.kind);
    }
  }

  /** Recomputes the bounds of all instances. Call after structural changes only. */
  refreshBounds(): void {
    this.mesh.thinInstanceRefreshBoundingInfo(true);
  }

  private bind(): void {
    // Not static: the game adds and removes instances, so the GPU buffers must be updatable.
    this.mesh.thinInstanceSetBuffer("matrix", this.matrices, 16, false);
    setBufferCalls++;
    this.extraKinds.forEach((extra, index) => {
      const data = this.extras[index];
      if (data) {
        this.mesh.thinInstanceSetBuffer(extra.kind, data, extra.stride, false);
        setBufferCalls++;
      }
    });
    // `thinInstanceSetBuffer("matrix")` sets the count to the capacity; put the real count back.
    this.mesh.thinInstanceCount = this.count;
  }
}
