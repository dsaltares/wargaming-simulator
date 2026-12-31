import type { Page } from "playwright";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { openApp, openSession, readState, type Session, tableFramed } from "./browser.ts";
import { dragStand } from "./projection.ts";

const TOLERANCE_MM = 2;

type Point = { x: number; y: number };

async function positionOfA(page: Page): Promise<Point | undefined> {
  return (await readState(page))?.stands[0]?.position;
}

const toolbarButton = (page: Page, name: string) =>
  page.getByRole("toolbar").getByRole("button", { name, exact: true });

describe("the autosave across reloads", () => {
  let session: Session;

  beforeAll(async () => {
    session = await openSession();
  });

  afterAll(async () => {
    await session.browser.close();
  });

  it("[autosave.restore#reload] a reload keeps A at (100, 0), Undo and Redo, and the unsaved game", async () => {
    const { page, errors } = session;
    await openApp(page);
    await dragStand(page, { x: 0, y: 0 }, { x: 100, y: 0 });
    await expect.poll(() => page.evaluate(() => globalThis.__wargaming?.commandCount())).toBe(1);
    await dragStand(page, { x: 100, y: 0 }, { x: 200, y: 0 });
    await expect.poll(() => page.evaluate(() => globalThis.__wargaming?.commandCount())).toBe(2);
    await toolbarButton(page, "Undo").click();
    const beforeReload = await positionOfA(page);
    expect(Math.abs((beforeReload?.x ?? Number.NaN) - 100)).toBeLessThanOrEqual(TOLERANCE_MM);

    await page.reload();
    await tableFramed(page);

    expect(await positionOfA(page)).toEqual(beforeReload);
    expect(await toolbarButton(page, "Undo").isEnabled()).toBe(true);
    expect(await toolbarButton(page, "Redo").isEnabled()).toBe(true);
    await toolbarButton(page, "Game").click();
    await page.getByRole("menuitem", { name: "New game" }).click();
    await page.getByRole("dialog", { name: "Discard unsaved changes?" }).waitFor();
    expect(errors).toEqual([]);
  });
});
