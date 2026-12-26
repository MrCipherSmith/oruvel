// "Run until" for tests (`debug=1&fast=<n>`): the town runs at the highest speed and stands
// still when something has come that the asker waits for. It moves the page's time and nothing else:
// no command goes to the town from here. A tester who thinks between two moves loses no time of
// the town by it, and does not find out about a warning a month late.

import type { GuidanceSample } from "@rc/ui";

import type { GameLoop } from "./gameLoop";

/**
 *  - month:   the date shows another month;
 *  - payDay:  the month's tax and wages were settled (a town that pays its own way);
 *  - herald:  a line of the Herald that was not there before, whatever its weight;
 *  - decide:  a notice or a warning of the Herald, another step of the guide, a letter, a question or a
 *             caravan's shop, or the end of the mission: something a player would stop at;
 *  - ticks:   nothing but the number of ticks.
 */
export const RUN_GOALS = ["month", "payDay", "herald", "decide", "ticks"] as const;
export type RunGoal = (typeof RUN_GOALS)[number];

export interface RunReport {
  /** The goal that was reached; "atMost" when the ticks ran out first; "ended" when the mission was won or lost; "stopped" when the clock was stopped by the page. */
  readonly why: RunGoal | "atMost" | "ended" | "stopped";
  /** What came, for a goal that can be several things: "line:<topic>", "guide:<step>", "question", "caravan", "letter". */
  readonly what: string | null;
  readonly fromTick: number;
  readonly tick: number;
  readonly realMs: number;
}

export interface RunUntilDeps {
  readonly loop: Pick<GameLoop, "paused" | "failed" | "tick" | "setPaused" | "setSpeed" | "onEvents" | "onFrame">;
  /** The page's guidance as it stands now. */
  readonly guidance: () => GuidanceSample | null;
  readonly month: () => number;
  /** The mission's status: a change of it ends every run. */
  readonly status: () => string;
  /** A window that holds the clock lies open: the player has to answer it first. */
  readonly held: () => boolean;
  /** Real milliseconds. */
  readonly now: () => number;
}

const newestLine = (sample: GuidanceSample | null): number => Math.max(-1, ...(sample?.herald.log ?? []).map((line) => line.id));

/** What lies open and wants an answer. */
function openThing(sample: GuidanceSample | null): string | null {
  if (sample === null) return null;
  if (sample.townLetter != null) return "letter";
  if (sample.question?.open === true) return "question";
  if (sample.visitors != null) return "caravan";
  return null;
}

/** Runs one town; a second call while the first still runs is refused. */
export function createRunUntil(deps: RunUntilDeps): (goal: RunGoal, atMostTicks: number) => Promise<RunReport> {
  let busy = false;
  return (goal, atMostTicks) => {
    if (!RUN_GOALS.includes(goal)) return Promise.reject(new Error(`run until what? One of: ${RUN_GOALS.join(", ")}`));
    if (!(atMostTicks > 0)) return Promise.reject(new Error("run until: the most ticks must be a positive number"));
    if (busy) return Promise.reject(new Error("run until: the last run has not ended"));
    if (deps.held()) return Promise.reject(new Error("run until: a window that holds the clock lies open; close it first"));
    const { loop } = deps;
    const start = { tick: loop.tick, month: deps.month(), status: deps.status(), line: newestLine(deps.guidance()), step: deps.guidance()?.guide?.current ?? null, open: openThing(deps.guidance()), realMs: deps.now() };
    busy = true;
    return new Promise((done) => {
      let settled = false;
      const reached = (): Pick<RunReport, "why" | "what"> | null => {
        if (deps.status() !== start.status) return { why: "ended", what: deps.status() };
        if (goal === "month" && deps.month() !== start.month) return { why: "month", what: null };
        if (goal === "payDay" && settled) return { why: "payDay", what: null };
        if (goal === "herald" || goal === "decide") {
          const sample = deps.guidance();
          const line = (sample?.herald.log ?? []).find((one) => one.id > start.line && (goal === "herald" || one.severity !== "info"));
          if (line !== undefined) return { why: goal, what: `line:${line.topic}` };
          if (goal === "decide") {
            const step = sample?.guide?.current ?? null;
            if (step !== start.step) return { why: goal, what: `guide:${step ?? "done"}` };
            const open = openThing(sample);
            if (open !== null && open !== start.open) return { why: goal, what: open };
          }
        }
        if (loop.failed || loop.paused) return { why: "stopped", what: null };
        return loop.tick - start.tick >= atMostTicks ? { why: goal === "ticks" ? "ticks" : "atMost", what: null } : null;
      };
      const stops = [
        loop.onEvents((events) => {
          settled ||= events.some((event) => event.kind === "monthSettled");
        }),
        // Joined after the guidance, so its sample is that of this frame already.
        loop.onFrame(() => {
          const answer = reached();
          if (answer === null) return;
          for (const stop of stops) stop();
          busy = false;
          loop.setPaused(true);
          done({ ...answer, fromTick: start.tick, tick: loop.tick, realMs: Math.round(deps.now() - start.realMs) });
        }),
      ];
      loop.setSpeed(4);
      loop.setPaused(false);
    });
  };
}
