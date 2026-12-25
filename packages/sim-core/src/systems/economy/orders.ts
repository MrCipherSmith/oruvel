// What the steward decides about tax, wages and hands (PRD FR-LABR-03, FR-LABR-05, FR-ECON-03,
// FR-ECON-04). Each decision is one command that sets one value of the state; what follows from
// it is in the rule that reads the value: the month's settling (month.ts), the mood
// (systems/city/census.ts), the rising of houses (systems/housing/housing.ts) and the daily
// sharing of hands (systems/city/labour.ts).
//
// Nothing here costs rings or has a waiting time. Tax and wages count for the month in which
// they stand at its end; the order and the switches count from the next daily sharing. Setting
// a value to what it already is is accepted and changes nothing.
//
// All of it needs town rules. A town without them (mission 1) refuses the five commands: its
// hands go by the order of the data and the Council pays them.
import type { SetSectorOrderCommand, SetTaxStepCommand, SetWageStepCommand, SwitchBuildingCommand, SwitchSectorCommand } from "../../api/commands";
import { NO_ENTITY, resolveId } from "../../entities/stores";
import { RUIN_RUBBLE } from "../../entities/buildings";
import type { SimContext } from "../../kernel/state";
import type { Failure } from "../build/build";
import { fail } from "../build/build";
import { kindOf } from "../city/rules";

const refuse = (reason: Failure["reason"]): Failure => fail(reason, -1, -1);

function sectorIndex(ctx: SimContext, id: string): number {
  const sectors = ctx.content.labour.sectors;
  for (let s = 0; s < sectors.length; s++) if (sectors[s]?.id === id) return s;
  return -1;
}

export function setTaxStep(ctx: SimContext, cmd: SetTaxStepCommand): Failure | null {
  if (ctx.content.town === null) return refuse("reject.town.noRules");
  if (cmd.step < 0 || cmd.step >= ctx.content.economy.taxStepsPercent.length) return refuse("reject.town.badStep");
  ctx.state.taxStep = cmd.step;
  return null;
}

/** Refused where the Council pays the wages: there is nothing to choose. */
export function setWageStep(ctx: SimContext, cmd: SetWageStepCommand): Failure | null {
  if (ctx.content.town === null || ctx.state.councilPaysWages === 1) return refuse("reject.town.noRules");
  if (cmd.step < 0 || cmd.step >= ctx.content.labour.wageSteps.length) return refuse("reject.town.badStep");
  ctx.state.wageStep = cmd.step;
  return null;
}

export function setSectorOrder(ctx: SimContext, cmd: SetSectorOrderCommand): Failure | null {
  if (ctx.content.town === null) return refuse("reject.town.noRules");
  const count = ctx.content.labour.sectors.length;
  if (cmd.order.length !== count) return refuse("reject.town.badOrder");
  const order = new Uint8Array(count);
  const seen = new Uint8Array(count);
  for (let p = 0; p < count; p++) {
    const sector = sectorIndex(ctx, cmd.order[p] as string);
    if (sector < 0) return refuse("reject.town.unknownSector");
    if (seen[sector] === 1) return refuse("reject.town.badOrder");
    seen[sector] = 1;
    order[p] = sector;
  }
  ctx.state.sectorOrder.set(order);
  return null;
}

export function switchSector(ctx: SimContext, cmd: SwitchSectorCommand): Failure | null {
  if (ctx.content.town === null) return refuse("reject.town.noRules");
  const sector = sectorIndex(ctx, cmd.sector);
  if (sector < 0) return refuse("reject.town.unknownSector");
  ctx.state.sectorsOff[sector] = cmd.on ? 0 : 1;
  return null;
}

/** A building's own switch is kept beside its sector's: a building switched off stays off when the sector comes on again. */
export function switchBuilding(ctx: SimContext, cmd: SwitchBuildingCommand): Failure | null {
  if (ctx.content.town === null) return refuse("reject.town.noRules");
  const { grid, buildings } = ctx.state;
  if (cmd.x < 0 || cmd.y < 0 || cmd.x >= grid.width || cmd.y >= grid.height) return fail("reject.place.outOfBounds", cmd.x, cmd.y);
  const id = grid.layers.occupant[cmd.y * grid.width + cmd.x] as number;
  const slot = id === NO_ENTITY ? -1 : resolveId(buildings, id);
  // Only what employs hands can be switched; rubble employs nobody.
  if (slot < 0 || buildings.ruin[slot] === RUIN_RUBBLE || kindOf(ctx.content, buildings, slot).sector < 0) return fail("reject.town.nothingToSwitch", cmd.x, cmd.y);
  buildings.off[slot] = cmd.on ? 0 : 1;
  return null;
}
