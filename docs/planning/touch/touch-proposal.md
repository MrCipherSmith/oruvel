# Touch play: how the game behaves on phones and tablets today, and what a touch version should be

> Status: analysis and proposal, step 1 of 2. It changes no code and no other document.
> Step 2, after discussion, turns it into a work plan and into exact corrections to the PRD,
> the roadmap, `decisions.md` and `tech-bestpractices.md`. Section 11 lists where those
> corrections would fall.
>
> **Later note.** Step 2 is written: `touch-plan.md`, `spec-corrections.md` and
> `device-check-ru.md` in this folder. Where they differ from this document they win. The
> owner chose level 2 for an iPhone and an iPad. The plan drops the long press (7.3, 7.4,
> 7.7) and the haptics (7.8), cuts a first slice in front of the packages of section 10
> (ten sessions at first, eleven since the first pictures from a real phone; plan, section
> 13), and renumbers those packages as MT-00 to MT-22 (MT-06 in two parts).
>
> How to read the marks. **[run]**: seen by running the built game in device emulation
> (section 1). **[read]**: taken from the code or the specification, not run. **[recall]**:
> how a platform behaves as far as general knowledge goes; not checked in this session and
> to be confirmed on a real device before anything is built on it.

## 0. Summary

**Today.** The game was specified for one Mac with mouse, trackpad and keyboard (PRD NG5,
`D_non_goals`). On a touch device it loads and draws, and one finger can move the view. Almost
nothing else works as a player would expect:

1. **The layout needs about 1,000 px of width.** On every phone, upright or sideways, and on
   tablets held upright, controls lie outside the window or under another panel. On a phone
   held upright the player cannot pause, change speed, open the Herald's log, clear a
   building or take a placement back. On a phone held sideways the panels cover half of the
   window. Only a tablet held sideways has everything in reach. [run]
2. **The camera cannot zoom or turn by touch on any device.** A pinch does nothing but drag
   the view by its first finger, and there are no buttons for zoom or for the quarter turn.
   [run]
3. **With a tool in hand every touch builds.** A tap places a building or clears one at
   once, with no preview before it. A finger that tries to move the view lays a road. A pinch
   lays a road too. There is no way to put a tool down except two taps on its dock button.
   [run]
4. **Everything that the pointer used to tell is lost.** Price, reach and the reason for a
   refusal are shown only while the finger is down, and beside the finger, where the hand
   lies. The refusal message is removed the moment the finger lifts, so it is never read.
   About thirty pieces of text exist only as hover tooltips. The guide explains keys and
   mouse buttons. [run]
5. **Touch devices bring a second browser engine and a harder life for saves and the
   picture.** On an iPhone or iPad practically every browser runs the system's engine
   (the one Safari uses), which the specification treats as secondary (`D_browser`,
   REN-S4). Storage rules, installing, sound, full screen and the loss of the graphics
   context all differ there. None of this can be judged in emulation. [recall]

**Proposal.** Not a narrower copy of the desktop screen, but three changes of kind:

- **Mechanics: "look, then commit".** On touch, a gesture never builds. A tap points; it
  makes a *draft* that stays on the map after the finger has lifted, with its price, its
  reach and its reason in a fixed bar and with round knobs to adjust it. One button builds
  it, one discards it. One finger on open ground always moves the view; two fingers zoom
  and move it; turning has buttons. Nothing depends on hover, on a key, on a long press or on
  a double tap.
- **Two shells over the same parts.** A *wide* shell for the Mac and for tablets (the
  arrangement of PRD 9.1, with larger targets and a reflow for tablets held upright), and a
  *handheld* shell for phones with its own arrangement: controls in two clusters under the
  thumbs, panels as sheets, and a screen that changes with what the player does (watching,
  placing, reading).
- **The same game underneath.** The simulation, the content, the commands and the save
  format do not change. The work sits in the input router, the tool state machine, the
  camera and the interface.

