// The bridge: the only way the interface and the rest of the game talk (UI-M4, UI-M5).
//
// The shell (`apps/game`) implements `UiBridge` over the simulation and the frame loop. It
// pushes samples of simulation values at a low fixed rate (4 to 10 times a second) and on
// events; the interface pushes commands, the wanted speed and pause back. Nothing here knows
// the simulation's internals, the engine or the save store. Samples carry numbers and text
// keys only, never finished text (FR-I18N-01).

import type { CalendarDef, TextKey } from "@rc/content";
import type { Command, GoalKind } from "@rc/sim-core";

import type { LayerStep } from "./overview";
import type { TextParams } from "./text/format";
import type { ShrineSample } from "./keepers";
import type { CropSample, GatheringSample, LodgeSample, RecipeSample, SeasonSample, SiteSample, SpreadSample } from "./works";
import type { CouncilPage, FoodOutlookSample, MakingSample, StoreSample, SwitchSample, TownSample } from "./town";

/** The running speeds the time control offers; pause is separate (FR-TIME-01). */
export type SpeedStep = 1 | 2 | 4;

export interface GoalSample {
  readonly id: string;
  /** Which of the core's kinds of goal it is: chooses its sign (components/GoalIcon.tsx). Without a kind a pennant stands there. */
  readonly kind?: GoalKind | "strand";
  /** The address of the picture of the good the goal counts, from the game's own kit; null or absent: a drawn sign stands there. */
  readonly picture?: string | null;
  readonly labelKey: TextKey;
  readonly labelParams?: TextParams;
  /** Progress and target in the goal's own unit; `value` may pass `target`. */
  readonly value: number;
  readonly target: number;
  readonly met: boolean;
  /** A yes/no goal (a named knot, a finished monument): shown as a state, not as numbers. */
  readonly flag?: boolean;
  /** What the goal counts and what it leaves out, as a sentence: the pill's second line when the pointer is on it, and its description for a screen reader. */
  readonly noteKey?: TextKey;
  readonly noteParams?: TextParams;
}

/** A number a goal of the finished mission counted, still read from the town: it has no target any more. */
export type DoneFigure = Omit<GoalSample, "target" | "met" | "flag">;

/** The mission is done and the player stayed: its goals are gone from the core, and the numbers behind them go on. */
export interface MissionDoneSample {
  readonly figures: readonly DoneFigure[];
}

export interface ForecastSample {
  /** Name of the forecast strength. */
  readonly nameKey: TextKey;
  /** Strength as a step from 1 (weakest) to `steps`. */
  readonly step: number;
  readonly steps: number;
  /** Index into `CalendarDef.seasons` of the season the forecast is about. */
  readonly seasonIndex: number;
  /** Stated confidence, 0 to 100; null for a flood that is over and whose Reading had another chance than the next will have. */
  readonly confidencePercent: number | null;
}

export interface RiverSample {
  /** River level through this year: sample `i` of `n` is the level at `i / n` of the year. */
  readonly levels: readonly number[];
  /** The level the dial treats as full scale. */
  readonly levelMax: number;
  /** Null until the Reading of the Marker. */
  readonly forecast: ForecastSample | null;
  /** Days of the year (0-based) of sowing and harvest, or null when unknown. */
  readonly sowingDay: number | null;
  readonly harvestDay: number | null;
}

/** The food of the whole town against the way to the harvest, for its cell in the top bar (D_food_seen_ahead). */
export interface FoodCellSample {
  readonly state: FoodOutlookSample["state"];
  /** Whole months the food lasts; null while nobody lives here. */
  readonly months: number | null;
  /** Whole months to the harvest, 0 for less than one; null during it, and in a town without people or fields. */
  readonly harvestMonths: number | null;
  /** There is no food at all, in the stores, at the stalls or in the houses. */
  readonly gone: boolean;
  readonly line: ReasonLine;
  readonly fields: ReasonLine | null;
  /** How many fields the mission's goal of residents asks for; absent without such a goal, and once it is reached. */
  readonly goalFields?: ReasonLine;
}

