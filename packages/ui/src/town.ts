// The town that pays its own way (mission 2; D_m2_panels): its purse, its hands, its health and safety, its crown and
// Naveth's order, as the shell samples them. `UiSample.town` carries them; without it (mission 1)
// nothing of this file is drawn. Numbers and text keys only, as everywhere in the bridge.
//
// The sheet that shows them is one, with a page for each (components/Council.tsx). Which page is
// open is interface state and lives here: it opens when the player asks for it, never by itself.

import type { ReserveSample, ReservesSample } from "./works";
import { computed, signal } from "@preact/signals";
import type { TextKey } from "@rc/content";

import type { GoalSample, ReasonLine, ShowMeTarget } from "./bridge";
import type { KeepersSample } from "./keepers";
import type { RequestsSample, TradeSample } from "./trade";
import type { ValleyMapSample } from "./valleyMap";

/** The pages of the sheet, in their order. A page without a sample has no tab. */
export const COUNCIL_PAGES = ["overview", "stores", "treasury", "hands", "care", "crown", "keepers", "trade", "requests", "order"] as const;
export type CouncilPage = (typeof COUNCIL_PAGES)[number];

/** One step of the tax, with what the town would have by it as it stands today. */
export interface TaxStepSample {
  readonly percent: number;
  /** Rings a month from the houses the reckoner reaches; 0 without a working hall. */
  readonly rings: number;
  /** The mood of the town, 0 to 100. */
  readonly mood: number;
  /** Months until a ready house rises; null: no house rises. */
  readonly riseMonths: number | null;
}

/** One step of the wages. */
export interface WageStepSample {
  /** Rings a month for `perHands` hands. */
  readonly rings: number;
  /** Rings a month for all the hands at work today. */
  readonly cost: number;
  /** The mood once a month of it is paid in full. */
  readonly mood: number;
  /** The purse with this month's tax and all the debt it may take is not enough for it. */
  readonly short: boolean;
}

export interface TreasurySample {
  /** What the month would bring and cost if it ended today. `wages` is what can be paid, `unpaid` what the purse cannot. */
  readonly tax: number;
  readonly wages: number;
  readonly unpaid: number;
  /** Rings the hands did not get at the last month's end; 0 when all was paid. */
  readonly lastUnpaid: number;
  /** False where the Council pays the hands: there is then no lever for wages. */
  readonly paysWages: boolean;
  /** Days until the month is settled, today counted. */
  readonly daysToMonthEnd: number;
  readonly taxStep: number;
  readonly taxSteps: readonly TaxStepSample[];
  readonly wageStep: number;
  readonly wageSteps: readonly WageStepSample[];
  /** The number of hands a wage step names its rings for. */
  readonly perHands: number;
  /** What keeps the purse from filling, worst first: no hall, an idle hall, houses the reckoner does not reach, wages owed. */
  readonly faults: readonly ReasonLine[];
  /** The purse stands under the Council's limit and pays a loan back: how much, and what waits until then. Null else. */
  readonly loan: ReasonLine | null;
  /** What of the tax goes to the rest of the valley at the end of the year; null in a town that gives none. */
  readonly share: ReasonLine | null;
  /** Where the nearest rings lie, while the month loses some or the purse is in debt; null when nothing is near. */
  readonly way: ReasonLine | null;
  /** This year's ledger so far: lines that are not zero, income above zero. */
  readonly year: readonly { readonly key: TextKey; readonly amount: number }[];
  readonly yearTotal: number;
  /** What the houses of each step of housing pay, in whole rings, lowest first. */
  readonly byTier: readonly { readonly tierKey: TextKey; readonly houses: number; readonly rings: number }[];
  /** Lived-in houses on the reckoner's cord, and all of them. */
  readonly housesOnCord: number;
  readonly houses: number;
}

