// The front bridge over the save store: what the title and the saves screen of the interface
// ask for, done with `@rc/save`. The same bridge feeds the saves list of the menu in a
// running game; only what "open this city" means differs, and that is handed in (`open`).
//
// What it holds to:
//   - "Continue" opens the newest save that loads. One that turns out damaged is marked and
//     kept, and the next one is tried at once (FR-SAVE-01, FR-SAVE-07).
//   - A damaged save and a save from a newer version are never opened; both can be kept as a
//     file (FR-SAVE-07, FR-SAVE-08). When a save that was asked for is damaged, the next
//     older good save of its city is offered, not opened.
//   - A new city gets a folder of its own, and a copy brought back becomes a city of its own
//     with one save in it: neither replaces anything (FR-SAVE-06).
//   - Every failure is a text key and one next step (`explainFailure`).
// It reads no clock and touches no DOM: files, the browser's storage protection and the
// notices are ports, so that the tests run it on a store in memory.

import type { CalendarDef, TextKey } from "@rc/content";
import { explainFailure, type LoadedSave, type Revive, type SaveActivity, type SaveFailure, type SaveService, type SaveStorage } from "@rc/save";
import type { FrontBridge, FrontState, OfferedMission, SaveCity, SaveEntry, TextParams } from "@rc/ui";

import { folderOf, goodNewestFirst, listCities, manualPrefix, newestGood, nextCityFolder, townsBeside, type MissionNames } from "./cities";

/** The meta key under which the browser's answer about protecting the storage is kept. */
export const PROTECTION_META = "storage.protection";

/** Files of the player: the browser's download and its file chooser in the game, memory in tests. */
export interface FilePort {
  /** Hands a file to the player. False when it could not be handed over, null when the player closed the sheet without choosing a place. */
  save(fileName: string, bytes: Uint8Array): Promise<boolean | null>;
  /** Asks the player for a file. Null when none was chosen. */
  pick(): Promise<Uint8Array | null>;
}

/** Which city to open. */
export type CityStart<S> =
  /** `mission`: a later mission the title offers; without it the first. */
  | { readonly kind: "new"; readonly folder: string; readonly mission?: string }
  /** `skipped`: newer saves that were found damaged on the way to this one ("Continue" only). */
  | { readonly kind: "loaded"; readonly folder: string; readonly loaded: LoadedSave<S>; readonly skipped: number };

export interface FrontNotice {
  readonly tone: "done" | "failed";
  readonly textKey: TextKey;
  readonly textParams?: TextParams;
  /** The one suggested next step. */
  readonly nextKey?: TextKey;
  /** A step the notice offers to take itself. */
  readonly action?: { readonly labelKey: TextKey; run(): void };
}

/** The way from a page of an older version, whose files the site may no longer have, to the mission in the new one. */
export interface Renewal {
  needed(): Promise<boolean>;
  /** Loads the new version and begins the mission in it. False when that was not possible: the page stays. */
  begin(missionId: string): Promise<boolean>;
}

export interface FrontBridgeOptions<S> {
  readonly saves: SaveService;
  /** For the small values beside the saves: the answer about storage protection. */
  readonly storage: Pick<SaveStorage, "readMeta" | "writeMeta">;
  readonly calendar: CalendarDef;
  readonly version: string;
  readonly missions: MissionNames;
  /** Makes a city of a save's document, with the data of the mission it names (saves/revive.ts): the check before a save is opened or a copy is stored. */
  readonly revive: Revive<S>;
  readonly files: FilePort;
  /** Asks the browser to protect the storage: true, false, or null when it cannot say. Asked once, the answer is kept. */
  readonly protect?: () => Promise<boolean | null>;
  /** The later missions the player has reached (campaign.ts). Left out: none is offered. */
  readonly offered?: () => Promise<readonly OfferedMission[]>;
  /** The missions already won, by their ids (campaign.ts): "Continue" goes on with the story, not with a town that is finished. */
  readonly won?: () => Promise<readonly string[]>;
  /** The mission of the running town, which the menu does not offer again. Left out: nothing runs, this is the title. */
  readonly running?: string;
  /** Fetches what a mission needs before its city is opened; throws when it cannot. */
  readonly prepare?: (missionId: string) => Promise<unknown>;
  /** What to do when that failed because the site has a newer version of the game (`pwa.ts`). Left out: it is taken for a lost network. */
  readonly renewal?: Renewal;
  /** The player chose a city. */
  open(start: CityStart<S>): void;
  /** Shows a notice, or with null takes it away. */
  notify(notice: FrontNotice | null): void;
}

