import type { GameStore } from "@wargaming/core/game-store.ts";
import type { EntityId } from "@wargaming/core/model/ids.ts";
import type { LooseKind } from "@wargaming/core/model/loose-tokens.ts";
import { nanoid } from "nanoid";
import { addLooseArgs } from "#/logic/loose-panel.ts";
import type { CameraStore } from "#/renderer/camera-store.ts";
import type { SelectionStore } from "#/renderer/selection-store.ts";

export type AddLooseStores = {
  store: GameStore;
  camera: Pick<CameraStore, "getParams">;
  selection: Pick<SelectionStore, "dispatch">;
};

// req: loose.panel-add
/** Adds a token of `kind` at the focus with a new ID and makes it the only one selected. */
export function addLooseAtFocus(
  { store, camera, selection }: AddLooseStores,
  kind: LooseKind,
  newId: () => EntityId = nanoid,
): void {
  const game = store.getState();
  const args = addLooseArgs(kind, camera.getParams().focus, game.table, newId(), game);
  const result = store.dispatch({ type: "loose.add", args });
  if (result.ok) {
    selection.dispatch({ type: "addedLoose", looseId: args.token.id });
  }
}
