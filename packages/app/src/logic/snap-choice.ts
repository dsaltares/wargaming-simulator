import { decodeJson, encodeJson } from "@wargaming/core/codec.ts";
import { z } from "zod";

// req: snap.storage
export const SNAP_STORAGE_KEY = "wargaming.snap";
const SnapSchema = z.boolean();

// req: snap.storage, snap.toggle
/** The saved snap choice; a missing, unreadable or unrecognised value means on. */
export function loadSnap(getStorage: () => Pick<Storage, "getItem">): boolean {
  const text = readItem(getStorage);
  if (text === null) {
    return true;
  }
  const result = decodeJson(SnapSchema, text);
  return result.ok ? result.value : true;
}

// req: snap.storage
export function saveSnap(getStorage: () => Pick<Storage, "setItem">, snap: boolean): void {
  try {
    getStorage().setItem(SNAP_STORAGE_KEY, encodeJson(SnapSchema, snap));
  } catch {
    // Storage can be full or disabled; the choice still applies for this visit.
  }
}

function readItem(getStorage: () => Pick<Storage, "getItem">): string | null {
  try {
    return getStorage().getItem(SNAP_STORAGE_KEY);
  } catch {
    return null;
  }
}
