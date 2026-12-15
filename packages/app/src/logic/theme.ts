import type { ThemeChoice } from "../theme/theme-choice.ts";

export type Theme = "light" | "dark";

// req: theme.choice
/** The theme to apply: a fixed choice wins; System follows the operating system. */
export function resolveTheme(choice: ThemeChoice, osPrefersDark: boolean): Theme {
  if (choice === "system") {
    return osPrefersDark ? "dark" : "light";
  }
  return choice;
}
