// The title screen (FR-SAVE-01): the game's name, then "Continue" as the first and largest
// action with the city and the in-game date of the latest good save, then New game, Load
// and Settings, and the build version in a corner. With no save to continue, "New game" is
// the first and largest action. Everything comes in as props and leaves as callbacks.

import type { CalendarDef } from "@rc/content";
import { useEffect, useRef } from "preact/hooks";

import type { ContinueSave } from "../front";
import { t } from "../text/runtime";
import { gameDateText } from "../text/saveText";
import { DateDial } from "./DateDial";
import { FrontGlyph, type FrontGlyphName } from "./frontGlyphs";
import plate from "./plate.module.css";
import styles from "./TitleScreen.module.css";
import { ValleyDawn } from "./ValleyDawn";

export interface TitleScreenProps {
  readonly calendar: CalendarDef;
  /** Version of the running build. */
  readonly version: string;
  /** The most recent good save, or null when there is none. */
  readonly continueSave: ContinueSave | null;
  readonly onContinue: (saveId: string) => void;
  readonly onNewGame: () => void;
  readonly onLoad: () => void;
  /** Left out while there are no settings: the entry is then not shown. */
  readonly onSettings?: () => void;
}

interface EntryProps {
  readonly id: string;
  readonly glyph: FrontGlyphName;
  readonly label: string;
  readonly onSelect: () => void;
}

function Entry({ id, glyph, label, onSelect }: EntryProps) {
  return (
    <li class={styles.entryCell}>
      <button type="button" class={`${plate.button} ${styles.entry}`} data-testid={id} onClick={onSelect}>
        <span class={styles.entryGlyph}>
          <FrontGlyph name={glyph} />
        </span>
        <span class={styles.entryLabel}>{label}</span>
      </button>
    </li>
  );
}

/** A short rule under the name: the river, with the sun standing over its source. */
function Ornament() {
  return (
    <svg class={styles.ornament} viewBox="0 0 132 20" aria-hidden="true">
      <path class={styles.ornamentRiver} d="M30 11c9-7 17-7 26 0s17 7 26 0 17-7 26 0 13 6 20 2" />
      <circle class={styles.ornamentSun} cx="11" cy="10" r="8" />
    </svg>
  );
}

export function TitleScreen({ calendar, version, continueSave, onContinue, onNewGame, onLoad, onSettings }: TitleScreenProps) {
  const first = useRef<HTMLButtonElement>(null);
  // The first action takes the focus, so that Enter alone continues the game.
  useEffect(() => {
    first.current?.focus();
  }, []);

  return (
    <main class={styles.screen} data-testid="title-screen">
      <ValleyDawn />
      <div class={styles.column}>
        <header class={styles.masthead}>
          <h1 class={styles.name} data-testid="title-name">
            {t("ui.title.name")}
          </h1>
          <Ornament />
          <p class={styles.tagline}>{t("ui.title.tagline")}</p>
        </header>

        <nav class={styles.menu} aria-label={t("ui.title.menu")}>
          {continueSave === null ? (
            <button ref={first} type="button" class={`${plate.button} ${styles.primary}`} data-testid="title-new" onClick={onNewGame}>
              <span class={styles.primaryGlyph}>
                <FrontGlyph name="sprout" />
              </span>
              <span class={styles.primaryText}>
                <span class={styles.primaryLabel}>{t("ui.title.new")}</span>
              </span>
              <span class={styles.primaryArrow}>
                <FrontGlyph name="forward" />
              </span>
            </button>
          ) : (
            <button
              ref={first}
              type="button"
              class={`${plate.button} ${styles.primary}`}
              data-testid="title-continue"
              title={t("ui.title.continue.tip")}
              onClick={() => onContinue(continueSave.saveId)}
            >
              <DateDial calendar={calendar} dayOfYear={continueSave.dayOfYear} />
              <span class={styles.primaryText}>
                <span class={styles.primaryLabel}>{t("ui.title.continue")}</span>
                <span class={styles.primaryTown} data-testid="title-continue-town">
                  {t(continueSave.townKey)}
                </span>
                <span class={styles.primaryDate} data-testid="title-continue-date">
                  {gameDateText(calendar, continueSave.year, continueSave.dayOfYear)}
                </span>
              </span>
              <span class={styles.primaryArrow}>
                <FrontGlyph name="forward" />
              </span>
            </button>
          )}
          <ul class={`${plate.plate} ${styles.entries}`}>
            {continueSave === null ? null : <Entry id="title-new" glyph="sprout" label={t("ui.title.new")} onSelect={onNewGame} />}
            <Entry id="title-load" glyph="stack" label={t("ui.title.load")} onSelect={onLoad} />
            {onSettings === undefined ? null : <Entry id="title-settings" glyph="sliders" label={t("ui.title.settings")} onSelect={onSettings} />}
          </ul>
        </nav>
      </div>
      <p class={`${plate.plate} ${styles.version}`} data-testid="title-version">
        {t("ui.title.version", { version })}
      </p>
    </main>
  );
}
