// The note on the residents: who came and left, who is expected, and what holds more back. It
// opens under the goal about residents, or under the status cluster where no goal is about them
// (D_residents_once); with a goal its first line is the goal in words, in place of the bare number.

import { computed } from "@preact/signals";

import * as store from "../store";
import { t } from "../text/runtime";
import { populationLines } from "../view";
import { CouncilLink } from "./CouncilLink";
import { NoteClose } from "./NoteClose";
import plate from "./plate.module.css";
import { BookLink } from "./RefBook";
import styles from "./StatusCluster.module.css";

const lines = computed((): readonly string[] => {
  const goal = store.goals.value.find((one) => one.kind === "population");
  if (goal === undefined) return populationLines.value;
  const words = `${t(goal.labelKey, goal.labelParams)}: ${t("ui.goals.progress", { value: goal.value, target: goal.target })}. ${t(goal.met ? "ui.goals.met" : "ui.goals.open")}`;
  return [words, ...populationLines.value.slice(store.missing.value.includes("population") ? 0 : 1)];
});

/** `class`: where it stands, by its place. */
export function PeopleNote({ class: place }: { readonly class: string }) {
  if (lines.value.length === 0) return null;
  return (
    <div class={`${plate.plate} ${place}`} role="status" data-testid="status-note" data-note="people" data-note-box="yes">
      <NoteClose />
      {lines.value.map((line, index) => (
        <p key={index} class={styles.noteLine}>{line}</p>
      ))}
      <CouncilLink page="hands" />
      <BookLink topic="arrivals" testId="status-book" />
    </div>
  );
}
