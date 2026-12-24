# Touch play: the plan

> Step 2 of the touch work. Built on `touch-proposal.md` (analysis and design) and on the
> owner's answers of 2026-12-24. The exact changes to the specification are in
> `spec-corrections.md`; the sheet for the first device check is `device-check-ru.md`.
> Nothing here is applied yet: no code, no specification text.
>
> Sizes are work sessions as the roadmap counts them (two to three hours, one finished
> task), optimistic; times 1.3 for a realistic figure. Package ids are `MT-nn` (the touch
> track of the roadmap). "Emulated check" means the built game driven with synthetic
> touches in a headless browser, run locally; "device check" means the owner on a real
> iPhone or iPad.
>
> **Sizes as of 2026-12-24, after the first pictures from a real phone (section 13):** the
> first slice is 11 sessions and opens with a step of 3 ("see and reach"); MT-06 is two
> packages, MT-06a (2) and MT-06b (1); the track is 50 to 53 sessions optimistic, 65 to 69
> realistic. Every table below carries these numbers.

## 1. What is decided

| Question | Answer | From |
|---|---|---|
| Devices | An iPhone and an iPad. No Android device: Android is "should work, not checked" | owner |
| Scope | Touch mechanics and the tablet in both orientations, then a handheld shell for a phone held sideways (level 2 of the proposal) | owner |
| Phone held upright | A "turn the device" screen. A full upright design is not planned (section 9) | owner |
| One town on several devices | Accounts with cloud saves will come, designed by a separate line of work. This plan designs none of it (section 6) | owner |
| Desktop | Keeps click-and-build. The mechanic follows the pointer of each gesture, not the device | review |
| Place in the roadmap | A track of its own beside M2. It does not enter M1 and does not block its exit | review |
| Ids | Requirements `FR-TCH-*`, constraints `TCH-*` | review |
| Emulated device runs | Local. One small layout check joins the browser tier (MT-06a, MT-06b) | review |

Consequence of the first row: on an iPhone and an iPad every browser and the home-screen
app run the system's engine, the one Safari uses. For the touch track that engine is the
**first** engine, not a secondary one: a defect there blocks a touch package. On the Mac
nothing changes (`D_browser`). The specification places that treat it as secondary are
listed in `spec-corrections.md` (D_touch_play, REN-S4, SAV-S4, FR-OFF-03, PRD section 17,
architecture S3).

## 2. First of all: the device check (MT-00)

The owner runs it with `device-check-ru.md`; about one session, plus one look after eight
days. It needs no new code: the spike page with its measuring runs is in the production
build (`?scene=base&run=full`, `run=soak`, not behind a flag). The ten-second form
(`run=short`; the other two differ only in length) was run in emulation on a build of
commit 3990d7f: it ends with a panel of numbers and a "Save" link, readable on a
phone-sized window. The live site has since moved to commit 19ca405; the three source
files of that page are unchanged there, but the run was not repeated on the live address.

What is measured first, and the two decisions it feeds: the default picture setting, and
whether phone performance work must come before the phone shell.

| Result on the device (base scene, one minute, then 15 minutes) | What we do |
|---|---|
| The town or the walking figures are missing or broken | Stop. A fallback for the baked figure animation in this engine becomes the first package (not sized here); nothing else has value on these devices before it |
| 95 % of frames within 33 ms at the default cap (1.5), and still so after 15 minutes | Picture presets as on the Mac. MT-20 shrinks to presets and the 30-frame default (1 session) |
| Within 33 ms only with `dpr=1` | "Fast" is the default preset on that device (FR-SET-03 still asks before changing an existing choice). MT-20 as above |
| Over 33 ms on the iPhone even with `dpr=1`, or the 15-minute run drifts upward by a quarter | MT-20 (split of instanced meshes by region, fewer figures) moves in front of MT-16, and the phone budget is set from the measured numbers. If it still fails, the owner decides between a lighter phone picture and no phone |
| The map is black or the page reloads after a switch to another app | Context loss (M1-30, MT-11) moves directly behind the first slice |

The rest of the sheet (storage in a tab and on the home screen, full screen, page zoom,
edge swipes, the notch) does not change the order of packages; it fixes details inside
MT-01, MT-12 and MT-21 and replaces the "not checked" marks of the proposal.

## 3. The first slice: no harm from any touch (11 sessions)

It removes, for every touch pointer on every device, what the analysis found harmful. It
is one pull request line, in this order.

