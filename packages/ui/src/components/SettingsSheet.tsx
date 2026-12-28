// The settings (FR-SET-01, FR-SET-02; D_settings_and_report): a short list of pages, each with
// the value it stands at, and one page at a time in its place. The same sheet stands in the
// menu of a running town and over the title. A change is on screen at once and is kept by the
// shell; a page on which something differs from how the game comes offers to put it back.
// What only a mouse or a keyboard has is shown where there is one.

import type { ComponentChildren, RefObject } from "preact";
import { useEffect, useId, useRef, useState } from "preact/hooks";

import { MAP_PACES, MAP_PACE_KEYS, controls, keyRows, setEdgeScroll, setPace } from "../controls";
import { MAP_SCROLLS, MAP_SCROLL_KEYS, mapScroll, setMapScroll, type MapScrollChoice } from "../mapScroll";
import { music, setMusicMuted, setMusicVolume } from "../music";
import {
  PICTURE_PRESETS, PRESET_KEYS, chooseLanguage, clearData, hintsAgain, putOnHomeScreen, resetPage, setCalm, setFullScreen, setHintsOn, setPreset, setScale, setSubjectShows, settings, settingsPage, showSettingsPage, soundChanged,
  type ResettablePage, type SettingsPageName, type SettingsSnapshot,
} from "../settings";
import { UI_SCALES } from "../store";
import { LANGUAGES, t } from "../text/runtime";
import { setVoiceMuted, setVoiceVolume, voice } from "../voice";
import { windowClass } from "../windowClass";
import { FrontGlyph } from "./frontGlyphs";
import menu from "./GameMenu.module.css";
import plate from "./plate.module.css";
import { ChoiceRow, SoundRow, SwitchRow, soundNow } from "./SettingRow";
import styles from "./Settings.module.css";

const button = `${plate.button} ${plate.lump} ${menu.button}`;

const SCROLL_NAMES: Readonly<Record<MapScrollChoice, string>> = {
  auto: "ui.settings.scroll.auto",
  zoom: "ui.settings.scroll.zoom",
  pan: "ui.settings.scroll.pan",
};

const PAGE_NAMES: Readonly<Record<SettingsPageName, string>> = {
  picture: "ui.settings.picture",
  interface: "ui.settings.interface",
  messages: "ui.settings.messages",
  sound: "ui.settings.sound",
  language: "ui.settings.language",
  controls: "ui.controls.title",
  home: "ui.settings.home",
  data: "ui.settings.data",
};

const percentText = (percent: number): string => t("ui.settings.interface.scale.value", { percent });

/** The pages this player has something to set on. */
function pagesOf(now: SettingsSnapshot): SettingsPageName[] {
  return [
    "picture", "interface", "messages",
    ...(music.value === null && voice.value === null ? [] : (["sound"] as const)),
    "language",
    ...(controls.value !== null && now.finePointer ? (["controls"] as const) : []),
    ...(now.homeScreen === null ? [] : (["home"] as const)),
    "data",
  ];
}

/** What a page stands at, in a few words, for the list. */
function standsAt(page: SettingsPageName, now: SettingsSnapshot): string {
  switch (page) {
    case "picture":
      return t(PRESET_KEYS[now.preset].name);
    case "interface":
      return percentText(now.shownScale);
    case "messages": {
      const cards = now.messages.filter((subject) => subject.shows === "card").length;
      return t("ui.settings.messages.value", { cards, all: now.messages.length });
    }
    case "sound": {
      const parts: string[] = [];
      if (music.value !== null) parts.push(`${t("music.control.label")}: ${soundNow(music.value.muted, music.value.volumePercent, t("music.control.off"))}`);
      if (voice.value !== null) parts.push(`${t("ui.settings.sound.voice")}: ${soundNow(voice.value.muted, voice.value.volumePercent, t("voice.row.off"))}`);
      return parts.join(" · ");
    }
    case "language":
      return t(`ui.settings.language.${now.language}`);
    case "controls":
    case "home":
    case "data":
      return "";
  }
}

