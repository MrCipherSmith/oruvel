# Touch play: corrections to the specification

> Ready to apply, **not applied**. For each document: the place, the present text in a few
> words, and the new text in full. The plan is `touch-plan.md`; the reasons are in
> `touch-proposal.md`.
>
> Marks on a correction:
> **[A3] [A5] [A7] [A8] [A9] [A10] [A11]** depends on an assumption of the plan's section 12
> that the owner has not confirmed; **[ACC]** depends on the design of accounts and cloud
> saves, which is another line of work, and must not be applied before it; **[MT-00]**
> carries a number that the device check will replace; **[VOICE]** belongs to the voice
> line and is listed only so that it is not forgotten. A correction with no mark follows
> from the owner's answers of 2026-12-24 or from the review and can be applied as it is.

## 1. `docs/planning/decisions.md`

Append at the end (the file is append-only; a later entry wins).

```
- D_touch_play: decided by the owner on 2026-12-24. The game is to be good on phones and tablets, and not by scaling the desktop screen down: the mechanics are made for touch and the screens are arranged for the device. Scope: the tablet in both orientations and the phone held sideways; a phone held upright shows a "turn the device" screen, and a full upright design is not planned. Devices: an iPhone and an iPad. On them the system's browser engine (the one Safari uses, also inside the home-screen app) is the first engine of the touch work, and a defect there blocks it; Android should work and is not checked; on the Mac D_browser stands. The mechanic follows the pointer of each gesture, not the device: a mouse or trackpad keeps click-and-build (D_tools_stay, D_drag_gives_up); a finger or pen never builds, clears or spends by a gesture, it makes a draft that is built by OK. One finger on the map always moves the view; hover, long press and double tap are never needed and have no meaning in the game. Two interface shells share the same panels: the wide shell (Mac and tablet) and the handheld shell (phone). The simulation, the content, the commands and the save format do not change. The work is a track of its own beside M2 (roadmap "MT"), is no part of M1's exit, and starts with a check on the two devices. Requirements FR-TCH-01 to 16, NFR-PERF-08, NFR-USE-03; constraints TCH-*. This supersedes the touch and phone part of D_non_goals and of NG5; gamepads, Windows and Linux stay out. Accounts and cloud saves, chosen by the owner on the same day, are a separate decision and are not part of this one.
```

Not an entry of this line, but needed beside it (see the plan, section 8): a decision on
the opening zoom. `D_zoom_closer` says "default 36"; a new town opens at 54
(`FIRST_ZOOM_STEP` in `apps/game/src/game.ts`). Either the constant is corrected or a
short entry records 54 as wanted. **[A10]**

## 2. `docs/planning/prd.md`

### 2.1 Section 3, NG5

Present: "One Mac with mouse or trackpad and keyboard. No touch, gamepad, phone, Windows or
Linux testing."

New:

```
- **NG5** A Mac with mouse or trackpad and keyboard, and, by D_touch_play, an iPad in both orientations and an iPhone held sideways, played by touch. No gamepad; no design for a phone held upright (it shows a "turn the device" screen); no Android, Windows or Linux testing.
```

### 2.2 Section 2, the note on G1

Add after the existing note:

```
**Note on G1 (D_touch_play).** G1's numbers are for the Mac. For the iPad and the iPhone the matching contract is NFR-PERF-08, and "almost no setup" means: open the address, add the game to the home screen once (FR-TCH-15).
```

### 2.3 Section 9, first paragraph

Present: "...the map keeps the whole window, and panels appear where the player is
working."

Add one sentence:

```
There are two shells over the same panels: the **wide shell** below (Mac and tablet) and the **handheld shell** for a phone held sideways (9.7, FR-TCH-12). Both are designed for this game (UI-M13, UI-X5).
```

### 2.4 Section 9.1

Heading, present: "Screen layout (1280x800 logical pixels minimum, UI-S1)". New: "Screen
layout of the wide shell (window sizes in FR-UI-11 and FR-TCH-01)".

In the table, three rows change and two are added:

```
| **Inspector drawer** | right edge, slides in | (present text, and:) It closes with Escape, with its close button, or with a click or tap on empty ground while no tool is in hand. When a person and a building lie under one tap, it opens on the person and offers the other as a chip at its top (FR-TCH-14). |
| **Undo chip** | bottom right, in the place of the draft bar | (present text unchanged) |
| **Build dock** | bottom centre | (present text, with "Hover or click opens the tray" replaced by:) A click or tap opens the **tray**. |
| **Camera cluster** | right edge, above the bottom row | Two buttons that turn the view a quarter, shown always; two that zoom one step, shown once a touch has been seen in the session (FR-TCH-04). |
| **Tool chip and draft bar** | bottom left of the dock; bottom right | The chip names the tool in hand and carries the control that puts it down. The bar belongs to a standing draft: price, what it buys, the reason or warning in words, "discard" and "OK" (FR-TCH-05, FR-TCH-07). |
```

After the table, add subsection **9.1.1 Arrangements by window**:

```
The wide shell has two arrangements. From 64 rem of width it is the diagram above. Below that (a tablet held upright, a narrow desktop window) the time control moves to the lower left, the goals fold to one pill beside the guide, and the dock takes a row of its own; reading is at the top, acting at the bottom. The handheld shell is described in 9.7. The diagrams of `docs/planning/touch/touch-proposal.md`, sections 6.1 to 6.3, are part of this section.
```

