// The menu of a running game (FR-SAVE-04, FR-SAVE-06, FR-SAVE-10): a button in the top bar,
// and behind it one short list: back to the town, save under a name, quick save, quick load,
// the saves list, a copy of the town in a file, the settings, the title. A page that asks
// something (a name, "load the quick save?") and the settings take the list's place. While any of it is open the clock
// stands and the window is covered, so nothing under it can be clicked; Escape goes one
// step back. A save the game makes by itself shows as a quill in the button for a moment;
// a save the player asked for, and any failure, is said in a line under the top bar.

import { useEffect, useId, useRef, useState } from "preact/hooks";

import {
  closeMenuLayer, confirmQuickLoad, dismissSaveNotice, keepCopy, menuConnected, menuPage, menuPort, menuState, quickSave, saveAs, saveNoticeAction,
  showMenuPage, toTitle, whileNaming,
} from "../gameMenu";
import { guide } from "../guidance";
import { newsWaits } from "../newsNow";
import { applyNewVersion, newVersion, putNewVersionAway } from "../newVersion";
import { answerFast, settings } from "../settings";
import * as store from "../store";
import { t } from "../text/runtime";
import { gameDateText, playTimeText } from "../text/saveText";
import { windowClass } from "../windowClass";
import { FrontGlyph } from "./frontGlyphs";
import { bookConnected, bookHotkey, openBook } from "../refbook";
import styles from "./GameMenu.module.css";
import { Entry } from "./MenuEntry";
import plate from "./plate.module.css";
import { SavesScreen } from "./SavesScreen";
import { SettingsSheet } from "./SettingsSheet";