Its first two rows are a step of their own, **"see and reach" (3 sessions)**: after them
everything can be seen and tapped in a phone's low browser window, and nothing else has
changed. The step and the split of MT-06 into two packages come from the first pictures
from a real phone (section 13); before them the slice was 10 sessions with MT-06 last.

| Id | The player gets | What is built, and where | Needs | S | Proof |
|---|---|---|---|---|---|
| MT-01 | The page fits the screen: nothing under the notch or the home bar, no rubber band, no text selection, no page zoom | `apps/game/index.html` (`viewport-fit=cover`); `apps/game/src/style.css` and a few lines of script (one box for map and interface that follows the visible viewport, `window.visualViewport`, instead of `100vh` and the stated window; overscroll off, callout and selection off, `touch-action` on panels); safe-area values as theme properties in `packages/ui/src/theme.css`, used by `App.module.css`; `input/domBinding.ts` passes the pointer's kind and id; with `?debug=1` the page writes on screen the sizes the browser reports (window, visual viewport, safe areas) | none | 1 | Unit test: the kind reaches the router. Device check: photos of the four corners, and one picture with the reported sizes in each browser used |
| MT-06a | In a low window (a phone's browser tab; 826 x 256 CSS px was measured) everything can be seen and tapped: pause, speed, bell, menu, dock, the letter's buttons | Rules in `App.module.css` and the panel style sheets for windows under 500 px of height: a one-line status (ring, purse, people, mood; no second lines, no caption under the time control), so that status, goals pill, time control, bell, letter chip and menu are inside a row of 826 px with none on another; the guide starts as its small button; the letter is as high as the window allows and keeps "listen" and "begin" in a footer that does not scroll. `tools/shots/src/gameLayout.ts` gets the rule "no control outside the window or under another" and its first touch size, 826 x 256 | MT-01 | 2 | The layout check at 826 x 256, in the browser tier with `pnpm shot --game`. Device check: the two pictures of section 13 taken again |
| MT-02 | One finger always moves the view, also with a tool in hand; two fingers zoom and move it | New pure module `apps/game/src/input/touchGestures.ts`; `router.ts` tracks two touch pointers; a touch press on the map never starts a tool drag; a pinch takes one zoom step each time the distance between the fingers changes by a set ratio, anchored between them (`viewPort.zoomStep` as it is); a tap is a lift within 10 px; `input/tunables.ts` | MT-01 | 2 | Router tests with event descriptions: pinch gives zoom steps; a drag with a tool moves the view and reaches no tool; two fingers lifting are no tap. Emulated check: figure height changes on a pinch; a drag with the road tool spends 0 rings |
| MT-03 | Buttons to turn the view and to zoom | `packages/ui/src/components/CameraCluster.tsx`; two actions in `bridge.ts`; wiring in `game.ts` to `viewPort.rotateStep` and `zoomStep`; text keys in both languages. The turn buttons show for every pointer (PRD 9.3 already promises them); the zoom buttons show once a touch has been seen | none | 1 | Component test. Emulated check: a tap on "turn" changes the heading, on "+" the figure height |
| MT-04 | A touch never builds, clears or spends. A tap makes a draft that stays | `tools/toolMachine.ts`: `point(tile)`, `discard()`, and `confirm()` commits a standing draft; road, lots, plot and clear take two taps (start, end), a building one; `tools/ports.ts`, `tools/simPorts.ts`: the preview, the price and the refusal belong to the draft, not to the pointer; `router.ts` sends a touch tap to `point`. The mouse path is not touched. The rule for a change of pointer is in section 4 | MT-02 | 2 | Tool-machine tests for each tool: any sequence of `point` sends no command; `confirm` sends one; `discard` none; the existing mouse tests stay green unchanged |
| MT-05 | Price and reason in a fixed place; OK and discard; a visible way to put the tool down | `packages/ui/src/components/DraftBar.tsx` and `ToolChip.tsx`; `UiSample.draft` in `bridge.ts`, filled from the fields of today's pointer hint; the undo chip takes the bar's place after OK; a refusal without a draft stays above the bar for `refusalSeconds`; text keys. Plain: no knobs yet, the draft is moved by tapping again | MT-04 | 2 | Component tests. Emulated check: a tap with the stall spends 0 rings and the bar shows its price; OK spends 25; on an occupied tile the reason is still on screen 4 s after the finger lifted; the chip's "x" empties the hand |
| MT-06b | The same at every other size tested: a tablet upright, a narrower phone sideways, a phone upright | Container rules for narrow windows in `App.module.css` and the panel style sheets: below 64 rem the time control and the bell leave the top row, the goals fold to one pill that overlaps nothing, the status cluster wraps; the dock scrolls sideways inside the window when it is narrower than its buttons; the inspector is never wider than the window. The layout check gets three more sizes (667 x 375, 834 x 1194, 375 x 667), and all four touch sizes are checked again with a draft standing (the bar and the chip of MT-05) | MT-05, MT-06a | 1 | The layout check, in the browser tier with `pnpm shot --game`. It resizes the one page it already has open; the four touch sizes cost about 5 to 10 s each, so under one minute in all (estimated from the existing check, not timed on the CI machine) |

**After its first step alone (MT-01 and MT-06a, 3 sessions):** on a phone held sideways
everything can be seen and tapped, also in a browser tab that shows 256 px of height. A
touch with a tool in hand still builds at once, and the view cannot be zoomed or turned by
touch.

**After this slice and nothing else, honestly:**

- **iPad held sideways:** playable from start to victory with fingers. The view moves,
  zooms and turns; nothing is built by accident; price and reason can be read. Still
  rough: close buttons of 28 px and time buttons of 40 x 36; about thirty explanations that
  exist only on hover; the guide speaks of keys and mouse buttons; a draft is corrected by
  tapping again, not by dragging; a pinch moves in steps; people are hard to hit.
- **iPad held upright:** the same, with the top bar on two rows. Not designed, but whole.
- **iPhone held sideways:** everything can be reached and nothing harms, but it is not
  good. The one-line status and the dock take about 120 px of height: that leaves about
  255 px of map in a window of 375 px (a small phone with its full height) and about 130
  px in a browser tab that shows 256 px, as on the first phone it was looked at on
  (estimates, nothing is built). The letter's text scrolls above its buttons; text is 12
  to 14 px. A patient player can finish mission 1. In a browser that shows less of the page
  than it reports, the dock stays hidden whatever the page does; there the home-screen icon
  or Safari is the answer (section 13).
- **iPhone held upright:** contained and cramped: wrapped status, a dock that scrolls,
  five tiles of map across. It stays so until MT-19 replaces it with the "turn" screen.
- **Unknown until MT-00:** whether the game draws correctly and fast enough on these two
  devices at all. The slice does not depend on the answer, except for the first row of the
  table in section 2.

## 4. Mouse and finger on one machine

The mechanic is chosen for each gesture from the pointer event's own kind (`touch`, `pen`,
`mouse`); the device's name is never asked. A pen follows the finger's rules. A trackpad
attached to a tablet reports itself as a mouse and gets hover, the ghost at the pointer and
click-and-build. A laptop with a touch screen gets drafts for its touches.

