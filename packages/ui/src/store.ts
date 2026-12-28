// The interface store: signals only (architecture "UI", State).
//
// (a) Sampled simulation values, written by `applySample` from the bridge and by nothing else.
// (b) Pure interface state: scale, open trays and notes.
// Each value is its own signal, so a change of funds redraws the funds number and nothing
// else (UI-X4, FR-UI-10).

import { batch, computed, signal } from "@preact/signals";
import type { CalendarDef } from "@rc/content";

import { openKeeper } from "./keepers";
import { openPartner } from "./trade";
import { councilPage, councilTabs, openKnot, town } from "./town";
import { windowClass } from "./windowClass";

import type {
  BuildCategoryId, BuildListSample, ConfirmSample, DraftSample, FoodCellSample, GoalSample, HintSample, InspectorData, MissionDoneSample, MoodSample, PeopleSample, PurseSample, RefusalSample, RiverSample,
  SampleGap, SelectionRef, SpeedStep, ToolSample, UiSample, UndoSample, VictorySample,
} from "./bridge";

/** Interface scale steps in percent (FR-A11Y-01). */
export type UiScale = 100 | 115 | 130;
export const UI_SCALES: readonly UiScale[] = [100, 115, 130];

/** The notes of the top bar; one is open at a time. */
export type StatusNoteId = "date" | "funds" | "people" | "food" | "mood" | "goals";

const EMPTY_CALENDAR: CalendarDef = { tickMs: 0, ticksPerDay: 1, daysPerMonth: 1, seasons: [], months: [] };
const EMPTY_RIVER: RiverSample = { levels: [], levelMax: 1, forecast: null, sowingDay: null, harvestDay: null };

export const calendar = signal<CalendarDef>(EMPTY_CALENDAR);

export const year = signal(1);
export const dayOfYear = signal(0);
export const funds = signal(0);
export const fundsMonthlyChange = signal(0);
export const population = signal(0);
export const vacancy = signal(0);
export const mood = signal<MoodSample | null>(null);
export const food = signal<FoodCellSample | null>(null);
export const river = signal<RiverSample>(EMPTY_RIVER);
export const paused = signal(false);
export const speed = signal<SpeedStep>(1);
export const effectiveSpeed = signal(1);
export const goals = signal<readonly GoalSample[]>([]);
/** The numbers of the finished mission while the player governs on, or null. */
export const missionDone = signal<MissionDoneSample | null>(null);
/** The goals say how many people live here: then the status cluster does not say it a second time (D_residents_once). */
export const peopleAmongGoals = computed(() => (goals.value.length > 0 ? goals.value : (missionDone.value?.figures ?? [])).some((goal) => goal.kind === "population"));

/** Sample fields without a source in the simulation yet; shown as a "no value" mark. */
export const missing = signal<readonly SampleGap[]>([]);
export const build = signal<BuildListSample | null>(null);
export const tool = signal<ToolSample | null>(null);
export const undo = signal<UndoSample | null>(null);
export const refusal = signal<RefusalSample | null>(null);
export const hint = signal<HintSample | null>(null);
/** The draft that stands on the map, or null: its bar is shown while it does. */
export const draft = signal<DraftSample | null>(null);
/**
 * The last quarter turn two fingers gave the view, counted so that two turns the same way
 * are two values: the camera buttons give a small sign of it. Pure interface state.
 */
export const viewTwist = signal<{ readonly direction: 1 | -1; readonly count: number } | null>(null);
/**
 * What pressed last: a mouse, a finger or a pen (mount.ts listens). A finger has no pointer
 * that hovers: what a mouse player reads beside the pointer, a finger's player reads in a
 * fixed place above the dock, and a tray does not wait for a pointer to leave it.
 */
export const pointerKind = signal<"mouse" | "touch" | "pen">("mouse");
/**
 * The player has placed something with a finger before: the strip of the tool in hand then says
 * no more what a tap does (D_upright_one_line). The shell keeps it with the player's settings.
 */
export const tapKnown = signal(false);
/** Notes (the refusal, the hint of the tool in hand) stand above the dock and not at the pointer: for a finger, and in the low and the tall window. */
export const notesAboveDock = computed(() => pointerKind.value === "touch" || windowClass.value !== "full");
export const selection = signal<SelectionRef | null>(null);
export const confirm = signal<ConfirmSample | null>(null);
export const victory = signal<VictorySample | null>(null);
export const purse = signal<PurseSample | null>(null);
export const people = signal<PeopleSample | null>(null);
/** The one note open under the top bar: that of a cell of the status cluster, or the goals'. Pure interface state. */
export const statusNote = signal<StatusNoteId | null>(null);

/** The answer of the bridge's inspector query for `selection`; written by `refreshInspector`. */
export const inspector = signal<InspectorData | null>(null);

export const uiScale = signal<UiScale>(100);
/** The dock category whose tray is open. Pure interface state. */
export const openCategory = signal<BuildCategoryId | null>(null);
/**
 * The one thing that looks selected in the dock: the category whose tray is open, else the
 * category of the tool in hand, or the demolish tool. Never more than one at a time.
 */
