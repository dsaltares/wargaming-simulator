import { beforeEach, describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import { renderApp, resetTheme } from "./theme-helpers.tsx";
import { canvasElement, mountedCamera, pixelOf } from "./view-helpers.ts";

function tool(): string | null {
  return window.__wargaming?.getMeasurement()?.tool ?? null;
}

function pressedButtons(): string[] {
  return ["Ruler", "Range"].filter(
    (name) =>
      page.getByRole("button", { name, exact: true }).element().getAttribute("aria-pressed") ===
      "true",
  );
}

function blurFocus() {
  if (document.activeElement instanceof HTMLElement) {
    document.activeElement.blur();
  }
}

describe("measure mode", () => {
  beforeEach(async () => {
    await resetTheme();
    await renderApp();
    await mountedCamera();
  });

  it("[measure.mode#buttons] Ruler, Range, Range: neither, Ruler, Range, neither pressed", async () => {
    const seen = [pressedButtons()];

    for (const name of ["Ruler", "Range", "Range"]) {
      await userEvent.click(page.getByRole("button", { name, exact: true }));
      seen.push(pressedButtons());
    }

    expect(seen).toEqual([[], ["Ruler"], ["Range"], []]);
  });

  it("[measure.mode#keys] M, R, R, M: Ruler, Range, off, Ruler", async () => {
    const seen: (string | null)[] = [];

    for (const key of ["{KeyM}", "{KeyR}", "{KeyR}", "{KeyM}"]) {
      await userEvent.keyboard(key);
      seen.push(tool());
    }

    expect(seen).toEqual(["ruler", "range", null, "ruler"]);
    await expect.poll(pressedButtons).toEqual(["Ruler"]);
  });

  it("[measure.mode#azerty] the key in the physical M position, labelled `,`, turns the Ruler on", () => {
    document.body.dispatchEvent(
      new KeyboardEvent("keydown", { code: "KeyM", key: ",", bubbles: true }),
    );

    expect(tool()).toBe("ruler");
  });

  it("[measure.mode#azerty] the key labelled M on AZERTY, in the physical `;` position, does nothing", () => {
    document.body.dispatchEvent(
      new KeyboardEvent("keydown", { code: "Semicolon", key: "m", bubbles: true }),
    );

    expect(tool()).toBeNull();
  });

  it("[measure.mode#menu-open] M does nothing while the Theme menu is open", async () => {
    await userEvent.click(page.getByRole("button", { name: "Theme" }));
    await expect.element(page.getByRole("menu")).toBeVisible();

    await userEvent.keyboard("{KeyM}");

    expect(tool()).toBeNull();

    // With the menu closed, the same key turns the Ruler on: the wiring above was live.
    await userEvent.keyboard("{Escape}");
    await expect.element(page.getByRole("menu")).not.toBeInTheDocument();
    blurFocus();
    await userEvent.keyboard("{KeyM}");
    expect(tool()).toBe("ruler");
  });

  it("[measure.mode] Escape in measure mode leaves it and keeps the selection", async () => {
    const stand = window.__wargaming?.getState().stands[0];
    await userEvent.pointer({
      target: canvasElement(),
      coords: pixelOf(await mountedCamera(), stand?.position ?? { x: 0, y: 0 }),
      keys: "[MouseLeft]",
    });
    expect(window.__wargaming?.getSelection()).toEqual([stand?.id]);
    await userEvent.keyboard("{KeyM}");

    await userEvent.keyboard("{Escape}");

    expect(tool()).toBeNull();
    expect(window.__wargaming?.getSelection()).toEqual([stand?.id]);
  });
});