interface PageProps {
  readonly page: SettingsPageName;
  readonly children: ComponentChildren;
  /** Offers "back to the usual values". */
  readonly reset?: ResettablePage | "sound" | undefined;
}

/** A page of the sheet: "back", its name, its rows. */
function Page({ page, children, reset }: PageProps) {
  const titleId = useId();
  const back = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    back.current?.focus();
  }, []);
  return (
    <section class={`${plate.plate} ${menu.sheet} ${styles.sheet}`} role="dialog" aria-modal="true" aria-labelledby={titleId} data-testid={`settings-${page}`}>
      <Head titleId={titleId} title={t(PAGE_NAMES[page])} backRef={back} onBack={() => showSettingsPage("list")} />
      {children}
      {reset === undefined ? null : (
        <button
          type="button"
          class={`${plate.button} ${styles.reset}`}
          data-testid="settings-reset"
          onClick={() => {
            // The button goes when nothing differs any more: the keyboard stays in the sheet.
            back.current?.focus();
            resetPage(reset);
          }}
        >
          {t("ui.settings.reset")}
        </button>
      )}
    </section>
  );
}

interface HeadProps {
  readonly titleId: string;
  readonly title: string;
  readonly backRef?: RefObject<HTMLButtonElement | null>;
  readonly onBack: () => void;
}

function Head({ titleId, title, backRef, onBack }: HeadProps) {
  const label = t("ui.menu.back");
  return (
    <div class={styles.head}>
      <button ref={backRef ?? null} type="button" class={`${plate.button} ${plate.cross} ${styles.back}`} data-testid="settings-back" aria-label={label} title={label} onClick={onBack}>
        <FrontGlyph name="back" />
      </button>
      <h2 class={`${menu.title} ${styles.title}`} id={titleId}>
        {title}
      </h2>
    </div>
  );
}

/** The page left last: its row has the keyboard when the list comes back. */
let leftPage: SettingsPageName | null = null;