When the kind changes while something is under way:

| Situation | Rule |
|---|---|
| A draft stands, and a mouse moves over the map | The draft stays. No second ghost follows the mouse while a draft stands |
| A draft stands, and the mouse clicks the map | The click points, as a tap would: it moves the draft or sets its end. It does not build. A draft is finished the way it was begun: by OK (or Enter), or thrown away by discard (or Escape, or the right button) |
| The draft is resolved | The next mouse click is click-and-build again; the next tap makes a draft |
| A mouse drag is under way (button held), and a finger touches | The touch is ignored until the button is released (one gesture at a time, as today) |
| A hover ghost follows the mouse, and a finger taps | The hover ghost goes when the tap comes; the tap makes a draft |
| A finger drags a knob, and a mouse button is pressed | The mouse press is ignored until the finger lifts |
| Chrome that depends on the input | The draft bar shows whenever a draft stands. The zoom buttons show after the first touch and stay for the session. Key caps show after the first key press and stay |

Nothing in this table can spend rings without OK or a mouse click made with no draft
standing, which is the property the tests of MT-04 hold.

## 5. The packages after the slice, in order of what the player gains

**Step 1: the tablet is good (17 sessions).**

| Id | The player gets | What is built, and where | Needs | S | Proof |
|---|---|---|---|---|---|
| MT-07 | Buttons a finger can hit, and every explanation without hover | Target sizes as theme tokens (48 px for what is pressed often, 44 px for the rest, 8 px apart) applied to close buttons, time control, bell, pills, inspector actions; hover styles only where the device can hover; a tap on a status item, the Year Ring or a goal opens its note (the pattern exists for purse and people); labels on dock buttons; key caps hidden until a key is pressed; the guide's and hints' sentences for touch in `packages/content/text`, both languages | slice | 3 | Layout check: no control under 44 px at the touch sizes. Text test: every key that names a key or a mouse button has a touch twin. Emulated check: each former hover text is reachable by taps |
| MT-08 | A draft is adjusted by dragging; zoom follows the fingers | Knobs: round handles of 48 px beside the tile they move (`toolMachine.ts`: `grab`; anchors in the preview; drawn by the view adapter); "flip bend" and "turn" as buttons of the bar; live scale during a pinch, settling on the nearest of the six steps (`packages/render-babylon/src/game/camera.ts`, `viewPort.ts`); the view inset, so that zoom buttons and "show me" aim at the free part of the map | slice | 3 | Tool-machine tests for `grab`. Camera test: any pinch ends on a step. Device check: the knob is not under the finger |
| MT-09 | People can be tapped; the inspector closes easily | A wider reach for people when the pointer is a touch (`peopleLayer.ts`, a view tunable); "also here" chips at the top of the inspector; a tap on empty ground with no tool closes the inspector | slice | 1 | Picking test with a touch radius. Emulated check: a townsperson is selected by a tap within the reach |
| MT-10 | The tablet held upright has its own arrangement | The second arrangement of the wide shell (proposal 6.2): time control at the lower left, dock on a row of its own, inspector as a wider, lower drawer | MT-07 | 1 | Layout check at 834 x 1194 and 656 x 944, with pictures |
| MT-11 | The town survives a switch to another app; the picture has presets; an idle town spares the battery | The touch side of M1-30: preset values for tablet and phone, the screen kept awake while the town runs, and a check that switches away and back | **M1-30** | 1 | The forced context loss of M1-30. Device check: step 5 of the sheet |
| MT-12 | The game on the home screen; a copy of a town can be sent and brought back | A short card "add to the home screen" for iPhone and iPad (there is no install prompt there); "keep a copy" through the system's share sheet with a plain download as fallback; "bring a copy back" through a file field; the swipe "back" closes the top layer instead of leaving. The wording about storage waits for the accounts design (section 6) | **M1-38, M1-39** | 2 | Emulated check: export, clear, import gives the same state hash. Device check: the copy arrives in Files and comes back |
| MT-13 | (for the builders) Touch is checked like everything else | A touch run in `tools/shots` (emulated tablet and phone, touches only, local); a touch persona and the touch rules of the playtest protocol (texts in `spec-corrections.md`) | slice, M1-51 | 2 | A dry run of the persona gives a report with pictures |
| MT-14 | A tablet round with a person | A session of an hour on the iPad from the home-screen icon; a touch persona round in emulation; fixes | MT-07..13 | 4 | Notes and triage committed; no open defect that blocks play |

