// Saving and loading in a running game, beside the autosave: a save under a name, the quick
// save and the quick load, the yearly checkpoint, a copy of the town in a file, the saves
// list of the menu, and leaving the town for another save or for the title (FR-SAVE-02 to
// 04, 06, 10). This is the shell's side of `GameMenuBridge` of the interface.
//
// Loading replaces the running city by starting the page again on the chosen save
// (`startPlan.ts`). Before that happens, in this order: the save is opened once to see that
// it loads (a damaged one is labelled and the town goes on); the clock is stopped; the town
// as it is now is written to its autosaves, with the chosen save and the save this town was
// opened from named as "keep", so that the rotation cannot write over either; and only when
// that write succeeded is the page left. A town that cannot be saved (after an internal
// error) is left without the write: its earlier saves are what there is.
//
// It reads no clock and touches no DOM: time comes as a timer port, files as a file port.

import type { CalendarDef } from "@rc/content";
import { explainFailure, type Revive, type SaveFailure, type SaveService, type SaveStamp, type SaveStorage, type SlotKind } from "@rc/save";
import type { SaveDoc } from "@rc/sim-core";
import type { GameMenuBridge, GameMenuState, OfferedMission, SaveNoticeSample } from "@rc/ui";

import { checkpointRing, freeManualSlot, quickSaveOf, quickSlot, type MissionNames } from "./cities";
import { copyFileName, createFrontBridge, type FilePort, type FrontNotice, type Renewal } from "./frontBridge";
import type { StartIntent } from "./startPlan";
import { SAVE_TUNABLES, type SaveTunables } from "./tunables";

/** Runs something once after a while; the answer calls it off. */
export type SessionTimer = (delayMs: number, run: () => void) => () => void;

export interface SaveSessionOptions<S> {
  readonly saves: SaveService;
  readonly storage: Pick<SaveStorage, "readMeta" | "writeMeta">;
  readonly calendar: CalendarDef;
  readonly version: string;
  readonly missions: MissionNames;
  readonly revive: Revive<S>;
  readonly files: FilePort;
  /** The folder of the running city (`cities.ts`). */
  readonly folder: string;
  readonly missionId: string;
  /** The later missions the player has reached, and what fetches one: as for the title (`frontBridge.ts`). */
  readonly offered?: () => Promise<readonly OfferedMission[]>;
  readonly prepare?: (missionId: string) => Promise<unknown>;
  readonly renewal?: Renewal;
  /** The save the running city was opened from, or null for a new city. */
  readonly openedFrom: string | null;
  /** The town as it is at this moment, copied before the call returns, and what its envelope says. */
  snapshot(slotKind: SlotKind, name?: string): { readonly doc: SaveDoc; readonly stamp: SaveStamp };
  /** False when the town must not be written (after an internal error). */
  maySave(): boolean;
  /** Writes the town to its autosaves if it changed since the last write. True when the town is safe. */
  flush(): Promise<boolean>;
  /** The game's time: it stands while the menu is open and while the town is being left. */
  readonly time: { readonly paused: boolean; setPaused(paused: boolean): void };
  /** The index of the game year the town is in. */
  yearIndex(): number;
  readonly timer: SessionTimer;
  readonly hotkeys: GameMenuState["hotkeys"];
  /** Starts the page again as the intent says. False when the intent could not be left: nothing was started. */
  leave(intent: StartIntent): boolean;
  readonly tunables?: SaveTunables;
}

export interface SaveSession {
  /** For `connectGameMenu` of the interface. */
  readonly menu: GameMenuBridge;
  /** Saves the autosave rotation must leave alone: pass it to every autosave. */
  keep(): readonly string[];
  /** The quick-save key. */
  quickSave(): void;
  /** Call after every frame: writes the checkpoint when a new year has begun. */
  onFrame(): void;
  /** An autosave was written: the quill shows for a moment. */
  autosaved(): void;
  /** Leaves the town for the title, the newest save or a new city, after saving it. */
  leaveFor(intent: StartIntent): Promise<void>;
  /** True from the moment the town is being left: nothing else begins. */
  readonly leaving: boolean;
  /** The notice that is shown, or null. */
  notice(): SaveNoticeSample | null;
  /** Resolves when everything asked for so far is done. */
  idle(): Promise<void>;
}

