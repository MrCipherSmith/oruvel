// Frame-time statistics for the measurement harness (pure).

export interface FrameSummary {
  readonly frames: number;
  readonly medianMs: number;
  readonly p95Ms: number;
  readonly p99Ms: number;
  readonly maxMs: number;
  readonly meanMs: number;
}

/** Nearest-rank percentile of an ascending sorted array. `p` is 0..100. */
export function percentile(sorted: ArrayLike<number>, p: number): number {
  if (sorted.length === 0) {
    return 0;
  }
  const rank = Math.ceil((p / 100) * sorted.length);
  const index = Math.min(sorted.length - 1, Math.max(0, rank - 1));
  return sorted[index] ?? 0;
}

export function summarizeFrameTimes(samples: Float32Array, count: number): FrameSummary {
  const sorted = Float32Array.from(samples.subarray(0, count)).sort();
  let sum = 0;
  for (let i = 0; i < sorted.length; i++) {
    sum += sorted[i] ?? 0;
  }
  const round = (value: number): number => Math.round(value * 100) / 100;
  return {
    frames: count,
    medianMs: round(percentile(sorted, 50)),
    p95Ms: round(percentile(sorted, 95)),
    p99Ms: round(percentile(sorted, 99)),
    maxMs: round(sorted.length > 0 ? (sorted[sorted.length - 1] ?? 0) : 0),
    meanMs: round(count > 0 ? sum / count : 0),
  };
}
