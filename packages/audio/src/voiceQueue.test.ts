// The order of spoken lines: one at a time, a short and forgetful queue, words that stay as
// long as they should, and what closing, muting and a file that does not come do. Time is
// handed in; the output is a stand-in that plays nothing.
import { describe, expect, it } from "vitest";

import { createVoiceQueue, type VoiceOutput, type VoiceQueue, type VoiceRequest, type VoiceSound, type VoiceSoundState } from "./voiceQueue";

const TUNABLES = { queueLimit: 2, staleMs: 20_000, gapMs: 700, fadeOutMs: 250, loadTimeoutMs: 8000, afterMs: 1200 };

interface FakeSound extends VoiceSound {
  state: VoiceSoundState;
  readonly url: string;
  stoppedWith: number | null;
}

interface FakeOutput extends VoiceOutput {
  unlocked: boolean;
  readonly sounds: FakeSound[];
}

function fakeOutput(unlocked = true): FakeOutput {
  const sounds: FakeSound[] = [];
  return {
    unlocked,
    sounds,
    play(url) {
      const sound: FakeSound = {
        state: "loading",
        url,
        stoppedWith: null,
        stop(fadeMs) {
          sound.stoppedWith = fadeMs;
          sound.state = "ended";
        },
      };
      sounds.push(sound);
      return sound;
    },
  };
}

function setUp(options: { unlocked?: boolean; audible?: boolean } = {}): { queue: VoiceQueue; output: FakeOutput; dropped: string[]; voice: { audible: boolean } } {
  const output = fakeOutput(options.unlocked ?? true);
  const dropped: string[] = [];
  const voice = { audible: options.audible ?? true };
  const queue = createVoiceQueue({ output, tunables: TUNABLES, audible: () => voice.audible, onDrop: (id, reason) => dropped.push(`${id}:${reason}`) });
  return { queue, output, dropped, voice };
}

const news = (id: string, url: string | null = `voice/${id}.m4a`): VoiceRequest => ({ id, rank: "news", place: "strip", url, readMs: 5000 });
const warning = (id: string): VoiceRequest => ({ id, rank: "warning", place: "strip", url: `voice/${id}.m4a`, readMs: 5000 });
const letter = (id = "letter", url: string | null = "voice/letter.m4a"): VoiceRequest => ({ id, rank: "letter", place: "letter", url, readMs: 9000 });

describe("the voice queue: one line at a time", () => {
  it("speaks a line at once and shows its words until the sound has ended and a little longer", () => {
    const { queue, output } = setUp();
    queue.say(news("a"), 0);
    expect(output.sounds.map((sound) => sound.url)).toEqual(["voice/a.m4a"]);
    expect(queue.now()).toEqual({ id: "a", place: "strip", sound: "spoken" });
    const sound = output.sounds[0];
    if (sound === undefined) throw new Error("no sound");
    sound.state = "playing";
    expect(queue.advance(6000)).toBe(false);
    sound.state = "ended";
    expect(queue.advance(7000)).toBe(true);
    expect(queue.now()).toEqual({ id: "a", place: "strip", sound: "silent" });
    queue.advance(7000 + TUNABLES.afterMs - 1);
    expect(queue.now()?.id).toBe("a");
    expect(queue.advance(7000 + TUNABLES.afterMs)).toBe(true);
    expect(queue.now()).toBeNull();
  });

  it("makes a second line wait, and leaves a breath between the two", () => {
    const { queue, output } = setUp();
    queue.say(news("a"), 0);
    queue.say(news("b"), 100);
    expect(output.sounds).toHaveLength(1);
    expect(queue.waiting()).toEqual(["b"]);
    const first = output.sounds[0];
    if (first === undefined) throw new Error("no sound");
    first.state = "ended";
    queue.advance(5000);
    queue.advance(5000 + TUNABLES.afterMs); // the words of "a" go
    expect(queue.now()).toBeNull();
    queue.advance(5000 + TUNABLES.afterMs + TUNABLES.gapMs - 1);
    expect(output.sounds).toHaveLength(1);
    queue.advance(5000 + TUNABLES.afterMs + TUNABLES.gapMs);
    expect(output.sounds.map((sound) => sound.url)).toEqual(["voice/a.m4a", "voice/b.m4a"]);
    expect(queue.now()?.id).toBe("b");
  });

  it("does not take a line twice", () => {
    const { queue, dropped } = setUp();
    queue.say(news("a"), 0);
    queue.say(news("a"), 10);
    queue.say(news("b"), 20);
    queue.say(news("b"), 30);
    expect(queue.waiting()).toEqual(["b"]);
    expect(dropped).toEqual(["a:repeat", "b:repeat"]);
  });
});

