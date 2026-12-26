// The first page of the town's sheet: the town at a glance (D_stores_and_overview; PRD
// FR-COUN-01, 03, 05). What is most urgent now, then the goals with what holds each back, who
// lives here, what the mood is made of, and this year beside the last. It repeats no other
// page: whatever goes further is a press away, and a row that can be pressed has an arrow.

import type { ComponentChildren } from "preact";

import { nameFirstChild, openCouncil, raiseFamilies, showFromCouncil } from "../actions";
import type { GoalSample, ReasonLine } from "../bridge";
import * as store from "../store";
import { num, t } from "../text/runtime";
import { FAMILY_COUNT_IDS } from "../town";
import type { AdviceSample, FamiliesSample, MoodReasonSample, TownOverviewSample } from "../town";
import { Cord } from "./Cord";
import { button, Fact, lump, signed } from "./councilParts";
import styles from "./Council.module.css";
import own from "./CouncilTown.module.css";
import { CheckGlyph, PersonGlyph, WarnGlyph } from "./glyphs";
import { GoalIcon } from "./GoalIcon";
import { goalPercent } from "./GoalPills";
import { ChevronGlyph, DownGlyph, MoodGlyph, UpGlyph } from "./townGlyphs";

/** A line that is a button while it leads somewhere. */
function Lead({ line, testId, children }: { readonly line: ReasonLine; readonly testId: string; readonly children?: ComponentChildren }) {
  const target = line.showMe;
  const words = (
    <>
      {children}
      <span class={styles.grow}>{t(line.key, line.params)}</span>
    </>
  );
  if (target === undefined) return <p class={own.lead} data-testid={testId}>{words}</p>;
  return (
    <button type="button" class={button(own.lead)} data-testid={testId} data-press="yes" onClick={() => showFromCouncil(target)}>
      {words}
      <span class={own.onward} aria-hidden="true"><ChevronGlyph /></span>
    </button>
  );
}

function Advice({ advice }: { readonly advice: readonly AdviceSample[] }) {
  if (advice.length === 0) {
    return (
      <p class={own.calm} data-testid="overview-calm">
        <span class={own.calmSign}><CheckGlyph /></span>
        {t("council.advice.none")}
      </p>
    );
  }
  return (
    <ul class={styles.sectors} data-testid="overview-advice">
      {advice.map((one) => (
        <li key={one.id} class={own.advice} data-advice={one.id} data-opens={one.opens ? "yes" : "no"}>
          <Lead line={one.line} testId={`advice-${one.id}`}>
            <span class={one.opens ? styles.warnSign : own.quietSign}><WarnGlyph /></span>
          </Lead>
        </li>
      ))}
    </ul>
  );
}

function Goal({ goal, hold }: { readonly goal: GoalSample; readonly hold: ReasonLine | null }) {
  return (
    <li class={own.goal} data-overview-goal={goal.id} data-met={goal.met ? "yes" : "no"}>
      <span class={own.goalHead}>
        <GoalIcon goal={goal} />
        <span class={`${styles.grow} ${own.goalName}`}>{t(goal.labelKey, goal.labelParams)}</span>
        <span class={own.goalNumbers}>
          {goal.met ? <span class={own.calmSign}><CheckGlyph /></span> : null}
          {goal.flag === true ? t(goal.met ? "ui.goals.met" : "ui.goals.open") : t("ui.goals.progress", { value: goal.value, target: goal.target })}
        </span>
      </span>
      <span class={styles.track}><Cord share={goalPercent(goal)} tone={goal.met ? "met" : "plain"} /></span>
      {hold === null || goal.met ? null : <Lead line={hold} testId={`hold-${goal.id}`} />}
    </li>
  );
}

function Goals({ sample }: { readonly sample: TownOverviewSample }) {
  const goals = store.goals.value;
  const people = store.people.value;
  if (goals.length === 0) return store.missionDone.value === null ? null : <p class={styles.note}>{t("ui.goals.done.note")}</p>;
  const holdOf = (goal: GoalSample): ReasonLine | null => {
    // Who holds families back is said in the same words as in the residents' note.
    if (goal.kind === "population") return people?.holdKey == null ? null : { key: people.holdKey, ...(people.holdParams === undefined ? {} : { params: people.holdParams }) };
    return sample.holds.find((hold) => hold.goal === goal.id)?.line ?? null;
  };
  return (
    <div>
      <h3 class={styles.heading}>{t("ui.goals.label")}</h3>
      <ul class={styles.sectors}>{goals.map((goal) => <Goal key={goal.id} goal={goal} hold={holdOf(goal)} />)}</ul>
    </div>
  );
}

/** The first child born in the town: three names and a fourth answer, then the name. */
function FirstChild({ first }: { readonly first: NonNullable<Extract<FamiliesSample, { stage: "on" }>["first"]> }) {
  if (first.offered.length === 0) return first.nameKey === null ? null : <p class={styles.note} data-testid="families-first">{t("council.families.name.is", { name: { key: first.nameKey } })}</p>;
  return (
    <div class={own.offer} data-testid="families-name">
      <p>{t("council.families.name.ask")}</p>
      <div class={own.names}>
        {first.offered.map((key, i) => <button key={key} type="button" class={lump(styles.answer)} data-testid={`families-name-${String(i)}`} onClick={() => nameFirstChild(i)}>{t(key)}</button>)}
        <button type="button" class={lump(styles.answer)} data-testid="families-name-family" onClick={() => nameFirstChild(first.offered.length)}>{t("council.families.name.family")}</button>
      </div>
    </div>
  );
}

