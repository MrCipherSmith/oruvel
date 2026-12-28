// What the bond with a Keeper does to the town (PRD 7.7; decision D_keepers; docs/planning/keepers.md, 2.4).
//
// A BOON is a line of data/keepers.json: what it does (a closed list, BOON_KINDS), how much, and from how many cords on.
// The bond changes on the Keeper's day and on no other, so what a town has today follows from its cords alone and nothing is
// stored for it. The rule that uses the number asks for it where it is used, as it does for a gift of the guests
// (systems/mission/guest-state.ts): the cut of a plot (farm.ts), the work of a producer (production.ts), what partner towns pay (trade/routes.ts), the
// Reading (flood.ts), a house that falls sick (health.ts). Without Keepers every answer is 0.
//
// SILENCE. A Keeper with no cord left is silent, and the town's mood is lower by `silentMood`: once, however many are.
// THE TOLL (`silentToll` of the mission, D_nehiru). While a Keeper is silent the work it helps when it speaks yields so many percent less. It is
// taken from what is made, when it is made, and ends with the first cord. A boon and a toll never meet for one Keeper; of two silent ones with a
// hand in the same work the toll is paid once. Crews pay none: their labour is counted by the shift, and no share of one can be lost.
//
// No boon takes from a store, a purse or a house, and none draws a random number.
import type { BoonKind } from "@rc/content";
import { mulDiv } from "../../kernel/fixed";
import type { SimContext } from "../../kernel/state";
import { dayOfTick } from "../city/rules";
import { readingBonus } from "../works/site";
import { keeperOf } from "./tended";

/** The amount of the strongest boon of a kind the town has now, or 0. `good`: for "output", what is made. */
export function boonNow(ctx: SimContext, what: BoonKind, good = -1): number {
  const rows = ctx.state.keepers;
  let best = 0;
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i] as (typeof rows)[number];
    const { boons } = keeperOf(ctx, row);
    for (let k = 0; k < boons.length; k++) {
      const boon = boons[k] as (typeof boons)[number];
      if (boon.what === what && boon.good === good && row.bond >= boon.cords && boon.amount > best) best = boon.amount;
    }
  }
  return best;
}

/** The percent by which a silent Keeper's own work yields less now, or 0. `good`: for "output", what is made. */
export function tollNow(ctx: SimContext, what: "output" | "harvest" | "workshops", good = -1): number {
  const rows = ctx.state.keepers;
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i] as (typeof rows)[number];
    if (row.bond === 0 && keeperOf(ctx, row).boons.some((boon) => boon.what === what && boon.good === good)) return ctx.content.missions.find((mission) => mission.id === ctx.state.missionId)?.silentToll ?? 0;
  }
  return 0;
}

/** Monthly checks in a row without something a house needs, until it falls a tier: those of the data and what a Keeper adds. */
export const fallGrace = (ctx: SimContext): number => ctx.content.housing.fallGraceMonths + boonNow(ctx, "grace");

/**
 * Worker-days a producer of `good` gains today beside what its hands do, or loses (below 0) while a Keeper is silent: the shares `boonNow` names, for this good and, in a `workshop`, for all of them, counted in whole days of
 * work by the number of the day, so that over a hundred days it is exact and no remainder has to be kept.
 */
export function moreWork(ctx: SimContext, good: number, hands: number, workshop = false): number {
  const percent = boonNow(ctx, "output", good) - tollNow(ctx, "output", good) + (workshop ? boonNow(ctx, "workshops") - tollNow(ctx, "workshops") : 0);
  if (percent === 0) return 0;
  const day = dayOfTick(ctx.content, ctx.state.tick);
  return mulDiv(hands * percent, day + 1, 100) - mulDiv(hands * percent, day, 100);
}

/** How often in a hundred the Reading is right in this town. */
export function readingAccuracy(ctx: SimContext, usual: number): number {
  const boon = boonNow(ctx, "reading");
  const base = boon > usual ? boon : usual;
  // What a finished monument adds stops at the cap; the word of a Keeper may go beyond it.
  const added = base + readingBonus(ctx);
  const cap = ctx.content.works?.readingCap ?? 100;
  const raised = added < cap ? added : cap;
  return raised > base ? raised : base;
}

/** What the silence of a Keeper does to the mood: 0 while every one of them speaks. */
export function silenceMood(ctx: SimContext): number {
  const rows = ctx.state.keepers;
  for (let i = 0; i < rows.length; i++) if (rows[i]?.bond === 0) return ctx.content.keepers?.silentMood ?? 0;
  return 0;
}
