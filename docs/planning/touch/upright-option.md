# A phone held upright: design brief for the first build

**Changed on 2026-12-25 (`D_upright_one_line`), after play on a phone.** The table and the
pictures below show the first build. What is different now:

- At most one plate of news over the map, at its lower end: a danger, the voice's words or the
  newest warning, as one line of two rows at most. No chips, no fold button. Other news only
  counts on the bell; the list marks what is new and holds the voice's words too.
- One row of controls: pause and speed, "undo" as a square, then one group of the map button,
  turn, turn, zoom out, zoom in; 40 px high, 44 px wide where the window allows it (38 at 360).
- With a tool in hand its strip (sign, name, price, "undo", cross; 44 px high) stands in the
  place of the goals and the letter, Bell, "?" and menu. There is no bar about the tool above
  the dock. News waits, except a danger.
- The draft's bar is one row above the controls: a cross of 44 px, the words, "Build". The
  controls stay.
- All ten buttons of the dock stand in a window of 360 px, about 31 px wide each there; the
  dock does not scroll.
- The map keeps 81 percent of the window's area with a tool in hand at 402 x 874 **[run]** and
  78 percent with a line of news.

Decided by the owner on 2026-12-24: build the upright arrangement now, for a phone of 402 x
874 CSS px and larger; a first build to look at on the phone, not a final commitment. This
brief and the five pictures of the mock beside it (`upright-mock-<state>.png`, at 402 x 874)
are what the build started from; the build itself is recorded as `D_touch_upright_phone` in
`docs/planning/decisions.md`, and where the two differ the decision entry is right. The other
pictures and the mock's source named below were working files and are not kept. Marks: **[run]** measured in emulation on the build of `feat/touch-see-and-reach`
(9486bc1); **[mock]** measured in `mock.html`; **[guess]** not known until a phone is looked at.

## 1. Today, upright [run] (`now-<size>-<stop>.png`)

At 402 x 874, 440 x 956 and 402 x 690 (the last a **guess** at a browser tab with its bars)
the page takes the wide arrangement (`data-rc-window="full"`), which needs about 1000 px of
width. 18 to 21 of 25 to 27 controls lie outside the window at 402 px (16 to 18 at 440):
pause, the speeds, the goals, Bell, letter chip, menu, half of the dock, the tray's second
card. The menu button cannot be reached by a finger; a scripted press on it scrolled the
whole interface 400 px sideways and left it there. The letter alone fits and keeps its
buttons. No page error; the map draws at full size.

## 2. The arrangement (`mock-<size>-<state>.png`, `-sizes` = with measured boxes)

Reading sits at the top, everything pressed often sits in the lowest 100 px, and whatever
opens rises from the bottom. Edges 8 px, gaps 6 px. `T` = top inset, `B` = bottom inset
(62 and 34 assumed for the home-screen app **[guess]**, 0 in a tab). Millimetres at 153 px
per inch (1 px = 0.166 mm). Sizes at 402 px of width **[mock]**.