export interface MoodSample {
  readonly nameKey: TextKey;
  /** Why the word is lower than the number behind it: the food falls short. */
  readonly heldKey?: TextKey;
  /** Step from 1 (worst) to `steps`. */
  readonly step: number;
  readonly steps: number;
}

export interface UiSample {
  readonly year: number;
  /** Day of the year, 0-based; months and seasons are derived with the calendar. */
  readonly dayOfYear: number;
  readonly funds: number;
  /** Change of funds over the last month; its sign is the trend. */
  readonly fundsMonthlyChange: number;
  readonly population: number;
  /** Free places in houses. */
  readonly vacancy: number;
  readonly mood: MoodSample;
  /** How long the food lasts; null or absent where the shell cannot tell. */
  readonly food?: FoodCellSample | null;
  readonly river: RiverSample;
  readonly paused: boolean;
  readonly speed: SpeedStep;
  /** The speed the machine actually reaches, as a factor (FR-TIME-04). */
  readonly effectiveSpeed: number;
  readonly goals: readonly GoalSample[];

  // Added for M1-35 and M1-36. Every field below is optional: a bridge that leaves one out
  // simply does not show the matching panel.

  /**
   * Fields of this sample that have no source in the simulation yet. Their values are
   * placeholders; the interface shows a "no value" mark instead of them.
   */
  readonly missing?: readonly SampleGap[];
  /** The build dock: categories with their unlocked entries. */
  readonly build?: BuildListSample;
  /** The tool the pointer holds now; null or absent for the inspect tool. */
  readonly tool?: ToolSample | null;
  /** Set while the last placement can still be taken back (FR-ROAD-08). */
  readonly undo?: UndoSample | null;
  /** The newest refusal, to be shown at its screen point (FR-UI-04). */
  readonly refusal?: RefusalSample | null;
  /** What the tool in hand would do under the pointer: its price, or why it cannot be done. */
  readonly hint?: HintSample | null;
  /** A draft stands on the map: a tap with a tool in hand left it, and nothing is built until it is confirmed. */
  readonly draft?: DraftSample | null;
  /** What the inspector drawer shows; its content comes from `UiBridge.inspect`. */
  readonly selection?: SelectionRef | null;
  /** A destructive action waiting for an answer (FR-UI-12). */
  readonly confirm?: ConfirmSample | null;
  /** Set while the mission is won and the player has not chosen how to go on (FR-MISS-05). */
  readonly victory?: VictorySample | null;
  /** Set while the player governs on after the victory: `goals` is empty then. */
  readonly missionDone?: MissionDoneSample | null;
  /** How the purse stands against the debt the Council allows; null or absent in a city without a purse. */
  readonly purse?: PurseSample | null;
  /** Why families come and go this month, from the inputs of the rule itself. */
  readonly people?: PeopleSample | null;
  /** The town's own purse, hands, crown and order (mission 2); null or absent in a town that the Council pays for. */
  readonly town?: TownSample | null;
}

/** The purse against the Council's debt limit (PRD FR-ECON-06): the top bar says when the town builds on debt and how far the limit is. */
export interface PurseSample {
  /** Rings owed: 0 while the purse stands at zero or above. */
  readonly owed: number;
  /** The most the town may owe, as a positive number. */
  readonly limit: number;
  /** Rings that may still be spent before the limit: the purse plus the limit. */
  readonly left: number;
  /** The Council's one rescue gift while it has not been sent, else 0. */
  readonly gift: number;
  /** What the Council sends at each turn of the year while the mission is played, else 0; absent when the shell does not say. */
  readonly allowance?: number;
  /** True in a mission in which the town earns nothing of its own: the purse is a stock from the Council. */
  readonly stock?: boolean;
  /** True when the Council lends for the buildings of water and food only: `limit` and `left` are then about those. */
  readonly selective?: boolean;
  /** The deed the Council will pay for next, in words, with how far the town has come; null or absent when there is none. */
  readonly next?: { readonly key: TextKey; readonly params: TextParams; readonly current: number; readonly target: number } | null;
}

