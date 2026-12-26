# Interface audit: marks of a machine-made look

2026-12-25. Every surface of the interface was looked at in pictures of the running game in four windows:
1280 x 800, 1920 x 1080, 402 x 874 (upright phone) and 826 x 378 (phone held sideways). The question was one:
what makes the interface look generated and not designed, and what of it can go without a decision on taste.
Decision entry: `D_interface_tells`.

File and line are those before the change (commit 719b5bc), in `packages/ui/src/components/` unless stated.
"Strength" says how strongly the mark reads as generic: 3 at first sight, 2 after a minute, 1 only for a trained eye.
The pictures are not in the repository; the walk named with a finding shows its surface again (`pnpm shot --<walk>`).

## 1. Findings, strongest first

| # | Surface | What is seen | File and line | Rule it breaks | Strength | State |
|---|---|---|---|---|---|---|
| 1 | Herald's cards and chips, one line of news, victory letter, reference book, tabs of the town's sheet, town strip, kept speed, card in hand, title entries (walks `--mission2 --panels`, `--one-line`, `--lost`) | A coloured stripe along one side of a box, twelve places, in three meanings (severity, "open", "selected") | `Herald.module.css` 79, 96, 104, 172, 192, 198; `NewsPlace.module.css` 11, 16; `VictoryCard.module.css` 60; `RefBook.module.css` 195, 240, 302; `Council.module.css` 43, 826, 903; `TownStrip.module.css` 34, 111; `TimeControl.module.css` 46; `BuildDock.module.css` 126; `TitleScreen.module.css` 192 | A state is told by the thing itself (its ground, frame or sign), not by a strip glued to its edge | 3 | Removed |
| 2 | All of about forty surfaces | One recipe: the same brown plate, 1 px line, 0.5 rem radius, soft shadow. A letter, a shop, a building's panel and the settings cannot be told apart from two steps away | `plate.module.css` 15; the radius `calc(var(--rc-radius) - 0.125rem)` 59 times, the same hairline frame 37 times | A surface has a material and a rank | 3 | Done: clay, linen and cloth (section 5) |
| 3 | "Stores", "Treasury", "Hands", "Care", the Council's question (`--mission2 --panels`, `--question`) | A row of three equal tiles, large number over small label, at the top of every page | `Council.module.css` 161, 171 | The figure that decides is larger than the others; a row of equals says nothing | 3 | Done: one tray with one lead figure |
| 4 | Lists of the town's sheet, the reference book, the shop | Boxes in boxes: each row is its own rounded, filled card with a bar inside | `Council.module.css` 350; `CouncilTown.module.css` 35, 195, 299; `Shop.module.css` 183, 363 | A list is a list; space and a line divide it | 3 | Done: rows parted by a groove, bars are cords |
| 5 | Guide, undo, "next", counts, "new", sound on and off, "listen", the letter's button, a building's status word | Pills: fully rounded ends on buttons and on plain words, beside boxes with small corners | `Guide.module.css` 35; `UndoChip.module.css` 8; `Herald.module.css` 129, 141, 370; `NewsPlace.module.css` 80; `Settings.module.css` 248; `Voice.module.css` 59, 137; `MissionLetter.module.css` 158; `Inspector.module.css` 33 | One family of corners; a word that cannot be pressed has no frame of a button | 2 | Removed |
| 6 | Title and the lost evening (`--title`, `--lost`) | The main button has a two-colour gradient and a coloured glow | `TitleScreen.module.css` 106, 108, 112; `lost/LostEvening.module.css` 96, 101 | A flat colour and one light; no glow | 2 | Removed |
| 7 | Settings, page "Messages" (`--settings`) | Twelve equal track-and-knob switches in one column | `Settings.module.css` 194 to 221 | A switch looks like something of this world, or like a word | 2 | Done: a peg in a groove, with a green cord behind it when it is on |
| 8 | Everywhere | Gold for links, for what is selected, for the pause, for the main button and for the crown; the notice colour is almost the same hue | role `--rc-active` in `theme.css` | One accent, one meaning | 2 | Done: straw gold is for what is chosen, for links and for the one deed of a plate; the notice is orange, the crown has no gold |
| 9 | Game menu, reference book, sheet | A small muted sentence under every label; 97 texts at 0.75 rem, about twenty sizes in all | `GameMenu.module.css`, `RefBook.module.css`, `Council.module.css` 118 | A second line only where the first leaves a question | 2 | Half done: six sizes of type; the sentences stay open, they are text |
| 10 | Top bar, menu, saves (`--saves`, `--keys`) | One sign with two meanings: "fold" was drawn like "save to a file", the reference book like the saves | `guidanceGlyphs.tsx` 96; `RefBook.tsx` 27; `GameMenu.tsx` 92 | One sign, one meaning | 2 | Removed |
| 11 | Letters and the shop | A small line over the title ("Letter of the Council", "Caravan from ...") on the same box as everything else | `MissionLetter.module.css` 40; `Shop.module.css` 100 | A letter says that it is a letter by its material | 1 | Done: letters are linen, the shop has the drovers' cloth |
| 12 | Herald's cards and log | The words of a warning, a notice and a report began at three different edges | `Herald.module.css`, `.mark` | One edge for one kind of line | 1 | Removed |
| 13 | Title | The "и" in a second tone and a small wave with a sun under the name | `TitleScreen.module.css` | Ornament without a job | 1 | Kept: the owner's name plate |

