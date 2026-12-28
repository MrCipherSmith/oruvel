// The status cluster (PRD 9.1, top left; D_compact_top_bar): the Year Ring with the date, the
// purse, the people, and the mood as a word with a step bar. Each cell is a button of two lines
// in a full window: a sign with the figure, and under it the one fact that is needed most often:
//
//  - the date: the season and the year;
//  - the purse (two rings): the month's change, or on debt, in words, what is left to the limit;
//  - the people (a head and shoulders): the free places;
//  - the food (an ear): for how many months it lasts, over the months to the harvest
//    (D_food_seen_ahead); a warning sign stands beside it while the food falls short;
//  - the mood: its steps as a bar.
//
// The people's cell stands only in a town without a goal about residents (D_residents_once):
// else the goal shows the number and opens the people's note.
//
// Everything else is one press away. A press opens the cell's note under the cluster, which
// begins with the cell's name and figure in words: the date in words, the next season and the
// forecast; the purse against the Council's limit; who came and left, who is expected and what holds more back;
// what the mood does. The same lines are the cell's tip, and a screen reader is told the name
// and the figure (`...Spoken` in view.ts), so no sign has to be known beforehand.
//
// In a low window (a phone held sideways) the cluster is one row: the ring, and a caption over
// a value for the purse, the people and the mood. In a tall window (a phone held upright) it is
// one strip across the window with the date beside the ring. In both the caption is in words,
// no sign is drawn, and on debt the purse's caption says so.

import * as store from "../store";
import { t } from "../text/runtime";
import {
  dateLine, dateShort, debtText, foodLines, foodSpoken, foodText, foodTip, fundsChangeText, fundsSpoken, fundsText, harvestText, moodLines, moodSpoken, moodTip, populationSpoken, populationText, populationTip, purseLines, purseTip,
  ringTip, seasonLine, vacancyText,
} from "../view";
import { windowClass } from "../windowClass";
import { EarGlyph, PersonGlyph, RingsGlyph, TrendGlyph, WarnGlyph, type Trend } from "./glyphs";
import plate from "./plate.module.css";
import { CouncilLink } from "./CouncilLink";
import { NoteClose } from "./NoteClose";
import { PeopleNote } from "./PeopleNote";
import { BookLink } from "./RefBook";
import styles from "./StatusCluster.module.css";
import { YearRing } from "./YearRing";

const TREND_KEYS: Readonly<Record<Trend, string>> = {
  rising: "ui.status.funds.trend.rising",
  steady: "ui.status.funds.trend.steady",
  falling: "ui.status.funds.trend.falling",
};

const item = `${plate.button} ${styles.item}`;

const toggleNote = (note: Exclude<store.StatusNoteId, "goals">): void => {
  store.statusNote.value = store.statusNote.value === note ? null : note;
};

function DateItem() {
  return (
    <button
      type="button" class={`${plate.button} ${styles.date}`} title={ringTip} aria-expanded={store.statusNote.value === "date"}
      onClick={() => toggleNote("date")}
    >
      <YearRing />
      <span class={styles.lines}>
        <span class={styles.value}>{windowClass.value === "tall" ? dateShort : dateLine}</span>
        <span class={styles.sub}>{seasonLine}</span>
      </span>
    </button>
  );
}

function FundsItem() {
  const change = store.fundsMonthlyChange.value;
  // No trend is drawn while the simulation keeps no monthly balance (`UiSample.missing`).
  const known = !store.missing.value.includes("fundsMonthlyChange");
  const trend: Trend = change > 0 ? "rising" : change < 0 ? "falling" : "steady";
  const trendText = known ? t(TREND_KEYS[trend]) : t("ui.status.funds.label");
  const owing = (store.purse.value?.owed ?? 0) > 0;
  return (
    <button
      type="button" class={`${item} ${styles.funds}`} title={purseTip} aria-label={fundsSpoken} data-debt={owing ? "true" : "false"}
      aria-expanded={store.statusNote.value === "funds"}
      onClick={() => toggleNote("funds")}
    >
      <span class={styles.caption}>{t(owing ? "ui.status.funds.owing" : "ui.status.funds.label")}</span>
      <span class={styles.value} data-trend={known ? trend : "unknown"}>
        <span class={styles.sign}>
          <RingsGlyph />
        </span>
        <span data-value="funds">{fundsText}</span>
        {known ? <TrendGlyph trend={trend} label={trendText} /> : null}
      </span>
      {owing ? <span class={styles.debt} data-value="debt">{debtText}</span> : <span class={styles.sub}>{fundsChangeText}</span>}
    </button>
  );
}

