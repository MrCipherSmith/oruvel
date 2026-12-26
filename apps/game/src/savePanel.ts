// Dev save panel of the S3 spike (M0-26), shown with `?debug=1&save=only`, or `&save=1` beside a scene. Plain DOM,
// dev-only English from `devText.ts`. It is scaffolding for the persistence checks, not
// the game's save interface: a scripted city from `devCity.ts`, the real `@rc/save`
// package on IndexedDB, and one button per operation. Every operation is also a method
// of `window.__save`, which is what the S3 harness (`tools/shots`, script `s3`) drives.
//
// As in the game shell, the city is autosaved when the page is hidden or left
// (`visibilitychange`, `pagehide`) if it changed since the last save.

import { loadBaseContent, loadContentOfSave, type ContentDb } from "@rc/content";
import {
  AUTOSAVE_RING_SIZE,
  SAVE_FILE_EXTENSION,
  createIndexedDbStorage,
  createSaveService,
  detectCompression,
  dropRetiredGoods,
  estimateStorage,
  fileToEnvelope,
  isPersisted,
  requestPersistence,
  saveFileBlob,
  type RingSpec,
  type SaveFailure,
  type SaveResult,
  type SaveStamp,
  type SlotInfo,
  type SlotKind,
} from "@rc/save";
import { loadSim, type SaveDoc, type Sim } from "@rc/sim-core";

import { createDevCity, type DevCity } from "./devCity.js";
import { devText } from "./devText.js";

/** A failure as plain data: `@rc/save` failures pass through unchanged. */
export type Failed = Pick<SaveFailure, "ok" | "kind" | "reason" | "detail">;
export type Outcome<T> = ({ readonly ok: true } & T) | Failed;

export interface CityInfo {
  readonly tick: number;
  /** State hash of the simulation, unsigned 32-bit. */
  readonly hash: number;
  readonly buildings: number;
  readonly walkers: number;
  readonly side: number;
  /** The city changed since it was last saved or loaded. */
  readonly dirty: boolean;
}

export interface SlotRow {
  readonly slotId: string;
  readonly seq: number;
  readonly status: string;
  readonly storedBytes: number;
  readonly tick: number | null;
  readonly slotKind: string | null;
  readonly payloadEncoding: string | null;
  readonly payloadLength: number | null;
}

export interface WrittenInfo {
  readonly slotId: string;
  readonly seq: number;
  readonly storedBytes: number;
  /** Hash of the city that was saved (for an import: of the city in the file). */
  readonly hash: number;
  readonly tick: number;
  readonly ms: number;
}

export interface LoadedInfo {
  readonly slotId: string;
  /** Hash of the city after loading. */
  readonly hash: number;
  readonly tick: number;
  readonly ms: number;
}

export interface SaveAutomation {
  ready: boolean;
  readonly compression: "gzip" | "none";
  /** Autosave when the page is hidden or left. On by default. */
  saveOnHide: boolean;
  /** Result of the last file import, and how many imports have finished. */
  lastImport: Outcome<WrittenInfo> | null;
  imports: number;
  newCity(side?: number, seed?: number): CityInfo;
  step(ticks: number): CityInfo;
  info(): CityInfo;
  save(slotId: string): Promise<Outcome<WrittenInfo>>;
  autosave(): Promise<Outcome<WrittenInfo & { readonly replaced: string | null }>>;
  list(): Promise<Outcome<{ readonly slots: readonly SlotRow[]; readonly lastGoodSlotId: string | null }>>;
  load(slotId: string): Promise<Outcome<LoadedInfo>>;
  loadNewest(): Promise<Outcome<{ readonly loaded: LoadedInfo | null; readonly damaged: readonly string[] }>>;
  /** Builds the file and starts a browser download of it. */
  exportSlot(slotId: string): Promise<Outcome<{ readonly fileName: string; readonly bytes: number }>>;
  importFile(file: Blob): Promise<Outcome<WrittenInfo>>;
  remove(slotId: string): Promise<Outcome<{ readonly slots: number }>>;
  persist(): Promise<Outcome<{ readonly granted: boolean }>>;
  persisted(): Promise<Outcome<{ readonly persisted: boolean }>>;
  estimate(): Promise<Outcome<{ readonly usage: number | null; readonly quota: number | null }>>;
}

declare global {
  interface Window {
    __save?: SaveAutomation;
  }
}

