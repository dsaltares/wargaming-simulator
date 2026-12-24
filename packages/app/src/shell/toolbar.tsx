import type { GameStore } from "@wargaming/core/game-store.ts";
import type { Stand } from "@wargaming/core/model/game-state.ts";
import type { TerrainKind } from "@wargaming/core/model/terrain-kinds.ts";
import {
  Coins,
  Dices,
  House,
  type LucideIcon,
  Mountain,
  Radius,
  Redo2,
  Ruler,
  Undo2,
} from "lucide-react";
import { TooltipProvider } from "#/components/ui/tooltip.tsx";
import type { RandomSource } from "#/logic/dice-draw.ts";
import type { Tool } from "#/logic/measure.ts";
import type { PlayerChoice } from "#/logic/player-field.ts";
import { shortcutHint } from "#/logic/shortcut-hints.ts";
import type { TerrainModeStores } from "#/logic/terrain-mode.ts";
import { deploymentShown } from "#/logic/triumph/deployment-text.ts";
import type { TroopOrCamp } from "#/logic/triumph/troop-form.ts";
import type { GroupSpec, UnitSpec } from "#/logic/unit-form.ts";
import type { Units, UnitsChoice } from "#/logic/units.ts";
import type { AddUnitStore } from "#/renderer/add-unit-store.ts";
import { type HistoryControls, useGame } from "#/renderer/game-store-hooks.ts";
import { usePack } from "#/renderer/pack-hooks.ts";
import type { ShowDeploymentStore } from "#/renderer/show-deployment-store.ts";
import type { SnapStore } from "#/renderer/snap-store.ts";
import type { ArmiesStore } from "#/renderer/triumph/armies-store.ts";
import type { BattleWizardStore } from "#/renderer/triumph/battle-wizard-store.ts";
import type { TerrainCardStore } from "#/renderer/triumph/terrain-card-store.ts";
import type { UnitsStore } from "#/renderer/units-store.ts";
import { useUnits, useUnitsChoice } from "#/renderer/units-store-hooks.ts";
import { AddMenu } from "./add-menu.tsx";
import type { NewTerrain } from "./add-terrain.ts";
import type { ClipboardMenuProps } from "./clipboard.ts";
import { EditMenu, type SelectMenuProps } from "./edit-menu.tsx";
import type { EditTerrainDialogProps } from "./edit-terrain-dialog.tsx";
import type { EditUnitSubmenuProps } from "./edit-unit-submenu.tsx";
import { GameMenu, type GameMenuActions } from "./game-menu.tsx";
import type { PlayerSubmenuProps } from "./player-submenu.tsx";
import { SnapToggle } from "./snap-toggle.tsx";
import { ToolbarButton } from "./toolbar-button.tsx";
import type { TakeOffSubmenuProps } from "./triumph/take-off-submenu.tsx";

