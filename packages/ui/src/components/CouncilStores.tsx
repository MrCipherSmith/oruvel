// The stores' page of the town's sheet (D_stores_and_overview; PRD FR-STOR-05). It answers two
// questions at a glance. "Will the food last?": one sentence and three spans of time over
// everything else. "Where do my baskets go?": a row for every good says what a month makes and
// who takes it, and a press on the row takes the sheet away and shows on the map every
// building that has a part in it (ChainBar.tsx), with the way back to this page.
//
// A row says at most one thing that is wrong, and nothing where all is well.

import { openChain } from "../actions";
import { num, t } from "../text/runtime";
import type { GoodRowSample, StoresSample } from "../town";
import { Cord } from "./Cord";
import { button, Fact, NO_WORDS } from "./councilParts";
import styles from "./Council.module.css";
import own from "./CouncilTown.module.css";
import { CheckGlyph, WarnGlyph } from "./glyphs";
import { Reserves, SiltFirst } from "./WorksPanels";
import { ChevronGlyph, DownGlyph, EvenGlyph, StoresGlyph, UpGlyph } from "./townGlyphs";

/** Tenths of a month as a number a person says: "4,5", and from ten months on without the tenth. */
const span = (tenths: number): string => (tenths % 10 === 0 || tenths >= 100 ? num(Math.floor(tenths / 10)) : num(tenths / 10, { fractionDigits: 1 }));

const TRENDS = { up: UpGlyph, even: EvenGlyph, down: DownGlyph } as const;

/** What the last month brought and took, in the order of the way through the town; a yearly harvest stands apart, at the end. */
export function flowWords(row: GoodRowSample): string {
  return [
    ...(row.harvest ? [] : [t("council.stores.flow.made", { units: row.made })]),
    ...(row.used > 0 ? [t(`council.stores.flow.${row.usedBy}`, { units: row.used })] : []),
    ...(row.sold > 0 ? [t("council.stores.flow.sold", { units: row.sold })] : []),
    ...(row.lost > 0 ? [t("council.stores.flow.lost", { units: row.lost })] : []),
    ...(row.harvest && row.made > 0 ? [t("council.stores.flow.harvest", { units: row.made })] : []),
  ].join(" · ");
}

export function GoodPicture({ row }: { readonly row: Pick<GoodRowSample, "picture"> }) {
  return row.picture === null ? <span class={own.picture}><StoresGlyph /></span> : <img class={own.picture} src={row.picture} alt={NO_WORDS} draggable={false} />;
}

function GoodRow({ row }: { readonly row: GoodRowSample }) {
  const Trend = row.trend === null ? null : TRENDS[row.trend];
  const whole = row.stored + (row.room ?? 0);
  const idle = row.stored + row.made + row.used + row.sold + row.lost === 0;
  // What nobody makes and nobody waits for is no trouble yet: a new town is not all warnings.
  const calm = row.gap?.key === "council.stores.gap.nobody" && row.waiting === 0;
  const lasts = row.monthsTenths === null ? (idle ? "" : t("council.stores.lasts.unused")) : row.overYear ? t("council.stores.lasts.long") : row.stored === 0 ? "" : t("council.stores.lasts", { months: span(row.monthsTenths) });
  return (
    <li>
      <button type="button" class={button(own.good)} data-testid={`good-${row.good}`} data-trend={row.trend ?? "none"} title={t("council.stores.show", { good: { key: row.nameKey } })} onClick={() => openChain(row.good)}>
        <GoodPicture row={row} />
        <span class={own.goodName}>
          {t(row.nameKey)}
          {Trend === null ? null : <span class={own.trend} data-trend={row.trend} role="img" aria-label={t(`council.stores.trend.${row.trend ?? "even"}`)}><Trend /></span>}
        </span>
        <span class={own.goodNumbers}>
          {num(row.stored)}
          {row.room === null ? null : <span class={styles.of}>{t("ui.goals.target", { target: whole })}</span>}
        </span>
        <span class={own.onward} aria-hidden="true"><ChevronGlyph /></span>
        <span class={`${styles.track} ${own.track}`}>
          <Cord share={whole === 0 ? 0 : Math.round((row.stored * 100) / whole)} tone={row.room === 0 ? "lacks" : "plain"} />
        </span>
        {idle ? null : (
          <span class={own.flow}>
            <span class={styles.grow}>{flowWords(row)}</span>
            {lasts === "" ? null : <span class={own.lasts}>{lasts}</span>}
          </span>
        )}
        {row.gap === null ? null : (
          <span class={own.gap} data-gap={row.gap.key} data-calm={calm ? "yes" : "no"}>
            {calm ? null : <span class={styles.warnSign}><WarnGlyph /></span>}
            <span>{t(row.gap.key, row.gap.params)}</span>
          </span>
        )}
      </button>
    </li>
  );
}

export function StoresPage({ sample }: { readonly sample: StoresSample }) {
  const { food } = sample;
  const short = food.state === "short";
  return (
    <>
      <div class={own.verdict} data-testid="food-outlook" data-state={food.state}>
        <span class={own.verdictSign}>{short || food.state === "close" ? <WarnGlyph /> : food.state === "lasts" ? <CheckGlyph /> : <StoresGlyph />}</span>
        <p>{t(food.line.key, food.line.params)}</p>
      </div>
      {food.state === "nobody" ? null : (
        <ul class={styles.facts}>
          <Fact id="food-stores" words={t("council.stores.food.stores")}>{t("council.stores.months", { months: span(food.storesTenths) })}</Fact>
          <Fact id="food-all" lead words={t("council.stores.food.all")} tone={short ? "less" : undefined}>{t("council.stores.months", { months: span(food.allTenths) })}</Fact>
          {food.harvestTenths === null || food.harvestTenths === 0 ? null : <Fact id="food-harvest" words={t("council.stores.food.until")}>{t("council.stores.months", { months: span(food.harvestTenths) })}</Fact>}
        </ul>
      )}
      {food.fields === null ? null : (
        <p class={own.gap} data-testid="food-fields" data-short={food.fieldsShort ? "yes" : "no"}>
          {food.fieldsShort ? <span class={styles.warnSign}><WarnGlyph /></span> : null}
          <span>{t(food.fields.key, food.fields.params)}</span>
        </p>
      )}
      {sample.reserves === null ? null : <Reserves reserves={sample.reserves} />}
      {sample.fieldsFirst === null ? null : <SiltFirst fields={sample.fieldsFirst} />}
      <div>
        <h3 class={styles.heading}>{t("council.stores.goods")}</h3>
        <p class={styles.note}>{t("council.stores.hint")}</p>
      </div>
      <ul class={styles.sectors}>{sample.goods.map((row) => <GoodRow key={row.good} row={row} />)}</ul>
    </>
  );
}
