# How a town can be lost

Status: **chosen and built**, 2026-12-24 (`D_town_lost` in `decisions.md`). The owner took the rule and its numbers as
proposed, screen A, no separate ending by debt, the rule after a victory too, and a quiet way to the title. Screen B
is described below for the record; its code is gone. Sections 1 to 6 are the proposal as it was chosen; section 7
says what building it changed. The signs on the map (section 4, step 5) are drawn by a line of work of their own.

What the owner chose: a town is lost when almost nobody is left in it, whatever the cause; warnings and time come
first; it can happen in mission 1 but is hard to reach; the last screen offers to start the mission again and to
read why the town emptied. "The Council pays for deeds" (a small reserve of debt, no rescue gift) is taken as given.

How to read the numbers. **Measured**: runs of the scripted settler on mission 1, seeds 1 to 3 unless another count
is given. **Trial**: the same runs with the proposed rule patched into a throwaway copy of the simulation. **Paper**:
nobody has run it. A scripted settler is not a person: the numbers compare rules, they do not predict players.
A month is 24 days: 96 s at normal speed, 24 s at the fastest. A year has 10 months.

## 1. What happens today

Measured over 8 years with today's rules.

| Trouble | Residents | Does it empty the town? |
|---|---|---|
| Good plan (for comparison) | 317 to 320 at best, victory on day 581 / 582 / 581; a poor flood costs up to a third, and they come back | no |
| No food, ever | 60 by day 455, 200 (every lot full of reed shelters) by about day 1740, and nobody leaves | **no, it grows** |
| No water, ever | 9 come, 9 leave two months later, 9 more come: for all 8 years | never becomes a town |
| Grown town loses all stalls (day 480) | 239 / 238 / 248 fall to 155 / 165 / 165 in half a year and stay there, nobody fed | **no** |
| Grown town loses all wells | about 210 fall to 124 to 130 and stay | **no** |
| Grown town loses stalls and wells | 0 on day 672, then 9 come, 9 leave, without end | for a month at a time |
| No watch post, rubble left lying | grows to 267 to 282; two seeds of three **win first** (day 639, 633); first fires about day 700; under 20 after 6.5 to 6.8 years; ends with 5 to 13 | yes, after 7 years |
| Everything built on day 1 on debt, then left alone | 236 to 305, wins on day 606 / 681 / 590 | **no** |
| Grown town left alone (day 480) | 197 to 264, two seeds of three win | **no** |

**So the rule "lost when almost nobody is left" would be empty today.** Three causes:

1. *Hunger or thirst alone takes no one.* A house gives up only without water **and** food (FR-HOUS-08). With one
   of them missing it falls to a reed shelter, which needs nothing.
2. *An emptied town reads as a happy one.* With no residents the mood is 65, so 9 people are invited every time.
3. *Fire is slow,* on purpose (D_fire_milder_and_council_grain): it comes after the day on which a good plan has won.

What must change: hunger and thirst must take families once they are a trouble of the **whole town** (section 2),
and nobody may be invited into one. Fire need not change. A trial of the obvious rule, "a house without food leaves
after some months", was dropped: it punished good towns with one far street, and victory slipped by 150 to 200 days.

## 2. The rule

**A town that once had 60 residents is lost when fewer than 20 live in it at five month ends in a row.** A month in
which the town grew does not count, and 20 residents clear the count. That is the only ending by failure, for every
trouble. How the troubles bring a town there:

- **Famine and thirst.** On the first day of a month the town counts who eats and who has water. Fewer than a third:
  the month counts. From the fourth such month on, each house without food (or water) has a chance of 25 in 100 at
  its monthly check to lose one family. One month above the line clears the count.
- **No newcomers into trouble.** While a famine or thirst counts, no family comes; and once the town has stood, none
  is sent to a lot without water. With fewer than 20 residents, shares mean nothing, so the question is plain: is
  there a stall with food in it or in a store, and does a well reach a lot? If so, families come. This is what makes
  a rescue possible, even from 0.

| Tunable (proposed) | Value | Why | Basis |
|---|---|---|---|
| `lost.stoodAt` | 60 | a quarter of mission 1's 250; day 143 in good play, so nobody loses while settling in | measured |
| `lost.fewResidents` | 20 | five families, a third of 60; no good run came near it (lowest 167) | trial |
| `lost.fewMonths` | 5 | half a year: 8 min at normal speed, 2 min at the fastest; rescue still worked 3 months in | trial |
| `famine.townShare`, `thirst.townShare` | 33% | at 50% a town with two fields was hurt (seed 1 fell to 145 instead of 200) | trial |
| `famine.months`, `thirst.months` | 4 | a poor flood leaves a good town 3 to 4 months unfed; at 3 months seed 1 fell to 131 | trial |
| `famine.leaveChance`, `thirst.leaveChance` | 25% | 15% drags the end out by 1 to 10 months, 50% shortens it by only 2 to 4 | trial |

