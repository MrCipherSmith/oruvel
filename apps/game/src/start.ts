// The game's page from its first moment (FR-SAVE-01): what a player sees first is the title,
// with "Continue" when there is a save; from it a city is opened and `game.ts` takes over.
// This file decides which city that is and owns everything that outlives one city: the save
// store, the mission's data, and the way from a running game to another start of the page.
//
// What the start opens is `planStart` of `saves/startPlan.ts`: the title for a player's bare
// address; the newest save or a new city, without the title, for the addresses of the
// browser checks (`new=1`, `debug=1`); and whatever the running game asked for just before
// it reloaded the page (a save from its menu, the title).

import { loadBaseContent, loadMusic, loadMusicFiles, loadVoice, loadVoiceFiles } from "@rc/content";
import { browserVoiceOptions } from "@rc/audio";
import { MissionFilesError, createIndexedDbStorage, createFileStorage, createSaveService, detectCompression, explainFailure, isPersisted, type LoadedSave, type SaveFailure, type SaveService, type SaveStorage } from "@rc/save";
import type { Sim } from "@rc/sim-core";
import { addTexts, connectControls, connectMapScroll, connectMusic, connectSettings, connectVoice, mountFront, mountTitlePicture, setLanguage, t, type FrontHandle, type FrontScreenName, type PictureScene, type TitlePicture } from "@rc/ui";

import { CAMPAIGN, FIRST_MISSION, missionNames, offeredMissions, readWon } from "./campaign";
import { loadMission, type LoadedMission } from "./mission";
import { browserMusic, sharedContext, type PageMusic } from "./music/music";
import { connectDesktopTexts } from "./desktop/texts";
import { desktopShell } from "./desktop/shell";
import { showNotice } from "./notice";
import { readGameParams } from "./pageMode";
import type { AppUpdate } from "./pwa";
import { browserFiles, browserProtection } from "./saves/browserPorts";
import { folderOf, listCities, nextCityFolder } from "./saves/cities";
import { createFrontBridge, openNewest, type FrontNotice, type Renewal } from "./saves/frontBridge";
import { reviveWithItsMission } from "./saves/revive";
import { leaveIntent, planStart, takeIntent, type IntentStore, type StartIntent } from "./saves/startPlan";
import { SAVE_TUNABLES } from "./saves/tunables";
import { keyList } from "./input/keyList";
import { browserDevice } from "./settings/browserDevice";
import { clearableStorage } from "./settings/clearing";
import { createPageSettings, type PageSettings } from "./settings/pageSettings";
import { createTitleVoice } from "./settings/titleVoice";
import { SETTINGS_WAIT_MS } from "./settings/tunables";
import { startFailureNotice } from "./startFailure";

/** The city `game.ts` is to run. */
export interface OpenedCity {
  readonly missionId: string;
  /** Where the city keeps its saves (`saves/cities.ts`). */
  readonly folder: string;
  /** The save the city comes from, or null: a new city is founded. */
  readonly loaded: LoadedSave<Sim> | null;
  /**
   * False when the saves that are there could not be read for a reason other than damage
   * (they may be from a newer version): a new city must not write over them.
   */
  readonly mayWrite: boolean;
  /** Text key of what went wrong while the saves were read, or null. */
  readonly problem: string | null;
}

/** What `startGame` is handed: everything that was there before the city. */
export interface GameStart {
  readonly mission: LoadedMission;
  readonly saves: SaveService;
  readonly storage: SaveStorage;
  /** The switch on every write of the store; the running game puts its own rule here. */
  readonly gate: { mayWrite: () => boolean };
  readonly city: OpenedCity;
  /** The town was opened by a press on the title in this page, so sound may start at once (FR-AUD-01). */
  readonly afterGesture: boolean;
  /** The music of the page: it began with the title and goes on in the town. */
  readonly music: PageMusic;
  /** The player's settings: one set for the title and every town of the page. */
  readonly settings: PageSettings;
  /** The one context for all sound of the page. Not to be called before a press. */
  readonly soundContext: ReturnType<typeof sharedContext>;
  /** Starts the page again as the intent says. False when that cannot be done; nothing was started then. */
  leave(intent: StartIntent): boolean;
  /** For a mission whose files the site no longer has, because it serves a newer version. */
  readonly renewal: Renewal;
}

