// The settings on screen (FR-SET-01, FR-SET-02; D_settings_and_report): one sheet with a short
// list of pages, opened from the game's menu and from the title, and the port behind it.
//
// Built as the other small settings are: the shell pushes a snapshot when something changed,
// the interface calls back with what the player asked for, and the change is on screen at
// once. What the older ports already carry stays with them and stands on the same pages: the
// music (music.ts), the voice (voice.ts), the scroll (mapScroll.ts), edge and pace (controls.ts).
// Which page is open is interface state and lives here.

import { batch, computed, signal } from "@preact/signals";
import type { HintId, MessageShows, TextKey } from "@rc/content";

import { music, setMusicMuted, setMusicVolume } from "./music";
import * as store from "./store";
import { setLanguage as showLanguage, type Language } from "./text/runtime";
import { setVoiceMuted, setVoiceVolume, voice } from "./voice";

/** How much work a drawn frame is: more pixels, the usual, fewer pixels and less detail far away. */
export type PicturePreset = "sharp" | "balanced" | "fast";
export const PICTURE_PRESETS: readonly PicturePreset[] = ["sharp", "balanced", "fast"];

/** The pages with something to set today, in the order of the list. */
export type SettingsPageName = "picture" | "interface" | "messages" | "sound" | "language" | "controls" | "home" | "data";
/**
 * How this browser puts the game on the Home Screen as an app of its own: by hand through the
 * Share sheet, or by the browser's own question, which a button brings up.
 */
export type HomeScreenWay = "share" | "ask";

/** The pages the shell can put back to how they came. The sound's is put back through its own ports; two buttons of a language and an emptied store need none. */
export type ResettablePage = "picture" | "interface" | "messages" | "controls";

/** What the browser keeps for this player, and what it answered about keeping it (FR-SAVE-11). */
export interface KeptData {
  readonly towns: number;
  readonly saves: number;
  /** True: it keeps the saves when space runs low. False: it may clear them. Null: it cannot say. */
  readonly protected: boolean | null;
}

/** A subject of the Herald's messages as the player set it (D_hints_and_topics; FR-UI-14). */
export interface SubjectSetting {
  readonly id: string;
  /** Quieter is the least it can be: its chip stays on the map. */
  readonly danger: boolean;
  readonly shows: MessageShows;
}

/** The hints on how the game is handled: whether they come, and which the player has had. */
export interface HintsSetting {
  readonly on: boolean;
  readonly seen: readonly HintId[];
}

export interface SettingsSnapshot {
  readonly preset: PicturePreset;
  /** Less movement in the picture. It follows the player's system until they say otherwise. */
  readonly calm: boolean;
  /** Null where the browser has no full screen. */
  readonly fullScreen: boolean | null;
  /** The size the player chose, and the size shown: a small window has no room for a larger one. */
  readonly scale: store.UiScale;
  readonly shownScale: store.UiScale;
  /** The sizes this window has room for. */
  readonly roomFor: readonly store.UiScale[];
  readonly language: Language;
  /** In the order of data/messages.json. */
  readonly messages: readonly SubjectSetting[];
  readonly hints: HintsSetting;
  /** A mouse or a trackpad is there: what is set for them is shown. */
  readonly finePointer: boolean;
  /** Null where the game already runs from its icon, or where there is no way to put one there. */
  readonly homeScreen: HomeScreenWay | null;
  /** Pages on which something differs from how the game comes. */
  readonly changed: Readonly<Record<ResettablePage, boolean>>;
  /** How loud the game comes, in percent. */
  readonly soundDefaults: { readonly musicPercent: number; readonly voicePercent: number };
  /** Null until it was read. */
  readonly kept: KeptData | null;
  /** The clearing of all data: not asked for, under way, or it did not work. */
  readonly clearing: "no" | "working" | "failed";
  /** The picture stays slow: the game offers the fast one, once, and changes nothing itself (FR-SET-03). */
  readonly offerFast: boolean;
}

