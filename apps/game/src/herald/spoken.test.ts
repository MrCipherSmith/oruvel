// What the voice says is not told by a card at the same time (D_messages_into_the_bell).
import { loadMessages, loadVoice } from "@rc/content";
import { describe, expect, it } from "vitest";

import { spokenMoments, spokenTopics } from "./spoken";

describe("what a message shares with the voice", () => {
  const { lines } = loadVoice();
  const messages = loadMessages();

  it("is asked of moments that the voice has, and of topics that are listed", () => {
    const moments = new Set(lines.map((line) => line.moment));
    expect(spokenMoments.filter((moment) => !moments.has(moment))).toEqual([]);
    const listed = messages.subjects.flatMap((subject) => subject.topics);
    const topics = lines.flatMap((line) => spokenTopics(line.id));
    expect(topics.length).toBeGreaterThan(10);
    expect(topics.filter((topic) => !listed.some((entry) => topic === entry || topic.startsWith(`${entry}.`)))).toEqual([]);
  });

  it("is nothing for a line that tells of no message", () => {
    expect(spokenTopics("nobody.says.this")).toEqual([]);
  });
});
