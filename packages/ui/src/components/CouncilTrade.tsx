// The page of trade in the town's sheet (D_trade_pages; PRD FR-TRAD-01 to 08): the partners, a row each,
// with one of them open at a time, and under them the rule of every good some partner trades.
//
// The rule belongs to the good and not to the partner: "above how much may it go, up to how much may it
// come". Under each rule stands what it does today, so that nobody has to wait for a caravan to learn it.

import { closeCouncil, chooseTool, openRoute, setTradeRule } from "../actions";
import type { TextKey } from "@rc/content";
import { num, t } from "../text/runtime";
import { openPartner, type PartnerGoodSample, type PartnerSample, type TradeGoodSample, type TradeRule, type TradeSample } from "../trade";
import { closeValleyMap } from "../valleyMap";
import { MapButton } from "./MapButton";
import { button, Fact, Fault, fault, lump, NO_WORDS, rings, ShowMe, signed, WarnSign } from "./councilParts";
import styles from "./Council.module.css";
import own from "./CouncilTrade.module.css";
import { BoatGlyph, CaravanGlyph, LessGlyph, MoreGlyph, StoresGlyph } from "./townGlyphs";

const SIGNS = { land: CaravanGlyph, river: BoatGlyph } as const;

export function TradePicture({ picture }: { readonly picture: string | null }) {
  return picture === null ? <span class={own.picture}><StoresGlyph /></span> : <img class={own.picture} src={picture} alt={NO_WORDS} draggable={false} />;
}

