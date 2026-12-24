# Voice direction: "Silt and Sun" («Ил и Солнце»)

Status: proposal for the owner's approval. Date: 2026-12-23. Decision behind it: D_voice in
`docs/planning/decisions.md`: a synthetic voice rendered to files that ship with the game and play
offline; only mission letters and important events are voiced; the texts are approved first and the
voice is rendered after they settle; the service is chosen later and its terms go into the origin log.

Who the speakers are: `story-bible.md`, section 3. What they say in mission 1:
`m01-first-furrow-script.md`.

> **Superseded in part on 2026-12-23 (D_voice_single).** The game has one synthesised
> voice, used with permission, speaking as the herald. Section 2 (three casting briefs) is
> kept as a description of whose words a line carries, not of three voices. Rule 2 below holds. The per-line reading guide is
> `assets/src/voice/ru/m01-reading-guide-ru.md`.

> **Several lines for one moment (2026-12-24, D_voice_variants).** Mission 1 has 126 recorded lines in Russian:
> the 23 of the first script and 103 more (`m01-more-lines-script.md`, `town-lines-script.md`). A moment that
> repeats has a pool of two to four lines; the game draws one that has a recording and is not the one said
> last. Section 4 below keeps its targets; what differs from it in today's files is said there, and the table
> of moments is `packages/content/data/voice.json`.

## 1. Two rules that come before everything else

1. **The brief never names a real person or an existing character.** No actor, announcer, singer,
   public figure, game, film, series, studio or character is named in this document, in a prompt, in a
   voice-design description or in a file name, and none is used as a reference recording. A voice is
   described in plain words only: age, timbre, pace, warmth.
2. **No voice is used without permission.** No "sounds like" request and no imitation of a known
   person. A voice sample may be used only with the consent of the person it belongs to, and it is never
   put into the repository. A voice from a public library of user-made clones is not used, because its
   origin cannot be shown.

If a rendered voice reminds a listener strongly of a known person or character, it is replaced, even
though nobody asked for the likeness.

## 2. Casting brief

The three voices must be told apart with closed eyes within two words. They differ by age, by pitch
and by pace, in that order.

| | Tavela (Тавела) | Tulven (Тулвен) | Nelimu (Нелиму) |
|---|---|---|---|
| Role | Knot-Tier of the Council; the letters | the steward's herald; news of the town | the steward's chronicler; counts and the year |
| Lines in mission 1 | 2 (the letter and the victory) | 15 | 6 |
| Voice | woman, early sixties | man, mid-forties | woman, mid-twenties |
| Timbre | low for a woman, dry, clear, a little grain; no tremor | warm middle-low, slightly husky, open | light, clear, soft-edged; not childlike |
| Pace | slow and even; the slowest of the three | medium, lively, with natural unevenness | medium-slow, careful, with small exact pauses |
| Warmth | held back: it shows in the last sentence only | open and constant | shy; it shows when a count comes out right |
| Energy | still. She is sitting down | on his feet, just come in from the street | sitting, cords in her hands |
| Humour | flat, thrown away, no smile in the voice | audible half-smile | hidden; a tiny lift at the end of a sentence |
| Avoid | a stern, cold or regal tone; "wise old woman" slowness; a herald's proclamation | a market shout; a comic sidekick; a sports commentator; alarm | a clerk's monotone; sweetness; a child's voice; whisper effects |

For all three:

- **Language.** Standard modern Russian, neutral literary pronunciation, no regional or foreign accent
  and no "old-time" colouring. English, if rendered: a neutral accent the service offers, the same
  three characters in age, pitch and pace.
- **Distance.** Close and dry, as if speaking across a table: no hall, no echo, no crowd, no music
  under the voice. Room and ambience come from the game's own sound.
- **Feeling.** Evening listening. Nothing is urgent. Even the fire line is quick but calm.
- **Consistency.** One voice and one set of settings per speaker for the whole campaign. The settings
  (voice id, model, stability or style values, speed) are written into the origin record, so that
  mission 8 can be rendered to match mission 1.

Whether each speaker is a woman's or a man's voice is the owner's choice (`open-questions-ru.md`). If a
voice is recast, a handful of Russian word forms change; the script lists them.

