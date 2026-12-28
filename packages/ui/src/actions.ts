// Action functions: what components call instead of touching the simulation (UI-M4).
// Speed and pause are shell state, not commands (API-M4); they go to the bridge, and the
// store changes only when the next sample reports the new state.

import type { Trade } from "@rc/content";
import type { Command } from "@rc/sim-core";

import { BUILD_CATEGORIES } from "./bridge";
import type { BuildCategoryId, InspectorActionId, SelectionRef, ShowMeTarget, SpeedStep, ToolChoice, UiBridge } from "./bridge";
import { closeMenuLayer } from "./gameMenu";
import { closeGuidanceLayer, questionWords, setQuestionOpen, setShopOpen } from "./guidance"; // guidance
import { closeOverviewLayer, overview, overviewPort } from "./overview";
import { closeBookLayer } from "./refbook";
import { guests } from "./guests";
import { dealCommand, dealNow, shopOpen, visitors } from "./shop";
import * as store from "./store";
import { closeCouncilLayer, councilFirst, councilPage, councilShown, councilTabs, orderWithRaised, town, type CouncilPage, type OrderShare } from "./town";
import { closeValleyMap, closeValleyMapLayer } from "./valleyMap";
import { closeVoiceLayer } from "./voice"; // voice
import type { TradeRule } from "./trade";
import { tallWindow } from "./windowClass";
import type { PlaceSample } from "./works";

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

let tapHint: { keep(): void } | null = null;

/** Joins the interface to what the shell keeps about the hint on tapping, or with null takes it away. */
export function connectTapHint(kept: { readonly known: boolean; keep(): void } | null): void {
  tapHint = kept;
  store.tapKnown.value = kept?.known === true;
}

/** A finger's draft that nothing refuses is being built: the player knows now what a tap does. */
function learnTap(): void {
  if (store.tapKnown.value || store.pointerKind.value !== "touch" || store.draft.value === null) return;
  if (store.refusal.value !== null || (store.hint.value?.reasonKey ?? null) !== null) return;
  store.tapKnown.value = true;
  tapHint?.keep();
}

/** The draft's bar: build what stands on the map as a draft. */
export function confirmDraft(): void {
  learnTap();
  bridge?.confirmDraft?.();
}

/** The draft's bar: throw the draft away; the tool stays in hand. */
export function discardDraft(): void {
  bridge?.discardDraft?.();
}

/** Turns the building in hand, or its draft on the map, by a quarter. */
export function turnTool(): void {
  bridge?.turnTool?.();
}

/** The next touch after a refusal was shown: the refusal goes. */
export function dismissRefusal(): void {
  if (store.refusal.value !== null) bridge?.dismissRefusal?.();
}

/** Opens the town's sheet at a page; the notes of the top bar go, so that one thing is open. Nothing in a town without that page. */
export function openCouncil(page: CouncilPage): void {
  if (!councilTabs.value.includes(page)) return;
  closeValleyMap();
  store.statusNote.value = null;
  store.openCategory.value = null;
  councilPage.value = page;
}

/** A tile of the town's strip and the sheet's key: the page, or away with it when it is the open one. */
export function toggleCouncil(page: CouncilPage): void {
  if (councilShown.value === page) closeCouncil();
  else openCouncil(page);
}

/** The sheet's key: the page that was open last is not remembered; the most urgent matter comes first, else the overview of the town. */
export function toggleCouncilSheet(): void {
  const first = councilFirst.value;
  if (councilShown.value !== null) closeCouncil();
  else if (first !== null) openCouncil(first);
}

export function closeCouncil(): void {
  councilPage.value = null;
}

/** The two levers of the treasury. They can be moved back at any time; the month is settled at its end. */
export function setTaxStep(step: number): void {
  enqueueCommand({ kind: "setTaxStep", step });
}
export function setWageStep(step: number): void {
  enqueueCommand({ kind: "setWageStep", step });
}

/** Puts a kind of work before the one that is shown above it. */
export function raiseSector(id: string): void {
  const order = town.value === null ? null : orderWithRaised(town.value.hands.sectors, id);
  if (order !== null) enqueueCommand({ kind: "setSectorOrder", order });
}
export function switchSector(sector: string, on: boolean): void {
  enqueueCommand({ kind: "switchSector", sector, on });
}

/** Whether the shrines of a Keeper gather its offering. What lies in them stays there. */
export function setOffering(keeper: string, on: boolean): void {
  enqueueCommand({ kind: "setOffering", keeper, on });
}

/** Orders a feast for a Keeper: it is paid at once. */
export function holdFeast(keeper: string, great = false): void {
  enqueueCommand(great ? { kind: "holdFeast", keeper, great } : { kind: "holdFeast", keeper });
}

