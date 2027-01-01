import type { GameId } from "@wargaming/core/model/game-id.ts";
import type { Stand } from "@wargaming/core/model/game-state.ts";
import type { EntityId } from "@wargaming/core/model/ids.ts";
import { Pencil } from "lucide-react";
import { useEffect, useState } from "react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from "#/components/ui/dropdown-menu.tsx";
import type { DialogSubject } from "#/logic/dialog-subject.ts";
import type { GroupSpec } from "#/logic/group-form.ts";
import { shortcutHint } from "#/logic/shortcut-hints.ts";
import type { Units, UnitsChoice } from "#/logic/units.ts";
import type { ClipboardMenuProps } from "./clipboard.ts";
import { EditTerrainDialog, type EditTerrainDialogProps } from "./edit-terrain-dialog.tsx";
import {
  EditUnitDialogs,
  EditUnitSubmenu,
  type EditUnitSubmenuProps,
  type UnitDialog,
} from "./edit-unit-submenu.tsx";
import { GroupDialog } from "./group-dialog.tsx";
import { PlayerSubmenu, type PlayerSubmenuProps } from "./player-submenu.tsx";
import { ToolbarButton } from "./toolbar-button.tsx";
import { TakeOffSubmenu, type TakeOffSubmenuProps } from "./triumph/take-off-submenu.tsx";

export type SelectMenuProps = {
  /** Whether there is something to select: a unit, or a piece in terrain mode. */
  canSelectAll: boolean;
  /** Whether anything is selected: "Deselect all" is disabled otherwise. */
  hasSelection: boolean;
  /** Whether the platform is macOS, which reads Cmd for Ctrl. */
  mac: boolean;
  onSelectAll: () => void;
  onDeselectAll: () => void;
};

export type GroupControls = {
  /** Whether the selection covers at least two stands, all of one player, outside measure mode. */
  enabled: boolean;
  /** The name the "Group" dialog offers when it opens. */
  defaultName: () => string;
  /** The stands the selection covers, in selection order. */
  selectedStands: () => readonly Stand[];
  /** Groups the selected stands into the unit the "Group" dialog describes. */
  onGroup: (group: GroupSpec) => void;
};

export type EditMenuProps = {
  /** What the "Clipboard" section's items do, and when they are enabled. */
  clipboard: ClipboardMenuProps;
  /** What the "Select" section's items do, and when they are enabled. */
  select: SelectMenuProps;
  group: GroupControls;
  /** The selected unit and what "Edit unit" does with it. */
  editUnit: EditUnitSubmenuProps;
  /** The players and the selected units' one, and what hands the units over. */
  player: PlayerSubmenuProps;
  /** Whether "Take off the table" is enabled, and what takes the selected units off. */
  takeOff: TakeOffSubmenuProps;
  /** The one selected area or path, and what resizes it. */
  editTerrain: Omit<EditTerrainDialogProps, "units" | "gameId">;
  /** Whether "Delete" is enabled. */
  canDelete: boolean;
  onDelete: () => void;
  /** The units distances are typed in. */
  units: Units;
  /** The game, whose limits "Edit terrain" checks sizes against. */
  gameId: GameId;
  /** The player's stored units, which Chain and Spread are typed in. */
  unitsChoice: UnitsChoice;
  /** Whether the game's pack has formations: "Group" and the formation items show only then. */
  formations: boolean;
  /** Whether the game's pack has troop types: "General" and "Take off the table" show only then. */
  troops: boolean;
  /** Whether a dialog's unit or piece is no longer in the game. */
  isGone: (subject: DialogSubject) => boolean;
};

type OpenDialog = { kind: "group" } | { kind: "edit-terrain"; pieceId: EntityId } | UnitDialog;

function isUnitDialog(dialog: OpenDialog | null): dialog is UnitDialog {
  return dialog !== null && dialog.kind !== "group" && dialog.kind !== "edit-terrain";
}

function subjectOf(dialog: OpenDialog | null): DialogSubject {
  if (dialog === null || dialog.kind === "group") {
    return null;
  }
  return dialog.kind === "edit-terrain" ? { pieceId: dialog.pieceId } : { unitId: dialog.unit.id };
}

// req: online.interrupt
/** The dialog that is open, closed once its unit or piece is gone from the game. */
function useOpenDialog(isGone: EditMenuProps["isGone"]) {
  const [open, setDialog] = useState<OpenDialog | null>(null);
  const gone = isGone(subjectOf(open));
  useEffect(() => {
    if (gone) {
      setDialog(null);
    }
  }, [gone]);
  return { dialog: gone ? null : open, setDialog };
}