/** This month's arrivals and departures, who is expected, the one thing that keeps more from coming, and what would help (D_families_and_waiting). */
export interface PeopleSample {
  /** People who came and who left since the game month began (since the city was opened, in the month it was opened). */
  readonly came: number;
  readonly left: number;
  /** Families walking to their lots now, those still to set out this month, and how many would set out and find a lot if a month began now. */
  readonly familiesOnTheWay: number;
  readonly familiesDue: number;
  /** Those due came with the founding and wait for a lot. */
  readonly founders?: boolean;
  readonly familiesIfMonthBegan: number;
  /** Game days until the next month begins, today included: 1 on the last day of a month. */
  readonly daysToMonth: number;
  /** The mood now, the mood below which no family comes, and the most families a month at mood 100. */
  readonly mood: number;
  readonly minMood: number;
  readonly maxFamilies: number;
  /** The one thing that keeps more families from coming now, as a sentence; null when there is nothing to say of it. */
  readonly holdKey: TextKey | null;
  readonly holdParams?: TextParams;
  /** What would help against it, as a sentence. */
  readonly raiseKey: TextKey;
  readonly raiseParams?: TextParams;
  /** Days for which a treat of the visiting caravan still lifts the mood (D_visiting_caravan); absent for none. */
  readonly treatDays?: number;
  /** Days for which what guests from a far land left still lifts it (D_far_guests); absent for none. */
  readonly guestDays?: number;
}

export type SampleGap = "funds" | "fundsMonthlyChange" | "population" | "vacancy" | "mood" | "goals";

// ---------------------------------------------------------------------------------------
// Build dock (PRD 9.1; M1-35)
// ---------------------------------------------------------------------------------------

/** The nine dock categories, in dock order. */
export const BUILD_CATEGORIES = [
  "roads", "homes", "water_food", "fields", "materials_workshops", "stores_trade", "care", "worship", "works",
] as const;
export type BuildCategoryId = (typeof BUILD_CATEGORIES)[number];

/** What a card stands for: a road kind or a building kind, by content id. */
export interface ToolChoice {
  /** "fun": something for the picture only (D_hippo_pen); it costs nothing and no rule knows of it. */
  readonly kind: "road" | "building" | "demolish" | "fun";
  /** Content id; empty for "demolish". */
  readonly id: string;
}

export interface UnmetRequirement {
  readonly key: TextKey;
  readonly params?: TextParams;
}

export interface BuildEntrySample {
  readonly choice: ToolChoice;
  readonly nameKey: TextKey;
  /** One line on what the thing is for. */
  readonly purposeKey: TextKey;
  /** What it costs and asks later on, before it is built (a shrine). */
  readonly note?: { readonly key: TextKey; readonly params?: TextParams };
  /** Rings for one, or for one tile of a road or a drawn plot. */
  readonly cost: number;
  readonly costPer: "each" | "tile";
  /** The longest side of a plot that is drawn to size; absent for everything else. */
  readonly maxSide?: number;
  /** Placement requirements that do not hold now; empty when all hold (UI-S2). */
  readonly unmet: readonly UnmetRequirement[];
  /** The key cap of the card's hotkey while its tray is open, or null. */
  readonly hotkey: string | null;
}

export interface BuildCategorySample {
  readonly id: BuildCategoryId;
  /** The key cap of the category hotkey, or null. */
  readonly hotkey: string | null;
  /** Unlocked entries only; a category without entries is shown but cannot be opened. */
  readonly entries: readonly BuildEntrySample[];
}

export interface BuildListSample {
  readonly categories: readonly BuildCategorySample[];
}

export interface ToolSample {
  readonly choice: ToolChoice;
  /** Present when the building in hand can be turned while it is placed; the cap of its key, or null. */
  readonly turn?: { readonly hotkey: string | null };
}

export interface UndoSample {
  /** Name of what the undo takes back. */
  readonly nameKey: TextKey;
  /** The key cap of the undo hotkey, or null. */
  readonly hotkey: string | null;
  /** What the chip says it does; left out for the taking back of a placement. */
  readonly hintKey?: TextKey;
}

