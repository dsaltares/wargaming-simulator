import type { Page } from "playwright";
import { afterEach, beforeEach, describe, expect, inject, it } from "vitest";
import { openApp, openSession, readState, type Session, tableFramed } from "./browser.ts";
import { readLeaks, watchLeaks } from "./leaks.ts";
import { dragStand } from "./projection.ts";

const TITLE = "Wargaming Simulator";
const TOLERANCE_MM = 2;
// The 3D renderer's own messages survive minification.
const RENDERER_MARK = "WebGLRenderer";

const playSolo = (page: Page) => page.getByRole("link", { name: "Play solo", exact: true });

async function htmlIsDark(page: Page): Promise<boolean> {
  const classes = (await page.locator("html").getAttribute("class")) ?? "";
  return classes.split(/\s+/).includes("dark");
}

async function chooseDark(page: Page): Promise<void> {
  await page.getByRole("toolbar").getByRole("button", { name: "Game", exact: true }).click();
  await page.getByRole("menuitem", { name: "Theme", exact: true }).focus();
  await page.keyboard.press("ArrowRight");
  await page.getByRole("menuitemradio", { name: "Dark" }).click();
}

/** Records the URL of every script the page loads. */
function recordScripts(page: Page): string[] {
  const scripts: string[] = [];
  page.on("response", (response) => {
    if (response.request().resourceType() === "script") {
      scripts.push(response.url());
    }
  });
  return scripts;
}

async function holdsRenderer(page: Page, urls: string[]): Promise<boolean> {
  for (const url of urls) {
    const body = await (await page.request.get(url)).text();
    if (body.includes(RENDERER_MARK)) {
      return true;
    }
  }
  return false;
}