## 3. Pronunciation

Stress is marked with an acute accent on the stressed vowel. The stresses below are **proposals**:
nothing in the repository fixed them before, and the owner confirms them once by ear. A synthetic voice
guesses the stress of an invented word, so every line is sent to the service with its stresses marked
in the way that service accepts, and a misread name is a reason to render the line again.

### Names in the mission 1 script

| Name | Russian, with stress | Declension heard in lines | English respelling |
|---|---|---|---|
| Naveth | Наве́ф | Наве́фа, в Наве́фе | NAH-veth (th as in "path") |
| Oruvel | Оруве́ль | feminine: Оруве́ли | oh-roo-VEL |
| Council of Banks | Сове́т Берего́в | Сове́та Берего́в | as written |
| Tavela | Таве́ла | Таве́лы, Таве́ле | tah-VEH-lah |
| Tulven | Ту́лвен | Ту́лвена | TOOL-ven |
| Nelimu | Нели́му | not declined | neh-LEE-moo |
| Soku Bend | Излу́чина Со́ку | «Со́ку» is not declined | SOH-koo Bend |

### The rest of the world, for later missions

| Name | Russian, with stress | English respelling |
|---|---|---|
| Oruveli | оруве́льцы | oh-roo-VEL-ee |
| Tehal | Теха́л | teh-HAHL |
| Dalmuth | Дальму́т (proposed form) | DAL-mooth |
| Orrin Marsh | О́рринская топь (proposed form) | OR-rin Marsh |
| Kurem-Dovar | Куре́м-Дова́р | koo-REM doh-VAR |
| Ummel Narrows | Умме́льская тесни́на (proposed form) | OOM-mel Narrows |
| Sarhavel | Сархаве́ль (proposed form) | sar-hah-VEL |
| Ummelu | Умме́лу | oom-MEH-loo |
| Kesti | Ке́сти | KES-tee |
| Dovar | Дова́р | doh-VAR |
| Nehiru | Нехи́ру | neh-HEE-roo |
| Karsh Heights | Ка́ршские высо́ты | KARSH Heights |
| Hollow of Imrel | Имре́льская впа́дина | im-REL |
| Tovu Quarries | Каменоло́мни То́ву | TOH-voo |
| Onshel at the Sea-Mouth | Онше́ль-у-У́стья | on-SHEL |
| Upper Nabet | Ве́рхний Набе́т | nah-BET |
| Pevu Kalun | Пе́ву-Калу́н | PEH-voo kah-LOON |

### Words of the game a voice may misread

| Word | With stress | Note |
|---|---|---|
| Зеленя | зеленя́ | the Greening; stress on the last syllable |
| Страда | страда́ | the Gathering |
| Половодье | полово́дье | the Swell |
| Первовод | первово́д | |
| Грязник | гря́зник | |
| Пыльник | пы́льник | |
| житница | жи́тница | |
| мазанка | ма́занка | |
| надел, наделы | наде́л, наде́лы | |
| пойма, на пойме | по́йма, на по́йме | |
| венец | вене́ц | |
| управитель, управителю | управи́тель, управи́телю | |
| выселок | вы́селок | |
| сушняка | сушняка́ | |

«ё» is always written in the scripts. Numerals in a letter are written out in words («двести
пятьдесят», «шестьдесят»), so that the voice does not choose the case.

## 4. Technical targets

These are production settings for files, not game rules. They follow FR-AUD-06 and AST-X6 (formats the
target browser plays; no Ogg-only audio) and the architecture's audio note (AAC `.m4a` or MP3 through
Web Audio).

