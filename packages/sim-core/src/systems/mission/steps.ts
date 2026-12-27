// The Council pays for deeds (decision D_council_pays_for_deeds; FR-ECON-01).
//
// THE RULE. A mission may list steps (`councilSteps` in its file): a condition and the rings
// it brings. "council.steps" looks at the steps not yet paid once a tick, after the walkers
// have moved and before the goals are counted, in the order of the list. In the first tick in
// which a step's condition holds the Council sends its rings: they are booked on the ledger
// line "ledger.steps" and reported as "councilStepPaid". Each step is paid once in a mission:
// `councilStepsPaid` keeps one bit per step and nothing clears a bit, so a town that falls back
// and climbs again is not paid twice, and what was paid is never asked back. The steps do
// not wait for one another: a town may reach the third before the second, and several that
// hold in one tick are paid in that tick, in the order of the list. Steps are paid while the
// mission is being played; like the yearly allowance they end with the victory (the step
// reached in the tick of the victory is still paid, because the goals are counted after it).
// A mission without steps has an empty list and this system does nothing; a sandbox city,
// whose purse refuses nothing, has none either.
//
// THE CONDITIONS are predicates over the state from one small fixed vocabulary (STEP_KINDS;
// no scripts, SIM-X4):
//   population      people living in houses, at least `target`;
//   watered         people living in houses that a water source reaches, at least `target`;
//   stock           units of a good (or of every food together) lying in stores, at least
//                   `target`. The compiler refuses an amount that the Council's own grain
//                   reaches, so that a gift never earns a payment;
//   fire_free_days  `target` days in a row on which no fire started while somebody lived in
//                   the town, and at least `subject` residents now. A fire sets the count
//                   (`fireFreeDays`) back to 0, and so does a day without a resident: an empty
//                   valley earns nothing by waiting;
//   housing_tier    people living in houses of the tier `subject` or a better one, at least `target`.
// All are counted afresh from the state but the days without a fire: they depend on what
// happened before, so their count is stored.
import type { ContentDb, MissionDef } from "@rc/content";
import { INT32_MAX } from "../../kernel/fixed";
import { SimLoadError } from "../../kernel/errors";
import type { SystemDef } from "../../kernel/scheduler";
import type { SimContext, SimState } from "../../kernel/state";
import { emptyCensus, takeCensus } from "../city/census";
import { LEDGER_STEPS, MISSION_PLAYING, bookIncome, residentsInTier, residentsOf, unitsInStores } from "./mission";

/** Step conditions, in the order their codes are stored. New ones are added at the end. */
export const STEP_KINDS = ["population", "watered", "stock", "fire_free_days", "housing_tier"] as const;
export type StepKind = (typeof STEP_KINDS)[number];
const STEP_POPULATION = 0;
const STEP_WATERED = 1;
const STEP_STOCK = 2;
const STEP_FIRE_FREE = 3;
const STEP_HOUSING_TIER = 4;
/** Numbers stored per step: kind, subject, target, rings. */
export const STEP_FIELDS = 4;
/** One bit per step is kept in a 32-bit scalar. */
export const MAX_STEPS = 30;

export function stepCount(state: SimState): number {
  return (state.councilSteps.length / STEP_FIELDS) | 0;
}

function isWhole(value: unknown, low: number): value is number {
  return typeof value === "number" && (value | 0) === value && value >= low;
}

/**
 * The steps of a mission as the state keeps them, checked. Empty when it names none or is not
 * held to a purse. Throws SimLoadError for values this content cannot hold.
 */
export function readCouncilSteps(content: ContentDb, mission: MissionDef): Int32Array {
  const spec = mission as MissionDef & { readonly startFunds?: unknown; readonly councilSteps?: unknown };
  const bad = (detail: string): never => { throw new SimLoadError("load.badShape", `mission councilSteps${detail}`); };
  const list = spec.councilSteps === undefined ? [] : spec.councilSteps;
  if (!Array.isArray(list) || list.length > MAX_STEPS) return bad("");
  const steps = new Int32Array(list.length * STEP_FIELDS);
  for (let i = 0; i < list.length; i++) {
    const at = `[${String(i)}]`;
    const step = (list as unknown[])[i] as { readonly kind?: unknown; readonly atLeast?: unknown; readonly good?: unknown; readonly days?: unknown; readonly residents?: unknown; readonly tier?: unknown; readonly rings?: unknown } | null;
    if (typeof step !== "object" || step === null) return bad(at);
    const kind = (STEP_KINDS as readonly unknown[]).indexOf(step.kind);
    let subject = 0;
    let target: unknown = step.atLeast;
    if (kind === STEP_STOCK) {
      if (!isWhole(step.good, -1) || step.good >= content.goods.length) return bad(`${at}.good`);
      subject = step.good + 1;
    } else if (kind === STEP_FIRE_FREE) {
      if (!isWhole(step.residents, 1)) return bad(`${at}.residents`);
      subject = step.residents;
      target = step.days;
    } else if (kind === STEP_HOUSING_TIER) {
      if (!isWhole(step.tier, 0) || step.tier >= content.housing.tiers.length) return bad(`${at}.tier`);
      subject = step.tier;
    }
    if (kind < 0 || !isWhole(target, 1) || !isWhole(step.rings, 1)) return bad(at);
    steps.set([kind, subject, target, step.rings], i * STEP_FIELDS);
  }
  return isWhole(spec.startFunds, -INT32_MAX - 1) ? steps : new Int32Array(0);
}

