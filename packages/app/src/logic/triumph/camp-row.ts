import type { TablePasteArgs } from "@wargaming/core/commands/table-paste.ts";
import { DEFAULT_SKIRMISH_MM } from "#/logic/unit-form.ts";
import type { CampSpec } from "./camp-form.ts";
import { CAMPS } from "./camps.ts";
import { placeholderId } from "./troop-row.ts";

// req: camp.add, camp.add-place
/** The `table.paste` args of the camp before `pastePlan`: one skirmish unit at (0, 0) facing 0. */
export function campRow({ camp, width, depth }: CampSpec): TablePasteArgs {
  const standId = placeholderId("stand", 0);
  return {
    units: [
      {
        unit: {
          id: placeholderId("unit", 0),
          name: CAMPS[camp].name,
          formation: { type: "skirmish", ...DEFAULT_SKIRMISH_MM },
          standIds: [standId],
        },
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
