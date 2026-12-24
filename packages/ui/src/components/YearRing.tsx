// The Year Ring (PRD 9.2, FR-FLOD-07): a vector dial. The rim is the year in season arcs of
// unequal length with month ticks; inside, a filled shape is the river level through the
// year; a hand shows today; after the Reading a translucent band on the flood season's arc
// shows the forecast strength; two small marks show sowing and harvest. Every length comes
// from calendar data and the bridge sample. The dial holds no text: the date and the
// forecast word stand beside it.

import { daysPerYear } from "../calendarDate";
import * as store from "../store";
import { t } from "../text/runtime";
import styles from "./YearRing.module.css";
import { RING, arcPath, bandPath, levelPath, monthTicks, point, seasonArcs } from "./yearRingGeometry";

const MARK = 2.6;
const HALF_RIM = RING.rimWidth / 2;

/** Today's hand; drawn again once a day, without the rest of the dial. */
function Hand() {
  const days = daysPerYear(store.calendar.value);
  const day = store.dayOfYear.value;
  const tip = point(days > 0 ? day / days : 0, RING.hand);
  return (
    <g data-hand-day={day}>
      <line class={styles.handEdge} x1={0} y1={0} x2={tip.x} y2={tip.y} />
      <line class={styles.hand} x1={0} y1={0} x2={tip.x} y2={tip.y} />
      <circle class={styles.hub} r={2.6} />
    </g>
  );
}

export function YearRing() {
  const calendar = store.calendar.value;
  const river = store.river.value;
  const days = daysPerYear(calendar);
  const arcs = seasonArcs(calendar);
  const forecast = river.forecast;
  const forecastArc = forecast === null ? undefined : arcs[forecast.seasonIndex];
  const sowing = river.sowingDay === null || days === 0 ? null : point(river.sowingDay / days, RING.rim);
  const harvest = river.harvestDay === null || days === 0 ? null : point(river.harvestDay / days, RING.rim);
  return (
    <svg class={styles.ring} viewBox="-50 -50 100 100" role="img" aria-label={t("ui.ring.label")}>
      <circle class={styles.face} r={RING.rim + HALF_RIM} />
      <circle class={styles.lowWater} r={RING.levelLow} />
      <path class={styles.level} d={levelPath(river.levels, river.levelMax)} />
      {arcs.map((arc) => (
        <path key={arc.id} class={styles.arc} data-season={arc.id} d={arcPath(arc.start, arc.end, RING.rim, RING.gapDegrees)} />
      ))}
      {monthTicks(calendar).map((fraction) => {
        const inner = point(fraction, RING.rim - HALF_RIM);
        const outer = point(fraction, RING.rim + HALF_RIM);
        return <line key={fraction} class={styles.tick} x1={inner.x} y1={inner.y} x2={outer.x} y2={outer.y} />;
      })}
      {forecast !== null && forecastArc !== undefined ? (
        <path
          class={styles.band}
          data-forecast-step={forecast.step}
          d={bandPath(forecastArc.start, forecastArc.end, RING.bandOuter, RING.bandOuter - RING.bandStep * forecast.step, RING.gapDegrees)}
        />
      ) : null}
      {sowing === null ? null : (
        <circle class={styles.mark} data-mark="sowing" cx={sowing.x} cy={sowing.y} r={MARK}>
          <title>{t("ui.ring.mark.sowing")}</title>
        </circle>
      )}
      {harvest === null ? null : (
        <rect
          class={styles.mark}
          data-mark="harvest"
          x={-MARK}
          y={-MARK}
          width={MARK * 2}
          height={MARK * 2}
          transform={`translate(${harvest.x} ${harvest.y}) rotate(45)`}
        >
          <title>{t("ui.ring.mark.harvest")}</title>
        </rect>
      )}
      <Hand />
    </svg>
  );
}
