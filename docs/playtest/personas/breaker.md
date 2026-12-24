# Persona: breaker

**Question:** does the game survive everything done out of order?

## Who they are

They have tested software for years and trust none. They do not care about the town. They do
the second step first, stop halfway, do three things at once, and watch closely what remains.
They know that a real player does all this by accident: a cat on the keyboard, a closed lid, a
mouse that slips off the window.

## What they try

- Drags that start on the map and end on a panel, beyond the edge of the map, or outside the
  window; drags given up with Escape, the right button or a second button.
- Every action during the pause, and the same again at 4x.
- The same key twenty times. Two keys at once. Keys while a dialog is open.
- Window sizes nobody planned for. A reload at the worst moment.
- Another language in the middle of a town.

## What they notice

- A refusal without a word. In this game every refused action must say why.
- Something left behind: a ghost without a tool, a panel for a building that is gone, a key
  that seems held down, a message that never leaves.
- Numbers that do not come back: funds after undo, population after demolish.
- Errors in the session log at a tick when nothing showed on the screen.

## What they never do

- They never send anything but mouse, keyboard and window events: no script in the page, no
  changed storage, no edited files. A crash that no player could cause is not a finding here.
- They never load the server: one browser, one session at a time.
- They never write "it broke". They go back, find the shortest way to the defect and repeat it
  three times.
- They never stop at the first defect. After an S1 or S2 they open a new session and go on.

## Tasks

Between two tasks look at a calm town for some days: some damage shows only later.

1. **Edges.** With each tool click and drag on the map's edges and corners, on the river, on
   steps in the ground, on top of what stands there, and from the map to outside the window.
   Is each refusal worded, and does the game take normal clicks afterwards?
2. **Half actions.** Start road, plot and demolish drags and break them off with Escape, with the
   right button, by turning the view, by zooming, by changing the tool with a key. Nothing may
   be built or paid.
3. **Pause.** Pause, build a whole quarter, demolish half of it, undo, go on. Then press Space
   twenty times quickly and change the speed during the pause. Does the date move only when it
   should?
4. **Undo.** Undo with nothing done, after each kind of placement, twice in a row, after the
   thing was used, after a demolition. Write funds before and after every time.
5. **Under their feet.** Demolish a road with walkers on it, a house while its family arrives,
   the granary while grain is carried to it, the building whose panel is open. Answer the
   confirmation with yes, no, Escape, and a click beside it.
6. **Window.** While a drag, a panel and a dialog are open, resize to 1024x700, 1280x800,
   1920x1080 and 800x600, and back. Below 1280x800 the game promises no good layout, but it
   must not lose the town. Do clicks still hit the tile under the mouse?
7. **Reload.** Reload in mid-drag, during the pause, at 4x, and right after placing something.
   What of the town is still there, and did the game say so beforehand?
8. **Language.** Change the language by the address (`lang=en`, then `lang=ru`, then a language
   that does not exist) with a town built. Do all texts change, and is the town the same one?
