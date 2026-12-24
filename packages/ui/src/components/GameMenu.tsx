// The menu of a running game (FR-SAVE-04, FR-SAVE-06, FR-SAVE-10): a button in the top bar,
// and behind it one short list: back to the town, save under a name, quick save, quick load,
// the saves list, a copy of the town in a file, the title. A page that asks something (a
// name, "load the quick save?") takes the list's place. While any of it is open the clock
// stands and the window is covered, so nothing under it can be clicked; Escape goes one
// step back. A save the game makes by itself shows as a quill in the button for a moment;
// a save the player asked for, and any failure, is said in a line under the top bar.

import { useEffect, useId, useRef, useState } from "preact/hooks";

import {
  closeMenuLayer, confirmQuickLoad, dismissSaveNotice, keepCopy, menuConnected, menuPage, menuPort, menuState, quickSave, saveAs, saveNoticeAction,
  showMenuPage, toTitle,
} from "../gameMenu";
import * as store from "../store";
import { t } from "../text/runtime";
import { gameDateText, playTimeText } from "../text/saveText";
import { FrontGlyph, type FrontGlyphName } from "./frontGlyphs";
import { bookConnected, bookHotkey, openBook } from "../refbook";
import styles from "./GameMenu.module.css";
import plate from "./plate.module.css";
import { SavesScreen } from "./SavesScreen";
import { MusicRow } from "./Music";
import { VoiceRow } from "./Voice"; // voice
import { music } from "../music";
import { MAP_SCROLL_KEYS, mapScroll, nextMapScroll } from "../mapScroll"; // map scroll
import { windowClass } from "../windowClass";

const button = `${plate.button} ${styles.button}`;

/** The button in the top bar. For a moment after a save it shows the quill in place of its own glyph. */
export function MenuButton() {
  if (!menuConnected.value) return null;
  const quill = menuState.value.quill;
  const label = t("ui.menu.open");
  return (
    <button
      type="button"
      class={`${plate.plate} ${plate.button} ${styles.open}`}
      data-testid="menu-button"
      data-quill={quill ? "yes" : "no"}
      aria-label={label}
      aria-haspopup="dialog"
      title={quill ? t("ui.save.written") : label}
      onClick={() => showMenuPage("menu")}
    >
      <FrontGlyph name={quill ? "manual" : "stack"} />
    </button>
  );
}

interface EntryProps {
  readonly id: string;
  readonly glyph: FrontGlyphName;
  readonly label: string;
  /** The key cap of the entry's hotkey. */
  readonly cap?: string | null;
  /** A line under the label: why the entry is off, or what it would do. */
  readonly note?: string;
  readonly disabled?: boolean;
  readonly first?: boolean;
  readonly onSelect: () => void;
}

function Entry({ id, glyph, label, cap, note, disabled, first, onSelect }: EntryProps) {
  const ref = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (first === true) ref.current?.focus();
  }, [first]);
  return (
    <li>
      <button ref={ref} type="button" class={`${plate.button} ${styles.entry}`} data-testid={id} disabled={disabled === true} onClick={onSelect}>
        <span class={styles.entryGlyph}>
          <FrontGlyph name={glyph} />
        </span>
        <span class={styles.entryText}>
          <span class={styles.entryLabel}>{label}</span>
          {note === undefined ? null : <span class={styles.entryNote}>{note}</span>}
        </span>
        {cap === undefined || cap === null ? null : <kbd class={styles.cap}>{cap}</kbd>}
      </button>
    </li>
  );
}

