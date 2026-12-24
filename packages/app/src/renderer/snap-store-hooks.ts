import { useStore } from "zustand/react";
import type { SnapStore } from "./snap-store.ts";

// req: snap.toggle
export function useSnap(snap: SnapStore): boolean {
  return useStore(snap);
}
