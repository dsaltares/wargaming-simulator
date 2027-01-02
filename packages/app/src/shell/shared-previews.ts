import type { Preview } from "@wargaming/core/shared/preview.ts";
import { createStore, type StoreApi } from "zustand/vanilla";
import { NO_PREVIEWS, type OthersPreviews, withPreview } from "#/logic/others-previews.ts";
import type { ReadableStore } from "#/renderer/view-store.ts";

export type PreviewsStore = StoreApi<OthersPreviews>;

export function newPreviewsStore(): PreviewsStore {
  return createStore<OthersPreviews>(() => NO_PREVIEWS);
}

// req: live.end
/** The others' previews of a solo table: always none. */
export function noPreviews(): ReadableStore<OthersPreviews> {
  const { setState: _, ...read } = newPreviewsStore();
  return read;
}

// req: live.drag
// req: live.end
export function receivePreview(
  previews: PreviewsStore,
  shared: { from: string; by: string; preview: Preview | null },
): void {
  previews.setState(withPreview(previews.getState(), shared), true);
}

// req: live.end
/** Forgets every preview: the connection ended, the whole game came again, or the game has a result. */
export function dropPreviews(previews: PreviewsStore): void {
  previews.setState(NO_PREVIEWS, true);
}