/** What the plot at this place is sown with from the next sowing on. */
export function setPlotCrop({ x, y }: PlaceSample, good: string): void {
  enqueueCommand({ kind: "setPlotCrop", x, y, good });
}
/** Units of food the store at this place keeps back from the stalls; 0 for none. */
export function setReserve({ x, y }: PlaceSample, units: number): void {
  enqueueCommand({ kind: "setReserve", x, y, units });
}
/** Units of its food the workshop at this place leaves to the stalls. */
export function setLeaves({ x, y }: PlaceSample, units: number): void {
  enqueueCommand({ kind: "setLeaves", x, y, units });
}
export function openReserves(open: boolean): void {
  enqueueCommand({ kind: "openReserves", open });
}
export function setSiltFirst(fields: boolean): void {
  enqueueCommand({ kind: "setSiltFirst", fields });
}
export function setPlotSilt({ x, y }: PlaceSample, spread: boolean): void {
  enqueueCommand({ kind: "setPlotSilt", x, y, spread });
}
export function setRecipe({ x, y }: PlaceSample, recipe: number): void {
  enqueueCommand({ kind: "setRecipe", x, y, recipe });
}
/** Both orders of a lodge at once. No trades: its crews follow the site. */
export function setLodge({ x, y }: PlaceSample, trades: readonly Trade[], fieldsFirst: boolean): void {
  enqueueCommand({ kind: "setLodge", x, y, trades, fieldsFirst });
}
export function pauseSite({ x, y }: PlaceSample, paused: boolean): void {
  enqueueCommand({ kind: "pauseSite", x, y, paused });
}

/** Opens the route to a partner town. The page offers it only while the rules would take it. */
export function openRoute(partner: string): void {
  enqueueCommand({ kind: "openRoute", partner });
}
/** The rule of a good in trade, for the whole town. */
export function setTradeRule(good: string, policy: TradeRule, units: number): void {
  enqueueCommand({ kind: "setTradePolicy", good, policy, units });
}
/** Takes on what a neighbour asks for, or not. No is asked about by nobody: it costs nothing. */
export function answerRequest(take: boolean): void {
  enqueueCommand({ kind: "answerRequest", take });
}
/** Sends as much of what was promised as the stores hold. */
export function sendRequest(): void {
  enqueueCommand({ kind: "sendRequest", units: 0 });
}

/** Answers Naveth's order: all of it, half, or none. The answer is given once. */
export function answerOrder(answer: OrderShare): void {
  // The order comes once a year, so a slip of the hand is asked about (breaker D-5 of mission 2).
  if (answer === "none" && bridge?.declineOrder !== undefined) {
    bridge.declineOrder();
    return;
  }
  enqueueCommand({ kind: "answerWareOrder", answer });
}
/** Sends what the homes and a deed do not wait for, ware by ware; with `everything` whatever lies ready. */
export function sendOrder(everything = false): void {
  const order = town.value?.order ?? null;
  if (everything || order === null || order.sendUnits >= order.allUnits) enqueueCommand({ kind: "sendWareOrder", good: "", units: 0 });
  else for (const ware of order.wares) if (ware.spare > 0) enqueueCommand({ kind: "sendWareOrder", good: ware.good, units: ware.spare });
}

/** A good of the stores' page: the sheet goes, and the map shows who makes it, keeps it, uses it and waits for it (ChainBar.tsx). */
export function openChain(good: string): void {
  closeCouncil();
  // One thing at a time: what was selected or in hand would stand in the way of the plates.
  if (store.tool.value !== null) putToolDown();
  if (store.selection.value !== null) select(null);
  overviewPort()?.showChain?.(good);
}

export function closeChain(): void {
  overviewPort()?.showChain?.(null);
}

