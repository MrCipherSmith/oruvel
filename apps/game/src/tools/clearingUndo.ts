// Taking a clearing back. A clearing cannot be undone piece by piece: with a house go its
// residents, with a store its goods, with a workshop its workers and the walkers it had out.
// So the shell does not rebuild anything. It keeps the town as it stood just before the
// clearing was applied, and "take it back" puts the town back to that moment and lets it
// live again, without the clearing, up to the tick it had reached: the town is then exactly
// what it would be had the clearing never been given, with every resident, good and ring.
//
// The simulation knows nothing of this. It is asked for a copy of its state (`serialize`),
// told to go back to it (`restore`) and stepped; the same seed and the same commands give the
// same town again (SIM determinism), so nothing is invented here.
//
// The offer ends with the next accepted command (a later placement has its own undo, and a
// town that was built on cannot be put back under it) and after `undoClearingTicks` ticks:
// living that long again in one frame would be felt.

import type { Command, SaveDoc } from "@rc/sim-core";

/** The part of the simulation this needs (`Sim` fits). */
export interface RewindSim {
  enqueue(command: Command): { readonly ticket: number; readonly queued: boolean; readonly reason: string | null };
  applyCommands(): { readonly tick: number; readonly events: readonly unknown[]; readonly rejected: readonly unknown[] };
  step(): { readonly tick: number; readonly events: readonly unknown[]; readonly rejected: readonly unknown[] };
  serialize(): SaveDoc;
  restore(doc: SaveDoc): void;
  readonly view: {
    readonly tick: number;
    readonly pendingCommands: number;
    readonly commandLog: readonly { readonly tick: number; readonly command: Command }[];
  };
}

export interface ClearingUndoOptions<S extends RewindSim> {
  readonly sim: S;
  /** `ToolTunables.undoClearingTicks`. */
  readonly maxTicks: number;
}

export interface ClearingUndo<S extends RewindSim> {
  /** Give the loop these in place of the simulation's own: they note the town before a clearing is applied. */
  enqueue: S["enqueue"];
  applyCommands(): ReturnType<S["applyCommands"]>;
  step(): ReturnType<S["step"]>;
  /** True while the last accepted command is a clearing that can still be taken back. */
  available(): boolean;
  /**
   * Takes the clearing back. False, with nothing changed, when there is none to take back.
   * What happened in the town while it lived again is not reported tick by tick: whoever
   * mirrors the town reads it anew afterwards.
   */
  undo(): boolean;
}

interface Kept {
  /** The town just before the commands of the clearing's batch were applied. */
  readonly doc: SaveDoc;
  /** Commands accepted in that batch before the clearing: they are given again. */
  readonly earlier: readonly Command[];
  /** The tick the clearing was applied in, and the length of the log right after it. */
  readonly tick: number;
  readonly logLength: number;
}

export function createClearingUndo<S extends RewindSim>(options: ClearingUndoOptions<S>): ClearingUndo<S> {
  const { sim, maxTicks } = options;
  /** A clearing is waiting in the queue: the town is copied before the queue is applied. */
  let waiting = false;
  let kept: Kept | null = null;

  const apply = <R>(run: () => R): R => {
    const before = waiting ? { doc: sim.serialize(), logLength: sim.view.commandLog.length } : null;
    waiting = false;
    const result = run();
    const log = sim.view.commandLog;
    // Anything accepted after the clearing ends the offer.
    if (kept !== null && log.length !== kept.logLength) kept = null;
    if (before !== null && log.length > before.logLength && log[log.length - 1]?.command.kind === "demolishArea") {
      const last = log[log.length - 1];
      kept = {
        doc: before.doc,
        earlier: log.slice(before.logLength, log.length - 1).map((entry) => entry.command),
        tick: last?.tick ?? sim.view.tick,
        logLength: log.length,
      };
    }
    return result;
  };

  const available = (): boolean =>
    kept !== null && sim.view.commandLog.length === kept.logLength && sim.view.pendingCommands === 0 && sim.view.tick - kept.tick <= maxTicks;

  return {
    enqueue: ((command: Command) => {
      if (command.kind === "demolishArea") waiting = true;
      return sim.enqueue(command);
    }) as S["enqueue"],
    applyCommands: () => apply(() => sim.applyCommands() as ReturnType<S["applyCommands"]>),
    step: () => apply(() => sim.step() as ReturnType<S["step"]>),
    available,
    undo() {
      if (kept === null || !available()) return false;
      const { doc, earlier } = kept;
      const now = sim.view.tick;
      kept = null;
      sim.restore(doc);
      if (earlier.length > 0) {
        for (const command of earlier) sim.enqueue(command);
        sim.applyCommands();
      }
      while (sim.view.tick < now) sim.step();
      return true;
    },
  };
}
