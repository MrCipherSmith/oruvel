// Guidance, joined: the Herald with its watch over the town, the guide with its steps, the Council's letter, the name of the valley's entry under the pointer, and the
// inspector's answer about a house. This is the shell's side of `GuidanceBridge` of the
// interface. And the herald's letter to a town that is about to be lost (D_town_lost), which
// stops the clock as the Council's letter does. And the Council's question of the year
// (D_council_question), whose letter stops it too while it is read, and the shop of a visiting
// caravan (D_visiting_caravan), under which it stands as well, as it does while guests from a far land are asked (D_far_guests). It reads the simulation view and the events of the loop, and gives the
// simulation no order: all it can do to the game is move the camera and select a building.
//
// What it keeps between sessions (`saved`, in the save's interface section, never hashed;
// FR-SAVE-14, FR-UI-15): the Herald's log and its warnings, whether the guide was put away,
// the three "first time" flags of the watch, and what the word about the speeds remembers.

import { loadMessages, type ContentDb, type MessageShows, type MissionSpec, type TextKey } from "@rc/content";
import type { JsonObject } from "@rc/save";
import { quoteDeal, type SimEvent, type SimView } from "@rc/sim-core";
import type { GuidanceBridge, GuidanceSample, GuideSample, HouseNeedsSample, LetterGoal, LetterSample, PlaceLabelSample, SelectionRef, ReasonLine, SignLabelSample, SignNote, TextParams, TownLackLine, TownLetterSample } from "@rc/ui";

import { WANT_LACKS, whatIsMissing, type Missing, type MissingId } from "../lost/missing";
import { createHerald, type GameDay, type HeraldMessage, type HeraldSnapshot } from "../herald/herald";
import { ENTRY_REACH_TILES } from "../tools/tunables";
import { HERALD_TUNABLES, type HeraldTunables, type WatchTunables } from "../herald/tunables";
import { createHomeLines, type HomeMemory } from "../herald/homeLines";
import { spokenTopics } from "../herald/spoken";
import { createTownWatch, type WatchMemory } from "../herald/watch";
import type { TownNote } from "../campaign";
import { createFloodOutlook } from "./floodOutlook";
import { guestsSample } from "./guests";
import { createDoneFold, missionGuide, postAsked, type GuideFacts } from "./guide";
import { houseNeedsModel } from "./houseNeeds";
import { questionSample } from "./question";
import { signNotes } from "./signWords";
import { carriersWaterLots, createGroundwater, harvestMonthKey, span, townFacts, waterReach, type TownFacts } from "./townFacts";
import { highestTier } from "../loop/goodChain";
import { tierHold } from "../loop/tierHold";
import { livedHomes } from "../loop/townStores";
import { isFreeStep, nearestRings, wareToEarn, type Earning } from "./earnings";
import { hallWithoutHands } from "./idleHall";
import { OTHER_BANK_FROM_PEOPLE, otherBank, type OtherBank } from "./otherBank";
import { shrineStep } from "./shrineStep";
import { thriftSteps } from "./thriftSteps";
import { tradeSteps, wordStep } from "./tradeSteps";
import { worksSteps } from "./worksSteps";
import { HALL_FROM_PEOPLE, fieldFacts, sownTooLate, type FieldFacts } from "./townSteps";
import { visitorsSample, type KitPicture } from "./visitors";
import { createWaiting, stepWaitsForRings, type WaitingMemory } from "./waiting";

/** The good a line from home may praise. */
const BASKETS = "baskets";
/** Samples of guidance sent to the interface per second: cards and steps are not fast numbers. */
const SAMPLE_HZ = 4;
/** Real milliseconds for which the town's counts are reused: the guide's steps change with a placement, not with a frame. */
const FACTS_MS = 500;
/**
 * The share of the view's width and height at its edges that does not count as "on screen"
 * for the flood plain: the top bar and the dock cover about that much.
 */
const PLAIN_SCREEN_MARGIN = 0.12;
/** Real milliseconds between two counts of the lasting states behind the Herald's lines. */
const RECOUNT_MS = 500;

/** voice: the lasting states (the start of their topics) that the watch tells as warnings. */
const TROUBLES: readonly string[] = ["houseDry", "houseFalling", "harvestStuck", "stallCut", "noRoad", "fire."];

/** The guide's step that each lack of the town belongs to. */
const LACK_STEP: Readonly<Partial<Record<MissingId, string>>> = { stall: "store", store: "store", crop: "store", reach: "store", food: "plot", well: "well", lots: "lots" };

type Stop = () => void;

