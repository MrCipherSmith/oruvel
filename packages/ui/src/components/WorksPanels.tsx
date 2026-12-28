// The parts of the inspector that belong to great works and to fields that take turns (D_works): what a plot is
// sown with next, which recipe a workshop uses, what a silt yard still finds, a lodge's crews, and the site of a
// monument with its stages. Each part shows the rules' own answer and sends one order.

import { TRADES, type Trade } from "@rc/content";

import { openReserves, pauseSite, setLeaves, setLodge, setPlotCrop, setPlotSilt, setRecipe, setReserve, setSiltFirst } from "../actions";
import { num, t } from "../text/runtime";
import { tradesAfter, type CropSample, type GatheringSample, type LodgeSample, type RecipeSample, type ReserveSample, type ReservesSample, type SeasonSample, type SiteSample, type SiteStageSample, type SpreadSample } from "../works";
import { Cord } from "./Cord";
import { CategoryGlyph, CheckGlyph } from "./glyphs";
// The shared plate styles come first, so that a panel's own rules win over the bare button's.
import plate from "./plate.module.css";
import styles from "./WorksPanels.module.css";

const choice = `${plate.button} ${plate.lump} ${styles.choice}`;
const NO_WORDS = "";
/** The answer "as the site asks" in the list of trades. */
const FOLLOW = "site";

export function CropChoice({ crop }: { readonly crop: CropSample }) {
  return (
    <label class={styles.line} data-testid="inspector-crop">
      <span class={styles.name}>{t("ui.inspector.crop.next")}</span>
      <select class={choice} data-testid="inspector-crop-next" value={crop.next} onChange={(event) => setPlotCrop(crop.at, event.currentTarget.value)}>
        {crop.choices.map(({ id, nameKey }) => <option key={id} value={id}>{t(nameKey)}</option>)}
      </select>
    </label>
  );
}

/** Silt on this field: what the flood left dry, what is on the way, and the word for this field alone. */
export function Spread({ spread }: { readonly spread: SpreadSample }) {
  return (
    <div class={styles.box} data-testid="inspector-spread" data-on={spread.on ? "yes" : "no"}>
      <p class={styles.row} data-value="spread">{t(spread.line.key, spread.line.params)}</p>
      {spread.wants === null ? null : <p class={styles.quiet} data-value="spread-wants">{t(spread.wants.key, spread.wants.params)}</p>}
      <button type="button" class={choice} data-testid="inspector-spread-switch" onClick={() => setPlotSilt(spread.at, !spread.on)}>
        {t(spread.on ? "ui.inspector.spread.stop" : "ui.inspector.spread.start")}
      </button>
      {spread.byTown && spread.on ? <p class={styles.quiet} data-value="spread-town">{t("ui.inspector.spread.byTown")}</p> : null}
    </div>
  );
}

/** Who gets silt first, for the whole town. On the page of the stores and at every silt yard. */
export function SiltFirst({ fields }: { readonly fields: boolean }) {
  return (
    <div class={styles.box} data-testid="silt-first" data-first={fields ? "fields" : "bricks"}>
      <p class={styles.row}>{t(fields ? "works.silt.fields" : "works.silt.bricks")}</p>
      <button type="button" class={choice} data-testid="silt-first-switch" onClick={() => setSiltFirst(!fields)}>{t(fields ? "works.silt.toBricks" : "works.silt.toFields")}</button>
    </div>
  );
}

/** All reserves of the town: how full they are, and the one key that opens or closes them. */
export function Reserves({ reserves }: { readonly reserves: ReservesSample }) {
  return (
    <div class={styles.box} data-testid="reserves" data-open={reserves.open ? "yes" : "no"}>
      <p class={styles.row}>{t(reserves.units === 0 ? "works.reserve.none" : reserves.open ? "works.reserve.open" : "works.reserve.closed", { filled: reserves.filled, units: reserves.units })}</p>
      {reserves.units === 0 ? null : <OpenKey open={reserves.open} />}
    </div>
  );
}

function OpenKey({ open }: { readonly open: boolean }) {
  return <button type="button" class={choice} data-testid="reserves-open" onClick={() => openReserves(!open)}>{t(open ? "works.reserve.toClose" : "works.reserve.toOpen")}</button>;
}

