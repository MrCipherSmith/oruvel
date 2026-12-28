// Text signals for fast-changing values (UI-X4, FR-UI-10). A component puts one of these
// straight into its markup; when the value changes only that text node is rewritten, and
// the component is not drawn again. They also follow the language.

import { computed } from "@preact/signals";

import type { SampleGap } from "./bridge";
import { dateParts } from "./calendarDate";
import * as store from "./store";
import { num, t, tp } from "./text/runtime";
import { town } from "./town";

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
/** The date for the narrow strip of a tall window, where "Day" has no room beside the longest month. */
export const dateShort = computed(() => {
  const { month, day } = date.value;
  return month === null ? "" : t("ui.date.compact", { day, month: { key: month.nameKey } });
});
export const seasonLine = computed(() => {
  const { season } = date.value;
  return season === null ? "" : t("ui.date.seasonYear", { season: { key: season.nameKey }, year: store.year.value });
});

/** A shortfall smaller than this is not worth a word. */
const SPEED_SHORT_BY = 0.15;

/** What the machine reaches when it falls short of the chosen speed (FR-TIME-04), else null: the pressed button says the speed already. */
export const shortOfSpeed = computed((): string | null => {
  const reached = store.effectiveSpeed.value;
  if (store.paused.value || reached > store.speed.value - SPEED_SHORT_BY) return null;
  const whole = Math.abs(reached - Math.round(reached)) < 0.05;
  return t("ui.time.short", { speed: num(reached, { fractionDigits: whole ? 0 : 1 }) });
});

// Hover texts. They are attributes bound to signals, so they too change without a redraw.

/** The figure of the treasury with its name: the first line of the cell's note and tip. */
const fundsNamed = computed(() => t("ui.status.funds.tip", { amount: fundsText.value }));

/**
 * Families, in lines: who came and left this month, who is on the way or still to set out, how
 * many the next month brings if nothing changes, the one thing that keeps more from coming, and
 * what would help. The rule itself is one press further, in the Almanac, and in the mood's note.
 */
export const peopleLines = computed((): string[] => {
  const people = store.people.value;
  if (people === null) return [];
  // Those who came with the founding set out day by day: beside that no other date is named (breaker D-11 of mission 2).
  const founders = people.founders === true && people.familiesDue > 0;
  return [
    t("ui.people.month", { came: people.came, left: people.left }),
    ...(people.familiesOnTheWay > 0 ? [t("ui.people.way", { families: people.familiesOnTheWay })] : []),
    ...(people.familiesDue > 0 ? [t(founders ? "ui.people.due.founders" : "ui.people.due", { families: people.familiesDue })] : []),
    ...(people.familiesOnTheWay + people.familiesDue === 0 ? [t("ui.people.due.none")] : []),
    ...(founders ? [] : [t("ui.people.next", { days: { key: "guide.span.days", count: people.daysToMonth }, families: people.familiesIfMonthBegan })]),
    ...(people.holdKey === null ? [] : [t(people.holdKey, people.holdParams)]),
    t(people.raiseKey, people.raiseParams),
  ];
});

/** The purse against the Council's limit, in lines. */
export const purseLines = computed((): string[] => {
  const purse = store.purse.value;
  // The change of the month is in the cell too, except on debt, when the debt has its place.
  const change = gap("fundsMonthlyChange") ? [] : [t("ui.purse.month", { change: num(store.fundsMonthlyChange.value, { signed: true }) })];
  if (purse === null) return [fundsNamed.value, ...change];
  return [
    fundsNamed.value,
    ...change,
    purse.owed > 0 ? t("ui.purse.debt", { owed: num(purse.owed) }) : t("ui.purse.fine"),
    // What comes in, and when: in a mission without income of the town's own this is all there is.
    ...(purse.stock === true ? [t("ui.purse.stock")] : []),
    ...(purse.next ? [`${t(purse.next.key, purse.next.params)} ${t("ui.purse.next.now", { current: num(purse.next.current), target: num(purse.next.target) })}`] : []),
    ...((purse.allowance ?? 0) > 0 ? [t("ui.purse.allowance", { amount: { key: "ui.status.rings", count: purse.allowance ?? 0 } })] : []),
    // Under the limit stands a loan of the Council that is being paid back (mission 2).
    purse.left < 0 ? t("ui.purse.loan", { limit: num(purse.limit), rest: num(-purse.left) }) : t(purse.selective !== true ? "ui.purse.limit" : town.value === null ? "ui.purse.limit.only" : "ui.purse.limit.town", { limit: num(purse.limit), left: num(purse.left) }),
    // The gift on its way is named as coming; before that it is named as the one rescue there is.
    ...(purse.gift > 0 ? [t(purse.owed > 0 ? "ui.purse.gift" : "ui.purse.gift.once", { amount: num(purse.gift) })] : []),
  ];
});

