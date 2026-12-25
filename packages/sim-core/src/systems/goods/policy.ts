// What the steward tells a store to do with a good (PRD FR-STOR-02): take it, take no more of it,
// keep at most so many units, or send all of it elsewhere. The rule is one number per building
// and good (kernel/state.ts, `policy`); what it means is written where it is read:
//
//   - how much a store may still take: `roomFor` (systems/city/rules.ts). It is asked before a
//     load is sent there and again when the load arrives, so a store never holds more of a good
//     than its limit, however many carters were on the way. Room is kept for the loads the
//     store's own carters have on the road, because a load without a taker comes back;
//   - what lies there against the rule: `surplusOf`. The store's own carters take it to other
//     stores (cartage.ts), all of it from a store that is to be emptied, what is over the limit
//     from one whose limit was lowered. Without another store it stays: nothing is thrown away.
//     A store without carters (the granary) can therefore not be told to empty itself;
//   - a trading court knows "take" and "refuse": its buyer fetches no good it is to refuse, and
//     its vendors carry none (systems/walkers/walkers.ts). What it holds of it stays there.
//
// A new building takes everything its kind takes. Setting a rule costs nothing.
import type { SetGoodPolicyCommand } from "../../api/commands";
import { NO_ENTITY, resolveId } from "../../entities/stores";
import { RUIN_RUBBLE } from "../../entities/buildings";
import type { SimContext } from "../../kernel/state";
import type { Failure } from "../build/build";
import { fail } from "../build/build";
import { POLICY_EMPTY, POLICY_LIMIT, POLICY_REFUSE, POLICY_TAKE, acceptsCategory, kindOf } from "../city/rules";

export function setGoodPolicy(ctx: SimContext, cmd: SetGoodPolicyCommand): Failure | null {
  const { state, content } = ctx;
  if (content.town === null) return fail("reject.town.noRules", -1, -1);
  const { grid, buildings } = state;
  if (cmd.x < 0 || cmd.y < 0 || cmd.x >= grid.width || cmd.y >= grid.height) return fail("reject.place.outOfBounds", cmd.x, cmd.y);
  const id = grid.layers.occupant[cmd.y * grid.width + cmd.x] as number;
  const slot = id === NO_ENTITY ? -1 : resolveId(buildings, id);
  if (slot < 0 || buildings.ruin[slot] === RUIN_RUBBLE) return fail("reject.policy.noStore", cmd.x, cmd.y);
  const { storage, vendor } = kindOf(content, buildings, slot);
  const kept = storage !== null ? storage.accepts : vendor !== null ? vendor.sells : null;
  if (kept === null) return fail("reject.policy.noStore", cmd.x, cmd.y);
  let good = -1;
  for (let g = 0; g < content.goods.length; g++) if (content.goods[g]?.id === cmd.good) good = g;
  if (good < 0 || !acceptsCategory(kept, content.goods[good]?.category)) return fail("reject.policy.notKept", cmd.x, cmd.y);
  let policy = POLICY_TAKE;
  if (cmd.policy === "refuse") policy = POLICY_REFUSE;
  else if (cmd.policy !== "take") {
    if (storage === null) return fail("reject.policy.noStore", cmd.x, cmd.y);
    if (cmd.policy === "empty") {
      if (storage.carters === 0) return fail("reject.policy.noCarters", cmd.x, cmd.y);
      policy = POLICY_EMPTY;
    } else {
      if (cmd.limit < 0 || cmd.limit > storage.capacity) return fail("reject.policy.badLimit", cmd.x, cmd.y);
      policy = POLICY_LIMIT + cmd.limit;
    }
  }
  state.policy.data[slot * state.policy.width + good] = policy;
  return null;
}
