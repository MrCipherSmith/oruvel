// What the view tells of the care for a town: fire, wear, health and discontent on one page
// (PRD FR-RISK-01, 04, 06, 07, 09; decision D_m2_risks). Read-only: no rule reads anything here.
//
// The counts of a year are read from the annals and the running month, so they are the same after a
// load. A town from a save older than a count has 0 for the months before.
import { givesService } from "@rc/content";
import { RUIN_RUBBLE } from "../entities/buildings";
import { NO_ENTITY, idOfSlot } from "../entities/stores";
import { monthsPerYear, ticksPerMonth } from "../kernel/calendar";
import type { SimContext, SimState } from "../kernel/state";
import { isWorking, kindOf } from "../systems/city/rules";
import { ANNAL_FIELDS, ANNAL_WIDTH, annalRows } from "../systems/mission/annals";
import type { AnnalField } from "../systems/mission/annals";
import { serviceAllowed } from "../systems/mission/mission";
import { canCatchFire, fireRise } from "../systems/risk/fire";
import { countHomes, emptyHealth, healthOf, inCare, sickLimit, sicknessOn } from "../systems/risk/health";
import { wearOn, wearRise } from "../systems/risk/wear";

export const CARE_KINDS = ["fire", "wear", "health"] as const;
export type CareKind = (typeof CARE_KINDS)[number];

/** How far one kind of care reaches. */
export interface CoverAnswer {
  readonly care: CareKind;
  /** Index into ContentDb.services: the service of the walkers who give it. */
  readonly service: number;
  /** Buildings that send such a walker out and work now. */
  readonly posts: number;
  /** Buildings that need the care (health: homes that are lived in), and those of them nobody has passed in the time one visit lasts. */
  readonly all: number;
  readonly missed: number;
  /** Buildings over the warning mark (health: sick homes). */
  readonly marked: number;
  /** Id of the building that needs it most, or -1 when none was missed. */
  readonly worst: number;
}

/** What a calendar year brought. */
export interface CareYear {
  readonly fires: number;
  /** Buildings lost to fire and to wear. */
  readonly burnt: number;
  readonly collapses: number;
  readonly fellSick: number;
  /** People who left through fire and collapse, through sickness and through discontent. */
  readonly leftHomeless: number;
  readonly leftSick: number;
  readonly leftDiscontent: number;
}

export interface HealthAnswer {
  /** True once houses may fall sick at all: the town has stood, and a healer's hut may be built. */
  readonly on: boolean;
  /** The score, 0..100, and its parts, which sum to it. How much each can be is ContentDb.townRisk.health. */
  readonly total: number;
  readonly healer: number;
  readonly water: number;
  readonly food: number;
  readonly room: number;
  /** Month ends in a row with a score that was too low, and those left until houses may fall sick (0 when they may, or when nothing is counted). */
  readonly lowMonths: number;
  readonly monthsUntilSick: number;
  /** Homes that are lived in, those that are sick, and the most that may be sick at once. */
  readonly homes: number;
  readonly sick: number;
  readonly sickLimit: number;
}

/** The care for the town; null in content without these rules (mission 1). */
export interface CareAnswer {
  /** False where no mender's yard may be built: nothing wears there. */
  readonly wearOn: boolean;
  readonly health: HealthAnswer;
  /** Months in a row that began with a mood that was too low, and those left until families leave (0 when they do, or when nothing is counted). */
  readonly discontentMonths: number;
  readonly monthsUntilLeaving: number;
  /** One line for each kind of care the town can have. */
  readonly cover: readonly CoverAnswer[];
  readonly thisYear: CareYear;
  readonly lastYear: CareYear;
}

