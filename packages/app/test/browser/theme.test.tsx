import { beforeEach, describe, expect, it } from "vitest";
import { THEME_STORAGE_KEY } from "../../src/theme/theme-choice.ts";
import {
  chooseTheme,
  emulateOs,
  htmlIsDark,
  openThemeItem,
  renderApp,
  resetTheme,
} from "./theme-helpers.tsx";

beforeEach(resetTheme);

describe("theme choice", () => {
  it("[theme.choice#default-system] with no saved choice and a dark OS, applies dark and marks System", async () => {
    await emulateOs("dark");
    await renderApp();

    await expect.poll(htmlIsDark).toBe(true);
    await expect.element(await openThemeItem("system")).toHaveAttribute("aria-checked", "true");
  });

  it("[theme.choice#light] choosing Light on a dark OS applies light and marks Light", async () => {
    await emulateOs("dark");
    await renderApp();
    await expect.poll(htmlIsDark).toBe(true);

    await chooseTheme("light");

    await expect.poll(htmlIsDark).toBe(false);
    await expect.element(await openThemeItem("light")).toHaveAttribute("aria-checked", "true");
  });

  it("[theme.choice#system-live] with System, follows the OS turning dark without reloading", async () => {
    await renderApp();
    await expect.poll(htmlIsDark).toBe(false);

    await emulateOs("dark");

    await expect.poll(htmlIsDark).toBe(true);
  });

  it("[theme.choice#fixed-ignores-os] with Light, stays light when the OS turns dark", async () => {
    await renderApp();
    await chooseTheme("light");

    await emulateOs("dark");
    await expect.poll(() => matchMedia("(prefers-color-scheme: dark)").matches).toBe(true);
    // Let any change listener run before checking that nothing changed.
    await new Promise((resolve) => setTimeout(resolve, 50));

    expect(htmlIsDark()).toBe(false);
  });
});

describe("saved theme", () => {
  it('[theme.persist#garbage] a saved "purple" on a light OS applies light and marks System', async () => {
    localStorage.setItem(THEME_STORAGE_KEY, '"purple"');
    await renderApp();

    expect(htmlIsDark()).toBe(false);
    await expect.element(await openThemeItem("system")).toHaveAttribute("aria-checked", "true");
  });

  it("[theme.persist#not-json] a saved dark without quotes on a light OS applies light and marks System", async () => {
    localStorage.setItem(THEME_STORAGE_KEY, "dark");
    await renderApp();

    expect(htmlIsDark()).toBe(false);
    await expect.element(await openThemeItem("system")).toHaveAttribute("aria-checked", "true");
  });

  it("[theme.storage#format] saves each choice as its JSON string", async () => {
    await renderApp();

    await chooseTheme("light");
    expect(localStorage.getItem("wargaming.theme")).toBe('"light"');
    await chooseTheme("dark");
    expect(localStorage.getItem("wargaming.theme")).toBe('"dark"');
    await chooseTheme("system");
    expect(localStorage.getItem("wargaming.theme")).toBe('"system"');
  });
});