Trial results with these values (lost on day, seeds 1 / 2 / 3):

| Case | Under 20 | Lost | From the first trouble |
|---|---|---|---|
| Good plan, 10 seeds | never | never; every victory on the same day as before (581 to 617) | |
| Everything on debt and left alone; grown and left alone; two fields | never | never; same victory days | |
| No food, ever | 695 / 695 / 719 | 791 / 791 / 815 | about 53 min of play in all |
| All stalls gone on day 480 | 839 / 839 / 863 | 935 / 935 / 959 | 19 to 20 months, 30 min |
| All wells gone | 743 / 791 / 743 | 839 / 887 / 839 | 15 to 17 months |
| Stalls and wells gone | 671 each | 767 each | 12 months, 19 min |
| No watch post | 1631 / 1151 / 1607 | 1727 / 1247 / 1703 | 2 to 4.5 years after the first fire |

**Rescue** (trial). What had been cleared was built again in the month "few" began, or three months later: 3 of 3
seeds saved in all five cases tried, back to about 320 residents where wells or stalls had gone. With fire it is
less certain. In the run without posts, rebuilding began on day 1152, when seeds 1 / 2 / 3 had 87 / 19 / 63 residents: they came
back to 181 / 267 / 320, and later fires emptied seeds 1 and 2 again (whether their posts stood by then was not
checked).

### Stages, and what the player is told

| Stage | Begins | What the player is told | What still saves the town |
|---|---|---|---|
| 0. Trouble | as today | today's cards: fire sign, dry well, empty stall, rubble | the building named on the card |
| 1. Famine, thirst | first month under a third | one pressing card: "Two thirds of the town have nothing to eat. No new families come. In three months people will begin to leave." The count goes down on the card. | a third of the town fed: one month clears it |
| 2. People leave | fourth such month; for fire, the first family burnt out | a card each month with the number who left and why; families with bundles on the road | the same; and rubble rebuilt at half price |
| 3. Few | first month end under 20 | **the clock stops.** A letter: "Fewer than twenty are left. If it stays so for five months, the town is empty." With the one or two things missing now, and "Show" | food in a stall and water at a lot: families come next month. A month that grows does not count |
| 4. Last month | fourth month end under 20 | **the clock stops** again: "This is the last month." | the same |
| 5. Lost | fifth month end | the last evening (section 4), then the last screen | an older save, through the title |

No stage is skipped and none is shorter than a month, so the ending cannot be a surprise (PRD 5.3).

### What each trouble does on its way

| Trouble | Path to "few" | Basis |
|---|---|---|
| Fire | burnt houses lose their families; a burnt granary turns into famine, which is what ended seed 2 so early | trial |
| Hunger, thirst | as above | trial |
| Debt | no ending of its own. At the limit wages stop: hands stay home, stalls and wells stand still, and hunger or thirst follows. The notice names wages as the cause. | paper |
| Sickness (from mission 2) | sick houses lose families by FR-RISK rules; it can bring a town to "few", never below by itself | paper |
| Wild water (from mission 4) | drowned fields and stalls out of reach, so famine; buildings stay (PD-05) | paper |

**`failsByDebt` and the year limits.** `failsByDebt`, `debtFails` and `debtYears` are no longer needed: one ending is
easier to tell and to foresee. If the owner wants a debt ending all the same, it uses the same screen with its own
words. The limits of missions 7 and 8 stay, with the same chronicle but **another title, "The term has run out"**: the
town is alive, so the picture is the morning one and "play on without the term" stays there. A lost town has no such
button.

**After a victory** the rule should go on for those who stay to govern, since without a post the fires come only
then. The victory stays recorded.

## 3. The chronicle

**Facts.** Events are not kept in the save today and the Herald's log holds only 300 messages, unhashed. So the
simulation keeps one row of small whole numbers a month: residents; families come; families left by cause (fire,
hunger, thirst, wages, a step down); houses and stores marked, burnt and rebuilt; share fed and with water; harvest
taken in and left lying; and whether a post, stall, well and granary stood. About 20 numbers; 40 years of mission 8
make 400 rows.

**Choosing the months.** At most seven, in order of time:
1. the last month, always, and the month "few" began;
2. the first month of each trouble that took at least a tenth of all who left: its first sign, and its first loss;
3. the month with the largest loss of residents, and the month a store was lost;
4. if there are more, those with the fewest who left are dropped, never the first fork.

