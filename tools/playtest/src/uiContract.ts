// THE ONE PLACE that knows what the page looks like from outside: selectors, the dock
// category of every tool, and the names of the read-only debug handle. When a build differs
// from what is written here, fix this file and nothing else. `pnpm --filter @rc/playtest
// selfcheck` proves it against the build of this checkout.
//
// Where it comes from: the panels in `packages/ui/src/components`, the page in
// `apps/game/index.html`, the handle `GameDebug` in `apps/game/src/game.ts`.

/** The map canvas: what a click on a tile must reach. */
export const MAP_SURFACE = "#view";

/** Controls and panels by the short name the helpers use. */
export const CONTROLS = {
  // Time control. "pause" turns the pause on and off; a speed button also ends a pause.
  pause: '[data-time="pause"]',
  speed1: '[data-time="1"]',
  speed2: '[data-time="2"]',
  speed4: '[data-time="4"]',
  /** Only while the machine stays behind the chosen speed. */
  effectiveSpeed: '[data-value="effective-speed"]',
  // Building.
  dock: '[data-testid="build-dock"]',
  tray: '[data-testid="build-tray"]',
  /** Above the dock while a tool is in hand: its name and price. The tray folds when a card is taken. */
  inHand: '[data-testid="hand-chip"]',
  demolish: '[data-testid="dock-demolish"]',
  /** Beside the pointer while a tool is in hand: the price, the refund, or why it would be refused. */
  hint: '[data-testid="pointer-hint"]',
  /** After a refused action, for 4 seconds; it takes the place of the hint. */
  refusal: '[data-testid="refusal-message"]',
  /** For 20 seconds after a placement. */
  undo: '[data-testid="undo-chip"]',
  // Demolish confirmation: asked for lived-in houses and for more than eight buildings.
  confirm: '[data-testid="confirm-dialog"]',
  confirmAccept: '[data-testid="confirm-accept"]',
  confirmDecline: '[data-testid="confirm-decline"]',
  // Inspector.
  inspector: '[data-testid="inspector"]',
  inspectorReason: '[data-testid="inspector-reason"]',
  inspectorClose: '[data-testid="inspector-close"]',
  inspectorDemolish: '[data-testid="inspector-action-demolish"]',
  inspectorFollow: '[data-testid="inspector-action-follow"]',
  // Top bar.
  funds: '[data-value="funds"]',
  population: '[data-value="population"]',
  vacancy: '[data-value="vacancy"]',
  food: '[data-value="food"]',
  harvest: '[data-value="harvest"]',
  mood: '[data-value="mood"]',
  // The goals are buttons; in a narrow window one summary stands for all of them.
  goalPopulation: '[data-goal="population-0"]',
  goalBarley: '[data-goal="stock-1"]',
  goalSummary: '[data-goals="summary"]',
  // Cards of the page itself.
  /** A save that did not work, or a stopped game. */
  notice: "#notice",
  // Guidance.
  /** The one-line guide under the goals: the next step and the steps done. */
  guide: '[data-testid="guide"]',
  /** The Council's letter at the start of a mission, its button, and the way back to it. */
  letter: '[data-testid="mission-letter"]',
  letterBegin: '[data-testid="letter-begin"]',
  letterReopen: '[data-testid="letter-reopen"]',
  /** The Herald: the cards on the left, the bell and the log it opens. */
  heraldCard: '[data-testid="herald-card"]',
  heraldBell: '[data-testid="herald-bell"]',
  heraldLog: '[data-testid="herald-log"]',
  /** The name of a landmark under the pointer, such as the valley's entry. */
  placeLabel: '[data-testid="place-label"]',
  /** A new version of the game is ready. */
  update: '[data-testid="update-card"]',
  // The menu of the running game: its button in the top bar. Escape closes it; no key opens it.
  menuButton: '[data-testid="menu-button"]',
  menu: '[data-testid="game-menu"]',
  menuResume: '[data-testid="menu-resume"]',
  menuSaveAs: '[data-testid="menu-save-as"]',
  menuQuickSave: '[data-testid="menu-quick-save"]',
  menuQuickLoad: '[data-testid="menu-quick-load"]',
  menuSaves: '[data-testid="menu-saves"]',
  menuKeepCopy: '[data-testid="menu-keep-copy"]',
  menuSettings: '[data-testid="menu-settings"]',
  menuTitle: '[data-testid="menu-title"]',
  // The Almanac ("how the town works"): its "?" button in the top bar, its entry in the menu, the sheet and its close
  // button. The key H opens and closes it; Escape closes it. A section's row, an entry and a "how it works" link carry
  // their ids: `[data-testid="book-section"][data-section=...]`, `[data-testid="book-entry"][data-entry=...]`.
  bookButton: '[data-testid="book-button"]',
  menuBook: '[data-testid="menu-book"]',
  book: '[data-testid="ref-book"]',
  bookClose: '[data-testid="book-close"]',
  /** In a building's panel: opens the book at that building's entry. */
  inspectorBook: '[data-testid="inspector-book"]',
  /** The name of a save: the field (it holds the in-game date, selected), "back" and "save". */
  saveName: '[data-testid="save-name"]',
  saveNameField: '[data-testid="save-name-field"]',
  saveNameCancel: '[data-testid="save-name-cancel"]',
  saveNameAccept: '[data-testid="save-name-accept"]',
  /** The question before a quick load (the menu's entry, or Ctrl+L). */
  quickLoad: '[data-testid="quick-load-confirm"]',
  quickLoadStay: '[data-testid="quick-load-stay"]',
  quickLoadAccept: '[data-testid="quick-load-accept"]',
  /** Under the top bar after a save the player asked for, and after any save that failed; data-tone is "done" or "failed". */
  saveNotice: '[data-testid="save-notice"]',
  saveNoticeAction: '[data-testid="save-notice-action"]',
  saveNoticeClose: '[data-testid="save-notice-close"]',
  // The saves list, from the menu or from the title. A row and its buttons carry the id of
  // the save: `saveRowSelector(id)`, `saveButtonSelector("load" | "export" | "delete", id)`.
  saves: '[data-testid="saves-screen"]',
  savesClose: '[data-testid="saves-close"]',
  savesImport: '[data-testid="saves-import"]',
  savesEmpty: '[data-testid="saves-empty"]',
  /** "Where your saves are kept", until it is put away. */
  savesNotice: '[data-testid="saves-notice"]',
  savesNoticeDismiss: '[data-testid="saves-notice-dismiss"]',
  /** The question before a save is deleted. */
  savesConfirm: '[data-testid="saves-confirm"]',
  savesConfirmKeep: '[data-testid="saves-confirm-keep"]',
  savesConfirmDelete: '[data-testid="saves-confirm-delete"]',
  // The title: what a player's bare address opens. The runner's address skips it; `title=1` shows it.
  title: '[data-testid="title-screen"]',
  /** There only when a save can be continued; it names the town and the in-game date. */
  titleContinue: '[data-testid="title-continue"]',
  titleNew: '[data-testid="title-new"]',
  titleLoad: '[data-testid="title-load"]',
  /** Offered once mission 1 is won. */
  titleMission2: '[data-testid="title-mission-m02_clay_and_reed"]',
  // The end of a mission: the card and its two answers.
  victory: '[data-testid="victory-card"]',
  victoryStay: '[data-testid="victory-stay"]',
  victoryMoveOn: '[data-testid="victory-move-on"]',
} as const;
export type ControlName = keyof typeof CONTROLS;