**Step 2: the phone held sideways is good (21 to 24 sessions).**

| Id | The player gets | What is built, and where | Needs | S | Proof |
|---|---|---|---|---|---|
| MT-15 | (for the builders) Every panel is written once and framed twice | Bodies split from frames in the inspector, dock and tray, Herald, status cluster, guide and letter (`packages/ui/src/components`); a test lists the panels of both shells | MT-07; **before M2-19** | 4 | Existing panel tests pass on the bodies; pictures of the wide shell do not change |
| MT-16 | The phone's own screen: two clusters under the thumbs, sheets, and a screen that follows what the player does | The handheld shell (proposal 6.3): Build and Clear at the lower left, camera, bar and OK at the lower right, pause and speed and bell at the top right; the build sheet; the reading sheet for inspector, log and letter; the three states watching, placing, reading; a mirror setting for left-handed players; places kept for sound, sign-in and sync state (sections 6 and 7) | MT-15 | 6 | Layout check at 826 x 256, 667 x 375 and 814 x 380: panels cover under 20 % of the window while placing. Emulated check: mission 1's first hour of actions by touch |
| MT-17 | Date, river, purse and mood at a glance; details on a tap | The compact Year Ring (44 px) and the status sheet that carries the full ring, the forecast, the purse lines, arrivals and departures and the goals; in the handheld shell they take the place of the one-line status of MT-06a | MT-15 | 2 | Component tests; the sheet shows every value the wide cluster shows |
| MT-18 | News and guidance without a standing bar | One Herald card at a time, the rest behind the bell's count; a new guide step arrives as a card and rests behind the bell; the letter as a reading sheet with its button always in view | MT-16 | 2 | Emulated check: warnings stay until dismissed; the letter's buttons are in the window at 826 x 256 and 667 x 375 |
| MT-19 | A phone held upright says what to do | The "turn the device" screen with the town's name and date; the town pauses under it; turning and resizing while playing keep the draft and the open sheet. On an iPad in a narrow split window the same screen asks for a wider window | MT-16 | 1 | Emulated check: turn with a draft standing, turn back, the draft is there |
| MT-20 | The town runs smoothly on the phone | By the result of MT-00: at least presets and 30 frames a second by default; at most the split of instanced meshes by map region (`packages/render-babylon`) and fewer townspeople on a phone (a view tunable, no rule) | MT-00, MT-11 | 1 to 4 | The spike's base scene on the iPhone: 95 % of frames within 33 ms, also after 15 minutes |
| MT-21 | Installing and first start on the phone | The home-screen card and the first-run order on a phone. Waits for the accounts design | MT-12; accounts design | 1 | Device check |
| MT-22 | A phone round with a person | A session of an hour on the iPhone; persona round in emulation; fixes | MT-16..21 | 4 | Notes and triage committed |

