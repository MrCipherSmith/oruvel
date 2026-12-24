// The game loop (architecture "Game loop"; M1-31). An accumulator turns real time into
// whole simulation steps:
//
//   accumulator += min(realDelta, maxFrameDeltaMs) * speed
//   while accumulator >= tickMs and steps < maxStepsPerFrame: step, route events
//   if paused and commands are queued: applyCommands, route events   (FR-TIME-02)
//   alpha = accumulator / tickMs                                     (for the renderer)
//
// Pause and speed are shell state and live here, never in a command (API-M4). The clock and
// the frame scheduler are injected: this file never reads a wall clock itself, so tests
// drive it with a fake clock and by calling `frame()` (the browser pair is in
// `browserClock.ts`). When the steps of a frame hit the cap, the time that was not
// simulated is dropped: the town runs slower instead of spiralling, and `effectiveSpeed`
// says how fast it really runs (FR-TIME-04).

import type { Command, CommandReceipt, Rejection, Sim, SimEvent, SimEventKind } from "@rc/sim-core";
import type { SpeedStep } from "@rc/ui";

import { LOOP_TUNABLES, type LoopTunables } from "./tunables";

/** Real time in milliseconds from any fixed starting point. */
export interface LoopClock {
  now(): number;
}

/** Asks for one call before the next drawn frame; `cancel` takes back a request. */
export interface FrameScheduler {
  request(callback: () => void): number;
  cancel(handle: number): void;
}

/** What the loop needs of the simulation. A `Sim` fits. */
export interface LoopSim {
  enqueue(command: Command): CommandReceipt;
  applyCommands(): ReturnType<Sim["applyCommands"]>;
  step(): ReturnType<Sim["step"]>;
  readonly view: { readonly tick: number; readonly pendingCommands: number };
}

export interface FrameInfo {
  /** The clock's reading at this frame. */
  readonly nowMs: number;
  /** Real time since the frame before, unclamped. */
  readonly realDeltaMs: number;
  /** Simulation steps taken in this frame. */
  readonly steps: number;
  /** The tick counter after the frame. */
  readonly tick: number;
  /** How far the town is between this tick and the next, 0 to below 1: the renderer's interpolation factor. */
  readonly alpha: number;
  readonly paused: boolean;
  readonly speed: SpeedStep;
  readonly effectiveSpeed: number;
}

/** What became of one command given to `GameLoop.enqueue`. */
export interface CommandResult {
  readonly ticket: number;
  /** The command as given; null for a refusal of a command that reached the core another way. */
  readonly command: Command | null;
  /** Null when the command was applied; else why it was refused (a reason code and a tile). */
  readonly rejection: Rejection | null;
  /** The tick counter when it was applied or refused. */
  readonly tick: number;
}

export interface GameLoopOptions {
  readonly sim: LoopSim;
  readonly clock: LoopClock;
  readonly scheduler: FrameScheduler;
  /** Real milliseconds per tick at 1x: `ContentDb.calendar.tickMs`. */
  readonly tickMs: number;
  readonly tunables?: Partial<LoopTunables>;
  readonly paused?: boolean;
  readonly speed?: SpeedStep;
}

type EventOf<K extends SimEventKind> = Extract<SimEvent, { readonly kind: K }>;
type Stop = () => void;

export interface GameLoop {
  /** Starts asking the scheduler for frames. */
  start(): void;
  stop(): void;
  readonly running: boolean;
  /** Runs one frame now. The scheduler's callback is this; tests call it directly. */
  frame(): FrameInfo;

  readonly paused: boolean;
  readonly speed: SpeedStep;
  /** The speed the machine actually reaches, as a factor; 0 while paused (FR-TIME-04). */
  readonly effectiveSpeed: number;
  readonly alpha: number;
  readonly tick: number;
  setPaused(paused: boolean): void;
  togglePause(): void;
  /** Sets the running speed; it does not end a pause. */
  setSpeed(speed: SpeedStep): void;

  /**
   * Queues a command. While the game is paused it is applied at once, without advancing
   * time, so the next preview already sees it (FR-TIME-02); while it runs, the next step
   * applies it. Either way the outcome reaches the `onCommandResults` listeners.
   */
  enqueue(command: Command): CommandReceipt;

