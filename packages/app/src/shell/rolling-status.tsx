import { useEffect, useState } from "react";
import { useStore } from "zustand/react";
import type { AppStores } from "./app-stores.ts";
import { createRollingStore, ROLLING_MESSAGE, type RollingStore } from "./rolling-store.ts";

// req: online.roll-wait
/** At a shared table, when "Rolling…" shows, for as long as the component using it is mounted. */
export function useRollingStore({
  store,
  online,
}: Pick<AppStores, "store" | "online">): RollingStore | undefined {
  const [rolling] = useState(() => (online ? createRollingStore() : undefined));
  useEffect(() => rolling?.follow(store), [rolling, store]);
  return rolling;
}

// req: online.roll-wait
export function useRollingShown(rolling: RollingStore): boolean {
  return useStore(rolling, ({ shown }) => shown);
}

// req: online.roll-wait
/** "Rolling…" while one's own roll is slow to arrive; its line keeps its height, so nothing under the pointer moves. */
export function RollingStatus({ rolling }: { rolling: RollingStore }) {
  const shown = useRollingShown(rolling);
  return (
    <p role="status" className="min-h-5 text-muted-foreground text-sm">
      {shown ? ROLLING_MESSAGE : ""}
    </p>
  );
}
