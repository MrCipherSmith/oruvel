// The one quiet word about the faster speeds (D_families_and_waiting). Two players of the
// browser rounds sat through the months of families and grain at 1x: nothing on the screen
// says that waiting can be shorter (browser round 2 and 3, first-time player). So when the town
// only waits and the clock has run at 1x for a while, the Herald says once how to speed it up.
//
// The town "only waits" when the guide has no step the player could do now (all are done, or the
// purse cannot pay for the current one), nothing burns, no lasting trouble is told, food and
// water reach the people as the core counts it, and no letter of the Council waits for an
// answer. The caller says so (`waits`); this file only counts the time and remembers.
//
// It never touches the clock. It is silent for `againAfterDays` after it has spoken, and for
// good once the player has used a faster speed in this town: they know. What it remembers is
// kept in the save's interface section.

import type { BuildingKindDef, ContentDb } from "@rc/content";
import type { SimView } from "@rc/sim-core";

import type { TownFacts } from "./townFacts";
import { TOWN_STEPS, missingOf } from "./townSteps";

export interface WaitingTunables {
  /** Real seconds at 1x, with nothing to do and nothing done, before the word is said. */
  readonly quietSeconds: number;
  /** Game days after the word in which it is not said again. */
  readonly againAfterDays: number;
}

export const WAITING_TUNABLES: WaitingTunables = {
  // A day lasts 4 s at 1x: 40 s are ten days of a month of 24. The guide's last line stays for
  // 20 s (`doneSeconds`), so it is read and gone before the next word comes; and the player has
  // had time to look around and find something to do. Longer would be most of the month they
  // could have been spared.
  quietSeconds: 40,
  // Half a year of 240 days. The stretches without a decision in the reports lie between a sowing
  // and a harvest, a flood and the next month's families: a player who let the word pass is told
  // once more in the other half of the year, not in every one of those stretches.
  againAfterDays: 120,
};

export interface WaitingMemory {
  /** A faster speed was used in this town. */
  readonly fasterUsed: boolean;
  /** The game day on which the word was last said, or -1. */
  readonly saidOnDay: number;
}

export interface WaitingState {
  readonly nowMs: number;
  /** Game days since the start of year 1. */
  readonly day: number;
  readonly paused: boolean;
  readonly speed: number;
  /** Asked only while the clock runs at 1x and the word may be said. */
  waits(): boolean;
}

export interface Waiting {
  /** Lets time pass; true when the word is to be said now. */
  look(state: WaitingState): boolean;
  /** The player built or cleared something: the wait starts anew. */
  acted(): void;
  memory(): WaitingMemory;
}

/** The longest step of real time that counts: a page that slept did not wait with the player. */
const LONGEST_STEP_MS = 2000;

export function createWaiting(saved: unknown, tunables: WaitingTunables = WAITING_TUNABLES): Waiting {
  const raw = (typeof saved === "object" && saved !== null ? saved : {}) as Record<string, unknown>;
  let fasterUsed = raw["fasterUsed"] === true;
  let saidOnDay = typeof raw["saidOnDay"] === "number" && Number.isInteger(raw["saidOnDay"]) ? raw["saidOnDay"] : -1;
  let waitedMs = 0;
  let lastMs: number | null = null;
  return {
    look({ nowMs, day, paused, speed, waits }) {
      const passed = lastMs === null ? 0 : Math.min(LONGEST_STEP_MS, Math.max(0, nowMs - lastMs));
      lastMs = nowMs;
      if (speed > 1) fasterUsed = true;
      if (fasterUsed || (saidOnDay >= 0 && day - saidOnDay < tunables.againAfterDays)) {
        waitedMs = 0;
        return false;
      }
      // A pause is a look around, not an end of the wait: it does not count and takes nothing away.
      if (paused) return false;
      if (!waits()) {
        waitedMs = 0;
        return false;
      }
      waitedMs += passed;
      if (waitedMs < tunables.quietSeconds * 1000) return false;
      waitedMs = 0;
      saidOnDay = day;
      return true;
    },
    acted() {
      waitedMs = 0;
    },
    memory: () => ({ fasterUsed, saidOnDay }),
  };
}

/** What the guide's step asks to build: by the step's id, and for the step of the stores by what is missing. */
function askedKind(step: string, content: ContentDb, town: Pick<TownFacts, "storages" | "standing">): BuildingKindDef | undefined {
  const own = TOWN_STEPS.find((known) => known.id === step);
  if (own !== undefined) {
    const missing = missingOf(own, town);
    return content.buildings.find((kind) => kind.id === missing?.id);
  }
  const role = { lots: "house", well: "water_source", plot: "farm_plot", store: town.storages === 0 ? "storage" : "vendor", post: "service_post" }[step];
  return content.buildings.find((kind) => kind.role === role);
}

/** True when the purse cannot pay for what the guide's step asks for: the player can only wait. */
export function stepWaitsForRings(step: string, view: Pick<SimView, "spendable">, content: ContentDb, town: Pick<TownFacts, "storages" | "standing">): boolean {
  if (step === "road") return view.spendable(null) < (content.roads[0]?.cost ?? 0);
  const kind = askedKind(step, content, town);
  if (kind === undefined) return false;
  return view.spendable(kind.id) < (kind.plot === null ? kind.cost : kind.plot.costPerTile * kind.plot.minSide * kind.plot.minSide);
}
