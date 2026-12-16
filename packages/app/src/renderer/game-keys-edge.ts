import type { GameStore } from "@wargaming/core/game-store.ts";
import { type GameShortcut, gameShortcut } from "#/logic/game-keys.ts";
import { keyBelongsElsewhere } from "./key-owners.ts";

/** What Ctrl+S and Ctrl+O do; a shortcut with no action is left to the browser. */
export type FileShortcuts = { onSave?: () => void; onLoad?: () => void };

export type GameKeysOptions = {
  store: GameStore;
  /** Whether the keys use Cmd (macOS) rather than Ctrl. */
  mac: boolean;
  /** Whether a drag or turn is in progress: keys then belong to it. */
  busy: () => boolean;
  /** Whether measure mode is on: undo and redo then do nothing. */
  measureOn: () => boolean;
  /** The current save and load actions. */
  files: () => FileShortcuts;
};

/** The platform the browser reports, which picks Ctrl or Cmd for the shortcuts. */
export function browserPlatform(): string {
  const { userAgentData } = navigator as Navigator & { userAgentData?: { platform: string } };
  return userAgentData?.platform ?? navigator.platform;
}

function shortcutAction(shortcut: GameShortcut, options: GameKeysOptions): (() => void) | null {
  const { store, measureOn, files } = options;
  switch (shortcut) {
    case "undo":
      return () => !measureOn() && store.undo();
    case "redo":
      return () => !measureOn() && store.redo();
    case "save":
      return files().onSave ?? null;
    case "load":
      return files().onLoad ?? null;
  }
}

// req: history.keys
/** Undo, redo, save and load shortcuts; returns the function that removes the listener. */
export function attachGameKeys(options: GameKeysOptions): () => void {
  const onKeyDown = (event: KeyboardEvent) => {
    if (keyBelongsElsewhere(event) || options.busy()) {
      return;
    }
    const key = { key: event.key, ctrl: event.ctrlKey, meta: event.metaKey, shift: event.shiftKey };
    const shortcut = gameShortcut(key, options.mac);
    const action = shortcut === null ? null : shortcutAction(shortcut, options);
    if (action !== null) {
      event.preventDefault();
      action();
    }
  };
  window.addEventListener("keydown", onKeyDown);
  return () => window.removeEventListener("keydown", onKeyDown);
}