export interface GuidanceOptions {
  readonly view: SimView;
  readonly content: ContentDb;
  readonly mission: MissionSpec | null;
  readonly loop: {
    onEvents(listener: (events: readonly SimEvent[], tick: number) => void): Stop;
    onFrame(listener: (info: { readonly nowMs: number }) => void): Stop;
  };
  readonly clock: { now(): number };
  /**
   * The game's time. The clock stands while the Council's letter is open, at the start of a
   * mission and when the letter is opened again, and goes on when it is closed, if it ran
   * before (the speed is the loop's own and is not touched). Without it the letter stops nothing.
   */
  readonly time?: { readonly paused: boolean; readonly speed?: number; setPaused(paused: boolean): void };
  /** The caps of the keys for the faster speeds, slower first: the word about waiting names them. Without them it is not said. */
  readonly speedKeys?: readonly [string, string];
  /** The tile in the middle of the view (fractions allowed). With `whereOnScreen` it lets the guide say where the plain lies. */
  viewCentre?(): { readonly x: number; readonly y: number };
  /** Where a tile is drawn, as shares of the view's width and height: 0..1 is on screen. */
  whereOnScreen?(x: number, y: number): { readonly x: number; readonly y: number };
  /** Where the signs over a building are on the screen, or null when none is drawn. */
  signPlace?(building: number): Pick<SignLabelSample, "x" | "y" | "top" | "half"> | null;
  /** The picture of a good from the game's kit, or null: for a question about it. */
  goodPicture?(goodId: string): string | null;
  /** The kit's pictures for the caravan's shop: the drover, what is sold and what is bought. */
  readonly caravanPicture?: KitPicture;
  /** True for a city that came from a save: its letter was read. */
  readonly continued: boolean;
  /** How the player's finished town was that sends its caravan here (campaign.ts), or null: it changes a sentence of the Herald's. A town keeps the first it was given. */
  readonly homeNote?: TownNote | null;
  /** What `saved()` returned when the city was last saved, or anything else. */
  readonly saved?: unknown;
  /**
   * True where the window is too low for the guide's line (the shell decides): the guide then
   * starts put away, as its small button, each time a city is opened, whatever the save says.
   * The player calls it back and puts it away as everywhere. What the save keeps is the
   * player's own last choice, not this start: the same city opened in a full window shows
   * the guide as it was left.
   */
  readonly guideStartsFolded?: boolean;
  /** Moves the middle of the view to a tile. */
  moveView(x: number, y: number): void;
  select(selection: SelectionRef | null): void;
  /**
   * voice: told of the events of a step with the messages the watch made of them, each frame
   * of what the watch's look told (often nothing), and when the letter is opened or closed.
   * The listener gives nothing back.
   */
  heard?(events: readonly SimEvent[], messages: readonly HeraldMessage[]): void;
  looked?(messages: readonly HeraldMessage[]): void;
  onLetter?(open: boolean): void;
  /** How the player wants a subject of the Herald's messages (data/messages.json); without it, as the data says. */
  subjectShows?(subject: string): MessageShows;
  readonly heraldTunables?: Partial<HeraldTunables>;
  readonly watchTunables?: Partial<WatchTunables>;
}

/** A townsperson under the pointer: a resident of a house and what they are out for. */
export interface PointedResident {
  readonly house: number;
  readonly child: boolean;
  /** The end of a text key: "street.doing.<doing>". */
  readonly doing: string;
}

export interface PointedAt {
  readonly x: number;
  readonly y: number;
  readonly tile: { readonly x: number; readonly y: number } | null;
  readonly resident?: PointedResident | null;
}

export interface Guidance extends GuidanceBridge {
  /** Where the pointer is over the map and what is under it, or null when it left the map. */
  pointerAt(point: PointedAt | null): void;
  /** The building whose sign is pointed at, and whether a finger asked and the label stays; null for none. */
  signAt(pointed: { readonly building: number; readonly pinned: boolean } | null): void;
  /** The player pressed on the map: a letter that is still open gets out of the way. */
  mapPressed(): void;
  /** The player moved the view (dragged it or held a key): the hint on how to do that has done its work. */
  viewMoved(): void;
  /** voice: a line came on the strip; its words go into the Herald's log, and what it tells is no card beside them. */
  said(voiceLine: string, textKey: TextKey): void;
  /** voice: true while nothing in the town asks for help: no warning card, and no lasting trouble behind one that was put away. */
  calm(): boolean;
  /** The player changed how a subject of the messages comes. */
  subjectsChanged(): void;
  /** What to keep in the save: plain data. */
  saved(): JsonObject;
  sample(): GuidanceSample;
  dispose(): void;
}

