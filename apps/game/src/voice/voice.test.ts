// The voice of the game, joined: which recording is asked for and when, what the interface is
// told to show, and that a muted game, an English one and a file that fails show the same
// words. The output plays nothing and the clock moves only when told.
import type { VoiceOutput, VoiceSound, VoiceSoundState } from "@rc/audio";
import { loadVoice, loadVoiceFiles, type MissionSpec, type VoiceFilesDef } from "@rc/content";
import type { SimEvent } from "@rc/sim-core";
import type { VoiceSnapshot } from "@rc/ui";
import { describe, expect, it } from "vitest";

import en from "../../../../packages/content/text/en.json";
import ru from "../../../../packages/content/text/ru.json";
import { content, fakeClock } from "../loop/testSupport";
import type { VoiceSettings } from "./settings";
import { fakeTown, kindOf } from "./testSupport";
import { createGameVoice, linePrefix } from "./voice";

const VOICE = loadVoice();
const FILES = loadVoiceFiles();
const PLAY = VOICE.play;
const MISSION = content.missions.find((mission) => mission.id === "m01_first_furrow") as MissionSpec;
const TEXT: Readonly<Record<string, Readonly<Record<string, string>>>> = { ru, en };

interface FakeSound extends VoiceSound {
  state: VoiceSoundState;
  readonly url: string;
  stopped: boolean;
}

function setUp(options: { language?: string; settings?: VoiceSettings; unlocked?: boolean; continued?: boolean; saved?: unknown; files?: VoiceFilesDef; random?: () => number } = {}) {
  const language = options.language ?? "ru";
  const clock = fakeClock();
  const town = fakeTown();
  const sounds: FakeSound[] = [];
  const volumes: number[] = [];
  const kept: VoiceSettings[] = [];
  const keptUrls: string[][] = [];
  const output: VoiceOutput & { unlocked: boolean; setVolume(percent: number): void } = {
    unlocked: options.unlocked ?? true,
    setVolume: (percent) => void volumes.push(percent),
    play(url) {
      const sound: FakeSound = {
        state: "playing", url, stopped: false,
        stop() {
          sound.stopped = true;
          sound.state = "ended";
        },
      };
      sounds.push(sound);
      return sound;
    },
  };
  const written: string[] = [];
  const voice = createGameVoice({
    onStrip: (id, textKey) => void written.push(`${id} ${textKey}`),
    view: town.view, content, mission: MISSION, language: () => language, voice: VOICE, files: options.files ?? FILES, output, clock,
    continued: options.continued ?? false, saved: options.saved,
    settings: options.settings ?? { volumePercent: 80, muted: false },
    keepSettings: (settings) => void kept.push(settings),
    // The first line of a pool that was not said last, unless a test draws otherwise.
    random: options.random ?? (() => 0),
    textOf: (key) => TEXT[language]?.[key] ?? "",
    urlOf: (file) => `./${file.file}?v=${file.sha256.slice(0, 8)}`,
    keep: (urls) => void keptUrls.push([...urls]),
  });
  const snapshots: VoiceSnapshot[] = [];
  voice.subscribe((snapshot) => void snapshots.push(snapshot));
  const pass = (ms: number): void => {
    clock.advance(ms);
    voice.frame();
  };
  /** A step's events with the watch's messages, and the frame that follows them. */
  const heard = (events: readonly SimEvent[], messages: readonly { topic: string }[]): void => {
    voice.heard(events, messages);
    voice.frame();
  };
  return { voice, heard, town, clock, output, sounds, volumes, kept, keptUrls, snapshots, written, pass, last: () => snapshots[snapshots.length - 1] as VoiceSnapshot };
}

const well: SimEvent = { kind: "buildingAdded", id: 10, building: kindOf("well"), x: 3, y: 3 };
const urlOf = (line: string): RegExp => new RegExp(`^\\./voice/ru/${line.replaceAll(".", "\\.")}\\.ru\\.m4a\\?v=[0-9a-f]{8}$`);

describe("the words of the voice are handed on once, for the log", () => {
  it("as they come on the strip, muted or not, and not again while they stand or when the volume moves", () => {
    for (const settings of [{ volumePercent: 80, muted: false }, { volumePercent: 80, muted: true }]) {
      const { voice, heard, written, pass, last } = setUp({ settings });
      heard([well], []);
      const strip = last().strip;
      expect(strip).not.toBeNull();
      expect(written).toEqual([`${strip?.id ?? ""} ${strip?.textKey ?? ""}`]);
      pass(500);
      voice.setVolume(40);
      pass(500);
      expect(written).toHaveLength(1);
    }
  });

  it("a letter that is read aloud is not among them", () => {
    const { voice, written, pass } = setUp();
    voice.letter(true);
    pass(2000);
    expect(written).toEqual([]);
  });
});

