import type { TablePoint } from "#/logic/camera-input.ts";
import { type GameShortcut, gameShortcut } from "#/logic/game-keys.ts";
import type { AppliedStore } from "./applied-store.ts";
import { keyBelongsElsewhere } from "./key-owners.ts";

/** What Ctrl+S, O, A, X, C and V do; a shortcut with no action is left to the browser. */
export type ShellShortcuts = {
  onSave?: () => void;
  onLoad?: () => void;
  onSelectAll?: () => void;
  onCut?: () => void;
  onCopy?: () => void;
  /** Pastes about the table point under the pointer, or null when the pointer is off the view. */
  onPaste?: (at: TablePoint | null) => void;
};

export type GameKeysOptions = {
  /** Undo and redo do nothing while the game can't be changed. */
  store: AppliedStore;
  /** Whether the keys use Cmd (macOS) rather than Ctrl. */
  mac: boolean;
  /** Whether a drag or turn is in progress: keys then belong to it. */
  busy: () => boolean;
  /** Whether measure mode is on: undo and redo then do nothing. */
  measureOn: () => boolean;
  /** The current save, load, select-all and clipboard actions. */
  actions: () => ShellShortcuts;
  /** The table point under the pointer, or null when the pointer is off the view. */
  pointerAt: () => TablePoint | null;
};

/** The platform the browser reports, which picks Ctrl or Cmd for the shortcuts. */
export function browserPlatform(): string {
  const { userAgentData } = navigator as Navigator & { userAgentData?: { platform: string } };
  return userAgentData?.platform ?? navigator.platform;
}

// req: clip.keys
/** Whether text on the page is selected: Ctrl+X and Ctrl+C then copy it as the browser does. */
function textSelected(): boolean {
  const selected = document.getSelection();
  return selected !== null && selected.rangeCount > 0 && !selected.isCollapsed;
}

// req: clip.keys, clip.place
function clipboardAction(
  shortcut: "cut" | "copy" | "paste",
  { actions, pointerAt }: GameKeysOptions,
): (() => void) | null {
  if (shortcut === "paste") {
    const { onPaste } = actions();
    return onPaste === undefined ? null : () => onPaste(pointerAt());
  }
  if (textSelected()) {
    return null;
  }
  return (shortcut === "cut" ? actions().onCut : actions().onCopy) ?? null;
}

// req: history.keys, online.disconnected
function shortcutAction(shortcut: GameShortcut, options: GameKeysOptions): (() => void) | null {
  const { store, measureOn, actions } = options;
  switch (shortcut) {
    case "undo":
      return () => !measureOn() && store.canChange() && store.undo();
    case "redo":
      return () => !measureOn() && store.canChange() && store.redo();
    case "save":
      return actions().onSave ?? null;
    case "load":
      return actions().onLoad ?? null;
    case "select-all":
      return actions().onSelectAll ?? null;
    default:
      return clipboardAction(shortcut, options);
  }
}

// req: history.keys, select.all-keys, clip.keys
/** Undo, redo, save, load, select-all, cut, copy and paste shortcuts; returns the function that removes the listener. */
export function attachGameKeys(options: GameKeysOptions): () => void {
  const onKeyDown = (event: KeyboardEvent) => {
    if (keyBelongsElsewhere(event) || options.busy()) {
      return;
    }
    const key = { key: event.key, ctrl: event.ctrlKey, meta: event.metaKey, shift: event.shiftKey };
    const shortcut = gameShortcut(key, { mac: options.mac });
    const action = shortcut === null ? null : shortcutAction(shortcut, options);
    if (action !== null) {
      event.preventDefault();
      action();
    }
  };
  window.addEventListener("keydown", onKeyDown);
  return () => window.removeEventListener("keydown", onKeyDown);
}
