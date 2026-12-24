import type { TerrainPiece } from "@wargaming/core/model/terrain.ts";
import type { Page } from "playwright";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  openApp,
  openSession,
  readCamera,
  readState,
  type Session,
  tableFramed,
} from "./browser.ts";
import { screenPointOf } from "./projection.ts";

type Point = { x: number; y: number };

const HOUSE_MODEL = "/terrain/models/kaykit-medieval-hexagon/building_home_B_red";

const toolbarButton = (page: Page, name: string) =>
  page.getByRole("toolbar").getByRole("button", { name, exact: true });
const gallery = (page: Page) => page.getByRole("dialog", { name: "Add terrain" });

async function focusOn(page: Page, focus: Point): Promise<void> {
  const camera = await readCamera(page);
  await page.evaluate((params) => globalThis.__wargaming?.setCamera(params), { ...camera, focus });
}

async function chooseTile(page: Page, kind: string): Promise<void> {
  await toolbarButton(page, "Add").click();
  await page.getByRole("menuitem", { name: "Add terrain", exact: true }).click();
  await gallery(page).getByTestId(`terrain-tile:${kind}`).click();
}

async function pixelOf(page: Page, point: Point): Promise<Point> {
  const canvas = await page.getByRole("main", { name: "3D view" }).locator("canvas").boundingBox();
  if (canvas === null) {
    throw new Error("The 3D view has no canvas box");
  }
  return screenPointOf(await readCamera(page), canvas, point);
}

async function drawRiver(page: Page, points: Point[], last: Point): Promise<void> {
  await chooseTile(page, "river");
  await gallery(page).getByRole("button", { name: "Draw", exact: true }).click();
  for (const point of points) {
    const { x, y } = await pixelOf(page, point);
    await page.mouse.click(x, y);
  }
  const end = await pixelOf(page, last);
  await page.mouse.dblclick(end.x, end.y);
}

async function chooseGameItem(page: Page, item: string): Promise<void> {
  await toolbarButton(page, "Game").click();
  await page.getByRole("menuitem", { name: item }).click();
}

async function terrainOf(page: Page): Promise<TerrainPiece[]> {
  return (await readState(page))?.terrain ?? [];
}

/** The requests for the house's model files, and any request that failed. */
function watchRequests(page: Page) {
  const house: { url: string; status: number }[] = [];
  const failed: string[] = [];
  page.on("response", (response) => {
    if (response.url().includes(HOUSE_MODEL)) {
      house.push({ url: response.url(), status: response.status() });
    }
    if (response.status() >= 400) {
      failed.push(`${response.status()} ${response.url()}`);
    }
  });
  page.on("requestfailed", (request) => failed.push(`failed ${request.url()}`));
  return { house, failed };
}

describe("terrain on the production build", () => {
  let session: Session;

  beforeAll(async () => {
    session = await openSession();
  });

  afterAll(async () => {
    await session.browser.close();
  });

  it("[terrain.models] a hill, a house and a river come back from a saved file after a reload, with the house's real model", async () => {
    const { page, errors } = session;
    await openApp(page);
    await focusOn(page, { x: 0, y: 0 });
    await chooseTile(page, "hill");
    await gallery(page).getByRole("button", { name: "Add", exact: true }).click();
    await focusOn(page, { x: 300, y: -200 });
    await chooseTile(page, "house");
    await focusOn(page, { x: 0, y: 0 });
    await drawRiver(
      page,
      [
        { x: -700, y: 300 },
        { x: -300, y: 420 },
      ],
      { x: 100, y: 450 },
    );
    await expect
      .poll(async () => (await terrainOf(page)).map(({ kind }) => kind))
      .toEqual(["hill", "house", "river"]);
    const built = await terrainOf(page);

    const downloading = page.waitForEvent("download");
    await chooseGameItem(page, "Save game");
    const path = await (await downloading).path();
    await page.evaluate("localStorage.clear()");
    const requests = watchRequests(page);
    await page.reload();
    await tableFramed(page);
    expect(await terrainOf(page)).toEqual([]);
    const choosing = page.waitForEvent("filechooser");
    // The model loads only once the loaded house is drawn, which can take seconds under load.
    const houseFiles = Promise.all(
      ["gltf", "bin"].map((extension) =>
        page.waitForResponse((response) => response.url().includes(`${HOUSE_MODEL}.${extension}`)),
      ),
    );
    await chooseGameItem(page, "Load game…");
    await (await choosing).setFiles(path);

    await expect.poll(() => terrainOf(page)).toEqual(built);
    expect(built.find(({ kind }) => kind === "house")?.position).toEqual({ x: 300, y: -200 });
    await houseFiles;
    expect(requests.house.map(({ url }) => url.slice(url.lastIndexOf(".") + 1)).toSorted()).toEqual(
      ["bin", "gltf"],
    );
    expect(requests.house.map(({ status }) => status)).toEqual([200, 200]);
    expect(requests.failed).toEqual([]);
    expect(errors).toEqual([]);
  });
});