/**
 * Whether the tax hall may be placed now (`hallFrom` in the mission's file; decision D_hall_after_baskets): once the Council has paid for
 * the deed with its good, or once enough people live here. Either answer is read afresh and nothing is stored: a deed stays paid for good.
 */
export function hallOpen(state: SimState, content: ContentDb): boolean {
  const from = content.missions.find((mission) => mission.id === state.missionId)?.hallFrom;
  if (from === undefined || state.sandbox === 1 || residentsOf(state) >= from.residents) return true;
  const steps = state.councilSteps;
  for (let i = 0; i < stepCount(state); i++) {
    if (steps[i * STEP_FIELDS] === STEP_STOCK && steps[i * STEP_FIELDS + 1] === from.good + 1 && (state.councilStepsPaid & (1 << i)) !== 0) return true;
  }
  return false;
}

const census = emptyCensus();

/** What the town has now of what step `index` asks for. */
export function stepValue(ctx: SimContext, index: number): number {
  const steps = ctx.state.councilSteps;
  switch (steps[index * STEP_FIELDS]) {
    case STEP_POPULATION:
      return residentsOf(ctx.state);
    case STEP_WATERED: {
      const counted = takeCensus(ctx, census);
      return counted.residents - counted.dryResidents;
    }
    case STEP_STOCK:
      return unitsInStores(ctx, (steps[index * STEP_FIELDS + 1] as number) - 1);
    case STEP_HOUSING_TIER:
      return residentsInTier(ctx.state, steps[index * STEP_FIELDS + 1] as number);
    default:
      return ctx.state.fireFreeDays;
  }
}

function stepHolds(ctx: SimContext, index: number): boolean {
  const steps = ctx.state.councilSteps;
  const kind = steps[index * STEP_FIELDS];
  const target = steps[index * STEP_FIELDS + 2] as number;
  // Water is looked up house by house, so the people are counted first: most ticks end there.
  if (kind === STEP_WATERED && residentsOf(ctx.state) < target) return false;
  if (kind === STEP_FIRE_FREE && residentsOf(ctx.state) < (steps[index * STEP_FIELDS + 1] as number)) return false;
  return stepValue(ctx, index) >= target;
}

export function stepPaid(state: SimState, index: number): boolean {
  return (state.councilStepsPaid & (1 << index)) !== 0;
}

/** "council.steps": see the header. */
function councilSteps(ctx: SimContext): void {
  const state = ctx.state;
  if (state.tick % ctx.content.calendar.ticksPerDay === 0) state.fireFreeDays = residentsOf(state) > 0 ? state.fireFreeDays + 1 : 0;
  if (state.missionStatus !== MISSION_PLAYING) return;
  const steps = state.councilSteps;
  for (let i = 0; i < stepCount(state); i++) {
    if (stepPaid(state, i) || !stepHolds(ctx, i)) continue;
    const amount = steps[i * STEP_FIELDS + 3] as number;
    if (!bookIncome(state, LEDGER_STEPS, amount)) continue;
    state.councilStepsPaid |= 1 << i;
    const kind = steps[i * STEP_FIELDS] as number;
    const subject = steps[i * STEP_FIELDS + 1] as number;
    ctx.events.push({
      kind: "councilStepPaid", step: i, condition: STEP_KINDS[kind] as StepKind, good: kind === STEP_STOCK ? subject - 1 : -1,
      tier: kind === STEP_HOUSING_TIER ? subject : -1,
      target: steps[i * STEP_FIELDS + 2] as number, amount, funds: state.funds,
    });
  }
}

export const councilStepsSystem: SystemDef<SimContext> = { id: "council.steps", cadence: "tick", staggered: false, run: councilSteps };