| What | Target | Why |
|---|---|---|
| Channels | mono | one close voice; half the size; the mixer places it in the centre |
| Master file | WAV, 24-bit, 48 kHz; if the service's native rate is lower, the master keeps the native rate and is not upsampled | an honest archive to re-encode from |
| Shipped file | AAC-LC in `.m4a`, mono, 48 kHz, about 64 kbit/s; MP3 (mono, 96 kbit/s) only if the encoder at hand cannot make AAC. Never Ogg alone | plays in Chrome and Safari; speech is clean at this rate |
| Loudness | -19 LUFS integrated for every file, within 1 LU | the common level for mono speech; all lines sit level with each other, and the mix sets the level against music with one bus gain |
| Peak | true peak at or below -2 dBTP | room for the lossy encoder |
| Noise | silence between words below -60 dBFS; no hum, clicks or breaths cut in half | a dry close voice shows every fault |
| Processing | trim, loudness normalisation, a gentle high-pass near 70 Hz if needed. No reverb, no pitch or character effects, no music bed | ambience is the game's job; character comes from casting |
| Silence padding | 100 ms before the first sound, 300 ms after the last; a 10 ms fade at both ends | a line never starts or ends with a click, and the queue can butt lines together |
| Pauses inside a line | at most 700 ms between sentences of an event line; 900 ms between paragraphs of a letter | evening pace without dead air |
| Length | event line 3 to 9 seconds; a letter 25 to 40 seconds | the card of a line must outlast its voice |
| Takes | at least three renders per line; the chosen take is noted in the origin record | synthetic voices vary from render to render |

**File naming.** One file per line and language, named by the line id of the script:

```
<line id>.<language>.m4a        m01.flood.coming.ru.m4a     m01.letter.open.en.m4a
```

Line ids are lower-case Latin letters, digits and dots, start with the mission (`m01`) or, for a line
that any town may say, with `town`, and never change after a line is approved. A second or third line of
a moment carries a number at its end (`town.flood.coming.3`). Masters carry a take number as well (`m01.flood.coming.ru.t03.wav`)
and are kept outside the shipped tree. Built (D_voice_in_game, D_voice_variants): masters under
`assets/src/voice/<language>/<folder>/`, where the folder is the first part of the line ids (`m01`, `town`) and
several lists of lines may share one; shipped files under `apps/game/public/voice/<language>/`.

**A manifest** lists every voiced line: line id, speaker, text key, file per language, length in
milliseconds. A content test can then fail when a voiced line has no text key, a text has changed
after its file was rendered (compare a hash of the text stored in the manifest), or a file is missing.
That test is what keeps "every sound has a visual twin" true for voice.

**Size, measured on 2026-12-24.** The 126 Russian files are 19.4 minutes and 9,374,135 bytes (8.9 MiB) at the
shipped settings: 46 files belong to mission 1 and 80 to every town, so a later mission adds only its
own. None of it is in the first load. A file is fetched when its line is spoken; the others the mission can say
follow one after the other where a service worker keeps them for offline play.

## 5. Origin log

Voice files are shipped non-code files, so each needs exactly one origin record (FR-ORG-04, AST-M10 to
M12, FR-AUD-07). Proposal: a new file `assets/origin-log/voice.jsonl`, one record per shipped file, in
the schema the other logs use.

| Field | What goes in it for a voice file |
|---|---|
| `id` | `voice.<line id>.<language>`, for example `voice.m01.flood.coming.ru` |
| `paths` | the one shipped file |
| `kind` | `audio` |
| `method` | `ai-audio` |
| `source` | the script file and line id, with the commit the text was taken from |
| `tool`, `toolVersion` | the service and the voice model exactly as the vendor names them |
| `prompt` | the exact text sent, with its stress marks, and the voice settings: the service's own voice id or the written voice description, speed, style values. A path to a prompt file is fine |
| `seed` | the seed if the service gives one; otherwise null, with the take number in `humanEdits` |
| `licence` | `ai-terms:<service>:<plan>` |
| `licenceUrl`, `licenceReadOn` | the terms page and the day it was read; both are required for an AI record |
| `author` | the project owner, as in the other logs (D_origin_log_author) |
| `humanEdits` | which take was chosen of how many; trimming; loudness normalisation; encoding |
| `originalityCheck` | who listened and when, and the sentence: "a synthetic voice, used with permission; the brief names no person, character, game or studio" |

Before a service is chosen, its terms are read for five things, and the answers are written into the
decision: (1) the rendered files may be shipped inside a game and played offline; (2) on the plan that
is paid for, that right holds for the files after the subscription ends; (3) whether a credit line is
required, and if so it goes on the About page (FR-ORG-09); (4) the chosen voice is one the service
itself licenses for such use and is not a clone of a person; (5) what the service does with the texts
sent to it. The texts contain nothing private: only lines of the game.