describe("the pages", () => {
  let session: Session;

  beforeEach(async () => {
    session = await openSession();
  });

  afterEach(async () => {
    await session.browser.close();
  });

  it("[page.addresses#direct] each page opened directly, signed out, shows itself with the title and no console errors", async () => {
    const { page, errors } = session;
    const pages: [path: string, heading: string][] = [
      ["/", "Wargaming Simulator"],
      ["/sign-in", "Sign in"],
      ["/sign-up", "Sign up"],
      ["/forgot-password", "Forgot your password?"],
      ["/privacy", "Privacy"],
    ];
    for (const [path, heading] of pages) {
      await page.goto(`${inject("baseUrl")}${path}`);
      await page.getByRole("heading", { level: 1, name: heading, exact: true }).waitFor();
      expect(await page.title()).toBe(TITLE);
    }
    await openApp(page);
    expect(await page.getByRole("toolbar").isVisible()).toBe(true);
    expect(await page.title()).toBe(TITLE);
    expect(errors).toEqual([]);
  });

  it('[page.addresses#unknown] /nope reads "Page not found", and its link opens the home page', async () => {
    const { page, errors } = session;
    await page.goto(`${inject("baseUrl")}/nope`);
    await page.getByRole("heading", { name: "Page not found" }).waitFor();
    expect(await page.title()).toBe(TITLE);

    await page.getByRole("link", { name: "Go to the home page" }).click();
    await playSolo(page).waitFor();
    expect(new URL(page.url()).pathname).toBe("/");
    expect(await page.title()).toBe(TITLE);
    expect(errors).toEqual([]);
  });

  it("[page.addresses#back] Sign in on the home page, then Back, shows the home page", async () => {
    const { page, errors } = session;
    await page.goto(`${inject("baseUrl")}/`);
    await page.getByRole("banner").getByRole("link", { name: "Sign in", exact: true }).click();
    await page.getByRole("heading", { name: "Sign in" }).waitFor();
    expect(new URL(page.url()).pathname).toBe("/sign-in");

    await page.goBack();
    await playSolo(page).waitFor();
    expect(new URL(page.url()).pathname).toBe("/");
    expect(errors).toEqual([]);
  });

  it("[page.table] /play sends no request to /api/", async () => {
    const { page, errors } = session;
    const apiRequests: string[] = [];
    page.on("request", (request) => {
      if (new URL(request.url()).pathname.startsWith("/api/")) {
        apiRequests.push(request.url());
      }
    });
    await openApp(page);
    await page.getByRole("toolbar").waitFor();
    expect(apiRequests).toEqual([]);
    expect(errors).toEqual([]);
  });

  it("[page.table#no-account] /play with no saved game shows the toolbar and a new game, and asks for no account", async () => {
    const { page, errors } = session;
    await openApp(page);
    expect(await page.getByRole("toolbar").isVisible()).toBe(true);
    expect((await readState(page))?.stands).toHaveLength(1);
    expect(await page.getByRole("dialog").count()).toBe(0);
    expect(await page.getByText(/sign in|sign up/i).count()).toBe(0);
    expect(await page.title()).toBe(TITLE);
    expect(errors).toEqual([]);
  });

  it("[page.home#play] / has no canvas, and Play solo shows /play with the 3D view", async () => {
    const { page, errors } = session;
    await page.goto(inject("baseUrl"));
    await playSolo(page).waitFor();
    expect(await page.locator("canvas").count()).toBe(0);
    expect(await page.title()).toBe(TITLE);

    await playSolo(page).click();
    await page.getByRole("main", { name: "3D view" }).locator("canvas").waitFor();
    expect(new URL(page.url()).pathname).toBe("/play");
    expect(errors).toEqual([]);
  });

  it("[page.home#light] Play solo loads scripts / had not, and one of them holds the 3D renderer", async () => {
    const { page } = session;
    const scripts = recordScripts(page);
    await page.goto(inject("baseUrl"));
    await playSolo(page).waitFor();
    await page.waitForLoadState("networkidle");
    const home = [...scripts];

    await playSolo(page).click();
    await page.locator("canvas").waitFor();
    const loaded = scripts.filter((url) => !home.includes(url));
    expect(loaded.length).toBeGreaterThan(0);
    expect(await holdsRenderer(page, loaded)).toBe(true);
    expect(await holdsRenderer(page, home)).toBe(false);
  });

  it("[page.header#theme] Dark chosen at /play, with the OS preferring light, applies on /", async () => {
    const { page } = session;
    await openApp(page);
    await chooseDark(page);
    expect(await htmlIsDark(page)).toBe(true);

    await page.goto(inject("baseUrl"));
    await playSolo(page).waitFor();
    expect(await htmlIsDark(page)).toBe(true);
  });

  it("[page.leave#keeps] Home shows / with no dialog or page load, and Play solo brings back the moved stand with Undo enabled", async () => {
    const { page, errors } = session;
    await openApp(page);
    await dragStand(page, { x: 0, y: 0 }, { x: 100, y: 0 });
    await expect.poll(() => page.evaluate(() => globalThis.__wargaming?.commandCount())).toBe(1);
    const moved = (await readState(page))?.stands[0]?.position;
    expect(Math.abs((moved?.x ?? Number.NaN) - 100)).toBeLessThanOrEqual(TOLERANCE_MM);
    let loads = 0;
    page.on("load", () => {
      loads += 1;
    });

    await page.getByRole("toolbar").getByRole("button", { name: "Game", exact: true }).click();
    await page.getByRole("menuitem", { name: "Home", exact: true }).click();
    await playSolo(page).waitFor();
    expect(new URL(page.url()).pathname).toBe("/");
    expect(await page.getByRole("dialog").count()).toBe(0);

    await playSolo(page).click();
    await page.getByRole("main", { name: "3D view" }).locator("canvas").waitFor();
    await expect.poll(async () => (await readState(page))?.stands[0]?.position).toEqual(moved);
    const undo = page.getByRole("toolbar").getByRole("button", { name: "Undo", exact: true });
    expect(await undo.isEnabled()).toBe(true);
    expect(loads).toBe(0);
    expect(errors).toEqual([]);
  });

  it("[page.table] leaving /play and coming back leaves no error, listener or WebGL context behind", async () => {
    const { context, page, errors } = session;
    await watchLeaks(context);
    await page.goto(inject("baseUrl"));
    await playSolo(page).waitFor();
    // Opens the table inside the app, as a link would, with the light set-up CI's software GL needs.
    await page.evaluate(
      "history.pushState(null, '', '/play?lighting=basic'); dispatchEvent(new PopStateEvent('popstate'))",
    );
    await tableFramed(page);
    expect((await readLeaks(page)).liveContexts).toBeGreaterThan(0);
    await page.goBack();
    await playSolo(page).waitFor();
    await expect.poll(async () => (await readLeaks(page)).liveContexts).toBe(0);
    const { listeners } = await readLeaks(page);

    for (let visit = 0; visit < 3; visit++) {
      await page.goForward();
      await tableFramed(page);
      await page.goBack();
      await playSolo(page).waitFor();
    }

    await expect.poll(() => readLeaks(page)).toEqual({ listeners, liveContexts: 0 });
    expect(await page.evaluate(() => globalThis.__wargaming)).toBeUndefined();
    expect(errors).toEqual([]);
  });
});