**Recommended scope: level 2 of section 10**, built in two steps. First the touch mechanics
and the tablet (both orientations); then the handheld shell for phones held sideways. A
phone held upright gets a short "turn the phone" screen until the owner decides on level 3.
Rough size: 29 work sessions for the first step and 25 for the second (optimistic; times
1.3 for a realistic figure, by the roadmap's own rule), plus a lasting surcharge on every
later interface task. The first task of all is a measurement on the owner's real devices,
because it can change this recommendation.

## 1. Method

- The game was built in this worktree (`pnpm assets`, `pnpm build`) and served from
  `apps/game/dist/web` by a small local server. A headless Chromium was driven through its
  automation interface, with software drawing, as the project's own browser checks do.
- Eight runs with touch enabled, no mouse, and the device's own pixel ratio and user-agent
  string from the tool's device descriptors: a small phone (375 x 667) and a large phone
  (430 x 739) upright; the same two sideways (667 x 375 and 814 x 380); two tablets upright
  (656 x 944 and 834 x 1194) and sideways (944 x 656 and 1194 x 834). Sizes are CSS pixels
  of the window, after the browser's own bars.
- Each run opened a new town (`?debug=1&new=1&sw=0`), read the read-only debug handle
  `window.__game`, measured every control and panel in the page, and played a fixed script
  with synthetic touches: close the letter, pause, move the view, pinch, double tap, open
  the roads tray, draw a road, try to move the view with the tool in hand, pinch with the
  tool in hand, undo, draw house lots, place a food stall with one tap, tap the same tile
  again, put the tool down, select the stall, clear it, open the Herald's log.
- A second script loaded the reference and stress scenes of the M0 spike
  (`?debug=1&scene=base`, `&scene=stress`) at phone, tablet and desktop window sizes and read the
  draw-call and triangle counters.
- Pictures: three contact sheets in this folder,
  [`today-phone-portrait.png`](today-phone-portrait.png),
  [`today-phone-landscape.png`](today-phone-landscape.png) and
  [`today-tablet.png`](today-tablet.png). The pink shape in the road pictures is
  drawn by the test to show where a finger would lie. Pictures under `docs/` are outside
  the folders the origin check covers (as those of `docs/m1/`), so they have no origin
  records.
- The probe scripts are not part of the repository. Section 10 proposes to add a touch run
  to `tools/shots` as one of the first work packages.

## 2. The game on touch devices today

### 2.1 Layout by device class [run]

"Covered" is the share of the window where a touch lands on a panel and not on the map.
"Outside" counts controls that lie partly or wholly outside the window.

| Class | Window | Covered while playing | Controls outside | Pause, speed | Herald log | Clear | Undo | Inspector |
|---|---|---|---|---|---|---|---|---|
| Small phone upright | 375 x 667 | 27 % | 17 of 23 | out of reach | out of reach | out of reach | out of reach | outside the window |
| Large phone upright | 430 x 739 | 26 % | 15 of 23 | out of reach | out of reach | out of reach | out of reach | outside the window |
| Small phone sideways | 667 x 375 | 55 % | 7 of 23 | out of reach | out of reach | works | out of reach | outside the window |
| Large phone sideways | 814 x 380 | 49 % | 1 of 23 | pause lies under the goals pill | works | works | works | cut by the edge; its close button is outside |
| Tablet upright | 656 x 944 | 22 % | 8 of 23 | out of reach | out of reach | works | out of reach | outside the window |
| Tablet upright | 834 x 1194 | 15 % | 1 of 23 | pause lies under the goals pill | works | works | works | cut by the right edge |
| Tablet sideways | 944 x 656 | 25 % (37 % with the inspector) | none | works | works | works | works | works |
| Tablet sideways | 1194 x 834 | 16 % (23 % with the inspector) | none | works | works | works | works | works |

What lies behind the numbers:

- The top bar is one row of fixed-width parts: the status cluster (547 px), the goals, the
  time control (176 px), the bell and the letter chip. Below about 1,000 px the right-hand
  parts slide out of the window; the dock (499 px wide) does the same below about 520 px.
  The root clips them, so there is nothing to scroll to. The existing rule for narrow
  windows (`D_drag_gives_up`: layout holds from 1024 x 640) ends where tablets held upright
  and phones begin. [run] [read]
- Between about 800 and 1,000 px the goals pill overlaps the first segment of the time
  control, so the pause button is in the window and cannot be touched. [run]
- On phones held upright the low "covered" figure is not good news: it is low because most
  of the interface is outside the window.
- On phones held sideways the status cluster (91 px), the guide line (97 px) and the dock
  (54 px) take 242 px of a height of 375. The Council's letter shows 181 px of its 447 px;
  its button is reached only by scrolling the letter. Its 28 px close button and a tap on
  the map do close it. [run]
- No part of the layout knows about a notch, rounded corners or the system's home bar: the
  page declares no `viewport-fit`, uses no safe-area insets, and sizes the map canvas with
  `100vh`, which on phone browsers is taller than the visible window while their bars show.
  [read] The emulation has no such bars, so the effect was not seen.

### 2.2 Size of touch targets and of text [run]

- 8 to 11 of the 23 to 27 visible controls are smaller than 44 x 44 CSS px, the smaller of
  the two common platform recommendations (44 points in the guidance for iOS, 48
  density-independent pixels in the guidance for Android; the web accessibility guidance
  asks for at least 24 and recommends 44). None is under 24.
- The small ones: the close and dismiss buttons of the guide, the inspector and the letter
  (28 x 28); the four segments of the time control (40 x 36); the bell and the letter chip
  (40 x 40); the goals pill (36 high); the letter's "begin" button (86 x 32). From the
  style sheets, not seen in these runs: the dismiss button of a Herald card (24 x 24) and
  the inspector's action buttons (32 high). [read] Dock buttons are 44 x 44.
- Text: 14 px for body text, 12 px for secondary lines, 10 px for key caps. Five or six key
  caps (`1`..`9`, the card letters, the undo chord) are printed on a device with no keys.

### 2.3 What a finger can and cannot do [run]

The same on all eight runs unless a class is named.

| Action | Result today |
|---|---|
| Move the view, no tool in hand | Works: one finger drags the ground. |
| Zoom | Impossible. A pinch left the figure height at 27.4 px before and after; the view only slid by the first finger's movement (0.65 tiles). There is no zoom button. The view stays at the opening step for the whole session. |
| Turn the view | Impossible. No button exists; turning is on keys Q and E only. The PRD's input table promises on-screen buttons (9.3), which are not built. |
| Double tap | Selects the tile twice. No zoom of the map or of the page on the map surface. |
| See what a tool would do before touching | Impossible. With a tool in hand and no finger down there is no ghost, no price and no reach: the preview follows a pointer that a touch screen does not have. |
| Draw a road | Works mechanically: the path follows the finger and is built when the finger lifts. The finger covers the end of the road. The price appears 16 px right of and 20 px below the touch point, under the hand; on narrow windows a clamp throws it to the far side of the window. |
| Draw a rectangle of house lots | The same. Two lots were laid by a drag of three tiles. |
| Place one building | One tap builds at once (the stall: 25 rings gone), on the tile under the finger, with no preview and no question. |
| Move the view with a tool in hand | Impossible, and costly: a one-finger drag meant to move the view laid a road (15 rings). A pinch with the road tool in hand laid a short road too (3 to 6 rings). |
| Read why something was refused | Impossible after the tap. The game recorded the reason (`reject.building.occupied`), but the message was absent at 0, 100, 300, 800, 1,500 and 4,000 ms after the finger lifted. While the finger is down the reason stands beside it ("Something already stands here"). |
| Put a tool down | Two taps on its category button (the first reopens the tray, the second closes it and puts the tool down). No cancel control, no Escape, no right button. |
| Take a placement back | Works where the undo chip is inside the window (tablets sideways, the large phone sideways, the larger tablet upright). |
| Clear a building | One tap with the clear tool removes it at once; the question comes only for houses with residents, buildings in use and large areas (`D_clearing_undo`), as on the desktop. |
| Select a building | Works: a tap opens the inspector where the inspector fits. |
| Close the inspector | Its close button is 28 x 28; a tap on empty ground selects that tile instead of closing. |
| Pause, change speed | Works on tablets sideways only (see 2.1). |

Why, from the code [read]:

- `apps/game/src/input/router.ts` knows one pointer. A second finger is ignored on purpose
  ("a second pointer changes nothing"), zoom arrives only as a wheel event, and turning
  only as a key.
- A touch has no state "over the map with nothing pressed". The tool machine
  (`apps/game/src/tools/toolMachine.ts`) shows its ghost on `hover`, starts a gesture on
  `press` and builds on `release`. For a finger, press and release are one tap, so every
  tap is a finished gesture.
- When the finger lifts, the browser reports that the pointer has left the map. The game
  answers as it does for a mouse that moved away: the ghost goes, and a refusal "leaves
  with the pointer" (`tools/simPorts.ts`). That is the cause of the lost refusal message.
- The hint and the refusal message are placed from the pointer's position
  (`PointerHint.module.css`, `RefusalMessage.module.css`).

### 2.4 What exists only on hover or on a key [run] [read]

- **29 to 32 hover tooltips** (`title`): the date in words with the days to the next season
  and the forecast on the Year Ring; the purse lines; arrivals and departures; the mood
  steps; the state of each goal; the six steps of the guide; the names of dock buttons and
  of every icon button. FR-UI-06 asks for exactly these tooltips; a finger never sees them.
- **The name at the pointer** over the valley's entry and over a townsperson
  (`guidance.pointerAt`): shown while a mouse rests there.
- **The ghost with its price, the reach of a well on the ground, the outlined terrace
  steps, the hatched tiles on another level, the "would be cleared" highlight** (FR-UI-03,
  `D_view_tells_state`, `D_state_cards_count_now`): shown while a tool hovers.
- **Keys with no control on screen:** move the view (W A S D, arrows), zoom (`-`, `=`),
  turn (Q, E), turn the ghost (R), confirm (Enter), cancel (Escape), flip the bend of a
  road (Alt), next problem (P), pause and speeds (Space, Z, X, C have buttons), undo (has a
  chip), quick save, the lens wheel and the four screens that are not built yet.
- **Words.** The guide's first hint reads, in the Russian build: move the view with W, A,
  S, D and the arrows, drag the ground with the right mouse button, the wheel zooms. Dock
  tooltips end with "key 1" and so on.
- **People.** A walker or a townsperson is hit within 7 px, or 22 % of its height, to each
  side of its feet: a target about 14 px wide and 27 px high at the opening zoom, moving.
  A finger pad is three to four times as wide. [read]

### 2.5 The picture and the load [run]

Counts are real; times are not (software drawing).

| Scene | Window | Draw calls | Triangles | Pixels drawn per frame at the 1.5 cap |
|---|---|---|---|---|
| New town (mission 1, nothing built) | any | 12 to 14 | 28 thousand | see below |
| M0 reference scene (1,000 buildings, 300 figures) | desktop 1440 x 900 | 34 | 549 thousand | 2.92 million |
| the same | large phone upright | 31 | 543 thousand | 0.71 million |
| the same | large phone sideways | 34 | 549 thousand | 0.70 million |
| the same | tablet sideways 1194 x 834 | 34 | 549 thousand | 2.24 million |
| M0 stress scene (2,000 buildings, 600 figures) | all four | 31 to 34 | 1.08 million | as above |

- **The triangle count does not fall with the window.** A phone that shows a sixth of the
  town still submits the whole town, because one instanced mesh is culled as one object
  (already noted in `docs/engine-api-notes.md`). The 600 thousand triangle budget of REN-M13
  was set for an integrated laptop GPU.
- **A phone draws a quarter of the Mac's pixels**; a large tablet draws about three
  quarters. The pixel ratio is capped at 1.5 in code (`game.ts`), so a phone with a ratio of
  3 draws the map at half its native resolution in each direction; the interface, being
  DOM, stays sharp.
- Loss of the graphics context is not handled yet (REN-M14, NFR-REL-02, roadmap task
  M1-30). [read]
- The build is 4.2 MB in 131 files, about 1.1 MB compressed, all of it precached for
  offline play (INF-M5). No sound is in it yet: `packages/audio` is empty, and the voice
  recordings of mission 1 are 15 MB of source files that the build does not ship. [run]
  [read]

### 2.6 How much of the valley a small screen shows [run] [read]

A new town of mission 1 opens at 54 px per world unit, one step closer than the camera's
default of 36 (`D_zoom_closer`). Measured: one step of a tile is 38 px across and
22 px down the screen, so a tile's diamond is 76 x 44 px, about the size of a finger pad.

| Zoom step (px per unit) | Tile diamond | Phone upright (375 to 430 wide) | Phone sideways (667 to 814) | Tablet sideways (1194) | Mac (1440) |
|---|---|---|---|---|---|
| 120 | 170 x 97 | 2.2 to 2.5 tiles across | 3.9 to 4.8 | 7.0 | 8.5 |
| 81 | 115 x 66 | 3.3 to 3.8 | 5.8 to 7.1 | 10.4 | 12.6 |
| 54 (opening) | 76 x 44 | 4.9 to 5.6 | 8.7 to 10.7 | 15.6 | 18.9 |
| 36 | 51 x 29 | 7.4 to 8.4 | 13.1 to 16.0 | 23.5 | 28.3 |
| 24 | 34 x 20 | 11.0 to 12.7 | 19.7 to 24.0 | 35.2 | 42.4 |
| 16 | 23 x 13 | 16.6 to 19.0 | 29.5 to 36.0 | 52.8 | 63.6 |

"Tiles across" counts tile diamonds along the width of the window. Two things follow. A
phone held upright sees a strip five tiles wide at the opening step, which is too little to
plan a street. And at the two farthest steps a tile is smaller than a fingertip, so a tap
cannot name a tile reliably there.

## 3. What emulation cannot tell

All of the following must be measured or tried on real devices. The first work package of
section 10 exists for this.

| Question | Why emulation is silent | How to find out |
|---|---|---|
| Frame rate, heat and throttling on phone and tablet GPUs | Software drawing on a server; times mean nothing | Run the existing S1 harness (`?debug=1&scene=base&run=full`, `run=soak`) on the owner's devices: median, 95th percentile, 15 minutes of soak |
| Memory limits and loss of the graphics context | A headless browser is never put in the background or starved | Switch apps, lock the screen, take a call, return; watch for a black map (REN-M14 is not built) |
| The system engine of iPhone and iPad | The emulation is Chromium under another device's name. Baked animation in float textures, compressed saves, the storage rules and installing are all unverified in Safari's engine (architecture, "Not verified") | Smoke test on a real iPhone and iPad, if the household has them; the S3 persistence checklist repeated there |
| Storage eviction | Needs days of real time and a real install | The S3 idle check (8 days) on each platform (iOS, Android), in the browser tab and as an installed app |
| Whether a tab and the installed app share saves | Needs a real install | Play in the tab, install, look for the town |
| The browser's own gestures | Edge swipes for "back", pull to refresh, the system's home gesture, page zoom by pinch on a panel, the long-press callout. A synthetic pinch on a panel left the page scale at 1 in emulation, which proves nothing | Try each on a device, in the tab and installed |
| Dynamic bars and viewport units, notches, rounded corners, the home bar | The emulated window has no bars and no cut-outs | Look at the four corners and both edges in both orientations |
| The on-screen keyboard | Not emulated | Name a save (when that exists) and see what the keyboard covers |
| Sound unlocking, the mute switch, interruptions | No audio device, and no audio code yet | When the audio package exists |
| Thumb reach and fatigue; whether a finger hides the draft's knobs | No hands | A 30-minute session by a person, on each class |
| Battery use | No battery | Percent per 30 minutes at 1x and paused |
| First download over a mobile network | Local server | Time to a playing town on a throttled real connection; the size is in 2.5 |

## 4. Principles of the proposal

1. **A finger points; a button builds.** Nothing is built, cleared or paid for by the end of
   a gesture on the map. This removes accidents and gives the price and the reason a place
   to stand.
2. **One finger on open ground always moves the view**, with or without a tool. The player
   never has to ask which mode the map is in.
3. **Nothing needs hover, a key, a long press, a double tap, a twist or a second finger.**
   Each of these may exist as a shortcut where it is natural, and each has a plain way
   with one finger and no timing. This keeps FR-A11Y-06 ("no timed input, no
   double-click") and follows the accessibility guidance on pointer gestures: every
   multi-finger or path gesture has a single-pointer way, and an action fires when the
   finger lifts and can be given up before.
4. **The input kind is taken from each gesture, the layout from the window.** A pointer
   event says whether it came from a finger, a pen or a mouse. A tablet with a trackpad
   and keys then gets the desktop's mechanics at once, and a laptop with a touch screen
   gets the touch ones, with no sniffing of the device's name. (An iPad's browser reports
   itself as a desktop Mac by default, so the name would mislead. [recall])
5. **The screen follows what the player is doing.** Watching the town, placing, and reading
   are three different needs; on a small screen they get three different arrangements
   instead of one that serves none.
6. **The rules do not know.** No rule, tunable, command or save field changes for touch.

## 5. Devices, orientations and order

| Order | Class | Why here | What it costs |
|---|---|---|---|
| 1 | **Tablet sideways** (1,000 px wide and more) | The desktop arrangement already fits (16 % covered, all in reach). All the work is mechanics, which every later class reuses whole. Pixel load is close to the Mac's, so the M0 budget is a fair first guess | Gestures, the draft, camera buttons, larger targets, the page's plumbing. No new arrangement |
| 2 | **Tablet upright** (700 to 1,000 px) | One reflow of the same shell: the time control and the bell leave the top row. Cheap once class 1 is done | A second container rule and its pictures. The inspector as a wider, lower drawer |
| 3 | **Phone sideways** (560 to 950 wide, 320 to 430 high) | Same proportions as the wide classes, so later screens (Council pages, the Valley Map) are re-fitted, not re-thought. Two thumbs suit a game of "choose with one hand, point with the other". Height is scarce, so it needs its own arrangement | The handheld shell; panel bodies split from their frames; compact Year Ring; phone picture preset. A lasting surcharge on every later screen |
| 4 | **Phone upright** (360 to 430 wide) | The way a phone is held by default, one hand free. But the map is five to eight tiles wide, text screens become long lists, and every wide screen of later milestones needs a third design | A second arrangement of the handheld shell, a tall-screen version of each wide panel, a one-hand review |

Assumption behind class 1 and 2: a tablet is played propped up, on a lap or lying flat, and
the map is touched with index fingers. Held in two hands, thumbs do not reach the middle of
the bottom edge, where the dock is. If the owner's household holds a tablet in two hands,
the dock should become a column at the left edge; this is one of the open questions.

Until class 4 exists, a phone held upright shows a plain screen that asks to turn it, with
the town's name and date so that it does not look broken. A web page cannot lock the
orientation on every platform [recall], so this screen is needed in any case. It is not
kind to a player who cannot turn the device; that is a stated cost of stopping at class 3.

Not proposed at all: windows narrower than 360 px or lower than 320 px, watches, foldable
inner screens as a class of their own (they behave as small tablets), gamepads.

## 6. The screens

These arrangements are designed from this game's needs: what must be seen while placing
(the ground around the draft, its price, its reason, the purse), while waiting (the town,
the date and the river on the Year Ring, purse, people, mood, the goals, the speed), and
while reading news (the text, and the place it is about). They are sketches for discussion,
not final designs.

Target sizes for touch, as tokens of the theme: 48 px for anything pressed often (dock,
time, confirm, camera), 44 px at least for everything else, 8 px between neighbours. Body
text 16 px on phones and 15 px on tablets, secondary text never under 13 px. All panels
keep clear of the safe-area insets; the map runs under them to the glass.

### 6.1 Wide shell: tablet sideways (and the Mac, unchanged in arrangement)

```
+------------------------------------------------------------------------------------------+
| [Ring | date | purse | people | mood]     [goal pills]        [II  1x  2x  4x] [bell][letter] |
|              [guide: one line .................................. [open] [x]]              |
|                                                                                          |
|                                                                        +---------------+ |
|                                                                        | Inspector     | |
|                                   MAP                                  | drawer        | |
|                                                                        +---------------+ |
| [Herald card]                                                                            |
| [Herald card]                                                                   [turn <] |
|                                                                                 [turn >] |
|                       [ tray: cards of the open category ]                      [   +  ] |
|                                                                                 [   -  ] |
| [Path  x]          [ dock: nine categories | clear ]        [ 15 rings, 5 tiles | X | OK ] |
+------------------------------------------------------------------------------------------+
```

- Same places as PRD 9.1. New: a **camera cluster** at the right edge (two turn buttons,
  zoom in, zoom out), shown for touch and hidden for a mouse unless the setting asks for it;
  a **tool chip** left of the dock that names the tool in hand and carries the control that
  puts it down; the **draft bar** in the lower right corner, where the undo chip stands
  today. After "OK" the bar becomes the undo chip in the same place, so the thumb or finger
  that built is already on the control that takes it back.
- The lower left corner stays free for the valley glance, the lens and the Council buttons
  of PRD 9.1.
- Always visible: status, goals, time, bell, dock. On demand: tray, inspector, log, letter.
  Only while a draft exists: the draft bar and its knobs.

### 6.2 Wide shell: tablet upright

```
+----------------------------------------------------------+
| [Ring | date | purse | people | mood]     [bell][letter] |
| [goals 0/2] [guide: one line .............. [open] [x]]  |
|                                                          |
|                                                          |
|                          MAP                             |
|                                                          |
|                                    +-------------------+ |
| [Herald card]                      | Inspector         | |
| [Herald card]                      | (up to 45 % wide) | |
|                                    +-------------------+ |
|                                                 [turn <] |
|                                                 [turn >] |
| [II  1x  2x  4x]                                [   +  ] |
|                    [ tray ]                     [   -  ] |
| [Path  x]                  [ 15 rings, 5 tiles | X | OK ] |
|          [ dock: nine categories | clear ]               |
+----------------------------------------------------------+
```

- The time control moves from the top row to the lower left, the goals fold to one pill
  beside the guide, the dock gets a row of its own. Reading at the top, acting at the
  bottom.

### 6.3 Handheld shell: phone sideways

No bar runs the width of the window: each one would cost an eighth of the height. Controls
sit in two clusters in the lower corners, where the thumbs of two holding hands rest. The
left hand chooses *what*; the right hand says *where* and *yes*. (Left-handed players get a
mirror setting.) Reach is assumed to be the outer third of the width and the lower two
thirds of the height on each side, to be checked with a person.

Watching:

```
+-(safe)----------------------------------------------------------------------(safe)-+
| (ring) 1 500 ^  mood ####-  [0/2]                                [II | 1x]  [bell 2] |
| [Herald: one card, two lines, "Show"]                                              |
|                                                                                    |
|                                      MAP                                   [turn]  |
| [Build]                                                                    [  +  ] |
| [Clear]                                                                    [  -  ] |
+------------------------------------------------------------------------------------+
```

Choosing (after "Build"): a sheet from the left, the map dimmed but still movable.

```
+------------------------------------------------------------------------------------+
| +----------------------------------------+                                         |
| | Roads     Homes     Water and food     |                                         |
| | Materials Stores    Care               |                                         |
| | Mind      Worship   Works              |                 MAP                     |
| |----------------------------------------|                                         |
| | Path                3 rings a tile     |                                         |
| |   one line of purpose                  |                                         |
| | Well                20 rings           |                                         |
| |   ! what is not met, in words          |                                         |
| +----------------------------------------+                                         |
+------------------------------------------------------------------------------------+
```

Placing (a tool in hand): the status shrinks to the purse and the pause; goals, guide and
Herald cards fold into the bell's count; the map has the window.

```
+------------------------------------------------------------------------------------+
| 1 500 ^                                                                     [II]   |
|                              o-----------o                                         |
|                                           \     (the draft with its two knobs)     |
| [Path  x]                                  o                               [turn]  |
| [flip bend]                                                                [  +  ] |
|                                     [ 15 rings, 5 tiles |  X  |  OK ]      [  -  ] |
+------------------------------------------------------------------------------------+
```

Reading (inspector, Herald log, the letter, later the Council): a sheet from the right, up
to half the width, the full height, scrolling inside. The map stays on the left half, and
"show me" moves the view so that its target stands in the middle of the *free* half.

- Always visible: the compact status (a 44 px Year Ring, purse with its trend, mood bar,
  one goals pill), pause with the current speed (a tap on the speed opens 1x, 2x, 4x), the
  bell with its count, Build, Clear, the camera cluster.
- On demand: everything that is text. A tap on the compact status opens the status sheet:
  the full Year Ring with the date in words, the forecast, the purse lines, arrivals and
  departures, each goal with its bar. This is where today's hover tooltips go.
- The guide is not a standing bar on a phone. A new step arrives as a Herald card, then
  rests as the first entry behind the bell.
- One Herald card at a time, not three; warnings stay until dismissed (PRD 9.4), the others
  queue behind the bell.

### 6.4 Handheld shell: phone upright (level 3 only)

```
+----------(safe: cut-out)----------+
| (ring) day 1, month, year 1       |
| 1 500 ^    people 0    mood ####- |
| [Herald: one card]                |
|                                   |
|                                   |
|                MAP                |
|                                   |
|                            [turn] |
|                            [  +  ]|
|                            [  -  ]|
| [ 15 rings, 5 tiles |  X  |  OK ] |
| [II 1x]  [Build]  [Clear] [bell 2]|
+--------(safe: home bar)-----------+
```

- Reading at the top, acting in the lower third, where one thumb reaches.
- "Build" opens a sheet from the bottom to half the height: a row of the nine categories,
  the cards of the chosen one as a list. Choosing a card closes the sheet.
- The inspector and the log are bottom sheets with three heights: a peek (name, first
  reason, "show me"), half, and full.
- With a tool in hand the status shrinks to the purse, as in 6.3.

## 7. Mechanics, one by one

### 7.1 Who gets a touch (the router's order for touch)

The order of FR-UI-01 stays; touch adds the lines in the middle.

1. A modal layer takes everything.
2. A text field keeps its taps.
3. **Two fingers on the map** are always the camera: zoom, move, and (if enabled) turn.
   They end any one-finger gesture that was in progress without a tap and without a draft.
   Lifting the fingers one after the other never counts as a tap.
4. **One finger that starts on a knob** drags that end of the draft.
5. **One finger on the map that moves more than a small slop** moves the view. The slop is
   larger than the mouse's 4 px (about 10 px, a tunable of the input layer).
6. **One finger that lifts within the slop** is a tap. With a tool in hand it points (7.4);
   with none it selects (7.3).

A pen follows the rules for a finger. A mouse and a trackpad keep today's rules.

### 7.2 Camera

| Wish | Touch way | Plain way with one finger | Notes |
|---|---|---|---|
| Move | One finger on open ground, in every mode; two fingers also move while they zoom | the same | The ground follows the finger exactly. A short glide after a flick is a setting, off under "calm picture" (FR-A11Y-05) |
| Zoom | Pinch. The picture scales under the fingers while they move and settles on the nearest of the six fixed steps (`D_zoom_closer`) when they lift, anchored on the point between the fingers | `+` and `-` in the camera cluster, one step each, anchored on the middle of the free map | The camera already eases between steps on one continuous value, so the live scale needs no new camera model [read]. The "fixed zoom steps" of FR-UI-08 then describe where the view rests, not what it passes through |
| Turn | Two turn buttons, a quarter turn each, the centre tile kept (FR-UI-08) | the same | A two-finger twist that snaps a quarter turn is offered as an option for tablets only, off by default: it competes with the pinch and is awkward for two thumbs |
| Tilt | Fixed (NG6) | | Nothing to do |
| Go to a place | "Show me" on cards and in panels, as today | | Aims at the middle of the map area that no sheet covers (a "view inset" of the camera) |

Clashes with the browser and the system, and how they are avoided:

- The map surface already refuses the browser's own handling (`touch-action: none`). Panels
  get `touch-action: manipulation` (no double-tap zoom, no delay), scrolling lists
  `pan-y`. The page stops overscroll, so there is no pull-to-refresh and no rubber band.
  The long-press callout and text selection are switched off on the interface, and the
  context menu on the whole page, not only on the map.
- The viewport declares `viewport-fit=cover`. Page zoom by pinch on a panel must not
  happen; Safari on iOS ignores the usual viewport switch for it [recall], so it is
  stopped by the touch-action rules and checked on a device.
- No control and no knob stands within about 20 px of the left and right edges or inside
  the bottom safe area, where the system's own swipes begin.
- The platform's "back" (the system's back button or gesture on Android; a swipe from
  the edge in a browser tab on iOS) is given the meaning of Escape: close the top layer, else
  put the tool down, else ask before leaving. This also keeps an installed app from
  closing on a stray back. [recall for the details]

