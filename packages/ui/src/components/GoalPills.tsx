// The goals (PRD 9.1, FR-MISS-03; D_compact_top_bar): one plate in the middle of the top bar.
// Each goal is a sign with how much there is and how much is asked, over a thin progress mark;
// a goal that is met has a check on its sign. The words are in the tip, for a screen reader,
// and in the note that a press opens under the plate: there every goal has its name, its
// numbers, and what it counts (the granaries, not the stalls).
//
// Residents are said once on the screen (D_residents_once): with a goal about them the status
// cluster has no cell of its own, and the goal opens the people's note, here under the plate.
//
// When the plate does not fit in its place it folds: the residents stay, and one short button
// stands for all goals and opens their note. After the victory, when the player stays, the core
// has no goals any more: the plate then says that the mission is done and keeps the numbers the
// goals were about. Without a mission nothing is drawn.

import { useLayoutEffect, useRef, useState } from "preact/hooks";

import type { DoneFigure, GoalSample } from "../bridge";
import * as store from "../store";
import { num, t } from "../text/runtime";
import { populationTip, vacancyText } from "../view";
import { CheckGlyph } from "./glyphs";
import { GoalIcon } from "./GoalIcon";
import { PennantGlyph } from "./guidanceGlyphs";
import styles from "./GoalPills.module.css";
import plate from "./plate.module.css";
import { CouncilLink } from "./CouncilLink";
import { NoteClose } from "./NoteClose";
import { PeopleNote } from "./PeopleNote";
import { BookLink } from "./RefBook";

type Shown = GoalSample | DoneFigure;

const isGoal = (goal: Shown): goal is GoalSample => "target" in goal;

/** Share of the goal reached, as a whole percentage from 0 to 100. */
export function goalPercent(goal: GoalSample): number {
  if (goal.met) return 100;
  if (goal.target <= 0) return 0;
  return Math.min(100, Math.max(0, Math.floor((goal.value * 100) / goal.target)));
}

const stateOf = (goal: GoalSample): string => t(goal.met ? "ui.goals.met" : "ui.goals.open");
const numbersOf = (goal: Shown): string =>
  !isGoal(goal) ? num(goal.value) : goal.flag === true ? stateOf(goal) : t("ui.goals.progress", { value: goal.value, target: goal.target });

/** A goal in words: its name with its numbers, whether it is met, and what it counts. */
function wordsOf(goal: Shown): string {
  return [
    `${t(goal.labelKey, goal.labelParams)}: ${numbersOf(goal)}`,
    ...(isGoal(goal) && goal.flag !== true ? [stateOf(goal)] : []),
    ...(goal.noteKey === undefined ? [] : [t(goal.noteKey, goal.noteParams)]),
  ].join(". ");
}

const toggle = (note: "goals" | "people"): void => {
  store.statusNote.value = store.statusNote.value === note ? null : note;
};
const press = (): void => {
  toggle("goals");
};
/** Residents have a note of their own: who comes, and what holds more back. */
const noteOf = (goal: Shown): "goals" | "people" => (goal.kind === "population" ? "people" : "goals");

function Amount({ goal, away }: { readonly goal: Shown; readonly away: boolean }) {
  // The one place of this number on the screen is found by the same name as the cluster's cell.
  const name = goal.kind === "population" && !away ? "population" : undefined;
  if (!isGoal(goal)) return <span class={styles.value} data-value={name}>{num(goal.value)}</span>;
  if (goal.flag === true) return <span class={styles.value}>{stateOf(goal)}</span>;
  return (
    <span class={styles.amount}>
      <span class={styles.numbers}>
        {/* As wide as the target from the start, so that nothing moves when the number gains a digit. */}
        <span class={styles.value} data-value={name} data-room={num(goal.target)}>
          {num(goal.value)}
        </span>
        <span class={styles.target}>{t("ui.goals.target", { target: goal.target })}</span>
      </span>
      <span class={styles.track}>
        <span class={styles.fill} style={{ inlineSize: `${goalPercent(goal)}%` }} />
      </span>
    </span>
  );
}

/** `away`: it stands in the plate that is only measured, not seen. */
function Goal({ goal, away = false }: { readonly goal: Shown; readonly away?: boolean }) {
  const note = noteOf(goal);
  const words = wordsOf(goal);
  const more = (text: string, between: string): string => (note === "people" && text !== "" ? `${words}${between}${text}` : words);
  const met = isGoal(goal) ? (goal.met ? "yes" : "no") : undefined;
  return (
    <button
      type="button" class={`${plate.button} ${styles.goal}`} data-goal={goal.id} data-met={met} title={more(populationTip.value, "\n")} aria-label={more(vacancyText.value, ". ")}
      aria-expanded={store.statusNote.value === note} onClick={() => toggle(note)}
    >
      <span class={styles.sign}>
        <GoalIcon goal={goal} />
        {met === "yes" ? (
          <span class={styles.check}>
            <CheckGlyph />
          </span>
        ) : null}
      </span>
      <Amount goal={goal} away={away} />
    </button>
  );
}

