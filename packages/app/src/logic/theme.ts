import { z } from "zod";

// req: theme.storage
export const ThemeChoiceSchema = z.enum(["light", "dark", "system"]);
export type ThemeChoice = z.infer<typeof ThemeChoiceSchema>;

export type Theme = "light" | "dark";

// req: theme.choice
/** The theme to apply: a fixed choice wins; System follows the operating system. */
export function resolveTheme(
  choice: ThemeChoice,
  { osPrefersDark }: { osPrefersDark: boolean },
): Theme {
  if (choice === "system") {
    return osPrefersDark ? "dark" : "light";
  }
  return choice;
}