### 7.3 Selecting and inspecting without hover

- A tap on a building selects it and opens the inspector, as today.
- **People.** A tap takes the nearest person within about 22 px of the touch (a tunable),
  before the building or tile under it. If a person and a building both lie under the
  finger, the inspector opens on the person and offers the other as a chip at its top
  ("also here: Food stall"). One more tap, nothing to learn.
- **Closing.** The inspector's close button is a 44 px target; a tap on empty ground with
  no tool in hand closes it instead of selecting the tile. A bare tile is inspected from
  the chip row ("ground here") when the player wants it.
- **Names and second lines** (FR-UI-06) move from hover to a tap: every status item opens
  its note (the pattern exists for the purse and for people); dock buttons carry a short
  label on tablets, and on phones the sheet names each category in words. A long press on
  any control may show its name as a shortcut; it is never the only way.
- The name of the valley's entry and of a townsperson at the pointer are replaced by the
  inspector on a tap; the entry needs an inspector entry of its own for this.

### 7.4 Placing: the draft

On touch every tool works in the same four beats: **choose, point, look, commit.**

- **Choose** a card. The sheet or tray closes; the tool chip shows the tool. The game also
  places nothing yet: no ghost is glued to a finger that is not there.
- **Point** with a tap. A draft appears on the map and stays after the finger has lifted.
  It is drawn like today's ghost: valid or blocked by pattern as well as colour, with the
  reach on the ground, the terrace outlines and the hatching (FR-UI-03, FR-A11Y-03).
