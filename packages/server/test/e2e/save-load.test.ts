import { readFile } from "node:fs/promises";
import type { Page } from "playwright";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { openApp, openSession, readCamera, readState, type Session } from "./browser.ts";
import { screenPointOf } from "./projection.ts";

const TOLERANCE_MM = 2;

async function dragFirstStandTo(page: Page, x: number): Promise<void> {
  const canvas = await page.getByRole("main", { name: "3D view" }).locator("canvas").boundingBox();
  if (canvas === null) {
    throw new Error("The 3D view has no canvas box");
  }
  const camera = await readCamera(page);
  const from = screenPointOf(camera, canvas, { x: 0, y: 0 });
  const to = screenPointOf(camera, canvas, { x, y: 0 });
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 10 });
  await page.mouse.up();
}

async function chooseGameItem(page: Page, item: string): Promise<void> {
  await page.getByRole("toolbar").getByRole("button", { name: "Game", exact: true }).click();
  await page.getByRole("menuitem", { name: item }).click();
}

async function createGenericGame(page: Page): Promise<void> {
  await chooseGameItem(page, "New game");
  const dialog = page.getByRole("dialog", { name: "New game" });
  await dialog.getByLabel("Game", { exact: true }).click();
  await page.getByRole("option", { name: "Generic", exact: true }).click();
  await dialog.getByRole("button", { name: "Create", exact: true }).click();
  await dialog.waitFor({ state: "detached" });
}

function readHistory(page: Page) {
  return page.evaluate(() => globalThis.__wargaming?.getHistory());
}

describe("saving and loading a game file", () => {
  let session: Session;

  beforeAll(async () => {
    session = await openSession();
  });

  afterAll(async () => {
    await session.browser.close();
  });

  it("[file.load#roundtrip] a game saved through a real download loads back through the file chooser", async () => {
    const { page, errors } = session;
    await openApp(page);
    await dragFirstStandTo(page, 300);
    await expect.poll(() => page.evaluate(() => globalThis.__wargaming?.commandCount())).toBe(1);
    const moved = (await readState(page))?.stands[0];

    const downloading = page.waitForEvent("download");
    await chooseGameItem(page, "Save game");
    const download = await downloading;
    expect(download.suggestedFilename()).toMatch(/^wargame-\d{4}-\d{2}-\d{2}-\d{4}\.json$/);
    const path = await download.path();
    expect(await readFile(path, "utf8")).toContain('"format":"wargaming-game"');

    await createGenericGame(page);
    expect((await readState(page))?.stands[0]?.id).not.toBe(moved?.id);

    const choosing = page.waitForEvent("filechooser");
    await chooseGameItem(page, "Load game…");
    await (await choosing).setFiles(path);

    await expect.poll(async () => (await readState(page))?.stands[0]?.id).toBe(moved?.id);
    const position = (await readState(page))?.stands[0]?.position;
    expect(Math.abs((position?.x ?? Number.NaN) - 300)).toBeLessThanOrEqual(TOLERANCE_MM);
    expect(await readHistory(page)).toMatchObject({ step: 1, saved: 1 });
    await page.getByRole("toolbar").getByRole("button", { name: "Undo", exact: true }).click();
    expect((await readState(page))?.stands[0]?.position).toEqual({ x: 0, y: 0 });
    expect(errors).toEqual([]);
  });
});