type ToolbarProps = {
  /** What the "Game" menu's items do. */
  game: GameMenuActions;
  /** The game whose table the "Game" menu's "Table" submenu sets up. */
  store: GameStore;
  /** What the "Edit" menu's "Clipboard" items do, and when they are enabled. */
  clipboard: ClipboardMenuProps;
  /** What the "Edit" menu's "Select" items do, and when they are enabled. */
  select: SelectMenuProps;
  /** Returns the camera to the initial overview. */
  onResetView: () => void;
  /** The name the "Add unit" dialog offers when it opens. */
  defaultUnitName: () => string;
  /** The players the "Add unit" dialog offers and the one it starts at when it opens. */
  playerChoice: () => PlayerChoice;
  /** Adds the unit the "Add unit" dialog describes. */
  onAddUnit: (unit: UnitSpec) => void;
  /** Whether "Add unit" is open, which the "Deployment" card also opens. */
  addUnit: AddUnitStore;
  /** Adds the troops the Triumph! "Add unit" dialog describes. */
  onAddTroops: (adds: TroopOrCamp) => void;
  /** Whether the selection covers at least two stands, all of one player, outside measure mode. */
  canGroup: boolean;
  /** The stands the selection covers, in selection order. */
  selectedStands: () => readonly Stand[];
  /** Groups the selected stands into the unit the "Group" dialog describes. */
  onGroup: (group: GroupSpec) => void;
  /** The selected unit and what "Edit unit" does with it. */
  editUnit: EditUnitSubmenuProps;
  /** The players and the selected units' one, and what hands the units over. */
  player: PlayerSubmenuProps;
  /** Whether "Take off the table" is enabled, and what takes the selected units off. */
  takeOff: TakeOffSubmenuProps;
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
  /** The "Armies" panel, which the "Game" menu opens in a Triumph! game. */
  armies: ArmiesStore;
  /** Whether drags snap into contact. */
  snap: SnapStore;
  /** Whether the deployment is shown, which the "Table" menu shows and sets. */
  showDeployment: ShowDeploymentStore;
  /** The units distances are shown in. */
  units: UnitsStore;
  /** The current terrain card, which the "Table" menu's "Terrain card…" shows and sets. */
  terrainCard: TerrainCardStore;
  /** Where the "Terrain card" dialog's dice are drawn from. */
  random: RandomSource;
  /** The stores the "Set up battle" wizard turns terrain mode on in. */
  terrainModes: TerrainModeStores;
  /** Whether the "Set up battle" wizard is open. */
  battleWizard: BattleWizardStore;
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

export type EditTerrainControls = Omit<EditTerrainDialogProps, "units" | "gameId">;

const TOOL_BUTTONS: readonly { tool: Tool; label: string; icon: LucideIcon }[] = [
  { tool: "ruler", label: "Ruler", icon: Ruler },
  { tool: "range", label: "Range", icon: Radius },
];

const TOOLTIP_DELAY_MS = 300;

function GroupSeparator() {
  return <hr aria-orientation="vertical" className="h-6 w-px border-0 bg-border" />;
}

// req: shell.toolbar, shell.toolbar-menus, shell.toolbar-icons, shell.toolbar-narrow, camera.reset
// req: measure.mode, measure.units, history.controls, file.menu, dice.panel, mat.menu
// req: terrain-mode.toggle, token.panel
/**
 * The fixed 48 px bar across the top, in groups: the Game menu, Undo and Redo, the Add and Edit
 * menus, the measure and terrain tools, the Dice and Tokens panels, the Snap toggle, and "Reset
 * view" at its right end.
 */
export function Toolbar(props: ToolbarProps) {
  const { game, store, onResetView, units } = props;
  const currentUnits = useUnits(units);
  const unitsChoice = useUnitsChoice(units);
  return (
    <TooltipProvider delayDuration={TOOLTIP_DELAY_MS} disableHoverableContent>
      <div
        role="toolbar"
        aria-label="App toolbar"
        className="flex h-12 shrink-0 items-center gap-1 overflow-hidden border-b bg-background px-2"
      >
        <GameMenu
          {...game}
          store={store}
          units={units}
          showDeployment={props.showDeployment}
          onResetView={onResetView}
          terrainCard={props.terrainCard}
          random={props.random}
          terrainModes={props.terrainModes}
          battleWizard={props.battleWizard}
          armies={props.armies}
        />
        <GroupSeparator />
        <HistoryButtons {...props} />
        <GroupSeparator />
        <ToolbarMenus {...props} currentUnits={currentUnits} unitsChoice={unitsChoice} />
        <GroupSeparator />
        <ToolButtons {...props} />
        <GroupSeparator />
        <PanelButtons {...props} />
        <GroupSeparator />
        <SnapToggle snap={props.snap} />
        <div className="min-w-0 flex-1" />
        <ToolbarButton
          label="Reset view"
          icon={House}
          shortcut={shortcutHint("reset-view", game.mac)}
          onClick={onResetView}
        />
      </div>
    </TooltipProvider>
  );
}

// req: unit.add-dialog, unit.group-dialog, delete.selected, unit.edit-menu, select.menu
// req: gallery.open, terrain-edit.dialog, clip.menu, pack.hidden
function ToolbarMenus(props: ToolbarProps & { currentUnits: Units; unitsChoice: UnitsChoice }) {
  const { terrainMode, currentUnits, unitsChoice } = props;
  const pack = usePack(props.store);
  const deploying = useGame(props.store, (game) => deploymentShown(game) !== null);
  const { formations } = pack;
  const troops = pack.troops.length > 0;
  return (
    <>
      <AddMenu
        defaultUnitName={props.defaultUnitName}
        playerChoice={props.playerChoice}
        onAddUnit={props.onAddUnit}
        addUnit={props.addUnit}
        onAddTroops={props.onAddTroops}
        enterTerrainMode={terrainMode.enter}
        onAddTerrain={terrainMode.onAdd}
        onDrawTerrain={terrainMode.onDraw}
        units={currentUnits}
        unitsChoice={unitsChoice}
        pack={pack}
        deploying={deploying}
      />
      <EditMenu
        clipboard={props.clipboard}
        select={props.select}
        group={{
          enabled: props.canGroup,
          defaultName: props.defaultUnitName,
          selectedStands: props.selectedStands,
          onGroup: props.onGroup,
        }}
        editUnit={props.editUnit}
        player={props.player}
        takeOff={props.takeOff}
        editTerrain={terrainMode.edit}
        canDelete={props.canDelete}
        onDelete={props.onDelete}
        units={currentUnits}
        gameId={pack.id}
        unitsChoice={unitsChoice}
        formations={formations}
        troops={troops}
      />
    </>
  );
}

function HistoryButtons({ history, onUndo, onRedo, game }: ToolbarProps) {
  return (
    <>
      <ToolbarButton
        label="Undo"
        icon={Undo2}
        shortcut={shortcutHint("undo", game.mac)}
        disabled={!history.canUndo}
        onClick={onUndo}
      />
      <ToolbarButton
        label="Redo"
        icon={Redo2}
        shortcut={shortcutHint("redo", game.mac)}
        disabled={!history.canRedo}
        onClick={onRedo}
      />
    </>
  );
}

function ToolButtons({ tool, onToggleTool, terrainMode, game }: ToolbarProps) {
  return (
    <>
      {TOOL_BUTTONS.map((button) => (
        <ToolbarButton
          key={button.tool}
          label={button.label}
          icon={button.icon}
          shortcut={shortcutHint(button.tool, game.mac)}
          aria-pressed={tool === button.tool}
          onClick={() => onToggleTool(button.tool)}
        />
      ))}
      <ToolbarButton
        label="Terrain"
        icon={Mountain}
        shortcut={shortcutHint("terrain", game.mac)}
        aria-pressed={terrainMode.on}
        onClick={terrainMode.onToggle}
      />
    </>
  );
}

function PanelButtons({ diceOpen, onToggleDice, tokensOpen, onToggleTokens }: ToolbarProps) {
  return (
    <>
      <ToolbarButton label="Dice" icon={Dices} aria-pressed={diceOpen} onClick={onToggleDice} />
      <ToolbarButton
        label="Tokens"
        icon={Coins}
        aria-pressed={tokensOpen}
        onClick={onToggleTokens}
      />
    </>
  );
}
