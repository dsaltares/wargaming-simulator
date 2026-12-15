import { beforeEach, describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { UNITS_STORAGE_KEY, type Units } from "../../src/logic/units.ts";
import { App } from "../../src/shell/app.tsx";
import { resetTheme } from "./theme-helpers.tsx";

const LABELS: Record<Units, string> = { in: "Inches", cm: "Centimetres" };

async function openUnitsItem(units: Units) {
  await userEvent.click(page.getByRole("button", { name: "Units" }));
  return page.getByRole("menuitemradio", { name: LABELS[units] });
}

async function chooseUnits(units: Units): Promise<void> {
  await userEvent.click(await openUnitsItem(units));
}

async function closeMenu(): Promise<void> {
  await userEvent.keyboard("{Escape}");
}

beforeEach(resetTheme);

describe("units menu", () => {
  it("sits between Reset view and Theme and marks Inches with no saved choice", async () => {
    await render(<App />);

    const toolbar = page.getByRole("toolbar");
    const rect = (name: string) =>
      toolbar.getByRole("button", { name, exact: true }).element().getBoundingClientRect();
    expect(rect("Reset view").right).toBeLessThan(rect("Units").left);
    expect(rect("Units").right).toBeLessThan(rect("Theme").left);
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
