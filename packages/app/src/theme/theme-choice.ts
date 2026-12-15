import { decodeJson, encodeJson } from "@wargaming/core/codec.ts";
import { z } from "zod";

// req: theme.storage
export const THEME_STORAGE_KEY = "wargaming.theme";
export const ThemeChoiceSchema = z.enum(["light", "dark", "system"]);
export type ThemeChoice = z.infer<typeof ThemeChoiceSchema>;

// req: theme.persist
/**
 * The saved choice; a missing, unreadable or invalid value means "system". Storage comes through
 * a getter because the `localStorage` getter itself throws when site data is blocked.
 */
export function loadThemeChoice(getStorage: () => Pick<Storage, "getItem">): ThemeChoice {
  const text = readItem(getStorage);
  if (text === null) {
    return "system";
  }
  const result = decodeJson(ThemeChoiceSchema, text);
  return result.ok ? result.value : "system";
}

// req: theme.storage
export function saveThemeChoice(
  getStorage: () => Pick<Storage, "setItem">,
  choice: ThemeChoice,
): void {
  try {
    getStorage().setItem(THEME_STORAGE_KEY, encodeJson(ThemeChoiceSchema, choice));
  } catch {
    // Storage can be full or disabled; the choice still applies for this visit.
  }
}

function readItem(getStorage: () => Pick<Storage, "getItem">): string | null {
  try {
    return getStorage().getItem(THEME_STORAGE_KEY);
  } catch {
    return null;
  }
}
