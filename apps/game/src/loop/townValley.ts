// What the pages of trade and of requests show, and the line of the valley's share in the purse (D_trade_pages), read
// from the core's answers. Null in a mission without partner towns, without neighbours who ask, and without a share:
// the sheet then has neither page nor line.

import type { ContentDb, MissionSpec, RouteKind, TextKey, TradeSheetDef, ValleyMapDef } from "@rc/content";
import type { SimView, TradeAnswer, TradeGoodAnswer, TradePolicyAnswer, TradeRouteAnswer } from "@rc/sim-core";
import type { PartnerGoodSample, PartnerSample, ReasonLine, RequestsSample, TradeGoodSample, TradeRule, TradeSample, ValleyMapSample } from "@rc/ui";

import type { GoodPicture } from "./cityReadings";

/** A town of the valley by its plain id: a partner, or a neighbour who asks. */
export const placeKey = (id: string): TextKey => `place.${id}.name`;

/** The id on the map of a town the map does not know. */
const HERE = "here";
const daysOf = (count: number) => ({ key: "guide.span.days", count });
const ringsOf = (count: number) => ({ key: "ui.status.rings", count });

/** What the Valley Map is drawn from (D_valley_map): the places, and the finished towns as the campaign noted them. */
export interface ValleyPlaces {
  readonly map: ValleyMapDef;
  readonly towns: readonly { readonly mission: { readonly id: string; readonly townKey: TextKey }; readonly note: { readonly year: number; readonly residents: number | null; readonly kept?: number } }[];
}

export interface ValleyReaderOptions {
  readonly view: SimView;
  readonly content: ContentDb;
  readonly mission: MissionSpec | null;
  readonly picture: GoodPicture;
  readonly tuning: TradeSheetDef;
  readonly places: ValleyPlaces | null;
}

export interface ValleyReader {
  trade(): TradeSample | null;
  requests(): RequestsSample | null;
  share(): ReasonLine | null;
  /** The towns of the valley this mission has to do with; null without partner towns. */
  map(): ValleyMapSample | null;
}