export interface RefusalSample {
  /** Changes with every new refusal, so that the same reason twice is shown twice. */
  readonly id: number;
  /** The reason code: a text key (SIM-M10, SIM-M11). */
  readonly reasonKey: TextKey;
  readonly reasonParams?: TextParams;
  /** Screen point in CSS pixels: where the pointer was. */
  readonly x: number;
  readonly y: number;
}

/**
 * A draft: what a tap with a tool in hand left on the map. Its price and the reason why it
 * would be refused travel in the hint, as for a ghost at the pointer; this says that it
 * stands, and what the next tap would do.
 */
export interface DraftSample {
  /** The tool is drawn from one tile to another (a road, lots, a plot, clearing). */
  readonly stretches: boolean;
  /** Ends that are set: a draft that stretches has its other end after the second tap. */
  readonly points: 1 | 2;
}

/** The line beside the pointer while a tool is in hand: the verdict of the preview in words (FR-UI-03). */
export interface HintSample {
  /** Screen point in CSS pixels: where the pointer is. */
  readonly x: number;
  readonly y: number;
  /** One building in hand: the sides of its outline on the screen, in CSS pixels. The hint stands beside it, not on it. */
  readonly beside?: { readonly left: number; readonly right: number };
  /** Why the gesture would be refused, or null when it would be accepted. */
  readonly reasonKey: TextKey | null;
  readonly reasonParams?: TextParams;
  /** Rings it would cost, or null when a price says nothing (clearing). */
  readonly cost: number | null;
  /** What costs nothing and is told so, not as a price of 0. */
  readonly free?: true;
  /**
   * How much a drag lays, said before the price (lots, the size of a plot, the length of a
   * road): a plural key with its count. Absent where one thing is placed.
   */
  readonly amount?: { readonly key: string; readonly count: number; readonly params?: TextParams };
  /**
   * The gesture would be accepted, and what it places would not work as it stands (a
   * building without the road it needs): said under the price, with what would mend it.
   */
  readonly warningKey?: TextKey;
  readonly warningParams?: TextParams;
  /** A plain line under the price: something the player should know that is no fault (a plot the flood covers). */
  readonly noteKey?: TextKey;
  readonly noteParams?: TextParams;
  /** Further plain lines after the note, in order (a plot: how often the flood comes, then what it would give). */
  readonly moreNotes?: readonly { readonly key: TextKey; readonly params?: TextParams }[];
  /**
   * Set when the price would be paid on debt: rings the town would owe after it, and rings
   * that could still be spent then before the Council's limit (PRD FR-ECON-04, FR-ECON-06). `left`
   * below zero: the Council lends this one beyond the limit.
   */
  readonly debt?: { readonly owed: number; readonly left: number };
  /** What clearing would remove and pay back; absent for every other tool. */
  readonly clearing?: ClearingSample;
}

export interface ClearingKindSample {
  readonly nameKey: TextKey;
  readonly count: number;
}

export interface ClearingSample {
  readonly kinds: readonly ClearingKindSample[];
  /** Rings. */
  readonly refund: number;
}

export interface VictorySample {
  /** The name of the mission that was won. */
  readonly missionKey: TextKey;
  /** False while there is no later mission: "move on" is then shown, but cannot be chosen. */
  readonly canMoveOn: boolean;
  /** The title of the mission that "move on" begins. */
  readonly nextMissionKey?: TextKey;
  /** The Council's letter where the voice has none (`voice.victoryKey`). */
  readonly letterKey?: TextKey;
}

export interface ConfirmSample {
  readonly id: number;
  readonly titleKey: TextKey;
  /** Label and value lines under the title. */
  readonly lines: readonly { readonly key: TextKey; readonly params?: TextParams }[];
  readonly acceptKey: TextKey;
  readonly declineKey: TextKey;
  /** The yes counts only once the player has typed this name: for what a slip of the hand may never take (FR-MONU-09). */
  readonly typeKey?: TextKey;
}

// ---------------------------------------------------------------------------------------
// Inspector drawer (PRD 9.1; M1-36)
// ---------------------------------------------------------------------------------------