**The first fork** is the earliest chosen month in which another act would have helped. It is not a guess. A fixed
table joins a fact to an act, and a row speaks only when its condition held that month and the town could pay:

| Fact in the row | Act named |
|---|---|
| fire signs, and no post reaches them | a watch post near these houses, with its price |
| a granary burnt, and none stands | rebuild it before the harvest, half price |
| famine, grain in store, no stall | a stall |
| famine, no grain, land free on the floodplain | more fields before the sowing |
| thirst | a well by these houses |
| wages not paid | the tax step, or fewer posts to pay |

When no row holds, nothing is claimed. The words are "would have helped", never "would have saved".

**Sentences.** One fact, then the act. What happened, not who failed: "There is no watch post in the town", never
"you did not build one". Numbers stay on the screen; the herald's spoken words have none (`voice-direction.md`).

**Example**, from trial run "no post", seed 2 (this is the sample on both screens). This steward had won on day 633 and
stayed to govern:

| Month | Residents | Russian text |
|---|---|---|
| Sickle, year 2 | 142 | Знак огня на домах: 4. Дозорной вышки в городе нет. **Первая развилка.** Помогла бы дозорная вышка рядом с этими домами. Она стоит 30 колец. |
| Ebb, year 4 | 282 | Первый пожар. Сгорело домов: 1. Тушить было некому. |
| Sprout, year 4 | 243 | Огонь перешёл на соседей. Сгорело домов: 5, и вместе с ними житница. Помогло бы отстроить житницу до жатвы. |
| Sickle, year 4 | 221 | Урожай собрали, а сложить его негде: житницы в городе нет. |
| Brim, year 5 | 202 | Еды хватает 15 % жителей. Новые семьи больше не приходят. |
| Firstwater, year 6 | 19 | Людей почти не осталось. Дома пустые, лавки тоже. |
| Sprout, year 6 | 6 | Пятый месяц город почти пуст. Последние семьи собирают вещи. |

The advice was checked by playing it (trial, 10 years). Posts from the first signs: 3 of 3 seeds had no fire at all.
Rubble rebuilt from Sprout of year 4, still without a post: this seed lived to day 2231 instead of 1247, and one
seed of three was not lost. So the second act helps, and only the first one cures.

## 4. How each trouble is seen on the map

For the builder who draws. Nobody is ever shown hurt or dying: people walk away, with bundles.

| What | Signs, from near to far |
|---|---|
| A building on fire, 5 days | Day 1: smoke from the door, one small flame. Days 2 and 3: flames through the roof, light on the neighbours' walls, a tall column of smoke that is seen at the farthest zoom. Day 4: the roof is gone, walls dark. Day 5: embers, thin grey smoke. The family stands in the street from day 1, then leaves. A warden who arrives: bucket, steam, a scorched wall for a month. |
| A street after a fire | Low ragged rubble with soot on the ground; a thread of smoke for a month; soot on the near walls of the neighbours; after a year the first reeds in the rubble. |
| Hunger | Stall: bare counter, cloth taken in. Granary: swept yard, open door. Houses: no smoke from the hearth, an upturned basket at the door. Buyers come back with empty baskets. |
| Thirst | Dry jars in a row at the well; people going to the river and back. |
| People leaving | The grey `leaving_family` in single file, to the edge of the map and not to a vanishing point in town. |
| An emptying town | Doors without light, closed with a reed mat; paths grown over with grass; bare fields; fewer sounds, more birds. |
| The last evening | About 12 seconds, may be skipped by a press. The light goes down to evening; lamps go out house by house until one is left, the herald's; the last family walks away along the bank; the camera draws slowly back; then the last screen. With "less movement" set, a single still picture. |

The stages can also choose the music: trouble from stage 1 on, silence on the last evening.

### The last screen: two directions (A was chosen)

| | A. The evening on the bank (`?lost=evening`) | B. The town's cord (`?lost=cord`) |
|---|---|---|
| Idea | the title's own valley, on the evening after: houses in rubble, bare fields, a family walking away, one lit door | the Oruveli keep records as knots on cords: here is this town's, as thick as the town was full, with a knot where things changed |
| Reads first | a feeling and four sentences of the herald; the story is one press away | the story; it opens at the first fork |
| Strength | closes the circle with the title screen; works before a word is read | shows six years at a glance; nothing like it elsewhere in the interface |
| Weakness | the story can be missed | cooler, and needs a moment to be understood |

Recommended: **A**, with B's cord inside its story panel later, if the owner likes both.

## 5. Contradictions, and the changes to make

Made with the building of the rule, except in the rows that say "unchanged" or "keep".

