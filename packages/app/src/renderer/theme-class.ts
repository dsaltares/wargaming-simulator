import type { Theme } from "../logic/theme.ts";

// req: theme.scene, measure.ruler
/** The theme the page shows: the `dark` class on <html>, which the theme provider keeps. */
export function htmlTheme(): Theme {
  return document.documentElement.classList.contains("dark") ? "dark" : "light";
}

/** Calls `onChange` when the class on <html> changes; returns the unsubscribe function. */
export function subscribeToHtmlTheme(onChange: () => void): () => void {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
  return () => observer.disconnect();
}
