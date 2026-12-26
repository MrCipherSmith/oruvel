// The saves screen (FR-SAVE-05 to 08, 11, 16): saves grouped by city. A row shows the kind
// by glyph and word, the in-game date, residents, time played and the real date, and
// offers "load", "keep a copy" and "delete". The people of the river keep their records as
// knots on a cord, so the kind glyph of a row sits in a round knot, and one cord joins the
// knots of a city; a save that cannot be loaded is a loose knot with a dashed edge. A
// damaged save and a save from a newer version stay listed with the reason written under
// them: loading is off, keeping a copy is not. Deleting asks first (FR-UI-12). With no save
// at all the screen offers a new game and "bring a copy back" right there. The screen is
// drawn from props and answers by callbacks; it holds no save data and reads no storage.
// The order of cities and saves is the caller's.

import type { CalendarDef } from "@rc/content";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "preact/hooks";

import type { SaveCity, SaveEntry, SaveKind } from "../front";
import { num, t, tp } from "../text/runtime";
import { gameDateText, gameDayText, gameSeasonText, playTimeText, realDateIso, realDateText } from "../text/saveText";
import { DateDial } from "./DateDial";
import { FrontGlyph, SaveKindGlyph, type FrontGlyphName } from "./frontGlyphs";
import plate from "./plate.module.css";
import styles from "./SavesScreen.module.css";

export interface SavesScreenProps {
  readonly calendar: CalendarDef;
  /** Version of the running build, named in the reason of a save from a newer one. */
  readonly currentVersion: string;
  readonly cities: readonly SaveCity[];
  /** Show the one-time notice about how the browser keeps saves (FR-SAVE-11). */
  readonly storageNotice: boolean;
  /** Time zone of the real dates; the player's own when left out. */
  readonly timeZone?: string;
  readonly onLoad: (saveId: string) => void;
  /** "Keep a copy". */
  readonly onExport: (saveId: string) => void;
  /** Called after the player confirmed. */
  readonly onDelete: (saveId: string) => void;
  /** "Bring a copy back". */
  readonly onImport: () => void;
  /** "New game", offered when there is no save at all. */
  readonly onNewGame: () => void;
  readonly onDismissNotice: () => void;
  readonly onClose: () => void;
}

const KIND_KEYS: Readonly<Record<SaveKind, string>> = {
  manual: "ui.saves.kind.manual",
  auto: "ui.saves.kind.auto",
  checkpoint: "ui.saves.kind.checkpoint",
};

const KIND_TIP_KEYS: Readonly<Record<SaveKind, string>> = {
  manual: "ui.saves.kind.manual.tip",
  auto: "ui.saves.kind.auto.tip",
  checkpoint: "ui.saves.kind.checkpoint.tip",
};

const button = `${plate.button} ${plate.lump} ${styles.button}`;
const quiet = `${plate.button} ${styles.button} ${styles.quiet}`;

/**
 * How a row is laid out, from the roomiest: everything on one line; the same with "keep a
 * copy" and "delete" shown by glyph alone; the actions on a line of their own.
 */
const LAYOUTS = ["wide", "tight", "compact"] as const;

interface KnotProps {
  /** A save that cannot be loaded is a loose knot. */
  readonly tied: boolean;
}

/** A save as a knot: the cord of its city runs through it. */
function Knot({ tied }: KnotProps) {
  return <span class={styles.knot} data-knot={tied ? "tied" : "loose"} aria-hidden="true" />;
}

/** The kind of a save as a sign: written by hand, by the game itself, or at the turn of the year. */
function KindSign({ kind }: { readonly kind: SaveKind }) {
  return (
    <span class={styles.kindSign} title={t(KIND_TIP_KEYS[kind])}>
      <SaveKindGlyph kind={kind} />
    </span>
  );
}

interface Pending {
  readonly city: SaveCity;
  readonly save: SaveEntry;
}