/** Under the treasury while the town builds on debt: how much may still be spent. */
export const debtText = computed(() => {
  const purse = store.purse.value;
  return purse === null || purse.owed <= 0 ? "" : purse.left < 0 ? t("ui.status.funds.loan", { rest: num(-purse.left) }) : t("ui.status.funds.debt", { left: num(purse.left) });
});

/** The residents, the free places, and why families come and go. */
export const populationLines = computed((): string[] => [
  ...(gap("population") ? [] : [tp("ui.status.residents", store.population.value)]),
  ...(gap("vacancy") ? [] : [tp("ui.status.vacancy", store.vacancy.value)]),
  ...peopleLines.value,
]);

/** How long the food lasts, in the few letters the cell has. */
export const foodText = computed(() => {
  const food = store.food.value;
  if (food === null || food.months === null) return NO_VALUE;
  return food.gone ? t("ui.status.food.none") : food.months === 0 ? t("ui.status.food.under") : t("ui.status.food.months", { count: food.months });
});
/** Under it: the way to the harvest. */
export const harvestText = computed(() => {
  const food = store.food.value;
  if (food === null) return "";
  if (food.state === "harvest") return t("ui.status.food.harvest.now");
  return food.harvestMonths === null ? "" : food.harvestMonths === 0 ? t("ui.status.food.harvest.soon") : t("ui.status.food.harvest", { count: food.harvestMonths });
});
/** The food in lines: how long it lasts, whether that is enough, what the fields will bring, and how many the goal asks for. */
export const foodLines = computed((): string[] => {
  const food = store.food.value;
  if (food === null) return [];
  const months = (count: number): { key: string; count: number } => ({ key: "guide.span.months", count });
  return [
    ...(food.months === null || food.gone ? [] : [food.months === 0 ? t("ui.status.food.tip.under") : t("ui.status.food.tip", { months: months(food.months) })]),
    t(food.line.key, food.line.params),
    ...(food.harvestMonths === null || food.harvestMonths === 0 ? [] : [t("ui.status.food.tip.harvest", { months: months(food.harvestMonths) })]),
    ...(food.fields === null ? [] : [t(food.fields.key, food.fields.params)]),
    ...(food.goalFields === undefined ? [] : [t(food.goalFields.key, food.goalFields.params)]),
  ];
});

/** The mood with its name and its step, then what it does: it sets how many families come. */
export const moodLines = computed((): string[] => {
  const mood = store.mood.value;
  if (mood === null || gap("mood")) return [];
  const people = store.people.value;
  return [
    t("ui.status.mood.tip", { mood: { key: mood.nameKey } }),
    t("ui.status.mood.step", { step: mood.step, steps: mood.steps }),
    ...(mood.heldKey === undefined ? [] : [t(mood.heldKey)]),
    ...(people?.treatDays === undefined ? [] : [t("ui.people.treat", { days: { key: "guide.span.days", count: people.treatDays } })]),
    ...(people?.guestDays === undefined ? [] : [t("ui.people.guests", { days: { key: "guide.span.days", count: people.guestDays } })]),
    ...(people === null ? [] : [t("ui.people.rule", { min: people.minMood, max: people.maxFamilies, mood: people.mood, families: people.familiesIfMonthBegan }), t(people.raiseKey, people.raiseParams)]),
  ];
});

const tip = (lines: readonly string[]): string => lines.join("\n");
export const purseTip = computed(() => tip(purseLines.value));
export const populationTip = computed(() => tip(populationLines.value));
export const foodTip = computed(() => tip(foodLines.value));
export const moodTip = computed(() => tip(moodLines.value));

// What a screen reader says of a cell: its name in words, its figure and its second line. The
// cells show signs for the names in a full window, and a sign has no words.
const spoken = (...parts: readonly string[]): string => parts.filter((part) => part !== "").join(". ");
export const fundsSpoken = computed(() => spoken(fundsNamed.value, debtText.value === "" ? fundsChangeText.value : debtText.value));
export const populationSpoken = computed(() => spoken(t("ui.status.population.tip", { count: populationText.value }), vacancyText.value));
export const foodSpoken = computed(() => spoken(t("ui.status.food.label"), ...foodLines.value.slice(0, 3)));
export const moodSpoken = computed(() => spoken(...moodLines.value.slice(0, 2)));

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
      : forecast.confidencePercent === null ? t("ui.ring.forecast.past", { strength: { key: forecast.nameKey } })
      : t("ui.ring.forecast.long", { strength: { key: forecast.nameKey }, confidence: forecast.confidencePercent }),
  ].join("\n");
});