(When applied, copy the three diagrams of the proposal's 6.1, 6.2 and 6.3 here unchanged.)

### 2.5 Section 9.2, the Year Ring

Present: "Hovering shows the date in words, days to the next season, and the forecast with
its stated confidence."

New:

```
Hovering, or a tap, shows the date in words, days to the next season, and the forecast with its stated confidence; in the handheld shell these lines stand in the status sheet. The handheld shell draws a compact ring of about 44 logical pixels with the hand, the season arcs and the forecast band, without glyphs.
```

### 2.6 Section 9.3, the input table and the scroll bullets

Row label, present: "Zoom (four fixed steps)". New: "Zoom (six fixed steps, D_zoom_closer)".

Add a fifth column, **Touch (finger or pen)**, with these cells, row by row:

```
| Move the view | one-finger drag on the map, with or without a tool; two-finger drag |
| Zoom | pinch; the "+" and "-" buttons of the camera cluster |
| Rotate by 90 degrees | on-screen buttons |
| Select / inspect | tap |
| Move focus between controls | (none) |
| Choose a building | tap dock and card; in the handheld shell "Build", then the sheet |
| Place | tap to point: a draft appears and stays; tap again or drag a knob to adjust; "OK" builds; "turn" and "flip bend" are buttons of the draft bar |
| Cancel tool / close top panel | "discard" on the draft bar; the "x" of the tool chip; a panel's close button; the system's "back" |
| Pause, speeds | time control |
| Lens wheel | tap Lens |
| Council, Valley Map, Almanac, Herald log | buttons |
| Undo last placement | undo chip |
| Quick save, quick load | menu |
```

Bullet, present: "Zoom has four fixed steps (REN-M3; architecture "Camera")." New:

```
- Zoom has six fixed steps: 16, 24, 36, 54, 81 and 120 logical pixels per world unit (D_zoom_closer; architecture "Camera"). Wheel and trackpad-pinch deltas are accumulated and one step is taken when the sum passes `ui.zoomStepDelta`; the rest of an inertial scroll is discarded for `ui.zoomSettleMs` so one flick moves one step. Both values are shell settings, not simulation data. A pinch of two fingers on a touch screen is not a wheel event; it follows FR-TCH-04.
```

### 2.7 Section 9.3, rules FR-UI-01, 03, 04, 06, 08, 11, 12

```
- FR-UI-01 One input router decides who gets each pointer, wheel and key event in a fixed order: modal dialog, text field, an active drag, the current tool, the camera (UI-M2). A drag that starts on the map continues over panels. Every gesture is handled by the kind of its own pointer (FR-TCH-02); for touch and pen pointers the order after the text field is the one of FR-TCH-03.
- FR-UI-03 Every placeable has a preview before anything is built. With a mouse or trackpad it is a ghost that follows the pointer; with a finger or pen it is a draft that stands where the player pointed (FR-TCH-05). In both it is tinted "valid" or "blocked" with a pattern as well as a colour, shows the cost, the service or desirability reach, and a one-line reason when blocked. Validity always comes from the simulation (REN-X5, SIM-M15).
- FR-UI-04 Every refusal produces a short message and a soft sound; nothing fails silently. For a mouse the message is at the pointer. For a touch it is in the draft bar and stays as long as the draft stands; a refusal with no draft stays above the bar's place for `ui.refusalSeconds`. A refusal is never removed because the finger lifted.
- FR-UI-06 Everything the player can click or tap has a name and a second line that explains it. Where the pointer can hover they are a tooltip, the second line after a longer hover. They are also reachable without hover: as a visible label, or as a note opened by a click or tap. No information exists on hover alone (FR-TCH-08).
- FR-UI-08 The camera has a fixed tilt, four headings and six fixed zoom steps between a near and a far limit (REN-M3, D_zoom_closer). With a mouse or trackpad the change between steps is eased and centred on the pointer. During a touch pinch the scale follows the fingers and settles on the nearest step when they lift, centred between them; the zoom buttons step about the middle of the map area that no panel covers (FR-TCH-04). Rotation animates and keeps the centre tile. Camera position is kept in the save's interface section, which is not simulation state and is not hashed (FR-SAVE-14).
- FR-UI-11 With mouse and keyboard, window sizes from 1024x640 to 2560x1440 are supported (D_drag_gives_up); the window classes for touch are in FR-TCH-01. In every supported window the layout reflows without overlap and with no control outside the window (FR-TCH-11). Full screen is offered in settings where the browser allows it.
- FR-UI-12 Destructive actions (demolish occupied houses, delete a save, restart a mission, overwrite a manual save) ask for confirmation; nothing else does. "OK" on a draft is the act of building, not a confirmation in this sense; for a clearing by touch the question comes after "OK".
```

### 2.8 New section 9.7 "Touch play (D_touch_play)"

Insert after 9.6. The classes of FR-TCH-01 are in CSS pixels of the window.

```
### 9.7 Touch play (D_touch_play)

A finger points; a button builds. One finger on the map always moves the view. Nothing needs hover, a key, a long press or a double tap. The rules, the commands and the saves are the same as with a mouse.

| Id | Requirement | Constraints |
|---|---|---|
| FR-TCH-01 | **Window classes.** The wide shell serves windows whose shorter side is at least 500 px; by touch it is supported from 700x500. The handheld shell serves windows whose shorter side is under 500 px and that are wider than tall, from 560x250 (a phone's browser tab showed 826x256 on 2026-12-24; touch plan, section 13). A handheld window taller than wide shows a screen that asks to turn the device or to widen the window, with the town's name and date; the town is paused under it. The shell is chosen again whenever the window changes, and a standing draft and an open panel survive the change. | TCH-M6, TCH-M7 |
| FR-TCH-02 | **The pointer decides, gesture by gesture.** A gesture made with a mouse or trackpad pointer builds as section 9.3 says. A gesture made with a finger or a pen never sends a command that places, clears or spends; it can only make, change or discard a draft. The device's name is never asked. A draft that stands is finished the way it was begun: while it stands, a mouse click on the map points like a tap, and only "OK" (or Enter) builds; "discard", Escape or the right button throws it away. A touch that begins during a mouse drag, and a mouse press that begins during a touch drag, are ignored until that drag ends. | TCH-M1, TCH-M3 |
| FR-TCH-03 | **Order for touch.** After the modal layer and the text field: two fingers on the map are the camera and end any one-finger gesture without a tap; one finger that starts on a knob drags that knob; one finger on the map that moves farther than `ui.touchTapSlopPx` moves the view, with or without a tool; one finger that lifts within it is a tap, which points with a tool in hand and selects with none. Two fingers lifting one after the other are never a tap. | TCH-M2, UI-M2 |
| FR-TCH-04 | **Camera by touch.** One-finger drag moves the view. A pinch zooms: the picture follows the fingers and settles on the nearest zoom step when they lift, centred between them; the two fingers also move the view. Two on-screen buttons zoom one step each and two turn the view a quarter each. "Show me", following a walker and the zoom buttons aim at the middle of the map area that no panel covers. With "calm picture" (FR-A11Y-05) the view does not glide after a flick. | REN-M3, TCH-M2 |
| FR-TCH-05 | **The draft.** A tap with a tool in hand makes a draft: the preview of FR-UI-03, standing on the map after the finger has lifted. The draft bar, in a fixed place, shows its price, what it buys, and the reason or the warning in words. "OK" builds it; "discard" removes it. "OK" on a blocked draft builds nothing and says the reason again with the refusal sound. The view can be moved, zoomed and turned while a draft stands. A draft has round knobs of at least 48 px, drawn beside the tile they move and not on it, by which its end, its corner or its place is dragged. After "OK" the tool stays in hand (D_tools_stay) and the undo chip takes the bar's place. | TCH-M3, TCH-M4, REN-X5 |
| FR-TCH-06 | **Drafts by tool.** Road: the first tap marks the start, the next sets the end, the path is the L-shape of FR-ROAD-07 and "flip bend" is a button of the bar. House lots and flood plots: first corner, then the opposite corner, inside the size rules of the kind. One building: a tap sets the ghost, another moves it; "turn" is a button of the bar where the kind can be turned. Clear: a tap marks the thing under it, another tap sets the opposite corner of a rectangle; the bar lists what would go and what comes back; the question of FR-UI-12 comes after "OK". | TCH-M4 |
| FR-TCH-07 | **Putting a tool down.** While a tool is in hand a chip names it and carries a control that discards the draft if one stands and puts the tool down if none does. The system's "back" does the same after closing the top panel. | TCH-M4 |
| FR-TCH-08 | **Nothing on hover alone.** Price, reason, reach, the "would be cleared" highlight, the date in words, the forecast, the lines of the purse and of arrivals and departures, the state of each goal, and the name and second line of every control are all reachable by taps: on the draft and its bar, as labels, or as notes. | TCH-X1 |
| FR-TCH-09 | **No hidden gestures.** No action needs a timed press, a double tap, a twist, or more than one finger: zoom has buttons, and a draft can be adjusted by tapping. A long press and a double tap have no meaning anywhere in the game. | TCH-X2, UI-M2 |
| FR-TCH-10 | **Sizes for fingers.** When the last pointer seen was a touch or a pen, every control is at least 44 px in both directions, 48 px for those pressed often (dock, time control, camera cluster, draft bar), with at least 8 px between neighbours. Body text is at least 16 px in the handheld shell and 15 px in the wide shell on touch; no text is under 13 px. The interface scale of FR-A11Y-01 applies on top. | TCH-M9, UI-S1 |
| FR-TCH-11 | **Everything inside the window.** In every supported window no control lies outside the window, under another control, or inside the device's safe-area insets; the map runs under the insets to the glass. No control and no knob stands within 20 px of the left and right edges of a handheld window. | TCH-M6 |
| FR-TCH-12 | **The handheld shell.** No bar spans the window. Controls stand in two clusters at the lower corners: at the left "Build" and "Clear", and the tool chip while a tool is in hand; at the right the camera cluster and the draft bar. Pause with the current speed and the bell stand at the top right; a compact status (Year Ring, purse with trend, mood, one goals pill) at the top left opens the status sheet. The screen has three states: *watching* (as described), *placing* (status shrinks to the purse and the pause; guide, goals and Herald cards fold into the bell's count), and *reading* (inspector, Herald log, letter, Council and menu open as a sheet of at most half the width; "show me" centres its target in the free half). Text never stands in a bar over the map. One Herald card shows at a time; warnings stay until dismissed. A setting mirrors the clusters for left-handed players. | TCH-M7, TCH-M8, UI-M13 |
| FR-TCH-13 | **The browser keeps out.** Inside the game a pinch or a double tap never zooms the page, a pull never reloads it, a press never selects text or opens the system's callout, and the map never scrolls the page. | TCH-M5 |
| FR-TCH-14 | **People and the inspector.** By touch a tap selects the nearest person within `view.touchPersonReachPx` of it, before the building or tile under it; when a person and a building both lie under the tap, the inspector opens on the person and offers the other as a chip. A tap on empty ground with no tool in hand closes the inspector. | TCH-M4 |
| FR-TCH-15 | **Home screen and copies.** On a phone or tablet the game explains once, with pictures, how to add it to the home screen, and the explanation stays reachable from the menu. "Keep a copy" hands the save file to the system's share sheet where there is one, and downloads it otherwise; "Bring a copy back" opens the system's file picker. | SAV-M9, TCH-M11 |
| FR-TCH-16 | **Words for touch.** The guide and the hints name the actions of the input last seen: fingers and buttons after a touch, keys and mouse buttons after a key or a mouse. Key caps on buttons and cards, and the hotkey list in settings, are hidden until a key has been pressed in the session. Both languages are complete for both sets. | UI-M6 |
```

### 2.9 Section 9.6, FR-A11Y-01 and FR-A11Y-06

```
| FR-A11Y-01 | An interface scale setting with three steps (100%, 115%, 130%); at 130% no control is cut off in the smallest supported window of each class (FR-UI-11, FR-TCH-01). | UI-S1 |
| FR-A11Y-06 | No timed input is ever required; no action needs a double-click, a double tap, a long press, more than one finger, or a key chord held for more than one modifier (FR-TCH-09). | UI-M2, TCH-X2 |
```

### 2.10 Section 10

```
| FR-SAVE-06 | **Keep a copy** writes a save to a file the player chooses, or hands it to the system's share sheet on a phone or tablet (FR-TCH-15); **Bring a copy back** reads such a file and adds it as a new save without replacing anything. Both are in the menu and on the title screen. | SAV-M9, SAV-M12 |
```

**[ACC] [A3]** FR-SAVE-11, present: "...a one-time notice recommends installing the game
as an app and keeping a copy now and then." Proposed, to be re-read against the accounts
design before it is applied:

```
| FR-SAVE-11 | On first start (web route) the game asks the browser to protect its storage and shows the result in settings. If protection is not granted, a one-time notice recommends installing the game as an app and keeping a copy now and then. On an iPhone or iPad the notice comes before the first town is founded and recommends the home screen, because a town made in the browser tab is expected not to be visible to the home-screen app. | SAV-M8, SAV-S4 |
```

FR-SET-01: in **Picture**, after "full screen" add "(where the browser allows it)". In
**Interface**, add "camera buttons: by input or always; mirrored controls (handheld
shell)". In **Keys**, add "shown once a key has been pressed (FR-TCH-16)".