interface NoteProps {
  readonly mark: "damaged" | "newer" | "dev";
  readonly glyph: FrontGlyphName;
  readonly label: string;
  readonly text: string;
}

/** A mark and the sentence that explains it, on a line of their own under the row. */
function Note({ mark, glyph, label, text }: NoteProps) {
  return (
    <li class={styles.note}>
      <span class={styles.mark} data-mark={mark}>
        <FrontGlyph name={glyph} />
        {label}
      </span>
      <span class={styles.noteText}>{text}</span>
    </li>
  );
}

interface RowProps {
  readonly save: SaveEntry;
  readonly calendar: CalendarDef;
  readonly currentVersion: string;
  readonly timeZone: string | undefined;
  readonly onLoad: (saveId: string) => void;
  readonly onExport: (saveId: string) => void;
  readonly onAskDelete: () => void;
}

function SaveRow({ save, calendar, currentVersion, timeZone, onLoad, onExport, onAskDelete }: RowProps) {
  const rowId = useId();
  const kindId = `${rowId}-kind`;
  const dateId = `${rowId}-date`;
  const notesId = `${rowId}-notes`;
  const loadable = save.condition === "good";
  const dev = save.devCommands === true;
  const unknown = t("ui.saves.unknown");
  const described = loadable ? `${kindId} ${dateId}` : `${kindId} ${dateId} ${notesId}`;
  return (
    <li
      class={styles.row}
      data-testid={`save-row-${save.id}`}
      data-kind={save.kind}
      data-condition={save.condition}
      data-dev={dev ? "yes" : "no"}
    >
      <span class={styles.strand}>
        <Knot tied={loadable} />
      </span>
      <div class={styles.kindCell} id={kindId}>
        <KindSign kind={save.kind} />
        <span class={styles.kindWord} data-value="kind">
          {t(KIND_KEYS[save.kind])}
        </span>
        {save.quick === true ? (
          <span class={styles.saveName} data-value="name">
            {t("ui.saves.quick")}
          </span>
        ) : save.name === undefined ? null : (
          <span class={styles.saveName} data-value="name">
            {t("ui.saves.name", { name: save.name })}
          </span>
        )}
      </div>
      <div class={styles.dateCell} id={dateId}>
        <DateDial calendar={calendar} dayOfYear={save.dayOfYear} />
        <span class={styles.lines}>
          <span class={styles.hidden}>{t("ui.saves.column.gameDate")}</span>
          <span class={styles.strong} data-value="game-day">
            {save.dayOfYear === null ? unknown : gameDayText(calendar, save.dayOfYear)}
          </span>
          {save.dayOfYear === null || save.year === null ? null : (
            <span class={styles.sub} data-value="game-season">
              {gameSeasonText(calendar, save.year, save.dayOfYear)}
            </span>
          )}
        </span>
      </div>
      <div class={styles.cell}>
        <span class={styles.hidden}>{t("ui.saves.column.population")}</span>
        <span class={styles.figure} data-value="population">
          {save.population === null ? unknown : num(save.population)}
        </span>
      </div>
      <div class={styles.cell}>
        <span class={styles.hidden}>{t("ui.saves.column.playTime")}</span>
        <span class={styles.figure} data-value="play-time">
          {save.playSeconds === null ? unknown : playTimeText(save.playSeconds)}
        </span>
      </div>
      <div class={styles.cell}>
        <span class={styles.hidden}>{t("ui.saves.column.savedAt")}</span>
        <time class={styles.figure} dateTime={realDateIso(save.savedAtMs)} data-value="saved-at">
          {realDateText(save.savedAtMs, timeZone)}
        </time>
      </div>
      <div class={styles.actions}>
        <button
          type="button"
          class={button}
          data-testid={`save-load-${save.id}`}
          disabled={!loadable}
          aria-describedby={described}
          onClick={() => onLoad(save.id)}
        >
          {t("ui.saves.load")}
        </button>
        <button
          type="button"
          class={quiet}
          data-testid={`save-export-${save.id}`}
          title={t("ui.saves.export.tip")}
          aria-describedby={`${kindId} ${dateId}`}
          onClick={() => onExport(save.id)}
        >
          <FrontGlyph name="export" />
          <span class={styles.actionWord}>{t("ui.saves.export")}</span>
        </button>
        <button
          type="button"
          class={`${quiet} ${styles.danger}`}
          data-testid={`save-delete-${save.id}`}
          title={t("ui.saves.delete.tip")}
          aria-describedby={`${kindId} ${dateId}`}
          onClick={onAskDelete}
        >
          <FrontGlyph name="delete" />
          <span class={styles.actionWord}>{t("ui.saves.delete")}</span>
        </button>
      </div>
      {loadable && !dev ? null : (
        <ul class={styles.notes} id={notesId} data-testid={`save-notes-${save.id}`}>
          {save.condition === "damaged" ? (
            <Note mark="damaged" glyph="warning" label={t("ui.saves.mark.damaged")} text={t("ui.saves.reason.damaged")} />
          ) : null}
          {save.condition === "newer" ? (
            <Note
              mark="newer"
              glyph="notice"
              label={t("ui.saves.mark.newer")}
              text={t("ui.saves.reason.newer", { saved: save.writtenBy ?? unknown, current: currentVersion })}
            />
          ) : null}
          {dev ? <Note mark="dev" glyph="dev" label={t("ui.saves.mark.dev")} text={t("ui.saves.mark.dev.tip")} /> : null}
        </ul>
      )}
    </li>
  );
}

