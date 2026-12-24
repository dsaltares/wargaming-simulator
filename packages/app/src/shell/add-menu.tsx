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
import type { PlayerChoice } from "#/logic/player-field.ts";
import type { TroopOrCamp } from "#/logic/triumph/troop-form.ts";
import type { UnitSpec } from "#/logic/unit-form.ts";
import type { Units, UnitsChoice } from "#/logic/units.ts";
import { type AddUnitStore, useAddUnitOpening } from "#/renderer/add-unit-store.ts";
import type { NewTerrain } from "./add-terrain.ts";
import { AddUnitDialog } from "./add-unit-dialog.tsx";
import { TerrainGalleryDialog } from "./terrain-gallery-dialog.tsx";
import { ToolbarButton } from "./toolbar-button.tsx";

export type AddMenuProps = {
  /** The name the "Add unit" dialog offers when it opens. */
  defaultUnitName: () => string;
  /** The players the "Add unit" dialog offers and the one it starts at when it opens. */
  playerChoice: () => PlayerChoice;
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
  /** Whether the "Deployment" card shows, so new units don't go at the centre of the view. */
  deploying: boolean;
  /** Whether "Add unit" is open, which the "Deployment" card also opens. */
  addUnit: AddUnitStore;
};

// req: shell.toolbar-menus, shell.toolbar-names, unit.add-dialog, gallery.open
/** The "Add" toolbar menu: "Add unit" and "Add terrain", and the dialogs they open. */
export function AddMenu(props: AddMenuProps) {
  const { defaultUnitName, onAddUnit, enterTerrainMode, onAddTerrain, onDrawTerrain } = props;
  const { onAddTroops, playerChoice, units, unitsChoice, pack, deploying, addUnit } = props;
  const [galleryOpen, setGalleryOpen] = useState(false);
  const opening = useAddUnitOpening(addUnit);
  return (
    <>
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger asChild>
          <ToolbarButton label="Add" icon={Plus} />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start">
          <DropdownMenuItem onSelect={() => addUnit.open("unit")}>Add unit</DropdownMenuItem>
          <DropdownMenuItem
            onSelect={() => {
              enterTerrainMode();
              setGalleryOpen(true);
            }}
          >
            Add terrain
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <AddUnitDialog
        opening={opening}
        onClose={addUnit.close}
        defaultName={defaultUnitName}
        playerChoice={playerChoice}
        units={unitsChoice}
        pack={pack}
        deploying={deploying}
        onAdd={onAddUnit}
        onAddTroops={onAddTroops}
      />
      <TerrainGalleryDialog
        open={galleryOpen}
        onOpenChange={setGalleryOpen}
        units={units}
        kinds={pack.terrain}
        gameId={pack.id}
        onAdd={onAddTerrain}
        onDraw={onDrawTerrain}
      />
    </>
  );
}
