// The front screens (title and saves) and what feeds them: an additive companion of the
// in-game bridge (UI-M4). The shell implements `FrontBridge` over the save store; the
// interface knows a save only as the plain record below and never touches storage. Records
// carry numbers and text keys, never finished text (FR-I18N-01), except the name the player
// typed for a manual save.

import type { CalendarDef, TextKey } from "@rc/content";

/** How a save came to be (FR-SAVE-02, FR-SAVE-03, FR-SAVE-04). */
export type SaveKind = "manual" | "auto" | "checkpoint";
export const SAVE_KINDS: readonly SaveKind[] = ["manual", "auto", "checkpoint"];

/**
 * Whether a save can be loaded: "damaged" could not be read (FR-SAVE-07), "newer" was written
 * by a later version of the game (FR-SAVE-08). Both stay listed and can be exported.
 */
export type SaveCondition = "good" | "damaged" | "newer";

export interface SaveEntry {
  readonly id: string;
  readonly kind: SaveKind;
  /** The name the player gave a manual save; shown as typed. */
  readonly name?: string;
  /** The city's quick save: named by the interface, in the player's language. */
  readonly quick?: boolean;
  /** In-game date, or null when the record could not be read. */
  readonly year: number | null;
  /** Day of the year, 0-based. */
  readonly dayOfYear: number | null;
  readonly population: number | null;
  /** Time played in this city, in seconds. */
  readonly playSeconds: number | null;
  /** Real time of the save, in milliseconds since the epoch. */
  readonly savedAtMs: number;
  readonly condition: SaveCondition;
  /** Version of the game that wrote the save; shown when `condition` is "newer". */
  readonly writtenBy?: string;
  /** A developer command was used in this city (FR-SAVE-16). */
  readonly devCommands?: boolean;
}

/** One city and its saves, newest first; the shell does the grouping and the ordering. */
export interface SaveCity {
  readonly id: string;
  readonly townKey: TextKey;
  readonly missionKey: TextKey;
  /** Tells apart cities that share a town: shown after the town's name. Absent for a town that is listed once. */
  readonly number?: number;
  readonly saves: readonly SaveEntry[];
}

/** The most recent good save of any kind (FR-SAVE-01). */
export interface ContinueSave {
  readonly saveId: string;
  readonly townKey: TextKey;
  readonly year: number;
  readonly dayOfYear: number;
}

/** A later mission the player has reached: the title offers to begin it. */
export interface OfferedMission {
  readonly id: string;
  readonly titleKey: TextKey;
  /** A town of this mission is among the saves: beginning it is beginning again. */
  readonly begun?: boolean;
}

export interface FrontState {
  /** Null when there is no save that can be loaded. */
  readonly continueSave: ContinueSave | null;
  /** The story waits at a mission that has no town yet: "Continue" begins it, and `continueSave` is null. It is among the `offered` too. */
  readonly nextMission?: OfferedMission;
  /** The newest good save of each other mission: the towns to go on with beside that one. Left out while there is none. */
  readonly towns?: readonly ContinueSave[];
  readonly cities: readonly SaveCity[];
  /** Show the one-time notice about how the browser keeps saves (FR-SAVE-11). */
  readonly storageNotice: boolean;
  /** Missions beside the first that can be begun, in their order. Left out while there is none. */
  readonly offered?: readonly OfferedMission[];
}

export interface FrontBridge {
  readonly calendar: CalendarDef;
  /** Version of the running build, as shown to the player. */
  readonly version: string;
  /** Registers the receiver of states and sends it the current one at once. Returns "stop". */
  subscribe(listener: (state: FrontState) => void): () => void;
  continueGame(saveId: string): void;
  /** Begins a new city: of the first mission, or of one of those offered. */
  newGame(missionId?: string): void;
  loadSave(saveId: string): void;
  /** "Keep a copy": the shell asks where to write the file (FR-SAVE-06). */
  exportSave(saveId: string): void;
  /** Called only after the player confirmed (FR-UI-12). */
  deleteSave(saveId: string): void;
  /** "Bring a copy back": the shell asks for the file and adds it as a new save. */
  importSave(): void;
  dismissStorageNotice(): void;
}

export type FrontScreenName = "title" | "saves" | "settings";
