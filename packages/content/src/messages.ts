// The Herald's messages by subject (data/messages.json; D_hints_and_topics): which subject a kind of
// message belongs to, how long a card stands, and how a subject is shown until the player
// says otherwise. For the interface only, so it is kept apart from ContentDb, like the overview's.

import raw from "../data/messages.json";
import { asArray, asBool, asEnum, asId, asInt, asObject, ContentError, rejectUnknownKeys, requireNote } from "./schema/validate";

/** How the messages of a subject come: as cards, or in the log alone (its warnings are still counted by the bell). */
export type MessageShows = "card" | "log";

export interface MessageSubject {
  readonly id: string;
  /** A town can be lost by it: it can be made quieter, never silent. */
  readonly danger: boolean;
  readonly shows: MessageShows;
  readonly topics: readonly string[];
}

export interface MessagesDef {
  /** How long a card stands; and one about what a town can be lost by within months. */
  readonly cardSeconds: number;
  readonly pressingSeconds: number;
  readonly waitSeconds: number;
  readonly returnSeconds: number;
  readonly subjects: readonly MessageSubject[];
  /** The subject of a topic: the longest entry that is the topic, or the front of it up to a "." or ":". */
  subjectOf(topic: string): MessageSubject;
}

const covers = (entry: string, topic: string): boolean => topic === entry || (topic.startsWith(entry) && (topic[entry.length] === "." || topic[entry.length] === ":"));

export function compileMessages(value: unknown): MessagesDef {
  const path = "messages";
  const doc = asObject(value, path);
  requireNote(doc, path);
  rejectUnknownKeys(doc, path, ["_note", "cardSeconds", "pressingSeconds", "waitSeconds", "returnSeconds", "rest", "subjects"]);
  const owner = new Map<string, string>();
  const subjects = asArray(doc["subjects"], `${path}.subjects`, 1).map((entry, i): MessageSubject => {
    const at = `${path}.subjects[${String(i)}]`;
    const line = asObject(entry, at);
    rejectUnknownKeys(line, at, ["id", "danger", "shows", "topics"]);
    const id = asId(line["id"], `${at}.id`);
    const danger = asBool(line["danger"], `${at}.danger`);
    const shows = asEnum(line["shows"], `${at}.shows`, ["card", "log"] as const);
    if (danger && shows !== "card") throw new ContentError(`${at}.shows`, "a danger comes as a card until the player says otherwise");
    const topics = asArray(line["topics"], `${at}.topics`, 1).map((topic, k) => {
      const name = topic;
      if (typeof name !== "string" || !/^[a-zA-Z]+([.:][a-zA-Z]+)*$/.test(name)) throw new ContentError(`${at}.topics[${String(k)}]`, "a topic: words joined by dots");
      const other = owner.get(name);
      if (other !== undefined) throw new ContentError(`${at}.topics[${String(k)}]`, `"${name}" is listed under "${other}" already`);
      owner.set(name, id);
      return name;
    });
    return { id, danger, shows, topics };
  });
  if (new Set(subjects.map((subject) => subject.id)).size !== subjects.length) throw new ContentError(`${path}.subjects`, "each subject once");
  const rest = subjects.find((subject) => subject.id === doc["rest"]);
  if (rest === undefined) throw new ContentError(`${path}.rest`, "must name a subject");
  const known = new Map<string, MessageSubject>();
  const find = (topic: string): MessageSubject => {
    let best = rest;
    let length = 0;
    for (const subject of subjects) {
      for (const entry of subject.topics) {
        if (entry.length <= length || !covers(entry, topic)) continue;
        best = subject;
        length = entry.length;
      }
    }
    return best;
  };
  const cardSeconds = asInt(doc["cardSeconds"], `${path}.cardSeconds`, 1, 60);
  return {
    cardSeconds,
    // What can lose the town never stands shorter than any other news.
    pressingSeconds: asInt(doc["pressingSeconds"], `${path}.pressingSeconds`, cardSeconds, 120),
    waitSeconds: asInt(doc["waitSeconds"], `${path}.waitSeconds`, 10, 3600),
    returnSeconds: asInt(doc["returnSeconds"], `${path}.returnSeconds`, 0, 3600),
    subjects,
    subjectOf(topic) {
      const found = known.get(topic) ?? find(topic);
      known.set(topic, found);
      return found;
    },
  };
}

/** Raw document of the shipped data; tests copy and alter it. */
export const rawMessages: unknown = raw;

let shipped: MessagesDef | null = null;
export function loadMessages(): MessagesDef {
  shipped ??= compileMessages(raw);
  return shipped;
}
