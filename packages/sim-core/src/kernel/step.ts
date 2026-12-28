// The two ways time and commands touch the state. `applyQueue` is the ONE routine that
// applies commands; `stepTick` calls it at the start of a tick, and the public
// `applyCommands()` calls it alone, without advancing time (FR-TIME-02, API-M1).
// Which systems a tick runs and in what order, with the places kept for the systems still to
// come, is written down in one place: `SYSTEM_ORDER` in scheduler.ts.
import type { Command, Rejection } from "../api/commands";
import type { Failure } from "../systems/build/build";
import { demolishArea, fail, placeBuilding, placeLots, placePlot, placeRoad, turnBuilding, undoLastPlacement } from "../systems/build/build";
import { applyDevCommand } from "../systems/dev/dev";
import { setSectorOrder, setTaxStep, setWageStep, switchBuilding, switchSector } from "../systems/economy/orders";
import { setGoodPolicy } from "../systems/goods/policy";
import { holdFeast } from "../systems/keepers/feast";
import { setOffering } from "../systems/keepers/offering";
import { MISSION_LOST, continueMission } from "../systems/mission/mission";
import { answerWareOrder, sendWareOrder } from "../systems/mission/order";
import { openRoute, setTradePolicy } from "../systems/trade/routes";
import { answerRequest, sendRequest } from "../systems/mission/requests";
import { answerGuests } from "../systems/mission/guests";
import { nameFirstChild } from "../systems/families/first-child";
import { raiseFamilies } from "../systems/families/offer";
import { admitVisitors, letVisitorsBuy, tradeWithVisitors } from "../systems/mission/visitors";
import { answerQuestion } from "../systems/mission/question";
import { rebuild } from "../systems/risk/fire";
import { pauseSite, setLodge, setPlotCrop, setRecipe } from "../systems/works/orders";
import { setLeaves } from "../systems/works/leave";
import { openReserves, setReserve } from "../systems/works/reserve";
import { setPlotSilt, setSiltFirst } from "../systems/works/spread";
import { SimInvariantError } from "./errors";
import { INT32_MAX } from "./fixed";
import { runSchedule } from "./scheduler";
import type { Schedule } from "./scheduler";
import type { SimContext } from "./state";

function applyCommand(ctx: SimContext, schedule: Schedule<SimContext>, command: Command): Failure | null {
  // A lost town takes no orders, whatever they are.
  if (ctx.state.missionStatus === MISSION_LOST) return fail("reject.mission.lost", -1, -1);
  switch (command.kind) {
    case "placeRoad": return placeRoad(ctx, command);
    case "placeBuilding": return placeBuilding(ctx, command);
    case "demolishArea": return demolishArea(ctx, command);
    case "placePlot": return placePlot(ctx, command);
    case "placeLots": return placeLots(ctx, command);
    case "undoLastPlacement": return undoLastPlacement(ctx);
    case "turnBuilding": return turnBuilding(ctx, command);
    case "rebuild": return rebuild(ctx, command);
    case "continueMission": return continueMission(ctx, command);
    case "answerQuestion": return answerQuestion(ctx, command);
    case "setTaxStep": return setTaxStep(ctx, command);
    case "setWageStep": return setWageStep(ctx, command);
    case "setSectorOrder": return setSectorOrder(ctx, command);
    case "switchSector": return switchSector(ctx, command);
    case "switchBuilding": return switchBuilding(ctx, command);
    case "setGoodPolicy": return setGoodPolicy(ctx, command);
    case "answerWareOrder": return answerWareOrder(ctx, command);
    case "sendWareOrder": return sendWareOrder(ctx, command);
    case "answerRequest": return answerRequest(ctx, command);
    case "sendRequest": return sendRequest(ctx, command);
    case "openRoute": return openRoute(ctx, command);
    case "setTradePolicy": return setTradePolicy(ctx, command);
    case "tradeWithVisitors": return tradeWithVisitors(ctx, command);
    case "answerGuests": return answerGuests(ctx, command);
    case "admitVisitors": return admitVisitors(ctx, command);
    case "letVisitorsBuy": return letVisitorsBuy(ctx);
    case "raiseFamilies": return raiseFamilies(ctx);
    case "nameFirstChild": return nameFirstChild(ctx, command.choice);
    case "setOffering": return setOffering(ctx, command);
    case "holdFeast": return holdFeast(ctx, command);
    case "setPlotCrop": return setPlotCrop(ctx, command);
    case "setRecipe": return setRecipe(ctx, command);
    case "setLodge": return setLodge(ctx, command);
    case "pauseSite": return pauseSite(ctx, command);
    case "setReserve": return setReserve(ctx, command);
    case "setLeaves": return setLeaves(ctx, command);
    case "openReserves": return openReserves(ctx, command);
    case "setSiltFirst": return setSiltFirst(ctx, command);
    case "setPlotSilt": return setPlotSilt(ctx, command);
    case "devGrantFunds":
    case "devSetNextFlood":
    case "devFillStorage":
    case "devFastForward":
      return applyDevCommand(ctx, command, (c, ticks) => {
        for (let i = 0; i < ticks; i++) runTick(c, schedule);
      });
  }
}

/** One tick of the systems, without the command queue. */
function runTick(ctx: SimContext, schedule: Schedule<SimContext>): void {
  const state = ctx.state;
  if (state.tick >= INT32_MAX) throw new SimInvariantError("the tick counter is full");
  runSchedule(schedule, state.tick, ctx);
  state.tick += 1;
  state.seqInTick = 0;
}

/**
 * Applies every queued command in arrival order. An accepted command is appended to the
 * command log with the tick it was applied in and its sequence number within that tick; a
 * refused one is reported in `rejected` and changes nothing. No system runs and the tick
 * does not move, with one exception: the developer command "devFastForward" runs whole
 * ticks, and the commands behind it in the queue are applied at the tick it ends on.
 */
export function applyQueue(ctx: SimContext, schedule: Schedule<SimContext>, rejected: Rejection[]): void {
  const state = ctx.state;
  const queue = state.queue;
  for (let i = 0; i < queue.length; i++) {
    const entry = queue[i];
    if (entry === undefined) continue;
    const tick = state.tick;
    const seq = state.seqInTick;
    const refused = applyCommand(ctx, schedule, entry.command);
    if (refused === null) {
      state.log.push({ tick, seq, command: entry.command });
      if (state.tick === tick) state.seqInTick = seq + 1;
    } else {
      rejected.push({
        ticket: entry.ticket, commandKind: entry.command.kind,
        reason: refused.reason, x: refused.x, y: refused.y,
      });
    }
  }
  queue.length = 0;
}

/** Advances exactly one tick: apply the queue, run the due systems in order, count the tick. */
export function stepTick(ctx: SimContext, schedule: Schedule<SimContext>, rejected: Rejection[]): void {
  if (ctx.state.tick >= INT32_MAX) throw new SimInvariantError("the tick counter is full");
  applyQueue(ctx, schedule, rejected);
  runTick(ctx, schedule);
}
