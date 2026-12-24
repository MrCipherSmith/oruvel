// A lost town for the debug address and the component tests. The numbers are not invented:
// they are one run of `pnpm --filter @rc/settler lost-town` that was made while the rule was a
// proposal (docs/planning/town-lost.md, scenario "no-post", seed 2: no watch post, rubble left lying).

import type { LostMoment, LostTown } from "../lostTown";

const RESIDENTS = [
  9, 15, 30, 43, 56, 67, 76, 89, 99, 107, 113, 120, 120, 130, 142, 152, 165, 176, 181, 187, 193, 203, 216, 228, 238, 248,
  258, 268, 279, 282, 278, 243, 220, 212, 221, 224, 221, 205, 202, 158, 138, 100, 88, 63, 50, 35, 25, 19, 13, 7, 7, 6,
];

const MOMENTS: readonly LostMoment[] = [
  { month: 14, year: 2, monthKey: "calendar.month.sickle", textKey: "ui.lost.moment.marks", params: { count: 4 }, helpKey: "ui.lost.moment.marks.help", helpParams: { cost: { key: "ui.lost.rings", count: 30 } } },
  { month: 29, year: 4, monthKey: "calendar.month.ebb", textKey: "ui.lost.moment.housesBurnt", params: { count: 1 } },
  { month: 31, year: 4, monthKey: "calendar.month.sprout", textKey: "ui.lost.moment.storeBurnt.houses", params: { count: 5 }, helpKey: "ui.lost.moment.storeBurnt.help", helpParams: { cost: { key: "ui.lost.rings", count: 40 } } },
  { month: 34, year: 4, monthKey: "calendar.month.sickle", textKey: "ui.lost.moment.noStore" },
  { month: 39, year: 5, monthKey: "calendar.month.ebb", textKey: "ui.lost.moment.worst.leftHunger", params: { count: 44 } },
  { month: 47, year: 6, monthKey: "calendar.month.firstwater", textKey: "ui.lost.moment.hardlyAnyone" },
  { month: 51, year: 6, monthKey: "calendar.month.sprout", textKey: "ui.lost.moment.end", params: { months: { key: "guide.span.months", count: 5 } } },
];

export function mockLostTown(): LostTown {
  return { townKey: "mission.m01_first_furrow.town", wordsKey: "ui.lost.words.fireHunger", residents: RESIDENTS, moments: MOMENTS, won: true };
}
