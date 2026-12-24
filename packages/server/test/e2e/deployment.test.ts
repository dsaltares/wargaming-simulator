import { encodeAutosave } from "@wargaming/core/game-file.ts";
import type { Battle } from "@wargaming/core/triumph/battle.ts";
import type { Page } from "playwright";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { openApp, openSession, readState, type Session, tableFramed } from "./browser.ts";

const card = (page: Page) => page.getByRole("region", { name: "Deployment", exact: true });

async function newTriumphGame(page: Page): Promise<void> {
  await page.getByRole("toolbar").getByRole("button", { name: "Game", exact: true }).click();
  await page.getByRole("menuitem", { name: "New game", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "New game" });
  await dialog.getByLabel("Game", { exact: true }).click();
  await page.getByRole("option", { name: "Triumph!", exact: true }).click();
  await dialog.getByRole("checkbox", { name: "Set up the battle", exact: true }).uncheck();
  await dialog.getByRole("button", { name: "Create", exact: true }).click();
  await dialog.waitFor({ state: "detached" });
}

const AUTOSAVE_KEY = "wargaming.game";

/** Autosaves the page's game with a history of one `battle.set` at the step `centre`, and reloads. */
async function loadAtCentre(page: Page): Promise<void> {
  const initial = await readState(page);
  if (initial === undefined) {
    throw new Error("The page has no window.__wargaming test bridge");
  }
  const battle: Battle = { advantage: "b", flankMarches: [], lateCamps: [], step: "centre" };
  const text = encodeAutosave({
    initial,
    commands: [{ type: "battle.set", args: { battle } }],
    step: 1,
    saved: 1,
  });
  await page.evaluate(({ key, value }) => localStorage.setItem(key, value), {
    key: AUTOSAVE_KEY,
    value: text,
  });
  await page.reload();
  await tableFramed(page);
}

async function expectCentreCard(page: Page): Promise<void> {
  await card(page).waitFor();
  await expect.poll(() => card(page).getByText("Step 3 of 6", { exact: true }).count()).toBe(1);
  await expect
    .poll(() => card(page).getByRole("heading", { name: "Player 1: centre troops" }).count())
    .toBe(1);
}

describe('the "Deployment" card in the production app', () => {
  let session: Session;

  beforeAll(async () => {
    session = await openSession();
  });

  afterAll(async () => {
    await session.browser.close();
  });

  it("[battle.card#follows] shown after a saved battle.set, kept across a reload, and gone after one undo", async () => {
    const { page, errors } = session;
    await openApp(page);
    await newTriumphGame(page);
    expect(await card(page).count()).toBe(0);

    await loadAtCentre(page);
    await expectCentreCard(page);

    await page.reload();
    await tableFramed(page);
    await expectCentreCard(page);

    await page.getByRole("toolbar").getByRole("button", { name: "Undo", exact: true }).click();
    await card(page).waitFor({ state: "detached" });
    expect((await readState(page))?.battle).toBeUndefined();
    expect(errors).toEqual([]);
  });
});