/** The title's picture waits so long at most for the list of saves. */
const MENU_WAIT_MS = 1000;

function element(id: string): HTMLElement {
  const found = document.getElementById(id);
  if (found === null) throw new Error(`#${id} is missing.`);
  return found;
}

/** The tab's own storage, or null where a browser keeps it shut. */
function sessionStore(): IntentStore | null {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

export async function startGamePage(update: Promise<AppUpdate>): Promise<void> {
  const params = readGameParams(window.location.search);
  // ---- The settings come before anything that is read or seen ----
  const desktop = desktopShell();
  const storage = clearableStorage(desktop === null ? createIndexedDbStorage() : createFileStorage(desktop.saves));
  const voicePercent = loadVoice().play.defaultVolumePercent;
  const settings = createPageSettings({
    store: storage, device: browserDevice(), asked: { language: params.language, scroll: params.scroll },
    soundDefaults: { musicPercent: loadMusic().play.defaultVolumePercent, voicePercent }, keys: keyList(/Mac|iPhone|iPad/.test(navigator.userAgent)),
  });
  const markPage = (): void => {
    const page = document.documentElement;
    page.dataset["rcCalm"] = settings.calm ? "yes" : "no";
    setLanguage(settings.language);
    page.lang = settings.language;
    document.title = t("ui.page.title");
  };
  // A store that is slow to answer is not waited for: what it kept then comes into force when it comes.
  await Promise.race([settings.read, new Promise((done) => window.setTimeout(done, SETTINGS_WAIT_MS))]);
  markPage();
  settings.onChange(markPage);
  if (desktop !== null) await connectDesktopTexts(desktop, settings);
  const noticeCard = element("notice");
  const root = element("ui-root");
  showNotice(noticeCard, { text: t("ui.page.loading") });
  const intent = takeIntent(sessionStore());
  const plan = planStart(window.location.search, intent);

  // ---- The title's picture: under the title, the saves and the "waking" card, until the town is drawn ----
  let picture: TitlePicture | null = null;
  // Drawing keeps the page busy for a moment: "Continue" is there first.
  let menuFilled = (): void => undefined;
  const afterMenu = new Promise<void>((done) => {
    menuFilled = done;
  });
  const showPicture = (scene: PictureScene): TitlePicture => {
    if (picture === null) picture = mountTitlePicture(element("picture"), { kitUrl: new URL("kit/", document.baseURI).href, asked: params.picture, scene, ...(scene === "waking" ? {} : { after: afterMenu }) });
    else picture.show(scene);
    return picture;
  };
  // A player's start shows it at once; an address of the browser checks that skips the title has none.
  if (plan.kind === "title") showPicture("title");
  else if (intent !== null) showPicture("waking");

  // The calendar is the same in every mission.
  const { calendar } = loadBaseContent();
  const soundContext = sharedContext(() => browserVoiceOptions(0).createContext());
  const music = browserMusic(loadMusic(), loadMusicFiles(), storage, soundContext);
  // For the browser check: the music is there before any town, so it has a handle of its own.
  if (params.debug) Object.defineProperty(window, "__music", { get: () => music.facts() });
  const gate = { mayWrite: (): boolean => true };
  const saves = createSaveService({ storage, compression: detectCompression(), mayWrite: () => gate.mayWrite() });
  connectSettings(settings.settings);
  connectMapScroll(settings.scroll);
  connectControls(settings.controls);
  connectMusic(music);
  connectVoice(createTitleVoice(storage, voicePercent, () => loadVoiceFiles().files.some((file) => file.language === settings.language)));
  const revive = reviveWithItsMission;
  const missions = missionNames;

  const leave = (intent: StartIntent): boolean => {
    // Without the tab's storage only the title can be reached: a bare address opens it anyway.
    if (!leaveIntent(sessionStore(), intent) && intent.kind !== "title") return false;
    // The page starts anew anyway: a version of the game that waits comes with it (D_new_version_by_itself).
    void update.then((app) => app.apply()).catch(() => false).then((applied) => {
      if (!applied) window.location.reload();
    });
    return true;
  };
  const renewal: Renewal = {
    needed: async () => (await update).outdated(),
    async begin(mission) {
      if (!leaveIntent(sessionStore(), { kind: "new", mission })) return false;
      const renewed = await (await update).renew();
      if (!renewed) takeIntent(sessionStore());
      return renewed;
    },
  };

  settings.connectData({
    async count() {
      const [index, kept] = [await saves.list(), desktop === null ? await isPersisted() : null];
      // Files on the player's disk: nobody clears them but the player.
      const isProtected = kept === null ? true : kept.ok ? kept.value : null;
      return index.ok ? { towns: listCities(index.value, calendar, missions).length, saves: index.value.slots.length, protected: isProtected } : null;
    },
    async clear() {
      const mayWrite = gate.mayWrite;
      gate.mayWrite = () => false;
      if (await storage.empty()) return leave({ kind: "title" });
      gate.mayWrite = mayWrite;
      return false;
    },
  });

  let stopNotice = 0;
  const failed = (error: unknown): void => {
    console.error(error);
    showNotice(noticeCard, startFailureNotice());
    // For the harness, which waits for "ready" or a reason.
    (window as { __game?: { ready: boolean; error: string } }).__game ??= { ready: false, error: error instanceof Error ? error.message : String(error) };
  };

  /** The newest save was damaged and an older one is opened: the town says so until its first autosave. */
  const OLDER: string = "ui.saves.continuedOlder";
  let cityOpened = false;
  const begin = async (city: OpenedCity, afterGesture = false): Promise<void> => {
    cityOpened = true;
    window.clearTimeout(stopNotice);
    delete noticeCard.dataset["place"];
    showNotice(noticeCard, { text: t("ui.page.loading") });
    const [{ startGame }, mission] = await Promise.all([import("./game.js"), loadMission(city.missionId)]);
    addTexts(mission.texts);
    const town = await startGame(update, { mission, saves, storage, gate, city, afterGesture, music, settings, soundContext, leave, renewal });
    // The town's first frame is drawn in the coming animation frame, before this is called in it.
    window.requestAnimationFrame(() => {
      picture?.close();
      town.shown();
    });
  };

  // ---- The title and the saves screen ----
  let front: FrontHandle | null = null;
  // A new version that is downloaded while the title is only looked at is taken at once; after
  // the first press the page does not move by itself, and the version comes with the next town.
  let versionWaits = false;
  let pressed = false;
  for (const kind of ["pointerdown", "keydown"] as const) window.addEventListener(kind, () => (pressed = true), { capture: true, once: true });
  const takeVersion = ({ needRefresh, applying }: AppUpdate["state"]): void => {
    versionWaits = needRefresh;
    if (needRefresh && !applying && !pressed && !cityOpened && front !== null) leave({ kind: "title" });
  };
  void update.then((app) => {
    app.onChange(takeVersion);
    takeVersion(app.state);
  }).catch(() => undefined);
  const notify = (notice: FrontNotice | null): void => {
    if (cityOpened) return; // the card is the town's from here on
    window.clearTimeout(stopNotice);
    if (notice === null) return showNotice(noticeCard, null);
    noticeCard.dataset["place"] = "front";
    const { action } = notice;
    showNotice(noticeCard, {
      text: [t(notice.textKey, notice.textParams), ...(notice.nextKey === undefined ? [] : [t(notice.nextKey)])].join(" "),
      ...(action === undefined ? {} : { actions: [{ label: t(action.labelKey), run: () => action.run() }] }),
    });
    stopNotice = window.setTimeout(() => showNotice(noticeCard, null), SAVE_TUNABLES.frontNoticeMs);
  };
  const explain = (failure: SaveFailure): FrontNotice => {
    const text = explainFailure(failure, "load");
    return { tone: "failed", textKey: text.message, nextKey: text.nextStep };
  };
  const showFront = (screen: FrontScreenName, notice: FrontNotice | null = null): void => {
    const bridge = createFrontBridge<Sim>({
      saves, storage, calendar, version: __BUILD_ID__, missions, revive,
      files: browserFiles(),
      protect: desktop === null ? browserProtection : () => Promise.resolve(true),
      offered: async () => offeredMissions(params.allMissions ? CAMPAIGN.map((mission) => mission.id) : await readWon(storage)),
      won: () => readWon(storage),
      prepare: loadMission,
      renewal,
      open(start) {
        // Nothing runs yet: a waiting version is taken now, and opens the town.
        if (versionWaits && leave(start.kind === "loaded" ? { kind: "load", slotId: start.loaded.slotId } : { kind: "new", mission: start.mission ?? FIRST_MISSION })) return;
        front?.unmount();
        front = null;
        root.hidden = true;
        showPicture("waking");
        const loaded = start.kind === "loaded" ? start.loaded : null;
        const missionId = start.kind === "loaded" ? start.loaded.header.missionId : (start.mission ?? FIRST_MISSION);
        begin({ missionId, folder: start.folder, loaded, mayWrite: true, problem: start.kind === "loaded" && start.skipped > 0 ? OLDER : null }, true).catch(failed);
      },
      notify,
    });
    root.hidden = false;
    front = mountFront(root, bridge, { screen, picture: showPicture(screen === "title" ? "title" : "sheet") });
    notify(notice);
    // A store that does not answer (a browser may ask the player first) does not hold the picture up.
    window.setTimeout(menuFilled, MENU_WAIT_MS);
    void bridge.idle().then(menuFilled);
    // The game's own code and the first mission are fetched while the title is read, so that a
    // press does not wait for them. A later mission is fetched when its town is opened.
    void import("./game.js").catch(() => undefined);
    void loadMission(FIRST_MISSION).catch(() => undefined);
  };

  switch (plan.kind) {
    case "title":
      return showFront("title");
    case "new": {
      const missionId = plan.mission;
      try {
        await loadMission(missionId);
      } catch (error) {
        // Without a network a later mission may not be there yet: the title says so, and offers it again.
        if (missionId === FIRST_MISSION || !(error instanceof MissionFilesError)) throw error;
        console.error(error);
        return showFront("title", { tone: "failed", textKey: "ui.title.mission.notFetched", nextKey: "save.next.connect" });
      }
      // The folder of builds before the title, and of the address `new=1`: the mission's own id.
      const fixedFolder = missionId;
      if (plan.fixedFolder) return begin({ missionId, folder: fixedFolder, loaded: null, mayWrite: true, problem: null });
      const index = await saves.list();
      // A store that does not answer: the city is founded all the same, and says that it is not saved.
      if (!index.ok) return begin({ missionId, folder: fixedFolder, loaded: null, mayWrite: false, problem: index.reason });
      return begin({ missionId, folder: nextCityFolder(index.value), loaded: null, mayWrite: true, problem: null });
    }
    case "load": {
      const answer = await saves.loadOrOffer(plan.slotId, revive);
      if (!answer.ok) return showFront("saves", explain(answer));
      if (answer.value.loaded === null) {
        // The running game opened this save once before it left; if it does not open now, the list says why.
        return showFront("saves", explain(answer.value.failure));
      }
      return begin({ missionId: answer.value.loaded.header.missionId, folder: folderOf(plan.slotId), loaded: answer.value.loaded, mayWrite: true, problem: null });
    }
    case "continue": {
      const index = await saves.list();
      const newest = index.ok ? await openNewest(saves, listCities(index.value, calendar, missions), revive) : { loaded: null, failure: index, skipped: 0 };
      if (newest.loaded !== null) {
        return begin({ missionId: newest.loaded.header.missionId, folder: folderOf(newest.loaded.slotId), loaded: newest.loaded, mayWrite: true, problem: newest.skipped > 0 ? OLDER : null });
      }
      if (plan.otherwise === "title") return showFront("title", newest.failure === null ? null : explain(newest.failure));
      return begin({ missionId: FIRST_MISSION, folder: FIRST_MISSION, loaded: null, mayWrite: newest.failure === null, problem: newest.failure?.reason ?? null });
    }
  }
}
