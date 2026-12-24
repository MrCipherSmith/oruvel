// Action functions: what components call instead of touching the simulation (UI-M4).
// Speed and pause are shell state, not commands (API-M4); they go to the bridge, and the
// store changes only when the next sample reports the new state.

import type { Command } from "@rc/sim-core";

import { BUILD_CATEGORIES } from "./bridge";
import type { BuildCategoryId, InspectorActionId, SelectionRef, ShowMeTarget, SpeedStep, ToolChoice, UiBridge } from "./bridge";
import { closeMenuLayer } from "./gameMenu";
import { closeGuidanceLayer } from "./guidance"; // guidance
import { closeBookLayer } from "./refbook";
import * as store from "./store";
import { closeVoiceLayer } from "./voice"; // voice

let bridge: UiBridge | null = null;

/** Called by `mountUi`; null on unmount. */
export function connectBridge(next: UiBridge | null): void {
  bridge = next;
}

export function enqueueCommand(command: Command): void {
  bridge?.enqueueCommand(command);
}

/** Pause works at any time (FR-A11Y-04). */
export function togglePause(): void {
  bridge?.setPaused(!store.paused.value);
}

/** Choosing a speed also ends a pause. */
export function chooseSpeed(step: SpeedStep): void {
  bridge?.setSpeed(step);
  bridge?.setPaused(false);
}

/** The speeds in the order the one speed button of the upright arrangement steps through them. */
const SPEED_ORDER: readonly SpeedStep[] = [1, 2, 4];

/** The speed after `speed`: 1, 2, 4 and round again. */
export function nextSpeed(speed: SpeedStep): SpeedStep {
  return SPEED_ORDER[(SPEED_ORDER.indexOf(speed) + 1) % SPEED_ORDER.length] ?? 1;
}

/**
 * The one speed button: the next speed. It leaves a pause as it is, which has a button of
 * its own beside it: a press meant to change the speed must not also start the clock.
 */
export function stepSpeed(): void {
  bridge?.setSpeed(nextSpeed(store.speed.value));
}

/** The camera buttons: a quarter turn, 1 clockwise on the screen. */
export function turnView(direction: 1 | -1): void {
  bridge?.turnView?.(direction);
}

/** The camera buttons: one zoom step, 1 nearer. */
export function zoomView(direction: 1 | -1): void {
  bridge?.zoomView?.(direction);
}

/** The draft's bar: build what stands on the map as a draft. */
export function confirmDraft(): void {
  bridge?.confirmDraft?.();
}

/** The draft's bar: throw the draft away; the tool stays in hand. */
export function discardDraft(): void {
  bridge?.discardDraft?.();
}

/** The next touch after a refusal was shown: the refusal goes. */
export function dismissRefusal(): void {
  if (store.refusal.value !== null) bridge?.dismissRefusal?.();
}

export function openCouncil(page: store.CouncilPage): void {
  store.councilRequest.value = page;
}

export function reportPanelError(panel: string, error: unknown): void {
  bridge?.reportPanelError?.(panel, error);
}

// ---------------------------------------------------------------------------------------
// Build dock, undo, confirmation
// ---------------------------------------------------------------------------------------

const entriesOf = (category: BuildCategoryId) =>
  store.build.value?.categories.find((found) => found.id === category)?.entries ?? [];

const putToolDown = (): void => {
  if (store.tool.value !== null) chooseTool(null);
};

/**
 * Opens a category's tray, or closes it when it is the open one; an empty category stays
 * shut. Either way the tool in hand is put down: a tool belongs to the tray it came from, so
 * that never two things look chosen.
 */
export function toggleCategory(category: BuildCategoryId): void {
  if (store.openCategory.value !== category && entriesOf(category).length === 0) return;
  // A finger's tray folds as soon as a card is taken (`pressCard`), and the category stays lit
  // for the tool in hand: a press on the lit category then puts the tool away and opens nothing.
  if (store.pointerKind.value === "touch" && store.openCategory.value === null && store.tool.value !== null && store.dockSelection.value === category) {
    putToolDown();
    return;
  }
  store.openCategory.value = store.openCategory.value === category ? null : category;
  putToolDown();
}

/** Closes the tray and keeps the tool: the first press on the map must not work under a tray. */
export function foldTray(): void {
  store.openCategory.value = null;
}

