// The settings of the page (FR-SET-01, FR-SET-02; D_settings_and_report): made by `start.ts`
// before anything is shown and there for as long as the page is, so the title and the town have
// the same ones. It reads what was kept, applies a change at once, tells whoever draws, and
// keeps it in the profile store. It touches no page itself: what the browser knows and does
// comes in through `SettingsDevice`, so the tests run it without one.

import { loadMessages, type MessageShows } from "@rc/content";
import type { KeyRow, KeptData, Language, MapScrollBridge, ControlsBridge, ControlsSnapshot, MapScrollChoice, PicturePreset, HintsSetting, HomeScreenWay, SettingsBridge, SettingsSnapshot, UiScale } from "@rc/ui";
import type { GameViewQuality } from "@rc/render-babylon";

import { DEFAULT_INPUT_SETTINGS, type InputSettings } from "../input/tunables";
import { keepInputSettings, readInputSettings, type InputSettingsStore } from "../input/settings";
import {
  DEFAULT_HINTS, DEFAULT_LANGUAGE, DEFAULT_PICTURE, DEFAULT_SCALE, HINTS_KEY, INTERFACE_SETTINGS_KEY, LANGUAGE_KEY, MESSAGES_SETTINGS_KEY, PICTURE_SETTINGS_KEY, hintsFrom, keep, languageFrom,
  pictureFrom, readKept, scaleFrom, subjectsFrom, type PictureSettings, type SubjectsShown,
} from "./kept";
import { qualityOf, roomFor, shownScale, type DeviceFacts } from "./picture";

/** What the browser says about the device and the window now, and what it does when asked. */
export interface SettingsDevice {
  facts(): DeviceFacts & {
    /** The player's system asks for less movement. */
    readonly lessMovement: boolean;
    readonly finePointer: boolean;
    readonly fullScreen: boolean | null;
    readonly homeScreen: HomeScreenWay | null;
    readonly box: { readonly width: number; readonly height: number };
    readonly shape: "full" | "low" | "tall";
  };
  setFullScreen(on: boolean): void;
  putOnHomeScreen(): void;
  /** Calls back when any of the facts may have changed. */
  onChange(listener: () => void): void;
}

/** What "data" counts and clears; known once the mission's data is there. */
export interface DataPort {
  count(): Promise<KeptData | null>;
  /** False when it did not work. On success the page starts again by itself. */
  clear(): Promise<boolean>;
}

export interface PageSettingsOptions {
  readonly store: InputSettingsStore;
  readonly device: SettingsDevice;
  /** What the address says for this visit; it wins and is not kept. */
  readonly asked: { readonly language: Language | null; readonly scroll: MapScrollChoice | null };
  readonly soundDefaults: SettingsSnapshot["soundDefaults"];
  readonly keys: readonly KeyRow[];
}

export interface PageSettings {
  /** Resolves when what was kept has been read and applied. */
  readonly read: Promise<void>;
  readonly settings: SettingsBridge;
  readonly scroll: MapScrollBridge;
  readonly controls: ControlsBridge;
  readonly input: InputSettings;
  readonly language: Language;
  readonly calm: boolean;
  readonly preset: PicturePreset;
  readonly quality: GameViewQuality;
  /** How a subject of the Herald's messages comes (data/messages.json). */
  subjectShows(id: string): MessageShows;
  /** After every change, with everything already in force. Returns "stop". */
  onChange(listener: () => void): () => void;
  /** The picture has stayed slow: offers the fast one, unless it is on or was offered before. */
  pictureIsSlow(): void;
  connectData(port: DataPort): void;
}

