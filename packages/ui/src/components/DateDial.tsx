// A small still dial for one date: the Year Ring's rim (PRD 9.2) with a hand at the day of
// a save, so the time of year is seen at a glance beside the date in words. It is the same
// geometry as the Year Ring and comes from the same calendar data; it holds no text and is
// hidden from readers, because the date is written next to it.

import type { CalendarDef } from "@rc/content";

import { daysPerYear } from "../calendarDate";
import styles from "./DateDial.module.css";
import { arcPath, point, seasonArcs } from "./yearRingGeometry";

const RIM = 39;
const HAND = 30;
const GAP_DEGREES = 14;

interface Props {
  readonly calendar: CalendarDef;
  /** Day of the year, 0-based; null draws the rim without a hand. */
  readonly dayOfYear: number | null;
}

export function DateDial({ calendar, dayOfYear }: Props) {
  const days = daysPerYear(calendar);
  const tip = dayOfYear === null || days === 0 ? null : point(dayOfYear / days, HAND);
  return (
    <svg class={styles.dial} viewBox="-50 -50 100 100" aria-hidden="true" data-dial-day={dayOfYear ?? "none"}>
      <circle class={styles.face} r={50} />
      {seasonArcs(calendar).map((arc) => (
        <path key={arc.id} class={styles.arc} data-season={arc.id} d={arcPath(arc.start, arc.end, RIM, GAP_DEGREES)} />
      ))}
      {tip === null ? null : <line class={styles.hand} x1={0} y1={0} x2={tip.x} y2={tip.y} />}
      <circle class={styles.hub} r={7} />
    </svg>
  );
}