export interface StoreFrontBridge extends FrontBridge {
  /** Reads the store again and sends the state. */
  refresh(): Promise<void>;
  /** The newest state sent. */
  state(): FrontState;
  /** Resolves when everything asked for so far is done. For tests and for the shell's own order of steps. */
  idle(): Promise<void>;
  /** The city that was chosen was not opened after all: the list answers again. */
  release(): void;
}

const EMPTY: FrontState = { continueSave: null, cities: [], storageNotice: false };

/** A file name for a copy: plain letters and digits, the same in every language. */
export function copyFileName(city: Pick<SaveCity, "missionKey"> | null, save: Pick<SaveEntry, "year" | "dayOfYear"> | null): string {
  const town = (city?.missionKey.split(".")[1] ?? "save").replace(/[^A-Za-z0-9_-]/g, "") || "save";
  const date = save === null || save.year === null || save.dayOfYear === null ? "" : `-year-${String(save.year)}-day-${String(save.dayOfYear + 1)}`;
  return `silt-and-sun-${town}${date}.rcsave`;
}

export interface NewestOpened<S> {
  /** The newest save that loads, or null. */
  readonly loaded: LoadedSave<S> | null;
  /** Why the search stopped at a save that is not damaged (a newer version, a storage that does not answer), or null. */
  readonly failure: SaveFailure | null;
  /** Saves found damaged on the way. They are marked and kept. */
  readonly skipped: number;
}

/**
 * "Continue" (FR-SAVE-01): opens the save named `first` or, when it is damaged, the next
 * good one from the newest. Only damage is stepped over: a save from a newer version or a
 * storage that does not answer ends the search as it is, and nothing older is opened silently.
 */
export async function openNewest<S>(saves: SaveService, cities: readonly SaveCity[], revive: Revive<S>, first?: string): Promise<NewestOpened<S>> {
  const good = goodNewestFirst(cities).map(({ save }) => save.id);
  const order = first === undefined ? good : [first, ...good.filter((id) => id !== first)];
  let skipped = 0;
  for (const id of order) {
    const loaded = await saves.load(id, revive);
    if (loaded.ok) return { loaded: loaded.value, failure: null, skipped };
    if (loaded.kind !== "corrupt") return { loaded: null, failure: loaded, skipped };
    skipped += 1;
  }
  return { loaded: null, failure: null, skipped };
}