A record is written when a file is rendered, never afterwards from memory. A line whose text changes
gets a new render and its record is updated in the same change.

## 6. Voice in the mix and in the settings (proposal)

This section proposes behaviour. It changes FR-AUD-01 (three sliders become four) and the
architecture's three audio buses (a fourth is added), and the PRD's out-of-scope list still says
"Voice acting"; those documents are for the owner and the main line of work to update. Every number
below is a tunable to be set in data with its own note.

**A fourth bus and a fourth slider.**

- Buses: music, effects, ambience and **voice**. Settings gain a fourth slider, **"Voice" («Голос»)**,
  beside the other three; the master mute silences it with the rest.
- One more setting, a choice of three: **letters and events** (default), **letters only**, **no
  voice**. Somebody who likes the letters read aloud but wants a quiet town can have that.
- While a line is spoken, music and ambience dip under it and come back gently afterwards (a few
  decibels down, a quick fall and a slower return). Effects are not dipped. The message sound that
  would have announced the same card is not played on top of the voice.

**Subtitles are always on.**

- Every voiced line shows its full text: a letter in the briefing or victory panel, an event line on
  its Herald card with the speaker's name and emblem glyph. There is no setting that hides the text,
  because every sound has a visual twin and the game is fully playable muted (FR-AUD-01).
- A card that carries a voiced line stays at least as long as the voice lasts, and then for its usual
  time by severity (PRD 9.4). The text never leaves the screen before the voice has finished.
- With the voice off or muted, nothing else changes: the same cards appear at the same moments.

**A line never interrupts another.**

- One line at a time. A new line waits in a short queue until the one that is playing has finished.
- The queue is short and forgetful: it holds two lines, and a line that has waited too long is dropped
  as voice (its card has been shown anyway). A warning, such as the fire line, goes to the head of the
  queue but still does not cut the line that is playing.
- Lines are spaced: after one ends, a breath of silence before the next. In a busy minute most events
  stay text. The script's "plays" limits (once per mission, once per year) come first; a cap on spoken
  event lines per stretch of real time comes on top.
- Game speed does not change the voice: a line is spoken at its recorded pace at 1x, 2x and 4x. Pausing
  the game does not stop a line, so a letter can be listened to on pause; the simulation never waits
  for audio and audio never affects it (FR-AUD-06).
- A letter that comes during a mission is no line in this queue. It marks the letter button, stops nothing
  and covers nothing; the player opens the sheet when it suits and hears it then, once (D_voice_variants).
- The opening letter starts with the briefing, after the first click of the session (FR-AUD-01). It
  never blocks the button that starts the mission. Closing the briefing lets the letter fade out.

**Skip on click.**

- A click on the card or panel of the line that is being spoken, or the key that dismisses it, stops
  the voice with a short fade. The text stays as long as it would have.
- A letter has one small control that plays it again from the start; reopening the briefing does not
  start the voice by itself after the first time.

**Where "already played" is kept.** What was already spoken of in a town, and which line was said last for
each moment, belongs with that town's save, in the interface section beside the Herald log (FR-SAVE-14: saved, never hashed). Then a
loaded save does not repeat its opening letter, and the simulation state knows nothing of voice.

**Languages.** The text follows the language setting. Russian voice is the first batch. Whether English
gets its own voice, or English players hear Russian with English text, is the owner's choice
(`open-questions-ru.md`); until then a missing voice file simply means the line is shown and not spoken.

## 7. Order of work

1. The owner approves the speakers, the form of address and the mission 1 texts.
2. The lines enter the text catalogues; the manifest lists them.
3. A service is chosen and its terms are recorded (section 5).
4. A trial batch: the opening letter and three event lines, one per speaker. The owner listens on the
   target Mac's speakers, in the evening, with music on.
5. Voices are fixed. Mission 1 is rendered in full, with origin records.
6. Later missions are rendered when their texts and their balance have settled, because a spoken goal
   figure that changes means a new render.