const button = `${plate.button} ${plate.lump} ${styles.button}`;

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
        {/* The other towns, and a mission that waits (D_towns_to_choose) */}
        {(state.towns ?? []).map((town, index) => (
          <Entry
            key={town.saveId} id={`menu-town-${String(index)}`} glyph="forward" label={t("ui.title.town", { town: { key: town.townKey } })}
            {...(calendar === undefined ? {} : { note: gameDateText(calendar, town.year, town.dayOfYear) })} onSelect={() => menuPort()?.loadSave(town.saveId)}
          />
        ))}
        {(state.offered ?? []).filter((mission) => mission.begun !== true).map(({ id, titleKey }) => (
          <Entry
            key={id} id={`menu-mission-${id}`} glyph="forward" label={t("ui.title.mission", { mission: { key: titleKey } })}
            note={t(state.canSave ? "ui.menu.toTitle.note" : "ui.menu.toTitle.unsaved")} onSelect={() => menuPort()?.beginMission?.(id)}
          />
        ))}
        <Entry id="menu-save-as" glyph="manual" label={t("ui.menu.saveAs")} disabled={!state.canSave} {...(off === undefined ? {} : { note: off })} onSelect={() => showMenuPage("name")} />
        <Entry id="menu-quick-save" glyph="manual" label={t("ui.menu.quickSave")} cap={state.hotkeys.quickSave} disabled={!state.canSave} onSelect={quickSave} />
        <Entry id="menu-quick-load" glyph="import" label={t("ui.menu.quickLoad")} cap={state.hotkeys.quickLoad} note={quickNote} disabled={quick === null} onSelect={() => showMenuPage("quickLoad")} />
        <Entry id="menu-saves" glyph="stack" label={t("ui.menu.saves")} note={t("ui.menu.saves.note")} onSelect={() => showMenuPage("saves")} />
        <Entry id="menu-keep-copy" glyph="export" label={t("ui.menu.keepCopy")} note={t("ui.menu.keepCopy.note")} onSelect={keepCopy} />
        {/* The Almanac: the menu closes and the book opens in its place. */}
        {bookConnected.value ? (
          <Entry
            id="menu-book" glyph="book" label={t("book.title")} cap={bookHotkey.value} note={t("book.menu.note")}
            onSelect={() => {
              showMenuPage("closed");
              openBook();
            }}
          />
        ) : null}
        {/* Picture, interface, sound, language, controls and data in one place */}
        {settings.value === null ? null : (
          <Entry id="menu-settings" glyph="sliders" label={t("ui.settings.title")} note={t("ui.settings.note")} onSelect={() => showMenuPage("settings")} />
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
  const save = (): void => saveAs(name.trim().slice(0, limit));
  // The quick save's key, pressed over a name, saves under that name.
  useEffect(() => whileNaming(save));
  const submit = (event: Event): void => {
    event.preventDefault();
    save();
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
          <button type="submit" class={`${button} ${plate.deed}`} data-testid="save-name-accept">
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
            {quick.playSeconds === null ? null : ` · ${t("ui.menu.quickLoad.played", { time: playTimeText(quick.playSeconds) })}`}
          </p>
          <p class={styles.note}>{t("ui.menu.quickLoad.body")}</p>
        </>
      )}
      <div class={styles.answers}>
        <button ref={stay} type="button" class={button} data-testid="quick-load-stay" onClick={() => showMenuPage("closed")}>
          {t("ui.menu.quickLoad.stay")}
        </button>
        {quick === null ? null : (
          <button type="button" class={`${button} ${plate.peril}`} data-testid="quick-load-accept" onClick={confirmQuickLoad}>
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
      {page === "menu" ? <MenuList /> : page === "name" ? <NamePage /> : page === "settings" ? <SettingsSheet inTown onClose={() => showMenuPage("menu")} /> : <QuickLoadPage />}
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
        class={`${plate.button} ${plate.cross} ${styles.noticeClose}`}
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

const VERSION_TEXTS = { ready: "ui.update.ready", saving: "ui.update.applying", failed: "ui.update.failed" } as const;

/**
 * What can wait gives way to a word about a save, and in a low or a tall window also to the
 * guide's line, which lies over this place for as long as the player reads it. A tall window
 * has one plate of news at a time, and none of this kind while the player builds (newsNow.ts).
 */
const canWait = (): boolean => menuState.value.notice !== null || newsWaits.value || (windowClass.value !== "full" && guide.value !== null && !guide.value.dismissed);

/** A new version of the game waits. It stands where the line about a save stands. */
export function NewVersionCard() {
  const state = newVersion.value;
  if (state === null || canWait()) return null;
  return (
    <div class={`${plate.plate} ${styles.notice}`} role="status" data-testid="update-card" data-state={state}>
      <span class={styles.noticeGlyph}>
        <FrontGlyph name={state === "failed" ? "warning" : "notice"} />
      </span>
      <div class={styles.noticeText}>
        <p class={styles.noticeLine}>{t(VERSION_TEXTS[state])}</p>
        <button type="button" class={button} data-testid="update-apply" disabled={state === "saving"} onClick={applyNewVersion}>
          {t("ui.update.apply")}
        </button>
      </div>
      <button type="button" class={`${plate.button} ${plate.cross} ${styles.noticeClose}`} data-testid="update-close" aria-label={t("ui.saves.close")} title={t("ui.saves.close")} onClick={putNewVersionAway}>
        <FrontGlyph name="close" />
      </button>
    </div>
  );
}

/**
 * The picture stays slow: the game offers the fast one, once, and changes nothing by itself
 * (FR-SET-03). It stands where the line about a save stands, and gives way to the other two.
 */
export function SlowOffer() {
  if (settings.value?.offerFast !== true || newVersion.value !== null || canWait()) return null;
  return (
    <div class={`${plate.plate} ${styles.notice}`} role="status" data-testid="slow-offer">
      <span class={styles.noticeGlyph}>
        <FrontGlyph name="notice" />
      </span>
      <div class={styles.noticeText}>
        <p class={styles.noticeLine}>{t("ui.slow.text")}</p>
        <p class={styles.noticeNext}>{t("ui.slow.next")}</p>
        <button type="button" class={button} data-testid="slow-offer-take" onClick={() => answerFast(true)}>
          {t("ui.slow.take")}
        </button>
        <button type="button" class={button} data-testid="slow-offer-leave" onClick={() => answerFast(false)}>
          {t("ui.slow.leave")}
        </button>
      </div>
    </div>
  );
}
