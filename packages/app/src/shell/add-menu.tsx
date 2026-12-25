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
  /** What the "Add unit" dialog offers and does. */
  unit: {
    /** Whether the dialog is open, which the "Deployment" card also opens. */
    opener: AddUnitStore;
    /** The name offered when it opens. */
    defaultName: () => string;
    /** The players offered and the one it starts at when it opens. */
    playerChoice: () => PlayerChoice;
    onAdd: (unit: UnitSpec) => void;
    /** Adds the troops the Triumph! dialog describes. */
    onAddTroops: (adds: TroopOrCamp) => void;
  };
  /** What the "Add terrain" gallery does. */
  terrain: {
    /** Turns terrain mode on, as the gallery opens. */
    enter: () => void;
    onAdd: (piece: NewTerrain) => void;
    /** Starts drawing a path of the kind and width, in mm. */
    onDraw: (kind: TerrainKind, width: number) => void;
  };
  /** The units sizes are typed in. */
  units: Units;
  /** The player's stored units, which Chain and Spread are typed in. */
  unitsChoice: UnitsChoice;
  /** The game's pack, which shapes the dialog and the gallery. */
  pack: Pack;
  /** Whether the "Deployment" card shows, so new units don't go at the centre of the view. */
  deploying: boolean;
};

// req: shell.toolbar-menus, shell.toolbar-names, unit.add-dialog, gallery.open
/** The "Add" toolbar menu: "Add unit" and "Add terrain", and the dialogs they open. */
export function AddMenu(props: AddMenuProps) {
  const { unit, terrain, units, unitsChoice, pack, deploying } = props;
  const [galleryOpen, setGalleryOpen] = useState(false);
  const opening = useAddUnitOpening(unit.opener);
  return (
    <>
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger asChild>
          <ToolbarButton label="Add" icon={Plus} />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start">
          <DropdownMenuItem onSelect={() => unit.opener.open("unit")}>Add unit</DropdownMenuItem>
          <DropdownMenuItem
            onSelect={() => {
              terrain.enter();
              setGalleryOpen(true);
            }}
          >
            Add terrain
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <AddUnitDialog
        opening={opening}
        onClose={unit.opener.close}
        defaultName={unit.defaultName}
        playerChoice={unit.playerChoice}
        units={unitsChoice}
        pack={pack}
        deploying={deploying}
        onAdd={unit.onAdd}
        onAddTroops={unit.onAddTroops}
      />
      <TerrainGalleryDialog
        open={galleryOpen}
        onOpenChange={setGalleryOpen}
        units={units}
        kinds={pack.terrain}
        gameId={pack.id}
        onAdd={terrain.onAdd}
        onDraw={terrain.onDraw}
      />
    </>
  );
}
