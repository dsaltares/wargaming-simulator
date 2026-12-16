import type { Stand } from "@wargaming/core/model/game-state.ts";
import type { Formation, Unit } from "@wargaming/core/model/unit.ts";
import { useState } from "react";
import { Button } from "#/components/ui/button.tsx";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "#/components/ui/dropdown-menu.tsx";
import type { Units } from "#/logic/units.ts";
import { FormationDialog, type UnitToEdit } from "./formation-dialog.tsx";
import { RenameUnitDialog } from "./rename-unit-dialog.tsx";

export type EditUnitMenuProps = {
  /** The one selected unit outside measure mode; the menu is disabled without one. */
  unit: Unit | null;
  /** The unit's stands, in its order, read when "Formation…" opens. */
  standsOf: (unit: Unit) => readonly Stand[];
  /** The units Chain and Spread are typed in. */
  units: Units;
  onRename: (unit: Unit, name: string) => void;
  /** Called with the new formation, and `stagger` when it lays the stands out in skirmish. */
  onFormation: (unit: Unit, formation: Formation, stagger?: number) => void;
  onUngroup: (unit: Unit) => void;
};

type OpenDialog = { kind: "rename"; unit: Unit } | ({ kind: "formation" } & UnitToEdit);

// req: unit.edit-menu
/** The "Edit unit" toolbar menu: "Rename…", "Formation…" and "Ungroup" for the selected unit. */
export function EditUnitMenu(props: EditUnitMenuProps) {
  const { unit, standsOf, units, onRename, onFormation, onUngroup } = props;
  const [dialog, setDialog] = useState<OpenDialog | null>(null);
  const close = () => setDialog(null);
  return (
    <>
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="sm" disabled={unit === null}>
            Edit unit
          </Button>
        </DropdownMenuTrigger>
        {unit === null ? null : (
          <DropdownMenuContent align="start">
            <DropdownMenuItem onSelect={() => setDialog({ kind: "rename", unit })}>
              Rename…
            </DropdownMenuItem>
            <DropdownMenuItem
              onSelect={() => setDialog({ kind: "formation", unit, stands: standsOf(unit) })}
            >
              Formation…
            </DropdownMenuItem>
            <DropdownMenuItem disabled={unit.standIds.length < 2} onSelect={() => onUngroup(unit)}>
              Ungroup
            </DropdownMenuItem>
          </DropdownMenuContent>
        )}
      </DropdownMenu>
      <RenameUnitDialog
        unit={dialog?.kind === "rename" ? dialog.unit : null}
        onClose={close}
        onRename={onRename}
      />
      <FormationDialog
        editing={dialog?.kind === "formation" ? dialog : null}
        units={units}
        onClose={close}
        onApply={onFormation}
      />
    </>
  );
}