/** The first cell after the victory: a check and the words, or the short word in a narrower bar (the style sheet chooses). */
function DoneMark() {
  const words = t("ui.goals.done.note");
  return (
    <button type="button" class={`${plate.button} ${styles.goal} ${styles.done}`} data-goals-done="yes" title={words} aria-label={words} aria-expanded={store.statusNote.value === "goals"} onClick={press}>
      <CheckGlyph />
      <span class={styles.doneWords}>{t("ui.goals.done")}</span>
      <span class={styles.doneShort}>{t("ui.goals.done.short")}</span>
    </button>
  );
}

/** The goals in words, under the plate: what a finger gets in place of the tip. */
function GoalsNote({ shown, done }: { readonly shown: readonly Shown[]; readonly done: boolean }) {
  if (store.statusNote.value !== "goals") return null;
  return (
    <div class={`${plate.plate} ${styles.note}`} role="status" data-testid="goals-note" data-note-box="yes">
      <NoteClose />
      <p class={styles.noteTitle}>{t(done ? "ui.goals.done.note" : "ui.goals.label")}</p>
      {shown.map((goal) => (
        <div key={goal.id} class={styles.noteGoal} data-note-goal={goal.id}>
          <GoalIcon goal={goal} />
          <span>{t(goal.labelKey, goal.labelParams)}</span>
          <span class={styles.noteNumbers}>
            {isGoal(goal) && goal.met ? <CheckGlyph /> : null}
            {numbersOf(goal)}
          </span>
          {goal.noteKey === undefined ? null : <p class={styles.noteWords}>{t(goal.noteKey, goal.noteParams)}</p>}
        </div>
      ))}
      <CouncilLink page="overview" />
      <BookLink topic="goals" testId="goals-book" />
    </div>
  );
}

/** The plate where there is no room for it: the residents, and a button for all goals. */
function Folded({ shown, done }: { readonly shown: readonly Shown[]; readonly done: boolean }) {
  const residents = shown.find((goal) => goal.kind === "population");
  const met = shown.filter((goal) => isGoal(goal) && goal.met).length;
  const words = done ? t("ui.goals.done.short") : t("ui.goals.summary", { met, total: shown.length });
  const open = store.statusNote.value === "goals";
  if (residents === undefined) {
    return (
      <button type="button" class={`${plate.plate} ${plate.button} ${styles.summary}`} data-goals="summary" aria-expanded={open} onClick={press}>
        {words}
      </button>
    );
  }
  return (
    <div class={`${plate.plate} ${styles.row}`}>
      <div class={styles.cell}>
        <Goal goal={residents} />
      </div>
      <div class={styles.cell}>
        <button type="button" class={`${plate.button} ${styles.goal}`} data-goals="summary" title={words} aria-label={words} aria-expanded={open} onClick={press}>
          <span class={styles.icon}>{done ? <CheckGlyph /> : <PennantGlyph />}</span>
          {done ? null : (
            <span class={styles.numbers}>
              <span class={`${styles.value} ${styles.few}`}>{num(met)}</span>
              <span class={styles.target}>{t("ui.goals.target", { target: shown.length })}</span>
            </span>
          )}
        </button>
      </div>
    </div>
  );
}

export function GoalPills() {
  const goals = store.goals.value;
  const finished = goals.length === 0 ? store.missionDone.value : null;
  const shown: readonly Shown[] = finished === null ? goals : finished.figures;
  const box = useRef<HTMLDivElement>(null);
  const row = useRef<HTMLUListElement>(null);
  const [collapsed, setCollapsed] = useState(false);
  const empty = goals.length === 0 && finished === null;

  useLayoutEffect(() => {
    const boxElement = box.current;
    const rowElement = row.current;
    if (boxElement === null || rowElement === null || typeof ResizeObserver === "undefined") return undefined;
    // The box is as wide as its place allows and never as wide as what it holds (the style
    // sheet; `--rc-goals-row` tells it the plate's wish), so folding cannot change the answer.
    const measure = (): void => {
      const wish = Math.ceil(rowElement.getBoundingClientRect().width);
      boxElement.style.setProperty("--rc-goals-row", `${String(wish)}px`);
      setCollapsed(wish > Math.ceil(boxElement.getBoundingClientRect().width));
    };
    const observer = new ResizeObserver(measure);
    observer.observe(boxElement);
    observer.observe(rowElement);
    measure();
    return () => {
      observer.disconnect();
    };
  }, [empty]);

  if (empty) return null;
  return (
    <div ref={box} class={styles.box} data-goals-box="yes">
      <ul
        ref={row} class={`${plate.plate} ${styles.row} ${collapsed ? styles.rowAway : ""}`} data-goals={collapsed ? "away" : "plate"} data-done={finished === null ? undefined : "yes"}
        aria-label={t("ui.goals.label")} aria-hidden={collapsed} inert={collapsed}
      >
        {finished === null ? null : (
          <li class={styles.cell}>
            <DoneMark />
          </li>
        )}
        {shown.map((goal) => (
          <li key={goal.id} class={styles.cell}>
            <Goal goal={goal} away={collapsed} />
          </li>
        ))}
      </ul>
      {collapsed ? <Folded shown={shown} done={finished !== null} /> : null}
      {store.statusNote.value === "people" && store.peopleAmongGoals.value ? <PeopleNote class={styles.note ?? ""} /> : null}
      <GoalsNote shown={shown} done={finished !== null} />
    </div>
  );
}