function PageList({ now, onClose }: { readonly now: SettingsSnapshot; readonly onClose: () => void }) {
  const titleId = useId();
  const list = useRef<HTMLUListElement>(null);
  useEffect(() => {
    const row = leftPage === null ? null : list.current?.querySelector<HTMLButtonElement>(`[data-testid="settings-open-${leftPage}"]`);
    (row ?? list.current?.querySelector("button"))?.focus();
  }, []);
  return (
    <section class={`${plate.plate} ${menu.sheet} ${styles.sheet}`} role="dialog" aria-modal="true" aria-labelledby={titleId} data-testid="settings-list">
      <Head
        titleId={titleId}
        title={t("ui.settings.title")}
        onBack={() => {
          leftPage = null;
          onClose();
        }}
      />
      <ul class={styles.pages} ref={list}>
        {pagesOf(now).map((page) => (
          <li key={page}>
            <button
              type="button"
              class={`${plate.button} ${styles.page}`}
              data-testid={`settings-open-${page}`}
              onClick={() => {
                leftPage = page;
                showSettingsPage(page);
              }}
            >
              <span class={styles.pageName}>{t(PAGE_NAMES[page])}</span>
              <span class={styles.pageValue}>{standsAt(page, now)}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

function PicturePage({ now }: { readonly now: SettingsSnapshot }) {
  return (
    <Page page="picture" reset={now.changed.picture ? "picture" : undefined}>
      <ChoiceRow
        id="settings-preset"
        label={t("ui.settings.picture.preset")}
        choices={PICTURE_PRESETS.map((value) => ({ value, label: t(PRESET_KEYS[value].name) }))}
        value={now.preset}
        note={t(PRESET_KEYS[now.preset].note)}
        onChoose={setPreset}
      />
      <SwitchRow id="settings-calm" label={t("ui.settings.picture.calm")} note={t("ui.settings.picture.calm.note")} on={now.calm} onChange={setCalm} />
      {now.fullScreen === null ? null : <SwitchRow id="settings-full" label={t("ui.settings.picture.full")} on={now.fullScreen} onChange={setFullScreen} />}
    </Page>
  );
}

function InterfacePage({ now }: { readonly now: SettingsSnapshot }) {
  const scroll = mapScroll.value;
  const edge = controls.value?.edgeScroll ?? null;
  const tooLarge = UI_SCALES.find((scale) => !now.roomFor.includes(scale));
  return (
    <Page page="interface" reset={now.changed.interface ? "interface" : undefined}>
      <ChoiceRow
        id="settings-scale"
        label={t("ui.settings.interface.scale")}
        choices={UI_SCALES.map((value) => ({ value, label: percentText(value), disabled: !now.roomFor.includes(value) }))}
        value={now.shownScale}
        {...(tooLarge === undefined ? {} : { note: t("ui.settings.interface.scale.noRoom", { percent: tooLarge }) })}
        onChoose={setScale}
      />
      {scroll === null || !now.finePointer ? null : (
        <ChoiceRow
          id="settings-scroll"
          label={t("ui.menu.scroll.label")}
          choices={MAP_SCROLLS.map((value) => ({ value, label: t(SCROLL_NAMES[value]) }))}
          value={scroll}
          note={t(MAP_SCROLL_KEYS[scroll])}
          onChoose={setMapScroll}
        />
      )}
      {edge === null || !now.finePointer ? null : <SwitchRow id="settings-edge" label={t("ui.controls.edge")} note={t("ui.controls.edge.note")} on={edge} onChange={setEdgeScroll} />}
    </Page>
  );
}

/** One switch for each subject of the Herald's messages, and the hints. */
function MessagesPage({ now }: { readonly now: SettingsSnapshot }) {
  const { hints, messages } = now;
  return (
    <Page page="messages" reset={now.changed.messages ? "messages" : undefined}>
      <p class={styles.words}>{t("ui.settings.messages.about")}</p>
      <div class={styles.dense}>
        {messages.map(({ id, danger, shows }) => (
          <SwitchRow
            key={id} id={`settings-subject-${id}`} label={t(`herald.subject.${id}`)} on={shows === "card"}
            {...(shows === "card" ? {} : { note: t(danger ? "ui.settings.messages.quieter" : "ui.settings.messages.logOnly") })}
            onChange={(on) => setSubjectShows(id, on ? "card" : "log")}
          />
        ))}
      </div>
      <SwitchRow id="settings-hints" label={t("ui.settings.hints")} note={t("ui.settings.hints.note")} on={hints.on} onChange={setHintsOn} />
      {hints.seen.length === 0 ? null : (
        <button type="button" class={`${plate.button} ${styles.reset}`} data-testid="settings-hints-again" onClick={hintsAgain}>
          {t("ui.settings.hints.again")}
        </button>
      )}
    </Page>
  );
}

function SoundPage() {
  const tune = music.value;
  const herald = voice.value;
  return (
    <Page page="sound" reset={soundChanged.value ? "sound" : undefined}>
      {tune === null ? null : (
        <SoundRow
          id="music"
          label={t("music.control.label")}
          volumeLabel={t("music.control.volume")}
          valueText={t("music.control.value", { percent: tune.volumePercent })}
          percent={tune.volumePercent}
          muted={tune.muted}
          stateText={t(tune.muted ? "music.control.off" : "music.control.on")}
          switchText={t(tune.muted ? "music.control.unmute" : "music.control.mute")}
          onVolume={setMusicVolume}
          onMuted={setMusicMuted}
        />
      )}
      {herald === null ? null : (
        <SoundRow
          id="herald"
          label={t("voice.control.open")}
          volumeLabel={t("voice.control.volume")}
          valueText={t("voice.control.value", { percent: herald.volumePercent })}
          percent={herald.volumePercent}
          muted={herald.muted}
          stateText={t(herald.muted ? "voice.row.off" : "voice.row.on")}
          switchText={t(herald.muted ? "voice.control.unmute" : "voice.control.mute")}
          {...(!herald.recorded ? { note: t("voice.control.none") } : herald.muted ? { note: t("voice.control.muted") } : {})}
          onVolume={setVoiceVolume}
          onMuted={setVoiceMuted}
        />
      )}
    </Page>
  );
}

function LanguagePage({ now }: { readonly now: SettingsSnapshot }) {
  return (
    <Page page="language">
      <ChoiceRow
        id="settings-language"
        name={t("ui.settings.language")}
        choices={LANGUAGES.map((value) => ({ value, label: t(`ui.settings.language.${value}`), lang: value }))}
        value={now.language}
        onChoose={chooseLanguage}
      />
    </Page>
  );
}

/** The pace of the map and the game's keys. The caps are those of the one hotkey table, handed over by the shell. */
function ControlsPage({ now }: { readonly now: SettingsSnapshot }) {
  const keysId = useId();
  const pace = controls.value?.pace;
  return (
    <Page page="controls" reset={now.changed.controls ? "controls" : undefined}>
      {pace === undefined ? null : (
        <ChoiceRow id="settings-pace" label={t("ui.controls.pace")} choices={MAP_PACES.map((value) => ({ value, label: t(MAP_PACE_KEYS[value]) }))} value={pace} onChoose={setPace} />
      )}
      {keyRows.value.length === 0 || windowClass.value === "tall" ? null : (
        <>
          <h3 class={menu.keysTitle} id={keysId}>
            {t("ui.keys.title")}
          </h3>
          <dl class={menu.keys} aria-labelledby={keysId} data-testid="menu-keys">
            {keyRows.value.map((row) => (
              <div class={menu.keyRow} key={row.labelKey}>
                <dt>{t(row.labelKey)}</dt>
                <dd class={menu.keyCaps} data-range={row.range === true ? "yes" : "no"}>
                  {row.caps.map((cap) => (
                    <kbd class={`${plate.key} ${menu.cap}`} key={cap}>
                      {cap}
                    </kbd>
                  ))}
                </dd>
              </div>
            ))}
          </dl>
        </>
      )}
    </Page>
  );
}

/** Two questions, one after the other. "Keep" has the focus in both, and the answer that clears changes its place. */
function ClearQuestions({ now, inTown, onKeep }: { readonly now: SettingsSnapshot; readonly inTown: boolean; readonly onKeep: () => void }) {
  const [asked, setAsked] = useState<1 | 2>(1);
  const titleId = useId();
  const keep = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    keep.current?.focus();
  }, [asked]);
  const working = now.clearing === "working";
  const stay = (
    <button ref={keep} key="keep" type="button" class={button} data-testid="settings-clear-keep" disabled={working} onClick={onKeep}>
      {t("ui.settings.data.clear.no")}
    </button>
  );
  return (
    <section class={`${plate.plate} ${menu.sheet} ${styles.sheet}`} role="alertdialog" aria-modal="true" aria-labelledby={titleId} data-testid={`settings-clear-${asked === 1 ? "first" : "second"}`}>
      <h2 class={menu.title} id={titleId}>
        {t(asked === 1 ? "ui.settings.data.clear.first" : "ui.settings.data.clear.second")}
      </h2>
      {asked === 1 ? (
        <>
          <p class={styles.words} data-value="lost">
            {t("ui.settings.data.clear.lost", countsOf(now))}
          </p>
          {inTown ? <p class={styles.words}>{t("ui.settings.data.clear.town")}</p> : null}
          <p class={menu.note}>{t("ui.settings.data.clear.files")}</p>
          <div class={menu.answers}>
            {stay}
            <button type="button" class={`${button} ${plate.peril}`} data-testid="settings-clear-next" onClick={() => setAsked(2)}>
              {t("ui.settings.data.clear.next")}
            </button>
          </div>
        </>
      ) : (
        <>
          <p class={styles.words}>{t(working ? "ui.settings.data.clearing" : now.clearing === "failed" ? "ui.settings.data.failed" : "ui.settings.data.clear.second.body")}</p>
          <div class={menu.answers}>
            <button type="button" class={`${button} ${plate.peril}`} data-testid="settings-clear-yes" disabled={working} onClick={clearData}>
              {t("ui.settings.data.clear.yes")}
            </button>
            {stay}
          </div>
        </>
      )}
    </section>
  );
}

const countsOf = (now: SettingsSnapshot) => ({
  cities: { key: "ui.saves.cities", count: now.kept?.towns ?? 0 },
  saves: { key: "ui.saves.count", count: now.kept?.saves ?? 0 },
});

function DataPage({ now, inTown }: { readonly now: SettingsSnapshot; readonly inTown: boolean }) {
  const [asking, setAsking] = useState(false);
  const { kept } = now;
  if (asking) return <ClearQuestions now={now} inTown={inTown} onKeep={() => setAsking(false)} />;
  return (
    <Page page="data">
      {kept === null ? null : (
        <>
          <p class={styles.words} data-value="kept">
            {kept.saves === 0 ? t("ui.settings.data.none") : t("ui.settings.data.kept", countsOf(now))}
          </p>
          <p class={menu.note} data-value="protection">
            {t(kept.protected === true ? "ui.settings.data.protected" : "ui.settings.data.unprotected")}
          </p>
        </>
      )}
      <button type="button" class={`${button} ${plate.peril} ${styles.clear}`} data-testid="settings-clear" disabled={kept === null} onClick={() => setAsking(true)}>
        {t("ui.settings.data.clear")}
      </button>
    </Page>
  );
}

/**
 * How to put the game on the Home Screen. Through the Share sheet the icon gets a store of its
 * own, apart from the browser's tab: a town that is already there goes over as a file, so the
 * steps then begin and end with the copy.
 */
function HomePage({ now }: { readonly now: SettingsSnapshot }) {
  const way = now.homeScreen;
  if (way !== "share") {
    return (
      <Page page="home">
        <p class={styles.words}>{t(way === null ? "ui.settings.home.done" : "ui.settings.home.ask.about")}</p>
        {way === null ? null : (
          <button type="button" class={button} data-testid="settings-home-ask" onClick={putOnHomeScreen}>
            {t("ui.settings.home.ask")}
          </button>
        )}
      </Page>
    );
  }
  const hasTown = (now.kept?.saves ?? 0) > 0;
  const steps = [
    ...(hasTown ? ["ui.settings.home.step.copy"] : []),
    "ui.settings.home.step.share", "ui.settings.home.step.add", "ui.settings.home.step.open",
    ...(hasTown ? ["ui.settings.home.step.bring"] : []),
  ];
  return (
    <Page page="home">
      <p class={styles.words}>{t("ui.settings.home.share.about")}</p>
      <ol class={styles.steps} data-testid="settings-home-steps">
        {steps.map((key) => <li key={key}>{t(key)}</li>)}
      </ol>
    </Page>
  );
}

interface SheetProps {
  /** A town is open behind the sheet. */
  readonly inTown: boolean;
  readonly onClose: () => void;
}

export function SettingsSheet({ inTown, onClose }: SheetProps) {
  const now = settings.value;
  if (now === null) return null;
  switch (settingsPage.value) {
    case "list": return <PageList now={now} onClose={onClose} />;
    case "picture": return <PicturePage now={now} />;
    case "interface": return <InterfacePage now={now} />;
    case "messages": return <MessagesPage now={now} />;
    case "sound": return <SoundPage />;
    case "language": return <LanguagePage now={now} />;
    case "controls": return <ControlsPage now={now} />;
    case "home": return <HomePage now={now} />;
    case "data": return <DataPage now={now} inTown={inTown} />;
  }
}