/** What this store keeps back for a lean year. */
export function Reserve({ reserve }: { readonly reserve: ReserveSample }) {
  const units = reserve.units === 0 ? reserve.choices : withOwn(reserve.choices, reserve.units);
  return (
    <div class={styles.box} data-testid="inspector-reserve">
      <label class={styles.line}>
        <span class={styles.name}>{t("ui.inspector.reserve")}</span>
        <select class={choice} data-testid="inspector-reserve-units" value={String(reserve.units)} onChange={(event) => setReserve(reserve.at, Number(event.currentTarget.value))}>
          <option value="0">{t("ui.inspector.reserve.none")}</option>
          {units.map((most) => <option key={most} value={String(most)}>{num(most)}</option>)}
        </select>
      </label>
      {reserve.units === 0 ? null : <p class={styles.quiet} data-value="reserve-held">{t(reserve.open ? "ui.inspector.reserve.open" : "ui.inspector.reserve.held", { units: reserve.held })}</p>}
      {reserve.units === 0 ? null : <OpenKey open={reserve.open} />}
    </div>
  );
}

/** When a workshop works, and what it leaves to the stalls before it asks for anything. */
export function Season({ season }: { readonly season: SeasonSample }) {
  const { months, leaves } = season;
  return (
    <div class={styles.box} data-testid="inspector-season">
      {months === null ? null : <p class={styles.row} data-value="season-months">{t("ui.inspector.season.months", { from: { key: months.from }, to: { key: months.to } })}</p>}
      {leaves === null ? null : (
        <label class={styles.line}>
          <span class={styles.name}>{t("ui.inspector.leaves", { good: { key: leaves.goodKey } })}</span>
          <select class={choice} data-testid="inspector-leaves-units" value={String(leaves.units)} onChange={(event) => setLeaves(season.at, Number(event.currentTarget.value))}>
            {withOwn(leaves.choices, leaves.units).map((units) => <option key={units} value={String(units)}>{num(units)}</option>)}
          </select>
        </label>
      )}
      {leaves === null || leaves.stored >= leaves.units ? null : <p class={styles.quiet} data-value="leaves-waits">{t("ui.inspector.leaves.waits", { good: { key: leaves.goodKey }, stored: leaves.stored })}</p>}
    </div>
  );
}

/** The numbers of a list, and the one that stands now if it is none of them. */
const withOwn = (choices: readonly number[], now: number): readonly number[] => (choices.includes(now) ? choices : [...choices, now].sort((a, b) => a - b));

export function RecipeChoice({ recipe }: { readonly recipe: RecipeSample }) {
  const better = recipe.better === null ? undefined : recipe.choices[recipe.better];
  return (
    <>
      <label class={styles.line} data-testid="inspector-recipe">
        <span class={styles.name}>{t("ui.inspector.recipe")}</span>
        <select class={choice} data-testid="inspector-recipe-choice" value={String(recipe.now)} onChange={(event) => setRecipe(recipe.at, Number(event.currentTarget.value))}>
          {recipe.choices.map(({ inputKey }, index) => <option key={inputKey} value={String(index)}>{t(inputKey)}</option>)}
        </select>
      </label>
      {better === undefined ? null : <p class={styles.quiet} data-value="recipe-better">{t("ui.inspector.recipe.better", { good: { key: better.inputKey } })}</p>}
    </>
  );
}

export function Gathering({ silt }: { readonly silt: GatheringSample }) {
  return (
    <div class={styles.box} data-testid="inspector-gathering">
      <p class={styles.row} data-value="gathered">{t("ui.inspector.silt.year", { gathered: silt.gathered, left: silt.left })}</p>
      <p class={styles.quiet} data-value="silt-range">{t("ui.inspector.silt.range", { from: silt.from, to: silt.to })}</p>
      {silt.inSeason ? null : <p class={styles.quiet} data-value="silt-season">{t("ui.inspector.silt.season")}</p>}
      {silt.fieldsFirst === null ? null : <SiltFirst fields={silt.fieldsFirst} />}
    </div>
  );
}

function Stage({ stage, number }: { readonly stage: SiteStageSample; readonly number: number }) {
  const share = Math.min(100, Math.max(0, stage.percent));
  return (
    <li class={styles.stage} data-stage={number} data-state={stage.state}>
      <p class={styles.stageHead}>
        <span class={styles.name}>{t("ui.inspector.site.stage", { number, trade: { key: `works.trade.${stage.trade}` } })}</span>
        {stage.state === "done" ? <span class={styles.done} role="img" aria-label={t("ui.inspector.site.done")}><CheckGlyph /></span>
          : stage.state === "now" ? <span class={styles.value}>{t("ui.inspector.percent", { percent: share })}</span> : null}
      </p>
      {stage.state === "now" ? <span class={styles.track} role="img" aria-label={t("ui.inspector.percent", { percent: share })}><Cord share={share} tone="plain" /></span> : null}
      {stage.state === "done" ? null : (
        <ul class={styles.materials}>
          {stage.materials.map((material) => (
            <li key={material.goodKey} class={styles.material} data-good={material.goodKey}>
              {material.picture === null ? <span class={styles.picture}><CategoryGlyph category="stores_trade" /></span> : <img class={styles.picture} src={material.picture} alt={NO_WORDS} draggable={false} />}
              <span class={styles.name}>{t(material.goodKey)}</span>
              <span class={styles.value}>{stage.state === "next" ? num(material.needed) : t("council.figure.done", { value: material.held, target: material.needed })}</span>
              {material.underWay > 0 ? <span class={styles.quiet}>{t("ui.inspector.site.underWay", { units: material.underWay })}</span> : null}
            </li>
          ))}
          <li class={styles.material} data-good="labour">
            <span class={styles.name}>{t("ui.inspector.site.labour")}</span>
            <span class={styles.value}>{stage.state === "next" ? num(stage.labour) : t("council.figure.done", { value: stage.labourDone, target: stage.labour })}</span>
          </li>
        </ul>
      )}
    </li>
  );
}