| Control | Where | Size px | mm | Today, about |
|---|---|---|---|---|
| Status: ring, day, purse, people, mood. One press target, opens the notes | top, `T`+6, full width | 386 x 40 | 64 x 6.6 | 310 x 50 (low window) |
| Goals pill; "what next?" pill (the guide's switch) | under status, left | 104 x 32, 110 x 32 | 5.3 high | 113 x 36 |
| Letter chip, Bell (with count), menu | under status, right | 36 x 36 each | 6.0 | 40 x 40 |
| Pause; speed (one button, steps 1x, 2x, 4x) | row above dock, left | 42 x 34 each | 7.0 x 5.6 | four of 40 x 36 |
| Undo chip (when there is something to undo) | same row, middle | 95 x 34 | 5.6 high | as today |
| Turn left, turn right, zoom out, zoom in (new, MT-03) | same row, right | 36 x 34 each | 6.0 x 5.6 | none |
| Dock: nine categories and clear, one row, no key caps | bottom, `B`+6, full width | 34 x 34 in a 44 px row, 36 px apart | 5.7 | 44 x 44, 48 apart |
| Tray: cards in two columns over the dock; the control row moves above it | over the dock | 183 x 52 to 72 | 30 x 9 to 12 | 176 x 90 |
| Letter: a sheet from under the status to the bottom; text scrolls; "listen", "begin" fixed | sheet foot | 169 x 44, 193 x 44 | 7.3 high | as today |
| Building's panel: a sheet over dock and control row, at most 40 % of the height; actions in its foot | bottom | actions 40 high, close 36 x 36 | 6.6, 6.0 | side panel |
| Menu: a sheet, one column, no key caps; the voice setting becomes a row here | bottom | rows 370 x 46 | 7.6 high | two columns |

**The map keeps [mock]:** 598 of 874 px between the two clusters (68 %) and 84 % of the
screen's area; at 440 x 956, 680 px (71 %) and 86 %; in the guessed tab of 402 x 690, 510 px
(74 %). With a tray or a panel open: 480 px (55 %). Sideways today: about 130 of 256 px.

**Below 44 px, and why.** The visible size is 32 to 36 px (5.3 to 6.0 mm); platform guidance
asks for 44 (7.3 mm), the accessibility minimum is 24. The rule for this arrangement:
a control may be under 44 only if a wrong press costs nothing and one more press undoes it
(a category, a speed, turn, zoom, a pill, Bell, menu, close), its press area is 44 px in
one direction (the dock's row is 44 high; the pills and squares take 4 px of free map
around them), and centres are 36 px apart or more. Whatever spends, removes or leaves
("begin", OK of a draft, "demolish", load, to the title) is 44 high and stands apart from
its neighbour. The dock is the tightest: 36 px apart at 402 (38 at 440). If a thumb
mis-hits there, the fallback is that locked categories take no place (six buttons of 60 px
in mission 1), or a second row (44 px more). Captions of 10 px (1.7 mm) in the status are
the smallest text; if they are too small the strip grows to 44 px with 11 px captions.

## 3. The rule that selects it

- The box is the page's box of `D_touch_see_and_reach` (visual viewport, insets, debug line):
  reused as it is.
- A third mark beside "low" and "full": **`data-rc-window="tall"` when the box is narrower
  than 500 px** (a new tunable beside `lowWindowHeightPx`, same number, same reason: the
  handheld class). The width is asked first: narrow gives "tall"; else lower than 500 gives
  "low"; else "full". So 402 x 690 to 440 x 956 is "tall", 826 x 256 to 956 x 440 stays
  "low", and a turn of the phone moves between the two with the same panels open. Size
  alone decides, never the device.
- 500 to 1024 px of width (a tablet upright, 834 x 1194) is untouched: still the wide
  arrangement, which overlaps there. That stays MT-06b and MT-10.
- Designed for 402 x 690 and up; from 375 px of width it must still hold (the dock at
  34 px apart); below that the dock scrolls sideways. A tablet's narrow split window gets
  "tall" without more work.
- Reused from the low-window rules: the one-row status (ring alone, caption over value,
  notes on a press), the guide put away behind a switch, the letter with a fixed foot, one
  Herald card with the rest in the log, panels that scroll inside the box, `windowClass.ts`,
  the walk of `tools/shots/src/touchLayout.ts`. New markup is needed in three places only:
  the speed button, the camera buttons, the voice row in the menu.

## 4. Order of work (sessions optimistic; realistic = times 1.3)

| Package | Content | S |
|---|---|---|
| MT-23 (new) | Mark "tall", its tunable and tests; top cluster; dock in one row without key caps; control row with pause, speed button and undo; tray in two columns; layout walk at 402 x 874, 440 x 956, 402 x 690 | 3 |
| MT-24 (new) | Sheets: letter, building's panel, Herald log and card, menu with the voice row, dialogs, victory card, title and saves in one column | 3 |
| MT-03 (pulled forward) | Turn and zoom buttons. Without them an upright player cannot zoom at all: there is no pinch yet | 1 |
| **First build** | **everything seen and reached upright, view turns and zooms** | **7 (9 realistic)** |
| MT-02, MT-04, MT-05 | As planned (6). The draft bar takes the control row's place while a draft stands | 6 |
| MT-25 (new) | The selected tile and a draft are brought into the free band; OK and discard at the bottom; mirror for the left hand (part of MT-08 moved forward) | 2 |

Changed in the plan: MT-16 (handheld shell) is designed upright first, 6 becomes 4 since
MT-23 and MT-24 deliver its plain form; MT-18 2 becomes 1; MT-19 loses the "turn the phone"
screen and keeps "a turn keeps the draft and the open sheet" (1); MT-22 looks at upright
first. Unchanged: MT-00, MT-06b, MT-07 to MT-15 (the tablet), MT-17, MT-20, MT-21.
**Track: 55 to 58 optimistic, 72 to 75 realistic (was 50 to 53, 65 to 69).**

**Thrown away: no code.** The sideways arrangement just built (3 sessions) stays as the
phone's second orientation under its own mark and its own check. Dropped on paper: the
"turn the phone" screen and the sideways-first design of the handheld shell (proposal 6.3).
The lasting price is three arrangements (wide, low, tall): every later panel is laid out
and checked three times, roughly a tenth more on each interface task per extra arrangement.

**Left out of the first build:** pinch and one-finger panning with a tool in hand; the
draft (a tap with a tool still builds at once, a drag still lays road); knobs; dragging a
sheet (so the small line at a sheet's top is not drawn yet); hover texts by tap; touch
words in the guide; the tablet upright; a status sheet; sound and sign-in places.

## 5. Building on a narrow, tall map

At the opening zoom a tile is 38 px wide: 10 tiles across and about 27 rows down. Streets
that run across leave the view after ten tiles, so the player pans more than sideways, and
panning with a tool in hand is exactly what builds by accident today. MT-02 and MT-04
should follow the first build at once. The turn buttons gain weight: a quarter turn lays a
long street along the tall axis. A thumb reaches the lower half; the draft suits that well
(point anywhere, confirm at the bottom), and MT-25 keeps what was pointed at out from under
the sheets. Tablet: nothing changes.

## 6. Risks

1. **The dock at 36 px apart** is under platform guidance; a real thumb may mis-hit, and
   four more categories unlock later. Sign: the first look on the phone. Answer: section 2.
2. **Accidental building grows** until the draft exists, because upright means more panning.
   Answer: MT-02 to MT-05 directly after the first build, not after the tablet work.
3. **Three arrangements for good.** The Council's pages and trade tables of M2 need a shape
   for 386 px of width; MT-15 must come before M2-19 as before.

## 7. Unknown until a real phone is looked at

The box a browser tab gives upright (690 is a guess) and the two insets (62 and 34 assumed);
whether the browser's own bottom bar and the home gesture take presses meant for the dock;
whether 34 to 36 px is comfortable for the owner's thumb and 10 px captions can be read;
whether the status strip still fits at a larger interface scale (FR-A11Y-01); frame rate
upright; whether the voice setting is missed on the screen once it lives in the menu.
