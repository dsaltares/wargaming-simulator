/** A control whose tooltip or menu item shows its keyboard shortcut. */
export type ShortcutAction =
  | "undo"
  | "redo"
  | "ruler"
  | "range"
  | "terrain"
  | "reset-view"
  | "save"
  | "load"
  | "select-all"
  | "deselect-all"
  | "remove-casualty"
  | "cut"
  | "copy"
  | "paste";

const HINTS: Record<ShortcutAction, { other: string; mac: string }> = {
  undo: { other: "Ctrl+Z", mac: "⌘Z" },
  redo: { other: "Ctrl+Shift+Z", mac: "⇧⌘Z" },
  ruler: { other: "M", mac: "M" },
  range: { other: "R", mac: "R" },
  terrain: { other: "T", mac: "T" },
  "reset-view": { other: "Home", mac: "Home" },
  save: { other: "Ctrl+S", mac: "⌘S" },
  load: { other: "Ctrl+O", mac: "⌘O" },
  "select-all": { other: "Ctrl+A", mac: "⌘A" },
  "deselect-all": { other: "Esc", mac: "Esc" },
  "remove-casualty": { other: "X", mac: "X" },
  cut: { other: "Ctrl+X", mac: "⌘X" },
  copy: { other: "Ctrl+C", mac: "⌘C" },
  paste: { other: "Ctrl+V", mac: "⌘V" },
};

// req: shell.toolbar-icons, file.menu, select.menu, unit.casualty, clip.menu
/** The shortcut an action's tooltip or menu item shows, as macOS or other platforms write it. */
export function shortcutHint(action: ShortcutAction, { mac }: { mac: boolean }): string {
  const hint = HINTS[action];
  return mac ? hint.mac : hint.other;
}
