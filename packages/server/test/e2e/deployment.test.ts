import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { encodeGameFile } from "@wargaming/core/game-file.ts";
import type { Battle } from "@wargaming/core/triumph/battle.ts";
import type { Page } from "playwright";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { openApp, openSession, readState, type Session, tableFramed } from "./browser.ts";

const card = (page: Page) => page.getByRole("region", { name: "Deployment", exact: true });

async function chooseGameItem(page: Page, item: string): Promise<void> {
  await page.getByRole("toolbar").getByRole("button", { name: "Game", exact: true }).click();
  await page.getByRole("menuitem", { name: item }).click();
}

async function newTriumphGame(page: Page): Promise<void> {
  await chooseGameItem(page, "New game");
  const dialog = page.getByRole("dialog", { name: "New game" });
  await dialog.getByLabel("Game", { exact: true }).click();
  await page.getByRole("option", { name: "Triumph!", exact: true }).click();
  await dialog.getByRole("checkbox", { name: "Set up the battle", exact: true }).uncheck();
  await dialog.getByRole("button", { name: "Create", exact: true }).click();
  await dialog.waitFor({ state: "detached" });
}

/** A game file of the page's game whose history is one `battle.set` at the step `centre`. */
async function savedAtCentre(page: Page): Promise<string> {
  const initial = await readState(page);
  if (initial === undefined) {
    throw new Error("The page has no window.__wargaming test bridge");
  }
  const battle: Battle = { advantage: "b", flankMarches: [], lateCamps: [], step: "centre" };
  const text = encodeGameFile({
    initial,
    commands: [{ type: "battle.set", args: { battle } }],
    step: 1,
    saved: 1,
  });
  const path = join(await mkdtemp(join(tmpdir(), "deployment-")), "centre.json");
  await writeFile(path, text);
  return path;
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

  it("[battle.card#follows] shown after a battle.set, kept across a reload, and gone after one undo", async () => {
    const { page, errors } = session;
    await openApp(page);
    await newTriumphGame(page);
    expect(await card(page).count()).toBe(0);

    const path = await savedAtCentre(page);
    const choosing = page.waitForEvent("filechooser");
    await chooseGameItem(page, "Load game…");
    await (await choosing).setFiles(path);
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
