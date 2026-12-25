// Save version 7 -> 8 (SAV-M3). docs/state-field-checklist.md, "Field inventory", names the
// value each new field gets in an old save.
//
// WHAT VERSION 8 ADDED (decision D_council_question): once a year the Council asks the town
// for one thing.
//   - `councilQuestions`: the questions it may ask, 13 numbers each, and `questionsAsked`, how
//     often each was asked;
//   - `questionFromYear`, `questionAskDays`, `questionAnswerDays`: the terms of asking;
//   - `questionYear`, `questionStage`, `questionRowPlusOne`, `questionTarget`,
//     `questionSinceDay`, `questionAnswerBy`, `questionLastDay`, `questionBroken`: the open one;
//   - `questionsMet`, `questionsMissed`, `questionsDeclined`: how the others ended;
//   - the id table `questionKinds`, which names the kinds of `councilQuestions`.
//
// A question takes nothing from a town and gives it no money for what it has done already,
// so a town of mission 1 in progress is asked like a new one: it gets the table the mission
// had when version 8 was released, written out here because the data may change and this step
// may not. The next question comes at the next turn of the year. Any other city, and a city
// that is not held to a purse, gets none. Everything else is carried over as it is; the
// ledger's new line needs nothing here, because the core matches ledger lines by name.
//
// NEVER EDIT once released.
import type { SaveMigration } from "./registry";

type Bag = Record<string, unknown>;

const FIRST_MISSION = "m01_first_furrow";
const FROM_YEAR = 2;
const ASK_DAYS = 24;
const ANSWER_DAYS = 24;
const KINDS = ["stock", "fed", "watered", "growth", "calm"];
const FIELDS = 13;

/**
 * Kind, subject (a good's index plus one), month, rings, residents, when (0 always, 1 while the
 * mission is played, 2 after its victory), percent, plus, step, most, fed percent, low, high.
 */
function firstMissionQuestions(barley: number): number[][] {
  return [
    [0, barley + 1, 9, 120, 50, 0, 35, 130, 10, 200, 60, 32, 0],
    [1, 0, 5, 120, 50, 1, 90, 0, 0, 0, 0, 90, 240],
    [3, 0, 9, 80, 50, 2, 100, 50, 10, 600, 0, 0, 0],
    [2, 0, 6, 50, 30, 0, 0, 0, 0, 0, 0, 5, 0],
    [4, 0, 9, 80, 50, 0, 0, 0, 0, 0, 0, 0, 120],
  ];
}

function section(doc: Bag, name: string): Bag {
  const value = doc[name];
  if (typeof value !== "object" || value === null || Array.isArray(value) || ArrayBuffer.isView(value)) throw new Error(`no section ${name}`);
  return value as Bag;
}

export const v7ToV8: SaveMigration = {
  from: 7,
  migrate(given) {
    if (given["saveVersion"] !== 7) throw new Error("not a version 7 document");
    const city = section(given, "city");
    const idTables = section(given, "idTables");
    const goods = idTables["goods"];
    if (!Array.isArray(goods)) throw new Error("no table of goods");
    const barley = goods.indexOf("barley");
    const asks = given["missionId"] === FIRST_MISSION && city["sandbox"] === 0 && barley >= 0;
    const rows = asks ? firstMissionQuestions(barley) : [];
    return {
      ...given,
      idTables: { ...idTables, questionKinds: [...KINDS] },
      city: {
        ...city,
        councilQuestions: Int32Array.from(rows.flat()), questionsAsked: new Int32Array(rows.flat().length / FIELDS),
        questionFromYear: asks ? FROM_YEAR : 0, questionAskDays: asks ? ASK_DAYS : 0, questionAnswerDays: asks ? ANSWER_DAYS : 0,
        questionYear: 0, questionStage: 0, questionRowPlusOne: 0, questionTarget: 0, questionSinceDay: 0, questionAnswerBy: 0,
        questionLastDay: 0, questionBroken: 0, questionsMet: 0, questionsMissed: 0, questionsDeclined: 0,
      },
    };
  },
};