const goalsOf = (content: ContentDb, mission: MissionSpec): LetterGoal[] =>
  mission.goals.flatMap((goal): LetterGoal[] => {
    if (goal.kind === "population") return [{ labelKey: "goal.population.label", target: goal.atLeast }];
    if (goal.kind === "stock") {
      const good = content.goods[goal.good];
      return [good === undefined ? { labelKey: "goal.foodStock.label", target: goal.atLeast } : { labelKey: "goal.stock.label", labelParams: { good: { key: good.nameKey } }, target: goal.atLeast }];
    }
    if (goal.kind === "funds") return [{ labelKey: "goal.funds.label", target: goal.atLeast }];
    if (goal.kind === "housing_tier") return [{ labelKey: "goal.housingTier.label", labelParams: { tier: { key: content.housing.tiers[goal.tier]?.nameKey ?? "" } }, target: goal.residents }];
    if (goal.kind === "strand") return [{ labelKey: "goal.strand.label", labelParams: { strand: { key: content.strands?.strands[goal.strand]?.nameKey ?? "" } }, target: goal.atLeast }];
    if (goal.kind === "knot") return [{ labelKey: "goal.knot.label", labelParams: { knot: { key: content.strands?.knots[goal.knot]?.nameKey ?? "" } }, target: 1 }];
    if (goal.kind === "monument") return [{ labelKey: "goal.monument.label", labelParams: { building: { key: content.buildings[goal.building]?.nameKey ?? "" } }, target: 1 }];
    return [{ labelKey: "goal.promisesKept.label", target: goal.atLeast }];
  });

/** The letter's text is the mission's own key with ".letter" in place of ".briefing"; its numbers are the mission's goals. */
function letterOf(content: ContentDb, mission: MissionSpec, open: boolean): LetterSample {
  const population = mission.goals.find((goal) => goal.kind === "population");
  const stock = mission.goals.find((goal) => goal.kind === "stock");
  const bodyParams: TextParams = {
    residents: population?.kind === "population" ? population.atLeast : 0,
    stock: stock?.kind === "stock" ? stock.atLeast : 0,
  };
  const bodyKey: TextKey = mission.briefingKey.endsWith(".briefing") ? `${mission.briefingKey.slice(0, -".briefing".length)}.letter` : mission.briefingKey;
  return { open, titleKey: mission.titleKey, townKey: mission.townKey, bodyKey, bodyParams, goals: goalsOf(content, mission) };
}

