// Who has the one place for news of a tall window, and what the bell there counts.
import { describe, expect, it } from "vitest";

import type { HeraldLine } from "./guidance";
import { isNew, newestNews, newsPlace, type NotedNews } from "./oneLine";

const line = (id: number, over: Partial<HeraldLine> = {}): HeraldLine => ({
  id, topic: `t${String(id)}`, severity: "warning", textKey: "herald.noRoad", manyKey: null, count: 1, adviceKey: null, hasPlace: false,
  year: 1, monthKey: "calendar.month.stalk", day: 1, news: id, ...over,
});
const info = (id: number, over: Partial<HeraldLine> = {}): HeraldLine => line(id, { severity: "info", ...over });
const place = (cards: readonly HeraldLine[], speaking = false, busy = false): string => {
  const now = newsPlace({ cards, speaking, busy });
  if (now.kind === "line") return `line ${String(now.line.id)} +${String(now.more)}`;
  return now.kind === "card" ? `card ${String(now.line.id)}` : now.kind;
};

describe("the one place for news", () => {
  it("is empty for news that is no warning", () => {
    expect(place([])).toBe("none");
    expect(place([info(1), line(2, { severity: "notice" })])).toBe("none");
  });

  it("lets a caravan that waits have the line when nothing warns, nobody speaks and the player is not building", () => {
    const guest = line(1, { severity: "notice", topic: "caravan.here" });
    expect(place([guest, info(2)])).toBe("line 1 +0");
    expect(place([line(2), guest])).toBe("line 2 +0");
    expect(place([guest], true)).toBe("voice");
    expect(place([guest], false, true)).toBe("none");
    // That a new caravan will come is told once in a town's life; the guest who is here comes before it.
    const road = line(2, { severity: "notice", topic: "caravan.road" });
    expect(place([road])).toBe("line 2 +0");
    expect(place([road, line(3, { severity: "notice", topic: "caravan.here" })])).toBe("line 3 +0");
  });

  it("shows the newest warning and counts the others; news that is none is not in the count", () => {
    expect(place([line(1), info(2), line(3)])).toBe("line 3 +1");
  });

  it("counts the warnings on its own card too, and news that is only logged is none", () => {
    expect(place([line(5, { others: [line(1), info(2)] }), line(3)])).toBe("line 3 +2");
    const nothing: NotedNews = { upTo: 0, lines: new Map() };
    expect(isNew(info(7, { quiet: true }), nothing)).toBe(false);
    expect(isNew(line(7, { quiet: true, unread: true }), nothing)).toBe(true);
  });

  it("gives the voice the place before a warning, and a danger before the voice", () => {
    expect(place([line(1)], true)).toBe("voice");
    expect(place([line(1, { pressing: true }), line(2)], true)).toBe("line 1 +1");
  });

  it("shows in full what the player opened, also past a danger that came before it", () => {
    expect(place([line(1), line(2, { asked: true })], true)).toBe("card 2");
    expect(place([line(1, { pressing: true }), line(2, { asked: true })])).toBe("card 2");
    expect(place([line(2, { asked: true }), line(3, { pressing: true })])).toBe("line 3 +1");
  });

  it("holds everything back while the player builds, except a danger", () => {
    expect(place([line(1), line(2, { asked: true })], true, true)).toBe("none");
    expect(place([line(1), line(2, { pressing: true }), line(3)], true, true)).toBe("line 2 +0");
    expect(place([line(1, { pressing: true }), line(2, { pressing: true })], false, true)).toBe("line 2 +1");
    expect(place([line(1, { pressing: true, asked: true })], false, true)).toBe("card 1");
  });
});

describe("what is news to the player", () => {
  const noted = (upTo: number, lines: readonly (readonly [number, number])[] = []): NotedNews => ({ upTo, lines: new Map(lines) });

  it("is what came or grew after the player took note", () => {
    expect(isNew(line(3), noted(2))).toBe(true);
    expect(isNew(line(2), noted(2))).toBe(false);
    expect(isNew(line(3), noted(2, [[3, 3]]))).toBe(false);
    // A repeat joined the line: it is news again.
    expect(isNew(line(3, { news: 8 }), noted(2, [[3, 3]]))).toBe(true);
  });

  it("is also a warning the shell says was not read, until the player has read it here", () => {
    expect(isNew(line(1, { unread: true }), noted(5))).toBe(true);
    expect(isNew(line(1, { unread: true }), noted(5, [[1, 1]]))).toBe(false);
  });

  it("the newest stamp of a log is the highest one, wherever it stands", () => {
    expect(newestNews([])).toBe(0);
    expect(newestNews([line(4), line(2, { news: 9 }), line(1)])).toBe(9);
  });
});