interface ConfirmProps {
  readonly pending: Pending;
  readonly calendar: CalendarDef;
  readonly onKeep: () => void;
  readonly onDelete: () => void;
}

/** The question before a delete. "Keep" has the focus, so Enter and Escape both keep. */
function ConfirmDelete({ pending, calendar, onKeep, onDelete }: ConfirmProps) {
  const titleId = useId();
  const bodyId = useId();
  const keep = useRef<HTMLButtonElement>(null);
  const remove = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    keep.current?.focus();
  }, []);
  const { city, save } = pending;
  // The focus stays between the two answers while the question is open.
  const onKeyDown = (event: KeyboardEvent): void => {
    if (event.key !== "Tab") return;
    event.preventDefault();
    const next = event.target === keep.current ? remove.current : keep.current;
    next?.focus();
  };
  return (
    <div class={styles.scrim}>
      <div
        class={`${plate.plate} ${styles.confirm}`}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={bodyId}
        data-testid="saves-confirm"
        onKeyDown={onKeyDown}
      >
        <h2 class={styles.confirmTitle} id={titleId}>
          {t("ui.saves.confirm.title")}
        </h2>
        <div class={styles.confirmBody} id={bodyId}>
          <p class={styles.confirmSave}>
            <Knot tied={save.condition === "good"} />
            <span class={styles.lines}>
              <span class={styles.strong}>
                {city.number === undefined ? t(city.townKey) : t("ui.saves.city.numbered", { town: { key: city.townKey }, number: city.number })}
              </span>
              <span class={styles.sub}>
                <KindSign kind={save.kind} />
                {save.quick === true ? t("ui.saves.quick") : save.name === undefined ? t(KIND_KEYS[save.kind]) : t("ui.saves.name", { name: save.name })}
              </span>
              {save.year === null || save.dayOfYear === null ? null : (
                <span class={styles.sub}>{gameDateText(calendar, save.year, save.dayOfYear)}</span>
              )}
            </span>
          </p>
          <p class={styles.confirmNote}>{t("ui.saves.confirm.body")}</p>
        </div>
        <div class={styles.confirmActions}>
          <button ref={keep} type="button" class={button} data-testid="saves-confirm-keep" onClick={onKeep}>
            {t("ui.saves.confirm.keep")}
          </button>
          <button ref={remove} type="button" class={`${button} ${plate.peril}`} data-testid="saves-confirm-delete" onClick={onDelete}>
            {t("ui.saves.delete")}
          </button>
        </div>
      </div>
    </div>
  );
}

