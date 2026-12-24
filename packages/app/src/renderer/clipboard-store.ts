import { type ClipboardContents, encodeClipboard, readClipboard } from "#/logic/clipboard.ts";
import { createViewStore, type ReadableStore } from "./view-store.ts";

export const CLIPBOARD_KEY = "wargaming.clipboard";

/** The part of `localStorage` the clipboard uses; browser tests pass a fake. */
export type ClipboardStorage = Pick<Storage, "getItem" | "setItem">;

/** Where another tab's writes to the storage are announced: the page's `window`. */
export type StorageEvents = Pick<Window, "addEventListener" | "removeEventListener">;

/** What was copied last, and in which pack, or null with an empty clipboard. */
export type ClipboardView = { contents: ClipboardContents | null };

/** The copies "Paste" adds, kept in the browser's storage so they outlive the page. */
export type ClipboardStore = ReadableStore<ClipboardView> & {
  /** Replaces the clipboard with `contents` and stores it; false, changing nothing, when storing fails. */
  set(contents: ClipboardContents): boolean;
  /** Follows other tabs' copies, announced on `events`; returns the unfollow function. */
  follow(events: StorageEvents): () => void;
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
export function createClipboardStore(storage: ClipboardStorage): ClipboardStore {
  const stored = (): ClipboardView => ({
    contents: readClipboard(storage.getItem(CLIPBOARD_KEY)),
  });
  const { read, set } = createViewStore(stored());
  return {
    ...read,
    set(contents) {
      if (!tryStore(storage, contents)) {
        return false;
      }
      set({ contents });
      return true;
    },
    follow(events) {
      const onStorage = (event: Event) => {
        const { key } = event as StorageEvent;
        if (key === CLIPBOARD_KEY || key === null) {
          set(stored());
        }
      };
      set(stored());
      events.addEventListener("storage", onStorage);
      return () => events.removeEventListener("storage", onStorage);
    },
  };
}
