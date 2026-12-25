// The developer command group (FR-SAVE-16): shortcuts for tests and developer builds. They
// go through the command queue like every other command, so a run that uses them replays
// and hashes like any other. The first one a city accepts sets `devCommandsUsed`, which
// nothing clears: the save envelope and the load screen show the mark from then on. A
// refused command changes nothing and sets no mark.
import type { DevCommand, DevFillStorageCommand } from "../../api/commands";
import { RUIN_RUBBLE } from "../../entities/buildings";
import { NO_ENTITY, idOfSlot, resolveId } from "../../entities/stores";
import { INT32_MAX } from "../../kernel/fixed";
import type { SimContext } from "../../kernel/state";
import type { Failure } from "../build/build";
import { fail } from "../build/build";
import { kindOf } from "../city/rules";
import { floodStrengthIds } from "../flood/params";
import { BOOK_MADE, enter } from "../goods/book";
import { storageRoom } from "../goods/cartage";
import { LEDGER_GIFTS, book } from "../mission/mission";

/** Runs `ticks` whole ticks of the schedule at once. Given by the kernel, which owns the schedule. */
export type RunTicks = (ctx: SimContext, ticks: number) => void;

function fillStorage(ctx: SimContext, cmd: DevFillStorageCommand): Failure | null {
  const state = ctx.state;
  const content = ctx.content;
  const grid = state.grid;
  let good = -1;
  for (let g = 0; g < content.goods.length; g++) if (content.goods[g]?.id === cmd.good) good = g;
  if (good < 0) return fail("reject.dev.unknownGood", cmd.x, cmd.y);
  if (cmd.x < 0 || cmd.y < 0 || cmd.x >= grid.width || cmd.y >= grid.height) return fail("reject.place.outOfBounds", cmd.x, cmd.y);
  const b = state.buildings;
  const id = grid.layers.occupant[cmd.y * grid.width + cmd.x] as number;
  const slot = id === NO_ENTITY ? -1 : resolveId(b, id);
  const storage = slot < 0 || b.ruin[slot] === RUIN_RUBBLE ? null : kindOf(content, b, slot).storage;
  if (storage === null) return fail("reject.dev.notStorage", cmd.x, cmd.y);
  const category = content.goods[good]?.category;
  let takes = false;
  for (let k = 0; k < storage.accepts.length; k++) if (storage.accepts[k] === category) takes = true;
  const room = storageRoom(ctx, slot);
  if (!takes || room <= 0) return fail("reject.dev.notStorage", cmd.x, cmd.y);
  const cell = slot * state.stock.width + good;
  state.stock.data[cell] = (state.stock.data[cell] as number) + room;
  enter(ctx, BOOK_MADE, good, room);
  ctx.events.push({ kind: "goodsStored", id: idOfSlot(b, slot), good, amount: room });
  return null;
}

/** Applies one developer command. `runTicks` advances time for "devFastForward". */
export function applyDevCommand(ctx: SimContext, command: DevCommand, runTicks: RunTicks): Failure | null {
  const state = ctx.state;
  switch (command.kind) {
    case "devGrantFunds": {
      const line = state.ledgerThisYear[LEDGER_GIFTS] as number;
      if (command.amount < 1 || command.amount > INT32_MAX - (state.funds > line ? state.funds : line)) return fail("reject.dev.badValue", -1, -1);
      book(state, LEDGER_GIFTS, command.amount);
      break;
    }
    case "devSetNextFlood": {
      const strength = state.floodWeights.length === 0 ? -1 : floodStrengthIds(ctx.content).indexOf(command.strength);
      if (strength < 0) return fail("reject.dev.unknownStrength", -1, -1);
      // A year whose Reading has been made already has its flood: that one is replaced.
      // Otherwise the strength waits for the next flood to be decided.
      if (state.floodNextPlusOne > 0) state.floodNextPlusOne = strength + 1;
      else state.floodPresetPlusOne = strength + 1;
      break;
    }
    case "devFillStorage": {
      const refused = fillStorage(ctx, command);
      if (refused !== null) return refused;
      break;
    }
    case "devFastForward": {
      const calendar = ctx.content.calendar;
      const daysPerYear = calendar.daysPerMonth * calendar.months.length;
      if (command.days < 1 || command.days > daysPerYear) return fail("reject.dev.badValue", -1, -1);
      const ticks = command.days * calendar.ticksPerDay;
      if (ticks > INT32_MAX - state.tick) return fail("reject.dev.badValue", -1, -1);
      // The mark is set first: the days that follow are already those of a marked city.
      state.devCommandsUsed = 1;
      runTicks(ctx, ticks);
      break;
    }
  }
  state.devCommandsUsed = 1;
  ctx.events.push({ kind: "devCommandUsed", command: command.kind });
  return null;
}
