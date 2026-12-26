// The town's sheet (mission 2; D_m2_panels, D_stores_and_overview): one sheet whose first page is
// the town at a glance (CouncilOverview.tsx), then a page for the stores (CouncilStores.tsx), one
// for the purse, one for the hands, one for the crown and, while it is open, one for Naveth's order. It opens at a sign of
// the strip (TownStrip.tsx), at a building's panel, at a Herald's card or at its key, and
// never by itself; the key opens it at the most urgent matter, or at its first page. The clock runs on beside it, and the map stays free to the right of it.
//
// THE PURSE. What the month will bring and cost if it ended today, then the two levers. A lever
// is a table: a column for each step, and in it what the town would have with that step, so
// that the player reads the price before pressing. A press sets the step; it can be set back
// at any time before the month ends.
//
// THE HANDS. The kinds of work in the order in which they are given hands: how many each has of
// how many, one press to put it a place higher, one to send everybody home.
//
// HEALTH AND SAFETY (D_m2_risks). How well the town is and what that is made of, whom the watch,
// the menders and the healers reach, and what the year brought beside the year before. Each gap
// says why it is there and leads to the building that needs the care most.
//
// THE CROWN. Its strands: cords that hang side by side, with their knots on them. One knot is open at a time and says what it asks,
// how the town stands and what helps; the first is the one worth looking at now.
//
// THE KEEPERS (CouncilKeepers.tsx; D_keepers_page). Only where a mission has them.
//
// TRADE and REQUESTS (CouncilTrade.tsx, CouncilRequests.tsx; D_trade_pages). Only where a mission has partner towns, or neighbours who ask.
//
// THE ORDER. One card: how much, of what, until when, and the answer or the sending.
//
// "Show me" takes the sheet away and moves the view, for the place would lie under it.

import type { ComponentChildren } from "preact";
import { useEffect, useRef } from "preact/hooks";

import { answerOrder, closeCouncil, openCouncil, raiseSector, sendOrder, setTaxStep, setWageStep, showFromCouncil, switchSector } from "../actions";
import type { ReasonLine } from "../bridge";
import type { BookTopic } from "../refbook";
import * as store from "../store";
import { num, t, tp } from "../text/runtime";
import {
  councilShown, councilTabs, openKnot, town,
  type CareSample, type CouncilPage, type CoverSample, type CrownSample, type HandsSample, type KnotSample, type OrderSample, type SectorSample, type TreasurySample, type WaveSample,
} from "../town";
import { CheckGlyph, CloseGlyph, RingsGlyph, WarnGlyph } from "./glyphs";
import { PennantGlyph, TimeLeftGlyph } from "./guidanceGlyphs";
// The shared plate styles come first, so that the sheet's own rules win over the bare button's.
import plate from "./plate.module.css";
import styles from "./Council.module.css";
import { Cord } from "./Cord";
import { button, days, families, Fact, Fault, fault, lump, months, NO_WORDS, rings, ShowMe, signed, WarnSign } from "./councilParts";
import { KeepersPage } from "./CouncilKeepers";
import { OverviewPage } from "./CouncilOverview";
import { RequestsPage } from "./CouncilRequests";
import { StoresPage } from "./CouncilStores";
import { TradePage } from "./CouncilTrade";
import { BookLink } from "./RefBook";
import { BasketGlyph, CareGlyph, CrownGlyph, HandsGlyph, KeepersGlyph, MoodGlyph, RaiseGlyph, RiseGlyph, StoresGlyph, SwitchGlyph, TownGlyph, TradeGlyph, WordGlyph } from "./townGlyphs";

