import type { Page } from "playwright";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { openApp, openSession, type Session } from "./browser.ts";

async function htmlIsDark(page: Page): Promise<boolean> {
  const classes = (await page.locator("html").getAttribute("class")) ?? "";
  return classes.split(/\s+/).includes("dark");
}

async function markedChoice(page: Page): Promise<string> {
  await page.getByRole("button", { name: "Theme" }).click();
  const marked = page.getByRole("menuitemradio", { checked: true });
  const label = (await marked.textContent()) ?? "";
  await page.keyboard.press("Escape");
  return label.trim();
}

describe("the theme across reloads", () => {
  let session: Session;

  beforeAll(async () => {
    session = await openSession();
  });

  afterAll(async () => {
    await session.browser.close();
  });

  it("[theme.persist#reload] Dark survives a reload, even with the app's bundle blocked", async () => {
    const { page } = session;
    await openApp(page);
    expect(await htmlIsDark(page)).toBe(false);
    await page.getByRole("button", { name: "Theme" }).click();
    await page.getByRole("menuitemradio", { name: "Dark" }).click();
    expect(await htmlIsDark(page)).toBe(true);

    await page.reload();
    await page.locator("canvas").waitFor();
    expect(await htmlIsDark(page)).toBe(true);
    expect(await markedChoice(page)).toBe("Dark");

    await page.route("**/assets/*.js", (route) => route.abort());
    await page.reload();
    expect(await page.locator("canvas").count()).toBe(0);
    expect(await htmlIsDark(page)).toBe(true);
  });
});