/** The shell's side of the settings. */
export interface SettingsBridge {
  /** Registers the receiver of snapshots and sends it the current one at once. Returns "stop". */
  subscribe(listener: (now: SettingsSnapshot) => void): () => void;
  setPreset(preset: PicturePreset): void;
  setCalm(calm: boolean): void;
  setFullScreen(on: boolean): void;
  setScale(scale: store.UiScale): void;
  setLanguage(language: Language): void;
  setSubjectShows(id: string, shows: MessageShows): void;
  setHintsOn(on: boolean): void;
  /** The player has had this hint: it does not come again. */
  hintSeen(id: HintId): void;
  /** Every hint may come once more, and they are switched on. */
  hintsAgain(): void;
  reset(page: ResettablePage): void;
  /** Brings up the browser's own question about putting the game on the Home Screen. */
  putOnHomeScreen(): void;
  /** A page that speaks of the saves was opened: what is kept is counted anew. */
  readData(): void;
  /** Called only after the player said yes twice. */
  clearData(): void;
  /** The offer of the fast picture was answered; it does not come again either way. */
  answerFast(take: boolean): void;
}

export const PRESET_KEYS: Readonly<Record<PicturePreset, { readonly name: TextKey; readonly note: TextKey }>> = {
  sharp: { name: "ui.settings.picture.sharp", note: "ui.settings.picture.sharp.note" },
  balanced: { name: "ui.settings.picture.balanced", note: "ui.settings.picture.balanced.note" },
  fast: { name: "ui.settings.picture.fast", note: "ui.settings.picture.fast.note" },
};

/** Null without a shell: neither the menu nor the title then offers settings. */
export const settings = signal<SettingsSnapshot | null>(null);
/** The page the sheet shows; "list" is its first. */
export const settingsPage = signal<"list" | SettingsPageName>("list");

/** The sound differs from how the game comes: read from the two ports that carry it. */
export const soundChanged = computed<boolean>(() => {
  const defaults = settings.value?.soundDefaults;
  if (defaults === undefined) return false;
  const differs = (now: { readonly volumePercent: number; readonly muted: boolean } | null, percent: number): boolean => now !== null && (now.muted || now.volumePercent !== percent);
  return differs(music.value, defaults.musicPercent) || differs(voice.value, defaults.voicePercent);
});

let port: SettingsBridge | null = null;
let stop: (() => void) | null = null;

/**
 * Joins the interface to the shell's settings, or with null takes them away. The size and the
 * language are the interface's own, so a snapshot sets them here, whichever screen is mounted.
 */
export function connectSettings(next: SettingsBridge | null): void {
  stop?.();
  stop = null;
  port = next;
  if (next === null) {
    batch(() => {
      settings.value = null;
      settingsPage.value = "list";
    });
    return;
  }
  stop = next.subscribe((now) => {
    batch(() => {
      settings.value = now;
      store.uiScale.value = now.shownScale;
      showLanguage(now.language);
    });
  });
}

export function showSettingsPage(page: "list" | SettingsPageName): void {
  if ((page === "data" || page === "home") && settingsPage.value !== page) port?.readData();
  settingsPage.value = page;
}

/** One step back inside the sheet. False when it shows its list: the sheet itself then closes. */
export function closeSettingsLayer(): boolean {
  if (settingsPage.value === "list") return false;
  settingsPage.value = "list";
  return true;
}

export const setPreset = (preset: PicturePreset): void => port?.setPreset(preset);
export const setCalm = (calm: boolean): void => port?.setCalm(calm);
export const setFullScreen = (on: boolean): void => port?.setFullScreen(on);
export const setScale = (scale: store.UiScale): void => port?.setScale(scale);
export const chooseLanguage = (language: Language): void => port?.setLanguage(language);
export const setSubjectShows = (id: string, shows: MessageShows): void => port?.setSubjectShows(id, shows);
export const setHintsOn = (on: boolean): void => port?.setHintsOn(on);
export const hintSeen = (id: HintId): void => port?.hintSeen(id);
export const hintsAgain = (): void => port?.hintsAgain();
export const putOnHomeScreen = (): void => port?.putOnHomeScreen();
export const clearData = (): void => port?.clearData();
export const answerFast = (take: boolean): void => port?.answerFast(take);

export function resetPage(page: ResettablePage | "sound"): void {
  if (page !== "sound") {
    port?.reset(page);
    return;
  }
  const defaults = settings.value?.soundDefaults;
  if (defaults === undefined) return;
  if (music.value !== null) {
    setMusicMuted(false);
    setMusicVolume(defaults.musicPercent);
  }
  if (voice.value !== null) {
    setVoiceMuted(false);
    setVoiceVolume(defaults.voicePercent);
  }
}
