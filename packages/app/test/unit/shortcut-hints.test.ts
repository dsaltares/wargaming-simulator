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
  it("[shell.toolbar-icons] writes Ctrl shortcuts off macOS", () => {
    expect(ACTIONS.map((action) => shortcutHint(action, { mac: false }))).toEqual([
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

  it("[shell.toolbar-icons] [file.menu] writes ⌘ and ⇧ shortcuts on macOS", () => {
    expect(ACTIONS.map((action) => shortcutHint(action, { mac: true }))).toEqual([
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

  it("[clip.menu#items] writes Ctrl+X, C and V off macOS and ⌘X, C and V on it", () => {
    const hints = ([false, true] as const).map((mac) =>
      (["cut", "copy", "paste"] as const).map((action) => shortcutHint(action, { mac })),
    );

    expect(hints).toEqual([
      ["Ctrl+X", "Ctrl+C", "Ctrl+V"],
      ["⌘X", "⌘C", "⌘V"],
    ]);
  });
});