export function createGuidance(options: GuidanceOptions): Guidance {
  const { view, content, mission, clock } = options;
  const kinds = loadMessages();
  const herald = createHerald(options.heraldTunables, {
    subjectOf: (topic) => kinds.subjectOf(topic).id,
    shows: (id) => options.subjectShows?.(id) ?? kinds.subjects.find((found) => found.id === id)?.shows ?? "card",
  });
  // The line from home that comes with each visit of a caravan from the player's other town (D_naveth_caravan).
  const homeLines = createHomeLines(view.seed, (typeof options.saved === "object" && options.saved !== null ? (options.saved as Record<string, unknown>) : {})["home"], options.homeNote ?? null);
  const basket = content.goods.findIndex((good) => good.id === BASKETS);
  /** The order names no good; the book does, and in mission 2 nobody else buys any. The month may have closed with the sending. */
  const basketsSold = (): boolean => view.goodsBook().some((row) => row.good === basket && row.sold + row.soldNow > 0);
  const watch = createTownWatch({ view, content, homeLine: (from) => homeLines.next(from), ...(options.watchTunables === undefined ? {} : { tunables: options.watchTunables }) });
  const wellReach = waterReach(content);
  const wellCouldReach = createGroundwater(view, wellReach);
  const lotReach = content.buildings.find((kind) => kind.role === "house")?.roadDistance ?? 0;
  const harvestMonth = harvestMonthKey(content);
  const plotReach = content.buildings.find((kind) => kind.plot !== null)?.roadDistance ?? 0;
  const floodOutlook = createFloodOutlook(view);
  /** A town that pays its own way has more steps (townSteps.ts); a mission has a guide either way. */
  const ownWay = content.town !== null;
  const hasGuide = mission !== null && (mission.order === 1 || ownWay);
  const goalPeople = mission?.goals.reduce((most, goal) => (goal.kind === "population" ? Math.max(most, goal.atLeast) : most), 0) ?? 0;
  const calendar = content.calendar;
  const daysPerYear = calendar.daysPerMonth * calendar.months.length;

  const saved = (typeof options.saved === "object" && options.saved !== null ? options.saved : {}) as Record<string, unknown>;
  let guideDismissed = saved["guideDismissed"] === true;
  /** Put away by the low window, until the player says otherwise. */
  let guideFolded = options.guideStartsFolded === true;
  const doneFold = createDoneFold();
  let viewWasMoved = saved["viewMoved"] === true;
  /** Tiles of the flood plain, as x and y; the ground does not change in a mission. */
  let plain: Int32Array | null = null;
  /**
   * Where the nearest tile of the flood plain lies from what the view shows: on screen, or
   * off it to one of eight sides (the side of the screen, whatever way the view is turned).
   */
  const whereIsPlain = (): TextKey | undefined => {
    if (options.viewCentre === undefined || options.whereOnScreen === undefined) return undefined;
    if (plain === null) {
      const { width, height, layers } = view.grid;
      const kind = content.terrain.findIndex((terrain) => terrain.id === "floodplain");
      const found: number[] = [];
      for (let t = 0; t < width * height; t++) if (layers.terrain[t] === kind) found.push(t % width, Math.floor(t / width));
      plain = Int32Array.from(found);
    }
    if (plain.length === 0) return undefined;
    const centre = options.viewCentre();
    let best = 0;
    let bestDistance = Number.POSITIVE_INFINITY;
    for (let i = 0; i < plain.length; i += 2) {
      const dx = (plain[i] ?? 0) - centre.x;
      const dy = (plain[i + 1] ?? 0) - centre.y;
      if (dx * dx + dy * dy < bestDistance) {
        bestDistance = dx * dx + dy * dy;
        best = i;
      }
    }
    const at = options.whereOnScreen(plain[best] ?? 0, plain[best + 1] ?? 0);
    const across = at.x < PLAIN_SCREEN_MARGIN ? "left" : at.x > 1 - PLAIN_SCREEN_MARGIN ? "right" : "";
    const along = at.y < PLAIN_SCREEN_MARGIN ? "up" : at.y > 1 - PLAIN_SCREEN_MARGIN ? "down" : "";
    const side = along === "" ? across : across === "" ? along : `${along}${across === "left" ? "Left" : "Right"}`;
    return `guide.where.${side === "" ? "here" : side}`;
  };
  let letterOpen = false;
  /** The herald's letter about the town, while it is open. */
  let townStage: TownLetterSample["stage"] | null = null;
  /** The letter with the Council's question lies open. It never opens by itself, and a loaded town starts with it closed. */
  let questionOpen = false;
  /** The caravan's shop lies open: only while they stand in the town, and never by itself. */
  let shopOpen = false;
  /** The window of the guests from a far land, by the same rule. */
  let guestsOpen = false;
  /** True when a letter stopped a running clock: closing it starts the clock again. */
  let letterStoppedTime = false;
  const stopTime = (): void => {
    letterStoppedTime ||= options.time?.paused === false;
    if (letterStoppedTime) options.time?.setPaused(true);
  };
  /** Called when a letter goes: the clock runs on once no other letter lies open. */
  const letTimeRun = (): void => {
    if (letterOpen || questionOpen || shopOpen || guestsOpen || townStage !== null) return;
    if (letterStoppedTime) options.time?.setPaused(false);
    letterStoppedTime = false;
  };
  const openLetter = (open: boolean): void => {
    if (open === letterOpen) return;
    letterOpen = open;
    options.onLetter?.(open); // voice
    if (open) stopTime();
    else letTimeRun();
  };
  openLetter(mission !== null && !options.continued);
  const openQuestion = (open: boolean): void => {
    if (open === questionOpen || (open && view.mission.question()?.taken !== false)) return;
    questionOpen = open;
    if (open) stopTime();
    else letTimeRun();
  };
  const openShop = (open: boolean): void => {
    if (open === shopOpen || (open && view.mission.visitors()?.stage !== "standing")) return;
    shopOpen = open;
    if (open) {
      stopTime();
      // One sheet at a time.
      openLetter(false);
      openQuestion(false);
    } else letTimeRun();
  };
  const openGuests = (open: boolean): void => {
    if (open === guestsOpen || (open && view.mission.guests()?.stage !== "standing")) return;
    guestsOpen = open;
    if (open) {
      stopTime();
      openLetter(false);
      openQuestion(false);
    } else letTimeRun();
  };
  const lacks = (): Missing[] => whatIsMissing({ view, content, wellCouldReach, wellReach });
  const townLetter = (): TownLetterSample | null => {
    if (townStage === null) return null;
    const missing = lacks().map((lack): TownLackLine => ({ id: lack.id, textKey: lack.textKey, ...(lack.params === undefined ? {} : { textParams: lack.params }), hasPlace: lack.place !== undefined }));
    const people = (count: number): TextParams[string] => ({ key: "ui.status.residents", count });
    return {
      stage: townStage, titleKey: `town.letter.${townStage}.title`, bodyKey: `town.letter.${townStage}.body`,
      bodyParams: { people: people(view.city().population), ...(townStage === "few" ? { few: people(content.trouble.fewResidents), months: span("months", view.trouble.fewMonthsLeft) } : {}) },
      lacks: missing.length > 0 ? missing : [{ id: "none", textKey: "town.missing.none", hasPlace: false }],
    };
  };
  /** Takes the letter about the town away. `run` false: the clock keeps standing, so that the player can build. */
  const closeTownLetter = (run: boolean): void => {
    if (townStage === null) return;
    townStage = null;
    if (!run) letterStoppedTime = false;
    else letTimeRun();
  };
  herald.restore(saved["herald"], clock.now());
  watch.remember(saved["watch"]);
  const stood = watch.prime();
  // The lines of a saved log say how things stand now, not how they stood then.
  herald.recount(watch.standing(), clock.now());

  let listener: ((sample: GuidanceSample) => void) | null = null;
  let dirty = true;
  let lastSampleMs = Number.NEGATIVE_INFINITY;
  let lastRecountMs = clock.now();
  let facts: TownFacts | null = null;
  let factsAtMs = Number.NEGATIVE_INFINITY;
  let label: PlaceLabelSample | null = null;
  let pointedSign: { readonly building: number; readonly pinned: boolean } | null = null;
  const waiting = createWaiting(saved["waiting"]);

  const day = (): GameDay => {
    const days = Math.floor(view.tick / calendar.ticksPerDay);
    const dayOfYear = days % daysPerYear;
    return {
      year: Math.floor(days / daysPerYear) + 1,
      monthKey: calendar.months[Math.floor(dayOfYear / calendar.daysPerMonth)]?.nameKey ?? "",
      day: (dayOfYear % calendar.daysPerMonth) + 1,
    };
  };
  // What stands and has no line in the saved log (an older save, a town without a log) is open all the same, with this day's date.
  for (const message of stood) herald.keep(message, day());
  const town = (nowMs: number): TownFacts => {
    if (facts === null || nowMs - factsAtMs >= FACTS_MS) {
      facts = townFacts(view, content, wellCouldReach);
      factsAtMs = nowMs;
    }
    return facts;
  };
  const foundersWaiting = (): number => {
    const { due, founders } = view.arrivals();
    return founders ? due : 0;
  };
  /** Plots on ground every flood covers; counted with the town's facts, not more often. */
  let sure = 0;
  let sureAtMs = Number.NEGATIVE_INFINITY;
  const surePlots = (nowMs: number): number => {
    if (nowMs - sureAtMs < FACTS_MS) return sure;
    sureAtMs = nowMs;
    sure = 0;
    const buildings = view.buildings;
    for (let slot = 0; slot < buildings.slots; slot++) {
      if (buildings.alive[slot] !== 1 || content.buildings[buildings.kind[slot] ?? -1]?.plot == null) continue;
      if (floodOutlook.chance({ x: buildings.x[slot] ?? 0, y: buildings.y[slot] ?? 0, w: buildings.w[slot] ?? 1, h: buildings.h[slot] ?? 1 }).sure) sure += 1;
    }
    return sure;
  };
  /** Whether some road lies where a well could serve a house beside it; counted with the town's facts. */
  let byPlain = true;
  let byPlainAtMs = Number.NEGATIVE_INFINITY;
  const roadByPlain = (nowMs: number): boolean => {
    if (nowMs - byPlainAtMs < FACTS_MS) return byPlain;
    byPlainAtMs = nowMs;
    const { width, height, layers } = view.grid;
    byPlain = false;
    for (let t = 0; t < width * height && !byPlain; t++) byPlain = (layers.road[t] ?? 0) !== 0 && wellCouldReach(t % width, Math.floor(t / width), 1, 1);
    return byPlain;
  };
  /** The word about the other bank, asked for while fields are missing: anew when something was built or cleared, or when another number is missing. */
  let bank: { readonly more: number; readonly found: OtherBank | null } | null = null;
  const bankFor = ({ have, need }: FieldFacts): OtherBank | null => {
    const more = need - have;
    if (more <= 0 || view.city().population < OTHER_BANK_FROM_PEOPLE) return null;
    if (bank?.more !== more) bank = { more, found: otherBank(view, content, mission, floodOutlook, more) };
    return bank.found;
  };
  /** What presses while a month of famine or thirst is counted: hunger first. */
  const pressing = (): { lack?: { step: string; key: TextKey; params?: TextParams } } => {
    const { famineMonths, thirstMonths } = view.trouble;
    if (famineMonths === 0 && thirstMonths === 0) return {};
    const wanted = [...(famineMonths > 0 ? WANT_LACKS.famine : []), ...(thirstMonths > 0 ? WANT_LACKS.thirst : [])];
    const lack = lacks().find((line) => wanted.includes(line.id));
    const step = lack === undefined ? undefined : LACK_STEP[lack.id];
    return lack === undefined || step === undefined ? {} : { lack: { step, key: lack.textKey, ...(lack.params === undefined ? {} : { params: lack.params }) } };
  };
  /** What the guide says of the first rings, and of the houses the goals ask for; counted with the town's facts, not more often. */
  let rings: { readonly earning: Earning | null; readonly deedWaits: boolean; readonly funds: number; readonly homesHold: ReasonLine | null; readonly first: NonNullable<NonNullable<GuideFacts["own"]>["first"]> | null } | null = null;
  let ringsAtMs = Number.NEGATIVE_INFINITY;
  const ringsFacts = (nowMs: number): NonNullable<typeof rings> => {
    if (rings === null || nowMs - ringsAtMs >= FACTS_MS) {
      ringsAtMs = nowMs;
      const goal = view.goals().find((one) => one.kind === "housing_tier" && !one.met);
      const earning = nearestRings(view, content);
      const { openJobs, workforce } = view.labour();
      const { vacancy } = view.city();
      const lot = content.buildings.find((kind) => kind.role === "house");
      const lots = lot !== undefined && view.spendable(lot.id) >= lot.cost;
      const lineOf = (way: Earning) => ({ lineKey: way.key, lineParams: way.params, category: way.category ?? ("homes" as const), ...(way.page === undefined ? {} : { page: way.page }) });
      rings = {
        earning, funds: view.funds,
        first: earning !== null && isFreeStep(earning) ? { free: true, line: lineOf(earning) }
          // Half as many empty places as there are hands: another workshop would stand still. More people help, where the purse can pay a lot.
          : openJobs * 2 > workforce && vacancy > 0 ? { free: false, line: { lineKey: "guide.step.hands.coming", lineParams: { open: openJobs, hands: workforce }, category: "homes" } }
            : openJobs * 2 > workforce && lots ? { free: false, line: { lineKey: "guide.step.hands", lineParams: { open: openJobs, hands: workforce }, category: "homes" } }
              : view.funds < 0 && earning !== null ? { free: false, line: lineOf(earning) } : null,
        deedWaits: view.city().population < HALL_FROM_PEOPLE && view.mission.councilSteps().some((step) => step.open && step.condition === "stock" && step.good === wareToEarn(view, content)),
        homesHold: goal === undefined ? null : tierHold(view, content, goal.tier, livedHomes(view, content), highestTier(content, mission)),
      };
    }
    return rings;
  };
  const ownFields = (nowMs: number): Pick<NonNullable<GuideFacts["own"]>, "fields" | "otherBank"> => {
    const fields = fieldFacts(town(nowMs), view.city().population, goalPeople);
    return { fields, otherBank: bankFor(fields) };
  };
  // Once the mission is won the guide goes: it leads to goals, and there are none left.
  const guide = (nowMs: number): GuideSample | null =>
    hasGuide && view.mission.status === "playing"
      ? doneFold.fold(missionGuide({
          town: town(nowMs), lotReach, wellReach, harvestMonth, moveHint: !viewWasMoved, groundwaterNear: content.flood.groundwaterDistance, carriersWaterLots: carriersWaterLots(view, content),
          plotReach, goalPeople, roadByPlain: roadByPlain(nowMs), ...pressing(),
          ...(ownWay ? { own: { content, ...ownFields(nowMs), tooLate: sownTooLate(view, content), idleHall: hallWithoutHands(view, content), founders: foundersWaiting(), ...ringsFacts(nowMs), shrine: shrineStep(view, content, mission), works: worksSteps(view, content, mission, town(nowMs)), thrift: thriftSteps(view, content, mission, town(nowMs)), trade: tradeSteps(view, content, mission, town(nowMs)), word: wordStep(view, mission) } } : {}),
          ...(view.flood.active ? { plotsOnSureGround: surePlots(nowMs) } : {}),
          ...(postAsked(town(nowMs), content.risk.markerAt) ? { fire: { risk: town(nowMs).fireRiskTop, cap: content.risk.eventAt } } : {}),
          ...(view.mission.councilGrainWaiting > 0 && content.goods[view.mission.councilGrainGood] !== undefined
            ? { councilGrain: { amount: view.mission.councilGrainWaiting, good: (content.goods[view.mission.councilGrainGood] as ContentDb["goods"][number]).nameKey } }
            : {}),
          ...((): { where?: TextKey } => {
            const where = whereIsPlain();
            return where === undefined ? {} : { where };
          })(),
        }, guideDismissed || guideFolded), nowMs)
      : null;

  const calm = (): boolean =>
    herald.sample().card?.severity !== "warning" && !watch.standing().some(({ topic }) => TROUBLES.some((trouble) => topic.startsWith(trouble)));
  /** The player can do nothing but wait (waiting.ts says what that means). */
  const onlyWaits = (nowMs: number): boolean => {
    if (letterOpen || questionOpen || shopOpen || guestsOpen || townStage !== null || view.mission.question()?.taken === false) return false;
    if (view.mission.status !== "playing" && view.mission.status !== "governing") return false;
    const step = guide(nowMs)?.current ?? null;
    // Baskets that pile up in the yard are waited for as rings are.
    const piling = step === "craft" && ringsFacts(nowMs).earning?.id === "stock";
    if (step !== null && !piling && !stepWaitsForRings(step, view, content, town(nowMs))) return false;
    return calm() && (view.city().population === 0 || (view.trouble.hasFood() && view.trouble.hasWater()));
  };
  /** The one word about the faster speeds, said by the Herald, and taken back once a faster speed is used. */
  const lookAtWaiting = (nowMs: number): boolean => {
    const { time, speedKeys } = options;
    if (time?.speed === undefined || speedKeys === undefined) return false;
    const say = waiting.look({ nowMs, day: Math.floor(view.tick / calendar.ticksPerDay), paused: time.paused, speed: time.speed, waits: () => onlyWaits(nowMs) });
    if (time.speed > 1) return herald.retract("speed", nowMs);
    if (!say) return false;
    herald.post({ topic: "speed", severity: "notice", textKey: "herald.speed", adviceKey: "herald.speed.advice", adviceParams: { double: speedKeys[0], fast: speedKeys[1] } }, nowMs, day());
    return true;
  };

  const notesOf = (building: number): SignNote[] => {
    const slot = view.buildings.slotOf(building);
    return slot < 0 ? [] : signNotes({ view, content, advice: (at, kind) => watch.signAdvice(at, kind) }, slot);
  };
  /** Worked out anew with every sample: the numbers are those of now, and with the trouble gone the label goes. */
  const signLabel = (): SignLabelSample | null => {
    if (pointedSign === null) return null;
    const { building, pinned } = pointedSign;
    const kind = content.buildings[view.buildings.kind[view.buildings.slotOf(building)] ?? -1];
    const place = options.signPlace?.(building) ?? null;
    const notes = notesOf(building);
    return kind === undefined || place === null || notes.length === 0 ? null : { building, nameKey: kind.nameKey, notes, pinned, ...place };
  };

  const sample = (): GuidanceSample => ({
    herald: herald.sample(),
    guide: guide(clock.now()),
    letter: mission === null ? null : letterOf(content, mission, letterOpen),
    townLetter: townLetter(),
    question: questionSample(content, view.mission.question(), questionOpen, options.goodPicture),
    visitors: visitorsSample(content, view.mission.visitors(), shopOpen, view, options.caravanPicture),
    guests: guestsSample(content, view, guestsOpen, options.caravanPicture),
    placeLabel: pointedSign === null ? label : null,
    signLabel: signLabel(),
  });
  const push = (): void => {
    lastSampleMs = clock.now();
    dirty = false;
    listener?.(sample());
  };

  const stops = [
    options.loop.onEvents((events) => {
      const nowMs = clock.now();
      const today = day();
      if (events.some((event) => event.kind === "wareOrderSent") && basketsSold()) homeLines.sentBaskets();
      const messages = watch.events(events);
      for (const message of messages) herald.post(message, nowMs, today);
      options.heard?.(events, messages); // voice
      for (const event of events) {
        // The first month with hardly anyone, and the last month: the herald's letter, and the clock stands.
        if (event.kind === "townFew" && event.monthsLeft > 0 && (event.months === 1 || event.monthsLeft === 1)) {
          townStage = event.monthsLeft === 1 ? "lastMonth" : "few";
          stopTime();
        }
      }
      // A placement or a clearing changes the guide's steps at once.
      if (events.some((event) => event.kind === "buildingAdded" || event.kind === "buildingRemoved" || event.kind === "roadsChanged")) {
        facts = null;
        bank = null;
        waiting.acted();
        byPlainAtMs = Number.NEGATIVE_INFINITY;
      }
      dirty = true;
    }),
    options.loop.onFrame(({ nowMs }) => {
      const told = watch.look();
      options.looked?.(told); // voice
      if (told.length > 0) {
        const today = day();
        for (const message of told) herald.post(message, nowMs, today);
        dirty = true;
      }
      for (const topic of watch.over()) {
        if (herald.retract(topic, nowMs)) dirty = true;
      }
      // A line about a lasting state counts what is in that state now, also while the clock
      // stands and the player mends things; with nothing left in it, it is over.
      if (told.length > 0 || nowMs - lastRecountMs >= RECOUNT_MS) {
        lastRecountMs = nowMs;
        if (herald.recount(watch.standing(), nowMs)) dirty = true;
        if (lookAtWaiting(nowMs)) dirty = true;
      }
      if (herald.advance(nowMs)) dirty = true;
      // Answered: the letter goes, and the clock runs on.
      if (questionOpen && view.mission.question()?.taken !== false) openQuestion(false);
      if (shopOpen && view.mission.visitors()?.stage !== "standing") openShop(false);
      if (guestsOpen && view.mission.guests()?.stage !== "standing") openGuests(false);
      if (dirty || nowMs - lastSampleMs >= 1000 / SAMPLE_HZ) push();
    }),
  ];

  /** A townsperson is named by the home, which a click on them opens. */
  const residentLabel = (x: number, y: number, { house, child, doing }: PointedResident): PlaceLabelSample | null => {
    const slot = view.buildings.slotOf(house);
    const tier = content.housing.tiers[slot < 0 ? -1 : (view.buildings.tier[slot] ?? 0)];
    if (tier === undefined) return null;
    return { x, y, nameKey: child ? "street.child.name" : "street.resident.name", nameParams: { home: { key: tier.nameKey } }, noteKey: `street.doing.${doing}` };
  };

  const entry = view.entryTile < 0 ? null : { x: view.entryTile % view.grid.width, y: Math.floor(view.entryTile / view.grid.width) };

  return {
    subscribe(next) {
      listener = next;
      push();
      return () => {
        if (listener === next) listener = null;
      };
    },
    houseNeeds(buildingId): HouseNeedsSample | null {
      const slot = view.buildings.slotOf(buildingId);
      const house = slot < 0 ? null : view.house(slot);
      if (house === null) return null;
      const b = view.buildings;
      return houseNeedsModel({
        house, content, town: town(clock.now()), dryDays: watch.dryDays(buildingId), wellReach, harvestMonth,
        groundwaterNear: wellCouldReach(b.x[slot] ?? 0, b.y[slot] ?? 0, b.w[slot] ?? 1, b.h[slot] ?? 1),
        carriersWaterLots: carriersWaterLots(view, content),
        maxTier: mission?.maxHousingTier ?? -1,
        noWay: b.report(slot) === "report.route.none",
        mood: view.city().mood,
      });
    },
    signNotes: notesOf,
    showLine(id) {
      const place = herald.placeOf(id);
      if (place === null) return;
      herald.read(id);
      options.moveView(place.x, place.y);
      if (place.building >= 0 && view.buildings.slotOf(place.building) >= 0) options.select({ kind: "building", id: place.building });
    },
    dismissCard(id) {
      herald.dismiss(id, clock.now());
      push();
    },
    takeUpCard(id) {
      herald.takeUp(id, clock.now());
      push();
    },
    holdCard(held) {
      herald.hold(held, clock.now());
    },
    showLog(open) {
      herald.showLog(open, clock.now());
      push();
    },
    setGuideDismissed(dismissed) {
      guideDismissed = dismissed;
      guideFolded = false;
      if (!dismissed) doneFold.calledBack(clock.now());
      push();
    },
    setLetterOpen(open) {
      openLetter(open && mission !== null);
      push();
    },
    setQuestionOpen(open) {
      openQuestion(open);
      push();
    },
    quoteDeal,
    setShopOpen(open) {
      openShop(open);
      push();
    },
    setGuestsOpen(open) {
      openGuests(open);
      push();
    },
    closeTownLetter() {
      closeTownLetter(true);
      push();
    },
    showTownLack(id) {
      const place = lacks().find((lack) => lack.id === id)?.place;
      closeTownLetter(false);
      if (place !== undefined) {
        options.moveView(place.x, place.y);
        if (place.building >= 0) options.select({ kind: "building", id: place.building });
      }
      push();
    },
    pointerAt(point) {
      const tile = point?.tile ?? null;
      const resident = point?.resident ?? null;
      const near = entry !== null && tile !== null && Math.abs(tile.x - entry.x) <= ENTRY_REACH_TILES && Math.abs(tile.y - entry.y) <= ENTRY_REACH_TILES;
      const next: PlaceLabelSample | null = point !== null && resident !== null ? residentLabel(point.x, point.y, resident) : near && point !== null ? { x: point.x, y: point.y, nameKey: "guide.entry.name", noteKey: "guide.entry.note" } : null;
      if (next === null && label === null) return;
      label = next;
      dirty = true;
    },
    signAt(pointed) {
      pointedSign = pointed;
      dirty = true;
    },
    mapPressed() {
      if (!letterOpen && !questionOpen) return;
      openLetter(false);
      openQuestion(false);
      push();
    },
    viewMoved() {
      if (viewWasMoved) return;
      viewWasMoved = true;
      dirty = true;
    },
    said(voiceLine, textKey) {
      herald.note(voiceLine, textKey, day());
      herald.spoken(spokenTopics(voiceLine), clock.now());
      dirty = true;
    },
    calm,
    subjectsChanged() {
      herald.settle(clock.now());
      dirty = true;
    },
    saved() {
      const kept: { herald: HeraldSnapshot; guideDismissed: boolean; viewMoved: boolean; watch: WatchMemory; waiting: WaitingMemory; home: HomeMemory } = {
        herald: herald.snapshot(), guideDismissed, viewMoved: viewWasMoved, watch: watch.memory(), waiting: waiting.memory(), home: homeLines.memory(),
      };
      // Through JSON: what is kept is exactly what a save can hold.
      return JSON.parse(JSON.stringify(kept)) as JsonObject;
    },
    sample,
    dispose() {
      for (const stop of stops) stop();
      listener = null;
    },
  };
}

export { HERALD_TUNABLES };