function MenuList() {
  const titleId = useId();
  const state = menuState.value;
  const calendar = menuPort()?.calendar;
  const quick = state.quickSave;
  const off = state.canSave ? undefined : t("ui.menu.cannotSave");
  const quickNote =
    quick === null || calendar === undefined || quick.year === null || quick.dayOfYear === null
      ? t("ui.menu.quickLoad.none")
      : gameDateText(calendar, quick.year, quick.dayOfYear);
  return (
    <section class={`${plate.plate} ${styles.sheet} ${styles.list}`} role="dialog" aria-modal="true" aria-labelledby={titleId} data-testid="game-menu">
      <h2 class={styles.title} id={titleId}>
        {t("ui.menu.title")}
      </h2>
      <ul class={styles.entries}>
        <Entry id="menu-resume" glyph="forward" label={t("ui.menu.resume")} first onSelect={() => showMenuPage("closed")} />
        <Entry id="menu-save-as" glyph="manual" label={t("ui.menu.saveAs")} disabled={!state.canSave} {...(off === undefined ? {} : { note: off })} onSelect={() => showMenuPage("name")} />
        <Entry id="menu-quick-save" glyph="manual" label={t("ui.menu.quickSave")} cap={state.hotkeys.quickSave} disabled={!state.canSave} onSelect={quickSave} />
        <Entry id="menu-quick-load" glyph="import" label={t("ui.menu.quickLoad")} cap={state.hotkeys.quickLoad} note={quickNote} disabled={quick === null} onSelect={() => showMenuPage("quickLoad")} />
        <Entry id="menu-saves" glyph="stack" label={t("ui.menu.saves")} note={t("ui.menu.saves.note")} onSelect={() => showMenuPage("saves")} />
        <Entry id="menu-keep-copy" glyph="export" label={t("ui.menu.keepCopy")} note={t("ui.menu.keepCopy.note")} onSelect={keepCopy} />
        {/* The Almanac: the menu closes and the book opens in its place. */}
        {bookConnected.value ? (
          <Entry
            id="menu-book" glyph="stack" label={t("book.title")} cap={bookHotkey.value} note={t("book.menu.note")}
            onSelect={() => {
              showMenuPage("closed");
              openBook();
            }}
          />
        ) : null}
        {/* voice: its setting, where the corner beside the dock has no room for it */}
        {windowClass.value === "tall" ? (
          <li>
            <VoiceRow />
          </li>
        ) : null}
        {music.value === null ? null : (
          <li>
            <MusicRow />
          </li>
        )}
        {/* map scroll: what scrolling over the map does; a press takes the next of the three */}
        {mapScroll.value === null ? null : (
          <Entry id="menu-scroll" glyph="sliders" label={t("ui.menu.scroll.label")} note={`${t(MAP_SCROLL_KEYS[mapScroll.value])}. ${t("ui.menu.scroll.next")}`} onSelect={nextMapScroll} />
        )}
        <Entry id="menu-title" glyph="close" label={t("ui.menu.toTitle")} note={t(state.canSave ? "ui.menu.toTitle.note" : "ui.menu.toTitle.unsaved")} onSelect={toTitle} />
      </ul>
    </section>
  );
}

/** The name of a save. It starts as the in-game date, selected, so that typing replaces it and Enter keeps it. */
function NamePage() {
  const titleId = useId();
  const fieldId = useId();
  const field = useRef<HTMLInputElement>(null);
  const calendar = menuPort()?.calendar;
  const [name, setName] = useState(() => (calendar === undefined ? "" : gameDateText(calendar, store.year.value, store.dayOfYear.value)));
  useEffect(() => {
    field.current?.focus();
    field.current?.select();
  }, []);
  const limit = menuState.value.maxNameLength;
  const submit = (event: Event): void => {
    event.preventDefault();
    saveAs(name.trim().slice(0, limit));
  };
  return (
    <section class={`${plate.plate} ${styles.sheet}`} role="dialog" aria-modal="true" aria-labelledby={titleId} data-testid="save-name">
      <form class={styles.form} onSubmit={submit}>
        <h2 class={styles.title} id={titleId}>
          {t("ui.menu.saveAs")}
        </h2>
        <label class={styles.fieldLabel} for={fieldId}>
          {t("ui.menu.name.label")}
        </label>
        <input
          ref={field}
          id={fieldId}
          class={styles.field}
          type="text"
          data-testid="save-name-field"
          value={name}
          maxLength={limit}
          autocomplete="off"
          spellcheck={false}
          onInput={(event) => setName((event.target as HTMLInputElement).value)}
        />
        <p class={styles.note}>{t("ui.menu.name.note")}</p>
        <div class={styles.answers}>
          <button type="button" class={button} data-testid="save-name-cancel" onClick={() => showMenuPage("menu")}>
            {t("ui.menu.back")}
          </button>
          <button type="submit" class={`${button} ${styles.primary}`} data-testid="save-name-accept">
            {t("ui.menu.name.save")}
          </button>
        </div>
      </form>
    </section>
  );
}

