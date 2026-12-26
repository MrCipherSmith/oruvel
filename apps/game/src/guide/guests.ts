// Guests from far lands (decision D_far_guests), as the interface shows them: the core's answer
// (`view.mission.guests()`) with the words and the picture of the people. What they offer and whether it can
// be had is the core's; nothing is decided here.

import type { ContentDb, TextKey } from "@rc/content";
import type { GuestChoiceAnswer, GuestsAnswer, SimView } from "@rc/sim-core";
import type { GuestChoiceSample, GuestsSample, TextParam, TextParams } from "@rc/ui";

import { spanOfDays, type KitPicture } from "./visitors";

/** How many different lines a people has for its coming and its window, and for each answer and each leaving. */
const LINES = 3;
const AFTERS = 2;
const CHOICE_WORDS = ["first", "second"] as const;

/** Which line a visit has: the count of visits is the core's, so none comes twice before all did, and nothing has to be remembered here. */
const lineOf = (visits: number, lines: number): number => ((Math.max(1, visits) - 1) % lines) + 1;

/** The name of a people: the id of the walker kind that leads them. */
export const peopleOf = (content: ContentDb, walkerKind: number): string => content.walkers.kinds[walkerKind]?.id ?? "";

/** What the Herald says when they stand in the town, and when they have left. */
export const arrivedKey = (content: ContentDb, walkerKind: number, visits: number): TextKey => `herald.guests.${peopleOf(content, walkerKind)}.${String(lineOf(visits, LINES))}`;
export const leftKey = (content: ContentDb, walkerKind: number, visits: number): TextKey => `herald.guests.left.${peopleOf(content, walkerKind)}.${String(lineOf(visits, AFTERS))}`;
/** What came of a choice. */
export const afterKey = (content: ContentDb, walkerKind: number, choice: number, visits: number): TextKey => `guest.${peopleOf(content, walkerKind)}.${CHOICE_WORDS[choice] ?? "first"}.after.${String(lineOf(visits, AFTERS))}`;

const measures = (count: number): TextParam => ({ key: "book.n.measures", count });

/** Where the sapling would go: beside a garden or beside the store they stand by. */
function placeKey(content: ContentDb, view: SimView, building: number): TextKey {
  const slot = view.buildings.slotOf(building);
  if (slot < 0) return "guest.place.none";
  return content.buildings[view.buildings.kind[slot] ?? -1]?.role === "garden" ? "guest.place.garden" : "guest.place.store";
}

function choiceSample(content: ContentDb, view: SimView, here: GuestsAnswer, choice: GuestChoiceAnswer, row: number): GuestChoiceSample {
  const { gift, amount, days, units } = choice;
  const brings: TextParams = {
    amount, ...(days > 0 ? { lasts: spanOfDays(content, days) } : {}), ...(units > 0 ? { units: measures(units) } : {}), ...(gift === "tree" ? { place: { key: placeKey(content, view, here.place) } } : {}),
  };
  return {
    nameKey: `guest.${peopleOf(content, here.walkerKind)}.${CHOICE_WORDS[row] ?? "first"}`, bringsKey: `guest.brings.${gift}`, brings,
    hintKey: gift === "tree" && choice.refused === null ? "guest.place.hint" : null, refusedKey: choice.refused,
  };
}

export function guestsSample(content: ContentDb, view: SimView, open: boolean, picture: KitPicture = () => null): GuestsSample | null {
  const here = view.mission.guests();
  if (here === null) return null;
  const people = peopleOf(content, here.walkerKind);
  const units = Math.max(0, ...here.choices.map((choice) => choice.units));
  const asked = here.answered < 0;
  return {
    stage: here.stage, daysLeft: here.daysLeft, open: open && here.stage === "standing", people, nameKey: `guest.${people}.name`, face: picture("people", `${people}_face`),
    bodyKey: asked ? `guest.${people}.body.${String(lineOf(here.visits, LINES))}` : afterKey(content, here.walkerKind, here.answered, here.visits),
    body: units > 0 ? { units: measures(units) } : {},
    choices: asked ? here.choices.map((choice, row) => choiceSample(content, view, here, choice, row)) : [],
  };
}
