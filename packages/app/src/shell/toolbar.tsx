import type { GameStore } from "@wargaming/core/game-store.ts";
import type { Stand } from "@wargaming/core/model/game-state.ts";
import type { TerrainKind } from "@wargaming/core/model/terrain-kinds.ts";
import { Button } from "#/components/ui/button.tsx";
import type { Tool } from "#/logic/measure.ts";
import type { GroupSpec, UnitSpec } from "#/logic/unit-form.ts";
import type { HistoryControls } from "#/renderer/game-store-hooks.ts";
import type { UnitsStore } from "#/renderer/units-store.ts";
import { useUnits } from "#/renderer/units-store-hooks.ts";
import type { NewTerrain } from "./add-terrain.ts";
import { AddUnitDialog } from "./add-unit-dialog.tsx";
import { EditTerrainDialog, type EditTerrainDialogProps } from "./edit-terrain-dialog.tsx";
import { EditUnitMenu, type EditUnitMenuProps } from "./edit-unit-menu.tsx";
import { GameMenu, type GameMenuProps } from "./game-menu.tsx";
import { GroupDialog } from "./group-dialog.tsx";
import { SelectMenu, type SelectMenuProps } from "./select-menu.tsx";
import { TableMenu } from "./table-menu.tsx";
import { TerrainGalleryDialog } from "./terrain-gallery-dialog.tsx";
import { ThemeMenu } from "./theme-menu.tsx";
import { UnitsMenu } from "./units-menu.tsx";

type ToolbarProps = {
  /** What the "Game" menu's items do. */
  game: GameMenuProps;
  /** The game whose table the "Table" menu sets up. */
  store: GameStore;
  /** What the "Select" menu's items do, and when they are enabled. */
  select: SelectMenuProps;
  /** Returns the camera to the initial overview. */
  onResetView: () => void;
  /** The name the "Add unit" dialog offers when it opens. */
  defaultUnitName: () => string;
  /** Adds the unit the "Add unit" dialog describes. */
  onAddUnit: (unit: UnitSpec) => void;
  /** Whether the selection covers at least two stands outside measure mode. */
  canGroup: boolean;
  /** The stands the selection covers, in selection order. */
  selectedStands: () => readonly Stand[];
  /** Groups the selected stands into the unit the "Group" dialog describes. */
  onGroup: (group: GroupSpec) => void;
  /** The selected unit and what "Edit unit" does with it. */
  editUnit: Omit<EditUnitMenuProps, "units">;
  /** Whether any stand is selected outside measure mode: "Delete" is disabled otherwise. */
  canDelete: boolean;
  /** Deletes every selected stand. */
  onDelete: () => void;
  /** The current measure tool, or null with measure mode off. */
  tool: Tool | null;
  /** Turns measure mode on with the tool, switches to it, or turns it off if it is current. */
  onToggleTool: (tool: Tool) => void;
  /** The "Terrain", "Add terrain" and "Edit terrain" buttons: terrain mode, what adds a piece and what resizes one. */
  terrainMode: TerrainControls;
  /** Whether the dice panel is open. */
  diceOpen: boolean;
  /** Opens or closes the dice panel. */
  onToggleDice: () => void;
  /** Whether the Tokens panel is open. */
  tokensOpen: boolean;
  /** Opens or closes the Tokens panel. */
  onToggleTokens: () => void;
  /** The units distances are shown in. */
  units: UnitsStore;
  /** Whether "Undo" and "Redo" are enabled. */
  history: HistoryControls;
  onUndo: () => void;
  onRedo: () => void;
};

export type TerrainControls = {
  /** Whether terrain mode is on. */
  on: boolean;
  onToggle: () => void;
  /** Turns terrain mode on; "Add terrain" calls it as the gallery opens. */
  enter: () => void;
  /** Adds the piece the "Add terrain" gallery describes. */
  onAdd: (piece: NewTerrain) => void;
  /** Starts drawing a path of the kind and width, in mm, the gallery describes. */
  onDraw: (kind: TerrainKind, width: number) => void;
  /** The one selected area or path, and what resizes it. */
  edit: EditTerrainControls;
};

export type EditTerrainControls = Omit<EditTerrainDialogProps, "units">;

const TOOL_BUTTONS: readonly { tool: Tool; label: string }[] = [
  { tool: "ruler", label: "Ruler" },
  { tool: "range", label: "Range" },
];

// req: shell.toolbar, camera.reset, unit.add-dialog, unit.group-dialog, delete.selected, measure.mode, measure.units
// req: unit.edit-menu, history.controls, file.menu, select.menu, dice.panel, mat.menu
// req: terrain-mode.toggle, gallery.open, terrain-edit.dialog, token.panel
/** The fixed 48 px bar across the top: the game, table and select menus, stand, measure, dice and token tools at its left end, app-wide controls at its right. */
export function Toolbar(props: ToolbarProps) {
  const {
    game,
    store,
    select,
    onResetView,
    defaultUnitName,
    onAddUnit,
    canGroup,
    selectedStands,
    onGroup,
    editUnit,
    canDelete,
    onDelete,
    tool,
    onToggleTool,
    terrainMode,
    diceOpen,
    onToggleDice,
    tokensOpen,
    onToggleTokens,
    units,
    history,
    onUndo,
    onRedo,
  } = props;
  const currentUnits = useUnits(units);
  return (
    <div
      role="toolbar"
      aria-label="App toolbar"
      className="flex h-12 shrink-0 items-center gap-1 border-b bg-background px-2"
    >
      <GameMenu {...game} />
      <TableMenu store={store} />
      <SelectMenu {...select} />
      <AddUnitDialog defaultName={defaultUnitName} units={currentUnits} onAdd={onAddUnit} />
      <GroupDialog
        enabled={canGroup}
        defaultName={defaultUnitName}
        selectedStands={selectedStands}
        units={currentUnits}
        onGroup={onGroup}
      />
      <EditUnitMenu {...editUnit} units={currentUnits} />
      <Button variant="ghost" size="sm" disabled={!canDelete} onClick={onDelete}>
        Delete
      </Button>
      {TOOL_BUTTONS.map((button) => (
        <Button
          key={button.tool}
          variant="ghost"
          size="sm"
          aria-pressed={tool === button.tool}
          onClick={() => onToggleTool(button.tool)}
        >
          {button.label}
        </Button>
      ))}
      <Button
        variant="ghost"
        size="sm"
        aria-pressed={terrainMode.on}
        onClick={terrainMode.onToggle}
      >
        Terrain
      </Button>
      <TerrainGalleryDialog
        onOpen={terrainMode.enter}
        units={currentUnits}
        onAdd={terrainMode.onAdd}
        onDraw={terrainMode.onDraw}
      />
      <EditTerrainDialog {...terrainMode.edit} units={currentUnits} />
      <Button variant="ghost" size="sm" aria-pressed={diceOpen} onClick={onToggleDice}>
        Dice
      </Button>
      <Button variant="ghost" size="sm" aria-pressed={tokensOpen} onClick={onToggleTokens}>
        Tokens
      </Button>
      <div className="flex-1" />
      <Button variant="ghost" size="sm" disabled={!history.canUndo} onClick={onUndo}>
        Undo
      </Button>
      <Button variant="ghost" size="sm" disabled={!history.canRedo} onClick={onRedo}>
        Redo
      </Button>
      <Button variant="ghost" size="sm" onClick={onResetView}>
        Reset view
      </Button>
      <UnitsMenu units={units} />
      <ThemeMenu />
    </div>
  );
}
