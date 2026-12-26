// Guests from far lands (D_far_guests), as the interface knows them: who stands in the town, their words, and
// the two things they offer with what each brings. What they offer, whether it can be had and what it does
// is the core's; the words and the pictures are the shell's (apps/game/src/guide/guests.ts).

import { signal } from "@preact/signals";
import type { TextKey } from "@rc/content";

import type { TextParams } from "./text/format";

export interface GuestChoiceSample {
  /** What the button says. */
  readonly nameKey: TextKey;
  /** What it brings, told before the press. */
  readonly bringsKey: TextKey;
  readonly brings: TextParams;
  /** One more sentence, or null. */
  readonly hintKey: TextKey | null;
  /** Why it cannot be chosen now, or null. */
  readonly refusedKey: TextKey | null;
}

export interface GuestsSample {
  readonly stage: "coming" | "standing" | "leaving";
  readonly daysLeft: number;
  /** Their window lies open: only while they stand. The clock stands while it does. */
  readonly open: boolean;
  /** The people's id, for the tests and the picture's name. */
  readonly people: string;
  readonly nameKey: TextKey;
  readonly face: string | null;
  /** What the window tells: who they are, or after the choice what came of it. */
  readonly bodyKey: TextKey;
  readonly body: TextParams;
  /** The two choices; empty once one was made. */
  readonly choices: readonly GuestChoiceSample[];
}

export const guests = signal<GuestsSample | null>(null);

export function applyGuests(next: GuestsSample | null): void {
  if (JSON.stringify(guests.value) !== JSON.stringify(next)) guests.value = next;
}
