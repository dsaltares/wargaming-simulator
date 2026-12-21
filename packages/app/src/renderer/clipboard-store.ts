import type { TablePasteArgs } from "@wargaming/core/commands/table-paste.ts";
import { encodeClipboard, readClipboard } from "#/logic/clipboard.ts";

export const CLIPBOARD_KEY = "wargaming.clipboard";

/** The part of `localStorage` the clipboard uses; browser tests pass a fake. */
export type ClipboardStorage = Pick<Storage, "getItem" | "setItem">;

/** The copies "Paste" adds, kept in the browser's storage so they outlive the page. */
export type ClipboardStore = {
  /** What was copied last, or null with an empty clipboard. */
  get(): TablePasteArgs | null;
  /** Replaces the clipboard with `paste` and stores it. */
  set(paste: TablePasteArgs): void;
  /** Called when the clipboard changes; returns the unsubscribe function. */
  subscribe(listener: () => void): () => void;
};

/** Storage that lives as long as the page, for an `App` given none. */
export function memoryStorage(): ClipboardStorage {
  const items = new Map<string, string>();
  return {
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => {
      items.set(key, value);
    },
  };
}

// req: clip.storage
export function createClipboardStore(storage: ClipboardStorage): ClipboardStore {
  let clipboard = readClipboard(storage.getItem(CLIPBOARD_KEY));
  const listeners = new Set<() => void>();
  return {
    get: () => clipboard,
    set(paste) {
      storage.setItem(CLIPBOARD_KEY, encodeClipboard(paste));
      clipboard = paste;
      for (const listener of [...listeners]) {
        listener();
      }
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