// req: shell.toolbar-menus, shell.toolbar-names
/** The "Edit" toolbar menu: the "Clipboard", "Select", "Unit" and "Terrain" sections, then "Delete"; it owns the dialogs its items open. */
export function EditMenu(props: EditMenuProps) {
  const { group, editUnit, editTerrain, units, gameId, unitsChoice } = props;
  const { dialog, setDialog } = useOpenDialog(props.isGone);
  const close = () => setDialog(null);
  const onOpenChange = (open: boolean) => open || close();
  return (
    <>
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger asChild>
          <ToolbarButton label="Edit" icon={Pencil} />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start">
          <EditMenuItems {...props} onOpenDialog={setDialog} />
        </DropdownMenuContent>
      </DropdownMenu>
      <GroupDialog
        open={dialog?.kind === "group"}
        onOpenChange={onOpenChange}
        defaultName={group.defaultName}
        selectedStands={group.selectedStands}
        units={unitsChoice}
        onGroup={group.onGroup}
      />
      <EditTerrainDialog
        open={dialog?.kind === "edit-terrain"}
        onOpenChange={onOpenChange}
        {...editTerrain}
        units={units}
        gameId={gameId}
      />
      <EditUnitDialogs
        dialog={isUnitDialog(dialog) ? dialog : null}
        units={unitsChoice}
        onClose={close}
        onRename={editUnit.onRename}
        onReform={editUnit.onReform}
        onCasualties={editUnit.onCasualties}
      />
    </>
  );
}

// req: clip.menu
function ClipboardItems({ clipboard, mac }: { clipboard: ClipboardMenuProps; mac: boolean }) {
  return (
    <>
      <DropdownMenuLabel>Clipboard</DropdownMenuLabel>
      <DropdownMenuItem disabled={!clipboard.canCopy} onSelect={clipboard.onCut}>
        Cut
        <DropdownMenuShortcut>{shortcutHint("cut", { mac })}</DropdownMenuShortcut>
      </DropdownMenuItem>
      <DropdownMenuItem disabled={!clipboard.canCopy} onSelect={clipboard.onCopy}>
        Copy
        <DropdownMenuShortcut>{shortcutHint("copy", { mac })}</DropdownMenuShortcut>
      </DropdownMenuItem>
      <DropdownMenuItem disabled={!clipboard.canPaste} onSelect={clipboard.onPaste}>
        Paste
        <DropdownMenuShortcut>{shortcutHint("paste", { mac })}</DropdownMenuShortcut>
      </DropdownMenuItem>
      <DropdownMenuSeparator />
    </>
  );
}

// req: select.menu, terrain-select.all, unit.group-dialog, unit.edit-menu, terrain-edit.dialog
// req: delete.selected, pack.hidden, player.menu, army.menu
function EditMenuItems({
  clipboard,
  select,
  group,
  editUnit,
  player,
  takeOff,
  editTerrain,
  canDelete,
  onDelete,
  formations,
  troops,
  onOpenDialog,
}: EditMenuProps & { onOpenDialog: (dialog: OpenDialog) => void }) {
  return (
    <>
      <ClipboardItems clipboard={clipboard} mac={select.mac} />
      <DropdownMenuLabel>Select</DropdownMenuLabel>
      <DropdownMenuItem disabled={!select.canSelectAll} onSelect={select.onSelectAll}>
        Select all
        <DropdownMenuShortcut>
          {shortcutHint("select-all", { mac: select.mac })}
        </DropdownMenuShortcut>
      </DropdownMenuItem>
      <DropdownMenuItem disabled={!select.hasSelection} onSelect={select.onDeselectAll}>
        Deselect all
        <DropdownMenuShortcut>
          {shortcutHint("deselect-all", { mac: select.mac })}
        </DropdownMenuShortcut>
      </DropdownMenuItem>
      <DropdownMenuSeparator />
      <DropdownMenuLabel>Unit</DropdownMenuLabel>
      {formations && (
        <DropdownMenuItem
          disabled={!group.enabled}
          onSelect={() => onOpenDialog({ kind: "group" })}
        >
          Group
        </DropdownMenuItem>
      )}
      <EditUnitSubmenu
        {...editUnit}
        mac={select.mac}
        formations={formations}
        troops={troops}
        onOpenDialog={onOpenDialog}
      />
      <PlayerSubmenu {...player} />
      {troops && <TakeOffSubmenu {...takeOff} />}
      <DropdownMenuSeparator />
      <DropdownMenuLabel>Terrain</DropdownMenuLabel>
      <DropdownMenuItem
        disabled={editTerrain.piece === null}
        onSelect={() =>
          editTerrain.piece && onOpenDialog({ kind: "edit-terrain", pieceId: editTerrain.piece.id })
        }
      >
        Edit terrain
      </DropdownMenuItem>
      <DropdownMenuSeparator />
      <DropdownMenuItem disabled={!canDelete} onSelect={onDelete}>
        Delete
      </DropdownMenuItem>
    </>
  );
}