/** The category hotkeys: `index` counts the dock buttons from 0. */
export function toggleCategoryAt(index: number): void {
  const category = BUILD_CATEGORIES[index];
  if (category !== undefined) toggleCategory(category);
}

export function chooseTool(choice: ToolChoice | null): void {
  // Demolish has no card: with it in hand no category is chosen.
  if (choice?.kind === "demolish") store.openCategory.value = null;
  bridge?.chooseTool?.(choice);
}

/** Takes a card's tool in hand, or puts it down when it is the one in hand. */
export function toggleTool(choice: ToolChoice): void {
  const held = store.tool.value?.choice;
  chooseTool(held?.kind === choice.kind && held.id === choice.id ? null : choice);
}

/**
 * A press on a card of the tray. A mouse player's tray stays open until the first press on
 * the map; a finger has no pointer to take off the tray, which then lies over the town, so
 * for a finger the tray folds as soon as a tool is taken. What is in hand is said by the lit
 * category of the dock and by the bar above it (DraftBar.tsx).
 */
export function pressCard(choice: ToolChoice): void {
  const held = store.tool.value?.choice;
  const taking = !(held?.kind === choice.kind && held.id === choice.id);
  toggleTool(choice);
  if (taking && store.pointerKind.value === "touch") foldTray();
}

/** Puts the tool in hand away (the bar above the dock, for a finger). */
export function putToolAway(): void {
  putToolDown();
}

/** The card hotkeys: `slot` counts the cards of the open tray from 0. False when there is no such card. */
export function chooseCardAt(slot: number): boolean {
  const open = store.openCategory.value;
  const entry = open === null ? undefined : entriesOf(open)[slot];
  if (entry === undefined) return false;
  toggleTool(entry.choice);
  return true;
}

export function undoLast(): void {
  bridge?.undoLast?.();
}

export function answerConfirm(accepted: boolean): void {
  bridge?.answerConfirm?.(accepted);
}

/** The player's choice after the victory (FR-MISS-05). The card goes when the next sample says so. */
export function continueMission(choice: "stayAndGovern" | "moveOn"): void {
  enqueueCommand({ kind: "continueMission", choice });
}

// ---------------------------------------------------------------------------------------
// Inspector
// ---------------------------------------------------------------------------------------

export function select(selection: SelectionRef | null): void {
  bridge?.select?.(selection);
}

export function closeInspector(): void {
  select(null);
}

export function inspectorAction(action: InspectorActionId): void {
  const selection = store.selection.value;
  if (selection !== null) bridge?.inspectorAction?.(selection, action);
}

/** Follows a "show me" link: selects the thing, or asks for the lens. */
export function showMe(target: ShowMeTarget): void {
  if ("select" in target) {
    select(target.select);
  } else {
    store.lensRequest.value = target.lens;
    bridge?.showLens?.(target.lens);
  }
}

/** Asks the bridge about the selected thing again; called after every sample (UI-M5). */
export function refreshInspector(): void {
  const selection = store.selection.value;
  const data = selection === null ? null : (bridge?.inspect?.(selection) ?? null);
  if (!store.sameData(store.inspector.value, data)) store.inspector.value = data;
}

/**
 * Closes the topmost open layer of the interface, for Escape and the right click: the
 * confirmation (answered "no"), then the tray together with the tool in hand, then the inspector. False when nothing was open.
 * The victory card stays: it asks a question that has no harmless default.
 */
export function closeTopLayer(): boolean {
  // The Almanac lies over everything, the menu it may have been opened from included.
  if (closeBookLayer()) return true;
  // The menu lies over everything else: a page of it goes back to its list, the list closes.
  if (closeMenuLayer()) return true;
  if (store.victory.value !== null) return true;
  if (store.confirm.value !== null) {
    answerConfirm(false);
    return true;
  }
  // guidance: the Council's letter, then the Herald log.
  if (closeGuidanceLayer()) return true;
  // voice: its setting, when unfolded.
  if (closeVoiceLayer()) return true;
  if (store.openCategory.value !== null || store.tool.value !== null) {
    store.openCategory.value = null;
    putToolDown();
    return true;
  }
  if (store.selection.value !== null) {
    closeInspector();
    return true;
  }
  return false;
}
