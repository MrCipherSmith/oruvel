// What to tell the player about a failure (SAV-M13, FR-SAVE-10): two text keys, one saying
// what happened and one suggesting a single next step. Reason codes are text keys
// themselves; the next step depends on the reason and on what was being done.
import type { SaveFailure, SaveFailureReason } from "./result";

export const SAVE_NEXT_STEPS = [
  "save.next.freeSpace",
  "save.next.closeOtherTabs",
  "save.next.tryAgain",
  "save.next.reloadPage",
  "save.next.allowStorage",
  "save.next.exportCopy",
  "save.next.otherName",
  "save.next.refreshList",
  "save.next.openOlder",
  "save.next.otherFile",
  "save.next.updateGame",
  "save.next.updateBrowser",
  "save.next.reloadLastSave",
  "save.next.cleanCity",
  "save.next.tellDeveloper",
  "save.next.connect",
] as const;
export type SaveNextStep = (typeof SAVE_NEXT_STEPS)[number];

export type SaveActivity = "save" | "load" | "import";

/** The step for each reason. Damage has none of its own: it depends on the activity. */
const STEP_OF_REASON: Readonly<Record<Exclude<SaveFailureReason, `save.corrupt.${string}`>, SaveNextStep>> = {
  "save.quota.full": "save.next.freeSpace",
  "save.blocked.upgrade": "save.next.closeOtherTabs",
  "save.blocked.slotExists": "save.next.otherName",
  "save.blocked.slotMissing": "save.next.refreshList",
  "save.blocked.storageFailed": "save.next.exportCopy",
  "save.blocked.unavailable": "save.next.tryAgain",
  "save.blocked.aborted": "save.next.tryAgain",
  "save.blocked.denied": "save.next.allowStorage",
  "save.blocked.halted": "save.next.reloadLastSave",
  "save.blocked.missionFiles": "save.next.connect",
  "save.unsupported.noStorage": "save.next.exportCopy",
  "save.unsupported.noCompression": "save.next.updateBrowser",
  "save.unsupported.noPersistApi": "save.next.exportCopy",
  "save.unsupported.noEstimateApi": "save.next.exportCopy",
  "save.unsupported.versionTooNew": "save.next.updateGame",
  "save.unsupported.versionTooOld": "save.next.tellDeveloper",
  "save.unsupported.otherMission": "save.next.updateGame",
  "save.unsupported.tooLarge": "save.next.tellDeveloper",
  "save.unsupported.notEncodable": "save.next.tellDeveloper",
  "save.unsupported.byteOrder": "save.next.tellDeveloper",
  "save.unsupported.ring": "save.next.tellDeveloper",
  "save.unsupported.devCommands": "save.next.cleanCity",
};

/** Damage: a file is replaced by another file, a stored save by an older one, a bad write by a new write. */
const STEP_FOR_DAMAGE: Readonly<Record<SaveActivity, SaveNextStep>> = {
  save: "save.next.tryAgain",
  load: "save.next.openOlder",
  import: "save.next.otherFile",
};

export interface FailureText {
  /** Text key: what happened. */
  readonly message: SaveFailureReason;
  /** Text key: the one suggested next step. */
  readonly nextStep: SaveNextStep;
}

function isDamage(reason: SaveFailureReason): reason is Extract<SaveFailureReason, `save.corrupt.${string}`> {
  return reason.startsWith("save.corrupt.");
}

export function explainFailure(failure: Pick<SaveFailure, "reason">, during: SaveActivity): FailureText {
  const { reason } = failure;
  if (isDamage(reason)) return { message: reason, nextStep: STEP_FOR_DAMAGE[during] };
  // While reading, "keep a copy" is no help: there is nothing in hand to copy yet.
  if (reason === "save.blocked.storageFailed" && during !== "save") return { message: reason, nextStep: "save.next.reloadPage" };
  return { message: reason, nextStep: reason === "save.unsupported.tooLarge" && during === "import" ? "save.next.otherFile" : STEP_OF_REASON[reason] };
}