**Sum:** check 1, slice 11, step 1 17, step 2 21 to 24: **50 to 53 sessions** optimistic
(65 to 69 realistic). Counted from the start of the slice: the first result, a phone on
which everything can be seen and reached, is 3 sessions away; the whole slice 11; a good
tablet 28.

**Lasting cost.** After MT-07 every interface task carries targets, no-hover and a touch
picture: about a tenth more. After MT-15 every new panel needs a handheld frame: about
half again on the interface tasks of M2 to M5. Both are estimates.

## 6. Identity and travel of saves

The owner chose accounts with cloud saves, so that one town travels between devices and
players are kept apart. That lifts NG2, NG3 and FR-SAVE-15 and is analysed elsewhere. This
plan assumes it will come and designs none of it.

**What the touch work provides for it:**

- A place for sign-in and for the sync state in both shells: in the wide shell the menu
  and the title screen; in the handheld shell the menu sheet, and one small mark in the
  status sheet ("sent", "not sent yet", "no network").
- Fields that the on-screen keyboard and the system's password and passkey sheets can
  serve: in the upper half of the window, text of 16 px or more, ordinary form fields with
  their purpose declared, never drawn on the map canvas.
- The system's sheets cover the page and may hide it: the town is saved when the page is
  hidden (it is, by `D_save_cadence`) and is intact on return.
- In the saves sheet a row has room for where the town lives (this device, the server,
  both), when it was last sent, and a conflict mark.
- With no network the town plays on from the device's copy and the mark says so; play
  never waits for the network (FR-OFF-01 stays).
- "Keep a copy" through the share sheet (MT-12) works before accounts exist and without
  one.

One fact for the accounts line, to be confirmed by MT-00: on an iPhone and an iPad the
browser tab and the home-screen app are expected not to share storage, so a sign-in or a
town made in one may be absent in the other.

| Packages | Under accounts |
|---|---|
| The slice, MT-07 to MT-11, MT-13, MT-15, MT-17 to MT-20 | Independent |
| MT-12 | The share-sheet copy and the home-screen card are independent. The storage notice and the first-run order ("install first, or keep a copy") wait: with cloud saves the advice changes |
| MT-16 | Independent, but keeps the places named above empty and reserved |
| MT-21 | Waits |
| The saves sheet's contents | Belong to the saves and accounts lines; the touch track gives the frame only |

## 7. What three other lines of work need from the touch side

- **Voiced lines for the letter and the Herald.** Sound can start only inside a tap on
  these devices: the first tap of the title screen (or the letter's "begin" button until a
  title exists) opens the audio context, and it is resumed after the page was hidden or a
  call came. The phone's mute switch may silence everything, so each voiced line keeps its
  text (FR-AUD-01, `D_voice_single`). A mute control within thumb reach: in the handheld
  shell at the top of the bell's sheet. `D_voice_in_game` has since settled the rest: the
  recordings of mission 1 ship as 1.7 MB, are fetched when first needed and kept for
  offline play (assumption A8 is answered that way), and a line that is due before the
  first tap waits with its words on screen. What is left for the touch track: the voice
  button must reach target size (MT-07) and get its place in the handheld shell (MT-16),
  and the device check has a sound step.
- **Title screen, saves screen, manual saves with a name.** The title's first button is
  the tap that opens sound and asks for storage protection. The name field is filled in
  advance (town, year, season), stands in the upper half, has text of 16 px. Both screens
  are bodies with two frames once MT-15 exists; before that, the wide frame only. Export
  goes through the share sheet (MT-12). Rows of 48 px; deleting asks first (FR-UI-12).
- **Three new goods chains (documents only for now).** Nothing to build. When their
  buildings arrive: more cards per category, which the build sheet carries as a scrolling
  list; and a building that stands idle for a season (sun-drying) must say why in the
  inspector's first line and in the draft bar before it is placed, because no hover text
  can say it.

