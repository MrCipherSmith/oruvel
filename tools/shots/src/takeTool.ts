// Takes a building or the road in hand as a player does, for every browser walk: the category
// and then the card; or the category alone, where it has one thing to build and no tray
// (D_one_press_tools). With another thing of the category in hand its button leads to the tray.

interface Presses {
  count(selector: string): Promise<number>;
  press(selector: string): Promise<unknown>;
}

const ANSWER_MS = 100;
const TRIES = 100;

export async function takeTool({ count, press }: Presses, category: string, card: string): Promise<void> {
  const byId = (name: string): string => `[data-testid="${name}"]`;
  const inHand = `${byId("hand-chip")}[data-id="${card}"]`;
  if ((await count(byId(`build-card-${card}`))) === 0) {
    if ((await count(inHand)) > 0) return;
    await press(byId(`dock-category-${category}`));
  }
  // The tool in hand is said a frame later than the press.
  for (let i = 0; i < TRIES; i++) {
    if ((await count(byId(`build-card-${card}`))) > 0) {
      await press(byId(`build-card-${card}`));
      return;
    }
    if ((await count(inHand)) > 0) return;
    await new Promise((done) => setTimeout(done, ANSWER_MS));
  }
  throw new Error(`"${card}" could not be taken from the category "${category}"`);
}