export function SavesScreen(props: SavesScreenProps) {
  const { calendar, cities, storageNotice, onImport, onNewGame, onClose } = props;
  const titleId = useId();
  const sheet = useRef<HTMLElement>(null);
  const returnTo = useRef<HTMLElement | null>(null);
  const scroll = useRef<HTMLDivElement>(null);
  const table = useRef<HTMLDivElement>(null);
  const [pendingId, setPendingId] = useState<string | null>(null);

  // The roomiest layout that fits. It is measured, not guessed from the window: the answer
  // depends on the language, the scale and the wording. The list is tried in each layout in
  // turn and keeps the first in which nothing would leave the sheet; the last always fits.
  useLayoutEffect(() => {
    const box = scroll.current;
    const grid = table.current;
    if (box === null || grid === null) return undefined;
    const measure = (): void => {
      for (const layout of LAYOUTS) {
        grid.dataset.layout = layout;
        if (box.scrollWidth <= box.clientWidth + 1) break;
      }
    };
    measure();
    if (typeof ResizeObserver === "undefined") return undefined;
    const observer = new ResizeObserver(measure);
    observer.observe(box);
    observer.observe(grid);
    return () => {
      observer.disconnect();
    };
  });

  // The question follows the list: when its save is gone, so is the question.
  let pending: Pending | null = null;
  for (const city of cities) {
    const save = city.saves.find((entry) => entry.id === pendingId);
    if (save !== undefined) pending = { city, save };
  }

  useEffect(() => {
    sheet.current?.focus();
  }, []);

  // The sheet is inert while the question is open, so the focus can only go back to it
  // once the question has left the screen: after the draw, not in the click.
  const open = pending !== null;
  useEffect(() => {
    if (open) return;
    const target = returnTo.current;
    returnTo.current = null;
    if (target === null) return;
    (target.isConnected ? target : sheet.current)?.focus();
  }, [open]);

  const askDelete = (saveId: string): void => {
    const active = sheet.current?.ownerDocument.activeElement;
    returnTo.current = active instanceof HTMLElement ? active : sheet.current;
    setPendingId(saveId);
  };
  const keep = (): void => {
    setPendingId(null);
  };
  const remove = (): void => {
    if (pending !== null) props.onDelete(pending.save.id);
    setPendingId(null);
  };
  const onKeyDown = (event: KeyboardEvent): void => {
    if (event.key !== "Escape") return;
    event.preventDefault();
    if (pending !== null) keep();
    else onClose();
  };

  const saveCount = cities.reduce((sum, city) => sum + city.saves.length, 0);
  // One button, in the head of the list or, with no save at all, among the first steps.
  const importButton = (
    <button type="button" class={button} data-testid="saves-import" title={t("ui.saves.import.tip")} onClick={onImport}>
      <FrontGlyph name="import" />
      {t("ui.saves.import")}
    </button>
  );

  return (
    <div class={styles.screen} data-testid="saves-screen" onKeyDown={onKeyDown}>
      <section
        ref={sheet}
        class={`${plate.plate} ${styles.sheet}`}
        aria-labelledby={titleId}
        tabIndex={-1}
        inert={pending !== null}
        data-empty={saveCount === 0 ? "yes" : "no"}
      >
        <header class={styles.head}>
          <div class={styles.headText}>
            <h1 class={styles.title} id={titleId}>
              {t("ui.saves.title")}
            </h1>
            {saveCount === 0 ? null : (
              <p class={styles.summary} data-testid="saves-summary">
                {t("ui.saves.summary", { cities: tp("ui.saves.cities", cities.length), saves: tp("ui.saves.count", saveCount) })}
              </p>
            )}
          </div>
          <div class={styles.headActions}>
            {saveCount === 0 ? null : importButton}
            <button
              type="button"
              class={`${plate.button} ${plate.cross}`}
              data-testid="saves-close"
              aria-label={t("ui.saves.close")}
              title={t("ui.saves.close")}
              onClick={onClose}
            >
              <FrontGlyph name="close" />
            </button>
          </div>
        </header>

        {storageNotice ? (
          <aside class={`${plate.fault} ${styles.notice}`} data-testid="saves-notice">
            <span class={`${plate.faultSign} ${styles.noticeGlyph}`}>
              <FrontGlyph name="notice" />
            </span>
            <div class={styles.noticeText}>
              <h2 class={styles.noticeTitle}>{t("ui.saves.notice.title")}</h2>
              <p class={styles.noticeBody}>{t("ui.saves.notice.body")}</p>
            </div>
            <button type="button" class={button} data-testid="saves-notice-dismiss" onClick={props.onDismissNotice}>
              {t("ui.saves.notice.dismiss")}
            </button>
          </aside>
        ) : null}

        {saveCount === 0 ? (
          <div class={styles.empty} data-testid="saves-empty">
            <span class={styles.emptyCord} aria-hidden="true">
              <span class={styles.emptyKnot} />
              <span class={styles.emptyKnot} />
              <span class={styles.emptyKnot} />
            </span>
            <h2 class={styles.emptyTitle}>{t("ui.saves.empty.title")}</h2>
            <p class={styles.emptyBody}>{t("ui.saves.empty.body")}</p>
            <div class={styles.emptyActions}>
              <button type="button" class={`${button} ${plate.deed}`} data-testid="saves-new" onClick={onNewGame}>
                <FrontGlyph name="sprout" />
                {t("ui.title.new")}
              </button>
              {importButton}
            </div>
            <p class={styles.emptyHint}>{t("ui.saves.empty.copy")}</p>
          </div>
        ) : (
          <div ref={scroll} class={styles.scroll}>
            <div ref={table} class={styles.table} data-testid="saves-table" data-layout="wide">
              <div class={styles.columns} aria-hidden="true">
                <span class={styles.columnKind}>{t("ui.saves.column.kind")}</span>
                <span>{t("ui.saves.column.gameDate")}</span>
                <span>{t("ui.saves.column.population")}</span>
                <span>{t("ui.saves.column.playTime")}</span>
                <span>{t("ui.saves.column.savedAt")}</span>
              </div>
              {cities.map((city) => (
                <CityGroup key={city.id} city={city} screen={props} onAskDelete={askDelete} />
              ))}
            </div>
          </div>
        )}
      </section>
      {pending === null ? null : <ConfirmDelete pending={pending} calendar={calendar} onKeep={keep} onDelete={remove} />}
    </div>
  );
}

interface GroupProps {
  readonly city: SaveCity;
  readonly screen: SavesScreenProps;
  readonly onAskDelete: (saveId: string) => void;
}

function CityGroup({ city, screen, onAskDelete }: GroupProps) {
  const headingId = useId();
  return (
    <section class={styles.city} aria-labelledby={headingId} data-testid={`saves-city-${city.id}`}>
      <header class={styles.cityHead}>
        <h2 class={styles.cityName} id={headingId}>
          {city.number === undefined ? t(city.townKey) : t("ui.saves.city.numbered", { town: { key: city.townKey }, number: city.number })}
        </h2>
        <span class={styles.cityMission}>{t("ui.saves.city.mission", { mission: { key: city.missionKey } })}</span>
        <span class={styles.cityCount}>{tp("ui.saves.count", city.saves.length)}</span>
      </header>
      <ul class={styles.rows}>
        {city.saves.map((save) => (
          <SaveRow
            key={save.id}
            save={save}
            calendar={screen.calendar}
            currentVersion={screen.currentVersion}
            timeZone={screen.timeZone}
            onLoad={screen.onLoad}
            onExport={screen.onExport}
            onAskDelete={() => onAskDelete(save.id)}
          />
        ))}
      </ul>
    </section>
  );
}