## 8. Changes to the proposal made by this plan

- **The long-press stroke is dropped**, and so is the long press on a control. FR-A11Y-06
  forbids only a *required* timed input, so an optional one would be allowed. It is dropped
  for two other reasons: on the map it would give one finger a second meaning that differs
  only by time, against "one finger on open ground always moves the view"; and on these
  devices a long press already belongs to the system (callout, selection, lifting an item
  on the tablet). No long press and no double tap has a meaning in the game (FR-TCH-09).
- **Haptics are dropped.** The browser engine of the two devices offers none to a page
  (not checked here). The idea returns if Android is ever checked.
- **Six zoom steps** come from `D_zoom_closer`, from the camera section of
  `docs/style-guide.md` and from `ZOOM_STEPS_PIXELS_PER_UNIT` in
  `packages/render-babylon/src/game/camera.ts`. The PRD (9.3, FR-UI-08), the architecture
  and roadmap rows M1-27 and M1-32 still say four; `spec-corrections.md` aligns them.
- **A defect, not of touch:** `D_zoom_closer` and the style guide give 36 px per unit as
  the default, but a new town opens at 54. `FIRST_ZOOM_STEP = 2` in
  `apps/game/src/game.ts` counts from the nearest step (`viewAdapter.ts`), and two nearer
  steps were added since. The same counting is used for the camera kept in a save, so a
  change of the step list shifts what a saved zoom means. To fix or to record as wanted
  (the owner asked for a closer view in that decision); MT-08 must not build on it before.

## 9. Later, if asked: the phone held upright

A full upright design (proposal 6.4: reading at the top, acting in the lower third, bottom
sheets with three heights, a tall version of every wide screen) is about ten sessions on
top of this plan and a further quarter on every later interface task. It is not planned.
MT-16 does not close it off: the handheld shell's sheets and clusters are the same parts.

## 10. Risks