  /** Every batch of events a step or an apply reported, in order. */
  onEvents(listener: (events: readonly SimEvent[], tick: number) => void): Stop;
  /** Events of one kind. */
  onEvent<K extends SimEventKind>(kind: K, listener: (event: EventOf<K>, tick: number) => void): Stop;
  onCommandResults(listener: (results: readonly CommandResult[]) => void): Stop;
  /** After every frame: the renderer draws and the bridge samples from here. */
  onFrame(listener: (info: FrameInfo) => void): Stop;
  /** Pause or speed changed. */
  onTimeChange(listener: () => void): Stop;
  /** A step threw (an invariant error): the loop has paused itself and will not step again. */
  onError(listener: (error: unknown) => void): Stop;
  /** Set once a step threw; the loop stays paused. */
  readonly failed: boolean;
}

interface WindowEntry {
  readonly realMs: number;
  readonly simMs: number;
  readonly slowed: boolean;
}

function listeners<T extends unknown[]>(): { add(listener: (...args: T) => void): Stop; emit(...args: T): void; readonly size: number } {
  const list: ((...args: T) => void)[] = [];
  return {
    add(listener) {
      list.push(listener);
      return () => {
        const index = list.indexOf(listener);
        if (index >= 0) list.splice(index, 1);
      };
    },
    emit(...args) {
      for (const listener of [...list]) listener(...args);
    },
    get size() {
      return list.length;
    },
  };
}

