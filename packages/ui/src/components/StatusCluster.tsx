// The status cluster (PRD 9.1, top left): the Year Ring with the date, funds with the
// monthly trend, population with vacancy, and mood as a word with a step bar. Each item is
// a button that asks for the matching Council page.
//
// Two of them also open a note under the cluster, until the Council pages exist to carry
// it (browser round 1: efficiency player D-2, and the question "what sets arrivals"):
//  - the treasury: whether the town builds on debt, the Council's limit and how far it is;
//    while the purse is below zero the item itself says "on debt" and what is left;
//  - the residents: who came and who left this month, the rule that sets arrivals with the
//    numbers it reads now, and the one thing that would bring more families.
// The same lines are the items' hover texts.
//
// In a low window (a phone held sideways) the cluster is one row: the ring, and a caption
// over a value for the purse, the people and the mood; the second lines are not drawn there
// (StatusCluster.module.css). What they said stays one press away: the purse and the people
// have their notes, and in a low window the ring opens a note with the date in words, the
// days to the next season and the forecast, which is its hover text.
//
// In a tall window (a phone held upright) the cluster is one strip across the window: the
// ring with the day and the season, then a caption over a value for the purse and the people,
// and the mood as its word over its bar. The notes open at a press as in a low window.

import { openCouncil } from "../actions";
import * as store from "../store";
import { t } from "../text/runtime";
import {
  dateLine, debtText, fundsChangeText, fundsText, peopleLines, peopleMonthText, populationText, populationTip, purseLines, ringTip, seasonLine, vacancyText,
} from "../view";
import { TrendGlyph, type Trend } from "./glyphs";
import plate from "./plate.module.css";
import { BookLink } from "./RefBook";
import styles from "./StatusCluster.module.css";
import { lowWindow, tallWindow } from "../windowClass";
import { YearRing } from "./YearRing";

const TREND_KEYS: Readonly<Record<Trend, string>> = {
  rising: "ui.status.funds.trend.rising",
  steady: "ui.status.funds.trend.steady",
  falling: "ui.status.funds.trend.falling",
};

const item = `${plate.button} ${styles.item}`;

const toggleNote = (note: "date" | "funds" | "people"): void => {
  store.statusNote.value = store.statusNote.value === note ? null : note;
};

function DateItem() {
  const forecast = store.river.value.forecast;
  return (
    <button
      type="button" class={`${plate.button} ${styles.date}`} title={ringTip} aria-expanded={store.statusNote.value === "date" ? true : undefined}
      onClick={() => {
        openCouncil("overview");
        // Where the date's lines are not drawn beside the ring, the ring says them when pressed.
        if (lowWindow() || tallWindow() || store.statusNote.value === "date") toggleNote("date");
      }}
    >
      <YearRing />
      <span class={styles.lines}>
        <span class={styles.value}>{dateLine}</span>
        <span class={styles.sub}>{seasonLine}</span>
        <span class={styles.sub} data-forecast={forecast === null ? "none" : "known"}>
          {forecast === null ? t("ui.ring.forecast.none") : t("ui.ring.forecast.short", { strength: { key: forecast.nameKey } })}
        </span>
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
      type="button" class={item} title={[trendText, ...purseLines.value].join("\n")} data-debt={owing ? "true" : "false"}
      aria-expanded={store.statusNote.value === "funds"}
      onClick={() => {
        openCouncil("treasury");
        toggleNote("funds");
      }}
    >
      <span class={styles.caption}>{t("ui.status.funds.label")}</span>
      <span class={styles.value} data-trend={known ? trend : "unknown"}>
        <span data-value="funds">{fundsText}</span>
        {known ? <TrendGlyph trend={trend} label={trendText} /> : null}
      </span>
      <span class={styles.sub}>{fundsChangeText}</span>
      {owing ? <span class={styles.debt} data-value="debt">{debtText}</span> : null}
    </button>
  );
}

function PopulationItem() {
  return (
    <button
      type="button" class={item} title={populationTip} aria-expanded={store.statusNote.value === "people"}
      onClick={() => {
        openCouncil("people");
        toggleNote("people");
      }}
    >
      <span class={styles.caption}>{t("ui.status.population.label")}</span>
      <span class={styles.value} data-value="population">
        {populationText}
      </span>
      <span class={styles.sub} data-value="vacancy">
        {vacancyText}
      </span>
      {store.people.value === null ? null : <span class={styles.sub} data-value="people-month">{peopleMonthText}</span>}
    </button>
  );
}

function MoodItem() {
  const mood = store.mood.value;
  if (mood === null || store.missing.value.includes("mood")) return null;
  const steps = t("ui.status.mood.step", { step: mood.step, steps: mood.steps });
  return (
    <button type="button" class={item} title={steps} onClick={() => openCouncil("people")}>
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
  const lines = open === "funds" ? purseLines.value : open === "people" ? peopleLines.value : open === "date" ? ringTip.value.split("\n").filter((line) => line !== "") : [];
  if (open === null || lines.length === 0) return null;
  return (
    <div class={`${plate.plate} ${styles.note}`} role="status" data-testid="status-note" data-note={open}>
      {lines.map((line, index) => (
        <p key={index} class={styles.noteLine}>{line}</p>
      ))}
      {open === "funds" ? <BookLink topic="treasury" testId="status-book" /> : null}
    </div>
  );
}

export function StatusCluster() {
  return (
    <section class={`${plate.plate} ${styles.cluster}`} aria-label={t("ui.status.label")}>
      <DateItem />
      <FundsItem />
      <PopulationItem />
      <MoodItem />
      <StatusNote />
    </section>
  );
}
