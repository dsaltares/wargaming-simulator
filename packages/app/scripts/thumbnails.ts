import { mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { TERRAIN_KIND_IDS } from "@wargaming/core/model/terrain-kinds.ts";
import { chromium, type Page } from "playwright";
import { createServer } from "vite";

// `yarn workspace @wargaming/app thumbnails`: renders each kind's `/play?thumbnail=<kind>` page on the
// dev server and saves it as public/terrain/thumbs/<kind>.png (design §7 "Thumbnails").
const root = fileURLToPath(new URL("..", import.meta.url));
const THUMBS = fileURLToPath(new URL("../public/terrain/thumbs/", import.meta.url));
const SIZE = 128;

async function settled(page: Page): Promise<void> {
  await page.locator("canvas").waitFor();
  await page.waitForLoadState("networkidle");
  // A model or texture that just arrived is drawn on the next frames.
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        let frames = 5;
        const tick = () => (--frames === 0 ? resolve() : requestAnimationFrame(tick));
        requestAnimationFrame(tick);
      }),
  );
}

const server = await createServer({ root, server: { port: 5190, strictPort: false } });
await server.listen();
const base = server.resolvedUrls?.local[0];
const browser = await chromium.launch();
try {
  if (base === undefined) {
    throw new Error("The dev server has no local URL");
  }
  mkdirSync(THUMBS, { recursive: true });
  const page = await browser.newPage({
    viewport: { width: SIZE, height: SIZE },
    deviceScaleFactor: 1,
  });
  for (const kind of TERRAIN_KIND_IDS) {
    await page.goto(`${base}play?thumbnail=${kind}`);
    await settled(page);
    await page.screenshot({ path: `${THUMBS}${kind}.png` });
    process.stdout.write(`${kind}.png\n`);
  }
} finally {
  await browser.close();
  await server.close();
}
