import type { TablePasteArgs } from "@wargaming/core/commands/table-paste.ts";
import { withPlayer } from "@wargaming/core/model/players.ts";
import { DEFAULT_SKIRMISH_MM } from "#/logic/formation-form.ts";
import { CAMPS } from "./camps.ts";
import type { PlayerCampSpec } from "./troop-form.ts";
import { placeholderId } from "./troop-row.ts";

// req: camp.add, camp.add-place, player.add-field
/** The `table.paste` args of the camp before `pastePlan`: one skirmish unit of the player at (0, 0) facing 0. */
export function campRow({ camp, width, depth, player }: PlayerCampSpec): TablePasteArgs {
  const standId = placeholderId("stand", 0);
  return {
    units: [
      {
        unit: withPlayer(
          {
            id: placeholderId("unit", 0),
            name: CAMPS[camp].name,
            formation: { type: "skirmish", ...DEFAULT_SKIRMISH_MM },
            standIds: [standId],
          },
          player,
        ),
        stands: [
          {
            id: standId,
            base: { shape: "rect", width, depth },
            position: { x: 0, y: 0 },
            facing: 0,
            camp,
          },
        ],
      },
    ],
    terrain: [],
    looseTokens: [],
  };
}