/** The question before a quick load. "Stay" has the focus: Enter and Escape both stay. */
function QuickLoadPage() {
  const titleId = useId();
  const stay = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    stay.current?.focus();
  }, []);
  const quick = menuState.value.quickSave;
  const calendar = menuPort()?.calendar;
  return (
    <section class={`${plate.plate} ${styles.sheet}`} role="alertdialog" aria-modal="true" aria-labelledby={titleId} data-testid="quick-load-confirm">
      <h2 class={styles.title} id={titleId}>
        {t(quick === null ? "ui.menu.quickLoad.noneTitle" : "ui.menu.quickLoad.ask")}
      </h2>
      {quick === null || calendar === undefined || quick.year === null || quick.dayOfYear === null ? (
        <p class={styles.note}>{t("ui.menu.quickLoad.noneBody", { key: menuState.value.hotkeys.quickSave ?? "" })}</p>
      ) : (
        <>
          <p class={styles.line} data-value="quick-date">
            {gameDateText(calendar, quick.year, quick.dayOfYear)}
            {quick.playSeconds === null ? null : ` · ${playTimeText(quick.playSeconds)}`}
          </p>
          <p class={styles.note}>{t("ui.menu.quickLoad.body")}</p>
        </>
      )}
      <div class={styles.answers}>
        <button ref={stay} type="button" class={button} data-testid="quick-load-stay" onClick={() => showMenuPage("closed")}>
          {t("ui.menu.quickLoad.stay")}
        </button>
        {quick === null ? null : (
          <button type="button" class={`${button} ${styles.accept}`} data-testid="quick-load-accept" onClick={confirmQuickLoad}>
            {t("ui.saves.load")}
          </button>
        )}
      </div>
    </section>
  );
}

/** The open page of the menu over a scrim, or nothing. */
export function GameMenu() {
  const page = menuPage.value;
  const bridge = menuPort();
  if (page === "closed" || bridge === null) return null;
  // Escape is the menu's own while it is open: one step back, also from a text field, and the
  // game's key handling does not hear of it a second time.
  const onKeyDown = (event: KeyboardEvent): void => {
    if (event.key !== "Escape") return;
    event.stopPropagation();
    if (event.defaultPrevented) return; // the saves list answered it (its own question, or "close")
    event.preventDefault();
    closeMenuLayer();
  };
  if (page === "saves") {
    const state = menuState.value;
    return (
      <div class={styles.cover} data-testid="menu-saves-screen" onKeyDown={onKeyDown}>
        <SavesScreen
          calendar={bridge.calendar}
          currentVersion={bridge.version}
          cities={state.cities}
          storageNotice={state.storageNotice}
          onLoad={(saveId) => bridge.loadSave(saveId)}
          onExport={(saveId) => bridge.exportSave(saveId)}
          onDelete={(saveId) => bridge.deleteSave(saveId)}
          onImport={() => bridge.importSave()}
          onNewGame={() => bridge.toTitle()}
          onDismissNotice={() => bridge.dismissStorageNotice()}
          onClose={() => showMenuPage("menu")}
        />
      </div>
    );
  }
  return (
    <div class={styles.scrim} data-testid="menu-scrim" onKeyDown={onKeyDown}>
      {page === "menu" ? <MenuList /> : page === "name" ? <NamePage /> : <QuickLoadPage />}
    </div>
  );
}

/** What the game says about a save the player asked for, or about one that failed. */
export function SaveNotice() {
  const notice = menuState.value.notice;
  if (notice === null) return null;
  const failed = notice.tone === "failed";
  return (
    <div class={`${plate.plate} ${styles.notice}`} role={failed ? "alert" : "status"} data-testid="save-notice" data-tone={notice.tone}>
      <span class={styles.noticeGlyph}>
        <FrontGlyph name={failed ? "warning" : "manual"} />
      </span>
      <div class={styles.noticeText}>
        <p class={styles.noticeLine} data-value="text">
          {t(notice.textKey, notice.textParams)}
        </p>
        {notice.nextKey === undefined ? null : (
          <p class={styles.noticeNext} data-value="next">
            {t(notice.nextKey)}
          </p>
        )}
        {notice.actionKey === undefined ? null : (
          <button type="button" class={button} data-testid="save-notice-action" onClick={() => saveNoticeAction(notice.id)}>
            {t(notice.actionKey)}
          </button>
        )}
      </div>
      <button
        type="button"
        class={`${plate.button} ${styles.noticeClose}`}
        data-testid="save-notice-close"
        aria-label={t("ui.saves.close")}
        title={t("ui.saves.close")}
        onClick={() => dismissSaveNotice(notice.id)}
      >
        <FrontGlyph name="close" />
      </button>
    </div>
  );
}