export function Site({ site }: { readonly site: SiteSample }) {
  return (
    <div class={styles.box} data-testid="inspector-site" data-complete={site.complete ? "yes" : "no"}>
      {site.complete ? <p class={styles.row} data-value="site-complete">{t("ui.inspector.site.complete")}</p> : (
        <>
          <p class={styles.row} data-value="site-crews">{t("ui.inspector.site.crews", { crews: site.crews })}</p>
          {site.daysLeft === null ? null : (
            <p class={styles.row} data-value="site-days">
              {t(site.behind === "material" ? "ui.inspector.site.days.material" : "ui.inspector.site.days", { days: { key: "guide.span.days", count: site.daysLeft } })}
            </p>
          )}
        </>
      )}
      <ol class={styles.stages}>
        {site.stages.map((stage, index) => <Stage key={index} stage={stage} number={index + 1} />)}
      </ol>
      {site.complete ? null : (
        <button type="button" class={choice} data-testid="inspector-site-pause" onClick={() => pauseSite(site.at, !site.paused)}>
          {t(site.paused ? "ui.inspector.site.resume" : "ui.inspector.site.pause")}
        </button>
      )}
    </div>
  );
}

export function Lodge({ lodge }: { readonly lodge: LodgeSample }) {
  const own = lodge.crews.filter((crew) => !crew.seasonal);
  const extra = lodge.crews.filter((crew) => crew.seasonal);
  const named = own.map((crew) => crew.named);
  const order = (trades: readonly Trade[], fieldsFirst = lodge.fieldsFirst): void => setLodge(lodge.at, trades, fieldsFirst);
  /** What the order holds now: one trade a crew, or none when they follow the site. */
  const standing = named.flatMap((trade) => (trade === null ? [] : [trade]));
  return (
    <div class={styles.box} data-testid="inspector-lodge">
      <p class={styles.heading}>{t("ui.inspector.lodge.crews", { size: lodge.size })}</p>
      <ul class={styles.materials}>
        {own.map((crew, index) => (
          <li key={index} class={styles.crew} data-crew={index + 1} data-ready={crew.ready ? "yes" : "no"}>
            <span class={styles.name}>{t("ui.inspector.lodge.crew", { number: index + 1 })}</span>
            <select class={choice} data-testid={`inspector-crew-${String(index + 1)}`} aria-label={t("ui.inspector.lodge.crew", { number: index + 1 })} value={crew.named ?? FOLLOW}
              onChange={(event) => order(tradesAfter(lodge, index, TRADES.find((trade) => trade === event.currentTarget.value) ?? null))}>
              <option value={FOLLOW}>{t("ui.inspector.lodge.follow")}</option>
              {TRADES.map((trade) => <option key={trade} value={trade}>{t(`works.trade.${trade}`)}</option>)}
            </select>
            <span class={styles.quiet} data-value="crew-state">
              {crew.learning > 0 ? t("ui.inspector.lodge.learning", { days: { key: "guide.span.days", count: crew.learning } })
                : t(!crew.ready ? "ui.inspector.lodge.noHands" : crew.out ? "ui.inspector.lodge.out" : "ui.inspector.lodge.ready")}
            </span>
          </li>
        ))}
      </ul>
      {extra.length === 0 ? null : <p class={styles.row} data-value="seasonal">{t("ui.inspector.lodge.seasonal", { crews: extra.length })}</p>}
      <button type="button" class={choice} data-testid="inspector-fields-first" aria-pressed={lodge.fieldsFirst} onClick={() => order(standing, !lodge.fieldsFirst)}>
        {t(lodge.fieldsFirst ? "ui.inspector.lodge.keepHands" : "ui.inspector.lodge.fieldsFirst")}
      </button>
      <p class={styles.quiet} data-value="fields-first">{t(lodge.fieldsFirst ? "ui.inspector.lodge.nowFields" : "ui.inspector.lodge.nowLodge")}</p>
    </div>
  );
}
