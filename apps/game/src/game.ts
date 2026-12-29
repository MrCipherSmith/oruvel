// The game: a mission on its frozen map, played with mouse and keyboard. This file only
// joins the parts: the loop steps the simulation, the view draws it, the bridge tells the
// interface, the router gives pointer and keys to the tools and the camera, and the autosave
// keeps the city. No rule lives here.

import { browserVoiceOptions, createWebVoiceOutput } from "@rc/audio"; // voice
import { loadFun, loadMusic, loadOverview, loadViewSigns, loadVoice, loadVoiceFiles } from "@rc/content"; // voice, music, signs
import { ZOOM_STEPS_PIXELS_PER_UNIT, createGameView, loadGameKit, modelFilesFor, walkerThing, type PersonHit, type SignOnScreen } from "@rc/render-babylon";
import { CRASH_FREE, REPORT_FILE_EXTENSION, crashCodeOf, crashNext, crashReportFile, maySave, type CrashState, type RingSpec, type SaveStamp, type SlotKind } from "@rc/save";
import { RUIN_RUBBLE, type CouncilQuestionAnswer, type SaveDoc, type SimView, type TownStage } from "@rc/sim-core";
import {
  connectGameMenu, connectGuidance, connectNewVersion, connectOverview, connectRefBook, connectTapHint, connectValleyMap, connectVoice, mountUi, t,
  type GuidanceSample, type NewVersionState, type SelectionRef, type ToolChoice,
} from "@rc/ui";

import { AUTOSAVE_TUNABLES, createAutosaver } from "./autosave";
import { CAMPAIGN, FIRST_MISSION, SECOND_MISSION, missionAfter, missionNames, noteTown, noteWin, offeredMissions, readTown, readTowns, readWon, townNoteOf, victoryLetterOf } from "./campaign";
import { createFloodOutlook } from "./guide/floodOutlook";
import { createGuidance } from "./guide/guidance"; // guidance
import { callersToAdmit } from "./guide/visitors";
import { createSignPointer } from "./guide/signPointer"; // signs over buildings
import { closesLetter } from "./guide/letterKeys";
import {
  INPUT_TUNABLES, bindInput, createInputRouter, createShellPort, focusKind, hotkeyCaps, watchNotices,
  type CameraPose, type DraftState, type EventSource, type MapSurface, keepTapKnown, readTapKnown,
} from "./input";
import { browserClock, browserFrames, createFastPage, createGameLoop, createRunUntil, createSimBridge, type RunGoal, type RunReport } from "./loop";
import { loadMission } from "./mission";
import type { MusicDebug } from "./music/music";
import { clockStop } from "./clockStop";
import { askForModelsAgain } from "./modelsAgain";
import { createTownMood, type TownMood } from "./music/townMood";
import { showNotice, type NoticeAction } from "./notice";
import { createTownEnding, type EndingState } from "./lost/ending"; // a lost town
import { centreFor, placeBeside } from "./followPlace";
import { createOverview, createOverviewPainter, keepOverviewOpen, readOverviewOpen, type OverviewFacts } from "./overview";
import { readGameParams } from "./pageMode";
import { createRefBook, loadPictures } from "./refbook";
import type { AppUpdate } from "./pwa";
import { browserFiles } from "./saves/browserPorts";
import { autosaveRing } from "./saves/cities";
import { createSaveSession } from "./saves/session";
import { reviveWithItsMission } from "./saves/revive";
import { createDrawRate, createSlowWatch } from "./settings/picture";
import { PICTURE_BACK_MS } from "./settings/tunables";
import type { GameStart } from "./start";
import { pageBox } from "./window/pageBox";
import { TOOL_TUNABLES, createClearingUndo, createHippoPenPlace, createSimTools, hiddenUnder, type ToolPreview } from "./tools";
import { createViewPort, drawPreview, poseFrom } from "./viewAdapter";
import { keepVoiceSettings, readVoiceSettings } from "./voice/settings"; // voice
import { createGameVoice, type VoiceFacts } from "./voice/voice"; // voice

/** Tiles between the place where people walk in and the middle of the first view. */
const FIRST_VIEW_FROM_ENTRY = 9;
const FIRST_ZOOM_STEP = 2;
/** Device pixels for one CSS pixel while a browser check only waits (see `GameDebug.drawCoarsely`). */
const COARSE_PIXEL_RATIO = 0.5;
/** The report file's name: the same for everyone, so that it tells nothing. */
const REPORT_FILE = `silt-and-sun-report${REPORT_FILE_EXTENSION}`;

/** Read-only facts for tests and for a developer's console, with `?debug=1`. It holds nothing that gives an order. */
export interface GameDebug {
  readonly ready: boolean;
  readonly error: string | null;
  readonly tick: number;
  readonly date: { readonly year: number; readonly month: number; readonly day: number };
  readonly funds: number;
  readonly population: number;
  readonly buildings: number;
  /** Buildings by content id. */
  readonly buildingsByKind: Readonly<Record<string, number>>;
  readonly walkers: number;
  /** Where each walker is now. */
  readonly walkerTiles: readonly { readonly kind: string; readonly x: number; readonly y: number }[];
  /** Reason code of the newest refusal, or null. */
  readonly lastRefusal: string | null;
  /** Units of goods lying in the town's stores now: what a goal "in store" counts. */
  readonly goodsStored: number;
  /** Units carried into stores since the page was opened; a store that is cleared takes nothing from it. */
  readonly goodsCarried: number;
  /** Water surface above low water, in height steps. */
  readonly waterAboveLow: number;
  readonly paused: boolean;
  readonly speed: number;
  readonly effectiveSpeed: number;
  readonly hashChecks: number;
  readonly hashFailures: number;
  /** Things highlighted as "this would be cleared". */
  readonly demolishHighlights: number;
  /** Rectangles of ground drawn as "a well's water reaches here". */
  readonly reachShown: number;
  /** Tiles that carry a placement mark now (where the tool in hand may stand). */
  readonly marksShown: number;
  /** Whether a place is ringed that a message pointed at, whether the terraces are outlined, whom the view follows, and its middle. */
  readonly markShown: boolean;
  readonly levelLines: boolean;
  readonly following: SelectionRef | null;
  readonly camera: { readonly x: number; readonly y: number };
  /** The view as the input layer counts it: its middle, its zoom step from the nearest, its heading in quarter turns. */
  readonly pose: CameraPose;
  /** The draft a tap with a tool in hand left on the map, or null; the fingers on the map now; the tool in hand ("inspect" for none). */
  readonly draft: DraftState | null;
  readonly fingers: number;
  readonly tool: string;
  /** What scrolling over the map does now: "auto" (by the device), "zoom" or "pan". */
  readonly scrollGesture: string;
  /** The player's other two settings of the map's movement, and which way the edge of the window moves the view now. */
  readonly edgeScroll: boolean;
  readonly panPace: string;
  readonly edge: { readonly right: number; readonly up: number };
  /** The overview of the valley: open or not, the layer shown, and how often it was drawn and what that took. */
  readonly overview: OverviewFacts;
  /** What the layer puts on the town now: tiles washed, plates over buildings. */
  readonly layerDrawn: { readonly tiles: number; readonly plates: number; readonly walks: number };
  /** The hippo pen: its north-west tile or null, and what the animals do. */
  readonly hippos: { readonly at: { readonly x: number; readonly y: number } | null; readonly doing: string };
  /** Lengths of the town's cord drawn at the Steward's Hall, 0 for none. */
  readonly cordShown: number;
  /** Whether the pointer would drag the view now: "none", "ready" (the space bar is held) or "dragging". */
  readonly grab: string;
  /** The warning of the ghost that is shown ("this place is allowed, but..."), or "". */
  readonly ghostWarning: string;
  readonly missingModels: readonly string[];
  /** Fire in the town: buildings burning now, buildings with the warning mark, and rubble. */
  readonly fire: { readonly burning: number; readonly marked: number; readonly rubble: number };
  /** Who was drawn in the last frame, how tall an adult is in pixels, and what the frame took. */
  /** The picture's setting and what it makes of a frame: the pixels drawn, frames drawn since the page was opened, and whether the graphics context is gone. */
  readonly picture: { readonly preset: string; readonly calm: boolean; readonly width: number; readonly height: number; readonly frames: number; readonly firePieces: number; readonly lost: boolean };
  readonly people: Readonly<Record<"walkers" | "townspeople" | "figures" | "figurePixels" | "peopleMs" | "cpuFrameMs" | "drawCalls" | "triangles", number>>;
  /** "playing", "won" (the victory card is open), "governing", "movedOn" or "lost". */
  readonly missionStatus: string;
  /** How the town stands ("none" to "lost"), the month ends left until it is lost, and what of its end the page shows. */
  readonly townStage: TownStage;
  /** The Council's question of the year, and how the ones before it ended. */
  readonly question: { readonly open: CouncilQuestionAnswer | null; readonly met: number; readonly missed: number; readonly declined: number };
  /** The caravan in the town and what is left of a treat of theirs (D_visiting_caravan). */
  readonly caravan: { readonly here: ReturnType<SimView["mission"]["visitors"]>; readonly treat: ReturnType<SimView["mission"]["treat"]>; readonly callers: ReturnType<SimView["mission"]["callers"]> };
  /** The guests from far lands: who is here, how often each people came, and what they left (D_far_guests). */
  readonly guests: { readonly here: ReturnType<SimView["mission"]["guests"]>; readonly peoples: ReturnType<SimView["mission"]["peoples"]>; readonly gift: ReturnType<SimView["mission"]["guestGift"]>; readonly saplings: ReturnType<SimView["mission"]["saplings"]> };
  readonly fewMonthsLeft: number;
  readonly ending: EndingState;
  /** Autosaves written since the page was opened. */
  readonly savesWritten: number;
  /** The tick of the town in the newest autosave written by this page, or null before the first. */
  readonly savedTick: number | null;
  /** The tick the town stood at when this page opened it. */
  readonly openedTick: number;
  /** Real milliseconds of a running town between two autosaves, and of one tick at 1x. */
  readonly saveEveryMs: number;
  readonly tickMs: number;
  /** Where people walk in, or null. */
  readonly entry: { readonly x: number; readonly y: number } | null;
  /** Whether this city came from a save. */
  readonly continued: boolean;
  /** The voice: the line that is said or shown now, what waits, and what the output was asked for and played. */
  readonly voice: VoiceFacts & {
    readonly unlocked: boolean;
    readonly requested: number;
    readonly started: number;
    readonly ended: number;
    readonly failed: number;
    readonly context: string;
    readonly contextSeconds: number;
  };
  /** The music: its mood and the town's, what sounds now and how loud, and why the town is in trouble. */
  readonly music: MusicDebug & { readonly causes: ReturnType<TownMood["look"]>["causes"] };
  /** The save this city was opened from, or null for a new city; the folder its saves go to; the state hash it was opened with. */
  readonly openedFrom: string | null;
  readonly saveFolder: string;
  readonly openedHash: number;
  hash(): number;
  /** Client (viewport) pixel of the middle of a tile. */
  tileToClient(x: number, y: number): { x: number; y: number };
  /** The signs over buildings as they are on the screen now. */
  signs(): readonly SignOnScreen[];
  /** Marked tiles whose middle is on the canvas now: those the tool in hand may stand on, and those that want a road first. */
  marksInView(): { now: number; roadFirst: number };
  /** The person drawn at a client pixel. */
  personAt(x: number, y: number): PersonHit | null;
  /**
   * Draws a quarter of the pixels, or the usual number again. For the browser checks, whose
   * software renderer cannot draw a full frame as fast as the town runs at 4x: they draw
   * coarsely while they only wait, and in full for every picture.
   */
  drawCoarsely(coarse: boolean): void;
  /** Shows the card of a new version without one, for the checks of the layout. */
  stageNewVersion(): void;
  /** Only with `fast=<n>` in the address: the page's time for tests (D_fast_mode_for_tests). It runs and stops the clock, and gives the town no order. */
  readonly fast: {
    readonly factor: number;
    readonly counts: () => { readonly turns: number; readonly frames: number; readonly realMs: number };
    /** Runs at 4x until the goal, or for so many ticks at most, and stands still then. */
    runUntil(goal: RunGoal, atMostTicks: number): Promise<RunReport>;
    /** Every command this town was given, with its tick, as `pnpm replay` files hold them. */
    commands(): readonly { readonly tick: number; readonly seq: number; readonly command: unknown }[];
  } | null;
}

