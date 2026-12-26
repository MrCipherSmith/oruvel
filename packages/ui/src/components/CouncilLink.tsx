// From a note of the top bar, or from a building's panel, to the page of the town's sheet that
// goes further. Draws nothing in a town without that page, so mission 1 has none.

import { openCouncil } from "../actions";
import { openKeeper } from "../keepers";
import { t } from "../text/runtime";
import { councilTabs, type CouncilPage } from "../town";
import plate from "./plate.module.css";
import styles from "./Council.module.css";

export function CouncilLink({ page, keeper }: { readonly page: CouncilPage; /** The Keeper whose words are open there. */ readonly keeper?: string }) {
  if (!councilTabs.value.includes(page)) return null;
  return (
    <button type="button" class={`${plate.button} ${styles.link}`} data-testid={`council-link-${page}`} onClick={() => {
      if (keeper !== undefined) openKeeper.value = keeper;
      openCouncil(page);
    }}>
      {t(`council.link.${page}`)}
    </button>
  );
}
