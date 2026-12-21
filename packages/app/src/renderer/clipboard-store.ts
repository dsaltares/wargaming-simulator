import type { TablePasteArgs } from "@wargaming/core/commands/table-paste.ts";
import { encodeClipboard, readClipboard } from "#/logic/clipboard.ts";

export const CLIPBOARD_KEY = "wargaming.clipboard";

/** The part of `localStorage` the clipboard uses; browser tests pass a fake. */
export type ClipboardStorage = Pick<Storage, "getItem" | "setItem">;

/** Where another tab's writes to the storage are announced: the page's `window`. */
export type StorageEvents = Pick<Window, "addEventListener" | "removeEventListener">;

/** The copies "Paste" adds, kept in the browser's storage so they outlive the page. */
export type ClipboardStore = {
  /** What was copied last, or null with an empty clipboard. */
  get(): TablePasteArgs | null;
  /** Replaces the clipboard with `paste` and stores it; false, changing nothing, when storing fails. */
  set(paste: TablePasteArgs): boolean;
  /** Called when the clipboard changes, here or in another tab; returns the unsubscribe function. */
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

function tryStore(storage: ClipboardStorage, paste: TablePasteArgs): boolean {
  try {
    storage.setItem(CLIPBOARD_KEY, encodeClipboard(paste));
    return true;
  } catch {
    return false;
  }
}

// req: clip.storage, clip.storage-full
export function createClipboardStore(
  storage: ClipboardStorage,
  events?: StorageEvents,
): ClipboardStore {
  let clipboard = readClipboard(storage.getItem(CLIPBOARD_KEY));
  const listeners = new Set<() => void>();
  const notify = () => {
    for (const listener of [...listeners]) {
      listener();
    }
  };
  const onStorage = (event: Event) => {
    const { key } = event as StorageEvent;
    if (key === CLIPBOARD_KEY || key === null) {
      clipboard = readClipboard(storage.getItem(CLIPBOARD_KEY));
      notify();
    }
  };
  return {
    get: () => clipboard,
    set(paste) {
      if (!tryStore(storage, paste)) {
        return false;
      }
      clipboard = paste;
      notify();
      return true;
    },
    subscribe(listener) {
      if (listeners.size === 0) {
        events?.addEventListener("storage", onStorage);
        clipboard = readClipboard(storage.getItem(CLIPBOARD_KEY));
      }
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
        if (listeners.size === 0) {
          events?.removeEventListener("storage", onStorage);
        }
      };
    },
  };
}