/** "Show me" on the sheet or on the Valley Map: both go, for the place would lie under them. */
export function showFromCouncil(target: ShowMeTarget): void {
  closeValleyMap();
  if (!("page" in target)) closeCouncil();
  showMe(target);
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
 * A press on a category, on its key, or on the guide's button (D_one_press_tools). A category with
 * one thing to build has no tray: the press takes that thing in hand, and the next one puts it
 * down. A category with more opens its tray, and the tool in hand is put down, for a tool belongs
 * to the tray it came from: with something in hand a press on the lit category therefore leads one
 * step back, to the choice, and the next press closes the tray. An empty category stays shut.
 */
export function toggleCategory(category: BuildCategoryId): void {
  const entries = entriesOf(category);
  const [only] = entries;
  if (entries.length === 1 && only !== undefined) {
    store.openCategory.value = null;
    toggleTool(only.choice);
    return;
  }
  if (store.openCategory.value !== category && entries.length === 0) return;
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
  // The note under the top bar lies over the guide's line, which says what the tool is for.
  if (choice !== null) store.statusNote.value = null;
  // Demolish has no card: with it in hand no category is chosen.
  if (choice?.kind === "demolish") store.openCategory.value = null;
  // A tall window: the overview's plate and the words of the question would lie over the town that
  // is built in. The overview's button opens it again, and a layer that is shown stays on.
  if (choice !== null && tallWindow()) {
    if (overview.value?.open === true) overviewPort()?.setOpen(false);
    questionWords.value = false;
  }
  bridge?.chooseTool?.(choice);
}

/** Takes a card's tool in hand, or puts it down when it is the one in hand. */
export function toggleTool(choice: ToolChoice): void {
  const held = store.tool.value?.choice;
  chooseTool(held?.kind === choice.kind && held.id === choice.id ? null : choice);
}

/**
 * A press on a card of the tray. The tray folds as soon as a tool is taken, for a mouse as
 * for a finger (D_hands_free_and_folding_notices): an open tray lies over the town the tool
 * is to be aimed at. What is in hand is said by the lit category of the dock and by the bar
 * above it (DraftBar.tsx). A press on the card that is in hand puts the tool down and
 * leaves the tray open, to choose again.
 */
export function pressCard(choice: ToolChoice): void {
  const held = store.tool.value?.choice;
  const taking = !(held?.kind === choice.kind && held.id === choice.id);
  toggleTool(choice);
  if (taking) foldTray();
}

/** Puts the tool in hand away (the bar above the dock). */
export function putToolAway(): void {
  putToolDown();
}

/** The card hotkeys: `slot` counts the cards of the open tray from 0. False when there is no such card. The tray folds as at a press. */
export function chooseCardAt(slot: number): boolean {
  const open = store.openCategory.value;
  const entry = open === null ? undefined : entriesOf(open)[slot];
  if (entry === undefined) return false;
  pressCard(entry.choice);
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

/** The answer to the Council's question of the year. The letter goes with it. */
export function answerQuestion(take: boolean): void {
  enqueueCommand({ kind: "answerQuestion", take });
  setQuestionOpen(false);
}

/** The town raises its own from now on (D_families_and_ages). The offer goes when the next sample says so. */
export function raiseFamilies(): void {
  enqueueCommand({ kind: "raiseFamilies" });
}

/** The name of the first child born in the town (D_families_street): the first, second or third offered, or 3 for "let the family decide". */
export function nameFirstChild(choice: number): void {
  enqueueCommand({ kind: "nameFirstChild", choice });
}

/** One of the two things the guests from a far land offer. Their window stays and says what came of it. */
export function answerGuests(choice: number): void {
  const row = guests.value?.choices[choice];
  if (row === undefined || row.refusedKey !== null) return;
  enqueueCommand({ kind: "answerGuests", choice });
}

/** Closes the deal with the caravan as it is chosen, all of it or nothing. The shop goes with it. */
export function closeDeal(): void {
  const sample = visitors.value;
  if (sample === null || !shopOpen.value || dealNow.value.problem !== null) return;
  enqueueCommand({ kind: "tradeWithVisitors", ...dealCommand(sample, dealNow.value) });
  setShopOpen(false);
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

/** The panel of a goods yard: the most it keeps of a good, null for no limit. */
export function setStoreLimit(good: string, limit: number | null): void {
  const selection = store.selection.value;
  if (selection !== null) bridge?.setStoreLimit?.(selection, good, limit);
}
export function copyStoreLimits(): void {
  const selection = store.selection.value;
  if (selection !== null) bridge?.copyStoreLimits?.(selection);
}

/** Follows a "show me" link: selects the thing, looks at the place, opens a page of the town's sheet, or asks for the lens. */
export function showMe(target: ShowMeTarget): void {
  if ("select" in target) {
    select(target.select);
    // Someone on the way is seldom in view: the view goes along, until the panel is closed or its button ends it.
    if (target.select.kind === "walker" && bridge?.inspect?.(target.select)?.following !== true) bridge?.inspectorAction?.(target.select, "follow");
  } else if ("look" in target) {
    bridge?.lookAt?.(target.look.x, target.look.y);
  } else if ("page" in target) {
    openCouncil(target.page);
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
 * Closes the topmost open layer of the interface, for Escape and the right click, ONE at a
 * call: the confirmation (answered "no"), the letters, the town's sheet, then the note under the top bar, then the tool in hand, then an open tray, then the
 * inspector, then the layer of the map. False when nothing was open. The tool and the tray are two steps: a press that
 * was meant to put a tool away must not also close what the player had open.
 * The victory card stays: it asks a question that has no harmless default.
 */
export function closeTopLayer(): boolean {
  // The Almanac lies over everything, the menu it may have been opened from included.
  if (closeBookLayer()) return true;
  // The menu lies over everything else: a page of it goes back to its list, the list closes.
  if (closeMenuLayer()) return true;
  if (closeValleyMapLayer()) return true;
  if (store.victory.value !== null) return true;
  if (store.confirm.value !== null) {
    answerConfirm(false);
    return true;
  }
  // guidance: the Council's letter, its question, then the Herald log.
  if (closeGuidanceLayer()) return true;
  // voice: its setting, when unfolded.
  if (closeVoiceLayer()) return true;
  if (closeCouncilLayer()) return true;
  // The note under the top bar covers the guide's line, and with it what the tool is for.
  if (store.statusNote.value !== null) {
    store.statusNote.value = null;
    return true;
  }
  if (store.tool.value !== null) {
    putToolDown();
    return true;
  }
  if (store.openCategory.value !== null) {
    store.openCategory.value = null;
    return true;
  }
  if (store.selection.value !== null) {
    closeInspector();
    return true;
  }
  return closeOverviewLayer();
}
