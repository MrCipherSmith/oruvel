# Triage of playtest findings, mission 1

Roadmap M1-57. Date: 2026-12-25. Read against `main` at `56a17f2`; the round 3 report from `fix/round-3-first-time-player`; rows of 3E added with `fix/round-3-efficiency`.

Sources: **H** `headless-round-1.md` · **OS** `owner-session-1.md` · **1F / 1B / 1E / 1V** round 1 in the browser: first-time player, breaker, efficiency player, evening builder · **2F / 2B / 2E / 2V** round 2, same order · **3F** round 3, first-time player · **3E** round 3, efficiency player (`browser-round-3/efficiency-player.md`) · **O-n** `docs/m1/originality-review-1.md`. "c." marks an entry from a report's confusion or waiting tables. "status" is `docs/journal/status.md`.

Severity is the report's; `*` was set here; `-` is an originality point.

States: **fixed** (a decision entry, commit, test or code line shows it; the fix was not replayed for this triage) · **said fixed** (only a journal or a partial trace) · **in work** (on an unmerged branch) · **open** · **declined** (a decision keeps it as it is).

A finding told by several players is one row; the ids in the first column are the merged ones.

## Saves, keys, windows

| Id and source | Sev | Finding | State | Proposal for open |
|---|---|---|---|---|
| 1B D-1 | S1 | Reload loses days since the last save | fixed: D_save_cadence | |
| 2B D-4 | S3 | Reload in a headless browser loses up to 10 s at 1x | declined: D_save_cadence (10 s autosave; page-hide save covers a real browser) | |
| 1B D-2, 2B §3a | S3 | Narrow or low windows push the guide and dock out of reach | fixed: D_drag_gives_up (1024 wide), D_touch_see_and_reach (low) | |
| 1B D-3, D-8 | S3 | A drag cannot be given up; release over a panel builds | fixed: D_drag_gives_up | |
| 2V D-7 | S4 | A road drag ending under the guide builds nothing and says nothing | declined: D_drag_gives_up (a release over a panel builds nothing); it says so since D_evening_player_mission_2 | |
| 1B D-4, 1E D-7 | S3 | Demolish cannot be undone; no question for goods or long roads | fixed: D_clearing_undo | |
| 1B D-6 | S4 | Any key closes the letter and also does its own job | fixed: `guide/letterKeys.ts` | |
| 1F D-7, 1V D-9, 2E D-2 | S3 | The clock runs under the Council's letter; first Space does not pause | fixed: D_state_cards_count_now, `guidance.test.ts`; round 3 saw the clock stand | |
| 2B D-1 | S3 | Escape on the quick-load question closes the letter behind it; the town runs | open (`game.ts` still closes the letter before the question hears the key) | **fix now**: one check for an open question |
| 2B D-2 | S3 | Cmd/Ctrl+S is silent while the menu is open | open (`liveContexts` drops map keys under a window) | **fix now**: the player believes the town is saved |
| 2B D-3 | S3 | Wheel does not scroll the saves list or menu in a town | fixed: `f701039` | |
| 2B D-5 | S4 | "To main menu" promises a save; an untouched new town leaves none | open | M5-18: nothing built is lost |
| 2B D-8 | S4 | After 60 Tab presses the first Escape does not close the list | open | M5-17: seen once |
| 1B D-7 | S4 | The new-version card covers the top bar | fixed: card moved to the lower left (`style.css`) | |
| 2B D-6, 2V D-8 | S4 | New-version card covers the Herald's card; its button is a browser default | open | **fix now**: seen at every update |
| 1B D-10 | S4 | Small: undo chip leaves early; closed guide returns after reload; `lang=EN` ignored; refusal stays in place | open | M2-22: none blocks |
| 1B D-9 | S4 | Test handle reports grain of a demolished granary (not seen by players) | open | M2-01: test tool only |

## Placing and building