**[MT-00]** FR-SET-03:

```
| FR-SET-03 | The default picture preset is "balanced" on the Mac; on the iPad and the iPhone it is the preset recorded by the device check for each (NFR-PERF-08). If the frame rate stays below 30 for a sustained period the game suggests "fast" once, and never changes it silently. | REN-M12, REN-M13 |
```

**[A3]** FR-OFF-03, add a sentence:

```
On an iPhone or iPad there is no install prompt: the player, or the developer once, adds the game to the home screen by the browser's own command, guided by the card of FR-TCH-15.
```

**[VOICE]** FR-AUD-01: "sound starts only after the first click" becomes "sound starts only
after the first click or tap, is paused while the page is hidden and resumes on return".

### 2.11 Section 11

```
| NFR-PERF-05 | Paused and idle, the game lowers its drawing rate; fans should not spin up on the title screen or while paused, and a phone or tablet does not warm up. | G1 | REN-S2 |
| NFR-REL-02 | Loss of the graphics context (sleep, GPU reset, and on a phone or tablet any switch to another app) recovers without losing the city or the picture. | G6 | REN-M14 |
| NFR-USE-02 | Minimum window with mouse and keyboard 1024x640; text readable at interface scale 100% on a 13-inch display. | G1, G3 | UI-S1, UI-M12 |
```

