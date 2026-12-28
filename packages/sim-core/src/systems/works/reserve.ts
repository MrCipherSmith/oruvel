// The reserve of a granary (decision D_granary_reserve). The steward names how many units of food, whatever their kinds, a store
// keeps for a lean year; the buyers of stalls and courts, and the offerings, take only what lies above that. One order for the town
// opens every reserve at once: then the stores give all they hold. They close again by themselves, on the first day after a
// harvest cut since then on which every store holds its reserve. What the steward sends away in person (a feast, a request, a
// sale) is not held back. Which stores can keep a reserve is data (`storage.reserve`).
import type { OpenReservesCommand, SetReserveCommand } from "../../api/commands";
import { RUIN_RUBBLE } from "../../entities/buildings";
import { dateAtTickInto } from "../../kernel/calendar";
import type { CalendarDate } from "../../kernel/calendar";
import type { SimContext } from "../../kernel/state";
import type { Failure } from "../build/build";
import { fail } from "../build/build";
import { dayOfTick, kindOf } from "../city/rules";
import { cutSince } from "../mission/annals";
import { standing } from "./orders";
import { COL_RESERVE, rowOf, setRow } from "./works-state";

const date: CalendarDate = { yearIndex: 0, monthIndex: 0, seasonIndex: 0, dayIndex: 0, dayOfYear: 0, tickOfDay: 0 };

/** Units of food in a building. */
export function foodIn(ctx: SimContext, slot: number): number {
  const { stock } = ctx.state;
  let units = 0;
  for (let g = 0; g < stock.width; g++) if (ctx.content.goods[g]?.category === "food") units += stock.data[slot * stock.width + g] as number;
  return units;
}

/** Units of food a store gives to whoever asks: all of it without a reserve, or while the reserves are open. */
export function freeFood(ctx: SimContext, store: number): number {
  const { works } = ctx.state;
  const food = foodIn(ctx, store);
  const kept = works.reservesOpen === 0 ? rowOf(works, store, COL_RESERVE) : 0;
  return food > kept ? food - kept : 0;
}

/** Units of one good a store gives to whoever asks. */
export function forSale(ctx: SimContext, store: number, good: number): number {
  const { stock, works } = ctx.state;
  const held = stock.data[store * stock.width + good] as number;
  if (held === 0 || works.on === 0 || rowOf(works, store, COL_RESERVE) === 0 || ctx.content.goods[good]?.category !== "food") return held;
  const free = freeFood(ctx, store);
  return free < held ? free : held;
}

/** True for a store whose food is all held back now. */
export function holdsAllBack(ctx: SimContext, store: number): boolean {
  return rowOf(ctx.state.works, store, COL_RESERVE) > 0 && foodIn(ctx, store) > 0 && freeFood(ctx, store) === 0;
}

/** True when some kind of this town can keep a reserve. */
export function hasReserves(ctx: SimContext): boolean {
  return ctx.state.works.on === 1 && ctx.content.buildings.some((kind) => kind.storage?.reserve !== undefined);
}

export function setReserve(ctx: SimContext, cmd: SetReserveCommand): Failure | null {
  const slot = ctx.state.works.on === 0 ? -1 : standing(ctx, cmd.x, cmd.y);
  const storage = slot < 0 ? null : kindOf(ctx.content, ctx.state.buildings, slot).storage;
  if (storage?.reserve === undefined) return fail("reject.policy.noStore", cmd.x, cmd.y);
  if (cmd.units < 0 || cmd.units > storage.capacity) return fail("reject.policy.badLimit", cmd.x, cmd.y);
  setRow(ctx.state.works, slot, COL_RESERVE, cmd.units);
  return null;
}

export function openReserves(ctx: SimContext, cmd: OpenReservesCommand): Failure | null {
  if (!hasReserves(ctx)) return fail("reject.town.noRules", -1, -1);
  const { works } = ctx.state;
  if (!cmd.open) works.reservesOpen = 0;
  else if (works.reservesOpen === 0) works.reservesOpen = dayOfTick(ctx.content, ctx.state.tick) + 1;
  return null;
}

/** Residents whose larder holds less than a month of food. */
function shortOfFood(ctx: SimContext): { readonly people: number; readonly short: number } {
  const { buildings: b } = ctx.state;
  let [people, short] = [0, 0];
  for (let i = 0; i < b.highWater; i++) {
    const residents = b.alive[i] === 1 ? (b.residents[i] as number) : 0;
    if (residents === 0) continue;
    people += residents;
    if (foodIn(ctx, i) * ctx.content.housing.foodResidentsPerUnitMonth < residents) short += residents;
  }
  return { people, short };
}

/** Once a day: closes reserves that a harvest has filled again, and asks about held food when homes run short. */
export function reservesDay(ctx: SimContext): void {
  const { state, content } = ctx;
  const { buildings: b, works } = state;
  let [set, held, full, percent] = [0, 0, true, 100];
  for (let i = 0; i < b.highWater; i++) {
    if (b.alive[i] !== 1) continue;
    const kept = rowOf(works, i, COL_RESERVE);
    if (kept === 0 || b.ruin[i] === RUIN_RUBBLE) continue;
    const food = foodIn(ctx, i);
    set += kept;
    held += food < kept ? food : kept;
    full &&= food >= kept;
    const { reserve } = kindOf(content, b, i).storage ?? {};
    if (reserve !== undefined && reserve.askAtPercent < percent) percent = reserve.askAtPercent;
  }
  if (set === 0) return;
  if (works.reservesOpen !== 0) {
    const month = ((works.reservesOpen - 1) / content.calendar.daysPerMonth) | 0;
    if (!full || !cutSince(state, month)) return;
    works.reservesOpen = 0;
    ctx.events.push({ kind: "reservesClosed", units: set });
    return;
  }
  const { yearIndex } = dateAtTickInto(content.calendar, state.tick, date);
  if (held === 0 || works.toldHeld === yearIndex + 1) return;
  const { people, short } = shortOfFood(ctx);
  if (short === 0 || short * 100 < people * percent) return;
  works.toldHeld = yearIndex + 1;
  ctx.events.push({ kind: "reserveAsked", units: held, short });
}