| Id and source | Sev | Finding | State | Proposal for open |
|---|---|---|---|---|
| H F-3, 1F D-1, 1E D-4, 1V D-4 | S3 | Service buildings accepted off the road, never work | fixed: D_offroad_warned, D_signs_speak | |
| 1V D-1, 2F D-1 | S3 | Fields where the guide points never get the flood | fixed: D_food_and_fields, `tests/scenarios/food-and-fields.test.ts` | |
| 2V D-1, 1V D-3, 1F D-9 | S3 | Lots accepted where no well reaches; reach not drawn | fixed: D_state_cards_count_now, D_food_and_fields | |
| H F-8 | S4* | Homes far from the plain can never have a well | declined: D_food_and_fields (ground rules kept; the player is told) | |
| 1V D-5, 2F D-3, 1E c. | S3 | "Two levels" refusals; steps of the ground are hard to see | declined as a rule: D_food_and_fields (c); shown by D_view_tells_state and marks | |
| 3F D-3 | S3 | A click on a mark is refused | in work | |
| 3F D-4 | S3 | Filled and framed marks look alike | fixed: D_no_traps_in_building | |
| 1F D-6 | S3 | Red warning at the pointer right after a good placement | fixed: quiet tile in `tools/toolMachine.ts` | |
| 1F D-10, 1B c. | S3 | "Cannot build here" does not name the ground or the floodplain | fixed: D_food_and_fields (refusal texts) | |
| 2F D-7, 3F D-9 | S4 | Refusal says "sand" for land that looks like sand | in work | |
| 3F D-7 | S4 | A refusal near the upper edge is cut off | in work | |
| 1F D-11, 2F D-6 | S4 | A refusal stays 4 s, follows the pointer or covers the Herald's strip | open | M2-22: passes by itself |
| 1F D-13 | S4 | The preview looks like a finished building | open | M5-24: look only |
| 1F D-14, 2F c. | S4 | The guide's button opens the tray but does not take the tool | open | M2-22: one more click |
| 2E D-6 | S4 | Largest plot size is told only by the refusal | fixed: D_families_and_waiting | |
| 1B c. | S4* | A dragged row of lots skips places without a word | fixed: D_desktop_controls (count at the pointer) | |
| 1E c. | S3* | How far a stall or a post serves is not shown | fixed: D_reference_book (round facts in their panels) | |
| 2V D-10 | S4 | Demolish calls a lived-in house a "lot" | open | M5-09: the question also says how many people lose their home |
| 3E D-3 | S3 | The question before demolishing does not say what is lost | fixed: D_round_3_efficiency_player | |

## Guide, Herald, panels and numbers

