// "Clear all data": a store that can be shut. Once the player has said yes twice nothing may be
// written any more (an autosave that was already being packed, a volume that was just set), or
// the emptied store would hold a town again. It is opened again only when the clearing failed.

import type { SaveFailure, SaveStorage } from "@rc/save";

export interface ClearableStorage extends SaveStorage {
  /** Shuts the store and empties it. False when that failed: nothing is lost then, and it takes writes again. */
  empty(): Promise<boolean>;
}

const SHUT: SaveFailure = { ok: false, kind: "blocked", reason: "save.blocked.halted", detail: "all data is being cleared" };

export function clearableStorage(storage: SaveStorage): ClearableStorage {
  let shut = false;
  const unlessShut = <T>(write: () => Promise<T>): Promise<T | SaveFailure> => (shut ? Promise.resolve(SHUT) : write());
  return {
    readIndex: () => storage.readIndex(),
    readSave: (slotId) => storage.readSave(slotId),
    readMeta: (key) => storage.readMeta(key),
    writeSave: (slotId, envelope, mode) => unlessShut(() => storage.writeSave(slotId, envelope, mode)),
    markSave: (slotId, status) => unlessShut(() => storage.markSave(slotId, status)),
    deleteSave: (slotId) => unlessShut(() => storage.deleteSave(slotId)),
    writeMeta: (key, value) => unlessShut(() => storage.writeMeta(key, value)),
    clear: () => storage.clear(),
    async empty() {
      shut = true;
      const cleared = await storage.clear().catch(() => null);
      shut = cleared?.ok === true;
      return shut;
    },
  };
}