export interface SectorSample {
  readonly id: string;
  readonly nameKey: TextKey;
  readonly on: boolean;
  /** Hands its buildings have and need; switched-off buildings need none. */
  readonly have: number;
  readonly need: number;
  /** Hands that would be asked for again if everything in it were switched on. */
  readonly needOff: number;
  readonly buildings: number;
  /** A building of it that lacks hands, or that the steward switched off by itself. */
  readonly showMe?: ShowMeTarget;
}

export interface HandsSample {
  /** True where the steward decides who gets hands first. */
  readonly open: boolean;
  readonly workforce: number;
  readonly employed: number;
  /** Field hands between two seasons. */
  readonly seasonal: number;
  /** People without work, and places nobody fills. */
  readonly idle: number;
  readonly vacant: number;
  readonly manyIdle: boolean;
  readonly manyVacant: boolean;
  /** While many places stand empty: why there are too few hands, how many more people they need, what stands still and what helps. Else empty. */
  readonly helps: readonly ReasonLine[];
  /** Every kind of work in the steward's order; those without buildings are not shown and keep their place. */
  readonly sectors: readonly SectorSample[];
}

/** How a knot stands: tied; tied and failing; loose and holding; loose. */
export type KnotState = "tied" | "slipping" | "tying" | "loose";

export interface KnotSample {
  readonly id: string;
  readonly nameKey: TextKey;
  readonly state: KnotState;
  /** Months in a row counted towards the change, and how many make it. 0 of n where nothing is counted. */
  readonly months: number;
  readonly monthsNeeded: number;
  /** Where the town stands, short enough for a row: "72 %". Absent when the rules do not say. */
  readonly figure?: ReasonLine;
  /** What it asks of the town. */
  readonly ask: ReasonLine;
  /** How far the town is from it now, in words; absent when the rules do not say. */
  readonly now?: ReasonLine;
  /** What to do for it; its link leads to the place that fails. */
  readonly help: ReasonLine;
}

export interface StrandSample {
  readonly id: string;
  readonly nameKey: TextKey;
  readonly tied: number;
  /** Knots a goal of the mission asks for, or null when none asks for this strand. */
  readonly goal: number | null;
  readonly knots: readonly KnotSample[];
}

export interface CrownSample {
  readonly strands: readonly StrandSample[];
  /** The knot to look at first, by id; null when all are tied. */
  readonly next: string | null;
}

/** One kind of ware that fills the order. */
export interface OrderWareSample {
  readonly good: string;
  readonly nameKey: TextKey;
  readonly picture: string | null;
  /** Rings paid for one, fractions allowed. */
  readonly rings: number;
  /** Units ready in the yards, and those of them the first button sends. */
  readonly ready: number;
  readonly spare: number;
}

export type OrderShare = "all" | "half" | "none";

export interface OrderSample {
  /** Units asked for; and of them taken on, null while Naveth waits for the answer. */
  readonly asked: number;
  readonly taken: number | null;
  readonly sent: number;
  readonly monthKey: TextKey;
  /** Days left, today counted. */
  readonly daysLeft: number;
  readonly wares: readonly OrderWareSample[];
  /** The answers with their size and the rings they bring at the least, with the cheapest ware. */
  readonly offers: readonly { readonly share: OrderShare; readonly units: number; readonly rings: number }[];
  /** What "send" would send and bring: what the homes and a deed of the Council do not wait for. */
  readonly sendUnits: number;
  readonly sendRings: number;
  /** Everything that lies ready, and what it would bring; and why the first button leaves some of it, or null. */
  readonly allUnits: number;
  readonly allRings: number;
  readonly kept: ReasonLine | null;
  /** Why nothing can be sent now, or null. */
  readonly blocked: ReasonLine | null;
}

/** Families who are announced to come together. */
export interface WaveSample {
  readonly families: number;
  readonly days: number;
  /** Families for whom there is a place now. */
  readonly places: number;
}

/** One part of the health of the town: points it brings, of the most it can bring. */
export interface HealthPartSample {
  readonly id: string;
  readonly nameKey: TextKey;
  readonly points: number;
  readonly most: number;
}