export type SelectionRef =
  | { readonly kind: "tile"; readonly x: number; readonly y: number }
  /** `resident`: opened by a click on a townsperson of this house; the person's number, for "follow". */
  | { readonly kind: "building"; readonly id: number; readonly resident?: number }
  | { readonly kind: "walker"; readonly id: number };

/** Where a "show me" link leads: a thing to select, a tile to look at (nothing is opened there), a lens by id, or a page of the town's sheet. */
export type ShowMeTarget =
  | { readonly select: SelectionRef } | { readonly look: { readonly x: number; readonly y: number } } | { readonly lens: string } | { readonly page: CouncilPage };

export interface ReasonLine {
  readonly key: TextKey;
  readonly params?: TextParams;
  readonly showMe?: ShowMeTarget;
}

export interface NeedLine {
  readonly id: string;
  readonly labelKey: TextKey;
  readonly labelParams?: TextParams;
  readonly met: boolean;
  /** What is said beside the name instead of "there" or "missing". */
  readonly stateKey?: TextKey;
  readonly showMe?: ShowMeTarget;
}

/** `switchOff` and `switchOn`: the building sends its hands home, and calls them back. `turn`: it looks another way. */
export type InspectorActionId = "demolish" | "follow" | "rebuild" | "switchOff" | "switchOn" | "turn";

interface InspectorCommon {
  readonly titleKey: TextKey;
  readonly titleParams?: TextParams;
  /** The state chip of the header, or null. */
  readonly stateKey: TextKey | null;
  /** First line for anything idle or failing: the reason (FR-UI-05). */
  readonly reason: ReasonLine | null;
  readonly actions: readonly InspectorActionId[];
  /** The view follows this person now: the button "follow" then ends it. */
  readonly following?: boolean;
  /** How near a building that can burn is to a fire; absent for everything else (FR-RISK-01). */
  readonly fireRisk?: FireRiskSample;
  /** How worn the walls are, in the same words; absent for what does not wear (FR-RISK-01, mission 2). */
  readonly wear?: FireRiskSample;
  /** Rubble only: what the action "rebuild" costs (FR-RISK-03). */
  readonly rebuild?: RebuildSample;
  /** More sentences on how the thing works here and now (a watch post's round). `warn` marks one that names a fault. */
  readonly notes?: readonly { readonly key: TextKey; readonly params?: TextParams; readonly warn?: boolean }[];
  /** What the layer that is shown says of this very thing: its step in the legend, and the exact value where there is one (FR-OVER-05). */
  readonly layer?: { readonly nameKey: TextKey; readonly step: LayerStep | null; readonly value: { readonly key: TextKey; readonly params?: TextParams } | null };
  /** A building that sends people on rounds: its last walks, which are drawn on the ground, and the homes they came by (FR-WALK-04). */
  readonly rounds?: RoundsSample;
  /** The Almanac's entry on this thing, as a topic of `BOOK_TOPICS` (refbook.ts): the panel then carries "how it works". */
  readonly bookTopic?: string;
}

export interface RoundsSample {
  /** The colours of the drawn walks, newest first; empty before the first walk. */
  readonly walks: readonly string[];
  readonly marks: readonly { readonly step: LayerStep; readonly count: number }[];
}

export interface FireRiskSample {
  /** 0 to 100: at 100 a fire may break out. */
  readonly percent: number;
  /** The building shows its warning mark: no warden has passed for long. */
  readonly marked: boolean;
  /** With the mark: what exactly the watch lacks here, as one sentence. Absent: the mark's plain sentence is shown. */
  readonly causeKey?: TextKey;
  readonly causeParams?: TextParams;
}

export interface RebuildSample {
  readonly cost: number;
  /** Why it cannot be rebuilt now, or null. The button then stays, switched off, with the reason beside it. */
  readonly reasonKey: TextKey | null;
}

// In every slot a null value means: the simulation does not answer this yet. The drawer
// then shows its "no data" line and never a made-up number.