describe("the voice queue: a short, forgetful queue", () => {
  it("keeps two waiting lines and drops the rest, news before warnings", () => {
    const { queue, dropped } = setUp();
    queue.say(news("now"), 0);
    queue.say(news("b"), 10);
    queue.say(news("c"), 20);
    queue.say(news("d"), 30);
    expect(queue.waiting()).toEqual(["b", "c"]);
    expect(dropped).toEqual(["d:full"]);
    queue.say(warning("fire"), 40);
    expect(queue.waiting()).toEqual(["fire", "b"]);
    expect(dropped).toEqual(["d:full", "c:full"]);
    queue.say(letter(), 50);
    expect(queue.waiting()).toEqual(["letter", "fire"]);
  });

  it("a warning goes to the head of the queue and still does not cut the line being spoken", () => {
    const { queue, output } = setUp();
    queue.say(news("a"), 0);
    queue.say(news("b"), 10);
    queue.say(warning("fire"), 20);
    expect(queue.now()?.id).toBe("a");
    expect(output.sounds[0]?.stoppedWith).toBeNull();
    expect(queue.waiting()).toEqual(["fire", "b"]);
  });

  it("drops a line that has waited too long, but never a letter", () => {
    const { queue, output, dropped } = setUp();
    queue.say(news("a"), 0);
    queue.say(news("old"), 0);
    queue.say(letter(), 0);
    const first = output.sounds[0];
    if (first === undefined) throw new Error("no sound");
    first.state = "playing";
    expect(queue.advance(TUNABLES.staleMs + 1)).toBe(true);
    expect(dropped).toEqual(["old:stale"]);
    expect(queue.waiting()).toEqual(["letter"]);
  });

  it("the player's own request is spoken now: the line being spoken gives way", () => {
    const { queue, output } = setUp();
    queue.say(news("a"), 0);
    queue.say(news("b"), 10);
    queue.say(letter(), 1000, true);
    expect(output.sounds[0]?.stoppedWith).toBe(TUNABLES.fadeOutMs);
    expect(queue.now()).toEqual({ id: "letter", place: "letter", sound: "spoken" });
    expect(queue.waiting()).toEqual(["b"]);
  });
});

describe("the voice queue: words without sound", () => {
  it("a muted voice asks for nothing and shows a line for its reading time", () => {
    const { queue, output } = setUp({ audible: false });
    queue.say(news("a"), 0);
    expect(output.sounds).toHaveLength(0);
    expect(queue.now()).toEqual({ id: "a", place: "strip", sound: "silent" });
    queue.advance(4999);
    expect(queue.now()?.id).toBe("a");
    queue.advance(5000);
    expect(queue.now()).toBeNull();
  });

  it("a line without a recording in this language is shown the same way", () => {
    const { queue, output } = setUp();
    queue.say(news("a", null), 0);
    expect(output.sounds).toHaveLength(0);
    expect(queue.now()?.sound).toBe("silent");
    queue.advance(5000);
    expect(queue.now()).toBeNull();
  });

  it("before the first click a line of the strip is shown and not spoken", () => {
    const { queue, output } = setUp({ unlocked: false });
    queue.say(news("a"), 0);
    expect(output.sounds).toHaveLength(0);
    expect(queue.now()?.sound).toBe("silent");
    output.unlocked = true;
    queue.advance(1000);
    expect(output.sounds).toHaveLength(0); // not begun in the middle of its reading time
  });

  it("a letter waits for the first click and is read from then", () => {
    const { queue, output } = setUp({ unlocked: false });
    queue.say(letter(), 0);
    expect(queue.now()).toEqual({ id: "letter", place: "letter", sound: "waiting" });
    queue.advance(60_000);
    expect(queue.now()?.sound).toBe("waiting");
    output.unlocked = true;
    expect(queue.advance(60_016)).toBe(true);
    expect(output.sounds.map((sound) => sound.url)).toEqual(["voice/letter.m4a"]);
    expect(queue.now()?.sound).toBe("spoken");
  });

  it("a letter that cannot be spoken needs nothing from the queue: its panel shows the words", () => {
    const muted = setUp({ audible: false });
    muted.queue.say(letter(), 0);
    expect(muted.queue.now()).toBeNull();
    const english = setUp();
    english.queue.say(letter("letter", null), 0);
    english.queue.say(news("a"), 0);
    expect(english.queue.now()?.id).toBe("a"); // and it leaves no pause behind
  });

  it("a letter that waits for the click is given up when the voice is muted meanwhile", () => {
    const { queue, output, voice } = setUp({ unlocked: false });
    queue.say(letter(), 0);
    voice.audible = false;
    queue.advance(100);
    expect(queue.now()).toBeNull();
    output.unlocked = true;
    queue.advance(200);
    expect(output.sounds).toHaveLength(0);
  });
});

