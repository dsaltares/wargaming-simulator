import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useLayoutEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";
import { resolveTheme, type Theme, type ThemeChoice } from "#/logic/theme.ts";
import { getLocalStorage } from "#/renderer/local-storage.ts";
import { loadThemeChoice, saveThemeChoice } from "./theme-choice.ts";

const DARK_QUERY = "(prefers-color-scheme: dark)";

type ThemeContextValue = {
  choice: ThemeChoice;
  theme: Theme;
  setChoice: (choice: ThemeChoice) => void;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

function subscribeToOsTheme(onChange: () => void): () => void {
  const query = window.matchMedia(DARK_QUERY);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

function osPrefersDark(): boolean {
  return window.matchMedia(DARK_QUERY).matches;
}

// req: theme.choice
// req: theme.persist
/**
 * Keeps the `dark` class on <html>, the saved choice and the operating system's preference in
 * step. The inline script in index.html sets the class before first paint; this takes over once
 * the app runs.
 */
export function ThemeProvider({ children }: { children: ReactNode }) {
  const [choice, setChoiceState] = useState<ThemeChoice>(() => loadThemeChoice(getLocalStorage));
  const prefersDark = useSyncExternalStore(subscribeToOsTheme, osPrefersDark);
  const theme = resolveTheme(choice, { osPrefersDark: prefersDark });

  useLayoutEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
  }, [theme]);

  const setChoice = useCallback((next: ThemeChoice) => {
    saveThemeChoice(getLocalStorage, next);
    setChoiceState(next);
  }, []);

  const value = useMemo(() => ({ choice, theme, setChoice }), [choice, theme, setChoice]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const value = useContext(ThemeContext);
  if (value === null) {
    throw new Error("useTheme must be used inside a ThemeProvider");
  }
  return value;
}
