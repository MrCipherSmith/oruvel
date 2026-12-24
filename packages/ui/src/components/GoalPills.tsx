// Goal pills (PRD 9.1, FR-MISS-03): one pill per mission goal with a progress fill and its
// value. When the row does not fit between the status cluster and the time control it
// gives way to a single summary pill. With no goals (Open Valley) nothing is drawn.

import { useLayoutEffect, useRef, useState } from "preact/hooks";

import { openCouncil } from "../actions";
import type { GoalSample } from "../bridge";
import * as store from "../store";
import { t } from "../text/runtime";
import { windowClass } from "../windowClass";
import { CheckGlyph } from "./glyphs";
import styles from "./GoalPills.module.css";
import plate from "./plate.module.css";

const openOverview = (): void => {
  openCouncil("overview");
};

/** Share of the goal reached, as a whole percentage from 0 to 100. */
export function goalPercent(goal: GoalSample): number {
  if (goal.met) return 100;
  if (goal.target <= 0) return 0;
  return Math.min(100, Math.max(0, Math.floor((goal.value * 100) / goal.target)));
}

function GoalPill({ goal }: { readonly goal: GoalSample }) {
  const state = t(goal.met ? "ui.goals.met" : "ui.goals.open");
  // What the goal counts (a goods goal: the stores, not the stalls) stands in the pill's own tip.
  const tip = goal.noteKey === undefined ? state : `${state}. ${t(goal.noteKey, goal.noteParams)}`;
  return (
    <button type="button" class={`${plate.plate} ${plate.button} ${styles.pill}`} data-goal={goal.id} data-met={goal.met ? "yes" : "no"} title={tip} onClick={openOverview}>
      <span class={styles.label}>
        {goal.met ? <CheckGlyph /> : null}
        {t(goal.labelKey, goal.labelParams)}
      </span>
      <span class={styles.value}>{goal.flag === true ? state : t("ui.goals.progress", { value: goal.value, target: goal.target })}</span>
      <span class={styles.track}>
        <span class={styles.fill} style={{ inlineSize: `${goalPercent(goal)}%` }} />
      </span>
    </button>
  );
}

export function GoalPills() {
  const goals = store.goals.value;
  const box = useRef<HTMLDivElement>(null);
  const row = useRef<HTMLUListElement>(null);
  const [narrow, setCollapsed] = useState(false);
  // A tall window has room for the one pill only, whatever the row measures. A low one keeps
  // the one pill too: when its top bar wraps, the goals' box is alone beside the status and
  // has room for the row of pills, which then made the bar two lines for good.
  const collapsed = narrow || windowClass.value !== "full";

  useLayoutEffect(() => {
    const boxElement = box.current;
    const rowElement = row.current;
    if (boxElement === null || rowElement === null || typeof ResizeObserver === "undefined") return undefined;
    const measure = (): void => {
      setCollapsed(rowElement.scrollWidth > boxElement.clientWidth);
    };
    const observer = new ResizeObserver(measure);
    observer.observe(boxElement);
    observer.observe(rowElement);
    measure();
    return () => {
      observer.disconnect();
    };
  }, [goals.length]);

  if (goals.length === 0) return null;
  const met = goals.filter((goal) => goal.met).length;
  return (
    <div ref={box} class={styles.box}>
      <ul ref={row} class={collapsed ? `${styles.row} ${styles.rowAway}` : styles.row} aria-label={t("ui.goals.label")} aria-hidden={collapsed} inert={collapsed}>
        {goals.map((goal) => (
          <li key={goal.id} class={styles.cell}>
            <GoalPill goal={goal} />
          </li>
        ))}
      </ul>
      {collapsed ? (
        <button type="button" class={`${plate.plate} ${plate.button} ${styles.summary}`} data-goals="summary" onClick={openOverview}>
          {t("ui.goals.summary", { met, total: goals.length })}
        </button>
      ) : null}
    </div>
  );
}