/** The offer that the town raises its own, with what it brings and what it asks; after the yes, who lives here by age. */
function Families({ families }: { readonly families: FamiliesSample }) {
  if (families.stage === "open") {
    return (
      <div class={own.offer} data-testid="families-offer">
        <p>{t(families.won ? "council.families.offer.won" : "council.families.offer.years")}</p>
        <p class={styles.note}>{t("council.families.offer.note")}</p>
        <button type="button" class={lump(styles.answer)} data-testid="families-raise" onClick={raiseFamilies}>{t("council.families.offer.yes")}</button>
      </div>
    );
  }
  return (
    <>
      <dl class={`${styles.list} ${own.tiers}`} data-testid="families-ages">
        {(["children", "grown", "old", "seekers"] as const).filter((who) => who !== "seekers" || families.seekers > 0).map((who) => (
          <div key={who} class={styles.line} data-fact={who}>
            <dt>{t(`council.families.${who}`)}</dt>
            <dd>{num(families[who])}</dd>
          </div>
        ))}
      </dl>
      {families.first === null ? null : <FirstChild first={families.first} />}
    </>
  );
}

function Residents({ sample }: { readonly sample: TownOverviewSample }) {
  const { lastMonth } = sample;
  return (
    <div>
      <h3 class={styles.heading}>{t("council.overview.residents")}</h3>
      <ul class={styles.facts}>
        <Fact id="residents" lead sign={<PersonGlyph />} words={t("council.overview.live")}>{num(sample.residents)}</Fact>
        {lastMonth === null ? null : <Fact id="came" words={t("council.overview.came")}>{signed(lastMonth.came)}</Fact>}
        {lastMonth === null ? null : <Fact id="left" words={t("council.overview.left")} tone={lastMonth.left > lastMonth.came ? "less" : undefined}>{signed(-lastMonth.left)}</Fact>}
      </ul>
      {sample.families === null ? null : <Families families={sample.families} />}
      {sample.tiers.length === 0 ? null : (
        <dl class={`${styles.list} ${own.tiers}`} data-testid="overview-tiers">
          {sample.tiers.map((tier) => (
            <div key={tier.tierKey} class={styles.line}>
              <dt>{t("council.houses.row", { tier: { key: tier.tierKey }, count: tier.homes })}</dt>
              <dd>{t("council.overview.people", { count: tier.residents })}</dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}

function Reason({ reason }: { readonly reason: MoodReasonSample }) {
  const down = reason.points < 0;
  return (
    <li>
      <button type="button" class={button(own.lead)} data-testid={`mood-${reason.id}`} data-press="yes" onClick={() => openCouncil(reason.page)}>
        <span class={own.trend} data-trend={down ? "down" : "up"}>{down ? <DownGlyph /> : <UpGlyph />}</span>
        <span class={styles.grow}>{t(down ? "council.mood.down" : "council.mood.up", { what: { key: reason.nameKey } })}</span>
        <strong class={own.points}>{signed(reason.points)}</strong>
        <span class={own.onward} aria-hidden="true"><ChevronGlyph /></span>
      </button>
    </li>
  );
}

function Mood({ sample }: { readonly sample: TownOverviewSample }) {
  const { mood } = sample;
  const named = store.mood.value;
  return (
    <div>
      <h3 class={`${styles.heading} ${own.moodHead}`}>
        <MoodGlyph />
        <span class={styles.grow}>{named === null ? t("council.row.mood") : t("ui.status.mood.tip", { mood: { key: named.nameKey } })}</span>
        <span class={own.points} data-fact="mood">
          {num(mood.value)}
          <span class={styles.of}>{t("ui.goals.target", { target: 100 })}</span>
        </span>
      </h3>
      <ul class={styles.sectors}>{mood.reasons.map((reason) => <Reason key={reason.id} reason={reason} />)}</ul>
    </div>
  );
}

function Years({ sample }: { readonly sample: TownOverviewSample }) {
  const value = (amount: number | null): string => (amount === null ? t("council.years.none") : num(amount));
  return (
    <div>
      <h3 class={styles.heading}>{t("council.years")}</h3>
      {sample.years === null ? <p class={styles.note}>{t("council.years.young")}</p> : (
        <table class={styles.years} data-testid="overview-years">
          <thead>
            <tr>
              <th />
              <th scope="col">{t("council.years.now")}</th>
              <th scope="col">{t("council.years.last")}</th>
            </tr>
          </thead>
          <tbody>
            {sample.years.map((row) => (
              <tr key={row.id} data-year-row={row.id}>
                <th scope="row">{t(row.nameKey)}</th>
                <td>{value(row.now)}</td>
                <td>{value(row.last)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

/** The year that ended last, in people: one row of the year's card. */
function PeopleOfYear({ families }: { readonly families: FamiliesSample | null }) {
  if (families?.stage !== "on" || families.lastYear === null) return null;
  const { lastYear } = families;
  return (
    <div data-testid="families-year">
      <h4 class={styles.note}>{t("council.families.lastYear")}</h4>
      <ul class={styles.facts}>
        {FAMILY_COUNT_IDS.map((id) => <Fact key={id} id={`year-${id}`} words={t(`council.families.year.${id}`)}>{num(lastYear[id])}</Fact>)}
      </ul>
    </div>
  );
}

export function OverviewPage({ sample }: { readonly sample: TownOverviewSample }) {
  return (
    <>
      <div>
        <h3 class={styles.heading}>{t("council.advice.title")}</h3>
        <Advice advice={sample.advice} />
      </div>
      <Goals sample={sample} />
      <div class={styles.lists}>
        <Residents sample={sample} />
        <Mood sample={sample} />
      </div>
      <Years sample={sample} />
      <PeopleOfYear families={sample.families} />
    </>
  );
}