describe("the game's voice: the Council's letter", () => {
  it("waits for the first click, and is read from then", () => {
    const { voice, output, sounds, pass, last } = setUp({ unlocked: false });
    voice.letter(true);
    pass(5000);
    expect(sounds).toHaveLength(0);
    expect(voice.facts()).toMatchObject({ line: "m01.letter.open", sound: "waiting" });
    expect(last().reading).toBeNull();
    output.unlocked = true;
    pass(16);
    expect(sounds.map((sound) => sound.url)).toEqual([expect.stringMatching(urlOf("m01.letter.open"))]);
    expect(last()).toMatchObject({ reading: "letter", strip: null, voiced: ["letter", "victory"], recorded: true });
  });

  it("falls silent when the letter is closed, also when the click that allowed sound closed it", () => {
    const first = setUp({ unlocked: false });
    first.voice.letter(true);
    first.output.unlocked = true; // the click
    first.voice.letter(false); // which closed the letter
    first.pass(16);
    expect(first.sounds).toHaveLength(0);
    expect(first.voice.facts().line).toBeNull();

    const second = setUp();
    second.voice.letter(true);
    second.pass(3000);
    second.voice.letter(false);
    second.pass(16);
    expect(second.sounds[0]?.stopped).toBe(true);
    expect(second.last().reading).toBeNull();
  });

  it("is read by itself once: opened again, it waits for \"listen\"", () => {
    const { voice, sounds, pass, last } = setUp();
    voice.letter(true);
    voice.letter(false);
    pass(2000);
    voice.letter(true);
    pass(2000);
    expect(sounds).toHaveLength(1);
    voice.listen("letter");
    expect(sounds).toHaveLength(2);
    expect(last().reading).toBe("letter");
    voice.hush("letter");
    expect(sounds[1]?.stopped).toBe(true);
    expect(last().reading).toBeNull();
  });

  it("\"listen\" takes the place of the line being said", () => {
    const { voice, heard, sounds, last } = setUp();
    heard([well], []);
    expect(last().strip?.id).toBe("m01.well.first");
    voice.listen("letter");
    expect(sounds[0]?.stopped).toBe(true);
    expect(last()).toMatchObject({ strip: null, reading: "letter" });
  });

  it("goes on while the town's clock stands: no pause is asked of it and none stops it", () => {
    const { voice, sounds, pass } = setUp();
    voice.letter(true);
    pass(20_000); // the letter holds the town's clock all this time
    expect(sounds[0]?.stopped).toBe(false);
    expect(voice.facts().sound).toBe("spoken");
  });
});