export interface HouseInspector extends InspectorCommon {
  readonly slot: "house";
  readonly tierKey: TextKey | null;
  readonly residents: number | null;
  readonly capacity: number | null;
  /** Needs of the current tier, met or failing (FR-HOUS-06). */
  readonly needs: readonly NeedLine[] | null;
  /** The core's "missing for the next tier" answer; `tierKey` null at the top tier. */
  readonly next: { readonly tierKey: TextKey | null; readonly lines: readonly NeedLine[] } | null;
  /** Who lives here by age, in a town that raises its own (D_families_street). */
  readonly family?: HouseFamilySample;
}

export interface HouseFamilySample {
  readonly children: number;
  readonly grown: number;
  readonly old: number;
  /** Who of them looks for a home of their own, and the free places of the whole town. */
  readonly seekers: number;
  readonly places: number;
  /** The one thing the steward can do for more births here, as a sentence; null when there is nothing. */
  readonly holdKey: TextKey | null;
}

export interface BuildingInspector extends InspectorCommon {
  readonly slot: "building";
  /** Null while unknown; a `need` of 0 means that nobody works here, and the line is left out. */
  readonly workers: { readonly have: number; readonly need: number } | null;
  /** Goods a store or a stall holds; an empty list is an empty store, absent means it holds none by nature. */
  readonly stock?: readonly { readonly goodKey: TextKey; readonly amount: number }[];
  /** The walker this building has out, or null when none is out. */
  readonly walker: { readonly nameKey: TextKey; readonly ref: SelectionRef } | null;
  /** One line on what the building does for the town; absent when its other lines say it. */
  readonly purposeKey?: TextKey;
  readonly purposeParams?: TextParams;
  /** A building that serves the houses around it (a well): how many houses it serves now. */
  readonly housesServed?: number;
  /** A building that makes goods: what goes in, what comes out, how far it is. */
  readonly making?: MakingSample;
  /** A store of a town that keeps many goods: each with its picture, against the room. It stands in place of `stock`. */
  readonly store?: StoreSample;
  /** Present where the steward may switch it off. */
  readonly switch?: SwitchSample;
  /** A shrine: how the town stands with its Keeper (D_keepers_page). */
  readonly shrine?: ShrineSample;
  /** Great works (D_works): the recipe of a workshop with two, what a silt yard finds, a lodge's crews, a monument's stages. */
  readonly recipe?: RecipeSample;
  readonly silt?: GatheringSample;
  /** Its working months, and the food it leaves to the stalls (D_dry_season). */
  readonly season?: SeasonSample;
  readonly lodge?: LodgeSample;
  readonly site?: SiteSample;
  /** The page of the town's sheet this building is about (the hall: the treasury). */
  readonly page?: CouncilPage;
}

export interface PlotInspector extends InspectorCommon {
  readonly slot: "plot";
  /** Where more than one crop may be sown. */
  readonly crop?: CropSample;
  /** Where silt can be spread. */
  readonly spread?: SpreadSample;
  readonly tiles: number | null;
  readonly cropKey: TextKey | null;
  readonly expectedYield: number | null;
  /** The three yield factors as percentages (FR-FARM-07). */
  readonly factors: { readonly fertility: number; readonly staffing: number; readonly floodReach: number } | null;
  /** Residents the expected yield feeds for a year. */
  readonly feeds: number | null;
  /**
   * What a full crew would give, when that is more than `expectedYield`: the two are the
   * range to plan in. `expectedYield` counts the hands the town really has.
   */
  readonly yieldAtFullCrew?: number | null;
  /** Field hands the plot has (or, lying idle, would get today) and needs. */
  readonly hands?: { readonly have: number; readonly need: number; readonly idle?: boolean } | null;
  /** Lines under the bars: whether the flood reaches the plot, whether a store can take the crop. */
  readonly notes?: readonly { readonly key: TextKey; readonly params?: TextParams; readonly warn?: boolean }[];
}

