// What the Herald says of trade with partner towns, of what a neighbour asks for and of the valley's share (D_trade_pages).
// Few cards: caravans come many times a year, and a visit that went well is a line in the bell.
//   route.opened          a route was opened. A card, with what to do next while no good has a rule;
//   route.traded          a visit sold or bought something. Quiet;
//   route.light           a visit moved nothing. Quiet, once until some visit trades again;
//   route.missed.<why>    a visit was lost: no building, no hands, no way. A card, once for each cause until a visit trades;
//   route.closing         one kind of route will rest for some months;
//   route.price           a partner will pay or ask another price from some month on. A card when it is foretold, a line in the bell on the day;
//   route.food            the rules to sell would leave the town short of food before the harvest. Stands under "now" until they do not;
//   request.foretold      a season ahead of the turn of the mission;
//   request.asked         a request waits for an answer; request.last: its last days run, with units still to send. Both stand
//                         under "now" until they are over;
//   request.kept, request.broken, request.late: how it ended;
//   share.sent            what of the year's tax went to the valley. Quiet.
// In a mission without any of these rules there are none of them.

import type { ContentDb, TextKey } from "@rc/content";
import type { SimEvent, SimView } from "@rc/sim-core";
import type { TextParam } from "@rc/ui";

import { span } from "../guide/townFacts";
import { placeKey } from "../loop/townValley";
import type { HeraldMessage, StandingState } from "./herald";

export interface ValleyCards {
  events(event: SimEvent): HeraldMessage[];
  look(): HeraldMessage[];
  standing(): StandingState[];
}

const rings = (count: number): TextParam => ({ key: "ui.status.rings", count });

export function createValleyCards(view: SimView, content: ContentDb, lastDays: number): ValleyCards | null {
  if (view.mission.trade() === null && view.mission.word() === null && view.mission.share() === null) return null;
  /** Topics that were told and must not be told again yet. */
  const told = new Set<string>();
  const once = (topic: string): boolean => {
    if (told.has(topic)) return false;
    told.add(topic);
    return true;
  };
  const place = (id: string): TextParam => ({ key: placeKey(id) });
  const good = (index: number): TextParam => ({ key: content.goods[index]?.nameKey ?? "" });
  const month = (index: number | undefined): TextParam => ({ key: content.calendar.months[index ?? -1]?.nameKey ?? "book.val.none" });
  const sum = (lines: readonly { readonly rings: number }[]): number => lines.reduce((all, line) => all + line.rings, 0);

  interface Row { topic: string; count: number; textKey: TextKey; textParams: Record<string, TextParam>; adviceKey: TextKey; adviceParams: Record<string, TextParam> }
  const foodForSale = (): Row[] => {
    const units = view.mission.trade()?.foodShort ?? 0;
    return units === 0 ? [] : [{ topic: "route.food", count: 1, textKey: "herald.route.food", textParams: { units }, adviceKey: "herald.route.food.advice", adviceParams: {} }];
  };
  const requests = (): Row[] => {
    const row = view.mission.request();
    if (row === null) return [];
    const who = { place: place(row.from), good: good(row.good) };
    if (!row.taken) return [{ topic: "request.asked", count: 1, textKey: "herald.request.asked", textParams: { ...who, units: row.units }, adviceKey: "herald.request.asked.advice", adviceParams: { days: span("days", row.daysToAnswer) } }];
    if (row.daysLeft > lastDays) return [];
    return [{
      topic: "request.last", count: 1, textKey: "herald.request.last", textParams: { ...who, days: span("days", row.daysLeft), units: row.units - row.sent },
      adviceKey: row.ready > 0 ? "herald.request.last.ready" : "herald.request.last.empty", adviceParams: { ready: row.ready },
    }];
  };

  const standing = (): Row[] => [...requests(), ...foodForSale()];

  return {
    events(event) {
      switch (event.kind) {
        case "routeOpened": {
          const rules = view.mission.trade()?.policies.some((row) => row.policy !== "none") === true;
          return [{ topic: "route.opened", severity: "notice", textKey: `herald.route.opened.${event.route}`, textParams: { place: place(event.partner) }, ...(rules ? {} : { adviceKey: "herald.route.opened.advice" }) }];
        }
        case "routeTraded": {
          const [sold, bought] = [sum(event.sold), sum(event.bought)];
          const who = { place: place(event.partner) };
          for (const topic of [...told]) if (topic.startsWith("route.missed") || (topic === "route.light" && sold + bought > 0)) told.delete(topic);
          if (sold + bought === 0) return once("route.light") ? [{ topic: "route.light", severity: "info", quiet: true, textKey: "herald.route.light", textParams: who, adviceKey: "herald.route.light.advice" }] : [];
          return [{
            topic: "route.traded", severity: "info", quiet: true, textKey: `herald.route.traded.${bought === 0 ? "sold" : sold === 0 ? "bought" : "both"}`,
            textParams: { ...who, sold: rings(sold), bought: rings(bought) },
          }];
        }
        case "routeMissed": {
          const topic = `route.missed.${event.reason}`;
          return once(topic) ? [{ topic, severity: "notice", textKey: "herald.route.missed", textParams: { place: place(event.partner) }, adviceKey: `herald.route.missed.${event.reason}` }] : [];
        }
        case "routesClosing":
          return [{ topic: "route.closing", severity: "notice", textKey: `herald.route.closing.${event.route}`, textParams: { first: month(event.months[0]), last: month(event.months[event.months.length - 1]) }, adviceKey: "herald.route.closing.advice" }];
        case "priceForetold":
          return [{
            topic: "route.price", severity: "notice", textKey: `herald.route.price.${event.side}.${event.price > event.from ? "up" : "down"}`,
            textParams: { place: place(event.partner), good: good(event.good), month: month(event.month), from: rings(event.from), rings: rings(event.price) }, adviceKey: `herald.route.price.why.${event.why}`,
          }];
        case "priceChanged":
          return [{ topic: "route.price", severity: "info", quiet: true, textKey: "herald.route.price.now", textParams: { place: place(event.partner), good: good(event.good), rings: rings(event.price) } }];
        case "requestForetold":
          return [{ topic: "request.foretold", severity: "notice", textKey: "herald.request.foretold", textParams: { place: place(event.from) }, adviceKey: "herald.request.foretold.advice", adviceParams: { good: good(event.good) } }];
        case "requestAnswered":
          return event.late ? [{ topic: "request.late", severity: "info", textKey: "herald.request.late", textParams: { place: place(event.from) } }] : [];
        case "requestKept":
          return [{ topic: "request.kept", severity: "notice", textKey: "herald.request.kept", textParams: { place: place(event.from), rings: rings(event.amount) }, adviceKey: "herald.request.kept.word", adviceParams: { kept: event.kept } }];
        case "requestBroken":
          return [{ topic: "request.broken", severity: "notice", textKey: "herald.request.broken", textParams: { place: place(event.from), sent: event.sent, units: event.units }, adviceKey: "herald.request.broken.advice" }];
        case "valleyShare":
          return [{ topic: "share.sent", severity: "info", quiet: true, textKey: event.paid < event.due ? "herald.share.part" : "herald.share.sent", textParams: { rings: rings(event.paid), due: rings(event.due) } }];
        default:
          return [];
      }
    },
    look() {
      const now = standing();
      const topics = new Set(now.map((row) => row.topic));
      for (const topic of [...told]) if ((topic.startsWith("request.") || topic === "route.food") && !topics.has(topic)) told.delete(topic);
      return now.filter((row) => once(row.topic)).map(({ count, ...row }) => ({ ...row, severity: "notice", standing: count }));
    },
    standing,
  };
}