- **Look.** The draft bar tells what the pointer hint told: price, what it buys ("5 tiles",
  "3 lots of 4 fit"), the reason in words when it is refused, the warning when it would
  stand idle, the debt line, the note about a plot's ground and the flood. All of these
  fields already travel in one sample (`HintSample`), so the bar is a new place for
  existing facts. [read]
- **Adjust** by tapping elsewhere, or by dragging a **knob**: a round handle of 48 px tied
  to the draft by a short stem and drawn about 60 px *beside or below* the tile it moves,
  so that the finger never lies on what it is placing. Near an edge the knob flips to the
  other side. The view may be moved and zoomed while a draft stands, which is how a road
  longer than the window is drawn: point at its start, move the view, point at its end.
- **Commit** with "OK" in the draft bar, or throw the draft away with "X". "OK" on a
  refused draft says the reason again with the soft sound (FR-UI-04: nothing fails
  silently) and builds nothing. After "OK" the tool stays in hand (`D_tools_stay`) and the
  bar becomes the undo chip.

Per tool:

| Tool | First tap | Next tap | Knobs | Extra controls in the bar |
|---|---|---|---|---|
| Road | marks the start tile | sets the end: the L-shaped path with the shorter bend, as today | start, end | "flip bend" (today: Alt) |
| House lots | first corner | opposite corner: the rectangle filled with the lots that fit | two corners | none |
| Flood plot | the smallest plot at that tile | opposite corner, kept inside the smallest and largest side | two corners | none |
| One building | the ghost on that tile | moves the ghost | one | "turn" when the kind can be turned (today: R) |
| Clear | marks the thing under the tap | opposite corner of a rectangle | two corners | none; the bar lists what would go and what comes back |