| Risk | Early sign | Answer |
|---|---|---|
| The engine of iPhone and iPad fails the baked figure animation or the save compression | MT-00, first step | Row 1 of the table in section 2; the save format already falls back when compression is absent |
| A phone cannot hold 30 frames a second | MT-00 | MT-20 at full size, in front of MT-16 |
| "Tap, look, OK" feels slow | MT-14 | Assumption A5: a second tap on the same tile as OK, as a setting |
| 256 px of height (a phone's browser tab) is too little for the Council pages to come, and 375 px is little | First Council page in the handheld frame | Those pages get a list shape for the phone; counted in the lasting cost |
| A browser tab on a phone has less height than the installed app, and may show less than it reports | Seen on 2026-12-24: 826 x 256 CSS px shown of about 378 reported (section 13). MT-00, steps 1 and 4, for the other browsers | The layout check has 826 x 256 as its first touch size (MT-06a); the page follows the visible viewport (MT-01); the home-screen app is recommended |
| The two shells drift apart | A panel exists in one only | The test of MT-15 |
| M2 interface tasks start before MT-15 | M2-19 opened | See section 11 |
| The accounts design changes the title, saves and first-run screens | Its first draft | MT-12 and MT-21 keep those parts open |

## 11. Dependencies on M1 and M2

- **Needed by both tracks, done once, in M1:** M1-30 (picture presets, drawing less when
  idle, context loss). It is an M1 task already and is not built yet; the touch track only
  asks that it is done before MT-11 and MT-14, and adds its own values and check in MT-11.
- **From M1, as they are:** M1-32 and M1-35 (router, tools: built), M1-38 and M1-39 (title,
  saves, settings, installed app: MT-12 waits for them), M1-50 (the layout check: built),
  M1-51 (playtest kit: built).
- **The M2 task that gets dearer if the split waits: M2-19**, the Council's frame with its
  first pages. Built on the split (MT-15) it is nine bodies and two frames; built before,
  it is taken apart again together with M2-20 and M2-21.
- **M2 tasks that change in content, not in order:** M2-17 (the lens wheel "under the
  pointer" and "exact value on hover" need a touch way), M2-22 (tooltips and reflow absorb
  FR-TCH-08 and FR-TCH-11), M2-23 (sound opens on the first tap; mute in reach).
- **Nothing in M1's exit criteria refers to the touch track.**

## 12. Assumptions that wait for the owner

Each is marked with the same letter where it appears in `spec-corrections.md`.

| | Assumption | If the answer differs |
|---|---|---|
| A3 | Adding the game to the home screen is the recommended way on iPhone and iPad; a browser tab still works | If a tab must be equal: the handheld layout is fitted to the tab's lower height; MT-21 grows by one session |
| A5 | OK is the only way to commit a draft. A second tap on the same tile as OK is not built | One session inside MT-08, as a setting, off by default |
| A7 | The Mac stays the first device of the wide shell; the iPad is the first among touch devices | If the iPad leads: the wide shell's defaults (dock place, opening zoom) follow it; MT-10 grows |
| A8 | Answered by `D_voice_in_game`: voice is fetched for a mission when first needed and kept, not with the first load. Music is assumed to follow the same way | If music loads all at once: the first load on a mobile network grows by its size |
| A9 | The exact iPhone and iPad models are written down in MT-00 and named in the performance contract | none |
| A10 | The opening zoom is 54 on tablets and the Mac, 36 on phones | Follows the decision on the defect in section 8 |
| A11 | Touch is part of release 1.0: the exit checklist gets a touch line (EX-13) | If touch follows 1.0: EX-13 and the track's place before M6 are dropped; nothing else changes |

## 13. First pictures from a real phone, 2026-12-24

Two screenshots of the live game on a phone held sideways, taken in a browser tab: one at
the start of a town with the Council's letter open, one on day 3 with the letter closed.
They are not kept in the repository; this section describes them. Marks: **[picture]**
measured in the screenshots; **[run]** reproduced in emulation on a build of main
(28b8c89); **[inferred]** concluded from the two, not checked on the device.

**The device and the browser, as far as the pictures tell.** The screenshots are 2868 x
1320 px. Every panel in them is three times its emulated size, and positions agree within
one CSS pixel, so one CSS pixel is three device pixels and the screen is 956 x 440 points
[picture]. The build is an earlier one than main: it has no menu button yet [picture].
The browser is not Safari by its looks: an address bar across the top and a column of
browser buttons down the right side. Which browser it is, is not known. Every browser on
this kind of phone is expected to use the system's engine (not checked).

**What they show [picture].**

| | Seen | Analysis | Fixed by |
|---|---|---|---|
| 1 | The game has a strip of the screen: 2478 x 768 px, that is 826 x 256 CSS px, 86 % of the width and 58 % of the height. Around it: the browser's bar above (62 points), its button column at the right (68), a band beside the camera island at the left (62), and two bands above (54) and below (68) the game. All three bands have exactly the page's own background colour, `#2b241c` (`apps/game/src/style.css`, line 7) | Partly predicted: the proposal (2.1, section 3) named the missing `viewport-fit`, the `100vh` box and "bars and cut-outs cannot be seen in emulation". Not predicted: a visible height as low as 256 px; every size tested was 375 px high or more | The band beside the island: MT-01. The other two: see "the bands" below |
| 2 | The goals pill lies over the pause button in both pictures. On day 3 the letter chip at the far right is cut by the edge: 21 of its 40 px show. The bell is whole in both. On main today the row is one button longer [run]: with the letter open the menu button is the one cut (21 of 40 px), and once the letter is closed the chip is cut and the menu button drops under it, cut as well | Predicted as measured: proposal 2.1, the 814 x 380 run | MT-06 |
| 3 | No build dock in either picture | Not predicted in this form: in every emulated window the dock was inside. The cause is the next paragraph | MT-01, if the browser reports its visible height; see below |
| 4 | The letter starts 80 px down, covers the lowest fifth of the status cluster and runs through the lower edge of the strip; its "listen" and "begin" buttons are not in sight; the guide's strip lies behind it. Its close button is in sight | Predicted in kind (proposal 2.1: on a phone sideways 181 of the letter's 447 px show, the button needs a scroll); worse here | MT-06 (the letter keeps its buttons in view), then MT-18 |
| 5 | The status cluster is 91 px high, 36 % of the visible height. The text is not enlarged: every size equals the emulated one; the window is small | Predicted: proposal 2.1 and 6.3 ("no bar spans the window") | The compact arrangement below, then MT-16 and MT-17 |
| 6 | The map, the terraces and a tree are drawn | First evidence that the view draws in this engine. No resident is in the pictures yet, so the question of the baked figures (section 2, row 1) stays open | MT-00, step 1 |