function Goods({ side, goods }: { readonly side: "buys" | "sells"; readonly goods: readonly PartnerGoodSample[] }) {
  if (goods.length === 0) return null;
  return (
    <div data-side={side}>
      <h4 class={own.side}>{t(`council.trade.${side}`)}</h4>
      <ul class={own.wares}>
        {goods.map((row) => (
          <li key={row.good} class={own.ware} data-ware={row.good}>
            <TradePicture picture={row.picture} />
            <span class={own.wareName}>{t(row.nameKey)}</span>
            <span class={own.price}>{t("council.trade.price", { rings: rings(row.price) })}</span>
            <span class={own.left}>{t(row.left === 0 ? "council.trade.left.none" : "council.trade.left", { left: row.left, quota: row.quota })}</span>
            {row.next === null ? null : <span class={own.next} data-value="next-price" data-up={row.next.price > row.price ? "yes" : "no"}>{t("council.trade.price.next", { month: { key: row.next.month }, rings: rings(row.next.price) })}</span>}
            {row.nextQuota === undefined ? null : <span class={own.next} data-value="next-quota">{t("council.trade.quota.next", { quota: row.nextQuota })}</span>}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** What a partner is to the town: its months, its goods, what is in the way, and the button that opens the route. Also on the Valley Map. */
export function PartnerWords({ partner }: { readonly partner: PartnerSample }) {
  const { build, hold } = partner;
  // Each month is a name of its own in the catalogue: they are joined here.
  const months = partner.months.map((key: TextKey) => t(key)).join(", ");
  return (
    <div id={`partner-words-${partner.id}`} class={own.wordsOf} data-testid={`partner-words-${partner.id}`}>
      <p class={own.words}>{t(`council.trade.comes.${partner.kind}`, { load: partner.load })} {t("council.trade.months", { months })}</p>
      <Goods side="buys" goods={partner.buys} />
      <Goods side="sells" goods={partner.sells} />
      {hold === null ? null : (
        <p class={fault} data-testid={`partner-hold-${partner.id}`} data-hold={hold.key}>
          <WarnSign />
          <span class={styles.grow}>{t(hold.key, hold.params)}</span>
          <ShowMe line={hold} testId={`partner-show-${partner.id}`} />
          {build === null ? null : (
            <button
              type="button" class={button(styles.link)} data-testid={`partner-build-${partner.id}`} aria-label={t("council.trade.build.of", { building: { key: build.nameKey } })}
              onClick={() => {
                closeCouncil();
                closeValleyMap();
                chooseTool(build.choice);
              }}
            >
              {t("council.trade.build")}
            </button>
          )}
        </p>
      )}
      {partner.open || hold !== null ? null : (
        <button type="button" class={lump(own.open)} data-testid={`partner-open-${partner.id}`} onClick={() => openRoute(partner.id)}>
          {t("council.trade.open", { rings: rings(partner.cost) })}
        </button>
      )}
    </div>
  );
}

function Row({ partner, open }: { readonly partner: PartnerSample; readonly open: boolean }) {
  const Sign = SIGNS[partner.kind];
  return (
    <button
      type="button" class={button(own.row)} data-testid={`partner-${partner.id}`} data-open={open ? "yes" : "no"} data-route={partner.open ? "open" : "closed"} aria-expanded={open} aria-controls={`partner-words-${partner.id}`}
      onClick={() => {
        openPartner.value = open ? "" : partner.id;
      }}
    >
      <span class={own.sign} role="img" aria-label={t(`council.trade.by.${partner.kind}`)}><Sign /></span>
      <span class={own.name}>{t(partner.nameKey)}</span>
      <span class={own.state} data-here={partner.here ? "yes" : "no"} data-value="state">{t(partner.state.key, partner.state.params)}</span>
    </button>
  );
}

function Rule({ row, step }: { readonly row: TradeGoodSample; readonly step: number }) {
  const good = { key: row.nameKey };
  const { rule, units } = row;
  const press = (next: TradeRule): void => {
    if (next !== rule) setTradeRule(row.good, next, next === "none" ? 0 : row.first[next]);
  };
  return (
    <li class={own.rule} data-testid={`trade-rule-${row.good}`} data-rule={rule}>
      <TradePicture picture={row.picture} />
      <span class={own.wareName}>{t(row.nameKey)}</span>
      <span class={own.left} data-value="stored">{t("council.trade.stored", { units: row.stored })}</span>
      <div class={own.levers}>
        <div class={own.choices} role="radiogroup" aria-label={t("council.trade.rule.of", { good })}>
          {row.choices.map((choice) => (
            <button key={choice} type="button" role="radio" aria-checked={choice === rule} class={button(own.choice)} data-testid={`trade-${choice}-${row.good}`} data-current={choice === rule ? "yes" : "no"} onClick={() => press(choice)}>
              {t(`council.trade.rule.${choice}`)}
            </button>
          ))}
        </div>
        {rule === "none" ? null : (
          <div class={own.stepper} role="group" aria-label={t(`council.trade.units.${rule}`, { good })}>
            <button type="button" class={lump(own.change)} data-testid={`trade-less-${row.good}`} disabled={units === 0} aria-label={t("council.trade.less", { good })} onClick={() => setTradeRule(row.good, rule, Math.max(0, units - step))}><LessGlyph /></button>
            <output class={own.units} data-value="units" aria-live="polite">{num(units)}</output>
            <button type="button" class={lump(own.change)} data-testid={`trade-more-${row.good}`} aria-label={t("council.trade.more", { good })} onClick={() => setTradeRule(row.good, rule, units + step)}><MoreGlyph /></button>
          </div>
        )}
      </div>
      {row.now === null ? null : <p class={own.now} data-testid={`trade-now-${row.good}`} data-now={row.now.key}>{t(row.now.key, row.now.params)}</p>}
      {row.promised === 0 ? null : <p class={own.now} data-testid={`trade-promised-${row.good}`}>{t("council.trade.promised", { units: row.promised })}</p>}
    </li>
  );
}

export function TradePage({ sample }: { readonly sample: TradeSample }) {
  const { partners } = sample;
  const chosen = openPartner.value ?? sample.next ?? partners[0]?.id ?? "";
  return (
    <>
      {partners.some((partner) => partner.open) ? (
        <ul class={styles.facts}>
          <Fact id="trade-sold" words={t("council.trade.sold")}>{signed(sample.sold)}</Fact>
          <Fact id="trade-bought" words={t("council.trade.bought")}>{signed(-sample.bought)}</Fact>
        </ul>
      ) : <p class={styles.note}>{t("council.trade.intro")}</p>}
      {sample.gift === null ? null : <p class={styles.note} data-testid="trade-gift">{t(sample.gift.key, sample.gift.params)}</p>}
      <MapButton />
      {sample.faults.map((line) => <Fault key={line.key} line={line} />)}
      <ul class={styles.sectors} data-testid="partners">
        {partners.map((partner) => {
          const open = partner.id === chosen;
          return (
            <li key={partner.id} data-partner={partner.id}>
              <Row partner={partner} open={open} />
              {open ? <PartnerWords partner={partner} /> : null}
            </li>
          );
        })}
      </ul>
      <div>
        <h3 class={styles.heading}>{t("council.trade.rules")}</h3>
        <p class={styles.note}>{t("council.trade.rules.hint")}</p>
      </div>
      <ul class={styles.sectors} data-testid="trade-rules">{sample.goods.map((row) => <Rule key={row.good} row={row} step={sample.step} />)}</ul>
    </>
  );
}
