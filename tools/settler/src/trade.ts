// How the settler deals with a caravan that visits its town (decisions D_visiting_caravan, D_naveth_caravan;
// `pnpm balance --trade`). Absent from a plan: the caravan comes and goes unheard.
//   off     says no to it: as without the field, but the town is governed on after the victory;
//   spare   sells down to the reserve and buys nothing;
//   treats  sells down to the reserve, buys a jar for everybody and one donkey a visit where the purse keeps enough;
//   all     sells the last grain its caravan can pay for, and buys as "treats" does.
// Of a caravan that brings bread (mission 2):
//   need    buys what the town lacks until the harvest, as far as the settler's reserve of rings allows;
//   button  buys what the shop's "All" chooses, down to the last ring of the purse;
//   load    buys all they carry, needed or not: the mistake the shop must not lead to.
// Of one that buys household ware as well (D_naveth_buys_wares), and grain (D_fair_caravan_prices), beside what "need" does:
//   wares   sells what the shop's "All" chooses: what neither the homes nor the order taken on want, and grain the town will not eat;
//   grain   the same of household ware, and then every sack of grain their purse still pays for, needed or not;
//   strip   sells everything their purse pays for, wanted or not;
//   guest   as "wares", and buys a jar for everybody and one donkey a deal where the purse keeps enough (D_imrel_in_mission_2).
// The last two buy no bread of a caravan they sell their grain to: they would sell the same sacks round and round.
// The numbers are those of the shop window: the same pure function answers both.
import { quoteDeal } from "@rc/sim-core";
import type { Command, SimEvent, SimView, VisitorOffer } from "@rc/sim-core";

export const TRADE_POLICIES = ["off", "spare", "treats", "all", "need", "button", "load", "wares", "grain", "strip", "guest"] as const;
export type TradePolicy = (typeof TRADE_POLICIES)[number];

/** One caravan's visit as the run saw it. */
export interface VisitResult {
  readonly year: number;
  readonly monthIndex: number;
  /** Walker kind that led it, by its place in the content. */
  readonly caller: number;
  readonly arrivedDay: number;
  readonly purse: number;
  readonly units: number;
  readonly sold: number;
  readonly bought: number;
  readonly jars: number;
  readonly animals: number;
  /** Units of bread bought, and handed over as a gift. */
  readonly bread: number;
  readonly gift: number;
  readonly afterVictory: boolean;
}

/** The deal of today, or null. `keep` is what the purse holds back for lots and wells. */
export function dealOfToday(content: { readonly goods: readonly { readonly id: string }[] }, view: SimView, policy: TradePolicy, keep: number): Command | null {
  const offer: VisitorOffer | null = policy === "off" ? null : (view.mission.visitors()?.offer ?? null);
  if (offer === null) return null;
  if (policy === "need" || policy === "button" || policy === "load") return breadOfToday(offer, policy, keep);
  if (policy === "guest") return waresOfToday(content, offer, "wares") ?? comfortsOfToday(offer, keep) ?? breadOfToday(offer, "need", keep);
  if (policy === "wares" || policy === "grain" || policy === "strip") {
    return waresOfToday(content, offer, policy) ?? (policy !== "wares" && offer.sells.some((row) => row.food) ? null : breadOfToday(offer, "need", keep));
  }
  const jars = offer.buys.map((row) => (row.ware === "treat" ? row.room : 0));
  const animal = offer.buys.map((row) => (row.ware === "pack_animal" ? Math.min(1, row.room) : 0));
  const none = offer.buys.map(() => 0);
  const both = jars.map((units, i) => units + (animal[i] ?? 0));
  for (const buy of policy === "spare" ? [none] : [both, jars, animal, none]) {
    // One good after the other: what the first brings leaves less of their purse for the next.
    const sell = offer.sells.map(() => 0);
    offer.sells.forEach((_, i) => {
      const row = quoteDeal(offer, sell, buy).sells[i];
      sell[i] = Math.max(0, (policy === "all" ? row?.most : row?.all) ?? 0);
    });
    const quote = quoteDeal(offer, sell, buy);
    if (quote.problem !== null || (quote.bought > 0 && quote.oursAfter < keep)) continue;
    return {
      kind: "tradeWithVisitors",
      sell: offer.sells.flatMap((row, i) => ((sell[i] ?? 0) > 0 ? [{ good: content.goods[row.good]?.id ?? "", units: sell[i] ?? 0 }] : [])),
      buy: offer.buys.flatMap((row, i) => ((buy[i] ?? 0) > 0 ? [{ ware: row.ware, units: buy[i] ?? 0 }] : [])),
    };
  }
  return null;
}

