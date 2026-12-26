// Reading the debug handle: the expressions evaluated in the page, and the pure mapping from
// what came back to the named facts of a report.

import { FACT_NAMES, HANDLE, READ_CALLS, type FactName } from "./uiContract.js";

/** The state the debug handle shows. A fact the build does not offer is null. */
export type Facts = Readonly<Record<FactName, unknown>> & {
  readonly tick: number | null;
  /** Everything the handle gave, unchanged. */
  readonly raw: Readonly<Record<string, unknown>>;
};

/** What the clock shows. Asked often, so it reads three values and nothing else. */
export interface Clock {
  /** False while the page is still loading the town. */
  readonly ready: boolean;
  readonly tick: number | null;
  readonly paused: boolean;
  /** Why the game stopped or did not start, or null. */
  readonly error: string | null;
}

/**
 * An expression that copies the plain values of the handle (own properties and getters) and
 * the answers of its known read calls. It calls nothing else and changes nothing.
 */
export function factsExpression(): string {
  return `(() => {
    const handle = window[${JSON.stringify(HANDLE)}];
    if (!handle) return null;
    try {
      const calls = ${JSON.stringify(READ_CALLS)};
      const out = {};
      for (const key of Object.getOwnPropertyNames(handle)) {
        const value = handle[key];
        if (typeof value !== "function") out[key] = value;
        else if (calls.includes(key)) out[key] = handle[key]();
      }
      return JSON.parse(JSON.stringify(out));
    } catch { return null; }
  })()`;
}

/** The clock, or null without a handle. */
export function clockExpression(): string {
  return `(() => {
    const handle = window[${JSON.stringify(HANDLE)}];
    if (!handle) return null;
    return {
      ready: handle.ready === true,
      tick: typeof handle.tick === "number" ? handle.tick : null,
      paused: handle.paused === true,
      error: handle.error ?? null,
    };
  })()`;
}

/** The screen point of a tile in CSS pixels, or null without a handle. */
export function tilePointExpression(x: number, y: number): string {
  return `(() => {
    const handle = window[${JSON.stringify(HANDLE)}];
    if (!handle || typeof handle.tileToClient !== "function") return null;
    const p = handle.tileToClient(${String(x)}, ${String(y)});
    return p ? { x: p.x, y: p.y } : null;
  })()`;
}

/** What `runUntil` can wait for; the game's own list is in `apps/game/src/loop/runUntil.ts`. */
export type RunGoal = "month" | "payDay" | "herald" | "decide" | "ticks";

/** Why the town stands still now. */
export interface RunReport {
  readonly why: RunGoal | "atMost" | "ended" | "stopped";
  /** What came: "line:<topic>", "guide:<step>", "letter", "question", "caravan", or null. */
  readonly what: string | null;
  readonly fromTick: number;
  readonly tick: number;
  readonly realMs: number;
}

/** Runs the town until something comes, or null when the page does not live fast. It moves the clock and gives the town no order. */
export function runUntilExpression(goal: RunGoal, atMostTicks: number): string {
  return `(() => {
    const fast = window[${JSON.stringify(HANDLE)}]?.fast;
    return fast ? fast.runUntil(${JSON.stringify(goal)}, ${String(atMostTicks)}) : null;
  })()`;
}

export function toFacts(raw: unknown): Facts | null {
  if (typeof raw !== "object" || raw === null) return null;
  const source = raw as Record<string, unknown>;
  const named = Object.fromEntries(FACT_NAMES.map((name) => [name, source[name] ?? null])) as Record<FactName, unknown>;
  return { ...named, tick: typeof named.tick === "number" ? named.tick : null, raw: source };
}

/** One line for a log or a report. Only facts the build offers are listed. */
export function factsLine(facts: Facts | null): string {
  if (facts === null) return "no debug handle";
  return FACT_NAMES.filter((name) => facts[name] !== null)
    .map((name) => `${name} ${typeof facts[name] === "object" ? JSON.stringify(facts[name]) : String(facts[name])}`)
    .join(", ");
}
