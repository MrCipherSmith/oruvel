// createSim, loadSim and the Sim object: the whole public behaviour of the core.
import type { ContentDb, MapDoc, MissionDef } from "@rc/content";
import { contextFor, newState } from "../kernel/context";
import { GRID_LAYER_NAMES } from "../grid/grid";
import { checkDerived, createDerived, rebuildDerivedLayers } from "../kernel/derived";
import { SimLoadError } from "../kernel/errors";
import { SYSTEM_ORDER, buildSchedule } from "../kernel/scheduler";
import type { SimContext } from "../kernel/state";
import { applyQueue, stepTick } from "../kernel/step";
import { hashState } from "../serialize/canonical";
import { decodeState } from "../serialize/decode";
import { encodeState } from "../serialize/encode";
import type { SaveDoc } from "../serialize/savedoc";
import { normalizeCommand } from "./commands";
import type { Command, CommandReceipt, Rejection } from "./commands";
import type { SimEvent } from "./events";
import { createView } from "./view";
import type { SimView } from "./view";

export interface StepResult {
  /** The tick counter after the step. */
  readonly tick: number;
  readonly events: readonly SimEvent[];
  readonly rejected: readonly Rejection[];
}

export interface ApplyResult {
  /** The tick counter: unchanged by the call, unless the developer command "devFastForward" was applied. */
  readonly tick: number;
  readonly events: readonly SimEvent[];
  readonly rejected: readonly Rejection[];
}

export interface Sim {
  /**
   * Queues a command. It is checked against the world when applied: at the start of the
   * next step(), or by applyCommands(). Never throws; a command that cannot even be read
   * is refused in the receipt.
   */
  enqueue(command: Command): CommandReceipt;
  /**
   * Applies the queue now WITHOUT advancing time: the tick does not move and no system
   * runs. The shell calls this while the game is paused. (The developer command
   * "devFastForward" is the one command that moves time itself.)
   */
  applyCommands(): ApplyResult;
  /** Advances exactly one tick: applies the queue, then runs the due systems. */
  step(): StepResult;
  /** Read-only accessors over live state, valid until the next step() or applyCommands(). */
  readonly view: SimView;
  /** A copy of the whole state as a SaveDoc of the current schema version. */
  serialize(): SaveDoc;
  /**
   * Puts this city back to a document that `serialize()` of this same Sim gave earlier: the
   * shell's way to go back to a moment (it then gives again the commands it wants to keep and
   * steps to where it was). The object and its view stay the same; all derived data is built
   * from scratch, as for `loadSim`. The command log keeps what was accepted before the
   * document's moment; the queue of this object stays as it is, and the commands that were
   * waiting when the document was taken are not taken from it. Throws SimLoadError, changing
   * nothing, for a document that does not load or is of another map.
   */
  restore(doc: SaveDoc): void;
  /** Unsigned 32-bit hash of the canonical state. */
  hash(): number;
  /**
   * The debug check of the derived data (SIM-M14): rebuilds every derived layer from
   * scratch and compares. Returns one line per problem, an empty list when all is well.
   * Changes nothing. Meant for tests and developer builds; it costs a pass over the map.
   */
  debugCheck(): string[];
}

function makeSim(ctx: SimContext): Sim {
  const { state, content } = ctx;
  const schedule = buildSchedule(SYSTEM_ORDER, content.calendar);
  const view = createView(ctx);
  let nextTicket = state.queue.length;
  return {
    enqueue(command) {
      const ticket = nextTicket++;
      const normal = normalizeCommand(command);
      if (typeof normal === "string") return { ticket, queued: false, reason: normal };
      state.queue.push({ ticket, command: normal });
      return { ticket, queued: true, reason: null };
    },
    applyCommands() {
      const events: SimEvent[] = [];
      const rejected: Rejection[] = [];
      ctx.events = events;
      applyQueue(ctx, schedule, rejected);
      return { tick: state.tick, events, rejected };
    },
    step() {
      const events: SimEvent[] = [];
      const rejected: Rejection[] = [];
      ctx.events = events;
      stepTick(ctx, schedule, rejected);
      return { tick: state.tick, events, rejected };
    },
    view,
    serialize: () => encodeState(state, content),
    restore(doc) {
      const next = decodeState(doc, content);
      const layers = state.grid.layers;
      if (next.mapId !== state.mapId || next.grid.width !== state.grid.width || next.grid.height !== state.grid.height) {
        throw new SimLoadError("load.inconsistent", "the document is of another map");
      }
      const kept = { grid: state.grid, queue: state.queue, log: state.log };
      // What was accepted at or after the document's moment has not happened.
      let logged = 0;
      while (logged < kept.log.length) {
        const entry = kept.log[logged];
        if (entry === undefined || entry.tick > next.tick || (entry.tick === next.tick && entry.seq >= next.seqInTick)) break;
        logged++;
      }
      kept.log.length = logged;
      // The grid's arrays are filled, not replaced: the view hands them out.
      for (let i = 0; i < GRID_LAYER_NAMES.length; i++) {
        const name = GRID_LAYER_NAMES[i] as (typeof GRID_LAYER_NAMES)[number];
        layers[name].set(next.grid.layers[name]);
      }
      Object.assign(state, next, kept);
      // The flood's rules come from the content and the low-water level, which never change.
      Object.assign(ctx.derived, createDerived(state, content, null), { flood: ctx.derived.flood });
      rebuildDerivedLayers(state, ctx.derived, content);
      ctx.pathResults.length = 0;
    },
    hash: () => hashState(state),
    debugCheck: () => checkDerived(state, ctx.derived, content),
  };
}

/**
 * Starts a new city on a map. The seed is taken as a 32-bit integer. Throws SimLoadError
 * when the map document is not usable with this content (a data error, not a player one).
 */
export function createSim(content: ContentDb, map: MapDoc, mission: MissionDef, seed: number): Sim {
  return makeSim(contextFor(newState(content, map, mission, seed), content, mission));
}

/**
 * Restores a city from a SaveDoc of the current schema version. Throws SimLoadError (with
 * a text-key code) when the document is damaged, too new, or names content that no longer
 * exists.
 */
export function loadSim(content: ContentDb, doc: SaveDoc): Sim {
  return makeSim(contextFor(decodeState(doc, content), content, null));
}