**The page is laid out for more than is shown [run].** With a window of 826 x 256 the
emulation does not look like the pictures: the dock is partly in view (31 of its 54 px) and
the letter is 64 px tall. With a window of 826 x 378 (the screen's 440 points less the
browser's bar), looking at the top 256 px only, it matches both pictures: the letter at the
same place with the same line of text at the cut, the guide behind it, the pill over the
pause, the same button cut at the right, no dock (it stands at 314 to 368 px). The letter's
height follows the window's, and below a layout height of 368 px its lower edge would be
in sight; it is not. So the page was told a height of at least 368 px, most likely the 378
under the browser's bar [inferred], and its lowest 122 px, with the dock, today's voice
button and the end of the letter, are not shown. Two things differ from the pictures, both
because main is a later build: the menu button, and the place of the bell while the letter
is open.

**The bands [inferred].** The page sizes the map as `100vw` by `100vh`
(`apps/game/src/style.css`, lines 11 and 12) and the interface as a fixed box with
`inset: 0` (`packages/ui/src/components/App.module.css`, lines 7 and 8). Both take the
height the browser states. Here the browser seems to state the whole area under its bar,
while it shows the page moved down by 54 points and keeps 68 points free at the bottom.
The lower band is exactly as high as this browser's button column is wide (68 points),
which points to a margin the browser sets itself around the page [picture]. The
bands carry the page's background colour because that is what the system's web view paints
where it draws no page. So the bands above and below are most likely this browser's own
arrangement, not a fault of the page; the page's part is that it trusts the stated height.
Only the band beside the island is the page's to remove (`apps/game/index.html`, line 5:
no `viewport-fit=cover`). None of this is checked on the device.

**The check that settles it** (now in `device-check-ru.md`, steps 1 and 4): the spike page's
first line on screen, `scene base` and two numbers (`apps/game/src/overlay.ts`, line 36),
is the map's size as the page was told it, times 1.5. In the same browser, `1239x567` means
the page was told 378 px of height and the browser hides part of it; `1239x384` means it
was told 256 and the reading above is wrong. The same two pictures in Safari, and from the
home-screen icon, say whether the strip belongs to this one browser.

**What changes in the plan.**

- **A smaller first step, "see and reach" (3 sessions).** After it everything can be seen
  and tapped in a window like the one measured (826 x 256 CSS px at three device pixels);
  building is still as unsafe as today until MT-02 to MT-05.
  - *MT-01 as it is (1 session)*, with two additions: the box of map and interface follows
    `window.visualViewport` and not the stated window; and with `?debug=1` the page writes
    on screen the sizes the browser reports (window, visual viewport, safe areas), so that
    one screenshot from a device answers what took this section to infer. If this browser
    reports the stated height there too, the dock stays hidden in it, and the answer is the
    home screen or Safari (assumption A3), not more work on the page.
  - *The low-window half of MT-06, now MT-06a (2 sessions)*: for windows under 500 px of
    height a compact status (one line: ring, purse, people, mood; no second lines and no
    caption under the time control), so that status, pill, time control, bell, letter chip
    and menu are inside a row of 826 px with nothing on top of another; the guide starts as
    its small button; the letter is as high as the window allows and keeps "listen" and
    "begin" in a footer that does not scroll. This is a plain forerunner of MT-17, in the
    wide shell. The bound is 500 px, the same as the handheld window class of FR-TCH-01,
    so that the full height of a phone held sideways (440 points on the screen measured)
    gets the same arrangement as its browser tab.
- **The slice is 11 sessions and in a new order:** the step above (3), MT-02 to MT-05 (7),
  the rest of MT-06, now MT-06b (1: tablet upright, the phone upright, the other sizes).
  The extra session is the compact status, which the slice did not have. The track is 50
  to 53 sessions optimistic, 65 to 69 realistic; sections 3 and 5 and the roadmap rows in
  `spec-corrections.md` carry these sizes.
- **The smallest phone window is lower than planned.** The layout check gets 826 x 256 as
  its first touch size; FR-TCH-01 starts the handheld shell at 560 x 250 instead of 560 x
  300 (changed in `spec-corrections.md`). MT-16's clusters do not span the window and hold
  at this height; its sheets are designed for 256 px, not 375.
- **"After the slice" for a phone sideways (section 3) was too kind** for this browser: with
  256 px, today's status and dock would leave about 90 px of map between them. With the
  compact status that becomes about 130 px (an estimate, nothing is built). It stays
  "reachable, not good" until MT-16.
- **Assumption A3 gains weight.** From the home-screen icon the page is expected to get the
  whole 440 points of height, against 256 in this tab (not checked). The card of MT-12 is
  worth more on a phone than the plan assumed.
- **Which containers are checked.** On the phone: Safari's tab and the home-screen app.
  Other browsers of the phone share the engine but arrange their own bars; they are "should
  work", with these pictures as the first evidence of how they differ.
- **The pictures are of one browser and one earlier build.** Whatever is said here about
  main rests on emulation, and whatever is said about the browser's reasons is inferred.
