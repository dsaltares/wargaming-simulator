import { newGameFor } from "@wargaming/core/new-game.ts";
import { afterEach, describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { PLAYERS_LIST_LABEL } from "#/logic/players-list.ts";
import { App } from "#/shell/app.tsx";
import { BROWSER_TIMERS, openSharedStore, type SharedStore } from "#/shell/shared-store.ts";
import { resetTheme } from "#test/browser/theme-helpers.tsx";
import { canvasElement, mountedCamera } from "#test/browser/view-helpers.ts";
import { type FakeClock, tableServer } from "#test/fixtures/table-server.ts";

const EIGHT = ["Ana", "Bo", "Cy", "Dee", "Ed", "Flo", "Gus", "Hanna-Maria-Long"];

const browserClock = (): FakeClock => ({
  ...BROWSER_TIMERS,
  advance: () => {
    throw new Error("A browser test's clock runs by itself");
  },
  waiting: () => 0,
});

const list = () => page.getByRole("list", { name: PLAYERS_LIST_LABEL, exact: true });
const region = () => page.getByRole("region", { name: PLAYERS_LIST_LABEL, exact: true });
const deployment = () => page.getByRole("region", { name: "Deployment", exact: true });
const dicePanel = () => page.getByRole("complementary", { name: "Dice", exact: true });
const toolbarButton = (name: string) =>
  page.getByRole("toolbar").getByRole("button", { name, exact: true });

/** A Triumph! table in its deployment, as Ana sees it, with the eight players sitting at it. */
async function showTable(): Promise<SharedStore[]> {
  await resetTheme();
  let next = 0;
  const game = newGameFor("triumph", () => `id${String(next++).padStart(19, "0")}`);
  const table = tableServer(
    { ...game, battle: { advantage: "b", flankMarches: [], lateCamps: [], step: "centre" } },
    browserClock(),
  );
  table.players = EIGHT;
  const stores = await Promise.all(
    EIGHT.map((username) => openSharedStore({ connection: table.connect(username) })),
  );
  const [ana] = stores;
  if (ana === undefined) {
    throw new Error("Ana has no table");
  }
  opened.push(...stores);
  await render(
    <App
      store={ana}
      online={{
        onMessage: ana.onMessage,
        subscribe: ana.subscribe,
        getPresence: ana.getPresence,
        getConnection: ana.getConnection,
        getResult: ana.getResult,
        onResult: ana.onResult,
        me: "Ana",
        onGamePage: () => undefined,
      }}
      prefersReducedMotion={() => true}
    />,
  );
  await mountedCamera();
  await expect.poll(() => list().query()?.querySelectorAll("li").length).toBe(EIGHT.length);
  return stores;
}

const opened: SharedStore[] = [];

const overlaps = (a: DOMRect, b: DOMRect) =>
  a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

const rectOf = (locator: ReturnType<typeof page.getByRole>) =>
  locator.element().getBoundingClientRect();

afterEach(async () => {
  for (const store of opened.splice(0)) {
    store.dispose();
  }
  document.documentElement.classList.remove("dark");
  await page.viewport(1280, 800);
});

describe("the list of players at a shared table", () => {
  it("[online.presence] with 8 players at 480 px it covers neither the Deployment card nor the dice panel, and lets clicks through to the table", async () => {
    await page.viewport(480, 800);
    await showTable();
    await expect.element(deployment()).toBeVisible();
    expect(overlaps(rectOf(region()), rectOf(deployment()))).toBe(false);

    await userEvent.click(toolbarButton("Dice"));
    await expect.element(dicePanel()).toBeVisible();
    const shown = rectOf(region());
    expect(overlaps(shown, rectOf(dicePanel()))).toBe(false);
    expect(overlaps(shown, rectOf(deployment()))).toBe(false);
    expect(shown.width).toBeGreaterThan(0);

    const underneath = document.elementFromPoint(
      shown.left + shown.width / 2,
      shown.top + shown.height / 2,
    );
    expect(underneath).toBe(canvasElement());
  });

  it("[online.presence] marks each player with a word, not a colour alone, and follows the theme as the dice panel does", async () => {
    await showTable();
    const rows = [...list().element().querySelectorAll("li")].map((row) => row.textContent);
    expect(rows[0]).toBe("Ana (you) connected");
    expect(rows.every((row) => row?.endsWith(" connected"))).toBe(true);

    await userEvent.click(toolbarButton("Dice"));
    await expect.element(dicePanel()).toBeVisible();
    const background = () => getComputedStyle(region().element()).backgroundColor;
    const light = background();
    expect(light).toBe(getComputedStyle(dicePanel().element()).backgroundColor);
    document.documentElement.classList.add("dark");
    expect(background()).not.toBe(light);
    expect(background()).toBe(getComputedStyle(dicePanel().element()).backgroundColor);
  });

  it("[online.presence] a table that isn't shared has no list", async () => {
    await resetTheme();
    await render(<App prefersReducedMotion={() => true} />);
    await mountedCamera();
    expect(region().query()).toBeNull();
  });
});
