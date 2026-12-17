import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { openApp, openSession, type Session } from "./browser.ts";

describe("the table mat on the production build", () => {
  let session: Session;

  beforeAll(async () => {
    session = await openSession();
  });

  afterAll(async () => {
    await session.browser.close();
  });

  it("[mat.render#default] a new game shows the served Grass texture, repeated every 300 mm", async () => {
    const { page, errors } = session;
    const grassRequest = page.waitForResponse((response) =>
      response.url().endsWith("/mats/grass.jpg"),
    );
    await openApp(page);
    const grass = await grassRequest;
    expect(grass.status()).toBe(200);
    expect(grass.headers()["content-type"]).toBe("image/jpeg");

    await page.waitForFunction(() => globalThis.__wargaming?.getTableTop() != null);
    const top = await page.evaluate(() => globalThis.__wargaming?.getTableTop());
    expect(top?.map).toBe("mat:grass");
    expect(top?.repeat.x).toBeCloseTo(1829 / 300, 6);
    expect(top?.repeat.y).toBeCloseTo(1219 / 300, 6);
    expect(errors).toEqual([]);
  });
});
