import { type ClipboardContents, encodeClipboard, readClipboard } from "#/logic/clipboard.ts";

export const CLIPBOARD_KEY = "wargaming.clipboard";

/** The part of `localStorage` the clipboard uses; browser tests pass a fake. */
export type ClipboardStorage = Pick<Storage, "getItem" | "setItem">;

/** Where another tab's writes to the storage are announced: the page's `window`. */
export type StorageEvents = Pick<Window, "addEventListener" | "removeEventListener">;

/** The copies "Paste" adds, kept in the browser's storage so they outlive the page. */
export type ClipboardStore = {
  /** What was copied last, and in which pack, or null with an empty clipboard. */
  get(): ClipboardContents | null;
  /** Replaces the clipboard with `contents` and stores it; false, changing nothing, when storing fails. */
  set(contents: ClipboardContents): boolean;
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

function tryStore(storage: ClipboardStorage, contents: ClipboardContents): boolean {
  try {
    storage.setItem(CLIPBOARD_KEY, encodeClipboard(contents));
    return true;
  } catch {
    return false;
  }
}

// req: clip.storage, clip.storage-full, pack.clipboard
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
    set(contents) {
      if (!tryStore(storage, contents)) {
        return false;
      }
      clipboard = contents;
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
