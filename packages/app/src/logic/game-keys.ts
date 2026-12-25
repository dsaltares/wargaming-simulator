export type GameShortcut =
  "undo" | "redo" | "save" | "load" | "select-all" | "cut" | "copy" | "paste";

export type GameKey = { key: string; ctrl: boolean; meta: boolean; shift: boolean };

const SHORTCUTS: ReadonlyMap<string, GameShortcut> = new Map([
  ["z", "undo"],
  ["shift+z", "redo"],
  ["s", "save"],
  ["o", "load"],
  ["a", "select-all"],
  ["x", "cut"],
  ["c", "copy"],
  ["v", "paste"],
]);

// req: history.keys, select.all-keys, clip.keys
/** The game shortcut a key press makes: Cmd on macOS, Ctrl elsewhere, by the character typed. */
export function gameShortcut(
  { key, ctrl, meta, shift }: GameKey,
  { mac }: { mac: boolean },
): GameShortcut | null {
  const modified = mac ? meta && !ctrl : ctrl && !meta;
  if (!modified) {
    return null;
  }
  const letter = key.toLowerCase();
  if (letter === "y" && !mac && !shift) {
    return "redo";
  }
  return SHORTCUTS.get(shift ? `shift+${letter}` : letter) ?? null;
}
