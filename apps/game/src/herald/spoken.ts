// Which messages of the Herald tell what a line of the voice tells (D_messages_into_the_bell). While the
// voice says it, with its words on the screen, a message of that topic that is no warning has no card: it goes
// to the Bell. Only moments whose message is not always a warning are listed: a warning keeps its card.

import { loadVoice } from "@rc/content";

/** Moment of the voice (voice/cues.ts) to topics of the watch, each with what is under it. */
const TOPICS: Readonly<Record<string, readonly string[]>> = {
  "family.first": ["arrived.first"],
  "harvest.first": ["harvest.first"],
  "granary.first": ["stored.first"],
  "grain.council": ["council.grain"],
  "forecast.weak": ["flood.forecast"],
  "forecast.fair": ["flood.forecast"],
  "forecast.strong": ["flood.forecast"],
  "flood.coming": ["flood.came"],
  "flood.going": ["flood.gone"],
  "hands.short": ["noWorkers"],
  hunger: ["storesEmpty"],
  "fire.out": ["fire.out"],
  "ruin.rebuilt": ["fire.rebuilt", "care.rebuilt"],
  allowance: ["council.allowance"],
  "goal.population.lost": ["goal.lost"],
  "goal.barley.lost": ["goal.lost"],
  "goal.lost": ["goal.lost"],
};

let momentOf: ReadonlyMap<string, string> | null = null;

/** The topics of the messages that tell the same as this line of the voice. */
export function spokenTopics(voiceLine: string): readonly string[] {
  momentOf ??= new Map(loadVoice().lines.map((line) => [line.id, line.moment]));
  return TOPICS[momentOf.get(voiceLine) ?? ""] ?? [];
}

export const spokenMoments: readonly string[] = Object.keys(TOPICS);
