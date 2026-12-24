// What the last screen of a lost town is given: plain facts of the town's life, no text
// (decision D_town_lost). The game makes them from the annals of the simulation
// (`apps/game/src/lost/story.ts`); the debug address `?lost=` shows `mock/mockLostTown.ts`.

import type { TextParams } from "./text/format";

/** A month in which the town's life turned, as the story keeps it. */
export interface LostMoment {
  /** The place in `residents`. */
  readonly month: number;
  readonly year: number;
  /** Text key of the month's name. */
  readonly monthKey: string;
  /** What happened, as a text key with its counts. */
  readonly textKey: string;
  readonly params?: TextParams;
  /** What would have helped in that month; left out when nothing the player could do then is known to help. */
  readonly helpKey?: string;
  readonly helpParams?: TextParams;
}

export interface LostTown {
  readonly townKey: string;
  /** The herald's words about the cause. */
  readonly wordsKey: string;
  /** Residents at the end of every month the annals know, oldest first. */
  readonly residents: readonly number[];
  /** In the order they happened; the last one is the end. */
  readonly moments: readonly LostMoment[];
  /** True when the mission had been won before the town was lost: the victory stays, and the screen says so. */
  readonly won: boolean;
}

/** The first month in which another act would have helped, or -1 when none is known. */
export function firstFork(moments: readonly LostMoment[]): number {
  return moments.findIndex((moment) => moment.helpKey !== undefined);
}