Clearing keeps its question for houses with residents, buildings in use and large areas
(FR-UI-12, `D_clearing_undo`); it now comes after "OK".

A shortcut for the practised, optional and off the critical path: a long press on a tile
with a tool in hand starts a stroke at once, the finger draws as a mouse drag does, and
lifting leaves a draft, not a building.

At the two farthest zoom steps a tile is under 35 px wide. Proposal, to be tried on a
device: a tap with a tool in hand at those steps first brings the view to 36 px per unit
around the tap and makes the draft there. The knobs then do the fine work.

Cost in taps: one building is card, tap, OK (three) against card, click (two) on the
desktop. A setting "build on the second tap of the same tile" can shorten it for those who
want it; it is not proposed as a default.

### 7.5 Putting a tool down, and undo

- The tool chip has an "x" of 44 px: it throws a draft away if there is one, and puts the
  tool down if there is none. The platform's back does the same (7.2). Choosing another
  card changes the tool, as today.
- Undo: the chip stands where the draft bar stood, 48 px high, for the 20 seconds of
  `ui.undoChipSeconds`. Nothing else changes (FR-ROAD-08, `D_clearing_undo`).

### 7.6 What replaces each hover-only piece of information

| Today, at the pointer | On touch |
|---|---|
| Ghost, valid or blocked | The draft, which stays |
| Price of the gesture, debt line, plot note | Draft bar |
| Reason for a refusal before the click | Draft bar, in words, as long as the draft stands |
| Refusal message after the click | The same line of the draft bar, with the sound; for refusals without a draft (undo with nothing to undo) a message above the bar for the usual four seconds |
| Reach of a well, terrace outlines, hatching | Drawn with the draft and while a well is selected, as today |
| "Would be cleared" highlight and count | Drawn with the clear draft; the count in the bar |
| Tooltips of status items and the Year Ring | Notes on a tap; the status sheet on a phone |
| Names of icon buttons | Labels where there is room; the sheet's words on a phone; long press as a shortcut |
| Name at the entry, name of a townsperson | Inspector on a tap |
| Key caps on buttons and cards | Hidden until a key has been pressed in this session |
| The guide's words about keys and the mouse | A second set of sentences for touch, in both languages (text keys chosen by the input kind last seen) |
| Hover highlight of buttons | Applied only where the device can hover; touch gets a pressed state |

