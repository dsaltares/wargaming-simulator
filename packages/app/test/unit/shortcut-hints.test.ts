import { describe, expect, it } from "vitest";
import { type ShortcutAction, shortcutHint } from "#/logic/shortcut-hints.ts";

const ACTIONS: readonly ShortcutAction[] = [
  "undo",
  "redo",
  "ruler",
  "range",
  "terrain",
  "reset-view",
  "save",
  "load",
  "select-all",
  "deselect-all",
];

describe("shortcutHint", () => {
  it("[shell.toolbar-icons#tooltip] writes Ctrl shortcuts off macOS", () => {
    expect(ACTIONS.map((action) => shortcutHint(action, false))).toEqual([
      "Ctrl+Z",
      "Ctrl+Shift+Z",
      "M",
      "R",
      "T",
      "Home",
      "Ctrl+S",
      "Ctrl+O",
      "Ctrl+A",
      "Esc",
    ]);
  });

  it("[shell.toolbar-icons#mac] writes ⌘ and ⇧ shortcuts on macOS", () => {
    expect(ACTIONS.map((action) => shortcutHint(action, true))).toEqual([
      "⌘Z",
      "⇧⌘Z",
      "M",
      "R",
      "T",
      "Home",
      "⌘S",
      "⌘O",
      "⌘A",
      "Esc",
    ]);
  });
});