export function createPageSettings({ store, device, asked, soundDefaults, keys }: PageSettingsOptions): PageSettings {
  let input: InputSettings = DEFAULT_INPUT_SETTINGS;
  let picture: PictureSettings = DEFAULT_PICTURE;
  let scale: UiScale = DEFAULT_SCALE;
  let chosenLanguage: Language | null = null;
  let subjects: SubjectsShown = {};
  let hints: HintsSetting = DEFAULT_HINTS;
  // The address holds until the player says something else.
  let askedScroll = asked.scroll;
  let askedLanguage = asked.language;
  let data: DataPort | null = null;
  let kept: KeptData | null = null;
  let clearing: SettingsSnapshot["clearing"] = "no";
  let offerFast = false;
  /** Parts the player has changed: an answer of the store that comes late does not undo them. */
  const touched = new Set<"input" | "picture" | "interface" | "language" | "messages" | "hints">();

  const listeners = new Set<() => void>();
  const inputNow = (): InputSettings => (askedScroll === null ? input : { ...input, scrollGesture: askedScroll });
  const languageNow = (): Language => askedLanguage ?? chosenLanguage ?? DEFAULT_LANGUAGE;
  const calmNow = (): boolean => picture.calm ?? device.facts().lessMovement;
  const subjectShows = (id: string): MessageShows => subjects[id] ?? loadMessages().subjects.find((subject) => subject.id === id)?.shows ?? "card";
  const edgeAndPace = (): ControlsSnapshot => ({ edgeScroll: input.edgeScroll, pace: input.panPace });

  const snapshot = (): SettingsSnapshot => {
    const { finePointer, fullScreen, homeScreen, box, shape } = device.facts();
    const room = roomFor(box, shape);
    const usual = DEFAULT_INPUT_SETTINGS;
    return {
      preset: picture.preset, calm: calmNow(), fullScreen,
      scale, shownScale: shownScale(scale, room), roomFor: room,
      language: languageNow(), finePointer, homeScreen, hints,
      messages: loadMessages().subjects.map(({ id, danger }) => ({ id, danger, shows: subjectShows(id) })),
      changed: {
        picture: picture.preset !== DEFAULT_PICTURE.preset || picture.calm !== null,
        interface: scale !== DEFAULT_SCALE || (finePointer && (inputNow().scrollGesture !== usual.scrollGesture || input.edgeScroll !== usual.edgeScroll)),
        messages: Object.keys(subjects).length > 0 || !hints.on,
        controls: input.panPace !== usual.panPace,
      },
      soundDefaults, kept, clearing, offerFast,
    };
  };
  const changed = (): void => {
    for (const listener of [...listeners]) listener();
  };
  /** A bridge's `subscribe`: the value now, and after every change. */
  const told = <T>(value: () => T) => (listener: (now: T) => void): (() => void) => {
    const tell = (): void => listener(value());
    listeners.add(tell);
    tell();
    return () => void listeners.delete(tell);
  };

  const setInput = (change: Partial<InputSettings>): void => {
    touched.add("input");
    if (change.scrollGesture !== undefined) askedScroll = null;
    input = { ...input, ...change };
    keepInputSettings(store, input);
    changed();
  };
  const setPicture = (change: Partial<PictureSettings>): void => {
    touched.add("picture");
    picture = { ...picture, ...change };
    keep(store, PICTURE_SETTINGS_KEY, { ...picture });
    changed();
  };
  const setScale = (next: UiScale): void => {
    touched.add("interface");
    scale = next;
    keep(store, INTERFACE_SETTINGS_KEY, { scale });
    changed();
  };

  const setSubjects = (shows: SubjectsShown): void => {
    touched.add("messages");
    // Through the reader: what is as the data says is not kept.
    subjects = subjectsFrom({ shows });
    keep(store, MESSAGES_SETTINGS_KEY, { shows: { ...subjects } });
    changed();
  };
  const setHints = (change: Partial<HintsSetting>): void => {
    touched.add("hints");
    hints = { ...hints, ...change };
    keep(store, HINTS_KEY, { on: hints.on, seen: [...hints.seen] });
    changed();
  };

  device.onChange(changed);
  const read = Promise.all([readInputSettings(store), readKept(store, PICTURE_SETTINGS_KEY), readKept(store, INTERFACE_SETTINGS_KEY), readKept(store, LANGUAGE_KEY), readKept(store, MESSAGES_SETTINGS_KEY), readKept(store, HINTS_KEY)])
    .then(([keptInput, keptPicture, keptInterface, keptLanguage, keptMessages, keptHints]) => {
      if (!touched.has("input")) input = keptInput;
      if (!touched.has("picture")) picture = pictureFrom(keptPicture);
      if (!touched.has("interface")) scale = scaleFrom(keptInterface);
      if (!touched.has("language")) chosenLanguage = languageFrom(keptLanguage);
      if (!touched.has("messages")) subjects = subjectsFrom(keptMessages);
      if (!touched.has("hints")) hints = hintsFrom(keptHints);
      changed();
    });

  return {
    read,
    get input() { return inputNow(); },
    get language() { return languageNow(); },
    get calm() { return calmNow(); },
    get preset() { return picture.preset; },
    get quality() { return qualityOf(picture.preset, device.facts()); },
    subjectShows,
    onChange(listener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    pictureIsSlow() {
      if (picture.preset === "fast" || picture.fastOffered || offerFast) return;
      offerFast = true;
      // Kept as soon as it is shown: a page closed without an answer has been asked all the same.
      setPicture({ fastOffered: true });
    },
    connectData(port) {
      data = port;
    },
    scroll: { subscribe: told(() => inputNow().scrollGesture), set: (scrollGesture) => setInput({ scrollGesture }) },
    controls: {
      keys,
      subscribe: told(edgeAndPace),
      setEdgeScroll: (edgeScroll) => setInput({ edgeScroll }),
      setPace: (panPace) => setInput({ panPace }),
    },
    settings: {
      subscribe: told(snapshot),
      setPreset(preset) {
        offerFast = false; // the player is at the very choice the offer is about
        setPicture({ preset });
      },
      setCalm: (calm) => setPicture({ calm }),
      setFullScreen: (on) => device.setFullScreen(on),
      putOnHomeScreen: () => device.putOnHomeScreen(),
      setScale,
      setLanguage(language) {
        touched.add("language");
        askedLanguage = null;
        chosenLanguage = language;
        keep(store, LANGUAGE_KEY, { language });
        changed();
      },
      setSubjectShows: (id, shows) => setSubjects({ ...subjects, [id]: shows }),
      setHintsOn: (on) => setHints({ on }),
      hintSeen(id) {
        if (!hints.seen.includes(id)) setHints({ seen: [...hints.seen, id] });
      },
      hintsAgain: () => setHints({ on: true, seen: [] }),
      reset(page) {
        if (page === "picture") setPicture({ preset: DEFAULT_PICTURE.preset, calm: null });
        else if (page === "messages") {
          setSubjects({});
          setHints({ on: true });
        } else if (page === "controls") setInput({ panPace: DEFAULT_INPUT_SETTINGS.panPace });
        else {
          setInput({ scrollGesture: DEFAULT_INPUT_SETTINGS.scrollGesture, edgeScroll: DEFAULT_INPUT_SETTINGS.edgeScroll });
          setScale(DEFAULT_SCALE);
        }
      },
      readData() {
        clearing = "no";
        void data?.count().catch(() => null).then((counted) => {
          kept = counted;
          changed();
        });
      },
      clearData() {
        if (data === null || clearing === "working") return;
        clearing = "working";
        changed();
        void data.clear().catch(() => false).then((cleared) => {
          if (cleared) return; // the page is starting again
          clearing = "failed";
          changed();
        });
      },
      answerFast(take) {
        offerFast = false;
        if (take) setPicture({ preset: "fast" });
        else changed();
      },
    },
  };
}