### 7.7 Long press, double tap, two fingers: the whole list

| Gesture | Meaning | Is there a plain way? |
|---|---|---|
| Tap | point, select, press | it is the plain way |
| One-finger drag on the map | move the view | camera cluster does not move the view; a drag is the plain way and needs no timing |
| One-finger drag on a knob | adjust a draft | tap the new place |
| Two-finger pinch and drag | zoom and move | `+`, `-` |
| Two-finger twist (option, tablets) | quarter turn | turn buttons |
| Long press on a control (option) | its name and second line | notes and labels |
| Long press on a tile with a tool (option) | start a stroke | tap, tap |
| Double tap | nothing, on purpose | A tap acts at once; waiting to see whether a second follows would make every tap late, and FR-A11Y-06 rules a double action out as a need |

### 7.8 Haptics

Where the device offers them to a web page (Android browsers do through the standard
vibration call; Safari on iOS does not [recall]): a short tick when a draft changes between
valid and blocked, when "OK" is accepted, when a zoom settles on a step, when a quarter
turn lands; a double tick on a refusal. Never the only sign: each has its picture and its sound (FR-AUD-01). One
setting turns them off.

## 8. The view, the picture, saves, the installed app, sound and text

### 8.1 The game view on a small screen

- **Opening zoom by class:** 54 px per unit on tablets as on the Mac; 36 on phones, so that
  a street and the lots beside it fit (13 to 16 tiles across sideways, 7 to 8 upright).
- **Zoom range:** all six steps stay. The farthest two are for looking, not for placing
  (7.4).
- **People:** no change in size is proposed. A standing adult measured 27 px at the
  opening step [run]; `D_street_life` promises about 24 px at the default step and a floor
  at the far steps (not measured here). A phone is held nearer the eye than a laptop
  stands. To confirm with a person on a device. What changes is the reach of a tap (7.3).
- **Signs and marks** over idle buildings, the waymark and the ring of "show me" keep their
  size in the world. If they prove too small at 36 on a phone, their sizes are view-only
  tunables (`view-signs.json`) and can differ by class without touching a rule.
- **Labels:** the game has almost none in the world, and that is right for a small screen.
- **Density:** nothing is dropped for clarity. For speed, the number of townspeople is the
  free lever: they are a view-only layer (`D_street_life`), so a phone may draw fewer of
  them with no effect on rules, saves or the state hash.
- **View inset:** "show me", following a person and the anchor of the zoom buttons use the
  middle of the map area left free by sheets, not the middle of the window.

### 8.2 Performance and the picture on phone hardware

Nothing here is a result; it is what to measure and where the levers are.

- **Measure first**, before anything is designed in detail: the S1 harness on the owner's
  phone and tablet, base and stress scene, with the soak run. It needs no new code. If the
  base scene misses 30 frames a second on the phone at a pixel ratio of 1.0, level 2 is in
  doubt and the recommendation changes.
- **A second performance contract.** NFR-PERF-01 names the player's Mac. Touch needs its
  own line: one named tablet and one named phone, the same reference scene, at least 30
  frames a second at the preset that the device gets by default.
- **Pixel ratio.** Presets stay three (FR-SET-01): on phones and tablets "fast" is 1.0,
  "balanced" 1.5 and "sharp" 2.0. A phone draws under a million pixels at 1.5, so pixels
  are unlikely to be its limit; a large tablet draws 2.2 million and may want "fast" by
  default. The rule "suggest fast once, never switch silently" (FR-SET-03) applies as it
  is.
- **Triangles.** A provisional phone budget of 300 thousand on screen in the reference
  scene. The way there is the one the architecture already names: split the instanced
  meshes by map region, so that a narrow view culls most of the town. It helps the Mac at
  near zoom too. Draw calls rise by the number of visible regions; the 200 budget has room
  (34 today).
- **Frame rate and heat.** REN-S2 (draw less when paused and idle) matters more on a
  battery. Proposal: phones run at 30 frames a second by default with 60 as a setting, and
  a paused town draws only when something moves.
- **Context loss** (REN-M14, in roadmap task M1-30) is routine on a phone: the system takes
  the graphics context of a page in the background. It becomes a must for touch, with a
  test that switches away and back.
- **The screen must not sleep** while a town runs untouched at 4x: a screen wake lock held
  while the town runs and the page is visible, released on pause. [recall]

### 8.3 Saves

- **What already fits phones** [read]: the town is saved 1.5 s after every command, every
  10 s while it runs, on pause and when the page is hidden (`D_save_cadence`). A phone
  kills a page in the background without warning, and "hidden" is the only signal it gives,
  so this cadence is the right one. A return from the background does not replay lost time:
  the loop caps a frame at 250 ms.
- **Eviction.** In Safari on iOS a site's storage is deleted after about a week without
  a visit when the game is played in a browser tab; a game added to the home screen is
  exempt. In Chrome on Android storage is evicted only under pressure, and `persist()`
  (SAV-M8) is granted by the browser's own judgement. [recall] The game itself does not
  call `persist()` yet [read]. So FR-SAVE-11's
  one-time notice ("install the game, keep a copy now and then") becomes more than a
  notice on phones: installing is the recommended way to play, and the first-run flow says
  so before the first town is founded.
- **A tab and the installed app do not share storage** on iOS. [recall] A player
  who starts in the tab and installs later would find no town. The first-run flow must
  either lead to installing first or offer "keep a copy" before it.
- **Keep a copy, bring a copy back** (FR-SAVE-06, SAV-M9) without a file system the player
  sees: "keep a copy" opens the system's share sheet with the save as a file (to the
  device's files, to a message, to the owner's Mac), and falls back to a plain download
  where sharing files is not offered. "Bring a copy back" is a file field, which opens
  the system's picker everywhere. The file's type must not be filtered so narrowly that
  the picker greys it out. [recall]