New rows **[MT-00] [A9]**:

```
| NFR-PERF-08 | **The touch performance contract (D_touch_play).** In the reference scene of NFR-PERF-01, at least 30 frames per second on the owner's iPad and iPhone (the models recorded by the device check) at the preset each gets by default, in the home-screen app, and still so after 15 minutes. Provisional until the device check has run; its numbers replace this sentence's "30" only upward. | G1 | REN-M13, REN-M12, TCH-M10 |
| NFR-USE-03 | The smallest supported windows by touch are those of FR-TCH-01; in each, FR-TCH-10 and FR-TCH-11 hold at interface scale 100%. | G1, G3 | TCH-M6, TCH-M9 |
```

(NFR-PERF-01 itself does not change: it stays the Mac's contract.)

### 2.12 Section 16.2, exit criteria

EX-07, add: "NFR-PERF-08 measured on the iPad and the iPhone." EX-11, add: "The rehearsal
is repeated on the iPad and the iPhone: from the address to a playing town on the home
screen." **[A11]** New row:

```
| EX-13 | Touch: every FR-TCH requirement is checked on the owner's iPad (both orientations) and iPhone (held sideways) from the home-screen icon; one session of 60 minutes on each ends with no defect of severity "blocks play" or "loses progress"; the persistence checklist of spike S3 has passed on both. | G1, G3 |
```

### 2.13 Section 17, Out of Scope

Present: "Safari as a guaranteed browser (depends on spikes S1 and S3; REN-S4, SAV-S4)."
New:

```
- Safari as a guaranteed browser **on the Mac** (depends on spikes S1 and S3; REN-S4, SAV-S4). On the iPhone and the iPad its engine is the supported one (D_touch_play).
- A design for a phone held upright; Android as a checked platform; gamepads (NG5).
```

### 2.14 Risks and traceability

New risk row after R13, and a new story row after US-019:

```
| R14 | The browser engine of the iPhone and iPad differs where the game relies on it (baked figure animation, storage, context loss), or a phone cannot hold the frame rate. | medium / high | The device check comes before any touch package (roadmap MT-00); the rigid-part figure fallback of the roadmap's R-02; phone presets and the split of instanced meshes by region (MT-20); context loss handled (REN-M14). |
| US-020 Touch play | FR-TCH-01..16, NFR-PERF-08, NFR-USE-03 | G1, G3 | P3 | TCH-M1..M11, TCH-X1..X4, TCH-S1..S3, UI-M2, REN-M12..M14 | UI (two shells, input routing for touch) |
```

(The fourth column of the story row follows the table's present form and must be checked
against it when applied.)

## 3. `docs/planning/tech-bestpractices.md`

### 3.1 Changelog

```
> - **rev 3 (date of applying): touch play (D_touch_play).** New section "Touch Constraints" with ids TCH-M1..M11, TCH-X1..X4, TCH-S1..S3. Wording changes: UI-M2, UI-S1, REN-M12, REN-M13, REN-S2, REN-S4, SAV-M9, SAV-S4. No existing id was removed or renumbered.
```

### 3.2 New section, after "UI Constraints"

```
## Touch Constraints (iPhone and iPad first; D_touch_play)

### MUST

- [ ] TCH-M1 The mechanic of a gesture is chosen from `PointerEvent.pointerType` of that gesture (`touch` and `pen`: draft; `mouse`: immediate). [DOC: Pointer Events]
- [ ] TCH-M2 The one `InputRouter` of UI-M2 also owns touch. It tracks at most two touch pointers; gesture recognition (tap, one-finger move, pinch, knob drag) is pure logic, tested with plain event descriptions and no browser. [ARCH]
- [ ] TCH-M3 No handler of a touch or pen pointer on the map enqueues a command that places, clears or spends. Such commands come only from the confirm action of a standing draft. A test per tool proves it. [D_touch_play]
- [ ] TCH-M4 The draft lives in the tool state machine in `apps/game`, not in a component and not in the renderer; its validity, price and reason come from the core as for a ghost (REN-X5, SIM-M15). [ARCH]
- [ ] TCH-M5 The map surface has `touch-action: none`; panels have `touch-action: manipulation`; scrolling lists `pan-y`; the page has `overscroll-behavior: none`; text selection and the system callout are off on the interface. Page zoom is prevented by these rules, not by the viewport's `user-scalable`, which this engine ignores. [PRACTICE; DEVICE CHECK]
- [ ] TCH-M6 The viewport declares `viewport-fit=cover`. The map canvas and `#ui-root` take their size from one box that follows the visible viewport (not `100vh`). Interactive elements keep out of `env(safe-area-inset-*)`; the map does not. [PRACTICE; DEVICE CHECK]
- [ ] TCH-M7 The shell (wide or handheld) is chosen from the window's size alone and again on every resize; the pointer's kind never chooses the shell, and the window's size never chooses the mechanic. [D_touch_play]
- [ ] TCH-M8 A panel is a body without a frame; each shell supplies the frames (drawer or sheet, dock or grid). A test lists the panels of both shells and fails when one is missing in either. [ARCH]
- [ ] TCH-M9 Touch target sizes (44 and 48 CSS px, 8 px apart) are theme tokens; the layout check measures them at the touch sizes. [PRACTICE: platform and accessibility guidance on target size]
- [ ] TCH-M10 On iPhone and iPad the system's browser engine is the first engine of the touch track: a touch package is closed only after its device check there, and a defect there blocks it (changes REN-S4 for these devices). [D_touch_play]
- [ ] TCH-M11 Whatever this engine allows only inside a user's gesture (opening the audio context, the share sheet, the storage-protection request) is called from a tap handler, never from a timer or a load event. [PRACTICE; DEVICE CHECK]

### MUST NOT

- [ ] TCH-X1 No information and no control on hover alone. `:hover` styles stand inside `@media (hover: hover)`.
- [ ] TCH-X2 No required timed press, double tap, twist or gesture of more than one finger; no meaning given to a long press or a double tap.
- [ ] TCH-X3 No test of the user-agent string or of a device name; no second path for rules, commands or saves because of touch.
- [ ] TCH-X4 No touch layout or control scheme taken from another game (UI-X5, ORG-M1).

### SHOULD

- [ ] TCH-S1 Emulated device runs (tablet and phone descriptors, touches only) are run locally before a touch pull request. The browser tier carries only the layout check at four touch sizes (826x256, 667x375, 834x1194, 375x667).
- [ ] TCH-S2 On a phone the town draws at 30 frames a second by default, with 60 as a setting; the screen is kept awake while the town runs and the page is visible.
- [ ] TCH-S3 Android is not checked. Nothing is written that is known to work on one platform only without a fallback.
```

### 3.3 Changed wording of existing constraints

```
- [ ] UI-M2 One `InputRouter` owns pointer, wheel and keyboard routing with the priority order in `architecture.md` (modal > text focus > pointer capture > tool > camera). Canvas drags use pointer capture. Touch and pen pointers follow TCH-M2 and TCH-M3. [ARCH]
- [ ] UI-S1 Sizes in `rem` with a UI-scale setting; test at the smallest supported window of each class (1024x640 with a mouse; the touch sizes of TCH-S1).
- [ ] REN-S4 On the Mac keep Safari as a smoke-tested second browser; a Safari-only defect there does not block a release. On iPhone and iPad its engine is the first engine (TCH-M10).
- [ ] SAV-M9 Export to file and import from file are always available from the main menu and in-game; import never overwrites an existing slot. Where the system has a share sheet for files, export uses it; the import field does not filter by a file type the system does not know. [stack decision]
- [ ] SAV-S4 Recommend Chrome-installed as the default at first run on the Mac, and the home screen on iPhone and iPad; treat Safari on the Mac as supported only if S3 passes there. On iPhone and iPad S3 must pass.
```

**[MT-00]**

```
- [ ] REN-M12 Device pixel ratio is capped through hardware scaling (default cap 1.5, user setting); on the iPad and the iPhone the default is the one recorded by the device check. The canvas resizes with the window. [PRACTICE; SPIKE S1; DEVICE CHECK]
- [ ] REN-M13 Meet the render budget in `architecture.md` (at least 30 fps, at most 200 draw calls, at most 600k triangles in the reference scene: up to 1,000 building instances including beautification and 300 rendered figures); a dev overlay shows the live numbers. The iPad and the iPhone have a row of their own in that budget, set from the device check. [SPIKE S1; DEVICE CHECK]
- [ ] REN-S2 Reduce the frame rate when paused and idle to keep a fanless laptop cool and a phone's battery full (see TCH-S2).
```

**[ACC]** SAV-M8 keeps its text; the notice's wording on iPhone and iPad follows FR-SAVE-11.
**[VOICE] [A8]** INF-M5: "music may be runtime-cached" would become "music and voice may be
runtime-cached, fetched for a mission when first needed".

## 4. `docs/planning/architecture.md`

**Camera**, second bullet. Present: "...zoom (wheel or pinch deltas accumulated into four
fixed zoom steps) and rotate (keys, buttons)." New:

```
...zoom (wheel or trackpad-pinch deltas accumulated into six fixed zoom steps: 16, 24, 36, 54, 81, 120 px per world unit; a two-finger pinch on a touch screen scales the view live and settles on the nearest step) and rotate (keys, buttons). The camera keeps a **view inset**: the part of the window that panels cover, so that zoom buttons, "show me" and following aim at the free part.
```

**Render budget**, heading and one new row **[MT-00]**:

```
| Touch devices (D_touch_play) | The owner's iPad: the same budget. The owner's iPhone: frame rate as above; triangles on screen provisionally at most 300k, reached by splitting instanced meshes by map region so that a narrow view culls most of the town (today one instanced mesh is culled as one object and a phone submits the whole town); fewer townspeople, who are a view-only layer. All numbers are replaced by the device check. |
```

**UI, "Input routing"**, add at the end:

```
Touch and pen pointers (D_touch_play): the router tracks two; (6) two fingers on the map are the camera; (7) one finger on a draft's knob drags it; (8) one finger that moves on the map moves the view, in every tool; (9) a tap points with a tool and selects without one. The kind of each pointer event decides between this and the mouse rules.
```

**UI, "Tools"**, add:

```
For touch the tool keeps a **draft**: a preview that outlives the gesture, with `point`, `grab`, `confirm` and `discard`. Commands leave only on `confirm`. Mouse gestures commit on release as before.
```

**UI, "Panels"**, add:

```
Each panel is a body; the wide shell and the handheld shell give it a frame (TCH-M8). The shell is chosen by window size.
```

**S3 Save persistence**, heading "(Chrome and Safari)" becomes "(Chrome and Safari on the
Mac; Safari's engine on iPhone and iPad)", and the checks are repeated there in the browser
tab and from the home screen. **"Not verified in this session"**, add:

```
- On iPhone and iPad (to settle by the device check of the touch track): float textures for the baked figure animation; whether a browser tab and the home-screen app share storage; removal of a tab's storage after days without a visit; full screen; page zoom on panels; edge swipes; the visible height of a tab held sideways; context loss on a switch of apps.
```

**[VOICE]** Audio (brief): "resumed on the first user gesture" stays; add "suspended while
the page is hidden".

## 5. `docs/style-guide.md`

Open point 5 near the end. Present: "55 degrees and 16/24/36/54 are first values; judge
them in the S1 scene." New:

```
5. **Camera tilt and zoom steps.** 55 degrees. The steps are the six of the camera section above (D_zoom_closer).
```

Camera section, after the line with the zoom steps, add **[A10]**:

```
A new town opens at 54 on the Mac and on a tablet and at 36 on a phone, so that a street and the lots beside it fit a small screen. At 16 and 24 a tile is narrower than a fingertip: by touch these two steps are for looking, and a tap with a tool in hand first brings the view to 36.
```

Section 8 (Camera), a new last paragraph (the guide has no part on the interface; the
sizes of controls are in FR-TCH-10):

```
**Knobs of a draft (FR-TCH-05).** A round handle of 48 logical pixels, tied to the draft by a short stem and drawn about 60 pixels beside or below the tile it moves, so that a finger never lies on what it places; near an edge of the window it flips to the other side. It uses the ghost's own "valid" and "blocked" patterns and no new colour.
```

## 6. `docs/planning/roadmap.md`

### 6.1 Section 2, item 7

Add: "The touch devices are the owner's iPad and iPhone (D_touch_play); their models are
recorded by MT-00." **[A9]**

### 6.2 Section 3, milestone summary

New row after M2, and a note under the table:

```
| MT | Touch track (beside M2) | none | The game is good on an iPad in both orientations and on an iPhone held sideways | as the build | L | 53 / 69 / 95 | 24 |
```

```
The touch track (D_touch_play) runs beside M2. It is not on the critical path, is no part of any milestone's exit before M6, and is not in the total above. Its first slice (MT-01 to MT-06b, 11 sessions; its first step, MT-01 and MT-06a, is 3 sessions) can start as soon as M1's input and tool tasks are merged; MT-15 must be merged before M2-19 starts.
```

### 6.3 Rows that say "four zoom steps"

M1-27: "four headings, four zoom steps" becomes "four headings, six zoom steps
(D_zoom_closer)". M1-32: "zoom by accumulated deltas into four steps" becomes "into six
steps".

### 6.4 M2 rows

- M2-17, add to the description: "by touch the wheel opens in the middle of the free map
  and the exact value shows on a tap (FR-TCH-08)".
- M2-19, add to "Depends on": MT-15. Add to the description: "pages are bodies; the wide
  frame is built here, the handheld frame in MT-16".
- M2-22, add FR-TCH-08 and FR-TCH-11 to the ids and "names and second lines reachable
  without hover" to the description.
- M2-23, add: "the context opens on the first click or tap" **[VOICE]**.

### 6.5 Section 6, agent playtests

6b, add a bullet:

```
- **Touch pass** (from MT-13): the same build in headless Chromium with a tablet and a phone descriptor (1194x834, 834x1194, 814x380), touch on, no mouse and no keyboard; a persona acts only through touches. What emulation cannot show (frame rate, the device's own gestures, storage, the notch) is never reported from it; it belongs to the device checks by the owner.
```

6c, new persona row:

```
| **Tablet on the sofa** | Plays with fingers only, on a tablet and on a phone held sideways. Has never used the game with a mouse. | Mission 1 from its first moment, in both tablet orientations and on the phone | Any place where a touch builds, clears or spends without "OK"; anything that cannot be reached, read or closed by a tap; a reason or a price that is gone before it could be read; controls under 44 px; text about keys or mouse buttons; a draft that is lost on turning the device | state reads; tile-to-screen coordinates |
```

### 6.6 New section in 7, after M2: "MT. Touch track"

```
### MT. Touch track (beside M2; D_touch_play)

**Goal.** The game is good by touch on an iPad in both orientations and on an iPhone held sideways, with the same rules, content and saves.

**Scope.** FR-TCH-01..16; FR-UI-01, 03, 04, 06, 08, 11 as amended; NFR-PERF-08, NFR-USE-03; NFR-REL-02 on the two devices. TCH-M1..M11, TCH-X1..X4, TCH-S1..S3.

**Exit criteria.** Every FR-TCH requirement has its check (unit, emulated or device) green; the layout check at the touch sizes is green in the browser tier; NFR-PERF-08 measured on both devices; one 60-minute session on each from the home-screen icon with no defect that blocks play or loses progress; the mouse and keyboard behaviour is unchanged (the existing input and tool tests are untouched and green).

**Dependencies.** M1-32, M1-35 (router and tools); M1-30 before MT-11; M1-38 and M1-39 before MT-12; M1-51 before MT-13. MT-15 before M2-19.

**Size.** L; sessions optimistic 53, realistic 69, pessimistic 95.

| ID | Title | Description | Depends on | Ids | Definition of done | Owner | S |
|---|---|---|---|---|---|---|---|
| MT-00 | Device check | The owner runs `docs/planning/touch/device-check-ru.md` on the iPhone and the iPad; results in `docs/perf/touch-devices.md`; the look after eight days closes it | none | NFR-PERF-08, TCH-M10 | Numbers and pictures committed; the table "result, then what we do" of the touch plan applied | DEV | 1 |
| MT-01 | The page fits the screen | `viewport-fit=cover`; one box for map and interface that follows the visible viewport; safe-area tokens; overscroll, callout and selection off; pointer kind passed to the router; with `?debug=1` the sizes the browser reports are written on screen | none | FR-TCH-11, FR-TCH-13, TCH-M5, TCH-M6 | The kind reaches the router (test); corners photographed on both devices; one picture with the reported sizes in each browser used | CA | 1 |
| MT-06a | Nothing outside a low window | For windows under 500 px of height: one-line status, so that status, goals pill, time control, bell, letter chip and menu are inside a row of 826 px with none on another; guide starts folded; letter keeps its buttons in a footer; the rule "no control outside or under another" and the first touch size, 826x256, in `tools/shots/src/gameLayout.ts` | MT-01 | FR-TCH-11, FR-UI-11, TCH-S1 | The layout check is green in the browser tier at 826x256 | CA | 2 |
| MT-02 | Touch gestures | Pure gesture module; two pointers in the router; one finger moves the view in every tool; pinch in steps; tap | MT-01 | FR-TCH-03, FR-TCH-04, TCH-M2 | Router tests; a drag with the road tool spends nothing (emulated) | CA | 2 |
| MT-03 | Camera cluster | Turn and zoom buttons, actions, text | none | FR-TCH-04 | Heading and zoom change on a tap (emulated) | CA | 1 |
| MT-04 | The draft | `point`, `discard`, `confirm` in the tool machine for all five tools; preview, price and refusal belong to the draft; the pointer-change rule | MT-02 | FR-TCH-02, FR-TCH-05, FR-TCH-06, TCH-M3, TCH-M4 | Per tool: no command before `confirm`; mouse tests unchanged and green | CA | 2 |
| MT-05 | Draft bar and tool chip | Bar with price, reason, discard, OK; chip with "put down"; undo in the bar's place; refusal stays | MT-04 | FR-TCH-05, FR-TCH-07, FR-UI-04 | The reason is on screen 4 s after the finger lifted (emulated) | CA | 2 |
| MT-06b | Nothing outside the window, other sizes | Container rules for narrow windows; dock scrolls inside the window; inspector never wider than the window; three more touch sizes (667x375, 834x1194, 375x667); all four sizes checked again with a draft standing | MT-05, MT-06a | FR-TCH-11, FR-UI-11, TCH-S1 | The layout check is green in the browser tier at the four touch sizes | CA | 1 |
| MT-07 | Targets, notes, words | Size tokens; hover only where it exists; notes on a tap; dock labels; key caps hidden; touch sentences in both languages | MT-06b | FR-TCH-08, FR-TCH-10, FR-TCH-16, FR-UI-06, TCH-M9, TCH-X1 | No control under 44 px at the touch sizes; every text key that names a key has a touch twin | CA | 3 |
| MT-08 | Knobs and live pinch | Knobs and `grab`; "flip bend" and "turn" buttons; live scale settling on a step; view inset | MT-06b | FR-TCH-04, FR-TCH-05, FR-UI-08 | Any pinch ends on a step (test); the knob is clear of the finger (device) | CA | 3 |
| MT-09 | People and the inspector by touch | Touch reach for people; "also here" chips; tap on empty ground closes | MT-06b | FR-TCH-14 | A townsperson is selected by a tap within the reach (emulated) | CA | 1 |
| MT-10 | Wide shell, upright arrangement | Proposal 6.2 | MT-07 | FR-TCH-01, FR-UI-11 | Layout check at 834x1194 and 656x944 | CA | 1 |
| MT-11 | Touch side of render robustness | Preset values for the two devices; screen kept awake while the town runs; app-switch check | M1-30, MT-00 | NFR-REL-02, NFR-PERF-05, REN-M12, REN-M14, TCH-S2 | A switch to another app and back keeps the picture (device) | CA + DEV | 1 |
| MT-12 | Home screen and copies | Home-screen card; share-sheet export; file import; "back" closes the top layer | M1-38, M1-39 | FR-TCH-15, FR-SAVE-06, SAV-M9, TCH-M11 | Export, clear, import gives the same state hash; the copy reaches Files and returns (device) | CA + DEV | 2 |
| MT-13 | Touch checks and persona | Touch run in `tools/shots`; persona brief; protocol rules | MT-06b, M1-51 | TCH-S1, D_agent_playtests | A dry run gives a report with pictures | CA | 2 |
| MT-14 | Tablet round | 60 minutes on the iPad; persona round; fixes | MT-07..13 | EX-13, NFR-USE-03 | Triage committed; no open "blocks play" | DEV + PA + CA | 4 |
| MT-15 | Bodies and frames | Split in inspector, dock and tray, Herald, status cluster, guide, letter; test over both shells | MT-07 | TCH-M8 | Pictures of the wide shell unchanged | CA | 4 |
| MT-16 | Handheld shell | Proposal 6.3: clusters, build sheet, reading sheet, three states, mirror setting; reserved places for sound, sign-in and sync state | MT-15 | FR-TCH-12, FR-TCH-01, TCH-M7 | Panels cover under 20% while placing at 826x256, 667x375 and 814x380 | CA | 6 |
| MT-17 | Compact Year Ring and status sheet | 44 px ring; sheet with every value of the wide cluster | MT-15 | FR-TCH-08, FR-TCH-12 | Component tests | CA | 2 |
| MT-18 | Herald, guide and letter on a phone | One card; guide step as a card; letter as a sheet | MT-16 | FR-TCH-12 | The letter's buttons are in the window at 826x256 and 667x375 | CA | 2 |
| MT-19 | "Turn the device" and turning while playing | The screen; pause under it; draft and sheet survive | MT-16 | FR-TCH-01 | A draft survives two turns (emulated) | CA | 1 |
| MT-20 | Phone performance | By MT-00: presets and 30 frames by default, up to the split of instanced meshes by region and fewer townspeople | MT-00, MT-11 | NFR-PERF-08, REN-M13, TCH-S2 | The contract holds on the iPhone, also after 15 minutes | CA + DEV | 1 to 4 |
| MT-21 | First start on the phone | Home-screen card and first-run order; waits for the accounts design | MT-12 | FR-TCH-15, FR-SAVE-11 | Device check | CA + DEV | 1 |
| MT-22 | Phone round | 60 minutes on the iPhone; persona round; fixes | MT-16..21 | EX-13 | Triage committed | DEV + PA + CA | 4 |
```

### 6.7 Sections 10, 11 and 13

```
| REC-TCH | Every interface task after MT-07 | Touch targets, no hover-only text, a picture at one touch size; after MT-15 also the handheld frame | CA |
```

```
| R-21 | The engine of iPhone and iPad differs where the game relies on it, or a phone misses the frame rate | M / H | MT-00 | The check comes first; figure fallback; MT-20 | R14 |
| R-22 | M2 interface tasks start before the split of bodies and frames | M / M | M2-19 opened without MT-15 | MT-15 is a dependency of M2-19 | none |
| R-23 | The accounts design changes title, saves and first-run screens after touch has framed them | M / M | First draft of that design | MT-12 and MT-21 keep those parts open; MT-16 reserves places only | none |
```

Open decisions, new rows (the numbers continue the table):

```
| O-16 | Is the home screen the recommended way on iPhone and iPad, with the tab still working? | **Yes** / the tab must be equal | MT-12 | touch plan A3 |
| O-17 | "OK" as the only way to build by touch | **Yes** / also a second tap on the same tile, as a setting | MT-08 | touch plan A5 |
| O-18 | Is touch part of release 1.0 (EX-13)? | **Yes** / it follows 1.0 | M6 | touch plan A11 |
| O-19 | Opening zoom: 36 as D_zoom_closer says, or 54 as the game does | **54 on Mac and tablet, 36 on a phone** / 36 everywhere | MT-08 | touch plan A10 |
```

## 7. `docs/playtest/protocol.md` and the personas

Section 1, start state, add a row:

```
| Touch pass | Only for the touch persona: a tablet or phone descriptor of the runner (1194x834, 834x1194 or 814x380), touch on, no mouse, no keyboard |
```

Section 3, "You may", first item. Present: "use the mouse and the keyboard, through the
runner's helpers;". New:

```
- use the mouse and the keyboard, through the runner's helpers; the touch persona uses touches only (tap, one-finger drag, two-finger pinch) and neither mouse nor keys;
```

Section 2, last bullet, add: "The same holds for everything a real phone or tablet does by
itself: its edge swipes, its bars, its notch, its storage."

Section 10: the heading becomes "The five players"; new row:

```
| [Tablet on the sofa](personas/tablet-on-the-sofa.md) | Can the whole game be played with fingers, with nothing built by accident? |
```

New file `docs/playtest/personas/tablet-on-the-sofa.md`:

```
# Persona: tablet on the sofa

**Question:** can the whole game be played with fingers, with nothing built by accident?

## Who he is

He is 41 and plays in the evening on a tablet that leans on a cushion, and on a phone held
sideways when the tablet is taken. He has never seen this game with a mouse and does not
know that it has keys. He plays in Russian.

## What he tries

- He taps what looks like a button. He drags the ground to look around, with one finger.
- He pinches to come closer, on the map and, by habit, on a panel too.
- With a tool in hand he still drags the ground to look around before he places anything.
- He taps a place, looks at what the game shows, and only then presses what looks like "yes".
- He turns the tablet upright and back while something is half done.

## What he notices

- Anything that was built, cleared or paid for without his "yes".
- A price or a reason that vanished before he had read it, or that lay under his hand.
- A button he had to tap twice because it was small or too near another.
- Text that speaks of keys, of a mouse or of a wheel.
- A panel he could not close, and a control he could see but not reach.

## What he never does

- He never presses long, never taps twice quickly on purpose, and never uses more than two
  fingers.
- He never opens settings to make the game fit his device.
- He never reads this game's documents. **You must not use what you know about such games.**
  Before each action write in one line what on the screen led him to it.

## Tasks

1. From the first moment of mission 1: read the letter, close it, look around the valley,
   come closer and turn the view.
2. Build a street with lots, a well and a food stall, and say after each "OK" what the
   purse did.
3. With the road tool in hand, move the view and zoom. Report anything that was built.
4. Tap a blocked place with each tool and write down the reason as the screen gave it,
   and for how long it stayed.
5. Take one placement back. Clear one building.
6. Pause, change the speed, open the Herald's log, select a house and a person.
7. Repeat tasks 1 to 3 with the tablet upright, and on the phone held sideways.
```

Section 9 ("Known limits") gains lines as touch packages land; nothing to add before.

## 8. Which corrections wait, and for what

| Waits for | Corrections |
|---|---|
| The device check (MT-00) | FR-SET-03; NFR-PERF-08; REN-M12, REN-M13, REN-S2; the budget row of the architecture; the model names in roadmap section 2 |
| The accounts design | FR-SAVE-11; SAV-M8's notice; the first-run part of FR-TCH-15 and FR-OFF-03; roadmap MT-21. Not written here at all, because they belong to that line: NG2, NG3, FR-SAVE-15, NFR-PRIV-01, roadmap section 2 item 8 |
| A3 (home screen recommended) | FR-OFF-03's sentence; SAV-S4; O-16 |
| A5 ("OK" only) | FR-TCH-05 as written; O-17 |
| A7 (Mac first for the wide shell) | 9.1.1's order of arrangements; nothing else |
| A8 (voice fetched per mission) | INF-M5 |
| A9 (models named by the check) | NFR-PERF-08; roadmap section 2 |
| A10 (opening zoom) | The style guide's new lines; the decision beside D_touch_play; O-19 |
| A11 (touch belongs to 1.0) | EX-13; O-18 |
| The voice line (`D_voice_in_game`) | FR-AUD-01; the audio line of the architecture; M2-23 |
| Nothing | D_touch_play; NG5; 9.1 to 9.3; FR-UI-01, 03, 04, 06, 08, 11, 12; FR-TCH-01 to 14 and 16; FR-A11Y-01, 06; FR-SAVE-06; NFR-PERF-05, NFR-REL-02, NFR-USE-02, 03; section 17; TCH-*; UI-M2, UI-S1, REN-S4, SAV-M9; the architecture's camera, input, tools and panels; the roadmap track; the playtest texts |