function PopulationItem() {
  return (
    <button
      type="button" class={`${item} ${styles.people}`} title={populationTip} aria-label={populationSpoken} aria-expanded={store.statusNote.value === "people"}
      onClick={() => toggleNote("people")}
    >
      <span class={styles.caption}>{t("ui.status.population.label")}</span>
      <span class={styles.value}>
        <span class={styles.sign}>
          <PersonGlyph />
        </span>
        <span data-value="population">{populationText}</span>
      </span>
      <span class={styles.sub} data-value="vacancy">
        {vacancyText}
      </span>
    </button>
  );
}

function FoodItem() {
  const food = store.food.value;
  if (food === null) return null;
  const short = food.state === "short";
  return (
    <button
      type="button" class={`${item} ${styles.food}`} title={foodTip} aria-label={foodSpoken} aria-expanded={store.statusNote.value === "food"}
      data-state={food.state} data-short={short ? "true" : "false"}
      onClick={() => toggleNote("food")}
    >
      <span class={styles.caption}>{t("ui.status.food.label")}</span>
      <span class={styles.value}>
        <span class={styles.sign}>
          <EarGlyph />
        </span>
        <span data-value="food">{foodText}</span>
        {short ? <span class={styles.short}><WarnGlyph /></span> : null}
      </span>
      <span class={styles.sub} data-value="harvest">{harvestText}</span>
    </button>
  );
}

function MoodItem() {
  const mood = store.mood.value;
  if (mood === null || store.missing.value.includes("mood")) return null;
  const steps = t("ui.status.mood.step", { step: mood.step, steps: mood.steps });
  return (
    <button
      type="button" class={`${item} ${styles.mood}`} title={moodTip} aria-label={moodSpoken} aria-expanded={store.statusNote.value === "mood"}
      onClick={() => toggleNote("mood")}
    >
      <span class={styles.caption}>{t("ui.status.mood.label")}</span>
      <span class={styles.value} data-value="mood">
        {t(mood.nameKey)}
      </span>
      <span class={styles.moodBar} role="img" aria-label={steps}>
        {Array.from({ length: mood.steps }, (_, index) => (
          <span key={index} class={index < mood.step ? styles.stepOn : styles.stepOff} />
        ))}
      </span>
    </button>
  );
}

/** The open note: plain lines, read out when it opens. */
function StatusNote() {
  const open = store.statusNote.value;
  // The goals' note stands under the goals (GoalPills.tsx).
  const lines = open === "funds" ? purseLines.value
      : open === "food" ? foodLines.value
      : open === "mood" ? moodLines.value
        : open === "date" ? ringTip.value.split("\n").filter((line) => line !== "") : [];
  if (open === "people") return store.peopleAmongGoals.value ? null : <PeopleNote class={styles.note ?? ""} />;
  if (open === null || lines.length === 0) return null;
  return (
    <div class={`${plate.plate} ${styles.note}`} role="status" data-testid="status-note" data-note={open} data-note-box="yes">
      <NoteClose />
      {lines.map((line, index) => (
        <p key={index} class={styles.noteLine}>{line}</p>
      ))}
      {open === "funds" ? <CouncilLink page="treasury" /> : null}
      {open === "funds" ? <BookLink topic="treasury" testId="status-book" /> : null}
      {open === "food" ? <CouncilLink page="stores" /> : null}
      {open === "food" ? <BookLink topic="food" testId="status-book" /> : null}
      {open === "mood" ? <BookLink topic="arrivals" testId="status-book" /> : null}
    </div>
  );
}

export function StatusCluster() {
  return (
    <section class={`${plate.plate} ${styles.cluster}`} data-testid="status-cluster" aria-label={t("ui.status.label")}>
      <DateItem />
      <FundsItem />
      {store.peopleAmongGoals.value ? null : <PopulationItem />}
      <FoodItem />
      <MoodItem />
      <StatusNote />
    </section>
  );
}
