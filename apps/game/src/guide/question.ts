// The Council's question of the year (decision D_council_question), as the interface shows it:
// the core's answer (`view.mission.question()`) with the words and the picture that go with
// it. The conditions and the numbers are the core's; nothing is decided here.

import type { ContentDb, TextKey } from "@rc/content";
import type { CouncilQuestionAnswer } from "@rc/sim-core";
import type { QuestionSample, TextParams } from "@rc/ui";

/** What a question counts, as a name. */
export function questionWhat(content: ContentDb, asked: Pick<CouncilQuestionAnswer, "kind" | "good">): { readonly key: TextKey; readonly params?: TextParams } {
  if (asked.kind === "stock") {
    const good = content.goods[asked.good];
    return good === undefined ? { key: "goal.foodStock.label" } : { key: "goal.stock.label.food", params: { good: { key: good.nameKey } } };
  }
  return { key: asked.kind === "growth" ? "goal.population.label" : `question.what.${asked.kind}` };
}

export function questionSample(
  content: ContentDb, asked: CouncilQuestionAnswer | null, open: boolean, goodPicture: (goodId: string) => string | null = () => null,
): QuestionSample | null {
  if (asked === null) return null;
  const what = questionWhat(content, asked);
  const good = content.goods[asked.good];
  return {
    taken: asked.taken, open: open && !asked.taken, kind: asked.kind,
    picture: good === undefined ? null : goodPicture(good.id),
    bodyKey: `question.body.${asked.kind}`, whatKey: what.key, ...(what.params === undefined ? {} : { whatParams: what.params }),
    current: asked.current, target: asked.target,
    fed: asked.fedNeeded > 0 ? { percent: asked.fedPercent, needed: asked.fedNeeded } : null,
    holds: asked.holds,
    whenKey: asked.kind === "calm" ? "question.when.calm" : asked.judgedLast ? "question.when.last" : "question.when.soon",
    monthKey: content.calendar.months[asked.month]?.nameKey ?? "",
    daysLeft: asked.daysLeft, daysToAnswer: asked.daysToAnswer, rings: asked.rings,
  };
}
