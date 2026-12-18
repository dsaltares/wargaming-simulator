import { useSyncExternalStore } from "react";
import type { SnapStore } from "./snap-store.ts";

// req: snap.toggle
export function useSnap(snap: SnapStore): boolean {
  return useSyncExternalStore(snap.subscribe, snap.getSnap);
}
