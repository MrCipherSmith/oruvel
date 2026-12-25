// The debug address of the last screen of a lost town: `?lost=evening`, with `lang=en` and
// `picture=still|living` as on the game's page. It shows sample facts of a measured run
// (`mockLostTown`); a real town comes to the same screen from `lost/ending.ts`.

import { mockLostTown, mountLostTown, mountTitlePicture, t } from "@rc/ui";

import { readGameParams } from "./pageMode";

export async function startLostPage(): Promise<void> {
  const { language: asked, picture } = readGameParams(window.location.search);
  const language = asked ?? "ru";
  const root = document.getElementById("ui-root");
  const under = document.getElementById("picture");
  if (root === null || under === null) throw new Error("The page has no place for the screen.");
  document.documentElement.lang = language;
  // There is no town to begin again here: both ways open the game's title.
  const leave = (): void => window.location.assign("./");
  await mountLostTown(root, { town: mockLostTown(), language, onAgain: leave, onTitle: leave });
  document.title = t("ui.lost.title");
  mountTitlePicture(under, { kitUrl: new URL("kit/", document.baseURI).href, asked: picture, hour: "leftEvening" });
}
