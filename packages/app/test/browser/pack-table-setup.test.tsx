import { nanoid } from "nanoid";
import { describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { PACKS } from "#/logic/packs/index.ts";
import { newGameFor } from "#/logic/packs/new-game.ts";
import { App } from "#/shell/app.tsx";
import { type AppStore, createAppStore } from "#/shell/app-store.ts";
import { resetTheme } from "./theme-helpers.tsx";
import { chooseToolbarItem } from "./toolbar.ts";
import { mountedCamera } from "./view-helpers.ts";

const BAD_SIZE = "Enter a size from 15 to 180 MU.";

const dialog = () => page.getByRole("dialog", { name: "Table setup" });
const field = (label: string) => dialog().getByLabelText(label, { exact: true });
const applyButton = () => dialog().getByRole("button", { name: "Apply", exact: true });

async function optionNames(label: string): Promise<string[]> {
  await userEvent.click(field(label));
  await expect.element(page.getByRole("listbox")).toBeVisible();
  const names = page
    .getByRole("option")
    .elements()
    .map((option) => option.textContent?.trim() ?? "");
  await userEvent.keyboard("{Escape}");
  return names;
}

async function choose(label: string, option: string) {
  await userEvent.click(field(label));
  await userEvent.click(page.getByRole("option", { name: option, exact: true }));
  await expect.element(field(label)).toHaveTextContent(option);
}

describe("the Table setup dialog in Triumph!", () => {
  let store: AppStore;

  async function openOnNewGame() {
    await resetTheme();
    store = createAppStore(newGameFor(PACKS.triumph, nanoid));
    await render(<App store={store} />);
    await mountedCamera();
    await chooseToolbarItem(page, "Game", "Table", "Setup…");
    await expect.element(dialog()).toBeVisible();
  }

  it("[pack.table-setup#options] offers only the Triumph! size, Custom and the Triumph! maps", async () => {
    await openOnNewGame();

    await expect.element(field("Size")).toHaveTextContent("Triumph! (960 × 640 mm)");
    await expect.element(field("Width")).toHaveValue("48.0");
    await expect.element(field("Depth")).toHaveValue("32.0");
    expect(await optionNames("Size")).toEqual(["Triumph! (960 × 640 mm)", "Custom"]);
    await expect.element(field("Deployment")).toHaveTextContent("Keep current");
    await userEvent.click(field("Deployment"));
    const triumph = page.getByRole("group", { name: "Triumph!", exact: true });
    await expect.element(triumph).toBeVisible();
    expect(page.getByRole("group").elements()).toHaveLength(1);
    expect(
      triumph
        .getByRole("option")
        .elements()
        .map((option) => option.textContent),
    ).toEqual(["Terrain boxes", "Deployment zones"]);
    await userEvent.keyboard("{Escape}");
    expect(await optionNames("Deployment")).toEqual([
      "Keep current",
      "None",
      "Terrain boxes",
      "Deployment zones",
    ]);
  });

  it("[pack.table-setup#custom] rejects 14.9 and 180.1 MU and applies 60 MU as 1200 mm", async () => {
    await openOnNewGame();
    await choose("Size", "Custom");
    await choose("Deployment", "None");

    for (const width of ["14.9", "180.1"]) {
      await userEvent.fill(field("Width"), width);
      await expect.element(dialog().getByText(BAD_SIZE)).toBeVisible();
      await expect.element(applyButton()).toBeDisabled();
    }
    await userEvent.fill(field("Width"), "60");
    await userEvent.click(applyButton());

    await expect.element(dialog()).not.toBeInTheDocument();
    expect(store.getState().table).toMatchObject({ width: 1200, depth: 640 });
    expect(store.getState().deployment).toBeUndefined();
  });
});
