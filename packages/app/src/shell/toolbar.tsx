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
import type { Tool } from "#/logic/measure.ts";
import { shortcutHint } from "#/logic/shortcut-hints.ts";
import { switchTerrainMode } from "#/logic/terrain-mode.ts";
import { useDiceOpen } from "#/renderer/dice-store.ts";
import { type HistoryControls, useHistory } from "#/renderer/game-store-hooks.ts";
import { useMeasureTool } from "#/renderer/measure-store-hooks.ts";
import { useTerrainMode } from "#/renderer/terrain-store-hooks.ts";
import { useTokensOpen } from "#/renderer/tokens-store.ts";
import { AddMenu, type AddMenuProps } from "./add-menu.tsx";
import type { AppStores } from "./app-stores.ts";
import { EditMenu, type EditMenuProps } from "./edit-menu.tsx";
import { GameMenu, type GameMenuActions } from "./game-menu.tsx";
import type { RollingStore } from "./rolling-store.ts";
import { SnapToggle } from "./snap-toggle.tsx";
import { ToolbarButton } from "./toolbar-button.tsx";

type ToolbarProps = {
  stores: AppStores;
  /** What the "Game" menu's items do. */
  game: GameMenuActions;
  add: AddMenuProps;
  edit: EditMenuProps;
  /** Set at a shared table, where a roll can be slow to arrive. */
  rolling?: RollingStore;
};

type ButtonsProps = { stores: AppStores; mac: boolean };

const NO_HISTORY_CONTROLS: HistoryControls = { canUndo: false, canRedo: false };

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
export function Toolbar({ stores, game, add, edit, rolling }: ToolbarProps) {
  const { camera } = stores;
  const { mac } = game;
  return (
    <TooltipProvider delayDuration={TOOLTIP_DELAY_MS} disableHoverableContent>
      <div
        role="toolbar"
        aria-label="App toolbar"
        className="flex h-12 shrink-0 items-center gap-1 overflow-hidden border-b bg-background px-2"
      >
        <GameMenu
          {...stores}
          {...game}
          onResetView={camera.requestReset}
          terrainModes={stores}
          rolling={rolling}
        />
        <GroupSeparator />
        <HistoryButtons stores={stores} mac={mac} />
        <GroupSeparator />
        <AddMenu {...add} />
        <EditMenu {...edit} />
        <GroupSeparator />
        <ToolButtons stores={stores} mac={mac} />
        <GroupSeparator />
        <PanelButtons stores={stores} />
        <GroupSeparator />
        <SnapToggle snap={stores.snap} />
        <div className="min-w-0 flex-1" />
        <ToolbarButton
          label="Reset view"
          icon={House}
          shortcut={shortcutHint("reset-view", { mac })}
          onClick={camera.requestReset}
        />
      </div>
    </TooltipProvider>
  );
}

// req: history.controls, measure.exclusive
function HistoryButtons({ stores: { store, measure }, mac }: ButtonsProps) {
  const history = useHistory(store);
  const { canUndo, canRedo } = useMeasureTool(measure) === null ? history : NO_HISTORY_CONTROLS;
  return (
    <>
      <ToolbarButton
        label="Undo"
        icon={Undo2}
        shortcut={shortcutHint("undo", { mac })}
        disabled={!canUndo}
        onClick={store.undo}
      />
      <ToolbarButton
        label="Redo"
        icon={Redo2}
        shortcut={shortcutHint("redo", { mac })}
        disabled={!canRedo}
        onClick={store.redo}
      />
    </>
  );
}

// req: measure.mode, terrain-mode.toggle
function ToolButtons({ stores, mac }: ButtonsProps) {
  const { measure, terrain } = stores;
  const current = useMeasureTool(measure);
  const terrainOn = useTerrainMode(terrain);
  return (
    <>
      {TOOL_BUTTONS.map(({ tool, label, icon }) => (
        <ToolbarButton
          key={tool}
          label={label}
          icon={icon}
          shortcut={shortcutHint(tool, { mac })}
          aria-pressed={current === tool}
          onClick={() => measure.dispatch({ type: "toggle", tool })}
        />
      ))}
      <ToolbarButton
        label="Terrain"
        icon={Mountain}
        shortcut={shortcutHint("terrain", { mac })}
        aria-pressed={terrainOn}
        onClick={() => switchTerrainMode(stores, { on: !terrain.getState().mode })}
      />
    </>
  );
}

// req: dice.panel, token.panel
function PanelButtons({ stores: { dice, tokens } }: Pick<ButtonsProps, "stores">) {
  return (
    <>
      <ToolbarButton
        label="Dice"
        icon={Dices}
        aria-pressed={useDiceOpen(dice)}
        onClick={dice.toggle}
      />
      <ToolbarButton
        label="Tokens"
        icon={Coins}
        aria-pressed={useTokensOpen(tokens)}
        onClick={tokens.toggle}
      />
    </>
  );
}