## 2. What was changed

- **Severity** is told in three steps of weight: a pale dot, a saffron diamond, and for a warning a dark triangle
  on a filled light ground with a light frame round the whole card. Sign, name and lightness say it together
  (UI-M12: never by hue alone). A warning is more noticeable than before: its frame goes round the card and its sign is filled.
- **The open page** of the town's sheet: its tab is one piece with the page, with no line between them, and its sign
  is lit. In the strip, the time control and the dock the chosen thing has a ring all round.
- **The reference book**: the open section has a raised ground and a frame; "now in your town" and the last words of
  the victory letter stand under a thin line.
- **Pills** became the corners of the plate; the status word of a building is a word.
- **The main button** is one flat gold. The entries of the title are underlined under the pointer.
- **Signs**: fold and unfold are plain angles; the reference book has a book of its own.

No text, test id, size of a bar, touch target or rule changed.

## 3. What is good and stays

- The picture behind the title, the ring of the year, the signs over buildings, the rendered wares and faces.
- The cord with knots in the list of saves and in the crown: it looks like a side line and is none. It is this
  valley's way to keep a record, each knot is one save, and it carries meaning.
- Letters, saves and the book set in Piazzolla, everything to be read quickly in Onest; figures of one width.
- The table of taxes and wages: the outcomes of all steps side by side before a press.
- Words that name things ("the watchman does not come here") and no filler.
- Contrast held by a test, 44 px for a finger, no blur, no emoji, calm motion.
- Thin dividers between the cells of a bar and the line on the camera's buttons: they divide and do not decorate.

## 4. Rules for web pages, set aside

They were on the checklist and do not fit a game's interface: the head of a page with one promise and one button;
large empty bands between sections; one family of type only; the ban on a serif face on warm colours (the letters
earn it); the ban on the long dash (ordinary Russian punctuation); shortened numbers ("1.2K"); the ban on windows
over the page (a letter stops the clock on purpose); the ban on dense tables; type of at least 16 px everywhere
(the scale of the interface is a setting).

## 5. The look that followed

Findings 2, 3, 4, 7, 8 and 11 had one cause: the interface had no material of its own. Three directions were tried in
the running game, drawn from this world only. On 25 December 2026 the owner chose one made of the first two, "Clay and
knots" (`D_clay_and_knots`; the rules are section 15 of `docs/style-guide.md`). All surfaces are built in it:

| Surface | What changed |
|---|---|
| Bars, dock, town strip, Herald, overview | slabs, raised lumps, trays, cords; a warning is a lump sign and a ring |
| Town's sheet | one tray with a lead figure; treasury: the steps are lumps, their outcomes stand under them in ruled rows; crown: knots on hanging cords, months as small knots |
| A building's panel | stores and work in one tray, progress as a cord, a trouble in a tray with its lump sign |
| Letters, question of the year, victory | linen with dark ink; one tray for the four figures; answers are seals of clay; on a tall phone a letter is as high as its words |
| Reference book | pages of linen, sections scored in clay, pictures without a tile |
| Menu, settings, questions before a deed | scored entries, key caps, a peg in a groove, a cord with a knot as slider, madder for what cannot be taken back |
| Saves | the same cord and knot as everywhere, an open loop for a save that does not load |
| Guide, building in hand, refusals, tips, voice, undo, update card, error card | slabs and lumps; the guide's steps are knots on a cord |
| Title and lost evening | buttons and the story in the same family; picture and lettering as they were |

## 6. What is left

- The small sentence under each entry of the menu and the book (finding 9): to be judged as text.
- On a phone held sideways the strip of the town is cut at its lower end while a list of buildings is open. It was so before.
- The look has been seen in emulated windows only: a real phone in sunlight has not been tried.
