// "What do I do next" (PRD 7.15): one line beside or under the goals about the first step of a
// first hamlet that is not done, with a mark per step. It takes the pointer only on its own
// plate, opens the dock category the line speaks of, and can be put away and called back.
// `LetterChip` is the way back to the Council's letter. `PlaceLabel` names a landmark of
// the map under the pointer (the valley's entry) and never takes the pointer.
//
// Once every step is done the shell folds the line after a while, and after the victory there is
// no guide at all (apps/game/src/guide/guidance.ts).
//
// In a low window (Guide.module.css) the button beside the goals is not drawn: `GuideChip`, a
// square button in the corner beside the dock, calls the line and puts it away, and the
// line lies under the top bar over the map like the letter, because there is no row to spare
// for it. Its button that opens a dock category puts it away again there: the tray needs
// the room.

import { toggleCategory } from "../actions";
import { guide, letter, placeLabel, setGuideDismissed, setLetterOpen, type GuideSample } from "../guidance";
import { moveHintDue } from "../hints";
import * as store from "../store";
import { t } from "../text/runtime";
import { voice } from "../voice"; // voice
import { CouncilLink } from "./CouncilLink";
import { CategoryGlyph, CloseGlyph } from "./glyphs";
import { lowWindow, tallWindow } from "../windowClass";
import { PennantGlyph, SheetGlyph, StepsGlyph } from "./guidanceGlyphs";
import styles from "./Guide.module.css";
import plate from "./plate.module.css";

const chip = `${plate.plate} ${plate.button} ${styles.chip}`;

/** The way back to the Council's letter; it stands beside the Bell. */
export function LetterChip() {
  const sample = letter.value;
  if (sample === null || sample.open) return null;
  // voice: a letter came during the mission. It waits here; it opens nothing by itself.
  const fresh = (voice.value?.letter.unread ?? 0) > 0;
  const label = t(fresh ? "guide.letter.new" : "guide.letter.reopen");
  return (
    <button type="button" class={`${chip} ${styles.sheet}`} data-testid="letter-reopen" data-new={fresh ? "yes" : "no"} title={label} aria-label={label} onClick={() => setLetterOpen(true)}>
      <SheetGlyph />
      {fresh ? <span class={styles.fresh} aria-hidden="true" /> : null}
    </button>
  );
}

/** The guide's switch beside the dock: calls the line and puts it away. Drawn in a low window only, where the button beside the goals is not. */
export function GuideChip() {
  const sample = guide.value;
  if (sample === null) return null;
  const shown = !sample.dismissed;
  const label = t(shown ? "guide.dismiss" : "guide.restore");
  return (
    <button type="button" class={`${chip} ${styles.switch}`} data-testid="guide-switch" title={label} aria-label={label} aria-expanded={shown} onClick={() => setGuideDismissed(shown)}>
      <StepsGlyph />
    </button>
  );
}

/** The guide's switch of the upright arrangement: a square button like its neighbours, so that the goals beside it have room for their numbers. */
export function GuidePill() {
  const sample = guide.value;
  if (sample === null) return null;
  const shown = !sample.dismissed;
  const label = t(shown ? "guide.dismiss" : "guide.restore");
  return (
    <button type="button" class={`${plate.plate} ${plate.button} ${styles.pill}`} data-testid="guide-switch" title={label} aria-label={label} aria-expanded={shown} onClick={() => setGuideDismissed(shown)}>
      <StepsGlyph />
    </button>
  );
}

function Steps({ sample }: { readonly sample: GuideSample }) {
  const done = sample.steps.filter((step) => step.done).length;
  return (
    <ol class={styles.steps} aria-label={t("guide.steps", { done, total: sample.steps.length })}>
      {sample.steps.map((step) => {
        const label = t(step.done ? "guide.step.state.done" : "guide.step.state.open", { name: { key: step.nameKey } });
        return (
          <li key={step.id} class={styles.step} data-step={step.id} data-done={step.done ? "yes" : "no"} data-current={step.id === sample.current ? "yes" : "no"} title={label} aria-label={label} />
        );
      })}
    </ol>
  );
}

export function Guide() {
  const sample = guide.value;
  if (sample === null) return null;
  if (sample.dismissed) {
    return (
      <div class={styles.box} data-testid="guide" data-state="away">
        <button type="button" class={`${chip} ${styles.restore}`} data-testid="guide-restore" title={t("guide.restore")} aria-label={t("guide.restore")} onClick={() => setGuideDismissed(false)}>
          <StepsGlyph />
          <span class={styles.restoreWords}>{t("guide.restore")}</span>
        </button>
      </div>
    );
  }
  const category = sample.category;
  // Also with something of the category in hand: the button has done its work, and a press on it would put that away.
  const open = category !== null && store.dockSelection.value === category;
  return (
    <div class={styles.box} data-testid="guide" data-state="shown" data-step={sample.current ?? "done"}>
      <section class={`${plate.plate} ${styles.guide}`} aria-label={t("guide.title")}>
        <Steps sample={sample} />
        <p class={styles.line} data-value="line" aria-live="polite">
          {t(sample.lineKey, sample.lineParams)}
          {sample.hintKey === undefined || !moveHintDue.value ? null : (
            <span class={styles.hint} data-value="hint">
              {/* The first-time hint names keys and the mouse; a phone held upright, and whoever pressed with a finger, has fingers. */}
              {t(sample.hintKey === "guide.hint.moveView" && (tallWindow() || store.pointerKind.value === "touch") ? "guide.hint.moveViewTouch" : sample.hintKey)}
            </span>
          )}
        </p>
        {category === null || open ? null : (
          <button
            type="button"
            class={`${plate.button} ${plate.lump} ${styles.open}`}
            data-testid="guide-open"
            title={t("guide.open", { category: { key: `ui.dock.category.${category}` } })}
            aria-label={t("guide.open", { category: { key: `ui.dock.category.${category}` } })}
            onClick={() => {
              toggleCategory(category);
              if (lowWindow() || tallWindow()) setGuideDismissed(true);
            }}
          >
            <CategoryGlyph category={category} />
          </button>
        )}
        {/* On a phone the sheet covers the line by itself. */}
        {sample.page === undefined ? null : <CouncilLink page={sample.page} />}
        <button type="button" class={`${plate.button} ${plate.cross} ${styles.close}`} data-testid="guide-dismiss" aria-label={t("guide.dismiss")} title={t("guide.dismiss")} onClick={() => setGuideDismissed(true)}>
          <CloseGlyph />
        </button>
      </section>
    </div>
  );
}

export function PlaceLabel() {
  const label = placeLabel.value;
  if (label === null) return null;
  return (
    <div class={`${plate.plate} ${styles.place}`} data-testid="place-label" data-beside-panel={store.inspector.value === null ? undefined : "yes"} style={{ "--rc-at-x": `${label.x}px`, "--rc-at-y": `${label.y}px` }}>
      <span class={styles.placeName}>
        <PennantGlyph />
        {t(label.nameKey, label.nameParams)}
      </span>
      {label.noteKey === null ? null : <span class={styles.placeNote}>{t(label.noteKey)}</span>}
    </div>
  );
}
