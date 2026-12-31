import { createNewGame } from "@wargaming/core/new-game.ts";
import { beforeEach, describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { SNAP_STORAGE_KEY } from "#/logic/snap-choice.ts";
import { App } from "#/shell/app.tsx";
import { createAppStore } from "#/shell/app-store.ts";
import { resetTheme } from "#test/browser/theme-helpers.tsx";

function snapButton() {
  return page.getByRole("toolbar").getByRole("button", { name: "Snap", exact: true });
}

beforeEach(resetTheme);

describe("the Snap toggle", () => {
  it("[snap.toggle#click] is pressed on load, not after one click, pressed after two; no command", async () => {
    const store = createAppStore(createNewGame());
    const applied: unknown[] = [];
    store.onApplied((command) => applied.push(command));
    await render(<App store={store} />);

    await expect.element(snapButton()).toHaveAttribute("aria-pressed", "true");
    await userEvent.click(snapButton());
    await expect.element(snapButton()).toHaveAttribute("aria-pressed", "false");
    await userEvent.click(snapButton());
    await expect.element(snapButton()).toHaveAttribute("aria-pressed", "true");
    expect(applied).toEqual([]);
  });
});

describe("the saved snap choice", () => {
  it("[snap.storage#format] saves false, true, false and restores off on reload", async () => {
    const first = await render(<App />);

    await userEvent.click(snapButton());
    expect(localStorage.getItem(SNAP_STORAGE_KEY)).toBe("false");
    await userEvent.click(snapButton());
    expect(localStorage.getItem(SNAP_STORAGE_KEY)).toBe("true");
    await userEvent.click(snapButton());
    expect(localStorage.getItem(SNAP_STORAGE_KEY)).toBe("false");

    await first.unmount();
    await render(<App />);

    await expect.element(snapButton()).toHaveAttribute("aria-pressed", "false");
  });

  it('[snap.storage#garbage] a saved "false" with quotes, or 0, loads pressed', async () => {
    for (const text of ['"false"', "0"]) {
      localStorage.setItem(SNAP_STORAGE_KEY, text);
      const app = await render(<App />);

      await expect.element(snapButton()).toHaveAttribute("aria-pressed", "true");

      await app.unmount();
    }
  });
});
