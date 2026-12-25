// Browser check only (`pnpm shot --mission2`): shows the interface what the rules of mission 2
// do not say yet. The game is handed a read-only view of the real town in which the empty
// answers are filled: what workshops hold and why they stand, the knots of the crown, Naveth's
// order and the announced families (docs/planning/m2-build-plan.md, line 4). The town itself is
// never touched. An answer that the rules do give is left as it is, except where a scene asks
// for another one. No page of the shipped game imports this file; it goes when lines 2 and 3
// of the build plan are done.

import type { ContentDb, MissionSpec } from "@rc/content";
import type { FamilyWaveAnswer, GoalAnswer, KnotAnswer, LabourAnswer, ProducerAnswer, ProducerIdle, SimView, StrandAnswer, TreasuryAnswer, WareOrderAnswer } from "@rc/sim-core";
import type { OrderShare, UiBridge } from "@rc/ui";

import { halfOf, type KnotWish, type OrderWish } from "./loop/townSample";

/** How a knot is made to stand: tied or loose, whether its condition holds, the months counted, and the months in a row that passed. */
export interface StagedKnot {
  readonly tied: boolean;
  readonly holds: boolean;
  readonly months?: number;
  readonly held?: number;
}

/** What is shown in place of what the town says. A part that is left out is not staged. */
export interface TownScene {
  /** Why the workshops of a kind stand, by the kind's id; those not named are at work. */
  readonly idle?: Readonly<Record<string, ProducerIdle>>;
  /** Units of a good in each store that takes it, by the good's id. */
  readonly stored?: Readonly<Record<string, number>>;
  readonly knots?: Readonly<Record<string, StagedKnot>>;
  /** An order of so many units with so many days left. */
  readonly order?: { readonly asked: number; readonly taken: number | null; readonly sent: number; readonly days: number };
  readonly wave?: { readonly families: number; readonly days: number };
  readonly treasury?: Partial<TreasuryAnswer>;
  readonly labour?: Partial<LabourAnswer>;
}

export interface StagedTown {
  readonly view: SimView;
  scene(next: TownScene): void;
  /** The answers to the order, which the rules do not take yet: they change the scene alone. */
  readonly answers: Required<Pick<UiBridge, "answerOrder" | "sendOrder">>;
}

/** How far a workshop that is at work is shown to be, and how full it is. */
const PROGRESS = 60;
const FILLED = 0.5;

