import type { GameStore } from "@wargaming/core/game-store.ts";
import type { Stand } from "@wargaming/core/model/game-state.ts";
import type { TerrainKind } from "@wargaming/core/model/terrain-kinds.ts";
import { Button } from "#/components/ui/button.tsx";
import type { Tool } from "#/logic/measure.ts";
import type { GroupSpec, UnitSpec } from "#/logic/unit-form.ts";
import type { Units } from "#/logic/units.ts";
import type { HistoryControls } from "#/renderer/game-store-hooks.ts";
import type { UnitsStore } from "#/renderer/units-store.ts";
import { useUnits } from "#/renderer/units-store-hooks.ts";
import { AddMenu } from "./add-menu.tsx";
import type { NewTerrain } from "./add-terrain.ts";
import { EditMenu, type SelectMenuProps } from "./edit-menu.tsx";
import type { EditTerrainDialogProps } from "./edit-terrain-dialog.tsx";
import type { EditUnitSubmenuProps } from "./edit-unit-submenu.tsx";
import { GameMenu, type GameMenuActions } from "./game-menu.tsx";

type ToolbarProps = {
  /** What the "Game" menu's items do. */
  game: GameMenuActions;
  /** The game whose table the "Game" menu's "Table" submenu sets up. */
  store: GameStore;
  /** What the "Edit" menu's "Select" items do, and when they are enabled. */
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
  editUnit: EditUnitSubmenuProps;
  /** Whether any stand is selected outside measure mode: "Delete" is disabled otherwise. */
  canDelete: boolean;
  /** Deletes every selected stand. */
  onDelete: () => void;
  /** The current measure tool, or null with measure mode off. */
  tool: Tool | null;
  /** Turns measure mode on with the tool, switches to it, or turns it off if it is current. */
  onToggleTool: (tool: Tool) => void;
  /** The "Terrain" button and the "Add terrain" and "Edit terrain" items: terrain mode, what adds a piece and what resizes one. */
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

function GroupSeparator() {
  return <hr aria-orientation="vertical" className="mx-1 h-6 w-px border-0 bg-border" />;
}

// req: shell.toolbar, shell.toolbar-menus, camera.reset, measure.mode, measure.units
// req: history.controls, file.menu, dice.panel, mat.menu, terrain-mode.toggle, token.panel
/**
 * The fixed 48 px bar across the top, in groups: the Game menu, Undo and Redo, the Add and Edit
 * menus, the measure and terrain tools, the Dice and Tokens panels, and "Reset view" at its right end.
 */
export function Toolbar(props: ToolbarProps) {
  const { game, store, onResetView, units, history, onUndo, onRedo } = props;
  const currentUnits = useUnits(units);
  return (
    <div
      role="toolbar"
      aria-label="App toolbar"
      className="flex h-12 shrink-0 items-center gap-1 overflow-hidden border-b bg-background px-2"
    >
      <GameMenu {...game} store={store} units={units} />
      <GroupSeparator />
      <Button variant="ghost" size="sm" disabled={!history.canUndo} onClick={onUndo}>
        Undo
      </Button>
      <Button variant="ghost" size="sm" disabled={!history.canRedo} onClick={onRedo}>
        Redo
      </Button>
      <GroupSeparator />
      <ToolbarMenus {...props} currentUnits={currentUnits} />
      <GroupSeparator />
      <ToolButtons {...props} />
      <GroupSeparator />
      <PanelButtons {...props} />
      <div className="min-w-0 flex-1" />
      <Button variant="ghost" size="sm" onClick={onResetView}>
        Reset view
      </Button>
    </div>
  );
}

// req: unit.add-dialog, unit.group-dialog, delete.selected, unit.edit-menu, select.menu
// req: gallery.open, terrain-edit.dialog
function ToolbarMenus(props: ToolbarProps & { currentUnits: Units }) {
  const { terrainMode, currentUnits } = props;
  return (
    <>
      <AddMenu
        defaultUnitName={props.defaultUnitName}
        onAddUnit={props.onAddUnit}
        enterTerrainMode={terrainMode.enter}
        onAddTerrain={terrainMode.onAdd}
        onDrawTerrain={terrainMode.onDraw}
        units={currentUnits}
      />
      <EditMenu
        select={props.select}
        group={{
          enabled: props.canGroup,
          defaultName: props.defaultUnitName,
          selectedStands: props.selectedStands,
          onGroup: props.onGroup,
        }}
        editUnit={props.editUnit}
        editTerrain={terrainMode.edit}
        canDelete={props.canDelete}
        onDelete={props.onDelete}
        units={currentUnits}
      />
    </>
  );
}

function ToolButtons({ tool, onToggleTool, terrainMode }: ToolbarProps) {
  return (
    <>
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
    </>
  );
}

function PanelButtons({ diceOpen, onToggleDice, tokensOpen, onToggleTokens }: ToolbarProps) {
  return (
    <>
      <Button variant="ghost" size="sm" aria-pressed={diceOpen} onClick={onToggleDice}>
        Dice
      </Button>
      <Button variant="ghost" size="sm" aria-pressed={tokensOpen} onClick={onToggleTokens}>
        Tokens
      </Button>
    </>
  );
}
