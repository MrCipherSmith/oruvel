# Browser playtest protocol

How an agent plays "Silt and Sun" in a real browser and reports what happened. It carries out
section 6 of `docs/planning/roadmap.md` for mission 1, "First Furrow". The runner is described
in `tools/playtest/README.md`, the players in `personas/`, the report in `report-template.md`.

**The main rule: report what happened, never what you assume.** "The house stayed empty for
two months; its panel said nothing about why" is a finding. "Migration is broken" is a guess.
A guess may be written only under "Possible cause", marked as a guess.

## 1. Before the session

Read your persona brief, this protocol and the runner's README. Do **not** read the source
code, the content data, the planning documents or earlier reports: what you know from there, a
player does not know, and you can no longer notice that the screen failed to say it.

Start state, the same for every session:

| Item | Value |
|---|---|
| Address | https://game.mrciphersmith.com/ or a local production bundle; write down which |
| Language | Russian (the default), unless the brief or the task says English (`?lang=en`) |
| Parameters | `debug=1`, which the runner adds; nothing that the brief does not name |
| First screen | the town itself: the runner's address skips the title screen that a player's bare address shows (`title=1` shows it, see section 9) |
| Browser | Chromium with software rendering, window 1280x800, pixel ratio 1 |
| Profile | empty: no saves, no settings, no cache (the runner makes a new one) |
| Mission | mission 1, town Naveth, from its first moment: day 1 of Mudfoot, year 1 (tick 2,880) |

The live site takes a new version every ten minutes at most, and only one that passed all
checks. `https://game.mrciphersmith.com/version.txt` says which commit it serves: write it down. If the game reports a new version in mid-session, finish on the one you started with,
unless reacting to that message is your task.

## 2. Length and time

- **Real time:** 45 minutes of session, your thinking included. The breaker may use 60.
- **Game time:** up to 3 game years. One year is 240 days or 9,600 ticks: 16 minutes at 1x, 4 minutes at 4x.
- The session ends at whichever comes first, or at a stop condition below.
- The town goes on living while you think. Pause with Space or the pause button before you
  study a screenshot, as a player who gets up for tea does, and write it in the log. If your
  persona would not pause, do not pause, and say in the report how much time passed.
- A month is 24 days or 960 ticks. The game saves by itself shortly after every action of the
  player, when the page is hidden, and when a month turns. Before a planned reload or change of
  language wait two seconds after your last action. Every load goes on at 1x and unpaused.
- Software rendering is slow. **Never report frame rate, stutter, loading time or heat.** They
  are measured on a real laptop only. Slowness of the *game* (nothing to do for a long time)
  is a finding: give it in game days and in minutes at 1x, not in minutes on your clock.

## 3. What a tester may and may not do

You may:

- use the mouse and the keyboard, through the runner's helpers;
- read everything on the screen, including hover texts;
- read the debug handle (`facts`) for evidence, and let it tell you where a tile is on screen;
- wait for a number of ticks at the speed you chose in the game;
- pause, reload, resize and change the language, if your persona would.

You may not:

- send commands to the simulation in any way but by playing, or change the page from a script;
- use the debug facts to decide what to do. A player does not see them. If you needed them to
  go on, that is a confusion: report it;
- look into the code to explain a defect during the session;
- fix anything, or edit the build;
- repeat an action silently until it works. Every try counts and is logged;
- name or compare with any other game, studio or series, in notes or in the report.

## 4. During the session

Work in small steps: look at a screenshot, say what you expect, act, look again.

1. Before an action whose result you are unsure of, write the expectation with
   `say("Expected: ...")`. An expectation written afterwards is worth little.
2. Take a screenshot (`shot(name, caption)`):
   - at the start, before the first action, and at the end;
   - before and after each task of the brief;
   - at every refusal, warning, dialog and surprise;
   - at every moment you do not know what to do, **before** you find out;
   - once per game season, so that the town's growth can be seen.
3. A caption states what is on the picture and why it was taken: "Refusal over the fourth
   house lot", not "bug".
4. The runner logs every action with its tick, and by itself all console errors, uncaught
   exceptions, failed requests and answers of 400 and above. An error there is a defect even
   if nothing showed on the screen.

A helper that says a tile is outside the window or covered by a panel is not a defect: move
the view, as a player would. It is one if the panel cannot be moved out of the way at all. If a
helper fails because a control is not found, take a screenshot and look first: when the control
is there, the runner's table needs a fix (tell the coordinator), and the game has no defect.

## 5. When to stop

Stop and write the report when one of these is true:

- the time in section 2 is up;
- both goals are met and the tasks of the brief are done;
- an S1 or S2 defect stops the game. First try once to reproduce it in a new session, with a
  new name. The breaker goes on in a new session instead of stopping;
- the persona would give up. Say at which moment, and take the screenshot. This is one of the
  most useful results there is;
- the game does not start. Report the address, the time and the log.

Always close the session, so that no browser or server is left running.

## 6. Recording a defect

Someone who was not there must be able to repeat it. All of these, or "not shown":

| Field | How to get it |
|---|---|
| Address | the full address from the head of `session.md` |
| Version | the commit in `version.txt` (the screen shows none), or the checkout for a local bundle |
| Language | `ru` or `en`, and when it was changed |
| Seed | the `seed` in the address; without one it is always 1 |
| Tick and hash | from `noteFacts()` at the moment of the defect |
| Window and view | window size; zoom steps and turns made since the start |
| Steps | numbered from a known state, with tiles, keys and speed; the log has them |
| Expected | what the screen, a text or an earlier result led you to expect, and which |
| Actual | what happened, in plain words, with the exact text shown |
| Repeats | how often: "3 of 3", "1 of 4", "tried once" |
| Screenshot | file name(s) |

Example:

> **S3: the refusal does not say which way to go.**
> Address `https://game.mrciphersmith.com/?debug=1`, ru, window 1280x800, seed 1.
> Tick 412, hash 3730515716. Steps: 1. New game, pause. 2. Category "Homes", card "House lot".
> 3. Click tile (59, 31), with no road anywhere. Expected: a house lot, or a reason with a
> remedy. Actual: nothing was built; the text "Too far from a road" stood at the mouse for
> about two seconds. It does not say how near the road must be. 3 of 3. `004-refusal.png`.

(The numbers are made up, to show the form.)

## 7. Severity

The levels are those of the roadmap. Judge by what it does to the player, not by how hard it
seems to fix. Between two levels, take the higher one and say why.

| Level | Meaning | Examples in this game |
|---|---|---|
| **S1: loses progress** | The town or part of it is gone, or cannot be trusted | After a reload a town that the game said was saved is missing or older. A demolish drag clears houses outside its preview. The page crashes and the town is lost. |
| **S2: blocks play** | The mission cannot go on, or only by starting again | Families never arrive although houses are free and have water and food. The dock takes no clicks after a dialog closes. The clock stays at pause. Both goals are met and nothing happens. |
| **S3: wrong or unclear, with a way round** | A rule, text or control misleads, but play goes on | The ghost says "allowed" and the click is refused. A granary stands idle and its panel gives no reason. Undo takes back the wrong thing. A text is missing, or English in the Russian game. A goal shows another number than the top bar. |
| **S4: polish** | Noticed, costs nothing | A panel overlaps a goal by a few pixels. A tooltip comes late. A walker cuts a corner of a house. |

Not a defect, but reported in its own section: a confusion (you did not know what to do), a
dull stretch, a wish. A confusion that made the persona give up is also a defect, S2.

An uncaught exception or console error with no visible effect is S3; if play is affected, it
takes the level of the effect.

## 8. After the session

1. Close the session. The facts at the end are the last lines of `session.md`.
2. Copy `report-template.md` and fill in every section; write "none" where there is nothing.
3. Put the report, `session.md`, and the screenshots it names into
   `playtests/<milestone>/<persona>/`, if the coordinator asked for files there; otherwise
   leave them in the session folder in `playtest-out/` (not committed) and give its path.
4. Say what you did not try. A gap that is named is not a fault.

An agent cannot judge for a human whether the game is a pleasure. "What felt good" and "what
felt slow" are written from the persona's view with the moment that caused it, and are read as
hints, not as proof.

## 9. Known limits of the build

What this version does not have yet. **Do not report these as defects.** If one of them stopped
or misled your persona, write that under "Confusions", with the moment.

- **Saving by hand is new**: the menu button at the right end of the top bar (save with a name,
  quick save, quick load, the saves list, a copy of the town in a file, the way to the title),
  Ctrl+S for a quick save and Ctrl+L for a quick load, which asks first. The game also saves
  by itself; a quill in the menu button shows it for a moment. Say where this helped and where
  it misled or was silent.
- **The title screen is skipped** by the runner's address: with `debug=1` the page opens the
  newest save, or a new town when there is none, as before. A player's bare address opens
  the title ("Continue", "New game", "Load game"). To test the title, open it with
  `openTitle()`; a session that should start there is named so in its brief.
- **Loading starts the page again.** A save loaded from the menu or the list, the quick load
  and the way to the title take about a second and begin the page anew; the town that was
  left is written to an autosave first. Undo is gone after it, as after a reload.
- **Every new game from the title is a town of its own**: nothing is replaced, and the saves
  list groups the saves by town. `new=1` in the address is the exception: it begins a new
  town in the place of the address's earlier one, as before.
- **A reload should lose nothing** but an action of the last two seconds. A town older than
  that, or damaged, is a finding.
- **After a reload** the town runs at 1x at once, also if it was paused, and undo is gone.
- **Victory** is a card with one working choice, to stay and govern; the next mission is not
  made yet.
- **Guidance is new** (the Council's letter, the one-line guide, the Herald's cards, bell and
  log, the waymark at the valley's entry, the reasons in a house's panel): say where it helped
  and where it misled or was silent.
- **Fire is new**: a risk mark, flames, rubble and "Rebuild".
- **The same town every time.** The seed is fixed, so the floods come alike in every session
  (`?seed=<n>` gives others).
- **No settings, sound or list of keys.** The menu holds the saves and the way to the title
  and nothing else. The language is changed by the address only.
- **Buttons that do nothing yet:** the date, treasury, residents and mood in the top bar, and the
  goal pills. The four dashed categories of the dock are empty in this mission.
- **Keys that do nothing yet:** G, M, H, N, P, L, and Escape with nothing open (it closes the
  menu but does not open it). R does not turn a building.
- **The keys Z, X and C** choose the speed but leave a pause as it is; the speed *buttons* end it.
- **Walkers have no names**, only their occupation, and a newcomer's "From" is a dash.
- **A tool stays in hand** after a placement. Escape, a right click on the map or a second
  click on its card or category puts it down; Escape also folds the tray.

## 10. The four players

| Brief | Question it answers |
|---|---|
| [First-time player](personas/first-time-player.md) | Does the screen alone teach the game? |
| [Evening builder](personas/evening-builder.md) | Is it the calm, readable town the game is made for? |
| [Efficiency player](personas/efficiency-player.md) | Do the numbers hold when someone pushes them? |
| [Breaker](personas/breaker.md) | Does it survive everything done out of order? |

The roadmap (section 6c) also names a balance reviewer, who starts from the headless reports,
and a Russian text reviewer. The efficiency player covers part of the first and nobody here
covers the second in full: every persona reports a wrong text it meets, but a complete reading
of all texts, plural forms and interface scales is a separate task.
