// Shared by the tests of this folder, not shipped: a small town on the real simulation, a
// save store in memory with a counted clock, and files that stay in memory.

import type { MissionDef } from "@rc/content";
import { createMemoryStorage, createSaveService, type MemorySaveStorage, type SaveEnvelope, type SaveService, type SaveStamp, type SlotKind } from "@rc/save";
import { createSim, loadSim, type SaveDoc, type Sim } from "@rc/sim-core";

import { content, mapFromRows, rowPath } from "../loop/testSupport";
import type { MissionNames } from "./cities";
import type { FilePort } from "./frontBridge";

export { content };

export const MISSION = "m01_first_furrow";
const MAP = mapFromRows("saves-test", new Array<string>(10).fill(`${".".repeat(16)}ffff~~`));

/** A town with a road of `roadTo` tiles, after `ticks` ticks. */
export function town(roadTo = 8, ticks = 0): Sim {
  const sim = createSim(content, MAP, { id: MISSION, startFunds: 1500 } as MissionDef, 7);
  sim.enqueue({ kind: "placeRoad", road: "road_dirt", path: rowPath(0, roadTo, 4) });
  if (sim.applyCommands().rejected.length > 0) throw new Error("the test town's road was refused");
  for (let i = 0; i < ticks; i++) sim.step();
  return sim;
}

export const revive = (doc: SaveDoc): Sim => loadSim(content, doc);

export const missions: MissionNames = (missionId) => (missionId === MISSION ? { townKey: "mission.m01.town", missionKey: "mission.m01.title" } : null);

/** What a save's envelope says about a town; `createdAt` is the test's own count, never a clock. */
export function stampOf(sim: Sim, slotKind: SlotKind, createdAt: number, name?: string): SaveStamp {
  const { yearIndex, monthIndex, dayIndex } = sim.view.date();
  return {
    gameVersion: "test-build",
    createdAt,
    slotKind,
    calendar: { yearIndex, monthIndex, dayIndex },
    population: sim.view.city().population,
    playtimeMs: 65_000,
    devCommandsUsed: false,
    start: sim.view.start,
    ...(name === undefined ? {} : { name }),
    ui: { camera: { x: 12, y: 5, zoom: 1.5 }, guidance: { log: ["herald.test"], guide: { step: 2 } } },
  };
}

export interface TestStore {
  readonly storage: MemorySaveStorage;
  readonly saves: SaveService;
  /** Whether the store takes writes: the game's own switch. */
  writable: boolean;
}

export function testStore(): TestStore {
  const storage = createMemoryStorage();
  const store: TestStore = {
    storage,
    writable: true,
    saves: createSaveService({ storage, compression: null, mayWrite: () => store.writable }),
  };
  return store;
}

/** Breaks the stored record of a save the way a failing disk would: the index still lists it as good. */
export function damage(storage: MemorySaveStorage, slotId: string): void {
  const record = storage.records.get(slotId) as SaveEnvelope;
  const bytes = new Uint8Array(record.payload.slice(0));
  const middle = bytes.length >> 1;
  for (let i = 0; i < 16; i++) bytes[middle + i] = (bytes[middle + i] ?? 0) ^ 0xff;
  storage.records.set(slotId, { ...record, payload: bytes.buffer });
}

/** Stores a save again as a newer version of the game would have written it. */
export async function fromNewerVersion(storage: MemorySaveStorage, slotId: string, gameVersion: string): Promise<void> {
  const record = storage.records.get(slotId) as SaveEnvelope;
  const written = await storage.writeSave(slotId, { ...record, saveVersion: record.saveVersion + 50, gameVersion }, "replace");
  if (!written.ok) throw new Error(written.reason);
}

export interface MemoryFiles extends FilePort {
  /** Files handed to the player, in order. */
  readonly kept: { readonly fileName: string; readonly bytes: Uint8Array }[];
  /** The file the player will choose next, or null for a closed chooser. */
  offered: Uint8Array | null;
  /** False: the browser refuses to hand a file over. Null: the player closed the sheet. */
  accepts: boolean | null;
}

export function memoryFiles(): MemoryFiles {
  const files: MemoryFiles = {
    kept: [],
    offered: null,
    accepts: true,
    save(fileName, bytes) {
      if (files.accepts) files.kept.push({ fileName, bytes });
      return Promise.resolve(files.accepts);
    },
    pick: () => Promise.resolve(files.offered),
  };
  return files;
}

/** A timer that moves only when the test says so. */
export function fakeTimer() {
  let now = 0;
  let waiting: { at: number; run: () => void }[] = [];
  return {
    timer: (delayMs: number, run: () => void) => {
      const entry = { at: now + delayMs, run };
      waiting.push(entry);
      return () => {
        waiting = waiting.filter((other) => other !== entry);
      };
    },
    pass(ms: number) {
      now += ms;
      for (const entry of waiting.filter((one) => one.at <= now)) {
        if (!waiting.includes(entry)) continue;
        waiting = waiting.filter((other) => other !== entry);
        entry.run();
      }
    },
  };
}
