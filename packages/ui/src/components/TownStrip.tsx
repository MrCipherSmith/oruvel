// The town at a glance (mission 2; D_m2_panels): one small plate at the edge of the map with up
// to four signs, each with its number: what the month will bring or cost, how many places of work
// have their hands, how many knots of the crown are tied, and how much of Naveth's order is
// sent. A sign with something to mend has a mark on its corner. A press opens the town's sheet
// at the page the sign is about (Council.tsx). In a town without town rules nothing is drawn.

import type { ComponentChildren } from "preact";

import { toggleCouncil } from "../actions";
import { logOpen } from "../guidance";
import { num, t } from "../text/runtime";
import { councilShown, town, type CouncilPage, type TownSample } from "../town";
import { tallWindow } from "../windowClass";
import { RingsGlyph, WarnGlyph } from "./glyphs";
import { TimeLeftGlyph } from "./guidanceGlyphs";
import plate from "./plate.module.css";
import { BasketGlyph, CrownGlyph, HandsGlyph } from "./townGlyphs";
import styles from "./TownStrip.module.css";

/**
 * The days an order has left are on its sign in its last two months only: before that they press
 * nobody, the order's page has them, and with them the strip reached over the open sheet.
 */
const ORDER_DAYS_SHOWN_FROM = 48;

interface CellProps {
  readonly page: CouncilPage;
  readonly sign: ComponentChildren;
  readonly label: string;
  readonly warn: boolean;
  readonly asked?: boolean;
  readonly children: ComponentChildren;
}

function Cell({ page, sign, label, warn, asked = false, children }: CellProps) {
  const open = councilShown.value === page;
  return (
    <button
      type="button" class={`${plate.button} ${styles.cell}`} data-testid={`town-${page}`} data-open={open ? "yes" : "no"} data-warn={warn ? "yes" : "no"} data-asked={asked ? "yes" : "no"}
      title={`${t(`council.page.${page}.title`)}\n${label}`} aria-label={label} aria-expanded={open} onClick={() => toggleCouncil(page)}
    >
      <span class={styles.sign}>
        {sign}
        {warn ? <span class={styles.mark}><WarnGlyph /></span> : null}
      </span>
      {children}
    </button>
  );
}

function Of({ value, target }: { readonly value: number; readonly target: number }) {
  return (
    <span class={styles.amount}>
      <span class={styles.value}>{num(value)}</span>
      <span class={styles.target}>{t("ui.goals.target", { target })}</span>
    </span>
  );
}

function Treasury({ sample }: { readonly sample: NonNullable<TownSample["treasury"]> }) {
  const net = sample.tax - sample.wages;
  const change = num(net, { signed: true });
  return (
    <Cell page="treasury" sign={<RingsGlyph />} warn={sample.unpaid > 0 || sample.lastUnpaid > 0} label={t("council.strip.treasury", { change, tax: num(sample.tax), wages: num(sample.wages) })}>
      <span class={styles.value} data-sign={net < 0 ? "less" : "more"}>{change}</span>
    </Cell>
  );
}

export function TownStrip() {
  const sample = town.value;
  if (sample === null) return null;
  // Upright, the sheets take the lower part and the strip stays over them; under the log there is no room for it.
  if (tallWindow() && logOpen.value) return null;
  const { treasury, hands, crown, order } = sample;
  const need = hands.employed + hands.vacant;
  const slipping = crown?.strands.some((strand) => strand.knots.some((knot) => knot.state === "slipping")) === true;
  const knots = crown?.strands.reduce((sum, strand) => sum + strand.knots.length, 0) ?? 0;
  const tied = crown?.strands.reduce((sum, strand) => sum + strand.tied, 0) ?? 0;
  const waits = order !== null && order.taken === null;
  return (
    <section class={`${plate.plate} ${styles.strip}`} data-testid="town-strip" aria-label={t("council.title")}>
      {treasury === null ? null : <Treasury sample={treasury} />}
      <Cell page="hands" sign={<HandsGlyph />} warn={hands.manyVacant || hands.manyIdle} label={t("council.strip.hands", { have: hands.employed, need, idle: hands.idle })}>
        <Of value={hands.employed} target={need} />
      </Cell>
      {crown === null ? null : (
        <Cell page="crown" sign={<CrownGlyph />} warn={slipping} label={t(slipping ? "council.strip.crown.slipping" : "council.strip.crown", { tied, all: knots })}>
          <Of value={tied} target={knots} />
        </Cell>
      )}
      {order === null ? null : (
        <Cell
          page="order" sign={<BasketGlyph />} warn={false} asked={waits}
          label={t(waits ? "council.strip.order.asked" : "council.strip.order", { sent: order.sent, taken: order.taken ?? order.asked, days: { key: "guide.span.days", count: order.daysLeft } })}
        >
          <span class={styles.order}>
            {waits ? <span class={styles.value}>{num(order.asked)}</span> : <Of value={order.sent} target={order.taken ?? 0} />}
            {order.daysLeft > ORDER_DAYS_SHOWN_FROM ? null : (
              <span class={styles.days}>
                <TimeLeftGlyph />
                {num(order.daysLeft)}
              </span>
            )}
          </span>
        </Cell>
      )}
    </section>
  );
}
