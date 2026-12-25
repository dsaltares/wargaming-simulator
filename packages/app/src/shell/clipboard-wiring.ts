import type { PlanePoint } from "@wargaming/core/model/geometry.ts";
import { toast } from "sonner";
import type { ShellShortcuts } from "#/renderer/game-keys-edge.ts";
import { useIsDrawing } from "#/renderer/terrain-store-hooks.ts";
import type { AppStores } from "./app-stores.ts";
import {
  type ClipboardMenuProps,
  type CopyOutcome,
  copySelected,
  cutSelected,
  PASTE_NO_ROOM_MESSAGE,
  pasteClipboard,
  STORAGE_FULL_MESSAGE,
  useClipboardState,
} from "./clipboard.ts";

function toastCopyOutcome(outcome: CopyOutcome): void {
  if (outcome === "storage-full") {
    toast(STORAGE_FULL_MESSAGE);
  }
}

type ClipboardWiring = Pick<
  AppStores,
  "store" | "selection" | "terrain" | "clipboard" | "camera" | "measure"
>;

// req: clip.place-units
/** Pastes about `at`, or the camera's focus, saying so when there is no room for the units. */
function pasteAt(stores: ClipboardWiring, at: PlanePoint | null): void {
  if (pasteClipboard(stores, at ?? stores.camera.getParams().focus) === "no-room") {
    toast(PASTE_NO_ROOM_MESSAGE);
  }
}

// req: clip.menu, clip.copy, clip.cut, clip.paste, clip.storage-full
/** The "Clipboard" items: off in measure mode or while a path is drawn; "Paste" goes to the focus. */
export function useClipboardMenu(
  stores: ClipboardWiring,
  { measureOn }: { measureOn: boolean },
): ClipboardMenuProps {
  const { canCopy, canPaste } = useClipboardState(stores);
  const drawing = useIsDrawing(stores.terrain);
  const off = measureOn || drawing;
  return {
    canCopy: canCopy && !off,
    canPaste: canPaste && !off,
    onCut: () => toastCopyOutcome(cutSelected(stores)),
    onCopy: () => toastCopyOutcome(copySelected(stores)),
    onPaste: () => pasteAt(stores, null),
  };
}

// req: clip.keys, clip.place
/**
 * Ctrl+X, C and V do what the "Clipboard" items do, each left to the browser while its item is
 * disabled; Ctrl+V pastes about the point under the pointer, else the camera's focus.
 */
export function clipboardKeys(
  stores: ClipboardWiring,
  { canCopy, canPaste, onCut, onCopy }: ClipboardMenuProps,
): Pick<ShellShortcuts, "onCut" | "onCopy" | "onPaste"> {
  return {
    onCut: canCopy ? onCut : undefined,
    onCopy: canCopy ? onCopy : undefined,
    onPaste: canPaste ? (at) => pasteAt(stores, at) : undefined,
  };
}