- **One town on the Mac and on a phone.** The manual way above carries a town between
  devices with no server, so NG3 (no cloud saves, no accounts) stands. The simulation is
  integer-only, so the same save gives the same town on another processor (NFR-REL-03);
  the state hash proves it on import. The profile's device settings (picture, input) must
  stay on the device and not travel with the copy; campaign progress travels as FR-SAVE-14
  says. Saves are bound to the site's address (`D_hosting_setup`), which is the same on
  every device.
- **Naming a save** (FR-SAVE-04, not built yet): the on-screen keyboard covers the lower
  half of the window. The field stands in the upper half, the text is at least 16 px (a
  smaller field makes Safari on iOS zoom the page [recall]), and the field is filled in
  advance with the town, the year and the season, so that typing is never needed.

### 8.4 The installed app

- The manifest, the icons and the update flow exist (INF-M3, INF-M4) and need no change in
  kind. Additions: the safe-area declaration, a status-bar style, and the orientation
  member, which Android honours for an installed app and iOS does not. [recall]
- **Installing.** Chrome on Android offers an install prompt that a page may show from
  its own button; iOS has no such call, and the player uses the browser's "add to home
  screen" by hand. [recall] The game needs a short illustrated card for each, shown at
  first run on a phone or tablet and reachable from the menu. FR-OFF-03 ("first-time setup
  is done once by the developer") needs a line for phones and tablets.
- **Full screen.** A phone browser tab keeps its bars, and on an iPhone a page cannot ask
  for full screen at all. [recall] Sideways, the bars leave about 320 px of height. The
  installed app has the whole screen. This is the second reason to recommend installing.
- **Viewport units.** The map canvas takes its size from the same fixed box as the
  interface, not from `100vh`, and follows the visual viewport when bars come and go.

### 8.5 Sound

Nothing is wired yet, so this is a list for the day it is. The audio context is created or
resumed inside the first tap (the title screen's first button is the natural place; the
architecture already says "on the first user gesture"). It is suspended when the page is
hidden and resumed on return, after a call or an alarm included. A phone's mute switch may
silence it; every voiced line keeps its text on screen (FR-AUD-01, `D_voice_single`), so
nothing is lost. Voice and music are fetched per mission when first needed and cached,
not precached with the first load (INF-M5 allows this for music), so that a first visit
over a mobile network stays near today's megabyte.

### 8.6 Text

- The interface scale of FR-A11Y-01 (100, 115, 130 %) exists as a mechanism. Its default
  becomes a matter of class; the three steps must hold on each supported class, not only
  at 1280 x 800.
- FR-I18N-06 (strings 40 % longer do not clip) must hold at phone widths. Russian category
  names are long ("Сырьё и мастерские"); the phone sheet writes them in full, on two lines
  if needed, and never as an icon alone.
- Hotkey lists (FR-SET-01, "Keys") are hidden on a device where no key has been seen.

## 9. What stays the same, and where the seam is

**Untouched:** `packages/sim-core`, `packages/content` and all rule data, `packages/save`
and the save format, `packages/map-tools`, `packages/asset-kit` and every asset, the
commands, the golden replays, the settler and the balance tool, the Herald's and the
guide's logic (only where their words name an input device do they get a second sentence).
No save version changes. The state hash check is not affected.

**The seam is the three ports that already exist** [read]: the input router speaks to the
view (`ViewPort`), the tools (`ToolInput`) and the shell (`ShellPort`); the interface
speaks to everything through the bridge and the store. Touch is a second way into the same
ports.

| Place | Change |
|---|---|
| `apps/game/src/input/domBinding.ts`, `router.ts` | Pass the pointer's kind; keep track of two pointers; a gesture recogniser for touch as pure logic beside the router, tested with plain event descriptions as the router is |
| `apps/game/src/input/viewPort.ts` | Live zoom during a pinch and settling on a step; a view inset |
| `apps/game/src/tools/toolMachine.ts`, `ports.ts` | A draft that outlives the gesture: `point`, `grab`, `confirm` (exists), `discard`; the anchors of the knobs in the preview; "flip bend" and "turn" as calls, not modifiers |
| `apps/game/src/tools/simPorts.ts` | The refusal no longer leaves with a finger; the hint feeds the draft bar |
| `packages/render-babylon` (camera, picking) | Continuous zoom value from outside, inset, opening zoom by class, a wider reach for people on touch, context loss, later the split of instanced meshes by region |
| `packages/ui` | Tokens for target sizes and safe areas; the draft bar, the tool chip, the camera cluster, notes for status items; panel bodies split from their frames; the handheld shell |
| `apps/game` (`index.html`, `style.css`, `game.ts`, `pwa.ts`) | Viewport declaration, sizes, overscroll, the back action, wake lock, install card, share and file import |
| `packages/content/text` | Touch sentences of the guide and hints, both languages |
| `tools/shots`, `tools/playtest` | Device runs with touch; a touch persona |

**One adaptive shell or two shells.**

| | One shell that adapts | Two shells over shared parts |
|---|---|---|
| What it is | Today's `App.tsx` with more container rules and conditions inside each component | A *wide* shell (Mac and tablets) and a *handheld* shell (phones), each a short file that arranges the same panel bodies in its own frames (drawer or sheet, dock or grid) |
| Good for | Tablets: the arrangement is the same, only sizes and one reflow differ | Phones: the structure differs (sheets with heights, clusters, a screen that changes with the activity), and style rules alone cannot turn a drawer into a sheet |
| Cost now | Low | Splitting body from frame in five components (inspector, dock and tray, Herald, status cluster, guide): about four sessions |
| Cost later | Conditions spread through every component; each new panel is harder to read and to test | Each new panel is written once as a body, and gets two frames; panel tests run once on the body |
| Risk | The desktop layout breaks while a phone rule is tuned | Two shells drift apart if a panel is added to one only; a test lists the panels of both |

Recommendation: **the wide shell adapts** (Mac, tablet sideways, tablet upright, by
container rules as today), and **phones get the second shell**. Which shell runs follows
the window (its shorter side under about 500 px means handheld) and is decided again when
the window turns or resizes. Level 1 needs no second shell at all.

## 10. Scope options

Sizes are in work sessions as the roadmap counts them (one session is two to three hours
with one finished task); the figure is the optimistic sum, to be multiplied by 1.3 for a
realistic one. They are rough: nothing has been measured on a device.

### Level 1: playable on a tablet

**The player gets:** the whole game on a tablet in both orientations, with fingers alone:
move, pinch, turn and zoom buttons, the draft with its bar and knobs, the tool chip, larger
targets, notes instead of tooltips, touch wording, install and "keep a copy" that work on
a tablet. A phone shows a screen that says the game needs a larger screen for now.

| Work package | Sessions |
|---|---|
| A. Measure on the owner's devices: S1 harness, S3 checklist, the gesture and bar checks of section 3 (the owner, with a prepared sheet) | 2 |
| B. Page plumbing: viewport, sizes, overscroll, callouts, safe-area and target tokens, hover only where it exists, pointer kind in the binding | 2 |
| C. Touch gestures: two-pointer tracking, move, pinch with live zoom and settling, tests | 3 |
| D. Camera: zoom value from outside, view inset, camera cluster | 2 |
| E. The draft in the tool machine for all five tools, with tests | 4 |
| F. Knobs and the standing draft in the view; wider reach for people | 2 |
| G. Draft bar and undo in one place, tool chip, notes for status items, refusal in the bar, key caps hidden | 3 |
| H. Wide shell reflow for tablets upright | 1 |
| I. Touch wording of guide and hints, both languages | 1 |
| J. Context loss and the idle drawing rate (pulled forward from M1-30) | 2 |
| K. Installed app on tablets: install card, share-sheet export, file import, the back action, wake lock | 2 |
| L. Touch runs in `tools/shots` and a touch persona in the playtest kit | 2 |
| M. Playtest round on a device and its fixes | 3 |
| **Sum** | **29** |

**Lasting cost:** about a tenth more on each later interface task (targets, no hover, a
touch picture), and a touch run in each milestone's playtest round.

**Main risks:** on an iPad, Safari's engine fails something the game relies on (baked
animation textures are unverified there); the draft feels slow to a player used to
click-and-build; the big tablet misses 30 frames a second at "balanced".