export function createValleyReader({ view, content, mission, picture, tuning, places }: ValleyReaderOptions): ValleyReader {
  const nameOf = (good: number): TextKey => content.goods[good]?.nameKey ?? "";
  const pictureOf = (good: number): string | null => picture(content.goods[good]?.id ?? "");
  /** The building of this mission that receives a kind of route. */
  const postKind = (kind: RouteKind) => mission?.allowedBuildings.map((index) => content.buildings[index]).find((one) => one?.storage?.trades === kind);

  const goodOf = ({ good, price, next, quota, nextQuota, used }: TradeGoodAnswer): PartnerGoodSample =>
    ({ good: content.goods[good]?.id ?? "", nameKey: nameOf(good), picture: pictureOf(good), price,
      next: next === null ? null : { price: next.price, month: content.calendar.months[next.month]?.nameKey ?? "" }, left: Math.max(0, quota - used), quota, ...(nextQuota === null ? {} : { nextQuota }) });

  const stateOf = (route: TradeRouteAnswer): ReasonLine => {
    if (!route.open) return { key: "council.trade.state.closed", params: { rings: ringsOf(route.cost) } };
    if (route.here) return { key: `council.trade.state.here.${route.kind}`, params: { days: daysOf(route.daysLeft) } };
    if (route.coming) return { key: `council.trade.state.coming.${route.kind}` };
    return route.nextInDays < 0 ? { key: "council.trade.state.rests" } : { key: "council.trade.state.next", params: { days: daysOf(route.nextInDays) } };
  };

  const partnerOf = (route: TradeRouteAnswer): PartnerSample => {
    const post = postKind(route.kind);
    const building = { key: post?.nameKey ?? "" };
    const hold = ((): ReasonLine | null => {
      if (route.post === "none") return { key: route.open ? "council.trade.hold.gone" : "council.trade.hold.none", params: { building } };
      if (route.open) return route.post === "idle" ? { key: "council.trade.hold.idle", params: { building }, showMe: { page: "hands" } } : null;
      if (route.refused === "reject.funds.short") return { key: "council.trade.hold.funds", params: { rings: ringsOf(route.cost), missing: ringsOf(route.cost - view.funds) } };
      return route.refused === null ? null : { key: route.refused };
    })();
    return {
      id: route.partner, nameKey: placeKey(route.partner), kind: route.kind, open: route.open, cost: route.cost, state: stateOf(route), here: route.here,
      months: route.months.map((month) => content.calendar.months[month]?.nameKey ?? ""), load: route.load, sells: route.sells.map(goodOf), buys: route.buys.map(goodOf),
      hold, build: route.post === "none" && post !== undefined ? { choice: { kind: "building", id: post.id }, nameKey: post.nameKey } : null,
    };
  };

  /** What the rule of a good does as the town stands. The first thing in its way is named, and nothing after it. */
  const nowOf = (row: TradePolicyAnswer, routes: TradeAnswer["routes"]): ReasonLine | null => {
    if (row.policy === "none") return null;
    const side = row.policy === "export" ? "buys" : "sells";
    const rows = routes.filter((route) => route.open).flatMap((route) => route[side].filter((one) => one.good === row.good));
    if (rows.length === 0) return { key: "council.trade.now.closed" };
    if (rows.every((one) => one.used >= one.quota)) return { key: `council.trade.now.quota.${row.policy}` };
    if (row.policy === "export") return row.spare > 0 ? { key: "council.trade.now.spare", params: { units: row.spare } } : { key: "council.trade.now.keeps" };
    return row.wanted > 0 ? { key: "council.trade.now.wanted", params: { units: row.wanted } } : { key: "council.trade.now.enough" };
  };

  const ruleOf = (row: TradePolicyAnswer, routes: TradeAnswer["routes"]): TradeGoodSample => {
    const { step, first } = tuning;
    const choices: TradeRule[] = ["none", ...(row.canImport ? ["import" as const] : []), ...(row.canExport ? ["export" as const] : [])];
    return {
      good: content.goods[row.good]?.id ?? "", nameKey: nameOf(row.good), picture: pictureOf(row.good), stored: row.stored, promised: row.promised, choices, rule: row.policy, units: row.units,
      // To sell starts at what lies there now, so that the first press sells nothing: only what is made after it goes. Never at
      // none: before the harvest the stores are empty, and the whole harvest would go.
      first: { import: first, export: Math.max(first, Math.ceil(row.stored / step) * step) }, now: nowOf(row, routes),
    };
  };

  return {
    trade() {
      const answer = view.mission.trade();
      if (answer === null) return null;
      const { routes, policies } = answer;
      const sum = (side: "buys" | "sells"): number => routes.reduce((all, route) => all + route[side].reduce((part, row) => part + row.rings, 0), 0);
      const open = routes.some((route) => route.open);
      const buying = policies.some((row) => row.policy === "import" && row.wanted > 0);
      const faults: ReasonLine[] = [];
      if (open && policies.every((row) => row.policy === "none")) faults.push({ key: "council.trade.fault.noRules" });
      if (open && buying && view.funds < 0) faults.push({ key: "council.trade.fault.debt" });
      else if (open && buying && view.funds < view.city().lowFundsBelow) faults.push({ key: "council.trade.fault.low" });
      if (answer.foodShort > 0) faults.push({ key: "council.trade.fault.food", params: { units: answer.foodShort } });
      const next = routes.find((route) => route.here) ?? routes.find((route) => route.open) ?? routes.find((route) => route.refused === null);
      return {
        partners: routes.map(partnerOf), next: next?.partner ?? null, goods: policies.map((row) => ruleOf(row, routes)),
        sold: sum("buys"), bought: sum("sells"), faults,
        gift: answer.dearer === null ? null : { key: "council.trade.boon.prices", params: { percent: answer.dearer.percent, keeper: { key: content.keepers?.keepers[answer.dearer.keeper]?.nameKey ?? "" } } }, step: tuning.step,
      };
    },
    requests() {
      const word = view.mission.word();
      if (word === null) return null;
      const row = view.mission.request();
      const refused = row?.taken === true ? view.mission.canSendRequest() : null;
      return {
        open: row === null ? null : {
          fromKey: placeKey(row.from), goodKey: nameOf(row.good), picture: pictureOf(row.good), units: row.units, sent: row.sent, stored: row.stored, ready: row.ready, rings: row.rings,
          taken: row.taken, daysToAnswer: row.daysToAnswer, daysLeft: row.daysLeft, blocked: refused === null ? null : { key: refused },
        },
        kept: word.kept, broken: word.broken, withheld: word.rescueWithheld,
      };
    },
    share() {
      const share = view.mission.share();
      return share === null ? null : { key: "council.treasury.share", params: { percent: share.percent, rings: ringsOf(share.due) } };
    },
    map() {
      const routes = view.mission.trade()?.routes;
      if (places === null || mission === null || routes === undefined) return null;
      const { map, towns } = places;
      const asks = view.mission.request()?.from ?? null;
      const known = map.places.flatMap(({ id, mission: own, at }) => {
        const here = own === mission.id;
        const partner = routes.some((route) => route.partner === id);
        // The town that is being governed now has no knot yet, or an old one from an earlier game.
        const won = here ? undefined : towns.find((town) => town.mission.id === own);
        if (!here && !partner && won === undefined && asks !== id) return [];
        return [{ id, nameKey: won?.mission.townKey ?? (here ? mission.townKey : placeKey(id)), at, here, partner, asks: asks === id, won: won?.note ?? null }];
      });
      const home = known.some((place) => place.here) ? [] : [{ id: HERE, nameKey: mission.townKey, at: map.elsewhere, here: true, partner: false, asks: false, won: null }];
      return { river: map.river, places: [...known, ...home] };
    },
  };
}