export interface SavePanel {
  readonly automation: SaveAutomation;
  /** Autosaves the city; rejects when the save failed. For the "save, then reload" update hook. */
  saveNow(): Promise<void>;
}

const DEFAULT_SIDE = 48;
const DEFAULT_SEED = 20261223;
const AUTOSAVE_RING: RingSpec = { prefix: "dev-city/auto/", size: AUTOSAVE_RING_SIZE };
const MANUAL_SLOT = "dev-city/manual/1";

function failed(failure: SaveFailure): Failed {
  return { ok: false, kind: failure.kind, reason: failure.reason, detail: failure.detail };
}

function rowOf(slot: SlotInfo): SlotRow {
  return {
    slotId: slot.slotId,
    seq: slot.seq,
    status: slot.status,
    storedBytes: slot.storedBytes,
    tick: slot.header?.tick ?? null,
    slotKind: slot.header?.slotKind ?? null,
    payloadEncoding: slot.header?.payloadEncoding ?? null,
    payloadLength: slot.header?.payloadLength ?? null,
  };
}

function button(label: string, onClick: () => void): HTMLButtonElement {
  const element = document.createElement("button");
  element.type = "button";
  element.textContent = label;
  element.addEventListener("click", onClick);
  return element;
}

export function mountSavePanel(root: HTMLElement): SavePanel {
  const content = loadBaseContent();
  const compression = detectCompression();
  const service = createSaveService({ storage: createIndexedDbStorage(), compression });
  // A save is opened with the data of the mission it names in its header. The document is
  // revived without waiting, so the data it needs is fetched before (`fetchContentOf`).
  const contents = new Map<string, ContentDb>();
  const fetchContentOf = async (missionId: string): Promise<void> => {
    if (!contents.has(missionId)) contents.set(missionId, await loadContentOfSave(missionId));
  };
  const fetchContentOfSlots = async (wanted: (slot: SlotInfo) => boolean): Promise<void> => {
    const index = await service.list();
    if (!index.ok) return;
    for (const slot of index.value.slots) if (slot.header !== null && wanted(slot)) await fetchContentOf(slot.header.missionId);
  };
  const revive = (doc: SaveDoc): Sim => {
    const own = contents.get(doc.missionId) ?? content;
    return loadSim(own, dropRetiredGoods(doc, own).doc);
  };

  let city: DevCity = createDevCity(content, DEFAULT_SIDE, DEFAULT_SEED);
  let dirty = true;
  let verifiedThisSession = false;

  const info = (): CityInfo => ({
    tick: city.sim.view.tick,
    hash: city.sim.hash(),
    buildings: city.sim.view.buildings.count,
    walkers: city.sim.view.walkers.count,
    side: city.side,
    dirty,
  });

  // The shell reads the clock; the simulation and the save package never do.
  const stamp = (slotKind: SlotKind): SaveStamp => {
    const { yearIndex, monthIndex, dayIndex } = city.sim.view.date();
    return {
      gameVersion: __BUILD_ID__,
      createdAt: Date.now(),
      slotKind,
      calendar: { yearIndex, monthIndex, dayIndex },
      population: 0,
      playtimeMs: Math.round(performance.now()),
      devCommandsUsed: true,
    };
  };

  const written = (slot: SlotInfo, hash: number, tick: number, startedAt: number): WrittenInfo => ({
    slotId: slot.slotId,
    seq: slot.seq,
    storedBytes: slot.storedBytes,
    hash,
    tick,
    ms: Math.round(performance.now() - startedAt),
  });

  const adopt = (sim: Sim): void => {
    city = { ...city, sim, side: sim.view.grid.width };
    dirty = false;
  };

  const automation: SaveAutomation = {
    ready: false,
    compression: compression === null ? "none" : "gzip",
    saveOnHide: true,
    lastImport: null,
    imports: 0,
    newCity(side = DEFAULT_SIDE, seed = DEFAULT_SEED) {
      city = createDevCity(content, side, seed);
      dirty = true;
      return info();
    },
    step(ticks) {
      for (let i = 0; i < ticks; i++) {
        city.sim.step();
      }
      dirty = dirty || ticks > 0;
      return info();
    },
    info,
    async save(slotId) {
      const startedAt = performance.now();
      const { hash, tick } = info();
      // Every manual save is read back and checked (architecture.md, "Write verification").
      const result = await service.save(slotId, city.sim.serialize(), stamp("manual"), { verify: true });
      if (!result.ok) {
        return failed(result);
      }
      dirty = false;
      return { ok: true, ...written(result.value, hash, tick, startedAt) };
    },
    async autosave() {
      const startedAt = performance.now();
      const { hash, tick } = info();
      // The first save of a session is read back and checked; later autosaves are not.
      const result = await service.autosave(AUTOSAVE_RING, city.sim.serialize(), stamp("auto"), { verify: !verifiedThisSession });
      if (!result.ok) {
        return failed(result);
      }
      verifiedThisSession = true;
      dirty = false;
      return { ok: true, ...written(result.value.slot, hash, tick, startedAt), replaced: result.value.replaced };
    },
    async list() {
      const result = await service.list();
      return result.ok ? { ok: true, slots: result.value.slots.map(rowOf), lastGoodSlotId: result.value.lastGoodSlotId } : failed(result);
    },
    async load(slotId) {
      const startedAt = performance.now();
      await fetchContentOfSlots((slot) => slot.slotId === slotId);
      const result = await service.load(slotId, revive);
      if (!result.ok) {
        return failed(result);
      }
      adopt(result.value.value);
      return { ok: true, slotId, hash: city.sim.hash(), tick: city.sim.view.tick, ms: Math.round(performance.now() - startedAt) };
    },
    async loadNewest() {
      const startedAt = performance.now();
      await fetchContentOfSlots(() => true);
      const result = await service.loadNewest(AUTOSAVE_RING, revive);
      if (!result.ok) {
        return failed(result);
      }
      const damaged = result.value.damaged.map((entry) => entry.slotId);
      const found = result.value.loaded;
      if (found === null) {
        return { ok: true, loaded: null, damaged };
      }
      adopt(found.value);
      const ms = Math.round(performance.now() - startedAt);
      return { ok: true, loaded: { slotId: found.slotId, hash: city.sim.hash(), tick: city.sim.view.tick, ms }, damaged };
    },
    async exportSlot(slotId) {
      const result = await service.exportSave(slotId);
      if (!result.ok) {
        return failed(result);
      }
      const fileName = `${slotId.replace(/[^A-Za-z0-9._-]+/g, "-")}${SAVE_FILE_EXTENSION}`;
      const link = document.createElement("a");
      link.href = URL.createObjectURL(saveFileBlob(result.value.fileBytes));
      link.download = fileName;
      link.click();
      window.setTimeout(() => {
        URL.revokeObjectURL(link.href);
      }, 60_000);
      return { ok: true, fileName, bytes: result.value.fileBytes.length };
    },
    async importFile(file) {
      const startedAt = performance.now();
      const bytes = new Uint8Array(await file.arrayBuffer());
      // The file is checked in full, the document included, before anything is stored.
      let hash = 0;
      const envelope = fileToEnvelope(bytes);
      if (envelope.ok) await fetchContentOf(envelope.value.missionId);
      const result: SaveResult<{ slot: SlotInfo }> = await service.importSave(bytes, {
        validate: (doc) => {
          const sim = revive(doc);
          hash = sim.hash();
          return sim;
        },
      });
      const outcome: Outcome<WrittenInfo> = result.ok
        ? { ok: true, ...written(result.value.slot, hash, result.value.slot.header?.tick ?? 0, startedAt) }
        : failed(result);
      automation.lastImport = outcome;
      automation.imports++;
      return outcome;
    },
    async remove(slotId) {
      const result = await service.remove(slotId);
      return result.ok ? { ok: true, slots: result.value.slots.length } : failed(result);
    },
    async persist() {
      const result = await requestPersistence();
      return result.ok ? { ok: true, granted: result.value } : failed(result);
    },
    async persisted() {
      const result = await isPersisted();
      return result.ok ? { ok: true, persisted: result.value } : failed(result);
    },
    async estimate() {
      const result = await estimateStorage();
      return result.ok ? { ok: true, usage: result.value.usage, quota: result.value.quota } : failed(result);
    },
  };

  // The panel itself.
  const title = document.createElement("h1");
  title.textContent = devText("dev.save.title", { build: __BUILD_ID__ });
  const cityLine = document.createElement("p");
  cityLine.id = "save-city";
  const actions = document.createElement("div");
  actions.className = "save-actions";
  const slotList = document.createElement("ul");
  slotList.id = "save-slots";
  const importLabel = document.createElement("label");
  importLabel.textContent = devText("dev.save.import");
  const importInput = document.createElement("input");
  importInput.type = "file";
  importInput.id = "save-import";
  importInput.accept = SAVE_FILE_EXTENSION;
  importLabel.append(" ", importInput);
  const log = document.createElement("pre");
  log.id = "save-log";

  const note = (what: string, outcome: unknown): void => {
    log.textContent = `${what}: ${JSON.stringify(outcome)}\n${log.textContent ?? ""}`.slice(0, 4000);
  };

  const refresh = async (): Promise<void> => {
    const current = info();
    cityLine.textContent = devText("dev.save.city", {
      tick: current.tick,
      hash: current.hash.toString(16).padStart(8, "0"),
      buildings: current.buildings,
      walkers: current.walkers,
      side: current.side,
      compression: automation.compression,
    });
    const listed = await automation.list();
    if (!listed.ok) {
      note("list", listed);
      return;
    }
    const rows = listed.slots.map((slot) => {
      const row = document.createElement("li");
      const text = document.createElement("span");
      text.textContent = slot.tick === null
        ? devText("dev.save.slotUnreadable", { slotId: slot.slotId, seq: slot.seq, status: slot.status })
        : devText("dev.save.slot", {
          slotId: slot.slotId,
          seq: slot.seq,
          status: slot.status,
          kind: slot.slotKind ?? "",
          tick: slot.tick,
          bytes: slot.storedBytes,
          encoding: slot.payloadEncoding ?? "",
        });
      row.append(
        text,
        button(devText("dev.save.load"), () => void run(`load ${slot.slotId}`, () => automation.load(slot.slotId))),
        button(devText("dev.save.export"), () => void run(`export ${slot.slotId}`, () => automation.exportSlot(slot.slotId))),
        button(devText("dev.save.remove"), () => void run(`delete ${slot.slotId}`, () => automation.remove(slot.slotId))),
      );
      return row;
    });
    if (rows.length === 0) {
      const empty = document.createElement("li");
      empty.textContent = devText("dev.save.noSlots");
      rows.push(empty);
    }
    slotList.replaceChildren(...rows);
  };

  async function run(what: string, action: () => unknown): Promise<void> {
    try {
      note(what, await action());
    } catch (error) {
      note(what, error instanceof Error ? `${error.name}: ${error.message}` : String(error));
    }
    await refresh();
  }

  actions.append(
    button(devText("dev.save.newCity"), () => void run("new city", () => automation.newCity())),
    button(devText("dev.save.step"), () => void run("step", () => automation.step(100))),
    button(devText("dev.save.saveManual"), () => void run("save", () => automation.save(MANUAL_SLOT))),
    button(devText("dev.save.autosave"), () => void run("autosave", () => automation.autosave())),
    button(devText("dev.save.loadNewest"), () => void run("load newest", () => automation.loadNewest())),
    button(devText("dev.save.persist"), () => void run("persist", () => automation.persist())),
    button(devText("dev.save.estimate"), () => void run("estimate", () => automation.estimate())),
    button(devText("dev.save.refresh"), () => void refresh()),
  );
  importInput.addEventListener("change", () => {
    const file = importInput.files?.[0];
    if (file) {
      void run(`import ${file.name}`, () => automation.importFile(file)).then(() => {
        importInput.value = "";
      });
    }
  });
  root.replaceChildren(title, cityLine, actions, importLabel, slotList, log);
  root.hidden = false;

  // Hiding and leaving usually arrive together: one save for both.
  let leavingSave = false;
  const saveWhenLeaving = (): void => {
    if (!automation.saveOnHide || !dirty || leavingSave) {
      return;
    }
    leavingSave = true;
    void automation.autosave().finally(() => {
      leavingSave = false;
    });
  };
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") {
      saveWhenLeaving();
    }
  });
  window.addEventListener("pagehide", saveWhenLeaving);

  window.__save = automation;
  void refresh().then(() => {
    automation.ready = true;
  });

  return {
    automation,
    async saveNow() {
      const outcome = await automation.autosave();
      if (!outcome.ok) {
        throw new Error(`${outcome.reason} ${outcome.detail}`);
      }
    },
  };
}
