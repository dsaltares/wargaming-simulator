import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { openApp, openSession, readCamera, readState, type Session } from "./browser.ts";
import { screenPointOf } from "./projection.ts";

const TOLERANCE_MM = 2;

describe("the production server", () => {
  let session: Session;

  beforeAll(async () => {
    session = await openSession();
  });

  afterAll(async () => {
    await session.browser.close();
  });

  it("[server.e2e#drag] a stand dragged to (300, 0) ends there, with no console errors", async () => {
    const { page, errors } = session;
    await openApp(page);
    const view = page.getByRole("main", { name: "3D view" });
    expect(await view.locator("canvas").isVisible()).toBe(true);

    const canvas = await view.locator("canvas").boundingBox();
    if (canvas === null) {
      throw new Error("The 3D view has no canvas box");
    }
    const camera = await readCamera(page);
    const from = screenPointOf(camera, canvas, { x: 0, y: 0 });
    const to = screenPointOf(camera, canvas, { x: 300, y: 0 });
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(to.x, to.y, { steps: 10 });
    await page.mouse.up();

    await expect.poll(() => page.evaluate(() => globalThis.__wargaming?.commandCount())).toBe(1);
    const position = (await readState(page))?.stands[0]?.position;
    expect(Math.abs((position?.x ?? Number.NaN) - 300)).toBeLessThanOrEqual(TOLERANCE_MM);
    expect(Math.abs(position?.y ?? Number.NaN)).toBeLessThanOrEqual(TOLERANCE_MM);
    expect(errors).toEqual([]);
  });
});