export interface WalkerInspector extends InspectorCommon {
  readonly slot: "walker";
  readonly roleKey: TextKey;
  /** Name of the home building, with a link to it. */
  /** `ref` null: a place that is not on this map. */
  readonly home: { readonly nameKey: TextKey; readonly ref: SelectionRef | null } | null;
  /** What the walker carries; `amount` 0 with a null `goodKey` means no goods. */
  readonly load: { readonly goodKey: TextKey | null; readonly amount: number } | null;
  /** Without goods: a line on what the figure visibly has with it; absent for empty hands. */
  readonly carriesKey?: TextKey;
  /** Name of where the walker is going. */
  readonly targetKey: TextKey | null;
}

export interface TileInspector extends InspectorCommon {
  readonly slot: "tile";
  readonly x: number;
  readonly y: number;
  readonly terrainKey: TextKey;
  readonly roadKey: TextKey | null;
  readonly height: number;
  /** Silt on the tile as a percentage of the cap. */
  readonly fertilityPercent: number | null;
  /** Water depth in steps; 0 when dry. */
  readonly waterDepth: number;
  readonly desirability: number | null;
  /** A landmark stands on the tile (the valley's entry): one line on what it is. The title names it. */
  readonly noteKey?: TextKey;
}

export type InspectorData = HouseInspector | BuildingInspector | PlotInspector | WalkerInspector | TileInspector;
export type InspectorSlot = InspectorData["slot"];

export interface UiBridge {
  /** Calendar data of the loaded content; fixed for the life of the mount. */
  readonly calendar: CalendarDef;
  /** Registers the receiver of samples and sends it the current one at once. Returns "stop". */
  subscribe(listener: (sample: UiSample) => void): () => void;
  /** Queues a command for the simulation; applied at once while paused (FR-TIME-02). */
  enqueueCommand(command: Command): void;
  setSpeed(speed: SpeedStep): void;
  setPaused(paused: boolean): void;
  /** Told when a panel failed and shows its fallback (UI-M10). */
  reportPanelError?(panel: string, error: unknown): void;

  // Added for M1-35 and M1-36; optional, so an older bridge still fits.

  /** Picks the tool of a dock card, or with null goes back to the inspect tool. */
  chooseTool?(choice: ToolChoice | null): void;
  /** Takes back the last placement (the undo chip). */
  undoLast?(): void;
  /** Answers the open confirmation. */
  answerConfirm?(accepted: boolean): void;
  /** The steward wants to decline the yearly order: the bridge asks first, and declines when the answer is yes. */
  declineOrder?(): void;
  /** Selects a thing for the inspector, or with null closes it. */
  select?(selection: SelectionRef | null): void;
  /**
   * The inspector's query: what is known now about a selected thing, or null when it no
   * longer exists. Asked again at every sample while the drawer is open.
   */
  inspect?(selection: SelectionRef): InspectorData | null;
  /** A footer action of the inspector. */
  inspectorAction?(selection: SelectionRef, action: InspectorActionId): void;
  /** Tells a store to keep at most so many units of a good, or with null to take all it has room for (FR-STOR-02). */
  setStoreLimit?(selection: SelectionRef, good: string, limit: number | null): void;
  /** Gives every other store of its kind the rules of this one (FR-STOR-03). */
  copyStoreLimits?(selection: SelectionRef): void;
  /** Follows a "show me" link that names a lens. */
  showLens?(lens: string): void;
  /** Moves the view to a tile and rings it for some seconds. */
  lookAt?(x: number, y: number): void;

  // Added for the upright arrangement and for touch (D_touch_upright_phone); optional as above.

  /** Turns the view by a quarter: 1 carries the ground clockwise on the screen, -1 the other way. */
  turnView?(direction: 1 | -1): void;
  /** One zoom step about the middle of the view: 1 nearer, -1 farther. */
  zoomView?(direction: 1 | -1): void;
  /** Sends the standing draft to the town. */
  confirmDraft?(): void;
  /** Throws the standing draft away. */
  discardDraft?(): void;
  /** Turns the building in hand, or its draft on the map, by a quarter clockwise. */
  turnTool?(): void;
  /** Takes the refusal that is shown away before its time: the next touch does. */
  dismissRefusal?(): void;
}