/** How far one kind of care reaches: the watch, the menders, the healers. */
export interface CoverSample {
  readonly id: string;
  readonly nameKey: TextKey;
  /** Buildings (for the healers: homes) that need the care, and those of them nothing threatens yet: seen to in the time one visit lasts, or too new to need it. The words of the row say both (breaker D-10 of mission 2). */
  readonly cared: number;
  readonly all: number;
  /** What is wrong with it, with a link to the place that needs it most; null when all are looked after. */
  readonly gap: ReasonLine | null;
}

/** What a year brought: rows in one order for both years. */
export interface CareYearRow {
  readonly id: string;
  readonly nameKey: TextKey;
  readonly now: number;
  readonly last: number;
}

/** The health and the safety of the town (D_m2_risks). */
export interface CareSample {
  readonly score: number;
  /** Below the line at which houses may fall ill. */
  readonly low: boolean;
  readonly parts: readonly HealthPartSample[];
  /** How the health stands, in words; and what would raise it most, or null. */
  readonly state: ReasonLine;
  readonly help: ReasonLine | null;
  readonly sick: number;
  /** Buildings with worn walls. */
  readonly worn: number;
  /** While the mood is so low that families leave or soon will. */
  readonly unhappy: { readonly state: ReasonLine; readonly help: ReasonLine } | null;
  readonly cover: readonly CoverSample[];
  readonly years: readonly CareYearRow[];
}

/** Whether the food lasts until the next harvest: the first thing the stores' page says. */
export interface FoodOutlookSample {
  /** `close`: it ends less than a month after the harvest begins. */
  readonly state: "nobody" | "harvest" | "lasts" | "close" | "short";
  readonly line: ReasonLine;
  /** Tenths of a month: the food in the stores, counted as the knot "A year in store" counts it; and all food, with what stalls and houses hold. */
  readonly storesTenths: number;
  readonly allTenths: number;
  /** Tenths of a month until the harvest begins, 0 during it; null without fields in this mission. */
  readonly harvestTenths: number | null;
  /** How many people the fields will feed; null while nobody lives here. */
  readonly fields: ReasonLine | null;
  readonly fieldsShort: boolean;
}

/** One good on the stores' page. */
export interface GoodRowSample {
  readonly good: string;
  readonly nameKey: TextKey;
  readonly picture: string | null;
  readonly stored: number;
  /** Units the stores would still take of it; null while no store that keeps it stands. */
  readonly room: number | null;
  /** Where it goes: more or less than a month (for a harvest: a year) takes. Null while nothing moves. */
  readonly trend: "up" | "even" | "down" | null;
  /** True for what the fields give once a year: `made` is then the last harvest. */
  readonly harvest: boolean;
  /** Units of the last month that is over. */
  readonly made: number;
  readonly used: number;
  readonly usedBy: "homes" | "workshops";
  readonly sold: number;
  /** Burnt, or cleared away with a building. */
  readonly lost: number;
  /** For how long it lasts, in tenths of a month; null while nobody uses it. */
  readonly monthsTenths: number | null;
  readonly overYear: boolean;
  /** Homes that need it and have none. */
  readonly waiting: number;
  /** The one thing that is wrong with it, or null. */
  readonly gap: ReasonLine | null;
}

export interface StoresSample {
  readonly food: FoodOutlookSample;
  /** Every good this mission can have, in the order of the content. */
  readonly goods: readonly GoodRowSample[];
  /** Null in a town whose stores keep none. */
  readonly reserves: ReservesSample | null;
  /** Silt goes to the fields before the workshops; null in a town whose fields take none. */
  readonly fieldsFirst: boolean | null;
}

/** A matter that wants the steward now, with the page that goes further. */
export interface AdviceSample {
  readonly id: string;
  readonly page: CouncilPage;
  /** The sheet opens at this page when its key is pressed. */
  readonly opens: boolean;
  readonly line: ReasonLine;
}