export const dockSelection = computed<BuildCategoryId | "demolish" | null>(() => {
  if (openCategory.value !== null) return openCategory.value;
  const held = tool.value?.choice;
  if (held === undefined) return null;
  if (held.kind === "demolish") return "demolish";
  return build.value?.categories.find((category) => category.entries.some(({ choice }) => choice.kind === held.kind && choice.id === held.id))?.id ?? null;
});
/** The lens a "show me" link asked for, until the lens wheel exists to take it. */
export const lensRequest = signal<string | null>(null);

/** Plain-data equality for the small panel samples: they hold numbers, strings and lists only. */
export const sameData = (a: unknown, b: unknown): boolean => a === b || JSON.stringify(a) === JSON.stringify(b);

const sameMood = (a: MoodSample | null, b: MoodSample): boolean =>
  a !== null && a.nameKey === b.nameKey && a.step === b.step && a.steps === b.steps && a.heldKey === b.heldKey;

const sameRiver = (a: RiverSample, b: RiverSample): boolean =>
  a.levels === b.levels && a.levelMax === b.levelMax && a.sowingDay === b.sowingDay && a.harvestDay === b.harvestDay &&
  a.forecast?.nameKey === b.forecast?.nameKey && a.forecast?.step === b.forecast?.step &&
  a.forecast?.steps === b.forecast?.steps && a.forecast?.seasonIndex === b.forecast?.seasonIndex &&
  a.forecast?.confidencePercent === b.forecast?.confidencePercent;

const sameGoals = (a: readonly GoalSample[], b: readonly GoalSample[]): boolean =>
  a.length === b.length &&
  a.every((goal, i) => {
    const other = b[i];
    return other !== undefined && goal.id === other.id && goal.labelKey === other.labelKey &&
      goal.labelParams === other.labelParams && goal.value === other.value && goal.target === other.target &&
      goal.met === other.met && goal.flag === other.flag && goal.picture === other.picture && sameData(goal.noteParams, other.noteParams);
  });

/** Writes one sample. Signals whose value did not change do not notify anyone. */
export function applySample(sample: UiSample): void {
  batch(() => {
    year.value = sample.year;
    dayOfYear.value = sample.dayOfYear;
    funds.value = sample.funds;
    fundsMonthlyChange.value = sample.fundsMonthlyChange;
    population.value = sample.population;
    vacancy.value = sample.vacancy;
    paused.value = sample.paused;
    speed.value = sample.speed;
    effectiveSpeed.value = sample.effectiveSpeed;
    if (!sameMood(mood.value, sample.mood)) mood.value = sample.mood;
    if (!sameRiver(river.value, sample.river)) river.value = sample.river;
    if (!sameGoals(goals.value, sample.goals)) goals.value = sample.goals;

    const gaps = sample.missing ?? [];
    if (!sameData(missing.value, gaps)) missing.value = gaps;
    const nextBuild = sample.build ?? null;
    if (!sameData(build.value, nextBuild)) build.value = nextBuild;
    const nextTool = sample.tool ?? null;
    if (!sameData(tool.value, nextTool)) tool.value = nextTool;
    const nextUndo = sample.undo ?? null;
    if (!sameData(undo.value, nextUndo)) undo.value = nextUndo;
    const nextRefusal = sample.refusal ?? null;
    if (refusal.value?.id !== nextRefusal?.id) refusal.value = nextRefusal;
    const nextHint = sample.hint ?? null;
    if (!sameData(hint.value, nextHint)) hint.value = nextHint;
    const nextDraft = sample.draft ?? null;
    if (!sameData(draft.value, nextDraft)) draft.value = nextDraft;
    const nextSelection = sample.selection ?? null;
    if (!sameData(selection.value, nextSelection)) selection.value = nextSelection;
    const nextConfirm = sample.confirm ?? null;
    if (confirm.value?.id !== nextConfirm?.id) confirm.value = nextConfirm;
    const nextVictory = sample.victory ?? null;
    if (!sameData(victory.value, nextVictory)) victory.value = nextVictory;
    const nextDone = sample.missionDone ?? null;
    if (!sameData(missionDone.value, nextDone)) missionDone.value = nextDone;
    const nextFood = sample.food ?? null;
    if (!sameData(food.value, nextFood)) food.value = nextFood;
    const nextPurse = sample.purse ?? null;
    if (!sameData(purse.value, nextPurse)) purse.value = nextPurse;
    const nextPeople = sample.people ?? null;
    if (!sameData(people.value, nextPeople)) people.value = nextPeople;
    const nextTown = sample.town ?? null;
    if (!sameData(town.value, nextTown)) town.value = nextTown;
    // A page that is no longer there (an order that was closed) goes, and does not come back by itself.
    if (councilPage.value !== null && !councilTabs.value.includes(councilPage.value)) councilPage.value = null;
  });
}

/** Back to the state before any sample; `mountUi` calls it on unmount. */
export function resetPanels(): void {
  batch(() => {
    missing.value = [];
    build.value = null;
    tool.value = null;
    undo.value = null;
    refusal.value = null;
    hint.value = null;
    draft.value = null;
    viewTwist.value = null;
    selection.value = null;
    confirm.value = null;
    victory.value = null;
    missionDone.value = null;
    food.value = null;
    purse.value = null;
    people.value = null;
    town.value = null;
    councilPage.value = null;
    openKnot.value = null;
    openKeeper.value = null;
    openPartner.value = null;
    statusNote.value = null;
    inspector.value = null;
    openCategory.value = null;
    lensRequest.value = null;
  });
}