/** What `chooseTool` can take, and the dock category that holds its card (null: on the dock itself). */
export const TOOLS = {
  road_dirt: "roads",
  house_lot: "homes",
  well: "water_food",
  flood_plot: "water_food",
  granary: "stores_trade",
  food_stall: "stores_trade",
  watch_post: "care",
  // Mission 2.
  road_paved: "roads",
  garden_bed: "homes",
  palm_row: "homes",
  carrier_station: "water_food",
  reed_camp: "materials_workshops",
  basket_weaver: "materials_workshops",
  clay_pit: "materials_workshops",
  kiln: "materials_workshops",
  goods_yard: "stores_trade",
  trading_court: "stores_trade",
  healer_hut: "care",
  mender_yard: "care",
  steward_hall: "care",
  reckoner_office: "care",
  demolish: null,
} as const;
export type ToolName = keyof typeof TOOLS;

export const categorySelector = (category: string): string => `[data-testid="dock-category-${category}"]`;
export const cardSelector = (tool: string): string => `[data-testid="build-card-${tool}"]`;
export const testIdSelector = (id: string): string => `[data-testid="${id}"]`;
/** A row of the saves list, and one of its three buttons. The ids are the store's: "city-1/manual/4", "city-1/quick/0", "city-1/auto/2". */
export const saveRowSelector = (saveId: string): string => `[data-testid="save-row-${saveId}"]`;
export const saveButtonSelector = (button: "load" | "export" | "delete", saveId: string): string => `[data-testid="save-${button}-${saveId}"]`;
/** Every row of the saves list that is open. */
export const SAVE_ROWS = '[data-testid^="save-row-"]';

/** The read-only debug handle on `window`, there with `?debug=1`. */
export const HANDLE = "__game";

/** Members of the handle that are functions without arguments and only read. Nothing else is ever called without a tile. */
export const READ_CALLS = ["hash"] as const;

/** The members that a log line and a report name, in this order. `facts().raw` has the others. */
export const FACT_NAMES = [
  "tick", "date", "funds", "population", "buildings", "walkers", "goodsStored", "paused", "speed", "lastRefusal", "continued", "error", "hash",
] as const;
export type FactName = (typeof FACT_NAMES)[number];
