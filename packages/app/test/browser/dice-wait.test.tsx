import type { Roll } from "@wargaming/core/model/dice.ts";
import type { GameState } from "@wargaming/core/model/game-state.ts";
import { moveCommand, STAND_A, threeStands } from "@wargaming/core/test/shared-fixtures.ts";
import { afterEach, describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { App } from "#/shell/app.tsx";
import { ROLLING_MESSAGE } from "#/shell/rolling-store.ts";
import { openSharedStore, type SharedStore } from "#/shell/shared-store.ts";
import { settle, type TableServer, tableServer } from "#test/fixtures/table-server.ts";
import { resetTheme } from "./theme-helpers.tsx";

const LATEST: Roll = {
  dice: [
    { kind: "d6", face: 2 },
    { kind: "d6", face: 5 },
  ],
  target: 4,
  reroll: null,
};

const PANEL_BUTTONS = ["Roll", "Reroll failed", "Reroll successes", "Roll again"];
const DISABLED_WHILE_ROLLING = [...PANEL_BUTTONS, "Undo", "Redo"];

const panel = () => page.getByRole("complementary", { name: "Dice" });
const toolbarButton = (name: string) =>
  page.getByRole("toolbar").getByRole("button", { name, exact: true });
const button = (name: string) =>
  ["Undo", "Redo"].includes(name)
    ? toolbarButton(name)
    : panel().getByRole("button", { name, exact: true });
const rollingShown = () => panel().getByText(ROLLING_MESSAGE).query() !== null;
const logLines = () =>
  panel()
    .getByRole("list", { name: "Roll log" })
    .getByRole("listitem")
    .elements()
    .map((item) => item.textContent);
const disabled = (names: readonly string[]) =>
  names.map((name) => button(name).element().hasAttribute("disabled"));
const buttonRects = () =>
  [...PANEL_BUTTONS, "Look at dice"].map((name) => {
    const { top, left, width, height } = button(name).element().getBoundingClientRect();
    return { name, top, left, width, height };
  });

let opened: SharedStore | undefined;

afterEach(() => {
  opened?.dispose();
  opened = undefined;
});

/**
 * Ana's shared table with the Dice panel open. The server answers on a fake clock, so nothing it
 * sends arrives until `arrive`.
 */
async function showTable(
  base: GameState,
): Promise<{ table: TableServer; store: SharedStore; arrive: () => Promise<void> }> {
  await resetTheme();
  const table = tableServer(base);
  const opening = openSharedStore({ connection: table.connect("Ana") });
  const arrive = async () => {
    await settle();
    table.clock.advance(0);
    await settle();
  };
  await arrive();
  const store = await opening;
  opened = store;
  await render(
    <App
      store={store}
      platform="Windows"
      online={{
        onMessage: store.onMessage,
        subscribe: store.subscribe,
        getPresence: store.getPresence,
        getConnection: store.getConnection,
        getResult: store.getResult,
        onResult: store.onResult,
        me: "Ana",
        onGamePage: () => undefined,
      }}
    />,
  );
  await userEvent.click(toolbarButton("Dice"));
  await expect.element(panel()).toBeVisible();
  return { table, store, arrive };
}

const standA = (store: SharedStore) =>
  store.getState().stands.find(({ id }) => id === STAND_A)?.position;

/** Presses Ctrl+Z, and gives whether the page kept it from the browser. */
async function pressUndoKeys(): Promise<boolean> {
  const prevented: boolean[] = [];
  const heard = (event: KeyboardEvent) => prevented.push(event.defaultPrevented);
  window.addEventListener("keydown", heard);
  await userEvent.keyboard("{Control>}z{/Control}");
  window.removeEventListener("keydown", heard);
  return prevented.at(-1) ?? false;
}

describe("the Dice panel at a shared table", () => {
  it("[online.roll-wait#slow] turns the buttons and Ctrl+Z off at once, keeps the roll, reads Rolling… after 1 second without moving a button, and turns them on when the roll arrives", async () => {
    const { store, table, arrive } = await showTable({ ...threeStands(), rolls: [LATEST] });
    expect(store.dispatch(moveCommand(STAND_A, 100)).ok).toBe(true);
    await arrive();
    const before = logLines();
    const rects = buttonRects();
    expect(before).toHaveLength(1);

    const asked = performance.now();
    await userEvent.click(button("Roll"));

    expect(disabled(DISABLED_WHILE_ROLLING)).toEqual(DISABLED_WHILE_ROLLING.map(() => true));
    expect(rollingShown()).toBe(false);
    expect(logLines()).toEqual(before);
    expect(await pressUndoKeys()).toBe(true);
    expect(standA(store)).toEqual({ x: 100, y: 0 });
    await expect.poll(rollingShown, { timeout: 5000 }).toBe(true);
    expect(performance.now() - asked).toBeGreaterThanOrEqual(1000);
    expect(buttonRects()).toEqual(rects);
    expect(store.getState().rolls).toEqual([LATEST]);
    expect(logLines()).toEqual(before);

    await arrive();

    await expect.poll(rollingShown).toBe(false);
    expect(logLines()).toHaveLength(2);
    expect(window.__wargaming?.lastCommandType()).toBe("dice.roll");
    expect(disabled(["Roll", "Roll again", "Undo"])).toEqual([false, false, false]);
    expect(buttonRects()).toEqual(rects);
    expect(standA(store)).toEqual({ x: 100, y: 0 });
    expect(table.received.map(({ type }) => type)).toEqual(["command", "roll"]);
  });
});
