// How calm the Herald is over whole towns of both missions (M2-22; D_hints_and_topics). The numbers
// of before the subjects, one card for a topic, are beside the limits; the measuring is herald-town.ts.
import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { createHerald, type Herald } from "../../apps/game/src/herald/herald";
import { loadMessages } from "../../packages/content/src/index";
import { loadWorld } from "../../tools/settler/src/world";
import { countCards } from "./herald-town";

const messages = loadMessages();
const subject = (id: string) => messages.subjects.find((found) => found.id === id);
const asShipped = (): Herald => createHerald({}, { subjectOf: (topic) => messages.subjectOf(topic).id, shows: (id) => subject(id)?.shows ?? "card", danger: (id) => subject(id)?.danger === true });

describe("cards in a played town", () => {
  // Before: 117 cards an hour in mission 1 and 219 in mission 2 at the plain speed, 421 and 726 at the fastest;
  // now 31 and 58, 101 and 183 over the same towns (four years and six; here three of each, for time).
  it.each([["m01_first_furrow", 60, 160], ["m02_clay_and_reed", 90, 260]] as const)("%s: few cards an hour, never more than the screen's share, and none for daily news", async (id, plain, fast) => {
    const rows = countCards(await loadWorld(id), 1, 3, [{ name: "plain", speed: 1, herald: asShipped() }, { name: "fast", speed: 4, herald: asShipped() }]);
    for (const row of rows) {
      expect(row.mostOpen).toBeLessThanOrEqual(messages.mostCards);
      expect(row.most).toBeLessThanOrEqual(messages.mostCards + messages.mostChips);
      expect(row.by["daily"]).toBeUndefined();
      // Calm, and not dumb: a town of three years has something to say about its food.
      expect(row.by["food"]).toBeGreaterThan(0);
    }
    expect(rows[0]?.openedPerHour).toBeLessThan(plain);
    expect(rows[1]?.openedPerHour).toBeLessThan(fast);
  }, 120_000);
});

describe("the subjects of the cards", () => {
  it("are given for every topic the shell posts: a new kind of card needs a line in messages.json", () => {
    const topics = new Set<string>();
    for (const folder of ["herald", "guide"]) {
      const place = new URL(`../../apps/game/src/${folder}/`, import.meta.url);
      for (const file of readdirSync(place)) {
        if (!file.endsWith(".ts") || file.endsWith(".test.ts")) continue;
        for (const [, topic] of readFileSync(new URL(file, place), "utf8").matchAll(/\btopic: ["`]([a-zA-Z][a-zA-Z.:]*)/g)) if (topic !== undefined) topics.add(topic.replace(/[.:]$/, ""));
      }
    }
    expect(topics.size).toBeGreaterThan(40);
    const listed = messages.subjects.flatMap((found) => found.topics);
    expect([...topics].filter((topic) => !listed.some((entry) => topic === entry || topic.startsWith(`${entry}.`) || topic.startsWith(`${entry}:`)))).toEqual([]);
  });
});
