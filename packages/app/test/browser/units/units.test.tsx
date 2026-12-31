import { beforeEach, describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { UNITS_STORAGE_KEY, type UnitsChoice } from "#/logic/units.ts";
import { App } from "#/shell/app.tsx";
import { resetTheme } from "#test/browser/theme-helpers.tsx";
import { menuItem, openToolbarMenu } from "#test/browser/toolbar.ts";

const LABELS: Record<UnitsChoice, string> = { in: "Inches", cm: "Centimetres" };

async function openUnitsItem(units: UnitsChoice): Promise<HTMLElement> {
  return menuItem(await openToolbarMenu(page, "Game", "Units"), LABELS[units]);
}

async function chooseUnits(units: UnitsChoice): Promise<void> {
  await userEvent.click(await openUnitsItem(units));
}

async function closeMenu(): Promise<void> {
  await userEvent.keyboard("{Escape}");
}

beforeEach(resetTheme);

describe("units menu", () => {
  it("is a submenu of the Game menu and marks Inches with no saved choice", async () => {
    await render(<App />);

    await expect.element(await openUnitsItem("in")).toHaveAttribute("aria-checked", "true");
    await closeMenu();
  });
});

describe("saved units", () => {
  it("[measure.units-storage#format] saves each choice as its JSON string and restores it on reload", async () => {
    const first = await render(<App />);

    await chooseUnits("cm");
    expect(localStorage.getItem(UNITS_STORAGE_KEY)).toBe('"cm"');
    await chooseUnits("in");
    expect(localStorage.getItem(UNITS_STORAGE_KEY)).toBe('"in"');
    await chooseUnits("cm");
    expect(localStorage.getItem(UNITS_STORAGE_KEY)).toBe('"cm"');

    await first.unmount();
    await render(<App />);

    await expect.element(await openUnitsItem("cm")).toHaveAttribute("aria-checked", "true");
    await closeMenu();
  });

  it('[measure.units-storage#garbage] a saved "mm", or cm without quotes, loads as Inches', async () => {
    for (const text of ['"mm"', "cm"]) {
      localStorage.setItem(UNITS_STORAGE_KEY, text);
      const app = await render(<App />);

      await expect.element(await openUnitsItem("in")).toHaveAttribute("aria-checked", "true");
      await closeMenu();

      await app.unmount();
    }
  });
});