| Id and source | Sev | Finding | State | Proposal for open |
|---|---|---|---|---|
| OS §1 | S2* | A false notice asks for a road to the marked tile | fixed: D_guidance_v1 | |
| OS §2, §3 | S2* | Families leave with no warning and no reason | fixed: D_guidance_v1 | |
| OS D-3 | S3* | Months before leaving are the interface's estimate and restart after a load | open | M2-21: needs the core's count |
| 1F D-2, 3F D-1, D-2 | S3 | Stall or harvest waits and the text gives a wrong or double cause | in work (D_round_3_first_player) | |
| 1B c. | S3* | Card, granary, plot and log give different harvest states | in work (same) | |
| H F-4 | S3 | A flooded field says "no road" | said fixed: `report.plot.underWater` exists; road-under-water case not re-checked | |
| 1F D-3, 1B D-5, 1E D-5 | S3 | Three different counts of dry houses | fixed: D_state_cards_count_now | |
| 1F D-4 | S3 | Families fill dry houses, watered ones stand empty | fixed: D_families_choose_supplied | |
| 1F D-5, 2V D-3, D-6 | S3 | Advice to mark lots or dig a well where neither helps | fixed: D_food_and_fields (hands and wells) | |
| 1V D-2 | S3 | Guide stuck on a well step that cannot be done | fixed: D_food_and_fields (`guide.step.wellMore.far`) | |
| 2F D-2, 2V D-2 | S3 | "No food" said while houses and stalls are full, and the reverse | fixed: D_food_and_fields (one food count) | |
| 2B D-7 | S4 | Stall "idle, no goods" while it holds barley | fixed: D_food_and_fields | |
| 2V D-4 | S3 | Stall says "no workers" and "on the way: vendor" | declined: D_food_and_fields (true as said) | |
| 2V D-5 | S3 | Grey mark over a building that says "Working" | said fixed: D_signs_speak replaced the signs; this case not re-checked | |
| 1E D-1 | S3 | Fire destroys the town and no card or log says so | fixed: D_herald_tells_fire_and_debt | |
| 2E D-3 | S3 | "No watch post" while a post works | fixed: D_reference_book (`42a14c4`) | |
| 1E D-2, 2E D-4 | S3 | Debt without refusal or word | fixed: D_herald_tells_fire_and_debt, D_council_pays_for_deeds | |
| 1E D-3, 1V D-8 | S3 | A plot promises a yield no hands can bring | fixed: D_herald_tells_fire_and_debt | |
| 1E D-6 | S3 | Log's count of arrived families does not fit residents | fixed: `herald.ts` counts a month at a time | |
| 1V D-6, D-7 | S3 | Townspeople and empty lots show what the rules deny | fixed: D_view_tells_state | |
| 1V D-11, D-12, 2V D-13 | S4 | Cards pile over the map; "Show" marks nothing | fixed: D_hands_free_and_folding_notices, D_view_tells_state | |
| 2F D-4, 3F D-5 | S3 | Cards, chips, overview or strip move under the pointer | in work | |
| 3F D-8 | S4 | A chip's short title drops the half that matters | in work | |
| 1F D-8 | S3 | A click on the valley's flag says "Open land" | fixed: entry title and note in `simBridge.ts` | |
| 1F D-12 | S4 | Guide's button does not fit its text and vanishes | fixed: `guide.ts` categories; D_hands_free (tray folds) | |
| 2F D-5 | S4 | The letter covers the guide at the start | said fixed: not seen in round 3 | |
| 2F D-8 | S4 | The guide's house step is very long | open (five lines in round 3) | M2-22: wording with the hints pass |
| 3F D-6, 2F c. | S3 | One piece of road in the desert ticks the first step | in work | |
| 1F D-15 | S4 | The log shows few entries at a time | open | M2-22: it scrolls |
| 1V D-10 | S4 | "Walks empty-handed" for people who carry things | open | M5-09 |
| 1V D-13 (house) | S4 | Demolish question and panel heading wrong for one clay house | fixed: `confirm.demolish.titleOne`; panel titled by tier | |
| 1V D-13 (rest) | S4 | Red "missing" for a level mission 1 lacks; label over panel; blocking building not shown; "Follow" looks unchanged | open | M2-21: inspector pass |
| 2V D-9 | S4 | Quick-load question shows "4 min" with no word | fixed: D_round_3_efficiency_player | |
| 3E D-2 | S3 | One empty lot without water holds the guide's line for months and makes the "no workers" card ask for a well | fixed: D_round_3_efficiency_player | |
| 3E D-4 | S4 | A plot's panel says each warning twice | fixed: D_round_3_efficiency_player | |
| 3E D-5 | S4 | "Without it: 1 house, lived in among them: 0" | fixed: D_round_3_efficiency_player | |
| 3E D-6 | S4 | The card about few rings keeps an old sum beside the top bar | fixed: D_round_3_efficiency_player (the debt card too) | |
| 2V D-11, 2F c., 1F c. | S4 | Click on bare ground opens a panel of bare numbers | open | M2-21 |
| status | S3* | Monthly counts restart after a load; a fire burning during a load gets no card | open | M2-21: needs saved Herald state |

## Pace, goals, understanding