function element(id: string): HTMLElement {
  const found = document.getElementById(id);
  if (found === null) throw new Error(`#${id} is missing.`);
  return found;
}

function isSamePerson(a: SelectionRef | null, b: SelectionRef | null): boolean {
  if (a?.kind === "building" && b?.kind === "building") return a.id === b.id && a.resident === b.resident;
  return a?.kind === "walker" && b?.kind === "walker" && a.id === b.id;
}

/** The running town, for the page that started it. */
export interface RunningTown {
  /** The town is drawn and nothing of the title lies over it any more. */
  shown(): void;
}

export async function startGame(update: Promise<AppUpdate>, start: GameStart): Promise<RunningTown> {
  const params = readGameParams(window.location.search);
  const canvas = element("view");
  if (!(canvas instanceof HTMLCanvasElement)) throw new Error("#view is not a canvas.");
  const noticeCard = element("notice");
  showNotice(noticeCard, { text: t("ui.page.loading") });

  // The Almanac's pictures come from the kit's icon index; a kit without one leaves the book without pictures.
  // Only the models this mission's content can show are fetched.
  const [{ content, mission, map, found, valleyMap }, kit, bookPictures] = await Promise.all([start.mission, loadGameKit("./kit/", modelFilesFor(start.mission.content)), loadPictures("./kit/")]);

  // ---- The city: the one the title or the address chose (start.ts), or a new one. ----
  let crash: CrashState = CRASH_FREE;
  // Off when the saves there are cannot be read for a reason other than damage (they may be
  // from a newer version): a new city must not write over them.
  const mayReplaceSaves = start.city.mayWrite;
  const { saves, storage } = start;
  start.gate.mayWrite = () => mayReplaceSaves && maySave(crash);
  const ring: RingSpec = autosaveRing(start.city.folder);
  const opened = start.city.loaded;
  const savedUi: Readonly<Record<string, unknown>> | null = opened?.ui ?? null;
  let playedMs = opened?.header.playtimeMs ?? 0;
  /** The developer mark of the save this city came from; nothing takes it away again (FR-SAVE-16). */
  const savedDevMark = opened?.header.flags.devCommandsUsed ?? false;
  const loadProblem = start.city.problem;
  const continued = opened !== null;
  const city = opened?.value ?? found(params.seed);
  const cityView = city.view;
  const openedTick = cityView.tick;

  // ---- The picture ----
  const { settings } = start;
  let quality = settings.quality;
  let calm = settings.calm;
  const view = createGameView(canvas, {
    view: cityView,
    content,
    kit,
    decor: map.layers.decor ? { ids: map.decorIds, layer: map.layers.decor } : null,
    pixelRatio: quality.pixelRatio,
    input: false,
    townspeople: params.townspeople,
    lightFires: quality.lightFires,
    calm,
    stateHash: params.debug ? () => city.hash() : null,
  });
  /** For the browser checks (`GameDebug.drawCoarsely`). */
  let coarse = false;
  const applyQuality = (): void => view.setQuality(coarse ? { ...quality, pixelRatio: COARSE_PIXEL_RATIO } : quality);
  applyQuality();
  // How often a frame is drawn: always while the town runs or the player is at it, now and then
  // while it stands alone (NFR-PERF-05). Any press, key or move of the hand counts, on the
  // interface too: what it changes on the map is seen at once.
  const drawRate = createDrawRate();
  const touched = (): void => drawRate.touched(browserClock.now());
  for (const sign of ["pointerdown", "pointermove", "pointerup", "wheel", "keydown", "keyup", "touchmove", "resize", "focus"] as const) {
    window.addEventListener(sign, touched, { capture: true, passive: true });
  }
  document.addEventListener("visibilitychange", touched);
  // A model that got lost on the way is a plain box until it comes (D_models_try_again).
  const modelsNow = askForModelsAgain(kit, () => { view.modelsArrived(); touched(); }, (call, seconds) => { window.setTimeout(call, seconds * 1000); });
  window.addEventListener("online", modelsNow);
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") modelsNow(); });
  settings.onChange(() => {
    const next = settings.quality;
    if (next.pixelRatio !== quality.pixelRatio || next.lightFires !== quality.lightFires || next.simplePeopleBelow !== quality.simplePeopleBelow) {
      quality = next;
      applyQuality();
    }
    if (settings.calm !== calm) {
      calm = settings.calm;
      view.setCalm(calm);
    }
    touched();
  });
  let following: SelectionRef | null = null;
  const follow = (whom: SelectionRef | null): void => {
    if (following === whom) return;
    following = whom;
    bridge.setFollowed(whom);
  };
  /** What is selected and what is in hand: decides which layer is offered, whose walks are drawn, and whether the view still follows. */
  let selectedNow: SelectionRef | null = null;
  let heldNow: ToolChoice | null = null;
  const aim = (): void => {
    // The button that ends it stands in the person's panel: with the panel gone, or a tool in hand, the view is let go.
    if (following !== null && (heldNow !== null || !isSamePerson(following, selectedNow))) follow(null);
    overview.aim(selectedNow, heldNow === null || heldNow.kind === "road" || heldNow.kind === "demolish" || heldNow.kind === "fun" ? null : heldNow.id);
  };
  /** Rings a building, or the tile where nothing stands (any more). */
  const markPlace = (x: number, y: number): void => {
    const slot = cityView.buildings.slotOf(cityView.grid.layers.occupant[Math.floor(y) * width + Math.floor(x)] ?? -1);
    view.markPlace(slot < 0 ? { x: Math.floor(x), y: Math.floor(y), w: 1, h: 1 } : footprintOf(slot));
  };
  const footprintOf = (slot: number): { x: number; y: number; w: number; h: number } => {
    const { x, y, w, h } = cityView.buildings;
    return { x: x[slot] ?? 0, y: y[slot] ?? 0, w: w[slot] ?? 1, h: h[slot] ?? 1 };
  };
  // guidance: told once the player has moved the view, so that its first-time hint can go.
  let viewMoved: () => void = () => undefined;
  const viewPort = createViewPort(view, () => {
    follow(null);
    viewMoved();
  });
  const { width, height } = cityView.grid;
  const entry = cityView.entryTile < 0 ? null : { x: cityView.entryTile % width, y: Math.floor(cityView.entryTile / width) };
  const pose = poseFrom(savedUi?.["camera"]);
  if (pose !== null) {
    viewPort.setCamera(pose);
  } else if (mission.startLook !== null) {
    const shape = document.documentElement.getAttribute("data-rc-window");
    const look = (shape === "tall" || shape === "low" ? mission.startLook[shape] : null) ?? mission.startLook;
    viewPort.setCamera({ centreX: look.x, centreY: look.y, zoomStep: look.zoomStep ?? FIRST_ZOOM_STEP, heading: 3 });
  } else {
    // From where people walk in, some way towards the middle of the valley.
    const from = entry ?? { x: width / 2, y: height / 2 };
    const toMiddle = { x: width / 2 - from.x, y: height / 2 - from.y };
    const share = Math.min(1, FIRST_VIEW_FROM_ENTRY / Math.max(1, Math.hypot(toMiddle.x, toMiddle.y)));
    viewPort.setCamera({ centreX: from.x + toMiddle.x * share, centreY: from.y + toMiddle.y * share, zoomStep: FIRST_ZOOM_STEP, heading: 3 });
  }

  // ---- Time ----
  // The way back from a clearing: it sees every command and step on its way to the town.
  const clearing = createClearingUndo({ sim: city, maxTicks: TOOL_TUNABLES.undoClearingTicks });
  // For tests (`debug=1&fast=<n>`): the page's own time. Everybody else has the browser's.
  const fast = params.fast === null ? null : createFastPage({ clock: browserClock, scheduler: browserFrames, ...params.fast, running: () => !loop.paused });
  const pageClock = fast?.clock ?? browserClock;
  const loop = createGameLoop({
    // The view hears of every step, also of one without events: the water moves between ticks.
    sim: {
      view: cityView,
      enqueue: (command) => clearing.enqueue(command),
      step() {
        const result = clearing.step();
        view.sync(result.events);
        return result;
      },
      applyCommands() {
        const result = clearing.applyCommands();
        view.sync(result.events);
        return result;
      },
    },
    clock: pageClock,
    scheduler: fast?.scheduler ?? browserFrames,
    // Months would pass while a tester reads the letter: a page that lives faster opens standing still.
    paused: fast !== null,
    tickMs: content.calendar.tickMs,
  });
  // The fast page shows its numbers when it is looked at; the bridge reads them all with every sample.
  const bridgeLoop: typeof loop = fast === null ? loop : Object.create(loop, {
    onFrame: { value: (listener: Parameters<typeof loop.onFrame>[0]) => loop.onFrame((info) => { if (!fast.unseen()) listener(info); }) },
  }) as typeof loop;
  const isMac = /Mac|iPhone|iPad/.test(navigator.userAgent);
  /** The mission the player moves on to after the victory, or null. */
  const next = missionAfter(mission.id);
  const victoryLetter = victoryLetterOf(mission.id);
  // The Valley Map and the finished towns on its cord (D_valley_map): asked for only where there is such a map.
  const valley = valleyMap === null ? undefined : { map: valleyMap, towns: await readTowns(start.storage).catch(() => []) };
  const bridge = createSimBridge({ sim: city, content, mission, loop: bridgeLoop, clock: pageClock, hotkeys: hotkeyCaps(isMac),
    ...(valley === undefined ? {} : { valley }),
    ...(next === null ? {} : { nextMissionKey: next.titleKey }),
    ...(victoryLetter === null ? {} : { victoryLetterKey: victoryLetter }),
    goodPicture: (goodId) => bookPictures("goods", goodId),
    carriesKey(kindId, loaded) {
      const thing = walkerThing(kindId, loaded);
      return thing === null ? null : `street.thing.${thing}`;
    },
  });

  // ---- Tools, keyboard and pointer, interface ----
  let lastRefusal: string | null = null;
  /** The building or road that was in hand last. */
  let lastTaken: ToolChoice | null = null;
  // guidance: the valley's entry is a landmark of the view now (a waymark with a ring), not a
  // marked tile, and no notice asks for a road from it: families cross open ground.
  let shownPreview: ToolPreview | null = null;
  /** The placement marks on the ground now (`tools/placeMarks.ts`), for the debug handle. */
  let shownMarks: Uint8Array | null = null;
  // The hippo pen (D_hippo_pen): the page's own, no command and no rule.
  const hippoPen = createHippoPenPlace({
    view: cityView, content, side: loadFun().hippoPen.side, kept: savedUi?.["hippoPen"],
    draw: (at) => view.hippos.put(at),
    changed() {
      touched();
      if (mayReplaceSaves && maySave(crash)) autosaver.onKept();
    },
  });
  const tools = createSimTools({
    view: cityView,
    content,
    loop,
    fun: hippoPen,
    bridge: {
      ...bridge,
      showRefusal(reasonKey, x, y, reasonParams) {
        lastRefusal = reasonKey;
        bridge.showRefusal(reasonKey, x, y, reasonParams);
      },
      setTool(choice) {
        // A draft was of the tool that was in hand: it goes with it.
        router.toolChanged();
        // R takes it again when nothing is in hand (D_desktop_controls). A clearing is not repeated by a key.
        if (choice !== null && choice.kind !== "demolish") lastTaken = choice;
        bridge.setTool(choice);
        heldNow = choice;
        aim();
      },
      setSelection(selection) {
        // A press on the caravan that stands in the town opens its shop (D_visiting_caravan); on its way it is a walker like any other.
        const caravan = selection?.kind === "walker" ? cityView.mission.visitors() : null;
        if (caravan?.stage === "standing" && selection?.kind === "walker" && selection.id === caravan.walker) {
          guidance.setShopOpen?.(true);
          return;
        }
        // So does a press on guests from a far land with their window (D_far_guests).
        const guests = selection?.kind === "walker" ? cityView.mission.guests() : null;
        if (guests?.stage === "standing" && selection?.kind === "walker" && selection.id === guests.walker) {
          guidance.setGuestsOpen?.(true);
          return;
        }
        // A press on the hippos, or on the ground of their pen, makes them dance and opens no panel.
        if (selection?.kind === "tile" && hippoPen.covers(selection.x, selection.y)) {
          view.hippos.cheer();
          touched();
          selection = null;
        }
        selectedNow = selection;
        // Before the bridge asks for the panel's words, so that they already speak of this thing.
        aim();
        bridge.setSelection(selection);
      },
    },
    pointer: () => router.pointer,
    personAtPointer() {
      // A sign over a building lies over whatever is behind it: a click on it is a click on its building.
      const signed = signPointer.under(router.pointer.x, router.pointer.y);
      if (signed >= 0) return { kind: "building", id: signed };
      if (view.signs.visitorsAt(router.pointer.x, router.pointer.y, 0)) return { kind: "walker", id: (cityView.mission.visitors() ?? cityView.mission.guests())?.walker ?? -1 };
      const person = view.personAt(router.pointer.x, router.pointer.y);
      if (person === null) return overHippos() ? { kind: "tile", ...(hippoPen.at ?? { x: 0, y: 0 }) } : null;
      return person.kind === "walker" ? { kind: "walker", id: person.id } : { kind: "building", id: person.house, resident: person.index };
    },
    onPreview(preview) {
      if (preview !== null && preview === shownPreview) return; // drawn already
      shownPreview = preview;
      drawPreview(view, preview);
    },
    onReach: (rects) => view.setReach(rects), // the ground the wells serve, washed on the terrain
    whereOnScreen(x, y) {
      const at = view.tileToClient(x, y);
      const box = canvas.getBoundingClientRect();
      return { x: (at.x - box.left) / Math.max(1, box.width), y: (at.y - box.top) / Math.max(1, box.height) };
    },
    // Where the tool in hand may stand, marked on the terrain.
    onMarks: (marks) => {
      shownMarks = marks;
      view.setMarks(marks);
    },
    onLevelGround: (needed) => view.setLevelLines(needed),
    tileToClient: (x, y) => view.tileToClient(x, y),
    // Pressed again, the button ends it.
    onFollow: (selection) => follow(isSamePerson(following, selection) ? null : selection),
    clearing,
    onTownReplaced() {
      // The town went back and lived again without the clearing: the picture and the
      // interface read it anew, and what was selected may be another thing now.
      follow(null);
      view.resync();
      hippoPen.check();
      overview.touched();
      bridge.setSelection(null);
      selectedNow = null;
      aim();
      drawPreview(view, shownPreview);
      if (mayReplaceSaves && maySave(crash)) autosaver.onCommand();
    },
  });
  /** The pointer is on an animal of the pen, whose picture is taller than its ground, and not on a building before it. */
  const overHippos = (): boolean => {
    const { x, y } = router.pointer;
    if (hippoPen.at === null || !view.hippos.under(x, y)) return false;
    const tile = view.pickTile(x, y);
    return tile === null || (cityView.grid.layers.occupant[tile.y * width + tile.x] ?? -1) < 0;
  };
  for (const kind of ["roadsChanged", "buildingAdded", "buildingRebuilt"] as const) loop.onEvent(kind, () => hippoPen.check());
  const root = element("ui-root");
  root.hidden = false;
  const ui = mountUi(root, bridge, params.showsHints ? { hintClock: () => browserClock.now() } : {});
  // --- voice (D_voice_in_game): begin ---
  // The setting is the player's (the profile), not the city's. Sound starts only after a click
  // or a key (FR-AUD-01): until then the output has no context and asks for no file.
  const voiceDef = loadVoice();
  const voiceSettings = await readVoiceSettings(storage, voiceDef.play.defaultVolumePercent);
  const voiceOutput = createWebVoiceOutput({ ...browserVoiceOptions(voiceSettings.volumePercent), createContext: start.soundContext });
  const voice = createGameVoice({
    view: cityView, content, mission, language: () => settings.language, voice: voiceDef, files: loadVoiceFiles(), output: voiceOutput, clock: browserClock,
    continued, saved: savedUi?.["voice"], settings: voiceSettings,
    keepSettings: (settings) => keepVoiceSettings(storage, settings),
    // Which of a moment's lines is said: a draw of the page's own. The simulation has its seeded streams and never sees it.
    random: () => Math.random(),
    calm: () => guidance.calm(),
    onStrip: (id, textKey) => guidance.said(id, textKey),
    // The deeds the Council still pays for; null for a town on the terms from before the deeds.
    openCouncilDeeds() {
      const deeds = cityView.mission.councilSteps();
      return deeds.length === 0 ? null : deeds.filter((deed) => deed.open).length;
    },
    textOf: (key) => t(key),
    // The hash in the address: a recording that was made again is asked for anew, whatever a cache holds.
    urlOf: (file) => `./${file.file}?v=${file.sha256.slice(0, 8)}`,
    keep(urls) {
      // With a service worker the recordings this mission can use are fetched once, one after the
      // other, and it keeps them for play without a network (vite.config.ts). Without one
      // nothing would keep them, so nothing is fetched ahead.
      if (!("serviceWorker" in navigator) || navigator.serviceWorker.controller === null) return;
      void (async () => {
        for (const url of urls) await fetch(url).then((response) => response.arrayBuffer()).catch(() => undefined);
      })();
    },
  });
  // In the capture phase, so that the gesture counts whoever handles it afterwards. The line
  // itself starts with the next frame, when the letter may already be closed by that click.
  for (const gesture of ["click", "touchend", "keydown"] as const) window.addEventListener(gesture, () => voiceOutput.unlock(), true);
  // A town opened from the title: the click on the title was that gesture already, so the
  // letter can be read without a second one.
  if (start.afterGesture) voiceOutput.unlock();
  connectVoice(voice);
  // --- voice: end ---
  // The music (D_music_moods): it plays since the title; here it learns the town's mood.
  const { music } = start;
  const townMood = createTownMood(cityView, content, loadMusic().rule);
  // --- guidance (the Herald, the "what next" line, the Council's letter, house needs): begin ---
  const speedCaps = hotkeyCaps(isMac);
  /** The player's other town, whose caravan calls here and speaks of it. */
  const homeTown = mission.id === SECOND_MISSION ? FIRST_MISSION : mission.id === FIRST_MISSION ? SECOND_MISSION : null;
  const homeNote = homeTown === null ? null : await readTown(start.storage, homeTown).catch(() => null);
  const guidance = createGuidance({
    homeNote,
    view: cityView, content, mission, loop, clock: pageClock, continued, saved: savedUi?.["guidance"],
    // In a low window and in a tall one the guide's line would take a row across the window: it starts as its button.
    guideStartsFolded: pageBox().windowClass !== "full",
    subjectShows: (subject) => settings.subjectShows(subject),
    time: loop, // the clock stands while the Council's letter is open
    speedKeys: [speedCaps.speed(2) ?? "", speedCaps.speed(4) ?? ""],
    goodPicture: (goodId) => bookPictures("goods", goodId),
    caravanPicture: bookPictures,
    heard: (events, messages) => voice.heard(events, messages), // voice
    looked: (messages) => voice.looked(messages), // voice
    onLetter: (open) => voice.letter(open), // voice
    viewCentre: () => {
      const pose = viewPort.camera();
      return { x: pose.centreX, y: pose.centreY };
    },
    whereOnScreen(x, y) {
      const at = view.tileToClient(x, y);
      const box = canvas.getBoundingClientRect();
      return { x: (at.x - box.left) / Math.max(1, box.width), y: (at.y - box.top) / Math.max(1, box.height) };
    },
    signPlace(building) {
      const signs = view.signs.all().filter((sign) => sign.building === building);
      const left = Math.min(...signs.map((sign) => sign.x - sign.size / 2));
      const right = Math.max(...signs.map((sign) => sign.x + sign.size / 2));
      return signs.length === 0 ? null
        : { x: Math.round((left + right) / 2), y: Math.round(Math.max(...signs.map((sign) => sign.y))), top: Math.round(Math.min(...signs.map((sign) => sign.top))), half: Math.round((right - left) / 2) };
    },
    moveView(x, y) {
      follow(null);
      viewPort.setCamera({ centreX: x, centreY: y });
      markPlace(x, y); // what the message is about: ringed for some seconds
    },
    select(selection) {
      bridge.select?.(selection);
      const slot = selection?.kind === "building" ? cityView.buildings.slotOf(selection.id) : -1;
      if (slot >= 0) view.markPlace(footprintOf(slot));
    },
  });
  // Pointing at a sign over a building (D_signs_speak).
  const signPointer = createSignPointer({
    signAt: (x, y, reach) => view.signs.at(x, y, reach)?.building ?? -1,
    bodyAt: (x, y) => view.signs.bodyAt(x, y),
    hasSign: (building) => view.signs.of(building).length > 0,
    personAt: (x, y) => view.personAt(x, y) !== null,
    light: (building) => view.signs.light(building),
    show: (pointed) => guidance.signAt(pointed),
    open: (building) => bridge.select?.({ kind: "building", id: building }),
    pose: () => `${String(view.stats.cameraX)} ${String(view.stats.cameraY)} ${String(view.stats.pixelsPerUnit)} ${String(view.stats.headingDeg)}`,
    busy: () => tools.controller.inHand,
    reach: loadViewSigns().tapReachPixels,
  });
  let newestGuidance: GuidanceSample | null = null;
  connectGuidance({
    ...guidance,
    subscribe: (next) => guidance.subscribe((sample) => {
      newestGuidance = sample;
      next(sample);
    }),
    openSign: () => signPointer.open(),
    // The save keeps whether the guide was put away: it is written for that alone.
    setGuideDismissed(dismissed) {
      guidance.setGuideDismissed(dismissed);
      if (mayReplaceSaves && maySave(crash)) autosaver.onKept();
    },
  });
  settings.onChange(() => guidance.subjectsChanged());
  viewMoved = () => guidance.viewMoved();
  canvas.addEventListener("pointermove", (event) => {
    // A finger that moves drags the view, and points at nothing.
    if (tools.controller.inHand || event.pointerType === "touch") {
      guidance.pointerAt(null);
      return;
    }
    if (signPointer.move(event.clientX, event.clientY)) {
      guidance.pointerAt(null);
      return;
    }
    const person = view.personAt(event.clientX, event.clientY);
    guidance.pointerAt({
      x: event.clientX, y: event.clientY, tile: view.pickTile(event.clientX, event.clientY),
      resident: person?.kind === "resident" ? person : null,
    });
  });
  canvas.addEventListener("pointerleave", () => {
    signPointer.leave();
    guidance.pointerAt(null);
  });
  // The letter gets out of the way as soon as the player starts to build with the mouse.
  canvas.addEventListener("pointerdown", () => guidance.mapPressed());
  // Three keys put it away and do nothing else; every other key does its own job and leaves
  // it. In the capture phase: before the router and the interface hear of the key.
  window.addEventListener("keydown", (event) => {
    if (!closesLetter(event, focusKind(document.activeElement), ui.modalOpen())) return;
    const { letter, townLetter, question } = guidance.sample();
    if (letter?.open === true) guidance.setLetterOpen(false);
    // On one of its two answers the key is that button's; anywhere else it puts the letter aside, unanswered.
    else if (question?.open === true && townLetter == null && document.activeElement?.closest("[data-testid=question-letter] button") == null) guidance.setQuestionOpen?.(false);
    // Its "show me" buttons are pressed with the same keys.
    else if (townLetter != null && document.activeElement?.closest("[data-lack]") == null) guidance.closeTownLetter();
    else return;
    event.preventDefault();
    event.stopImmediatePropagation();
  }, true);
  // --- guidance: end ---
  // The Almanac (D_reference_book): its pages are built from the data each time it is opened; the clock stands while it is read.
  connectRefBook(createRefBook({ content, mission, picture: bookPictures, mac: isMac, time: loop,
    // The town's own terms: a town from an older save keeps those it was founded on (D_council_pays_for_deeds).
    terms: () => ({
      startFunds: cityView.start.startFunds, debtLimit: cityView.city().debtLimit, debtSelective: cityView.mission.debtSelective,
      rescueGift: cityView.mission.rescueGiftWaiting, steps: cityView.mission.councilSteps(), questions: cityView.mission.questions.any, callers: cityView.mission.callers(), peoples: cityView.mission.peoples(),
    }),
    readingPercent: () => cityView.flood.accuracyPercent }));
  // The Valley Map (D_valley_map): the clock stands while it is open too. Without partner towns it has no sample and never opens.
  const mapKey = hotkeyCaps(isMac).valleyMap;
  connectValleyMap({ hotkey: mapKey?.cap ?? null, hotkeyCode: mapKey?.code ?? null, setOpen: clockStop(loop) });
  // The overview of the valley and the map's layers.
  const caps = hotkeyCaps(isMac);
  const tilePixels = (): number => ZOOM_STEPS_PIXELS_PER_UNIT[ZOOM_STEPS_PIXELS_PER_UNIT.length - 1 - viewPort.camera().zoomStep] ?? 1;
  /** Keeps a followed person in the view's middle, or beside their panel where it covers the middle. */
  const keepInView = (at: { readonly x: number; readonly y: number }): void => {
    const box = canvas.getBoundingClientRect();
    const place = placeBeside(box, root.querySelector('[data-testid="inspector"]')?.getBoundingClientRect() ?? null);
    view.setCamera(centreFor(at, { x: place.x - (box.left + box.right) / 2, y: place.y - (box.top + box.bottom) / 2 }, viewPort.camera().heading, tilePixels()));
  };
  const overview = createOverview({
    view: cityView, content, mission, flood: createFloodOutlook(cityView), tuning: loadOverview(),
    pose: () => ({ ...viewPort.camera(), width: canvas.clientWidth, height: canvas.clientHeight, tilePixels: tilePixels() }),
    moveView(x, y) {
      follow(null);
      viewPort.setCamera({ centreX: x, centreY: y });
      viewMoved();
    },
    showPlace(x, y) {
      follow(null);
      viewPort.setCamera({ centreX: x, centreY: y });
      markPlace(x, y);
    },
    showLayer: (layer) => view.setLayer(layer),
    showWalks: (walks) => view.setWalks(walks),
    wordsChanged: () => {
      if (selectedNow !== null) bridge.sampleNow();
    },
    draw: createOverviewPainter(document),
    pixelRatio: () => Math.min(window.devicePixelRatio || 1, 2),
    now: () => browserClock.now(),
    caps: { layer: caps.layer, fold: caps.overview, next: caps.layerNext },
    startsOpen: await readOverviewOpen(storage),
    fullWindow: pageBox().windowClass === "full",
    keepOpen: (open) => keepOverviewOpen(storage, open),
  });
  connectOverview(overview);
  connectTapHint({ known: await readTapKnown(storage), keep: () => keepTapKnown(storage) });
  /**
   * The bar of a draft opens over the lower part of the map: where it would lie on the building
   * just put down there, the view moves up until the outline is over the bar (evening builder D-9).
   */
  const showDraft = (): void => {
    // After the interface has drawn the bar.
    requestAnimationFrame(() => requestAnimationFrame(() => {
      const bar = root.querySelector('[data-testid="draft-bar"]')?.getBoundingClientRect();
      const piece = shownPreview?.tool === "building" ? shownPreview.pieces[0] : undefined;
      if (bar === undefined || piece === undefined) return;
      const under = hiddenUnder(piece, (x, y) => view.tileToClient(x, y), bar.top);
      if (under > 0) view.panByPixels(0, under);
    }));
  };
  const router = createInputRouter({
    view: viewPort,
    tools: tools.controller,
    shell: createShellPort({
      // Nothing is ordered from the last screen of a lost town: it takes every key and press.
      ui: { ...ui, modalOpen: () => ending.state !== "none" || ui.modalOpen() }, time: loop, undo: () => tools.controller.undo(),
      // The save keys. Escape with nothing open does not open the menu yet (`openMenu: () => ui.openMenu()` would
      // do it): every browser check and tester's script presses Escape once more than needed, to be sure a tool is down.
      quickSave: () => ui.quickSave(), quickLoad: () => ui.askQuickLoad(),
      takeLast() {
        if (lastTaken === null) return;
        ui.foldTray();
        tools.controller.choose(lastTaken);
      },
      overview: { toggle: () => overview.toggle(), nextLayer: () => overview.nextLayer(), layerAt: (slot) => overview.layerAt(slot) },
      // The keys of the Almanac and of the town's sheet (PRD 9.3); the sheet's does nothing in mission 1, which has none.
      other: (action) => {
        if (action.kind !== "open") return;
        if (action.panel === "almanac") ui.toggleBook();
        if (action.panel === "council") ui.toggleCouncil();
        if (action.panel === "heraldLog") ui.toggleLog();
        if (action.panel === "valleyMap") ui.toggleValleyMap();
      },
    }),
    now: () => browserClock.now(),
    settings: () => settings.input, // the scroll, the edge and the pace are the page's settings
    onTap(x, y) {
      if (ui.pressClosedNote()) return true;
      // The sign over the caravan has no label of its own: a tap opens the shop; over guests from a far land it opens their window.
      if (!tools.controller.inHand && view.signs.visitorsAt(x, y, loadViewSigns().tapReachPixels)) {
        if (cityView.mission.guests() === null) guidance.setShopOpen?.(true);
        else guidance.setGuestsOpen?.(true);
        return true;
      }
      return signPointer.tap(x, y);
    },
    bounds: () => canvas.getBoundingClientRect(),
    // A draft left by a tap: the interface shows its bar. A twist: the camera buttons blink.
    onDraft(draft) {
      bridge.setDraft(draft);
      if (draft !== null && !draft.stretches) showDraft();
    },
    onTwist: (direction) => ui.viewTwisted(direction),
  });
  // The camera buttons and the draft's bar of the interface. A button turns the view the way
  // a twist of two fingers does: 1 carries the ground clockwise on the screen.
  bridge.connectShell({
    lookAt(x, y) {
      follow(null);
      viewPort.setCamera({ centreX: x, centreY: y });
      markPlace(x, y);
    },
    turnView: (direction) => viewPort.rotateStep(direction === 1 ? INPUT_TUNABLES.twistTurn : (-INPUT_TUNABLES.twistTurn as 1 | -1)),
    zoomView: (direction) => viewPort.zoomStep(direction),
    layerWords: (selection) => overview.wordsFor(selection),
    confirmDraft: () => router.confirmDraft(),
    discardDraft: () => router.discardDraft(),
  });
  // The first press of a tool on the map folds the tray away, so that it does not cover the town.
  canvas.addEventListener("pointerdown", (event) => {
    canvas.focus();
    if (event.button === 0 && tools.controller.inHand && !ui.modalOpen() && ui.openCategory() !== null) ui.foldTray();
  });
  // A button pressed with the mouse does not keep the keyboard: the space bar after a click on
  // 4x is the game's pause, not another click. Focus set with the keyboard stays where it is.
  root.addEventListener("click", (event) => {
    const focused = document.activeElement;
    if (event.detail > 0 && focused instanceof HTMLButtonElement && !ui.modalOpen()) focused.blur();
  });
  const notices = watchNotices(root, INPUT_TUNABLES.noticeGraceMs, () => performance.now());
  bindInput(router, {
    surface: canvas as unknown as MapSurface, window: window as unknown as EventSource, activeElement: () => document.activeElement, justLeft: notices.justLeft,
  });
  window.addEventListener("resize", () => {
    view.resize();
  });
  // The page's box can change without the window doing so (a phone's browser bars, an
  // on-screen keyboard): the canvas has a new size then, and the view is resized the same way.
  pageBox().onChange(() => {
    view.resize();
    overview.windowChanged(pageBox().windowClass === "full");
  });

  // ---- Saving ----
  let failure: string | null = null;
  let saveProblem: string | null = null;
  /** What is said while the picture is gone, or null while it is there. */
  let pictureProblem: string | null = null;
  let savesWritten = 0;
  let savedTick: number | null = null;
  const refreshNotice = (): void => {
    if (failure !== null || pictureProblem !== null) return;
    showNotice(noticeCard, saveProblem === null ? null : { text: saveProblem });
  };
  /** The town as it is now, and what the envelope of a save says about it. */
  const snapshot = (slotKind: SlotKind, name?: string): { doc: SaveDoc; stamp: SaveStamp } => {
    const { yearIndex, monthIndex, dayIndex } = cityView.date();
    return {
      doc: city.serialize(),
      stamp: {
        gameVersion: __BUILD_ID__,
        createdAt: Date.now(),
        slotKind,
        calendar: { yearIndex, monthIndex, dayIndex },
        population: cityView.city().population,
        playtimeMs: Math.round(playedMs),
        devCommandsUsed: savedDevMark || cityView.devCommandsUsed,
        start: cityView.start,
        ...(name === undefined ? {} : { name }),
        // guidance: the Herald log and the guide's state; voice: which lines were said
        ui: { camera: { ...viewPort.camera() }, guidance: guidance.saved(), voice: voice.saved(), ...(hippoPen.at === null ? {} : { hippoPen: { ...hippoPen.at } }) },
      },
    };
  };
  // Saves by hand, the quick save and load, the yearly checkpoint, the menu (saves/session.ts).
  const session = createSaveSession({
    saves, storage: start.storage, calendar: content.calendar, version: __BUILD_ID__,
    missions: missionNames,
    revive: reviveWithItsMission,
    files: browserFiles(),
    folder: start.city.folder,
    missionId: mission.id,
    offered: async () => offeredMissions(params.allMissions ? CAMPAIGN.map((one) => one.id) : await readWon(start.storage)),
    prepare: loadMission,
    renewal: start.renewal,
    openedFrom: opened?.slotId ?? null,
    snapshot,
    maySave: () => mayReplaceSaves && maySave(crash),
    flush: () => autosaver.flush(),
    time: loop,
    yearIndex: () => cityView.date().yearIndex,
    timer(delayMs, run) {
      const handle = window.setTimeout(run, delayMs);
      return () => window.clearTimeout(handle);
    },
    hotkeys: hotkeyCaps(isMac),
    leave: start.leave,
  });
  connectGameMenu(session.menu);
  const write = async (): Promise<boolean> => {
    const writtenTick = cityView.tick;
    const { doc, stamp } = snapshot("auto");
    // The save this city was opened from, and one that is about to be loaded, are not written over.
    const report = await saves.autosave(ring, doc, stamp, { keep: session.keep() });
    if (report.ok) {
      savesWritten += 1;
      savedTick = writtenTick;
      session.autosaved();
    }
    saveProblem = report.ok ? null : `${t("ui.save.failed")} ${t(report.reason)}`;
    refreshNotice();
    return report.ok;
  };
  const autosaver = createAutosaver({
    ticksPerMonth: content.calendar.ticksPerDay * content.calendar.daysPerMonth,
    tick: () => cityView.tick,
    commands: () => cityView.commandLog.length,
    write,
    timer(delayMs, run) {
      const handle = window.setTimeout(run, delayMs);
      return () => window.clearTimeout(handle);
    },
  });
  // Every accepted command is safe a moment later: a reload does not wait for a write.
  loop.onCommandResults((results) => {
    if (mayReplaceSaves && maySave(crash) && results.some((result) => result.rejection === null)) autosaver.onCommand();
  });
  // A paused town is written at once: whoever pauses and then leaves loses nothing.
  loop.onTimeChange(() => {
    if (loop.paused && mayReplaceSaves && maySave(crash)) autosaver.onPause();
  });
  // Leaving the page starts a write too. A browser does not wait for it (the packing and the
  // storage answer later), so what keeps a reload cheap is the timer above, not these.
  const saveOnLeave = (): void => {
    if (mayReplaceSaves && maySave(crash)) void autosaver.flush();
  };
  window.addEventListener("pagehide", saveOnLeave);
  window.addEventListener("beforeunload", saveOnLeave);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") saveOnLeave();
  });

  // ---- The way on (D_m2_opens): a win opens the next mission, and "move on" leaves for it. ----
  // How the town stood goes beside it (D_naveth_caravan): the latest victory's, and for a town opened again only where there is no note.
  const noteVictory = async (now: boolean): Promise<void> => {
    await noteWin(start.storage, mission.id);
    const note = now ? { year: cityView.date().yearIndex + 1, residents: cityView.city().population } : townNoteOf(cityView, content.calendar);
    const word = cityView.mission.word();
    if (note !== null) await noteTown(start.storage, mission.id, word === null ? note : { ...note, kept: word.kept }, !now);
  };
  // A town that was won before the note existed is noted when it is opened again.
  if (cityView.mission.wonTick >= 0) void noteVictory(false).catch((error: unknown) => console.error(error));
  loop.onEvent("missionWon", () => {
    void noteVictory(true).catch((error: unknown) => console.error(error));
    // The next town's files are on their way while the player reads the letter.
    if (next !== null) void loadMission(next.id).catch(() => undefined);
  });
  // The caravans of the towns won later call on this one once it is won too (D_soku_bend_caravan). The notes are read, no other save is.
  const admitCallers = async (): Promise<void> => {
    if (mission.laterVisitors.length === 0) return;
    for (const from of callersToAdmit(mission, cityView, await readWon(start.storage))) loop.enqueue({ kind: "admitVisitors", from });
  };
  void admitCallers().catch((error: unknown) => console.error(error));
  // The town may have been founded before its caravan bought anything, or on other prices (D_naveth_buys_wares, D_fair_caravan_prices).
  if (cityView.mission.canLetBuy() === null) loop.enqueue({ kind: "letVisitorsBuy" });
  loop.onEvent("missionContinued", (event) => {
    if (event.choice !== "moveOn") void admitCallers().catch((error: unknown) => console.error(error));
    if (event.choice !== "moveOn" || next === null) return;
    // Not inside the step that took the answer: the interface hears of it first.
    window.setTimeout(() => void session.leaveFor({ kind: "new", mission: next.id }).catch(halt), 0);
  });

  // ---- A lost town (D_town_lost): its last evening, then its last screen. ----
  const ending = createTownEnding({
    view: cityView, content, townKey: mission.townKey, missionId: mission.id, language: () => settings.language,
    root, pictureHost: element("picture"), pictureAsked: params.picture,
    lessMovement: () => settings.calm,
    tileToClient: (x, y) => view.tileToClient(x, y),
    camera: {
      at: () => {
        const at = view.cameraPose();
        return { x: at.x, y: at.y };
      },
      moveTo: (x, y) => view.setCamera({ x, y }),
      stepBack: () => view.stepZoom(1),
    },
    async close() {
      loop.setPaused(true);
      follow(null);
      ui.unmount();
      drawPreview(view, null);
      view.setReach(null);
      view.setMarks(null);
      view.setLevelLines(false);
      // The town as it ended, in the turn of its autosaves; every earlier save stays.
      return !mayReplaceSaves || !maySave(crash) || autosaver.flush();
    },
    covered: () => loop.stop(),
    leave: start.leave,
  });
  // Not inside the step that lost it: the interface hears of the step first.
  loop.onEvent("townLost", () => {
    loop.setPaused(true);
    window.setTimeout(() => void ending.begin(true).catch(halt), 0);
  });

  // ---- When something breaks: stop, write nothing more, offer the last save (FR-SAVE-13). ----
  const halt = (error: unknown): void => {
    if (failure !== null) return;
    failure = error instanceof Error ? error.message : String(error);
    const code = crashCodeOf(error);
    crash = crashNext(crash, {
      kind: "failed",
      facts: {
        code, gameVersion: __BUILD_ID__, contentVersion: cityView.contentVersion, mapId: cityView.mapId, missionId: cityView.missionId,
        seed: cityView.seed, tick: cityView.tick, commands: cityView.commandLog,
      },
    });
    loop.stop();
    loop.setPaused(true);
    console.error(error);
    showCrash(code, null);
  };
  /** The card of a stopped game: what happened, the two ways on (FR-SAVE-13), and what the report holds or what became of it. */
  const showCrash = (code: string, said: string | null): void => {
    const reload: NoticeAction = {
      label: t("crash.action.reloadLastSave"), id: "crash-reload",
      run() {
        // The newest save, whatever the address says.
        if (start.leave({ kind: "continue" })) return;
        // The tab keeps no note for the next start: the address alone must not ask for a new city.
        const next = new URL(window.location.href);
        next.searchParams.delete("new");
        window.location.replace(next);
      },
    };
    const report: NoticeAction = {
      label: t("crash.action.saveReport"), id: "crash-report",
      run() {
        if (crash.phase === "running") return;
        browserFiles().save(REPORT_FILE, crashReportFile(crash.facts)).catch(() => false).then((handed) => {
          if (handed === null) return;
          if (handed) crash = crashNext(crash, { kind: "reportSaved" });
          showCrash(code, handed ? t("ui.crash.report.saved", { file: REPORT_FILE }) : t("ui.crash.report.failed"));
        }, () => undefined);
      },
    };
    showNotice(noticeCard, { text: t(code), detail: said ?? t("ui.crash.report.contents"), actions: [reload, report] });
  };
  loop.onError(halt);
  // A stopped game draws no more frames; a turned phone or another window size would leave it black.
  window.addEventListener("resize", () => {
    if (failure === null) return;
    window.requestAnimationFrame(() => {
      try {
        view.render(1);
      } catch {
        // What stopped the game may stop this too: the card is what matters.
      }
    });
  });

  // ---- The browser took the graphics context (NFR-REL-02): the town waits, and the picture is made again from it. ----
  let stoodForPicture = false;
  let pictureTimer = 0;
  view.onContext((news) => {
    window.clearTimeout(pictureTimer);
    if (failure !== null) return;
    if (news === "restored") {
      pictureProblem = null;
      refreshNotice();
      touched();
      // It goes on by itself only if it was this that stopped it, and not under a menu opened meanwhile.
      if (stoodForPicture && !ui.modalOpen()) loop.setPaused(false);
      stoodForPicture = false;
      return;
    }
    if (!loop.paused) {
      stoodForPicture = true;
      loop.setPaused(true);
    }
    pictureProblem = "ui.picture.lost";
    showNotice(noticeCard, { text: t(pictureProblem) });
    pictureTimer = window.setTimeout(() => {
      pictureProblem = "ui.picture.gone";
      showNotice(noticeCard, {
        text: t(pictureProblem),
        actions: [{
          label: t("ui.picture.reopen"), id: "picture-reopen",
          run: () => void autosaver.flush().finally(() => start.leave({ kind: "continue" })),
        }],
      });
    }, PICTURE_BACK_MS);
  });

  loop.onEvent("roadsChanged", () => {
    drawPreview(view, shownPreview);
  });
  // What changes the overview and the layers between two days: what was built, cleared or burnt.
  let overviewDay = -1;
  for (const kind of ["roadsChanged", "buildingAdded", "buildingRemoved", "buildingBurnt", "buildingCollapsed", "buildingRebuilt", "fireStarted", "fireOut", "floodChanged", "floodForecast"] as const) {
    loop.onEvent(kind, () => overview.touched());
  }
  let animationMs = 0;
  const followedAt = { x: 0, y: 0 };
  let carried = 0;
  loop.onEvent("goodsStored", (event) => {
    carried += event.amount;
  });
  // The Council's grain is reported as stored goods too (just after this event), and no carter brought it.
  loop.onEvent("councilGrain", (event) => {
    carried -= event.amount;
  });
  const slowWatch = createSlowWatch();
  let framesDrawn = 0;
  loop.onCommandResults(touched);
  document.addEventListener("visibilitychange", () => slowWatch.broken());
  loop.onFrame((info) => {
    try {
      if (!info.paused) playedMs += Math.min(info.realDeltaMs, 1000);
      // Ripples and strides stand still with the town (long frames do not jump them).
      if (!info.paused) animationMs += Math.min(info.realDeltaMs, 100);
      view.setFixedTime(animationMs / 1000);
      if (following?.kind === "walker") {
        const slot = cityView.walkers.slotOf(following.id);
        if (slot < 0) follow(null);
        else {
          const from = cityView.walkers.fromTile[slot] ?? 0;
          const to = cityView.walkers.toTile[slot] ?? from;
          const share = ((cityView.walkers.progress[slot] ?? 0) + info.alpha) / content.walkers.ticksPerTile;
          const at = (a: number, b: number): number => a + (b - a) * Math.min(1, share);
          keepInView({ x: at(from % width, to % width), y: at(Math.floor(from / width), Math.floor(to / width)) });
        }
      }
      if (following?.kind === "building" && following.resident !== undefined) {
        // Indoors the view waits at the door; it lets go when the person has moved out.
        const where = view.residentPlace(following.id, following.resident, info.alpha, followedAt);
        if (where === "gone") follow(null);
        else if (where === "seen") keepInView({ x: followedAt.x - 0.5, y: followedAt.y - 0.5 });
      }
      // The edge of the window moves the view, and an open window stops whatever moves it.
      router.frame();
      // The view may have moved under a resting pointer (keys, the wheel, the edge): the ghost follows.
      router.reaim();
      // The pointer says when it would drag the view (the space bar held, a drag going on): style.css draws it.
      if (canvas.dataset["grab"] !== router.grab) canvas.dataset["grab"] = router.grab;
      signPointer.frame();
      const overCaravan = !tools.controller.inHand && view.signs.visitorsAt(router.pointer.x, router.pointer.y, 0);
      const overSign = signPointer.onSign || overCaravan || (!tools.controller.inHand && overHippos()) ? "yes" : "no";
      if (canvas.dataset["sign"] !== overSign) canvas.dataset["sign"] = overSign;
      music.setMood(townMood.look().mood);
      music.setPaused(info.paused);
      music.setDucked(voice.facts().sound === "spoken"); // the herald's words come first
      voice.frame(); // voice: the queue's time is the real time, also while the town stands
      const today = Math.floor(cityView.tick / content.calendar.ticksPerDay);
      if (today !== overviewDay) {
        overviewDay = today;
        overview.touched();
      }
      overview.frame();
      const hidden = document.visibilityState === "hidden";
      // A page that lives faster draws a running town now and then; a standing one is drawn as ever.
      if (fast !== null && !info.paused ? fast.drawsNow() && !hidden : drawRate.draws(fast === null ? info.nowMs : browserClock.now(), { paused: info.paused, hidden, moving: view.moving })) {
        view.render(info.alpha);
        framesDrawn += 1;
      }
      if (info.paused || hidden || view.contextLost) slowWatch.broken();
      else if (slowWatch.frame(info.realDeltaMs) && params.offersFast) settings.pictureIsSlow();
      if (mayReplaceSaves) autosaver.onFrame(fast === null ? info.nowMs : browserClock.now(), info.paused);
      if (ending.state === "none") session.onFrame(); // the yearly checkpoint; a lost town gets none
    } catch (error) {
      halt(error);
    }
  });

  // ---- A new version of the game: save, then reload (INF-M4). ----
  let stageNewVersion = (): void => undefined;
  void update.then((app) => {
    app.setSaveBeforeUpdate(async () => {
      if (!(await autosaver.flush())) throw new Error("the city was not saved");
    });
    let tell: ((state: NewVersionState | null) => void) | null = null;
    const now = ({ needRefresh, applying, error }: AppUpdate["state"]): NewVersionState | null =>
      !needRefresh ? null : applying ? "saving" : error === null ? "ready" : "failed";
    app.onChange((state) => tell?.(now(state)));
    stageNewVersion = () => tell?.("ready");
    connectNewVersion({
      subscribe(listener) {
        tell = listener;
        listener(now(app.state));
        return () => {
          tell = null;
        };
      },
      apply: () => void app.apply(),
    });
  });

  let ready = false;
  if (params.debug) {
    const countKinds = (): Record<string, number> => {
      const counts: Record<string, number> = {};
      const { buildings } = cityView;
      for (let slot = 0; slot < buildings.slots; slot++) {
        const id = buildings.alive[slot] === 1 ? content.buildings[buildings.kind[slot] ?? -1]?.id : undefined;
        if (id !== undefined) counts[id] = (counts[id] ?? 0) + 1;
      }
      return counts;
    };
    const countFire = (): GameDebug["fire"] => {
      const { buildings } = cityView;
      let burning = 0;
      let marked = 0;
      let rubble = 0;
      for (let slot = 0; slot < buildings.slots; slot++) {
        if (buildings.alive[slot] !== 1) continue;
        if (buildings.ruin[slot] === RUIN_RUBBLE) rubble += 1;
        else if ((buildings.burnDays[slot] ?? 0) > 0) burning += 1;
        else if (buildings.fireMarked(slot)) marked += 1;
      }
      return { burning, marked, rubble };
    };
    const goodsInStores = (): number => {
      const { buildings } = cityView;
      let total = 0;
      for (let slot = 0; slot < buildings.slots; slot++) {
        if (buildings.alive[slot] === 1 && content.buildings[buildings.kind[slot] ?? -1]?.role === "storage") total += buildings.stockTotal(slot);
      }
      return total;
    };
    const walkerTiles = (): GameDebug["walkerTiles"] => {
      const { walkers } = cityView;
      const out: { kind: string; x: number; y: number }[] = [];
      for (let slot = 0; slot < walkers.slots; slot++) {
        if (walkers.alive[slot] !== 1) continue;
        const tile = walkers.toTile[slot] ?? 0;
        out.push({ kind: content.walkers.kinds[walkers.kind[slot] ?? -1]?.id ?? "", x: tile % width, y: Math.floor(tile / width) });
      }
      return out;
    };
    const debug: GameDebug = {
      get ready() { return ready; },
      get error() { return failure; },
      get tick() { return cityView.tick; },
      get date() {
        const date = cityView.date();
        return { year: date.yearIndex + 1, month: date.monthIndex, day: date.dayIndex + 1 };
      },
      get funds() { return cityView.funds; },
      get population() { return cityView.city().population; },
      get buildings() { return cityView.buildings.count; },
      get buildingsByKind() { return countKinds(); },
      get walkers() { return cityView.walkers.count; },
      get walkerTiles() { return walkerTiles(); },
      get lastRefusal() { return lastRefusal; },
      get goodsStored() { return goodsInStores(); },
      get goodsCarried() { return carried; },
      get waterAboveLow() { return cityView.flood.levelFp / 1024 - cityView.flood.lowWaterLevel; },
      get paused() { return loop.paused; },
      get speed() { return loop.speed; },
      get effectiveSpeed() { return loop.effectiveSpeed; },
      get hashChecks() { return view.stats.hashChecks; },
      get hashFailures() { return view.stats.hashFailures; },
      get demolishHighlights() { return view.stats.demolishShown; },
      get reachShown() { return view.stats.reachRects; },
      get marksShown() { return view.stats.markedTiles; },
      get markShown() { return view.stats.markShown; },
      get levelLines() { return view.stats.levelLines; },
      get following() { return following; },
      get camera() { return { x: view.stats.cameraX, y: view.stats.cameraY }; },
      get pose() { return viewPort.camera(); },
      get draft() { return router.draft; },
      get fingers() { return router.fingers; },
      get tool() { return tools.controller.tool.kind; },
      get scrollGesture() { return settings.input.scrollGesture; },
      get edgeScroll() { return settings.input.edgeScroll; },
      get panPace() { return settings.input.panPace; },
      get edge() { return router.edge; },
      get overview() { return overview.facts(); },
      get hippos() { return { at: hippoPen.at, doing: view.hippos.doing }; },
      get cordShown() { return view.stats.cordShown; },
      get layerDrawn() { return { tiles: view.stats.layerTiles, plates: view.stats.layerPlates, walks: view.stats.walkLines }; },
      get grab() { return router.grab; },
      get ghostWarning() { return view.stats.ghostWarning; },
      get fire() { return countFire(); },
      get picture() {
        const { renderWidth, renderHeight, firePieces } = view.stats;
        return { preset: settings.preset, calm, width: renderWidth, height: renderHeight, frames: framesDrawn, firePieces, lost: view.contextLost };
      },
      get people() {
        const { walkerInstances, townspeople, figures, figurePixels, peopleMs, cpuFrameMs, drawCalls, triangles } = view.stats;
        return { walkers: walkerInstances, townspeople, figures, figurePixels, peopleMs, cpuFrameMs, drawCalls, triangles };
      },
      get missionStatus() { return cityView.mission.status; },
      get townStage() { return cityView.trouble.stage; },
      get question() { return { open: cityView.mission.question(), ...cityView.mission.questions }; },
      get caravan() { return { here: cityView.mission.visitors(), treat: cityView.mission.treat(), callers: cityView.mission.callers() }; },
      get guests() { return { here: cityView.mission.guests(), peoples: cityView.mission.peoples(), gift: cityView.mission.guestGift(), saplings: cityView.mission.saplings() }; },
      get fewMonthsLeft() { return cityView.trouble.fewMonthsLeft; },
      get ending() { return ending.state; },
      get savesWritten() { return savesWritten; },
      get savedTick() { return savedTick; },
      openedTick,
      saveEveryMs: AUTOSAVE_TUNABLES.runningIntervalMs,
      tickMs: content.calendar.tickMs,
      get missingModels() { return view.info.missingModels; },
      entry,
      continued,
      get voice() { return { ...voice.facts(), unlocked: voiceOutput.unlocked, ...voiceOutput.stats }; },
      get music() { return { ...music.facts(), causes: townMood.look().causes }; },
      openedFrom: opened?.slotId ?? null,
      saveFolder: start.city.folder,
      openedHash: city.hash(), // the clock has not started yet
      hash: () => city.hash(),
      tileToClient: (x, y) => view.tileToClient(x, y),
      marksInView: () => {
        const bounds = canvas.getBoundingClientRect();
        const found = { now: 0, roadFirst: 0 };
        if (shownMarks === null) return found;
        for (let tile = 0; tile < shownMarks.length; tile++) {
          const mark = shownMarks[tile] ?? 0;
          if (mark === 0) continue;
          const at = view.tileToClient(tile % width, Math.floor(tile / width));
          if (at.x < bounds.left || at.x > bounds.right || at.y < bounds.top || at.y > bounds.bottom) continue;
          if (mark > 3) found.roadFirst += 1;
          else found.now += 1;
        }
        return found;
      },
      personAt: (x, y) => view.personAt(x, y),
      signs: () => view.signs.all(),
      stageNewVersion: () => stageNewVersion(),
      drawCoarsely(on) {
        coarse = on;
        applyQuality();
        touched();
      },
      fast: fast === null || params.fast === null ? null : {
        factor: params.fast.factor,
        counts: fast.counts,
        runUntil: createRunUntil({
          loop, guidance: () => newestGuidance, month: () => cityView.date().yearIndex * 100 + cityView.date().monthIndex, status: () => cityView.mission.status,
          held: () => ui.modalOpen() || newestGuidance?.letter?.open === true, now: () => browserClock.now(),
        }),
        commands: () => cityView.commandLog.map(({ tick, seq, command }) => ({ tick, seq, command })),
      },
    };
    (window as { __game?: GameDebug }).__game = Object.freeze(debug);
  }

  await view.ready;
  if (loadProblem !== null) saveProblem = t(loadProblem);
  drawPreview(view, null);
  refreshNotice();
  ready = true;
  // The save of a town that was lost opens on its last screen: there is nothing left to run.
  const lostBefore = cityView.mission.status === "lost";
  if (lostBefore) loop.setPaused(true);
  loop.start();
  return {
    shown() {
      if (lostBefore) ending.begin(false).catch(halt);
    },
  };
}