describe("the game's voice: the herald's lines", () => {
  it("shows the words on the strip while the line is spoken, and a little longer", () => {
    const { heard, sounds, pass, last } = setUp();
    heard([well], []);
    expect(sounds.map((sound) => sound.url)).toEqual([expect.stringMatching(urlOf("m01.well.first"))]);
    expect(last().strip).toEqual({ id: "m01.well.first", textKey: "voice.m01.well.first", spoken: true });
    pass(7000);
    expect(last().strip?.spoken).toBe(true);
    (sounds[0] as FakeSound).state = "ended";
    pass(16);
    expect(last().strip).toEqual({ id: "m01.well.first", textKey: "voice.m01.well.first", spoken: false });
    pass(PLAY.afterMs);
    expect(last().strip).toBeNull();
  });

  it("puts a line away when the player asks, and its voice stops", () => {
    const { voice, heard, sounds, last } = setUp();
    heard([well], []);
    voice.dismissLine("m01.well.first");
    expect(sounds[0]?.stopped).toBe(true);
    expect(last().strip).toBeNull();
  });

  it("shows the same words for their reading time when the voice is off, and asks for no recording", () => {
    const { voice, heard, sounds, keptUrls, pass, last } = setUp({ settings: { volumePercent: 80, muted: true } });
    voice.letter(true);
    heard([well], []);
    expect(last().strip).toEqual({ id: "m01.well.first", textKey: "voice.m01.well.first", spoken: false });
    const reading = Math.max(PLAY.readMinMs, Math.min(PLAY.readMaxMs, (ru["voice.m01.well.first"] as string).length * PLAY.readMsPerChar));
    pass(reading - 1);
    expect(last().strip?.id).toBe("m01.well.first");
    pass(1);
    expect(last().strip).toBeNull();
    expect(sounds).toHaveLength(0);
    expect(keptUrls).toEqual([]);
  });

  it("a volume of nothing is a voice that is off", () => {
    const { heard, sounds } = setUp({ settings: { volumePercent: 0, muted: false } });
    heard([well], []);
    expect(sounds).toHaveLength(0);
  });

  it("shows English words and plays no Russian recording under them", () => {
    const { voice, heard, sounds, last } = setUp({ language: "en" });
    voice.letter(true);
    heard([well], []);
    expect(sounds).toHaveLength(0);
    expect(last()).toMatchObject({ strip: { id: "m01.well.first", textKey: "voice.m01.well.first", spoken: false }, reading: null, voiced: [], recorded: false, victoryKey: "voice.m01.victory" });
    voice.listen("letter");
    expect(sounds).toHaveLength(0);
  });

  it("speaks English once English recordings are listed, with no change to any code", () => {
    const files: VoiceFilesDef = { ...FILES, files: [...FILES.files, ...FILES.files.map((file) => ({ ...file, language: "en", file: file.file.replace("/ru/", "/en/").replace(".ru.m4a", ".en.m4a") }))] };
    const { heard, sounds, last } = setUp({ language: "en", files });
    heard([well], []);
    expect(sounds.map((sound) => sound.url)).toEqual([expect.stringMatching(/^\.\/voice\/en\/m01\.well\.first\.en\.m4a\?v=/)]);
    expect(last()).toMatchObject({ voiced: ["letter", "victory"], recorded: true });
  });

  it("keeps the words on screen when the recording does not come", () => {
    const { heard, sounds, pass, last } = setUp();
    heard([well], []);
    (sounds[0] as FakeSound).state = "failed";
    pass(100);
    expect(last().strip).toEqual({ id: "m01.well.first", textKey: "voice.m01.well.first", spoken: false });
    pass(PLAY.readMaxMs);
    expect(last().strip).toBeNull();
  });

  it("takes the lines of the town watch and of the look", () => {
    const { voice, heard, last, pass } = setUp();
    heard([], [{ topic: "flood.came" }]);
    expect(last().strip?.id).toBe("m01.flood.coming");
    voice.dismissLine("m01.flood.coming");
    pass(PLAY.gapMs);
    voice.looked([{ topic: "fundsLow" }]);
    pass(16);
    expect(last().strip?.id).toBe("m01.funds.low");
  });

  it("asks once for the recordings this mission can use to be kept, its own first, when the first is spoken", () => {
    const { voice, heard, keptUrls, pass } = setUp();
    heard([well], []);
    voice.dismissLine("m01.well.first");
    pass(PLAY.gapMs);
    heard([], [{ topic: "flood.came" }]);
    expect(keptUrls).toHaveLength(1);
    expect(keptUrls[0]).toHaveLength(FILES.files.filter((file) => file.language === "ru").length);
    expect(keptUrls[0]?.every((url) => /^\.\/voice\/ru\/(m01|town)\.[a-z0-9.]+\.ru\.m4a\?v=[0-9a-f]{8}$/.test(url))).toBe(true);
    const firstShared = keptUrls[0]?.findIndex((url) => url.includes("/town.")) ?? -1;
    expect(firstShared).toBe(FILES.files.filter((file) => file.line.startsWith("m01.")).length);
  });

  it("says another of a moment's lines when the draw falls on it, with its own words and its own recording", () => {
    const { heard, sounds, last } = setUp({ random: () => 0.99 });
    heard([], [{ topic: "flood.came" }]);
    expect(last().strip).toEqual({ id: "town.flood.coming.4", textKey: "voice.town.flood.coming.4", spoken: true });
    expect(sounds.map((sound) => sound.url)).toEqual([expect.stringMatching(urlOf("town.flood.coming.4"))]);
  });
});

