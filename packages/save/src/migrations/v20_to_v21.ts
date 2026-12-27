// Save version 20 -> 21 (SAV-M3). docs/state-field-checklist.md, "Field inventory", names the
// value each new field gets in an old save.
//
// WHAT VERSION 21 ADDED (decision D_valley_share_and_requests): a section `systems.valley`: the numbers of the valley's share, of the
// requests and of the Kept Word by their names, and the requests of the mission; two lines of the ledger. No mission of version 20 had
// a share or a request, so every town gets a section in which there is nothing, and goes on as it was. And a section
// `systems.trade` for the trade routes (decision D_trade_routes), which no mission of version 20 had either.
// The lines of the ledger are matched by name on load, so an old save needs none added.
//
// NEVER EDIT once released.
import type { SaveMigration } from "./registry";

const FROM = 20;
/** The numbers of a town and of a request, in the words of version 21. */
const NAMES = [
  "sharePercent", "sharesPaid", "fromYear", "askDays", "answerDays", "noticeMonth", "yearAsked", "toldPlusOne",
  "stage", "rowPlusOne", "sent", "sinceDay", "answerBy", "lastDay", "kept", "broken", "declined", "toldYear",
];
const ROW_NAMES = ["units", "months", "rings", "residents", "turnYear", "asked", "turnRouteDays"];
const ROUTE_NAMES = ["cost", "load", "stayDays", "open", "openedDay", "here", "lastDay", "traded", "visits", "lastTradeDay", "dueDay", "callerPlusOne", "arrived", "waiting"];
const CHANGE_NAMES = ["year", "month", "price", "noticeMonths", "told", "done"];
const TRADE_GOOD_NAMES = ["price", "quota", "used", "usedLast", "rings", "ringsLast"];

export const v20ToV21: SaveMigration = {
  from: FROM,
  migrate(given) {
    if (given["saveVersion"] !== FROM) throw new Error(`not a version ${String(FROM)} document`);
    const systems = given["systems"];
    if (typeof systems !== "object" || systems === null || Array.isArray(systems) || ArrayBuffer.isView(systems)) throw new Error("no section systems");
    return {
      ...given,
      systems: {
        ...systems,
        valley: { names: [...NAMES], numbers: new Int32Array(NAMES.length), rowNames: [...ROW_NAMES], rows: [] },
        trade: { names: [...ROUTE_NAMES], goodNames: [...TRADE_GOOD_NAMES], routes: [], closures: [], changeNames: [...CHANGE_NAMES], changes: [], policies: [] },
      },
    };
  },
};