const PAGES: Readonly<Record<CouncilPage, { readonly Sign: () => ComponentChildren; readonly topic: BookTopic }>> = {
  overview: { Sign: TownGlyph, topic: "goals" },
  stores: { Sign: StoresGlyph, topic: "food" },
  treasury: { Sign: RingsGlyph, topic: "purse" },
  hands: { Sign: HandsGlyph, topic: "sectors" },
  care: { Sign: CareGlyph, topic: "health" },
  crown: { Sign: CrownGlyph, topic: "crown" },
  keepers: { Sign: KeepersGlyph, topic: "keepers" },
  trade: { Sign: TradeGlyph, topic: "trade" },
  requests: { Sign: WordGlyph, topic: "requests" },
  order: { Sign: BasketGlyph, topic: "order" },
};

// ---- The purse

interface Row {
  readonly id: string;
  readonly sign: ComponentChildren;
  readonly words: string;
  readonly cells: readonly { readonly text: string; readonly warn?: string }[];
}

/** A lever: a column for each step with what the town would have by it. */
function Lever({ id, title, heads, rows, current, spoken, onStep }: {
  readonly id: string; readonly title: string; readonly heads: readonly string[]; readonly rows: readonly Row[]; readonly current: number; readonly spoken: (step: number) => string; readonly onStep: (step: number) => void;
}) {
  return (
    <div data-lever={id}>
      <h3 class={styles.heading}>{title}</h3>
      <div class={styles.table} style={{ "--rc-steps": heads.length }}>
        <div class={styles.rowNames} aria-hidden="true">
          <span class={styles.stepHead} />
          {rows.map((row) => (
            <span key={row.id} class={styles.rowName}>
              {row.sign}
              <span>{row.words}</span>
            </span>
          ))}
        </div>
        <div class={styles.steps} role="radiogroup" aria-label={title}>
          {heads.map((head, step) => (
            <button
              key={step} type="button" role="radio" aria-checked={step === current} class={button(styles.step)} data-testid={`${id}-step-${String(step)}`} data-current={step === current ? "yes" : "no"}
              aria-label={spoken(step)} title={spoken(step)} onClick={() => (step === current ? undefined : onStep(step))}
            >
              <span class={styles.stepHead}>{head}</span>
              {rows.map((row) => {
                const cell = row.cells[step];
                return (
                  <span key={row.id} class={styles.cell} data-row={row.id} data-warn={cell?.warn === undefined ? "no" : "yes"}>
                    {cell?.warn === undefined ? null : <WarnGlyph label={cell.warn} />}
                    {cell?.text}
                  </span>
                );
              })}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

function TreasuryPage({ sample }: { readonly sample: TreasurySample }) {
  const net = sample.tax - sample.wages;
  // Under this mood no family comes: a step that brings the town there is marked.
  const least = store.people.value?.minMood ?? 0;
  const moodCell = (mood: number) => ({ text: num(mood), ...(mood < least ? { warn: t("council.mood.low", { least }) } : {}) });
  const money: Row["sign"] = <RingsGlyph />;
  return (
    <>
      <ul class={styles.facts}>
        <Fact id="tax" words={t("council.treasury.tax")}>{signed(sample.tax)}</Fact>
        {sample.paysWages ? (
          <Fact id="wages" words={t("council.treasury.wages")}>
            {signed(-sample.wages)}
            {sample.unpaid === 0 ? null : <>{" "}<span class={styles.of}>{t("council.treasury.due", { due: num(sample.wages + sample.unpaid) })}</span></>}
          </Fact>
        ) : null}
        <Fact id="net" lead sign={<RingsGlyph />} words={t("council.treasury.net", { days: days(sample.daysToMonthEnd) })} tone={net < 0 ? "less" : undefined}>
          {signed(net)}
        </Fact>
      </ul>
      {sample.loan === null ? null : <p class={styles.note} data-testid="council-loan">{t(sample.loan.key, sample.loan.params)}</p>}
      {sample.share === null ? null : <p class={styles.note} data-testid="council-share">{t(sample.share.key, sample.share.params)}</p>}
      {sample.faults.map((line) => <Fault key={line.key} line={line} />)}
      {sample.way === null ? null : (
        <p class={styles.gap} data-testid="council-way">
          <span class={styles.grow}>{t("council.way", { way: { key: sample.way.key, ...(sample.way.params === undefined ? {} : { params: sample.way.params }) } })}</span>
          <ShowMe line={sample.way} testId="council-way-show" />
        </p>
      )}
      <Lever
        id="tax" title={t("council.lever.tax")} current={sample.taxStep} onStep={setTaxStep} heads={sample.taxSteps.map((step) => t("ui.inspector.percent", { percent: step.percent }))}
        spoken={(step) => {
          const by = sample.taxSteps[step];
          return by === undefined ? "" : [
            t("council.lever.tax.say", { percent: by.percent, rings: rings(by.rings), mood: by.mood }),
            by.riseMonths === null ? t("council.lever.rise.never") : t("council.lever.rise.say", { months: months(by.riseMonths) }),
          ].join(" ");
        }}
        rows={[
          { id: "rings", sign: money, words: t("council.row.month"), cells: sample.taxSteps.map((step) => ({ text: signed(step.rings) })) },
          { id: "mood", sign: <MoodGlyph />, words: t("council.row.mood"), cells: sample.taxSteps.map((step) => moodCell(step.mood)) },
          { id: "rise", sign: <RiseGlyph />, words: t("council.row.rise"), cells: sample.taxSteps.map((step) => ({ text: step.riseMonths === null ? t("council.row.rise.never") : t("council.row.rise.months", { months: step.riseMonths }) })) },
        ]}
      />
      {sample.paysWages ? (
        <Lever
          id="wages" title={t("council.lever.wages", { hands: sample.perHands })} current={sample.wageStep} onStep={setWageStep} heads={sample.wageSteps.map((step) => num(step.rings))}
          spoken={(step) => {
            const by = sample.wageSteps[step];
            return by === undefined ? "" : [t("council.lever.wages.say", { pay: rings(by.rings), hands: sample.perHands, rings: rings(by.cost), mood: by.mood }), ...(by.short ? [t("council.wage.short")] : [])].join(" ");
          }}
          rows={[
            { id: "rings", sign: money, words: t("council.row.month"), cells: sample.wageSteps.map((step) => ({ text: signed(-step.cost), ...(step.short ? { warn: t("council.wage.short") } : {}) })) },
            { id: "mood", sign: <MoodGlyph />, words: t("council.row.mood"), cells: sample.wageSteps.map((step) => moodCell(step.mood)) },
          ]}
        />
      ) : null}
      <p class={styles.note}>{t("council.treasury.when", { days: days(sample.daysToMonthEnd) })}</p>
      <div class={styles.lists}>
        <div>
          <h3 class={styles.heading}>{t("council.year")}</h3>
          {sample.year.length === 0 ? <p class={styles.note}>{t("council.year.none")}</p> : (
            <dl class={styles.list} data-testid="council-year">
              {sample.year.map((line) => (
                <div key={line.key} class={styles.line}>
                  <dt>{t(line.key)}</dt>
                  <dd>{signed(line.amount)}</dd>
                </div>
              ))}
              <div class={`${styles.line} ${styles.sum}`}>
                <dt>{t("council.year.total")}</dt>
                <dd>{signed(sample.yearTotal)}</dd>
              </div>
            </dl>
          )}
        </div>
        {sample.byTier.length === 0 ? null : (
          <div>
            <h3 class={styles.heading}>{t("council.houses", { on: sample.housesOnCord, all: sample.houses })}</h3>
            <dl class={styles.list} data-testid="council-tiers">
              {sample.byTier.map((row) => (
                <div key={row.tierKey} class={styles.line}>
                  <dt>{t("council.houses.row", { tier: { key: row.tierKey }, count: row.houses })}</dt>
                  <dd>{signed(row.rings)}</dd>
                </div>
              ))}
            </dl>
          </div>
        )}
      </div>
    </>
  );
}

// ---- The hands

function Sector({ sector, place, first, open }: { readonly sector: SectorSample; readonly place: number; readonly first: boolean; readonly open: boolean }) {
  const name = t(sector.nameKey);
  const lacks = sector.on && sector.have < sector.need;
  const show = sector.showMe;
  return (
    <li class={styles.sector} data-sector={sector.id} data-on={sector.on ? "yes" : "no"}>
      <span class={styles.place}>{num(place)}</span>
      <div class={styles.sectorBody}>
        <span class={styles.sectorName}>{name}</span>
        <span class={styles.sectorNumbers} data-lacks={lacks ? "yes" : "no"}>
          {lacks ? <WarnGlyph /> : null}
          {sector.on ? t("ui.goals.progress", { value: sector.have, target: sector.need }) : t("council.sector.off", { hands: sector.needOff })}
        </span>
        <span class={styles.track}>
          <Cord share={sector.need === 0 ? 0 : Math.round((sector.have * 100) / sector.need)} tone={lacks ? "lacks" : "met"} />
        </span>
        {show === undefined || !sector.on ? null : (
          <button type="button" class={button(styles.link)} data-testid={`sector-show-${sector.id}`} onClick={() => showFromCouncil(show)}>
            {t("ui.inspector.showMe")}
          </button>
        )}
      </div>
      {open ? (
        <>
          <button
            type="button" class={lump(styles.square)} data-testid={`sector-raise-${sector.id}`} disabled={first} title={t("council.sector.raise", { sector: { key: sector.nameKey } })} aria-label={t("council.sector.raise", { sector: { key: sector.nameKey } })}
            onClick={() => raiseSector(sector.id)}
          >
            <RaiseGlyph />
          </button>
          <button
            type="button" role="switch" aria-checked={sector.on} class={lump(styles.square)} data-testid={`sector-switch-${sector.id}`} title={t(sector.on ? "council.sector.turnOff" : "council.sector.turnOn", { sector: { key: sector.nameKey } })}
            aria-label={name} onClick={() => switchSector(sector.id, !sector.on)}
          >
            <SwitchGlyph />
          </button>
        </>
      ) : null}
    </li>
  );
}

function HandsPage({ sample }: { readonly sample: HandsSample }) {
  const shown = sample.sectors.filter((sector) => sector.buildings > 0);
  return (
    <>
      <ul class={styles.facts}>
        <Fact id="employed" lead cord={<Cord share={sample.workforce === 0 ? 0 : Math.round((sample.employed * 100) / sample.workforce)} />} sign={<HandsGlyph />} words={t("council.hands.employed")}>
          {num(sample.employed)}
          <span class={styles.of}>{t("ui.goals.target", { target: sample.workforce })}</span>
        </Fact>
        <Fact id="vacant" words={t("council.hands.vacant")} tone={sample.manyVacant ? "warn" : undefined}>{num(sample.vacant)}</Fact>
        <Fact id="idle" words={t("council.hands.idle")} tone={sample.manyIdle ? "warn" : undefined}>{num(sample.idle)}</Fact>
        {sample.seasonal === 0 ? null : <Fact id="seasonal" words={t("council.hands.seasonal")}>{num(sample.seasonal)}</Fact>}
      </ul>
      {sample.helps.length > 0 ? <p class={styles.note} data-testid="council-hands-help">{sample.helps.map((line) => t(line.key, line.params)).join(" ")}</p>
        : sample.manyVacant || sample.manyIdle ? <p class={styles.note} data-testid="council-hands-help">{t(sample.manyVacant ? "council.hands.help.vacant" : "council.hands.help.idle")}</p> : null}
      {shown.length === 0 ? <p class={styles.empty}>{t("council.hands.none")}</p> : (
        <>
          <h3 class={styles.heading}>{t("council.hands.order")}</h3>
          <ol class={styles.sectors}>
            {shown.map((sector, index) => <Sector key={sector.id} sector={sector} place={index + 1} first={index === 0} open={sample.open} />)}
          </ol>
        </>
      )}
    </>
  );
}

// ---- Health and safety

/** A name, how much of how much, and a bar of it; with what is wrong under it. */
function Measure({ id, name, value, of, lacks, line }: { readonly id: string; readonly name: string; readonly value: number; readonly of: number; readonly lacks: boolean; readonly line?: ReasonLine | null }) {
  return (
    <li class={`${styles.sector} ${styles.measure}`} data-measure={id} data-lacks={lacks ? "yes" : "no"}>
      <div class={styles.sectorBody}>
        <span class={styles.sectorName}>{name}</span>
        <span class={styles.sectorNumbers} data-lacks={lacks ? "yes" : "no"}>
          {lacks ? <WarnGlyph /> : null}
          {t("ui.goals.progress", { value, target: of })}
        </span>
        <span class={styles.track}>
          <Cord share={of === 0 ? 0 : Math.round((value * 100) / of)} tone={lacks ? "lacks" : value >= of && of > 0 ? "met" : "plain"} />
        </span>
      </div>
      {line == null ? null : (
        <p class={styles.gap}>
          <span class={styles.grow}>{t(line.key, line.params)}</span>
          <ShowMe line={line} testId={`care-show-${id}`} />
        </p>
      )}
    </li>
  );
}

const Cover = ({ row }: { readonly row: CoverSample }) => <Measure id={row.id} name={t(row.nameKey)} value={row.cared} of={row.all} lacks={row.gap !== null} line={row.gap} />;

/** How a thing stands, and under it what helps. */
function Standing({ state, help, warn, testId }: { readonly state: ReasonLine; readonly help: ReasonLine | null; readonly warn: boolean; readonly testId: string }) {
  return (
    <div class={warn ? fault : styles.note} data-testid={testId}>
      {warn ? <WarnSign /> : null}
      <span class={styles.grow}>
        {t(state.key, state.params)}
        {help === null ? null : ` ${t(help.key, help.params)}`}
      </span>
      {help === null ? null : <ShowMe line={help} testId={`${testId}-show`} />}
    </div>
  );
}

function CarePage({ sample }: { readonly sample: CareSample }) {
  return (
    <>
      <ul class={styles.facts}>
        <Fact id="health" lead cord={<Cord share={sample.score} tone={sample.low ? "lacks" : "plain"} />} sign={<CareGlyph />} words={t("council.care.score")} tone={sample.low ? "warn" : undefined}>
          {num(sample.score)}
          <span class={styles.of}>{t("ui.goals.target", { target: 100 })}</span>
        </Fact>
        <Fact id="sick" words={t("council.care.sick")} tone={sample.sick > 0 ? "warn" : undefined}>{num(sample.sick)}</Fact>
        <Fact id="worn" words={t("council.care.worn")} tone={sample.worn > 0 ? "warn" : undefined}>{num(sample.worn)}</Fact>
      </ul>
      <Standing state={sample.state} help={sample.help} warn={sample.low} testId="care-health" />
      {sample.unhappy === null ? null : <Standing state={sample.unhappy.state} help={sample.unhappy.help} warn testId="care-unhappy" />}
      <div>
        <h3 class={styles.heading}>{t("council.care.cover")}</h3>
        <ul class={styles.sectors}>{sample.cover.map((row) => <Cover key={row.id} row={row} />)}</ul>
      </div>
      <div class={styles.lists}>
        <div>
          <h3 class={styles.heading}>{t("council.care.parts")}</h3>
          <ul class={styles.sectors}>{sample.parts.map((part) => <Measure key={part.id} id={part.id} name={t(part.nameKey)} value={part.points} of={part.most} lacks={false} />)}</ul>
        </div>
        <div>
          <h3 class={styles.heading}>{t("council.care.years")}</h3>
          <table class={styles.years} data-testid="care-years">
            <thead>
              <tr>
                <th />
                <th scope="col">{t("council.care.year.now")}</th>
                <th scope="col">{t("council.care.year.last")}</th>
              </tr>
            </thead>
            <tbody>
              {sample.years.map((row) => (
                <tr key={row.id} data-year-row={row.id}>
                  <th scope="row">{t(row.nameKey)}</th>
                  <td>{num(row.now)}</td>
                  <td>{num(row.last)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}

// ---- The crown

const stateWords = (knot: KnotSample): string => {
  const left = Math.max(1, knot.monthsNeeded - knot.months);
  switch (knot.state) {
    case "tied":
      return t("council.knot.tied");
    case "slipping":
      return t("council.knot.slipping", { months: months(left) });
    case "tying":
      return t("council.knot.tying", { months: months(left) });
    case "loose":
      return t("council.knot.loose");
  }
};

/** The knot itself, as it sits on the cord: tight and green, tight and undyed while it is being tied, an open loop when it is not tied, an orange one when it slips. */
function KnotSign({ knot }: { readonly knot: KnotSample }) {
  return (
    <span class={styles.knotSign} data-state={knot.state} aria-hidden="true">
      {knot.state === "slipping" ? <span class={styles.badge}><WarnGlyph /></span> : null}
    </span>
  );
}

function KnotWords({ knot }: { readonly knot: KnotSample }) {
  const box = useRef<HTMLDivElement>(null);
  // In a low window the words stand under the fold: a press on a knot brings them into view.
  const pressed = openKnot.value;
  useEffect(() => {
    if (pressed !== null) box.current?.scrollIntoView({ block: "nearest" });
  }, [pressed]);
  return (
    <div ref={box} class={styles.knotWords} data-testid="knot-words" data-knot={knot.id} data-state={knot.state}>
      <h3 class={styles.knotTitle}>
        <KnotSign knot={knot} />
        <span class={styles.grow}>{t(knot.nameKey)}</span>
        {knot.state === "tied" || knot.state === "loose" ? null : (
          <span class={styles.months} aria-hidden="true">
            {Array.from({ length: knot.monthsNeeded }, (_, index) => <span key={index} data-full={index < knot.months ? "yes" : "no"} />)}
          </span>
        )}
      </h3>
      <p class={styles.knotState} data-state={knot.state}>{stateWords(knot)}</p>
      <p>{t(knot.ask.key, knot.ask.params)}</p>
      {knot.now === undefined ? null : <p>{t(knot.now.key, knot.now.params)}</p>}
      <p class={styles.help}>
        <span class={styles.grow}>{t(knot.help.key, knot.help.params)}</span>
        <ShowMe line={knot.help} testId="knot-show" />
      </p>
    </div>
  );
}

function CrownPage({ sample }: { readonly sample: CrownSample }) {
  const all = sample.strands.flatMap((strand) => strand.knots);
  const open = all.find((knot) => knot.id === openKnot.value) ?? all.find((knot) => knot.id === sample.next) ?? all[0];
  return (
    <>
      <div class={styles.strands}>
        {sample.strands.map((strand) => (
          <section key={strand.id} class={styles.strand} data-strand={strand.id} data-goal={strand.goal === null ? "no" : "yes"} data-empty={strand.knots.length === 0 ? "yes" : "no"}>
            <h3 class={styles.strandName}>
              <span class={styles.grow}>{t(strand.nameKey)}</span>
              {strand.goal === null ? null : (
                <span class={styles.goal} title={t("council.strand.goal", { knots: strand.goal })} aria-label={t("council.strand.goal", { knots: strand.goal })}>
                  <PennantGlyph />
                  {t("ui.goals.progress", { value: strand.tied, target: strand.goal })}
                  {strand.tied >= strand.goal ? <CheckGlyph /> : null}
                </span>
              )}
            </h3>
            {strand.knots.length === 0 ? <p class={styles.later}>{t("council.strand.later")}</p> : (
              <ul class={styles.knots}>
                {strand.knots.map((knot) => (
                  <li key={knot.id}>
                    <button
                      type="button" class={button(styles.knot)} data-testid={`knot-${knot.id}`} data-state={knot.state} data-open={knot === open ? "yes" : "no"} aria-pressed={knot === open}
                      onClick={() => {
                        openKnot.value = knot.id;
                      }}
                    >
                      <KnotSign knot={knot} />
                      <span class={styles.grow}>{t(knot.nameKey)}</span>
                      {knot.figure === undefined || knot.state === "tied" ? null : <span class={styles.figure}>{t(knot.figure.key, knot.figure.params)}</span>}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        ))}
      </div>
      {open === undefined ? null : <KnotWords knot={open} />}
    </>
  );
}

// ---- The order

function OrderPage({ sample }: { readonly sample: OrderSample }) {
  const { taken } = sample;
  const waits = taken === null;
  return (
    <>
      <p class={styles.ask}>{t(waits ? "council.order.ask" : "council.order.taken", { month: { key: sample.monthKey } })}</p>
      <ul class={styles.facts}>
        <Fact id="asked" lead sign={<BasketGlyph />} words={t(waits ? "council.order.asked" : "council.order.sent")} {...(waits ? {} : { cord: <Cord share={taken === 0 ? 0 : Math.round((sample.sent * 100) / taken)} tone={sample.sent >= taken ? "met" : "plain"} /> })}>
          {waits ? num(sample.asked) : num(sample.sent)}
          {waits ? null : <span class={styles.of}>{t("ui.goals.target", { target: taken })}</span>}
        </Fact>
        <Fact id="days" sign={<TimeLeftGlyph />} words={t("council.order.days")}>{tp("guide.span.days", sample.daysLeft)}</Fact>
      </ul>
      <ul class={styles.wares}>
        {sample.wares.map((ware) => (
          <li key={ware.good} class={styles.ware} data-ware={ware.good}>
            {ware.picture === null ? <span class={styles.picture}><BasketGlyph /></span> : <img class={styles.picture} src={ware.picture} alt={NO_WORDS} draggable={false} />}
            <span class={styles.wareName}>{t(ware.nameKey)}</span>
            <span class={styles.wareLine}>{t("council.order.price", { rings: num(ware.rings, { fractionDigits: Number.isInteger(ware.rings) ? 0 : 1 }) })}</span>
            <span class={styles.wareLine}>{t("council.order.ready", { units: ware.ready })}</span>
          </li>
        ))}
      </ul>
      {waits ? (
        <>
          <div class={styles.answers}>
            {sample.offers.map((offer) => (
              <button key={offer.share} type="button" class={lump(styles.answer)} data-testid={`order-${offer.share}`} onClick={() => answerOrder(offer.share)}>
                <span>{t(`council.order.take.${offer.share}`, { units: offer.units })}</span>
                {offer.units === 0 ? null : <span class={styles.answerRings}>{t("council.order.from", { rings: rings(offer.rings) })}</span>}
              </button>
            ))}
          </div>
          <p class={styles.note}>{t("council.order.free")}</p>
        </>
      ) : null}
      {waits ? null : sample.blocked !== null ? <Fault line={sample.blocked} /> : (
        <>
          {sample.sendUnits === 0 ? null : (
            <button type="button" class={`${plate.button} ${plate.lump} ${plate.deed} ${styles.send}`} data-testid="order-send" onClick={() => sendOrder()}>
              {t("council.order.send", { units: sample.sendUnits, rings: rings(sample.sendRings) })}
            </button>
          )}
          {sample.kept === null ? null : (
            <>
              <p class={styles.note} data-testid="order-kept">{t(sample.kept.key, sample.kept.params)}</p>
              <button type="button" class={`${plate.button} ${styles.send}`} data-testid="order-send-all" onClick={() => sendOrder(true)}>
                {t("council.order.send.all", { units: sample.allUnits, rings: rings(sample.allRings) })}
              </button>
            </>
          )}
        </>
      )}
    </>
  );
}

/** Families on their way: a line at the foot of the hands' page, where new hands are looked for. */
function Wave({ sample }: { readonly sample: WaveSample }) {
  const short = sample.places < sample.families;
  return (
    <p class={short ? fault : styles.note} data-testid="council-wave" data-short={short ? "yes" : "no"}>
      {short ? <WarnSign /> : null}
      <span class={styles.grow}>{t(short ? "council.wave.short" : "council.wave", { families: families(sample.families), days: days(sample.days), places: sample.places })}</span>
    </p>
  );
}

export function Council() {
  const page = councilShown.value;
  const sample = town.value;
  const body = useRef<HTMLDivElement>(null);
  const tabs = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // Another page is read from its top. Where the tabs do not all fit (a larger interface), the open one is brought into sight.
    if (body.current !== null) body.current.scrollTop = 0;
    const row = tabs.current;
    const tab = row?.querySelector<HTMLElement>("[aria-selected='true']");
    if (row !== null && tab != null) row.scrollLeft = tab.offsetLeft - (row.clientWidth - tab.offsetWidth) / 2;
  }, [page]);
  if (page === null || sample === null) return null;
  return (
    <section class={`${plate.plate} ${styles.sheet}`} data-testid="council" data-page={page} aria-label={t("council.title")}>
      <div ref={tabs} class={styles.tabs} role="tablist" aria-label={t("council.title")}>
        {councilTabs.value.map((tab) => {
          const { Sign } = PAGES[tab];
          const name = t(`council.page.${tab}`);
          return (
            <button key={tab} type="button" role="tab" aria-selected={tab === page} class={button(styles.tab)} data-testid={`council-tab-${tab}`} title={name} aria-label={name} onClick={() => openCouncil(tab)}>
              <span class={styles.tabSign}><Sign /></span>
              <span class={styles.tabName}>{name}</span>
            </button>
          );
        })}
      </div>
      <div class={styles.main}>
        <header class={styles.header}>
          <h2 class={styles.title}>{t(`council.page.${page}.title`)}</h2>
          <button type="button" class={button(plate.cross)} data-testid="council-close" aria-label={t("council.close")} title={t("council.close")} onClick={closeCouncil}>
            <CloseGlyph />
          </button>
        </header>
        <div ref={body} class={styles.body} role="tabpanel" data-scrolls="yes">
          {page === "overview" ? <OverviewPage sample={sample.overview} /> : null}
          {page === "stores" ? <StoresPage sample={sample.stores} /> : null}
          {page === "treasury" && sample.treasury !== null ? <TreasuryPage sample={sample.treasury} /> : null}
          {page === "hands" ? <HandsPage sample={sample.hands} /> : null}
          {page === "hands" && sample.wave !== null ? <Wave sample={sample.wave} /> : null}
          {page === "care" && sample.care !== null ? <CarePage sample={sample.care} /> : null}
          {page === "crown" && sample.crown !== null ? <CrownPage sample={sample.crown} /> : null}
          {page === "keepers" && sample.keepers !== null ? <KeepersPage sample={sample.keepers} /> : null}
          {page === "trade" && sample.trade !== null ? <TradePage sample={sample.trade} /> : null}
          {page === "requests" && sample.requests !== null ? <RequestsPage sample={sample.requests} /> : null}
          {page === "order" && sample.order !== null ? <OrderPage sample={sample.order} /> : null}
          <BookLink topic={PAGES[page].topic} testId="council-book" />
        </div>
      </div>
    </section>
  );
}