| Where | Says | Change |
|---|---|---|
| FR-MISS-04, PD-10 | failure only by debt and by year limits; after it: load the yearly checkpoint, restart, or play on | "A mission fails when the town is lost, in any mission. Missions 7 and 8 also have a year limit." After a lost town: restart, and the chronicle. After a limit: also play on |
| FR-ECON-06, `econ.debtYears`, `failsByDebt` | a mission ends after 3 years at the limit; one rescue gift | remove the ending and the gift; add "at the limit wages stop" |
| FR-HOUS-08 | a house empties without water **and** food | add famine and thirst of the whole town |
| FR-RISK-09 | below mood 30 families leave | keep, for later missions; an empty town has no mood, not 65 |
| PD-08 | nothing is permanently lost except goods in a fire | add "and, after half a year of warnings, a town that has emptied" |
| 7.9, acceptance | "keep playing" after a year limit | unchanged; add a test for the lost town |
| FR-SAVE-14 | the log of messages is outside the simulation | unchanged; the monthly rows are new **simulation** state |
| D_campaign_arc ("what is lent") | what was lent goes back | agrees: the crown goes back to the Council. One line in the letter of stage 3 may say so; it must not sound like a threat (story bible, 4.6) |
| D_fire_milder_and_council_grain | a careless town is hurt but usually lives | agrees in most runs: two seeds of three win before the first fire matters, and the town is lost only years later |

FR-SAVE-01 and US-017 hold: no save of a lost town is touched, and a new start takes a folder of its own.

## 6. Stage 2

Start after "The Council pays for deeds" is merged: both change `mission.ts`, the purse and the save version.

| Step | Files | Tests | Sessions |
|---|---|---|---|
| 1. Famine, thirst, newcomers | `systems/housing/{housing,migration}.ts`, `content/data` (new `trouble.json` with its header note), schema | scenarios: no stalls, no wells, a poor flood spares a good town; 20-seed balance run before and after | 1 |
| 2. The rule and the stages | `systems/mission/mission.ts` (status `lost`, events for the stages and the end), state fields by `docs/state-field-checklist.md`, `SAVE_VERSION` + 1, migration, golden hash | lost on the fifth month end; growth and 20 residents clear the count; a save in the middle of the count; old saves load; the good plan is unchanged | 1 |
| 3. The monthly rows and the choice of months | new `systems/mission/annals.ts`; the choice in `apps/game` as a pure function | the example of section 3 comes out of its run; no act is named when its condition is false | 1 |
| 4. Cards, letters, the screen | `apps/game/src/herald`, `packages/ui` (the chosen direction joined to the facts, the other removed), texts in both catalogues | every stage in the browser at three sizes; restart opens a new folder; leaving to the title works | 1 |
| 5. Signs on the map and the last evening | `packages/render-babylon`, recipes in `assets/recipes`, origin records | pictures of every stage; frame time on the stress scene | 1 to 2 |
| 6. A person plays it | none | the owner loses a town on purpose, and tries to save one at stage 3 | 1 |

In all 6 to 7 sessions of 2 to 3 hours of the owner's attention. Steps 1 to 3 need little of it; 4 to 6 most.

**Was open for the owner, answered in the status above:** (a) screen A or B; (b) no separate ending by debt; (c) the rule goes on after a victory;
(d) a quiet way from the last screen to the title: not on the sample screens, because it was not chosen, but
without it the only way to an older save is to load the page again.

**Originality self-check** (`docs/originality-checklist.md`). The rule is one count of people, joined to this game's
own calendar and Council; the knotted cord, the lent crown and the herald's light come from its own story. No
game was named, looked up or recalled. No new names. No new asset files: the screens are code and the kit's own
models. Every number has a reason above and becomes a tunable with a note.

## 7. What building it changed

**The rule, one addition.** A month end with fewer than 20 residents is also passed over when families set out for the
town at that very turn of the month. By the letter of section 2 a rescue in the last month came too late: the families
it brings are sent on the same tick on which the town would be given up. The letter of the last month says it so: "if
no family sets out for it by the turn of the month". No number was changed.

**The purse.** The numbers were tried again on the purse of `D_council_pays_for_deeds` (500 rings, 100 of debt, no
gift). They hold; the tables are in `D_town_lost`.

**The choice of months, one order.** When there are more than seven, months that only count people whose trouble another
month tells go first: a sign or a cause explains more than a number. The first fork is never dropped.

**One more thing that can be missing.** "The harvest lies on the plots, and there is no granary": in the measured town
that starved, that was the truth, and "sow a field" would have been bad advice.

**A town from an older save** starts with a clean slate: nothing is counted at loading. A town of 60 or more begins to
count at its first month's end, with every stage told; one that had already emptied is not lost until 60 people have
lived in it again. Its story begins with the month in which it was opened, because nothing older was kept.