export function createFrontBridge<S>(options: FrontBridgeOptions<S>): StoreFrontBridge {
  const { saves, storage, calendar, missions, revive, files } = options;
  let state = EMPTY;
  let listener: ((state: FrontState) => void) | null = null;
  /** What the browser said about protecting the storage, and whether the notice was put away. Null until read. */
  let protection: { granted: boolean | null; dismissed: boolean } | null = null;
  /** A city is being opened: nothing else is begun. */
  let opening = false;
  let work: Promise<void> = Promise.resolve();
  /** The file chooser that was opened last: `idle` waits for its answer. */
  let picking: Promise<void> = Promise.resolve();

  /** One thing at a time, in the order asked: the list a step reads is the list the step before left. */
  const run = (step: () => Promise<void>): void => {
    work = work.then(step).catch((error: unknown) => {
      // A port threw: nothing was promised about the store, so say the least.
      console.error(error);
      options.notify({ tone: "failed", textKey: "save.blocked.storageFailed", nextKey: "save.next.reloadPage" });
    });
  };

  const explain = (failure: SaveFailure, during: SaveActivity): FrontNotice => {
    const text = explainFailure(failure, during);
    return { tone: "failed", textKey: text.message, nextKey: text.nextStep };
  };

  const readProtection = async (): Promise<void> => {
    if (protection !== null) return;
    const kept = await storage.readMeta(PROTECTION_META);
    const value = kept.ok && typeof kept.value === "object" && kept.value !== null && !Array.isArray(kept.value) ? kept.value : null;
    if (value !== null) {
      protection = { granted: typeof value["granted"] === "boolean" ? value["granted"] : null, dismissed: value["dismissed"] === true };
      return;
    }
    if (options.protect === undefined) {
      protection = { granted: null, dismissed: true };
      return;
    }
    // The first start: ask once and keep the answer (FR-SAVE-11). It is not waited for: a browser
    // may put the question to the player and answer only when they do, and until then everything
    // after this step would stand still, "New game" too. No answer yet means no notice yet.
    protection = { granted: null, dismissed: true };
    void options.protect().catch(() => null).then((granted) => {
      run(async () => {
        protection = { granted, dismissed: false };
        await storage.writeMeta(PROTECTION_META, { ...protection });
        await refresh();
      });
    });
  };

  const refresh = async (): Promise<void> => {
    await readProtection();
    const index = await saves.list();
    if (!index.ok) {
      options.notify(explain(index, "load"));
      return;
    }
    const cities = listCities(index.value, calendar, missions);
    const reached = (await options.offered?.()) ?? [];
    const offered = reached.filter((mission) => mission.id !== options.running).map((mission): OfferedMission =>
      cities.some((city) => city.missionKey === mission.titleKey) ? { id: mission.id, titleKey: mission.titleKey, begun: true } : { id: mission.id, titleKey: mission.titleKey });
    const won = (await options.won?.()) ?? [];
    const wonKeys = won.flatMap((id) => missions(id)?.missionKey ?? []);
    // The town that is still being played; else the mission that waits; else, with the story at its end, the newest town.
    const playing = newestGood(cities, wonKeys);
    const nextMission = playing === null && won.length > 0 ? offered.find(({ id }) => !won.includes(id)) : undefined;
    const continueSave = playing ?? (nextMission === undefined ? newestGood(cities) : null);
    const continued = cities.find((city) => city.saves.some((save) => save.id === continueSave?.saveId))?.missionKey ?? null;
    const towns = townsBeside(cities, options.running === undefined ? continued : (missions(options.running)?.missionKey ?? null));
    state = {
      continueSave, ...(nextMission === undefined ? {} : { nextMission }), cities, ...(towns.length === 0 ? {} : { towns }), storageNotice: protection !== null && protection.granted !== true && !protection.dismissed,
      ...(offered.length === 0 ? {} : { offered }),
    };
    listener?.(state);
  };

  const find = (saveId: string): { city: SaveCity; save: SaveEntry } | null => {
    for (const city of state.cities) {
      const save = city.saves.find((entry) => entry.id === saveId);
      if (save !== undefined) return { city, save };
    }
    return null;
  };

  const open = (start: CityStart<S>): void => {
    opening = true;
    options.notify(null);
    options.open(start);
  };

  /** Opens one save. When it is damaged, says so and offers the next older good save of its city. */
  const loadOne = async (saveId: string): Promise<void> => {
    const answer = await saves.loadOrOffer(saveId, revive);
    if (!answer.ok) {
      options.notify(explain(answer, "load"));
      await refresh();
      return;
    }
    if (answer.value.loaded !== null) {
      open({ kind: "loaded", folder: folderOf(saveId), loaded: answer.value.loaded, skipped: 0 });
      return;
    }
    const offer = answer.value.offer?.slotId;
    await refresh();
    options.notify({
      ...explain(answer.value.failure, "load"),
      ...(offer === undefined
        ? { nextKey: "save.next.exportCopy" }
        : { action: { labelKey: "ui.saves.openOlder", run: () => run(() => (opening ? Promise.resolve() : loadOne(offer))) } }),
    });
  };

  /** Stores a copy the player chose from their files. */
  const store = async (bytes: Uint8Array): Promise<void> => {
    const index = await saves.list();
    if (!index.ok) {
      options.notify(explain(index, "import"));
      return;
    }
    // A city of its own: the copy cannot be told from a city that is here already, and
    // must not join the rotation of one.
    const folder = nextCityFolder(index.value);
    const imported = await saves.importSave(bytes, { slotPrefix: manualPrefix(folder), validate: revive });
    options.notify(imported.ok ? { tone: "done", textKey: "ui.saves.imported" } : explain(imported, "import"));
    await refresh();
  };

  return {
    calendar,
    version: options.version,
    state: () => state,
    async idle() {
      for (;;) {
        const [steps, chooser] = [work, picking];
        await chooser;
        await steps;
        if (steps === work && chooser === picking) return;
      }
    },
    release() {
      opening = false;
    },
    refresh() {
      run(refresh);
      return work;
    },
    subscribe(next) {
      listener = next;
      next(state);
      run(refresh);
      return () => {
        if (listener === next) listener = null;
      };
    },
    continueGame(saveId) {
      run(async () => {
        if (opening) return;
        const newest = await openNewest(saves, state.cities, revive, saveId);
        if (newest.loaded !== null) {
          // With `skipped` above zero the newest was damaged and an older save is opened: whoever opens the city says so.
          open({ kind: "loaded", folder: folderOf(newest.loaded.slotId), loaded: newest.loaded, skipped: newest.skipped });
          return;
        }
        await refresh();
        options.notify(newest.failure === null ? { tone: "failed", textKey: "ui.saves.noneLoads", nextKey: "save.next.exportCopy" } : explain(newest.failure, "load"));
      });
    },
    newGame(missionId) {
      run(async () => {
        if (opening) return;
        if (missionId !== undefined) {
          try {
            await options.prepare?.(missionId);
          } catch (error) {
            console.error(error);
            const { renewal } = options;
            if (renewal === undefined || !(await renewal.needed())) {
              options.notify({ tone: "failed", textKey: "ui.title.mission.notFetched", nextKey: "save.next.connect" });
              return;
            }
            options.notify({ tone: "done", textKey: "ui.title.mission.renewing" });
            if (!(await renewal.begin(missionId))) options.notify({ tone: "failed", textKey: "ui.title.mission.notRenewed", nextKey: "save.next.reloadPage" });
            return;
          }
        }
        const index = await saves.list();
        if (!index.ok) {
          options.notify(explain(index, "load"));
          return;
        }
        open({ kind: "new", folder: nextCityFolder(index.value), ...(missionId === undefined ? {} : { mission: missionId }) });
      });
    },
    loadSave(saveId) {
      run(() => (opening ? Promise.resolve() : loadOne(saveId)));
    },
    exportSave(saveId) {
      run(async () => {
        const exported = await saves.exportSave(saveId);
        if (!exported.ok) {
          options.notify(explain(exported, "load"));
          return;
        }
        const found = find(saveId);
        const handed = await files.save(copyFileName(found?.city ?? null, found?.save ?? null), exported.value.fileBytes);
        if (handed === null) return;
        options.notify(handed ? { tone: "done", textKey: "ui.saves.exported" } : { tone: "failed", textKey: "ui.saves.exportFailed", nextKey: "save.next.tryAgain" });
      });
    },
    deleteSave(saveId) {
      run(async () => {
        const removed = await saves.remove(saveId);
        // Gone already is what was asked for.
        if (!removed.ok && removed.reason !== "save.blocked.slotMissing") options.notify(explain(removed, "save"));
        await refresh();
      });
    },
    importSave() {
      // The chooser is not a step of the store's work: a browser that never says "closed
      // without a file" must not hold up everything asked for after it.
      const picked = files.pick();
      picking = picked.then(() => undefined, () => undefined);
      void picked.then((bytes) => {
        if (bytes !== null) run(() => store(bytes));
      }, (error: unknown) => {
        console.error(error);
        options.notify({ tone: "failed", textKey: "save.blocked.storageFailed", nextKey: "save.next.otherFile" });
      });
    },
    dismissStorageNotice() {
      run(async () => {
        protection = { granted: protection?.granted ?? null, dismissed: true };
        await storage.writeMeta(PROTECTION_META, { ...protection });
        await refresh();
      });
    },
  };
}
