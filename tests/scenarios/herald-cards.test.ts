// How calm the Herald is over whole towns of both missions (M2-22; D_hints_and_topics; D_messages_into_the_bell).
// The numbers measured are beside the limits; the measuring is herald-town.ts.
import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { createHerald, type Herald } from "../../apps/game/src/herald/herald";
import { HERALD_TUNABLES } from "../../apps/game/src/herald/tunables";
import { loadMessages } from "../../packages/content/src/index";
import { loadWorld } from "../../tools/settler/src/world";
import { countCards } from "./herald-town";

const messages = loadMessages();
const subject = (id: string) => messages.subjects.find((found) => found.id === id);
const asShipped = (): Herald => createHerald({}, { subjectOf: (topic) => messages.subjectOf(topic).id, shows: (id) => subject(id)?.shows ?? "card" });

describe("cards in a played town", () => {
  // Measured over four years and six: 45 and 75 cards an hour at the plain speed, 109 and 152 at the fastest,
  // which is a card on the screen for 6 % and 10 %, 15 % and 21 % of the time (here three years of each, for time).
  it.each([["m01_first_furrow", 70, 170, 25], ["m02_clay_and_reed", 100, 220, 30]] as const)("%s: a card is seldom there, stands long enough to be read, and is never daily news", async (id, plain, fast, share) => {
    const rows = countCards(await loadWorld(id), 1, 3, [{ name: "plain", speed: 1, herald: asShipped() }, { name: "fast", speed: 4, herald: asShipped() }]);
    for (const row of rows) {
      expect(row.by["daily"]).toBeUndefined();
      expect(row.percentWithCard).toBeLessThan(share);
      // Only a card whose matter ended goes sooner than its seconds.
      expect(row.shortestMs).toBeGreaterThanOrEqual(HERALD_TUNABLES.overSeconds * 1000);
      // Few matters are open at once: "Now" is a list one can read.
      expect(row.mostOpen).toBeLessThanOrEqual(10);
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