describe("the voice queue: what ends a line", () => {
  it("closing the letter fades its voice and frees the queue", () => {
    const { queue, output } = setUp();
    queue.say(letter(), 0);
    queue.say(news("a"), 10);
    expect(queue.end(3000, { place: "letter" })).toBe(true);
    expect(output.sounds[0]?.stoppedWith).toBe(TUNABLES.fadeOutMs);
    expect(queue.now()).toBeNull();
    queue.advance(3000 + TUNABLES.gapMs);
    expect(queue.now()?.id).toBe("a");
  });

  it("closing a letter that still waits takes it out of the queue", () => {
    const { queue } = setUp();
    queue.say(news("a"), 0);
    queue.say(letter(), 10);
    expect(queue.end(20, { place: "letter" })).toBe(true);
    expect(queue.waiting()).toEqual([]);
    expect(queue.now()?.id).toBe("a");
    expect(queue.end(30, { place: "letter" })).toBe(false);
  });

  it("dismissing the line on the strip ends it by its id", () => {
    const { queue, output } = setUp();
    queue.say(news("a"), 0);
    expect(queue.end(500, { id: "b" })).toBe(false);
    expect(queue.end(500, { id: "a" })).toBe(true);
    expect(output.sounds[0]?.stoppedWith).toBe(TUNABLES.fadeOutMs);
    expect(queue.now()).toBeNull();
  });

  it("muting fades the sound and keeps the words for their reading time", () => {
    const { queue, output, voice } = setUp();
    queue.say(news("a"), 0);
    voice.audible = false;
    queue.hush(1000);
    expect(output.sounds[0]?.stoppedWith).toBe(TUNABLES.fadeOutMs);
    expect(queue.now()).toEqual({ id: "a", place: "strip", sound: "silent" });
    queue.advance(4999);
    expect(queue.now()?.id).toBe("a");
    queue.advance(5000);
    expect(queue.now()).toBeNull();
  });

  it("muting ends the reading of a letter: its panel keeps the words", () => {
    const { queue, voice } = setUp();
    queue.say(letter(), 0);
    voice.audible = false;
    queue.hush(1000);
    expect(queue.now()).toBeNull();
  });
});

describe("the voice queue: a file that does not come", () => {
  it("a sound that fails leaves the words for their reading time, and the next line is spoken", () => {
    const { queue, output } = setUp();
    queue.say(news("a"), 0);
    queue.say(news("b"), 0);
    const first = output.sounds[0];
    if (first === undefined) throw new Error("no sound");
    first.state = "failed";
    expect(queue.advance(300)).toBe(true);
    expect(queue.now()).toEqual({ id: "a", place: "strip", sound: "silent" });
    queue.advance(5000);
    expect(queue.now()).toBeNull();
    queue.advance(5000 + TUNABLES.gapMs);
    expect(queue.now()?.id).toBe("b");
  });

  it("a sound that has not begun in time is given up", () => {
    const { queue, output } = setUp();
    queue.say(news("a"), 0);
    queue.advance(TUNABLES.loadTimeoutMs);
    expect(queue.now()?.sound).toBe("spoken");
    queue.advance(TUNABLES.loadTimeoutMs + 1);
    expect(output.sounds[0]?.stoppedWith).toBe(0);
    // Its reading time is long over: the words go at once.
    expect(queue.now()).toBeNull();
  });

  it("a letter is simply not read when its file fails", () => {
    const { queue, output } = setUp();
    queue.say(letter(), 0);
    const sound = output.sounds[0];
    if (sound === undefined) throw new Error("no sound");
    sound.state = "failed";
    queue.advance(100);
    expect(queue.now()).toBeNull();
  });
});