/** What holds a goal back; `goal` is its id among the goals (`GoalSample.id`). */
export interface GoalHoldSample {
  readonly goal: GoalSample["id"];
  readonly line: ReasonLine;
}

/** A part of the mood: the points it brings (above 0) or lacks (below 0). */
export interface MoodReasonSample {
  readonly id: string;
  readonly nameKey: TextKey;
  readonly points: number;
  readonly page: CouncilPage;
}

/** Now, and a year ago; null where there is nothing to say yet. */
export interface TownYearRow {
  readonly id: string;
  readonly nameKey: TextKey;
  readonly now: number | null;
  readonly last: number | null;
}

/** The first page: the whole town at a glance. The goals themselves come with the bridge's own sample. */
/** People who are born and grow old in the town (D_families_and_ages), or the offer that they may be. */
export type FamiliesSample =
  /** The player may say yes. `won`: the town was won; else it is only old enough. */
  | { readonly stage: "open"; readonly won: boolean }
  | {
    readonly stage: "on"; readonly children: number; readonly grown: number; readonly old: number;
    /** Grown people who look for a home of their own. */
    readonly seekers: number;
    /** The one with a name: the names to choose from, or the name; null while there is nobody to tell of. */
    readonly first: { readonly nameKey: TextKey | null; readonly offered: readonly TextKey[] } | null;
    /** What the year that ended last brought; null while the town has raised its own for less than one. */
    readonly lastYear: Readonly<Record<FamilyCountId, number>> | null;
  };
/** The counts of a year, in the order of the year's card. */
export const FAMILY_COUNT_IDS = ["born", "grown", "settled", "gone", "farewells"] as const;
export type FamilyCountId = (typeof FAMILY_COUNT_IDS)[number];

export interface TownOverviewSample {
  /** The most urgent first; empty when nothing presses. */
  readonly advice: readonly AdviceSample[];
  readonly holds: readonly GoalHoldSample[];
  readonly residents: number;
  readonly tiers: readonly { readonly tierKey: TextKey; readonly homes: number; readonly residents: number }[];
  /** People who came and who left in the last month that is over; null in the first one. */
  readonly lastMonth: { readonly came: number; readonly left: number } | null;
  /** Null while the town does not raise its own and may not yet. */
  readonly families: FamiliesSample | null;
  /** Its two strongest reasons; what pulls it down stands first. */
  readonly mood: { readonly value: number; readonly reasons: readonly MoodReasonSample[] };
  /** Null in a town younger than a year. */
  readonly years: readonly TownYearRow[] | null;
}

export interface TownSample {
  readonly overview: TownOverviewSample;
  readonly stores: StoresSample;
  readonly treasury: TreasurySample | null;
  readonly hands: HandsSample;
  /** Null in a mission without wear and sickness. */
  readonly care: CareSample | null;
  /** Null in a mission without knots. */
  readonly crown: CrownSample | null;
  /** Null in a mission without Keepers. */
  readonly keepers: KeepersSample | null;
  /** Null in a mission without partner towns. */
  readonly trade: TradeSample | null;
  /** Null in a town that is never asked for anything. */
  readonly requests: RequestsSample | null;
  /** The towns of the Valley Map; null without partner towns. It is no page of the sheet. */
  readonly map: ValleyMapSample | null;
  /** Null while none is open. */
  readonly order: OrderSample | null;
  readonly wave: WaveSample | null;
}

/** What a building that makes goods holds of one of them. */
export interface GoodRoomSample {
  readonly goodKey: TextKey;
  readonly picture: string | null;
  readonly units: number;
  readonly room: number;
}

