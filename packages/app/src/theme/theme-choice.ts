import { storedChoice } from "#/logic/browser-storage.ts";
import { ThemeChoiceSchema } from "#/logic/theme.ts";

// req: theme.storage
export const THEME_STORAGE_KEY = "wargaming.theme";

// req: theme.persist, theme.storage
export const { load: loadThemeChoice, save: saveThemeChoice } = storedChoice(
  THEME_STORAGE_KEY,
  ThemeChoiceSchema,
  "system",
);
