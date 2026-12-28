// The title screen (FR-SAVE-01): the name, "Continue" with the latest save, a new game, the
// saves, the settings when there are any, and the version. The picture under it is not part
// of the screen: it outlives it (title/titlePicture.ts).

import type { CalendarDef } from "@rc/content";
import { useEffect, useRef } from "preact/hooks";

import type { ContinueSave, OfferedMission } from "../front";
import type { HomeScreenWay } from "../settings";
import { t } from "../text/runtime";
import { gameDateText } from "../text/saveText";
import { DateDial } from "./DateDial";
import { FrontGlyph } from "./frontGlyphs";
import plate from "./plate.module.css";
import styles from "./TitleScreen.module.css";

export interface TitleScreenProps {
  readonly calendar: CalendarDef;
  /** Version of the running build. */
  readonly version: string;
  /** The most recent good save, or null when there is none. */
  readonly continueSave: ContinueSave | null;
  readonly nextMission?: OfferedMission | undefined;
  readonly onContinue: (saveId: string) => void;
  /** The towns of the other missions, each by its newest good save. */
  readonly towns?: readonly ContinueSave[];
  /** Later missions that can be begun. */
  readonly offered?: readonly OfferedMission[];
  /** Without an id: the first mission. */
  readonly onNewGame: (missionId?: string) => void;
  readonly onLoad: () => void;
  /** Left out while there are no settings: the entry is then not shown. */
  readonly onSettings?: () => void;
  /** How the game gets onto the Home Screen; left out where there is no way or it is there already. */
  readonly homeScreen?: HomeScreenWay;
  readonly onHomeScreen?: () => void;
}

/**
 * The name as a drawn block: the words that carry it stand large, a joining word between them
 * small. It is the text of the catalogue, cut at its spaces and nothing else.
 */
function Name() {
  const words = t("ui.title.name").split(" ");
  return (
    <h1 class={styles.name} data-testid="title-name">
      {words.map((word, index) => {
        const joins = index > 0 && index < words.length - 1;
        return (
          <span key={index} class={joins ? styles.joint : styles.word}>
            {word}
            {index < words.length - 1 ? " " : null}
          </span>
        );
      })}
    </h1>
  );
}

/** The sun on the river's line: closes the name and opens the line under it. */
function Rule() {
  return (
    <svg class={styles.rule} viewBox="0 0 320 24" aria-hidden="true">
      <path class={styles.ruleRiver} d="M4 14c18-9 34-9 52 0s34 9 52 0" />
      <path class={styles.ruleRiver} d="M212 14c18-9 34-9 52 0s34 9 52 0" />
      <path class={styles.ruleSun} d="M145 18a15 15 0 0 1 30 0Z" />
      <path class={styles.ruleRiver} d="M128 21.5h64" />
    </svg>
  );
}

export function TitleScreen({ calendar, version, continueSave, nextMission, towns = [], offered = [], onContinue, onNewGame, onLoad, onSettings, homeScreen, onHomeScreen }: TitleScreenProps) {
  const first = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    first.current?.focus({ preventScroll: true });
  }, []);
  const entry = (id: string, label: string, onSelect: () => void, note?: string) => (
    <li key={id} class={styles.entryCell}>
      <button type="button" class={`${plate.button} ${plate.lump} ${styles.entry}`} data-testid={id} onClick={onSelect}>
        {label}
        {note === undefined ? null : <span class={styles.entryNote}>{note}</span>}
      </button>
    </li>
  );
  return (
    <main class={styles.screen} data-testid="title-screen">
      <div class={styles.layout}>
        <header class={styles.masthead}>
          <Name />
          <Rule />
          <p class={styles.tagline}>{t("ui.title.tagline")}</p>
        </header>
        <nav class={styles.menu} aria-label={t("ui.title.menu")}>
          {continueSave === null && nextMission !== undefined ? (
            <button ref={first} type="button" class={`${plate.button} ${plate.lump} ${plate.deed} ${styles.primary}`} data-testid="title-continue-story" onClick={() => onNewGame(nextMission.id)}>
              <span class={styles.primaryText}>
                <span class={styles.primaryLabel}>{t("ui.title.continue")}</span>
                <span class={styles.primaryNote}>{t("ui.title.mission", { mission: { key: nextMission.titleKey } })}</span>
              </span>
              <span class={styles.arrow}>
                <FrontGlyph name="forward" />
              </span>
            </button>
          ) : continueSave === null ? (
            <button ref={first} type="button" class={`${plate.button} ${plate.lump} ${plate.deed} ${styles.primary}`} data-testid="title-new" onClick={() => onNewGame()}>
              <span class={styles.primaryText}>
                <span class={styles.primaryLabel}>{t("ui.title.new")}</span>
              </span>
              <span class={styles.arrow}>
                <FrontGlyph name="forward" />
              </span>
            </button>
          ) : (
            <button ref={first} type="button" class={`${plate.button} ${plate.lump} ${plate.deed} ${styles.primary}`} data-testid="title-continue" title={t("ui.title.continue.tip")} onClick={() => onContinue(continueSave.saveId)}>
              <DateDial calendar={calendar} dayOfYear={continueSave.dayOfYear} />
              <span class={styles.primaryText}>
                <span class={styles.primaryLabel}>{t("ui.title.continue")}</span>
                <span class={styles.primaryNote}>
                  <span class={styles.primaryTown} data-testid="title-continue-town">
                    {t(continueSave.townKey)}
                  </span>
                  <span data-testid="title-continue-date">{gameDateText(calendar, continueSave.year, continueSave.dayOfYear)}</span>
                </span>
              </span>
              <span class={styles.arrow}>
                <FrontGlyph name="forward" />
              </span>
            </button>
          )}
          <ul class={styles.entries}>
            {towns.map((town, index) =>
              entry(`title-town-${String(index)}`, t("ui.title.town", { town: { key: town.townKey } }), () => onContinue(town.saveId), gameDateText(calendar, town.year, town.dayOfYear)),
            )}
            {offered.filter(({ id }) => continueSave !== null || id !== nextMission?.id).map(({ id, titleKey, begun }) =>
              entry(`title-mission-${id}`, t(begun === true ? "ui.title.mission.again" : "ui.title.mission", { mission: { key: titleKey } }), () => onNewGame(id)),
            )}
            {continueSave === null && nextMission === undefined ? null : entry("title-new", t("ui.title.new"), () => onNewGame())}
            {entry("title-load", t("ui.title.load"), onLoad)}
            {onSettings === undefined ? null : entry("title-settings", t("ui.title.settings"), onSettings)}
            {homeScreen === undefined || onHomeScreen === undefined ? null : entry("title-home", t("ui.title.home"), onHomeScreen, t(homeScreen === "share" ? "ui.title.home.share" : "ui.title.home.ask"))}
          </ul>
        </nav>
      </div>
      <p class={styles.version} data-testid="title-version">
        {t("ui.title.version", { version })}
      </p>
    </main>
  );
}
