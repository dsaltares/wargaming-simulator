import type { TerrainKind } from "@wargaming/core/model/terrain-kinds.ts";
import { Plus } from "lucide-react";
import { useState } from "react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "#/components/ui/dropdown-menu.tsx";
import type { Pack } from "#/logic/packs/pack.ts";
import { COAST_EDGES } from "#/logic/terrain-form.ts";
import type { TroopOrCamp } from "#/logic/triumph/troop-form.ts";
import type { UnitSpec } from "#/logic/unit-form.ts";
import type { Units, UnitsChoice } from "#/logic/units.ts";
import type { NewTerrain } from "./add-terrain.ts";
import { AddUnitDialog } from "./add-unit-dialog.tsx";
import { TerrainGalleryDialog } from "./terrain-gallery-dialog.tsx";
import { ToolbarButton } from "./toolbar-button.tsx";

export type AddMenuProps = {
  /** The name the "Add unit" dialog offers when it opens. */
  defaultUnitName: () => string;
  /** Adds the unit the "Add unit" dialog describes. */
  onAddUnit: (unit: UnitSpec) => void;
  /** Adds the troops the Triumph! "Add unit" dialog describes. */
  onAddTroops: (adds: TroopOrCamp) => void;
  /** Turns terrain mode on; "Add terrain" calls it as the gallery opens. */
  enterTerrainMode: () => void;
  /** Adds the piece the "Add terrain" gallery describes. */
  onAddTerrain: (piece: NewTerrain) => void;
  /** Starts drawing a path of the kind and width, in mm, the gallery describes. */
  onDrawTerrain: (kind: TerrainKind, width: number) => void;
  /** The units sizes are typed in. */
  units: Units;
  /** The player's stored units, which Chain and Spread are typed in. */
  unitsChoice: UnitsChoice;
  /** The game's pack, which shapes the "Add unit" dialog and the "Add terrain" gallery. */
  pack: Pack;
};

type OpenDialog = "unit" | "terrain";

// req: shell.toolbar-menus, shell.toolbar-names, unit.add-dialog, gallery.open
/** The "Add" toolbar menu: "Add unit" and "Add terrain"; it owns the dialogs they open. */
export function AddMenu(props: AddMenuProps) {
  const { defaultUnitName, onAddUnit, enterTerrainMode, onAddTerrain, onDrawTerrain } = props;
  const { onAddTroops, units, unitsChoice, pack } = props;
  const [dialog, setDialog] = useState<OpenDialog | null>(null);
  const onOpenChange = (open: boolean) => open || setDialog(null);
  return (
    <>
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger asChild>
          <ToolbarButton label="Add" icon={Plus} />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start">
          <DropdownMenuItem onSelect={() => setDialog("unit")}>Add unit</DropdownMenuItem>
          <DropdownMenuItem
            onSelect={() => {
              enterTerrainMode();
              setDialog("terrain");
            }}
          >
            Add terrain
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <AddUnitDialog
        open={dialog === "unit"}
        onOpenChange={onOpenChange}
        defaultName={defaultUnitName}
        units={unitsChoice}
        pack={pack}
        onAdd={onAddUnit}
        onAddTroops={onAddTroops}
      />
      <TerrainGalleryDialog
        open={dialog === "terrain"}
        onOpenChange={onOpenChange}
        units={units}
        kinds={pack.terrain}
        coastEdges={COAST_EDGES}
        onAdd={onAddTerrain}
        onDraw={onDrawTerrain}
      />
    </>
  );
}