export function createStagedTown(real: SimView, content: ContentDb, mission: MissionSpec): StagedTown {
  let now: TownScene = {};
  /** The day on which the order and the families of a scene were first shown: their days run from there. */
  let since = { order: 0, wave: 0 };
  const today = (): number => Math.floor(real.tick / content.calendar.ticksPerDay);
  const kindAt = (slot: number): ContentDb["buildings"][number] | undefined => content.buildings[real.buildings.kind[slot] ?? -1];

  const producer = (slot: number): ProducerAnswer | null => {
    const kind = kindAt(slot);
    const said = real.buildings.producer(slot);
    const recipe = kind?.producer?.recipes[0];
    if (kind?.producer == null || recipe === undefined || (said !== null && now.idle?.[kind.id] === undefined)) return said;
    const idle = now.idle?.[kind.id] ?? (real.buildings.efficiency(slot) === 0 ? "noWorkers" : null);
    const room = (units: number): number => units * 4;
    return {
      recipe: 0, progressPercent: idle === null ? PROGRESS : 0, idle,
      inputs: recipe.inputs.map(({ good, units }) => ({ good, units: idle === "noInput" ? 0 : Math.round(room(units) * FILLED), room: room(units) })),
      output: { good: recipe.output.good, units: idle === "outputFull" ? room(recipe.output.units) : recipe.output.units, room: room(recipe.output.units) },
    };
  };
  /** Units of a good that a scene puts into a store, or null. */
  const staged = (slot: number, good: number): number | null => {
    const units = now.stored?.[content.goods[good]?.id ?? ""];
    const accepts = kindAt(slot)?.storage?.accepts;
    return units === undefined || accepts?.includes(content.goods[good]?.category ?? "food") !== true ? null : units;
  };
  const buildings = Object.create(real.buildings, {
    producer: { value: producer },
    stock: { value: (slot: number, good: number) => staged(slot, good) ?? real.buildings.stock(slot, good) },
    stockTotal: { value: (slot: number) => content.goods.reduce((sum, _, good) => sum + (staged(slot, good) ?? real.buildings.stock(slot, good)), 0) },
  }) as SimView["buildings"];

  const strands = (): StrandAnswer[] => {
    const defs = content.strands;
    if (defs === null || now.knots === undefined) return [...real.mission.strands()];
    return defs.strands.map((_, strand): StrandAnswer => {
      const knots = mission.knots.filter((knot) => defs.knots[knot]?.strand === strand).map((knot): KnotAnswer & KnotWish => {
        const { tied, holds, months = 0, held } = now.knots?.[defs.knots[knot]?.id ?? ""] ?? { tied: false, holds: false };
        return { knot, tied, holds, monthsTowardsTied: tied ? 0 : months, monthsTowardsLoose: tied ? months : 0, ...(held === undefined ? {} : { monthsHeld: held }) };
      });
      return { strand, tied: knots.filter((knot) => knot.tied).length, knots };
    });
  };
  const order = (): (WareOrderAnswer & OrderWish) | null => {
    const asked = now.order;
    return asked === undefined ? real.mission.order() : { asked: asked.asked, sent: asked.sent, taken: asked.taken, lastDay: since.order + asked.days - 1 };
  };
  const wave = (): FamilyWaveAnswer | null => (now.wave === undefined ? real.mission.wave() : { families: now.wave.families, day: since.wave + now.wave.days });

  // The core does not count the mission's goal about the crown yet: it is added at the end, where the mission has it.
  const goals = (): GoalAnswer[] => [
    ...real.goals(),
    ...mission.goals.flatMap((goal): GoalAnswer[] => {
      if (goal.kind !== "strand" || real.goals().some((known) => (known.kind as string) === "strand")) return [];
      const current = strands().find((answer) => answer.strand === goal.strand)?.tied ?? 0;
      return [{ kind: "strand" as GoalAnswer["kind"], good: -1, tier: -1, strand: goal.strand, current, target: goal.atLeast, met: current >= goal.atLeast }];
    }),
  ];

  const view = Object.create(real, {
    goals: { value: goals },
    buildings: { value: buildings },
    mission: { value: Object.create(real.mission, { strands: { value: strands }, order: { value: order }, wave: { value: wave } }) as SimView["mission"] },
    treasury: {
      value: () => {
        const said = real.treasury();
        return said === null ? null : { ...said, ...now.treasury };
      },
    },
    labour: { value: () => ({ ...real.labour(), ...now.labour }) },
  }) as SimView;

  const inYards = (): number => {
    let units = 0;
    for (let slot = 0; slot < real.buildings.slots; slot++) if (real.buildings.alive[slot] === 1) for (const good of mission.wareOrder?.goods ?? []) units += staged(slot, good) ?? 0;
    return units;
  };
  return {
    view,
    scene(next) {
      since = { order: next.order?.days === now.order?.days ? since.order : today(), wave: next.wave?.days === now.wave?.days ? since.wave : today() };
      now = next;
    },
    answers: {
      answerOrder(share: OrderShare) {
        if (now.order !== undefined) now = { ...now, order: { ...now.order, taken: share === "all" ? now.order.asked : share === "half" ? halfOf(now.order.asked) : 0 } };
      },
      sendOrder() {
        const { order: open } = now;
        if (open !== undefined) now = { ...now, order: { ...open, sent: Math.min(open.taken ?? 0, open.sent + inYards()) } };
      },
    },
  };
}
