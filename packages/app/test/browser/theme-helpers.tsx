import { commands, page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { App } from "../../src/shell/app.tsx";
import type { ThemeChoice } from "../../src/theme/theme-choice.ts";

declare module "vitest/browser" {
  interface BrowserCommands {
    emulateColorScheme: (colorScheme: "light" | "dark") => Promise<void>;
  }
}

const LABELS: Record<ThemeChoice, string> = { light: "Light", dark: "Dark", system: "System" };

/** A fresh page: no saved choice, no theme class, the OS preferring light. */
export async function resetTheme(): Promise<void> {
  localStorage.clear();
  document.documentElement.classList.remove("dark");
  await commands.emulateColorScheme("light");
}

export function emulateOs(colorScheme: "light" | "dark"): Promise<void> {
  return commands.emulateColorScheme(colorScheme);
}

export async function renderApp(): Promise<void> {
  await render(<App />);
}

export function htmlIsDark(): boolean {
  return document.documentElement.classList.contains("dark");
}

/** The Theme menu's item for a choice; opens the menu first. */
export async function openThemeItem(choice: ThemeChoice) {
  await userEvent.click(page.getByRole("button", { name: "Theme" }));
  return page.getByRole("menuitemradio", { name: LABELS[choice] });
}

export async function chooseTheme(choice: ThemeChoice): Promise<void> {
  await userEvent.click(await openThemeItem(choice));
}