export function createGameLoop(options: GameLoopOptions): GameLoop {
  const { sim, clock, scheduler, tickMs } = options;
  const tunables: LoopTunables = { ...LOOP_TUNABLES, ...options.tunables };
  if (!(tickMs > 0)) throw new Error("the game loop needs a positive tick length");

  let paused = options.paused ?? false;
  let speed: SpeedStep = options.speed ?? 1;
  let accumulator = 0;
  let lastNow: number | null = null;
  let handle: number | null = null;
  let failed = false;

  let pending: { readonly ticket: number; readonly command: Command }[] = [];
  let recent: WindowEntry[] = [];

  const eventListeners = listeners<[readonly SimEvent[], number]>();
  const resultListeners = listeners<[readonly CommandResult[]]>();
  const frameListeners = listeners<[FrameInfo]>();
  const timeListeners = listeners<[]>();
  const errorListeners = listeners<[unknown]>();

  /** Hands the outcome of a step or an apply to the listeners. */
  const route = (result: { readonly tick: number; readonly events: readonly SimEvent[]; readonly rejected: readonly Rejection[] }): void => {
    if (result.events.length > 0) eventListeners.emit(result.events, result.tick);
    if (pending.length === 0 && result.rejected.length === 0) return;
    // A step or an apply empties the whole queue, so every pending command has its answer.
    const answered = pending;
    pending = [];
    const results: CommandResult[] = answered.map(({ ticket, command }) => ({
      ticket, command, rejection: result.rejected.find((found) => found.ticket === ticket) ?? null, tick: result.tick,
    }));
    for (const rejection of result.rejected) {
      if (!answered.some((entry) => entry.ticket === rejection.ticket)) {
        results.push({ ticket: rejection.ticket, command: null, rejection, tick: result.tick });
      }
    }
    results.sort((a, b) => a.ticket - b.ticket);
    resultListeners.emit(results);
  };

  const fail = (error: unknown): void => {
    failed = true;
    paused = true;
    timeListeners.emit();
    if (errorListeners.size === 0) throw error;
    errorListeners.emit(error);
  };

  const effectiveSpeed = (): number => {
    if (paused) return 0;
    let realMs = 0;
    let simMs = 0;
    let slowed = false;
    for (const entry of recent) {
      realMs += entry.realMs;
      simMs += entry.simMs;
      slowed ||= entry.slowed;
    }
    // While no frame of the window was held back, the town runs at the chosen speed; the
    // count of whole steps would only add the jitter of the accumulator to that.
    if (!slowed || realMs <= 0) return speed;
    return Math.min(speed, Math.round((simMs * 10) / realMs) / 10);
  };

  const info = (nowMs: number, realDeltaMs: number, steps: number): FrameInfo => ({
    nowMs, realDeltaMs, steps, tick: sim.view.tick, alpha: accumulator / tickMs, paused, speed, effectiveSpeed: effectiveSpeed(),
  });

  const frame = (): FrameInfo => {
    const nowMs = clock.now();
    const realDeltaMs = lastNow === null ? 0 : Math.max(0, nowMs - lastNow);
    lastNow = nowMs;
    let steps = 0;
    if (!paused && !failed) {
      accumulator += Math.min(realDeltaMs, tunables.maxFrameDeltaMs) * speed;
      try {
        while (accumulator >= tickMs && steps < tunables.maxStepsPerFrame) {
          route(sim.step());
          accumulator -= tickMs;
          steps += 1;
        }
      } catch (error) {
        fail(error);
      }
      // The cap was hit with whole ticks still owed: they are dropped, not saved up.
      const capped = accumulator >= tickMs;
      if (capped) accumulator %= tickMs;
      recent.push({ realMs: realDeltaMs, simMs: steps * tickMs, slowed: capped || realDeltaMs > tunables.maxFrameDeltaMs });
      let total = 0;
      for (const entry of recent) total += entry.realMs;
      while (recent.length > 1 && total - (recent[0]?.realMs ?? 0) >= tunables.effectiveSpeedWindowMs) {
        total -= recent.shift()?.realMs ?? 0;
      }
    } else if (!failed && sim.view.pendingCommands > 0) {
      // Paused: building, demolishing and policy changes take effect now; the date stays.
      route(sim.applyCommands());
    }
    const result = info(nowMs, realDeltaMs, steps);
    frameListeners.emit(result);
    return result;
  };

  const onScheduled = (): void => {
    handle = scheduler.request(onScheduled);
    frame();
  };

  const changeTime = (change: () => void): void => {
    change();
    recent = [];
    timeListeners.emit();
  };

  const setPaused = (next: boolean): void => {
    // After a failed step the town stays paused: stepping a broken state again helps nobody.
    if (next === paused || (failed && !next)) return;
    changeTime(() => {
      paused = next;
    });
  };

  return {
    start() {
      if (handle !== null) return;
      lastNow = clock.now();
      handle = scheduler.request(onScheduled);
    },
    stop() {
      if (handle === null) return;
      scheduler.cancel(handle);
      handle = null;
    },
    get running() {
      return handle !== null;
    },
    frame,
    get paused() {
      return paused;
    },
    get speed() {
      return speed;
    },
    get effectiveSpeed() {
      return effectiveSpeed();
    },
    get alpha() {
      return accumulator / tickMs;
    },
    get tick() {
      return sim.view.tick;
    },
    get failed() {
      return failed;
    },
    setPaused,
    togglePause() {
      setPaused(!paused);
    },
    setSpeed(next) {
      if (next === speed) return;
      changeTime(() => {
        speed = next;
      });
    },
    enqueue(command) {
      const receipt = sim.enqueue(command);
      if (!receipt.queued) {
        // Could not even be read: refused in the receipt, and reported like any refusal.
        const reason = receipt.reason;
        if (reason !== null) {
          resultListeners.emit([{
            ticket: receipt.ticket, command, tick: sim.view.tick,
            rejection: { ticket: receipt.ticket, commandKind: String((command as { kind?: unknown }).kind), reason, x: -1, y: -1 },
          }]);
        }
        return receipt;
      }
      pending.push({ ticket: receipt.ticket, command });
      if (paused && !failed) route(sim.applyCommands());
      return receipt;
    },
    onEvents: (listener) => eventListeners.add(listener),
    onEvent(kind, listener) {
      return eventListeners.add((events, tick) => {
        for (const event of events) {
          if (event.kind === kind) listener(event as EventOf<typeof kind>, tick);
        }
      });
    },
    onCommandResults: (listener) => resultListeners.add(listener),
    onFrame: (listener) => frameListeners.add(listener),
    onTimeChange: (listener) => timeListeners.add(listener),
    onError: (listener) => errorListeners.add(listener),
  };
}
