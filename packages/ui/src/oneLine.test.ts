// Who has the one place for news of a tall window.
import { describe, expect, it } from "vitest";
import { textCatalogues } from "@rc/content";

import type { HeraldLine } from "./guidance";
import { newsPlace, SHORT_KEYS } from "./oneLine";

const line = (over: Partial<HeraldLine> = {}): HeraldLine => ({
  id: 1, topic: "noRoad", severity: "warning", textKey: "herald.noRoad", manyKey: null, count: 1, adviceKey: null, hasPlace: false,
  year: 1, monthKey: "calendar.month.stalk", day: 1, news: 1, ...over,
});
const place = (card: HeraldLine | null, now: { readonly speaking?: boolean; readonly busy?: boolean; readonly opened?: boolean } = {}): string =>
  newsPlace({ card, speaking: false, busy: false, opened: false, ...now }).kind;

describe("the one place for news", () => {
  it("is empty for news that is no warning, and has a line for a warning or for somebody who waits", () => {
    expect([place(null), place(line({ severity: "info" })), place(line({ severity: "notice" }))]).toEqual(["none", "none", "none"]);
    expect(place(line())).toBe("line");
    for (const topic of ["caravan.here", "caravan.road", "caravan.buys", "guests.here"]) expect(place(line({ severity: "notice", topic }))).toBe("line");
  });

  it("gives the voice its turn before a warning, and nothing but a danger while the player builds", () => {
    expect([place(line(), { speaking: true }), place(line(), { busy: true }), place(line(), { busy: true, opened: true })]).toEqual(["voice", "none", "none"]);
    const fire = line({ pressing: true });
    expect([place(fire, { speaking: true }), place(fire, { busy: true }), place(fire, { busy: true, opened: true })]).toEqual(["line", "line", "card"]);
  });

  it("shows the card in full when its line was pressed, also past the voice", () => {
    expect([place(line(), { opened: true }), place(line(), { opened: true, speaking: true })]).toEqual(["card", "card"]);
  });

  it("the short words of a trouble that lasts are there in both languages", () => {
    for (const catalogue of Object.values(textCatalogues)) for (const [text, short] of Object.entries(SHORT_KEYS)) expect([catalogue[text], catalogue[short]].every(Boolean), text).toBe(true);
  });
});