describe("the game's voice: the Council's letters during the mission", () => {
  const arrive = (game: ReturnType<typeof setUp>): void => {
    game.voice.letter(true);
    game.voice.letter(false);
    game.pass(PLAY.gapMs);
    game.town.population = 100;
    game.town.days(1);
    game.voice.looked([]);
    game.pass(16);
  };

  it("a letter that comes says nothing and marks the button; opened, it is shown and read once", () => {
    const game = setUp();
    arrive(game);
    expect(game.sounds).toHaveLength(1); // the opening letter's
    expect(game.last()).toMatchObject({ strip: null, reading: null, letter: { count: 2, unread: 1 } });
    game.voice.letter(true);
    game.pass(16);
    expect(game.last()).toMatchObject({ reading: "letter", letter: { textKey: "voice.m01.letter.hundred.1", number: 2, count: 2, unread: 0 } });
    expect(game.sounds[1]?.url).toMatch(urlOf("m01.letter.hundred.1"));
    game.voice.letter(false);
    game.voice.letter(true);
    game.pass(2000);
    expect(game.sounds).toHaveLength(2);
    expect(game.last().letter.number).toBe(2);
    game.voice.listen("letter");
    expect(game.sounds).toHaveLength(3);
  });

  it("the opening letter stays in the sheet: turning back shows it, and a turned page falls silent", () => {
    const game = setUp();
    arrive(game);
    game.voice.letter(true);
    game.voice.turnLetter(-1);
    expect(game.sounds[1]?.stopped).toBe(true);
    expect(game.last()).toMatchObject({ reading: null, letter: { textKey: null, number: 1, count: 2 } });
    game.pass(PLAY.gapMs); // the breath after what was being read
    game.voice.listen("letter");
    expect(game.sounds[2]?.url).toMatch(urlOf("m01.letter.open"));
    game.voice.turnLetter(-1); // there is none before it
    expect(game.sounds[2]?.stopped).toBe(false);
    game.voice.turnLetter(1);
    expect(game.last().letter.number).toBe(2);
    expect(game.sounds).toHaveLength(3); // both were read already
  });

  it("several letters are opened oldest first, and what was not opened survives the save", () => {
    const first = setUp();
    first.town.funds = -1500;
    first.town.rescueGift = 0;
    arrive(first);
    expect(first.last().letter).toMatchObject({ count: 3, unread: 2 });
    first.voice.letter(true);
    first.pass(16);
    expect(first.last().letter).toMatchObject({ number: 2, unread: 1 });
    const saved = JSON.parse(JSON.stringify(first.voice.saved())) as unknown;
    const again = setUp({ continued: true, saved });
    expect(again.last().letter).toMatchObject({ count: 3, unread: 1 });
    again.voice.letter(true);
    again.pass(16);
    expect(again.last().letter).toMatchObject({ textKey: "voice.m01.letter.debt.1", number: 3, unread: 0 });
  });

  it("in English, or with the voice off, the letter comes and is shown, and nothing is asked for", () => {
    for (const options of [{ language: "en" }, { settings: { volumePercent: 80, muted: true } }]) {
      const game = setUp(options);
      arrive(game);
      game.voice.letter(true);
      game.pass(16);
      expect(game.last()).toMatchObject({ reading: null, letter: { textKey: "voice.m01.letter.hundred.1", unread: 0 } });
      expect(game.sounds).toHaveLength(0);
    }
  });
});

describe("the game's voice: the victory", () => {
  it("reads the Council's letter on the victory card, and the choice ends it", () => {
    const { heard, town, sounds, pass, last } = setUp();
    heard([{ kind: "missionWon", tick: town.tick }], []);
    expect(sounds.map((sound) => sound.url)).toEqual([expect.stringMatching(urlOf("m01.victory"))]);
    expect(last()).toMatchObject({ reading: "victory", strip: null, victoryKey: "voice.m01.victory" });
    heard([{ kind: "missionContinued", choice: "stayAndGovern" }], []);
    expect(sounds[0]?.stopped).toBe(true);
    pass(PLAY.gapMs);
    expect(last().strip?.id).toBe("m01.stay");
    expect(last().reading).toBeNull();
  });
});

describe("the game's voice: the setting and the save", () => {
  it("turned off, the sound fades and the words stay; the setting is handed on to be kept", () => {
    const { voice, heard, sounds, kept, volumes, last } = setUp();
    heard([well], []);
    voice.setMuted(true);
    expect(sounds[0]?.stopped).toBe(true);
    expect(last()).toMatchObject({ muted: true, strip: { id: "m01.well.first", spoken: false } });
    expect(kept).toEqual([{ volumePercent: 80, muted: true }]);
    voice.setMuted(false);
    voice.setVolume(35.4);
    voice.setVolume(140);
    expect(volumes).toEqual([80, 80, 35, 100]);
    expect(kept.slice(1)).toEqual([{ volumePercent: 80, muted: false }, { volumePercent: 35, muted: false }, { volumePercent: 100, muted: false }]);
    expect(last().volumePercent).toBe(100);
  });

  it("a city that is opened again does not hear its opening again", () => {
    const first = setUp();
    first.voice.letter(true);
    first.voice.letter(false);
    first.pass(PLAY.gapMs);
    first.heard([well], []);
    const saved = JSON.parse(JSON.stringify(first.voice.saved())) as unknown;

    const again = setUp({ continued: true, saved });
    again.voice.letter(true);
    again.heard([well], []);
    again.pass(1000);
    expect(again.sounds).toHaveLength(0);
    expect(again.voice.facts().asked).toEqual([]);
  });

  it("gives the simulation nothing: it holds a view and returns data", () => {
    const { voice } = setUp();
    voice.letter(true);
    expect(Object.keys(voice.saved()).sort()).toEqual(["burnt", "fireFree", "fireFreeDue", "goals", "halfMonth", "last", "letters", "partYear", "said", "trouble", "unread", "wonYear", "year"]);
  });
});

describe("line ids", () => {
  it("start with the mission's number", () => {
    expect(linePrefix("m01_first_furrow")).toBe("m01");
    expect(linePrefix("m12")).toBe("m12");
  });
});
