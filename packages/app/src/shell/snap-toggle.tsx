import { Magnet } from "lucide-react";
import type { SnapStore } from "#/renderer/snap-store.ts";
import { useSnap } from "#/renderer/snap-store-hooks.ts";
import { ToolbarButton } from "./toolbar-button.tsx";

// req: snap.toggle
/** The toolbar's "Snap" button: pressed while snapping is on; clicking it applies no command. */
export function SnapToggle({ snap }: { snap: SnapStore }) {
  const on = useSnap(snap);
  return (
    <ToolbarButton label="Snap" icon={Magnet} aria-pressed={on} onClick={() => snap.setSnap(!on)} />
  );
}
