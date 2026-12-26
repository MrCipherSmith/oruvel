// What the view says of the Keepers (systems/keepers).
import type { SimContext } from "../kernel/state";
import { RUIN_RUBBLE } from "../entities/buildings";
import { kindOf } from "../systems/city/rules";
import { isEnough, keeperOf, tendedNow } from "../systems/keepers/tended";

/** Residents a Keeper's walkers have reached, all residents, and whether that is enough for "Tended". */
export interface TendedAnswer {
  readonly served: number;
  readonly all: number;
  readonly enough: boolean;
}

export interface KeeperAnswer {
  /** Index into `content.keepers.keepers`. */
  readonly keeper: number;
  /** Cords tied, 0 to MOST_CORDS; at 0 the Keeper is silent. */
  readonly bond: number;
  /** Shrines of this Keeper that stand, and those of them with at least one hand. */
  readonly shrines: number;
  readonly manned: number;
  /** The town at this moment. */
  readonly now: TendedAnswer;
  /** The months of the Keeper that have ended this year, added up; null before the first. */
  readonly soFar: TendedAnswer | null;
  /** The Keeper's last whole time; null before there was one. */
  readonly last: TendedAnswer | null;
}

export function keeperAnswers(ctx: SimContext): KeeperAnswer[] {
  const { state, content } = ctx;
  const b = state.buildings;
  const answer = (served: number, all: number): TendedAnswer => ({ served, all, enough: isEnough(ctx, served, all) });
  return state.keepers.map((row) => {
    const { service } = keeperOf(ctx, row);
    let shrines = 0;
    let manned = 0;
    for (let slot = 0; slot < b.highWater; slot++) {
      if (b.alive[slot] !== 1 || b.ruin[slot] === RUIN_RUBBLE || kindOf(content, b, slot).service !== service) continue;
      shrines++;
      if ((b.staff[slot] as number) > 0) manned++;
    }
    const now = tendedNow(ctx, row);
    return {
      keeper: row.keeper, bond: row.bond, shrines, manned, now: answer(now.served, now.all),
      soFar: row.all === 0 ? null : answer(row.served, row.all), last: row.allLast === 0 ? null : answer(row.servedLast, row.allLast),
    };
  });
}
