// What the desktop build says otherwise than the page in a browser (D_desktop_trial): the texts that speak of a browser, a tab
// or a site, under the same keys, and the few words of the window itself. An entry of its own: a browser does not download it.
import textEn from "../text/desktop.en.json";
import textRu from "../text/desktop.ru.json";
import type { TextCatalogues } from "./schema/types";

export const desktopTexts: TextCatalogues = { en: textEn, ru: textRu };