### Level 2: designed for tablet and for a phone held sideways

**The player gets, in addition:** the handheld shell of 6.3 on a phone held sideways, the
status sheet, the compact Year Ring, one-card Herald, a phone picture preset, and the "turn
the phone" screen upright.

| Work package | Sessions |
|---|---|
| N. Split panel bodies from frames | 4 |
| O. Handheld shell sideways: clusters, build sheet, reading sheet, the three states | 6 |
| P. Compact Year Ring and the status sheet | 2 |
| Q. Herald and guide on a phone | 2 |
| R. Phone performance: instanced meshes split by region, phone presets, fewer townspeople, 30 frames by default | 4 |
| S. "Turn the phone" screen; turning and resizing while playing | 1 |
| T. Phone specifics of installing and storage; first-run flow | 2 |
| U. Playtest round on a phone and its fixes | 4 |
| **Sum** | **25** (54 with level 1) |

**Lasting cost:** every screen of later milestones (nine Council pages, the lens wheel, the
Valley Map, the Almanac, settings, saves, the monument panel, trade) needs a handheld
frame. Estimate: about half again on each interface task from M2 to M5.

**Main risks:** phone GPUs and heat (unknown until package A); 320 to 430 px of height is
too little for the text-heavy screens to come, which then need a different shape and not
only a different frame; a phone in a browser tab has even less height than installed; the
split by region touches the renderer's instancing, which the M0 spike tuned.

### Level 3: full design for a phone held upright

**The player gets, in addition:** the arrangement of 6.4, bottom sheets with three heights,
and a tall version of each wide screen. The "turn the phone" screen goes away.

| Work package | Sessions |
|---|---|
| V. Upright arrangement of the handheld shell, bottom sheets | 5 |
| W. Tall versions of what exists by then | 2 |
| X. One-hand review, playtest and fixes | 3 |
| **Sum** | **10** (64 with levels 1 and 2) |

**Lasting cost:** a further quarter on each later interface task, because wide tables and
the river ribbon of the Valley Map do not re-fit to 375 px; they are re-designed.

**Main risks:** five to eight tiles of width make the building game cramped whatever the
interface does; the campaign's later maps and monuments were sized for a wide view.

### Recommendation

**Level 2, in two steps, with level 3 left as a later decision.**

- The mechanics (packages C to G) are two thirds of level 1 and serve every class. They are
  also the part the owner asked for most plainly: made for touch, not shrunk.
- A phone held sideways keeps the proportions of the Mac and the tablet, so later screens
  are fitted, not designed a third time. A phone held upright does not.
- **Do the first step now**, in M1, while the interface has a dozen panels. Splitting
  bodies from frames (package N) is cheapest before M2 adds the Council and the lenses.
- **Package A comes before everything**, and its numbers may change this recommendation:
  down to level 1 if the phone cannot hold 30 frames a second, or towards level 3 if the
  owner's household in fact plays on phones held upright.
- By `D_first_reveal` players see only the full game, so nothing here has to ship early;
  the order above is about cost, not about dates.

## 11. Where the specification would change (for step 2)

Nothing below is done in this step. It is the list the plan will have to cover.

- **`decisions.md`:** a new decision that supersedes the touch part of `D_non_goals` and
  NG5 and names the supported classes; one that makes the system engine of phones and
  tablets a supported target (changes `D_browser`); one for "a finger points, a button
  builds"; one for the two shells.
- **PRD section 3:** NG5 reworded (Windows, Linux and gamepads stay out).
- **PRD 9.1:** the arrangement per class; **9.3:** a touch column in the input table, the
  draft, and the note that zoom passes between steps during a pinch.
- **FR-UI-01** (two pointers, pointer kinds, touch order), **FR-UI-03 and 04** (draft and
  bar in place of the pointer), **FR-UI-06** (names without hover), **FR-UI-08** (live
  zoom, settle on steps, inset), **FR-UI-11 and NFR-USE-02** (window sizes by class),
  **FR-UI-12** (clearing after "OK"), **FR-A11Y-01 and 06** (scale by class; optional
  shortcuts never required).
- **FR-SAVE-06 and 11, FR-OFF-03, FR-SET-01 and 03:** sharing a copy, installing as the
  recommended way on phones, first-run flow, input and picture settings per device.
- **NFR-PERF-01, 05, NFR-REL-02:** a contract for one named tablet and one named phone;
  idle drawing; context loss as routine.
- **`tech-bestpractices.md`:** UI-M2 and UI-S1 (one router for all pointer kinds; minimum
  sizes by class and target sizes), REN-M12, REN-M13, REN-M14, REN-S2, REN-S4
  (the second engine is no longer optional on touch), SAV-M8, SAV-M9, SAV-S4, INF-M5. The
  document has no group for input; step 2 should say whether touch rules join UI-* or get
  ids of their own.
- **Roadmap:** the packages above as tasks with their place among M1 and M2 tasks; a touch
  persona and device runs in section 6; a touch line in the exit checklist (EX-07, EX-11);
  the note that device runs belong to local checks and the on-demand tier, because the
  minutes of the per-change tier are limited.
- **Text catalogues and the guide script:** touch sentences, approved as the others were.

## 12. Open questions

For the owner:

1. **Which devices?** The exact phone and tablet in the household (model, age, iOS or
   Android). This fixes the second engine question, the performance contract and package A.
2. **How are they held?** A tablet propped, on a lap, or in two hands; a phone sideways for
   a game or always upright. The answer decides between the centred dock and a column, and
   between level 2 and level 3.
3. **Does an installed app matter, or must a browser tab be enough?** On phones the
   proposal recommends installing (storage, full screen). If a tab must be a full way to
   play, the phone layouts lose about 50 px of height and saves on iOS need a stronger
   "keep a copy" habit.
4. **Should one town travel between the Mac and a phone?** The proposal offers the manual
   copy and keeps NG3. An automatic way would need a server, which is a different project.
5. **Confirming every placement:** is "tap, look, OK" acceptable as the only way on touch,
   or should the faster "second tap on the same tile builds" be offered from the start?
6. **Phone upright:** is a "turn the phone" screen acceptable for the first touch release?
7. **Is the Mac still the first device?** If a tablet becomes the main one, the wide
   shell's defaults (dock place, time control place, opening zoom) should follow it.
8. **Voice and music over a mobile network:** fetched per mission on first need, or with
   the first load so that the game is whole offline at once?

For the orchestrator and the plan:

9. Whether package A can be run by the owner this week with the existing spike page, and
   who prepares its sheet.
10. Whether the draft should also become the desktop's way of placing (one mechanic for
    all), or stay a touch-only mode. The proposal keeps the desktop as it is.
11. Where the touch tasks stand against the open M1 tasks, and whether M1-30 (context loss,
    presets) can be pulled in front of them.
12. Whether device emulation runs join `pnpm shot` in the browser tier or stay local.
