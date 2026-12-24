import type { Page } from "playwright";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { openApp, openSession, readState, type Session, tableFramed } from "./browser.ts";

const UNITS_KEY = "wargaming.units";

async function openGameMenu(page: Page): Promise<string[]> {
  await page.getByRole("toolbar").getByRole("button", { name: "Game", exact: true }).click();
  const menu = page.getByRole("menu", { name: "Game", exact: true });
  await menu.waitFor();
  const items = await menu.locator('[role^="menuitem"]').evaluateAll((found) =>
    found.map((item) => {
      const hint = item.querySelector('[data-slot="dropdown-menu-shortcut"]')?.textContent ?? "";
      return (item.textContent ?? "").replace(hint, "").trim();
    }),
  );
  await page.keyboard.press("Escape");
  return items;
}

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

const storedUnits = (page: Page) => page.evaluate((key) => localStorage.getItem(key), UNITS_KEY);

describe("a Triumph! game across reloads", () => {
  let session: Session;

  beforeAll(async () => {
    session = await openSession();
  });

  afterAll(async () => {
    await session.browser.close();
  });

  it("[pack.follow#reload] a reloaded Triumph! game is 960 × 640 mm with no Units submenu", async () => {
    const { page, errors } = session;
    await openApp(page);
    await newTriumphGame(page);

    await page.reload();
    await tableFramed(page);

    const table = (await readState(page))?.table;
    expect([table?.width, table?.depth]).toEqual([960, 640]);
    const items = await openGameMenu(page);
    expect(items).toContain("Table");
    expect(items).not.toContain("Units");
    expect(errors).toEqual([]);
  });

  it('[pack.units#stored] a Triumph! game and a reload leave the stored "cm" as it was', async () => {
    const { page, errors } = session;
    await openApp(page);
    await page.evaluate((key) => localStorage.setItem(key, '"cm"'), UNITS_KEY);
    await page.reload();
    await tableFramed(page);

    await newTriumphGame(page);
    await page.reload();
    await tableFramed(page);

    expect(await storedUnits(page)).toBe('"cm"');
    expect(errors).toEqual([]);
  });
});