/** A workshop or a camp at work, for the inspector. */
export interface MakingSample {
  /** Empty where the ground itself gives the good. */
  readonly inputs: readonly GoodRoomSample[];
  readonly output: GoodRoomSample;
  /** How far the batch in work is, 0 to 100. */
  readonly percent: number;
  /** Units a batch gives, and working days it takes with a full crew. */
  readonly batch: number;
  readonly days: number;
  /** For a grove, which gives once a year and only once it has grown: the month and the year of the next picking with fruit. */
  readonly picking?: { readonly bears: boolean; readonly monthKey: TextKey; readonly year: number };
}

/** What a store or a stall holds against what it can hold, for the inspector. */
export interface StoreSample {
  readonly goods: readonly { readonly goodKey: TextKey; readonly picture: string | null; readonly units: number }[];
  readonly units: number;
  readonly room: number;
  /** What the steward told it to keep of each good; absent for a store that is told nothing here (PRD FR-STOR-02, 03). */
  readonly limits?: StoreLimitsSample;
  /** Where the steward may keep a part of its food back. */
  readonly reserve?: ReserveSample;
}

/** What a store does with a good: `limit` is the most units it keeps, null for no limit; `other` is a rule the panel shows and does not set. */
export interface StoreLimitRow {
  readonly good: string;
  readonly goodKey: TextKey;
  readonly picture: string | null;
  readonly units: number;
  readonly limit: number | null;
  readonly other: "refuse" | "empty" | null;
}

export interface StoreLimitsSample {
  /** Every good of this mission the store can hold, and whatever else lies in it. */
  readonly rows: readonly StoreLimitRow[];
  /** The limits a press can set, the lowest first. */
  readonly choices: readonly number[];
  /** Other stores of its kind that stand in the town, and how many of them have other rules than this one. */
  readonly others: number;
  readonly differing: number;
}

/** The switch of a building where people work. `off`: by itself, with its whole kind of work, or not at all. */
export interface SwitchSample {
  readonly off: "building" | "sector" | null;
}

export const town = signal<TownSample | null>(null);
/** The page of the sheet that is open, or null. */
export const councilPage = signal<CouncilPage | null>(null);
/** The knot whose words are open on the crown's page; null: the one the sample names. */
export const openKnot = signal<string | null>(null);

const hasPage = (sample: TownSample, page: CouncilPage): boolean =>
  page === "overview" || page === "stores" || page === "hands" || sample[page] !== null;

/** The pages the town has now. */
export const councilTabs = computed<readonly CouncilPage[]>(() => {
  const sample = town.value;
  return sample === null ? [] : COUNCIL_PAGES.filter((page) => hasPage(sample, page));
});

/**
 * The page the sheet opens at when no sign asked for one of them (PRD FR-COUN-01): that of the
 * most urgent matter which may not wait, else the overview of the town. Null in a town without a sheet.
 */
export const councilFirst = computed<CouncilPage | null>(() => {
  const sample = town.value;
  if (sample === null) return null;
  return sample.overview.advice.find((advice) => advice.opens && councilTabs.value.includes(advice.page))?.page ?? "overview";
});

/** The page that is drawn: the open one while the town has it. */
export const councilShown = computed<CouncilPage | null>(() => {
  const page = councilPage.value;
  return page !== null && councilTabs.value.includes(page) ? page : null;
});

/** Escape and the right click. False when the sheet was not open. */
export function closeCouncilLayer(): boolean {
  const open = councilShown.value !== null;
  councilPage.value = null;
  return open;
}

/**
 * The whole order of the nine kinds of work after one of them went before the one that is shown
 * above it. Kinds without buildings are not shown; they keep their places among the others.
 * Null when it already stands first.
 */
export function orderWithRaised(sectors: readonly SectorSample[], id: string): string[] | null {
  const shown = sectors.filter((sector) => sector.buildings > 0).map((sector) => sector.id);
  const above = shown[shown.indexOf(id) - 1];
  if (!shown.includes(id) || above === undefined) return null;
  const rest = sectors.map((sector) => sector.id).filter((other) => other !== id);
  rest.splice(rest.indexOf(above), 0, id);
  return rest;
}
