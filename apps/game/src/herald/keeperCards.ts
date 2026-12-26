// What the Herald says of the Keepers (D_keepers_page; docs/planning/keepers.md, 5.3). Few cards: a card
// costs five seconds of the player's eyes, so most of this goes into the bell without one (`quiet`).
//   keeper.notice.<id>  a month before the day: the offering is counted, and how the two questions stand. Quiet;
//   keeper.loose.<id>   a cord would come loose as the town stands: a card when the notice finds it so, a quiet
//                       line when it turns so later. Open under "now" until it is mended or the day has come;
//   keeper.hands.<id>   the fields take the hands of its shrines in the months it looks at, or soon will. Quiet, open while it lasts;
//   keeper.day.<id>     the day itself, in the Herald's voice, with what was answered beside it. A card only for news:
//                       a gift that begins or ends, silence that begins or ends, and the first day of this Keeper.
// So a Keeper has two cards in a year at the most, and a town in its stride none. The Herald's sentence of the day has no
// number and is true in every case it is said in: it names no offering that was not brought, and no houses that were not visited.
// In a mission without Keepers there are none of these.

import { MOST_CORDS, type ContentDb } from "@rc/content";
import type { SimEvent, SimView } from "@rc/sim-core";

import { span } from "../guide/townFacts";
import { handsWarning, keepersHere, offeringState, outcomeOf, tendedHold, type KeeperHere } from "../refbook/keeperFacts";
import type { HeraldMessage, StandingState } from "./herald";

export interface KeeperCards {
  events(event: SimEvent): HeraldMessage[];
  /** What stands now and was not told yet. */
  look(): HeraldMessage[];
  standing(): StandingState[];
  /** The warning about the hands speaks for the shrines of this service: that they have none is then no news of its own. */
  speaksFor(service: number): boolean;
}

const WHY = (tended: boolean, offered: boolean): string => (tended && offered ? "both" : tended ? "tended" : offered ? "offered" : "none");

export function createKeeperCards(view: SimView, content: ContentDb): KeeperCards | null {
  const { keepers } = content;
  if (keepers === null) return null;
  const { fixedDaysBefore } = keepers.offering;
  /** Topics that were told and still stand. */
  const told = new Set<string>();

  const looseLine = (here: KeeperHere): Omit<HeraldMessage, "severity"> | null => {
    const { def, answer } = here;
    if (answer.next === null || answer.next.daysLeft > fixedDaysBefore || outcomeOf(here)?.kind !== "loosen") return null;
    // One thing to do: the visits need hands or a house more, the offering may only wait for its switch or a load.
    const { line } = offeringState(view, content, here);
    const hold = answer.offering.stored > 0 || !answer.offering.on ? line : (tendedHold(view, content, here) ?? line);
    return {
      topic: `keeper.loose.${def.id}`, textKey: "herald.keeper.loose", textParams: { keeper: { key: def.nameKey }, days: span("days", answer.next.daysLeft) },
      adviceKey: hold.key, ...(hold.params === undefined ? {} : { adviceParams: hold.params }), standing: 1,
    };
  };
  const handsLineOf = (here: KeeperHere): Omit<HeraldMessage, "severity"> | null => {
    const warning = handsWarning(view, content, here);
    return warning === null ? null : {
      topic: `keeper.hands.${here.def.id}`, textKey: `herald.keeper.hands.${warning.when}`, textParams: { keeper: { key: here.def.nameKey } },
      adviceKey: warning.line.key, ...(warning.line.params === undefined ? {} : { adviceParams: warning.line.params }), standing: 1,
    };
  };
  const lines = (): Omit<HeraldMessage, "severity">[] => keepersHere(view, content).flatMap((here) => [looseLine(here), handsLineOf(here)].filter((line) => line !== null));

  return {
    events(event) {
      if (event.kind === "reckoningNotice") {
        const here = keepersHere(view, content).find(({ answer }) => answer.keeper === event.keeper);
        if (here?.answer.next == null) return [];
        const loose = looseLine(here);
        if (loose !== null) {
          told.add(loose.topic);
          return [{ ...loose, severity: "notice" }];
        }
        const { tended, offered, daysLeft } = here.answer.next;
        return [{
          topic: `keeper.notice.${here.def.id}`, severity: "info", quiet: true, textKey: "herald.keeper.notice",
          textParams: { keeper: { key: here.def.nameKey }, days: span("days", daysLeft), good: { key: content.goods[here.def.offering]?.nameKey ?? "" }, amount: event.amount },
          adviceKey: `herald.keeper.notice.${WHY(tended, offered)}`,
        }];
      }
      if (event.kind !== "reckoningHeld") return [];
      const here = keepersHere(view, content).find(({ answer }) => answer.keeper === event.keeper);
      if (here === undefined) return [];
      const { before, after } = event;
      const gift = here.def.boons.some((boon) => before < boon.cords && after >= boon.cords) ? "began" : here.def.boons.some((boon) => before >= boon.cords && after < boon.cords) ? "ended" : null;
      const silence = before > 0 && after === 0 ? "silenced" : before === 0 && after > 0 ? "speaks" : null;
      const yes = [event.tended, event.offered, event.feasted].filter(Boolean).length;
      // Five cords and two yes: nothing more can be tied, and the year was as good as one can be.
      const said = silence ?? (after > before || (after === MOST_CORDS && yes >= 2) ? "tied" : after < before ? "loosened" : before === 0 ? "silent" : "held");
      const news = gift !== null || silence !== null || here.answer.asked === 1;
      return [{
        topic: `keeper.day.${here.def.id}`, severity: silence === "silenced" ? "notice" : "info", ...(news ? {} : { quiet: true }),
        // Two yes without an offering cannot happen before there are feasts (docs/planning/keepers.md, 5.2).
        textKey: `herald.keeper.${here.def.id}.${said}`, adviceKey: `herald.keeper.why.${WHY(event.tended, event.offered)}`,
        ...(gift === null ? {} : { noteKey: `herald.keeper.gift.${gift}` }),
      }];
    },
    look() {
      const now = lines();
      const topics = new Set(now.map((line) => line.topic));
      for (const topic of [...told]) if (!topics.has(topic)) told.delete(topic);
      const fresh = now.filter((line) => !told.has(line.topic));
      for (const line of fresh) told.add(line.topic);
      return fresh.map((line) => ({ ...line, severity: "notice", quiet: true }));
    },
    standing: () => lines().map(({ topic, textKey, textParams, adviceKey, adviceParams }) => ({ topic, count: 1, textKey, ...(adviceKey === undefined ? {} : { adviceKey }), ...(textParams === undefined ? {} : { textParams }), ...(adviceParams === undefined ? {} : { adviceParams }) })),
    speaksFor: (service) => keepersHere(view, content).some((here) => here.def.service === service && handsWarning(view, content, here) !== null),
  };
}