/** Bread bought by one of the three policies for it, or null. */
function breadOfToday(offer: VisitorOffer, policy: "need" | "button" | "load", keep: number): Command | null {
  const { buys } = quoteDeal(offer, [], []);
  const row = offer.buys.findIndex((ware) => ware.ware === "good");
  const [ware, quote] = [offer.buys[row], buys[row]];
  if (ware === undefined || quote === undefined) return null;
  const units = policy === "load" ? quote.most : policy === "button" ? quote.all : Math.min(quote.all, Math.trunc(Math.max(0, offer.ours - keep) / ware.price));
  return units <= 0 ? null : { kind: "tradeWithVisitors", sell: [], buy: [{ ware: "good", units }] };
}

/** Jars for everybody, else one donkey, where the purse keeps what it holds back; or null. */
function comfortsOfToday(offer: VisitorOffer, keep: number): Command | null {
  for (const ware of ["treat", "pack_animal"] as const) {
    const row = offer.buys.find((entry) => entry.ware === ware);
    const units = row === undefined ? 0 : ware === "treat" ? row.room : Math.min(1, row.room);
    if (row !== undefined && units > 0 && offer.ours - units * row.price >= keep) return { kind: "tradeWithVisitors", sell: [], buy: [{ ware, units }] };
  }
  return null;
}

/** What one of the three policies for it sells, or null. The dearer one first, as a person would. */
function waresOfToday(content: { readonly goods: readonly { readonly id: string }[] }, offer: VisitorOffer, policy: "wares" | "grain" | "strip"): Command | null {
  const sell = offer.sells.map(() => 0);
  for (const { i } of offer.sells.map(({ price }, i) => ({ i, price })).sort((a, b) => b.price - a.price || a.i - b.i)) {
    const row = quoteDeal(offer, sell, []).sells[i];
    sell[i] = Math.max(0, (policy === "strip" || (policy === "grain" && offer.sells[i]?.food === true) ? row?.most : row?.all) ?? 0);
  }
  if (quoteDeal(offer, sell, []).problem !== null) return null;
  return { kind: "tradeWithVisitors", sell: offer.sells.flatMap((row, i) => ((sell[i] ?? 0) > 0 ? [{ good: content.goods[row.good]?.id ?? "", units: sell[i] ?? 0 }] : [])), buy: [] };
}

/** Listens to the events of a run and keeps a row for every visit. The view is asked for anew: a run may go on from a save. */
export function visitBook(viewOf: () => SimView, dayOf: (tick: number) => number): { readonly rows: readonly VisitResult[]; hear(event: SimEvent, tick: number): void } {
  const rows: { -readonly [K in keyof VisitResult]: VisitResult[K] }[] = [];
  return {
    rows,
    hear(event, tick) {
      if (event.kind === "visitorsArrived") {
        const view = viewOf();
        const { yearIndex, monthIndex } = view.date();
        rows.push({ year: yearIndex + 1, monthIndex, caller: view.mission.caller(), arrivedDay: dayOf(tick), purse: event.purse, units: 0, sold: 0, bought: 0, jars: 0, animals: 0, bread: 0, gift: event.gift, afterVictory: view.mission.wonTick >= 0 });
      } else if (event.kind === "visitorsTraded") {
        const last = rows.at(-1);
        if (last === undefined) return;
        last.units += event.units;
        last.sold += event.sold;
        last.bought += event.bought;
        last.jars += event.jars;
        last.animals += event.animals;
        last.bread += event.stored;
      }
    },
  };
}

/** What the caravans of all runs came to: how many, what was traded, and the most a year brought. */
export function tradeLines(reports: readonly { readonly visits: readonly VisitResult[] }[]): string[] {
  const visits = reports.flatMap((report) => report.visits);
  const sum = (pick: (visit: VisitResult) => number): number => visits.reduce((all, visit) => all + pick(visit), 0);
  const years = reports.flatMap((report) => {
    const byYear = new Map<number, { sold: number; net: number }>();
    for (const visit of report.visits) {
      const row = byYear.get(visit.year) ?? { sold: 0, net: 0 };
      byYear.set(visit.year, { sold: row.sold + visit.sold, net: row.net + visit.sold - visit.bought });
    }
    return [...byYear.values()];
  });
  const most = (list: readonly number[]): number => list.reduce((a, b) => Math.max(a, b), 0);
  return [
    `${String(visits.length)} visits, ${String(visits.filter((visit) => visit.sold + visit.bought > 0).length)} with a deal; sold ${String(sum((v) => v.units))} for ${String(sum((v) => v.sold))} rings; bought for ${String(sum((v) => v.bought))}: ${String(sum((v) => v.jars))} jars, ${String(sum((v) => v.animals))} donkeys, ${String(sum((v) => v.bread))} of bread; ${String(sum((v) => v.gift))} given`,
    `the most a year brought: ${String(most(years.map((year) => year.sold)))} rings from sales, ${String(most(years.map((year) => year.net)))} after what was bought`,
  ];
}