export function createSaveSession<S>(options: SaveSessionOptions<S>): SaveSession {
  const { saves, folder, files } = options;
  const tunables = options.tunables ?? SAVE_TUNABLES;
  const kept: string[] = options.openedFrom === null ? [] : [options.openedFrom];
  let listener: ((state: GameMenuState) => void) | null = null;
  let notice: SaveNoticeSample | null = null;
  let noticeAction: (() => void) | null = null;
  let stopNotice: (() => void) | null = null;
  let nextNoticeId = 1;
  let quill = false;
  let stopQuill: (() => void) | null = null;
  let leaving = false;
  /** True when the menu stopped a running clock: closing it starts the clock again. */
  let menuStoppedTime = false;
  let year = options.yearIndex();
  let work: Promise<void> = Promise.resolve();

  const state = (): GameMenuState => {
    const list = front.state();
    return {
      cities: list.cities,
      storageNotice: list.storageNotice,
      ...(list.towns === undefined ? {} : { towns: list.towns }),
      ...(list.offered === undefined ? {} : { offered: list.offered }),
      quickSave: quickSaveOf(list.cities, folder),
      notice,
      quill,
      canSave: options.maySave(),
      hotkeys: options.hotkeys,
      maxNameLength: tunables.maxNameLength,
    };
  };
  const push = (): void => listener?.(state());

  const show = (next: FrontNotice | null): void => {
    stopNotice?.();
    stopNotice = null;
    noticeAction = next?.action?.run ?? null;
    if (next === null) {
      notice = null;
    } else {
      const id = nextNoticeId++;
      notice = {
        id, tone: next.tone, textKey: next.textKey,
        ...(next.textParams === undefined ? {} : { textParams: next.textParams }),
        ...(next.nextKey === undefined ? {} : { nextKey: next.nextKey }),
        ...(next.action === undefined ? {} : { actionKey: next.action.labelKey }),
      };
      stopNotice = options.timer(next.tone === "done" ? tunables.doneNoticeMs : tunables.failedNoticeMs, () => {
        if (notice?.id === id) show(null);
      });
    }
    push();
  };
  const failed = (failure: SaveFailure): void => {
    const text = explainFailure(failure, "save");
    show({ tone: "failed", textKey: text.message, nextKey: text.nextStep });
  };

  const showQuill = (): void => {
    stopQuill?.();
    quill = true;
    stopQuill = options.timer(tunables.quillMs, () => {
      quill = false;
      stopQuill = null;
      push();
    });
    push();
  };

  /** One write of this file at a time, in the order asked. The autosave has its own turn-taking. */
  const run = (step: () => Promise<void>): void => {
    work = work.then(step).catch((error: unknown) => {
      console.error(error);
      show({ tone: "failed", textKey: "save.blocked.storageFailed", nextKey: "save.next.exportCopy" });
    });
  };

  /** The last leaving that was begun: `idle` waits for it. */
  let departure: Promise<void> = Promise.resolve();
  const leaveSteps = async (intent: StartIntent, protect?: string): Promise<void> => {
    if (leaving) return;
    leaving = true;
    if (protect !== undefined && !kept.includes(protect)) kept.push(protect);
    // The clock stands from here on: the town that is written is the town that was left.
    options.time.setPaused(true);
    menuStoppedTime = false;
    const stay = (nextKey: "save.next.exportCopy" | "save.next.reloadPage"): void => {
      leaving = false;
      front.release();
      show({ tone: "failed", textKey: "ui.save.notLeft", nextKey });
    };
    // A town that may not be saved is left as it is: its earlier saves are what there is.
    const safe = !options.maySave() || (await options.flush().catch((error: unknown) => (console.error(error), false)));
    if (!safe) return stay("save.next.exportCopy");
    if (!options.leave(intent)) stay("save.next.reloadPage");
  };
  const leaveFor = (intent: StartIntent, protect?: string): Promise<void> => {
    departure = leaveSteps(intent, protect);
    return departure;
  };

  // The saves list of the menu is the title's list over the same store; here "open this
  // city" means: leave the running one for it.
  const front = createFrontBridge<S>({
    saves, storage: options.storage, calendar: options.calendar, version: options.version, missions: options.missions,
    revive: options.revive, files, running: options.missionId,
    ...(options.offered === undefined ? {} : { offered: options.offered }),
    ...(options.prepare === undefined ? {} : { prepare: options.prepare }),
    ...(options.renewal === undefined ? {} : { renewal: options.renewal }),
    open(start) {
      void leaveFor(start.kind === "new" ? { kind: "new", ...(start.mission === undefined ? {} : { mission: start.mission }) } : { kind: "load", slotId: start.loaded.slotId }, start.kind === "new" ? undefined : start.loaded.slotId);
    },
    notify: show,
  });
  front.subscribe(push);

  const quickSave = (): void => {
    if (leaving) return;
    // The town of the moment the key was pressed, not of the moment the store had its turn.
    const { doc, stamp } = options.snapshot("manual");
    run(async () => {
      const written = await saves.save(quickSlot(folder), doc, stamp, { mode: "replace" });
      if (!written.ok) return failed(written);
      showQuill();
      show({ tone: "done", textKey: "ui.save.done.quick" });
      await front.refresh();
    });
  };

  return {
    keep: () => kept,
    quickSave,
    autosaved: showQuill,
    leaveFor: (intent) => leaveFor(intent),
    get leaving() {
      return leaving;
    },
    notice: () => notice,
    idle: async () => {
      // A step may ask the list for another, and the list may begin a leaving: wait until none has anything left.
      for (;;) {
        const [steps, leavingNow] = [work, departure];
        await steps;
        await front.idle();
        await leavingNow;
        if (steps === work && leavingNow === departure) return;
      }
    },
    onFrame() {
      const now = options.yearIndex();
      if (now === year) return;
      const turned = now > year;
      year = now;
      // Once at the start of each year (FR-SAVE-02); a town that went back in time writes none.
      if (!turned || leaving || !options.maySave()) return;
      const { doc, stamp } = options.snapshot("checkpoint");
      run(async () => {
        const written = await saves.autosave(checkpointRing(folder), doc, stamp, { keep: kept });
        if (!written.ok) return failed(written);
        showQuill();
        await front.refresh();
      });
    },
    menu: {
      calendar: options.calendar,
      version: options.version,
      subscribe(next) {
        listener = next;
        next(state());
        return () => {
          if (listener === next) listener = null;
        };
      },
      setOpen(open) {
        const { time } = options;
        if (leaving) return;
        if (open) {
          menuStoppedTime = !time.paused;
          if (menuStoppedTime) time.setPaused(true);
          // The list is read when it is looked at: another tab may have written since.
          void front.refresh();
        } else {
          if (menuStoppedTime) time.setPaused(false);
          menuStoppedTime = false;
        }
        push();
      },
      saveAs(name) {
        if (leaving) return;
        const trimmed = name.trim().slice(0, tunables.maxNameLength);
        const { doc, stamp } = options.snapshot("manual", trimmed === "" ? undefined : trimmed);
        run(async () => {
          // Always a slot of its own: a save under a name is never written over (FR-SAVE-04).
          for (let attempt = 0; ; attempt++) {
            const index = await saves.list();
            if (!index.ok) return failed(index);
            const written = await saves.save(freeManualSlot(index.value, folder, attempt), doc, stamp, { mode: "create" });
            if (written.ok) break;
            // Another tab took the slot between the read and the write: take the next.
            if (written.reason !== "save.blocked.slotExists" || attempt >= 3) return failed(written);
          }
          showQuill();
          show(trimmed === "" ? { tone: "done", textKey: "ui.save.done.manual" } : { tone: "done", textKey: "ui.save.done.named", textParams: { name: trimmed } });
          await front.refresh();
        });
      },
      quickSave,
      quickLoad() {
        if (!leaving) front.loadSave(quickSlot(folder));
      },
      keepCopy() {
        run(async () => {
          // Without the store: the way out when the store itself fails (FR-SAVE-10).
          const { doc, stamp } = options.snapshot("manual");
          const file = await saves.exportCity(doc, stamp);
          if (!file.ok) return failed(file);
          const dayOfYear = stamp.calendar.monthIndex * options.calendar.daysPerMonth + stamp.calendar.dayIndex;
          const names = options.missions(doc.missionId);
          const handed = await files.save(
            copyFileName(names === null ? null : { missionKey: names.missionKey }, { year: stamp.calendar.yearIndex + 1, dayOfYear }),
            file.value,
          );
          if (handed === null) return;
          show(handed ? { tone: "done", textKey: "ui.saves.exported" } : { tone: "failed", textKey: "ui.saves.exportFailed", nextKey: "save.next.tryAgain" });
        });
      },
      toTitle() {
        void leaveFor({ kind: "title" });
      },
      beginMission(missionId) {
        if (!leaving) front.newGame(missionId);
      },
      loadSave(saveId) {
        if (!leaving) front.loadSave(saveId);
      },
      exportSave: (saveId) => front.exportSave(saveId),
      deleteSave: (saveId) => front.deleteSave(saveId),
      importSave: () => front.importSave(),
      dismissStorageNotice: () => front.dismissStorageNotice(),
      dismissNotice(id) {
        if (notice?.id === id) show(null);
      },
      noticeAction(id) {
        if (notice?.id !== id) return;
        const act = noticeAction;
        show(null);
        act?.();
      },
    },
  };
}
