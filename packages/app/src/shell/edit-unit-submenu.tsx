import type { Stand } from "@wargaming/core/model/game-state.ts";
import type { Formation, Unit } from "@wargaming/core/model/unit.ts";
import {
  DropdownMenuItem,
  DropdownMenuShortcut,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
} from "#/components/ui/dropdown-menu.tsx";
import { shortcutHint } from "#/logic/shortcut-hints.ts";
import type { Units } from "#/logic/units.ts";
import { CasualtiesDialog } from "./casualties-dialog.tsx";
import { FormationDialog, type UnitToEdit } from "./formation-dialog.tsx";
import { RenameUnitDialog } from "./rename-unit-dialog.tsx";

export type EditUnitSubmenuProps = {
  /** The one selected unit outside measure mode; the submenu is disabled without one. */
  unit: Unit | null;
  /** The unit's stands, in its order, read when "Formation…" opens. */
  standsOf: (unit: Unit) => readonly Stand[];
  onRename: (unit: Unit, name: string) => void;
  /** Called with the new formation, and `stagger` when it lays the stands out in skirmish. */
  onFormation: (unit: Unit, formation: Formation, stagger?: number) => void;
  /** Removes the unit's last `count` stands. */
  onCasualties: (unit: Unit, count: number) => void;
  onUngroup: (unit: Unit) => void;
};

/** The "Edit unit" dialog that is open, and the unit it edits. */
export type UnitDialog =
  | { kind: "rename"; unit: Unit }
  | ({ kind: "formation" } & UnitToEdit)
  | { kind: "casualties"; unit: Unit };

// req: unit.edit-menu, unit.casualty, unit.casualties-dialog
/** The "Edit unit" submenu: "Rename…", "Formation…", the casualty items and "Ungroup". */
export function EditUnitSubmenu({
  unit,
  standsOf,
  onCasualties,
  onUngroup,
  mac,
  onOpenDialog,
}: Pick<EditUnitSubmenuProps, "unit" | "standsOf" | "onCasualties" | "onUngroup"> & {
  /** Whether the platform is macOS, for the shortcut hints. */
  mac: boolean;
  onOpenDialog: (dialog: UnitDialog) => void;
}) {
  return (
    <DropdownMenuSub>
      <DropdownMenuSubTrigger disabled={unit === null}>Edit unit</DropdownMenuSubTrigger>
      {unit === null ? null : (
        <DropdownMenuSubContent>
          <DropdownMenuItem onSelect={() => onOpenDialog({ kind: "rename", unit })}>
            Rename…
          </DropdownMenuItem>
          <DropdownMenuItem
            onSelect={() => onOpenDialog({ kind: "formation", unit, stands: standsOf(unit) })}
          >
            Formation…
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => onCasualties(unit, 1)}>
            Remove a casualty
            <DropdownMenuShortcut>{shortcutHint("remove-casualty", mac)}</DropdownMenuShortcut>
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => onOpenDialog({ kind: "casualties", unit })}>
            Remove casualties…
          </DropdownMenuItem>
          <DropdownMenuItem disabled={unit.standIds.length < 2} onSelect={() => onUngroup(unit)}>
            Ungroup
          </DropdownMenuItem>
        </DropdownMenuSubContent>
      )}
    </DropdownMenuSub>
  );
}

// req: unit.rename-dialog, unit.formation-dialog, unit.casualties-dialog
/** The dialogs "Edit unit" opens, rendered outside the menu. */
export function EditUnitDialogs({
  dialog,
  units,
  onClose,
  onRename,
  onFormation,
  onCasualties,
}: Pick<EditUnitSubmenuProps, "onRename" | "onFormation" | "onCasualties"> & {
  dialog: UnitDialog | null;
  /** The units Chain and Spread are typed in. */
  units: Units;
  onClose: () => void;
}) {
  return (
    <>
      <RenameUnitDialog
        unit={dialog?.kind === "rename" ? dialog.unit : null}
        onClose={onClose}
        onRename={onRename}
      />
      <FormationDialog
        editing={dialog?.kind === "formation" ? dialog : null}
        units={units}
        onClose={onClose}
        onApply={onFormation}
      />
      <CasualtiesDialog
        unit={dialog?.kind === "casualties" ? dialog.unit : null}
        onClose={onClose}
        onRemove={onCasualties}
      />
    </>
  );
}
