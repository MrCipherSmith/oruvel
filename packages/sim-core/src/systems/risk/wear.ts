// Wear, collapse and the mender (PRD 7.11; FR-RISK-01, 02, 04, 05; decision D_m2_risks).
//
// WHERE THE RULE HOLDS (`wearOn`). In content with the rules of data/risk-2.json, in a city that may
// build a yard that sends a mender out. Mission 1 has neither the rules nor the yard: nothing wears there.
//
// WEAR. Every building a mender can be sent to has a wear from 0 to `risk.eventAt`. Once a month
// ("wear.rise", staggered by building slot) it rises by its kind's rate. When it reaches
// `risk.markerAt` the building is reported once ("wearMarked") and shows a mark from then on. While
// it stands at `risk.eventAt` each monthly check may bring it down, with the chance
// `wear.collapseChancePercent`, drawn from the seeded `events` stream.
//
// WHAT NEVER WEARS (FR-RISK-05). Roads are no buildings; drawn plots, gardens, palms and wells have the
// rate 0 (the compiler of the content sets it: a kind no mender is sure to pass never wears). A lot
// nobody lives in is pegs and cord and has nothing to wear out: its wear is 0, as its fire risk is,
// and goes with the last of its people (systems/housing, `emptyHouse`). A building that burns gathers
// none until the fire is out.
//
// THE MENDER. A patrol walker whose building gives the service `wear.service` sets the wear of every
// building within the service radius of each tile it stands on to 0 (systems/walkers calls `menderPasses`).
//
// COLLAPSE. The building becomes rubble as after a fire (systems/risk/rubble.ts), and that is all: nothing
// passes to a neighbour, and the goods in it are not lost.
import { RUIN_RUBBLE } from "../../entities/buildings";
import { NO_ENTITY, idOfSlot, resolveId } from "../../entities/stores";
import { chance, rngStreamIndex } from "../../kernel/rng";
import type { SystemDef } from "../../kernel/scheduler";
import type { SimContext } from "../../kernel/state";
import { kindOf } from "../city/rules";
import { ANNAL_COLLAPSES, ANNAL_LEFT_COLLAPSE, ANNAL_WORN, tally } from "../mission/annals";
import { serviceAllowed } from "../mission/mission";
import { turnToRubble } from "./rubble";

const EVENTS_STREAM = rngStreamIndex("events");

/** True in a city whose buildings wear: see WHERE THE RULE HOLDS. */
export function wearOn(ctx: SimContext): boolean {
  const rules = ctx.content.townRisk;
  return rules !== null && serviceAllowed(ctx, rules.wear.service);
}

/** Points of wear the building in a slot gathers a month as it stands now; 0 when it gathers none. */
export function wearRise(ctx: SimContext, slot: number): number {
  const b = ctx.state.buildings;
  if (!wearOn(ctx) || b.ruin[slot] === RUIN_RUBBLE) return 0;
  if (kindOf(ctx.content, b, slot).role === "house" && b.residents[slot] === 0) return 0;
  return ctx.content.townRisk?.wear.risePerMonth[b.kind[slot] as number] ?? 0;
}

function collapse(ctx: SimContext, slot: number): void {
  const state = ctx.state;
  const b = state.buildings;
  const building = b.kind[slot] as number;
  const previous = idOfSlot(b, slot);
  tally(state, ANNAL_COLLAPSES, 1);
  const rubble = turnToRubble(ctx, slot, "wear", ANNAL_LEFT_COLLAPSE);
  ctx.events.push({ kind: "buildingCollapsed", id: idOfSlot(b, rubble), previous, building, x: b.x[rubble] as number, y: b.y[rubble] as number });
}

function raiseWear(ctx: SimContext, phase: number, period: number): void {
  const rules = ctx.content.townRisk;
  if (rules === null || !wearOn(ctx)) return;
  const state = ctx.state;
  const b = state.buildings;
  const { markerAt, eventAt } = ctx.content.risk;
  for (let i = phase; i < b.highWater; i += period) {
    if (b.alive[i] !== 1 || b.ruin[i] === RUIN_RUBBLE || b.burnDays[i] !== 0) continue;
    const rise = wearRise(ctx, i);
    if (rise === 0) {
      b.wear[i] = 0;
      continue;
    }
    const before = b.wear[i] as number;
    const now = before + rise > eventAt ? eventAt : before + rise;
    b.wear[i] = now;
    if (before < markerAt && now >= markerAt) {
      tally(state, ANNAL_WORN, 1);
      ctx.events.push({ kind: "wearMarked", id: idOfSlot(b, i), building: b.kind[i] as number, x: b.x[i] as number, y: b.y[i] as number });
    }
    if (now >= eventAt && chance(state.rng, EVENTS_STREAM, rules.wear.collapseChancePercent, 100)) collapse(ctx, i);
  }
}

/** A mender stands on a tile: every building within `radius` tiles of it is as good as new. Rubble stays rubble. */
export function menderPasses(ctx: SimContext, here: number, radius: number): void {
  const state = ctx.state;
  const grid = state.grid;
  const occupant = grid.layers.occupant;
  const b = state.buildings;
  const x = here % grid.width;
  const y = (here / grid.width) | 0;
  const x0 = x - radius < 0 ? 0 : x - radius;
  const y0 = y - radius < 0 ? 0 : y - radius;
  const x1 = x + radius >= grid.width ? grid.width - 1 : x + radius;
  const y1 = y + radius >= grid.height ? grid.height - 1 : y + radius;
  for (let ty = y0; ty <= y1; ty++) {
    for (let tx = x0; tx <= x1; tx++) {
      const id = occupant[ty * grid.width + tx] as number;
      if (id === NO_ENTITY) continue;
      const slot = resolveId(b, id);
      if (slot >= 0 && b.wear[slot] !== 0 && b.ruin[slot] !== RUIN_RUBBLE) b.wear[slot] = 0;
    }
  }
}

export const wearRiseSystem: SystemDef<SimContext> = { id: "wear.rise", cadence: "monthly", staggered: true, run: raiseWear };