| Id and source | Sev | Finding | State | Proposal for open |
|---|---|---|---|---|
| 2E c. and §6, 1E c., OS D-2 | S3* | Nothing says what sets the number of families or that they set out at a month's start | fixed: D_families_and_waiting | |
| 2E §6, 3F §6, 1V §6 | S3* | Long stretches with nothing to decide | in work: the Council's yearly request (`feat/council-question`) | |
| 2F c., 3F §6 | S3* | Nothing suggests faster speeds while waiting | fixed: D_families_and_waiting | |
| H F-1 | S3 | Mission's start date ignored | fixed: `headless-round-1.md` §8 | |
| H F-2 | S2 | Purse can be emptied for good | fixed: D_treasury_safety_net, D_council_pays_for_deeds | |
| 1E c., 2E c. | S3* | Where rings come from is unknown | fixed: D_reference_book, D_council_pays_for_deeds | |
| H F-5 | S3 | Most of the town is idle | open | M2-07 and M2-08: more work needs more chains |
| H F-6 | S4 | First stall and granary stand empty in the first season | fixed: D_harvest_reaches_store, D_fire_milder_and_council_grain (food hands) | |
| H F-7 | S4 | No plot is ever fully staffed | open | M2-07: labour order |
| OS D-1 | S2* | First harvest lies on the plots for a year | fixed: D_harvest_reaches_store | |
| OS D-4 | S3* | Mood reads "Content" in a town without water | fixed: D_mood_thirst | |
| OS D-4 (rest), 1V c. | S3* | Mood stays good beside departures; its parts are not shown | in work for the word under famine (D_round_3_first_player) | then M2-12: signed breakdown |
| 2E D-1, 1E c. | S3 | Barley goal is met best by feeding nobody; the tick can be lost | declined for now: D_food_and_fields (a), (b); owner's choice pending | M2-13: goal wording |
| 2F §9, 2B §6, status | S3* | No fire in up to two game years | declined: D_fire_milder_and_council_grain (sign after 15 months, then 8 % a month) | |
| 3E D-1 | S3 | Taking the Council's request on is never worse than declining it, so there is nothing to decide | open: waits for the owner | owner's question: should falling short cost something, or declining bring something; until then the rule stays |
| 3E §6 | S3* | Money stops mattering: 363 to 838 rings for most of the game and nothing worth buying | open | the owner declined taxes in mission 1; mission 2 has tax and wages. A use for rings late in mission 1 is not planned |
| 3E §6 | S4* | A watch post can wait: with none, the first fire came after about 29 months | declined: D_fire_milder_and_council_grain (fires were made milder on the owner's request) | |
| 2E D-5 | S4 | An empty lot gathers fire risk | fixed: D_empty_lots_do_not_burn | |
| 2V D-12, 1B c. | S4 | Newcomers cross open ground instead of the road | fixed: D_families_take_the_road | |
| 1V D-14, status | S4 | People stand in a heap at a crossing or stall | open | M3-21: figure limiting |
| 2F c., 3F c. | S4* | Names (Тавела, Нелиму) and "step" of a house are never introduced | open | M5-13: first-start card and topics |
| H F-9, F-10 | - | Faults of the scripted settler, not of the game | declined: `headless-round-1.md` classes them as the tool's | |

## Originality points (needed by M1-52: no open item)

| Id | Sev | Finding | State | Proposal for open |
|---|---|---|---|---|
| O-1 | - | Russian forms of three town names never searched | fixed: D_m1_originality_leftovers |  |
| O-2 | - | Words shown as names are not on the naming list | fixed: D_m1_originality_leftovers |  |
| O-3 | - | Starting values without a reason in their notes | fixed: D_m1_originality_leftovers (`data-reasons.md`) |  |
| O-4 | - | Flood note puts low water at step 0; the map has step 3 | fixed: D_m1_originality_leftovers (`data-reasons.md`) |  |
| O-5 | - | Walker service has no row in PRD Appendix A | fixed: D_m1_originality_leftovers (row A29) |  |
| O-6 | - | Fire risk has no row in Appendix A | fixed: D_m1_originality_leftovers (row A30) |  |
| O-7 | - | Goods list too near a known one | fixed: D_goods_own_chains | |
| O-8 | - | Weak name collisions not confirmed by the owner | open: waits for the owner | owner's answer: `owner-check-ru.md`, last section |
| O-9 | - | Source of title and saves layouts not written | fixed: D_m1_originality_leftovers (PRD 9.7) |  |
| O-10 | - | Two wordings for one message | fixed: D_m1_originality_leftovers |  |
| O-11 | - | Russian briefing "gives" the crown, English "lends" | fixed: D_m1_originality_leftovers |  |
| O-12 | - | Placeholder `ui.demo.*` texts ship | fixed: D_m1_originality_leftovers |  |
| O-13 | - | Player-visible names outside the catalogue | fixed: D_m1_originality_leftovers |  |
| O-14 | - | Asset records say the owner's acceptance is pending | open: waits for the owner | owner looks and signs: `owner-check-ru.md`, last section |
| O-15 | - | Figures hard to tell apart at far zoom | said fixed: D_figures_own_code replaced them; not judged again | owner's check, then M5 |
| O-16 | - | Sown-field icon vanishes on a dark panel | open | M5: icon sheet review |
| O-17 | - | Two drawings of the same glyphs | open | M5: one sheet |

## Mission 2, round 1: evening builder

Source: `mission-2-round-1/evening-builder.md` (2026-12-25). "Fixed" was looked at in the browser at 1280x800, 402x874 and 667x375 unless the row says otherwise; the session was not replayed.

| Id | Sev | Finding | State | Proposal for open |
|---|---|---|---|---|
| D-1 | S3 | The harvest mows itself: reapers on one plot of eight | fixed: D_reapers_on_every_plot, `tools/settler/src/harvestWatch.test.ts` | |
| D-2 | S3 | The hunger of year 2 is explained when it is too late | fixed: D_evening_player_mission_2 | |
| D-3 | S3 | "Food is missing" above "food for 3 months"; the same alarm twice | fixed: D_evening_player_mission_2 | |
| D-4 | S3 | "Water: there" and "water: missing" in one panel | fixed: D_evening_player_mission_2 | |
| D-5 | S3 | The clay pit spoils its neighbours and nobody says so | fixed: D_evening_player_mission_2 (card and pointer looked at; the Herald's advice and the count of houses by tests only) | |
| D-6 | S3 | A long stretch of paving is refused with an untrue reason | fixed: D_evening_player_mission_2; the part that is allowed is paved since D_m2_early_years | |
| D-7 | S3 | A drag let go over a strip of the interface builds nothing, without a word | fixed: D_evening_player_mission_2 (it says so; still builds nothing, D_drag_gives_up) | |
| D-8 | S3 | The hall gets no hands, no tax comes, nobody leads to the arrows | fixed: D_evening_player_mission_2; hall and reckoner get their smallest crews first since D_m2_early_years | |
| D-9 | S3 | The hint or the phone's bar hides what is placed | fixed: D_evening_player_mission_2 | |
| D-10 | S3 | What a house lacks is below the edge of its panel | fixed: D_evening_player_mission_2 (at 1280x800; on a phone the first missing things show, the rest is scrolled to) | |
| D-11 | S4 | A new building keeps an old heading | fixed: D_evening_player_mission_2 (cause was another: no road touched it) | |
| D-12 | S4 | The goal "150" reads as houses | fixed: D_evening_player_mission_2 | |
| D-13 | S4 | Icons without words | fixed: D_hints_and_topics (name, then meaning, under the pointer, at the focus and under a held finger) | whether players find the held finger |
| D-14 | S4 | Two names for one need | fixed: D_evening_player_mission_2 | |
| D-15 | S4 | "Pleasant place: there" is odd Russian | fixed: D_evening_player_mission_2 | |
| D-16 | S4 | "Workers 56 %" beside "4 of 4"; "Sown" while it is cut | fixed: D_evening_player_mission_2 | |
| D-17 | S4 | Too much text at the pointer | fixed: D_evening_player_mission_2 (about half as long; warnings stay bold, 1F D-1) | |
| D-18 | S4 | The Herald's stack: titles wrap round "Show", cut-off slips | fixed: D_hints_and_topics (one card for a subject, "Show" in the row under the text, a slip with the subject's name) | |
| D-19 | S4 | Strips vanish in one blink at the turn of the month, carts stand inside one another | fixed: D_reapers_on_every_plot (a long line of carts can still overlap in part) | |

## Mission 2, round 1: breaker

Source: `mission-2-round-1/breaker.md` (2026-12-26). No S1, no S2.

| Id | Sev | Finding | State | Proposal for open |
|---|---|---|---|---|
| D-1 | S3 | A drag let go over the treasury, the residents, the town strip or the valley map is swallowed in silence (the evening builder's D-7 again) | fixed: D_breaker_mission_2 (every drag that was begun says so, whatever lay under its last tile) | |
| D-2 | S3 | A trading court's last rounds are drawn across roofs | fixed: D_breaker_mission_2 (a way of its own for each vendor; a line joins neighbouring tiles only) | |
| D-3 | S3 | A lot is asked for each of the twelve founding families, and they fill six | fixed in words: D_breaker_mission_2 (the guide asks for as many lots as they fill, six; giving each family a lot was built, measured and dropped, because the evening builder's town then waits longer) | |
| D-4 | S3 | The wage table promises a mood that unpaid wages never bring | fixed: D_breaker_mission_2 (both tables count what the purse can pay; the page says what is paid and what is due) | |
| D-5 | S3 | Refusing the yearly order takes one press, without a word and without a way back | fixed: D_breaker_mission_2 (a question first, a line of the Herald's after; still free of cost) | |
| D-6 | S3 | Paving a street in use cannot be undone | fixed: D_breaker_mission_2 (who walks on the old path does not use its paving; it can be taken back while it is new) | |
| D-7 | S4 | The undo chip stays after undo is refused for good | fixed: D_breaker_mission_2 (the chip goes as soon as the undo would be refused) | |
| D-8 | S4 | A double click on the deal also opens the house beneath | fixed: D_breaker_mission_2 (the place of a button that shuts a window takes no press for the map for a moment) | |
| D-9 | S4 | "No room in the granaries" where there is no granary | fixed: D_breaker_mission_2 (own words, for bread and for donkeys) | |
| D-10 | S4 | "Mender: 7 of 22" with no mender in town | fixed: D_breaker_mission_2 (the rows say "new or mended", "new or under watch") | |
| D-11 | S4 | Two different times for the founders' coming in one note | fixed: D_breaker_mission_2 (only the day by day of the founders) | |
| D-12 | S4 | The undo chip is a column of letters at 800x600 | fixed: D_breaker_mission_2 (a narrow full window gives the cell beside the dock more room; no key's cap there) | the interface at 115 and 130 % at this size |
| D-13 | S4 | The date plate's own note covers the refusal message | fixed: D_breaker_mission_2 (no sign's words while a refusal is said) | |

## Open "fix now", by value to a player

1. Say what brings families and how many (2E, 1E) (done, D_families_and_waiting).
2. Cmd/Ctrl+S must save, or say why not, with the menu open (2B D-2).
3. Escape must answer the quick-load question, not the letter (2B D-1).
4. Suggest faster speeds while the town only waits (2F, 3F) (done, D_families_and_waiting).
5. New-version card: clear of the Herald, in the game's style (2B D-6, 2V D-8).
6. Plot card names the largest size (2E D-6) (done, D_families_and_waiting).
7. Quick-load question says what "4 min" is (2V D-9) (done, D_round_3_efficiency_player).
8. Originality text a player can see: O-11, O-10, O-13, O-12 (done, D_m1_originality_leftovers).
9. The rest of M1-52: O-8 and O-14, which wait for the owner; the others are done.
10. Owner's answer: is the Council's request to be a real choice (3E D-1)?

After the branches in work are merged, replay the rows marked "in work" and "said fixed".
