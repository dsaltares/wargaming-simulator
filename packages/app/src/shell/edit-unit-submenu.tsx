import type { Stand } from "@wargaming/core/model/game-state.ts";
import type { Unit } from "@wargaming/core/model/unit.ts";
import {
  DropdownMenuItem,
  DropdownMenuShortcut,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
} from "#/components/ui/dropdown-menu.tsx";
import { shortcutHint } from "#/logic/shortcut-hints.ts";
import type { ReformSpec } from "#/logic/unit-form.ts";
import type { UnitsChoice } from "#/logic/units.ts";
import { CasualtiesDialog } from "./casualties-dialog.tsx";
import { ReformDialog, type UnitToEdit } from "./reform-dialog.tsx";
import { RenameUnitDialog } from "./rename-unit-dialog.tsx";

export type EditUnitSubmenuProps = {
  /** The one selected unit outside measure mode; the submenu is disabled without one. */
  unit: Unit | null;
  /** The unit's stands, in its order, read when "Reform…" opens. */
  standsOf: (unit: Unit) => readonly Stand[];
  onRename: (unit: Unit, name: string) => void;
  /** Called with the reform the "Reform" dialog describes. */
  onReform: (unit: Unit, reform: ReformSpec) => void;
  /** Removes the unit's last `count` stands. */
  onCasualties: (unit: Unit, count: number) => void;
  onUngroup: (unit: Unit) => void;
};

/** The "Edit unit" dialog that is open, and the unit it edits. */
export type UnitDialog =
  | { kind: "rename"; unit: Unit }
  | ({ kind: "reform" } & UnitToEdit)
  | { kind: "casualties"; unit: Unit };

type FormationItemsProps = Pick<EditUnitSubmenuProps, "standsOf" | "onCasualties" | "onUngroup"> & {
  unit: Unit;
  /** Whether the platform is macOS, for the shortcut hints. */
  mac: boolean;
  onOpenDialog: (dialog: UnitDialog) => void;
};

// req: unit.edit-menu, unit.casualty, pack.hidden
/** The "Edit unit" submenu: "Rename…", then, when the pack has formations, "Reform…", the casualty items and "Ungroup". */
export function EditUnitSubmenu({
  unit,
  formations,
  ...items
}: Omit<FormationItemsProps, "unit"> & {
  unit: Unit | null;
  formations: boolean;
}) {
  return (
    <DropdownMenuSub>
      <DropdownMenuSubTrigger disabled={unit === null}>Edit unit</DropdownMenuSubTrigger>
      {unit === null ? null : (
        <DropdownMenuSubContent>
          <DropdownMenuItem onSelect={() => items.onOpenDialog({ kind: "rename", unit })}>
            Rename…
          </DropdownMenuItem>
          {formations && <FormationItems {...items} unit={unit} />}
        </DropdownMenuSubContent>
      )}
    </DropdownMenuSub>
  );
}

// req: unit.edit-menu, unit.casualty, unit.casualties-dialog
function FormationItems({
  unit,
  standsOf,
  onCasualties,
  onUngroup,
  mac,
  onOpenDialog,
}: FormationItemsProps) {
  return (
    <>
      <DropdownMenuItem
        onSelect={() => onOpenDialog({ kind: "reform", unit, stands: standsOf(unit) })}
      >
        Reform…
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
    </>
  );
}

// req: unit.rename-dialog, unit.formation-dialog, unit.casualties-dialog
/** The dialogs "Edit unit" opens, rendered outside the menu. */
export function EditUnitDialogs({
  dialog,
  units,
  onClose,
  onRename,
  onReform,
  onCasualties,
}: Pick<EditUnitSubmenuProps, "onRename" | "onReform" | "onCasualties"> & {
  dialog: UnitDialog | null;
  /** The units Chain and Spread are typed in. */
  units: UnitsChoice;
  onClose: () => void;
}) {
  return (
    <>
      <RenameUnitDialog
        unit={dialog?.kind === "rename" ? dialog.unit : null}
        onClose={onClose}
        onRename={onRename}
      />
      <ReformDialog
        editing={dialog?.kind === "reform" ? dialog : null}
        units={units}
        onClose={onClose}
        onReform={onReform}
      />
      <CasualtiesDialog
        unit={dialog?.kind === "casualties" ? dialog.unit : null}
        onClose={onClose}
        onRemove={onCasualties}
      />
    </>
  );
}