/** Sums the months of a calendar year; the running month is in it when it belongs to that year. */
function yearOf(state: SimState, year: number, length: number, running: number): CareYear {
  const sum = (...fields: AnnalField[]): number => {
    let total = 0;
    for (const name of fields) {
      const field = ANNAL_FIELDS.indexOf(name);
      for (let r = annalRows(state) - 1; r >= 0; r--) {
        const month = state.annals[r * ANNAL_WIDTH] as number;
        if (month < year * length) break;
        if (month < (year + 1) * length) total += state.annals[r * ANNAL_WIDTH + field] as number;
      }
      if (((running / length) | 0) === year) total += state.annalNow[field] as number;
    }
    return total;
  };
  return {
    fires: sum("fires"), burnt: sum("burntHouses", "burntStores", "burntOthers"), collapses: sum("collapses"), fellSick: sum("fellSick"),
    leftHomeless: sum("leftFire", "leftCollapse"), leftSick: sum("leftSick"), leftDiscontent: sum("leftDiscontent"),
  };
}

function coverOf(ctx: SimContext, care: CareKind, service: number): CoverAnswer {
  const { state, content } = ctx;
  const b = state.buildings;
  // Months one visit lasts, rounded up: what rose in more months than that has had no visit in the time.
  const days = content.services[service]?.durationDays ?? 0;
  const months = ((days + content.calendar.daysPerMonth - 1) / content.calendar.daysPerMonth) | 0;
  let posts = 0;
  let all = 0;
  let missed = 0;
  let marked = 0;
  let worst = -1;
  let worstNeed = 0;
  for (let i = 0; i < b.highWater; i++) {
    if (b.alive[i] !== 1 || b.ruin[i] === RUIN_RUBBLE) continue;
    const kind = kindOf(content, b, i);
    if (givesService(kind, service) && isWorking(ctx, i)) posts++;
    let need = 0;
    let isMarked = false;
    let isMissed = false;
    if (care === "health") {
      if (kind.role !== "house" || b.residents[i] === 0) continue;
      isMarked = b.sickDays[i] !== 0;
      isMissed = !inCare(ctx, i);
      need = (isMarked ? 1000 : 0) + (b.residents[i] as number);
    } else {
      const rise = care === "fire" ? (canCatchFire(content, b, i) ? fireRise(ctx, kind) : 0) : wearRise(ctx, i);
      if (rise === 0) continue;
      need = (care === "fire" ? b.fireRisk[i] : b.wear[i]) as number;
      isMarked = need >= content.risk.markerAt;
      isMissed = need > rise * months;
    }
    all++;
    if (isMarked) marked++;
    if (!isMissed) continue;
    missed++;
    if (need > worstNeed) {
      worstNeed = need;
      worst = i;
    }
  }
  return { care, service, posts, all, missed, marked, worst: worst < 0 ? NO_ENTITY : idOfSlot(b, worst) };
}

const homes = { homes: 0, sick: 0 };

export function careAnswer(ctx: SimContext): CareAnswer | null {
  const { state, content } = ctx;
  const rules = content.townRisk;
  if (rules === null || content.town === null) return null;
  const length = monthsPerYear(content.calendar);
  const running = (state.tick / ticksPerMonth(content.calendar)) | 0;
  const year = (running / length) | 0;
  const wears = wearOn(ctx);
  countHomes(ctx, homes);
  const left = (counted: number, from: number): number => (counted === 0 || counted >= from ? 0 : from - counted);
  const cover = [coverOf(ctx, "fire", content.risk.fireService)];
  if (wears) cover.push(coverOf(ctx, "wear", rules.wear.service));
  if (serviceAllowed(ctx, content.town.healService)) cover.push(coverOf(ctx, "health", content.town.healService));
  return {
    wearOn: wears,
    health: {
      on: sicknessOn(ctx), ...healthOf(ctx, emptyHealth()),
      lowMonths: state.lowHealthMonths, monthsUntilSick: left(state.lowHealthMonths, rules.health.noticeMonths),
      homes: homes.homes, sick: homes.sick, sickLimit: sickLimit(ctx, homes.homes),
    },
    discontentMonths: state.discontentMonths, monthsUntilLeaving: left(state.discontentMonths, rules.discontent.noticeMonths),
    cover,
    thisYear: yearOf(state, year, length, running), lastYear: yearOf(state, year - 1, length, running),
  };
}
