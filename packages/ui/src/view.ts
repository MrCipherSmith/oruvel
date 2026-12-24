// Text signals for fast-changing values (UI-X4, FR-UI-10). A component puts one of these
// straight into its markup; when the value changes only that text node is rewritten, and
// the component is not drawn again. They also follow the language.

import { computed } from "@preact/signals";

import type { SampleGap } from "./bridge";
import { dateParts } from "./calendarDate";
import * as store from "./store";
import { num, t, tp } from "./text/runtime";

const date = computed(() => dateParts(store.calendar.value, store.dayOfYear.value));

/** Shown in place of a value the simulation does not provide yet (`UiSample.missing`). */
export const NO_VALUE = "\u2014";
const gap = (field: SampleGap): boolean => store.missing.value.includes(field);

export const fundsText = computed(() => (gap("funds") ? NO_VALUE : num(store.funds.value)));
export const fundsChangeText = computed(() => {
  if (gap("fundsMonthlyChange")) return "";
  // A town that earns nothing of its own: "0 a month" would read as a fault, so the line says what the purse is.
  if (store.fundsMonthlyChange.value === 0 && store.purse.value?.stock === true) return t("ui.status.funds.stock");
  return t("ui.status.funds.month", { change: num(store.fundsMonthlyChange.value, { signed: true }) });
});
export const populationText = computed(() => (gap("population") ? NO_VALUE : num(store.population.value)));
export const vacancyText = computed(() => (gap("vacancy") ? "" : t("ui.status.vacancy.short", { count: store.vacancy.value })));

export const dateLine = computed(() => {
  const { day, month } = date.value;
  return month === null ? "" : t("ui.date.short", { day, month: { key: month.nameKey } });
});
export const seasonLine = computed(() => {
  const { season } = date.value;
  return season === null ? "" : t("ui.date.seasonYear", { season: { key: season.nameKey }, year: store.year.value });
});

export const effectiveSpeedText = computed(() => {
  if (store.paused.value) return t("ui.time.paused");
  const speed = store.effectiveSpeed.value;
  const whole = Math.abs(speed - Math.round(speed)) < 0.05;
  return t("ui.time.effective", { speed: num(speed, { fractionDigits: whole ? 0 : 1 }) });
});

// Hover texts. They are attributes bound to signals, so they too change without a redraw.

/** Why families come and go, in lines: this month's count, the rule with its inputs, the one thing that would bring more. */
export const peopleLines = computed((): string[] => {
  const people = store.people.value;
  if (people === null) return [];
  return [
    t("ui.people.month", { came: people.came, left: people.left }),
    ...(people.familiesDue > 0 ? [t("ui.people.due", { families: people.familiesDue })] : []),
    t("ui.people.rule", { min: people.minMood, max: people.maxFamilies, mood: people.mood, families: people.familiesIfMonthBegan }),
    t(people.raiseKey, people.raiseParams),
  ];
});

/** The purse against the Council's limit, in lines. */
export const purseLines = computed((): string[] => {
  const purse = store.purse.value;
  if (purse === null) return [];
  return [
    purse.owed > 0 ? t("ui.purse.debt", { owed: num(purse.owed) }) : t("ui.purse.fine"),
    // What comes in, and when: in a mission without income of the town's own this is all there is.
    ...(purse.stock === true ? [t("ui.purse.stock")] : []),
    ...(purse.next ? [`${t(purse.next.key, purse.next.params)} ${t("ui.purse.next.now", { current: num(purse.next.current), target: num(purse.next.target) })}`] : []),
    ...((purse.allowance ?? 0) > 0 ? [t("ui.purse.allowance", { amount: { key: "ui.status.rings", count: purse.allowance ?? 0 } })] : []),
    t(purse.selective === true ? "ui.purse.limit.only" : "ui.purse.limit", { limit: num(purse.limit), left: num(purse.left) }),
    // The gift on its way is named as coming; before that it is named as the one rescue there is.
    ...(purse.gift > 0 ? [t(purse.owed > 0 ? "ui.purse.gift" : "ui.purse.gift.once", { amount: num(purse.gift) })] : []),
  ];
});

/** Under the treasury while the town builds on debt: how much may still be spent. */
export const debtText = computed(() => {
  const purse = store.purse.value;
  return purse === null || purse.owed <= 0 ? "" : t("ui.status.funds.debt", { left: num(purse.left) });
});

/** Under the residents: who came and who left this month. */
export const peopleMonthText = computed(() => {
  const people = store.people.value;
  return people === null || gap("population") ? "" : t("ui.status.people.month", { came: people.came, left: people.left });
});

export const populationTip = computed(() =>
  [
    ...(gap("population") ? [] : [tp("ui.status.residents", store.population.value)]),
    ...(gap("vacancy") ? [] : [tp("ui.status.vacancy", store.vacancy.value)]),
    ...peopleLines.value,
  ].join("\n"),
);

/** The date in words, days to the next season, and the forecast with its confidence (PRD 9.2). */
export const ringTip = computed(() => {
  const { day, month, daysToNextSeason } = date.value;
  if (month === null) return "";
  const forecast = store.river.value.forecast;
  return [
    t("ui.date.long", { day, month: { key: month.nameKey }, year: store.year.value }),
    tp("ui.ring.nextSeason", daysToNextSeason),
    forecast === null
      ? t("ui.ring.forecast.none")
      : t("ui.ring.forecast.long", { strength: { key: forecast.nameKey }, confidence: forecast.confidencePercent }),
  ].join("\n");
});
