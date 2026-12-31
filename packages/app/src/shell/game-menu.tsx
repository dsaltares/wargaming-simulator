import type { GameStore } from "@wargaming/core/game-store.ts";
import { Menu } from "lucide-react";
import { type ReactNode, useState } from "react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "#/components/ui/dropdown-menu.tsx";
import type { RandomSource } from "#/logic/dice-draw.ts";
import { shortcutHint } from "#/logic/shortcut-hints.ts";
import type { TerrainModeStores } from "#/logic/terrain-mode.ts";
import { usePack } from "#/renderer/pack-hooks.ts";
import type { ShowDeploymentStore } from "#/renderer/show-deployment-store.ts";
import type { ArmiesStore } from "#/renderer/triumph/armies-store.ts";
import type { BattleWizardStore } from "#/renderer/triumph/battle-wizard-store.ts";
import type { TerrainCardStore } from "#/renderer/triumph/terrain-card-store.ts";
import type { UnitsStore } from "#/renderer/units-store.ts";
import { PlayersDialog } from "./players-dialog.tsx";
import { useTableMenu } from "./table-menu.tsx";
import { ThemeRadioGroup } from "./theme-menu.tsx";
import { ToolbarButton } from "./toolbar-button.tsx";
import { UnitsRadioGroup } from "./units-menu.tsx";

export type GameMenuActions = {
  onNewGame: () => void;
  onSaveGame: () => void;
  onLoadGame: () => void;
  onHome: () => void;
  /** Whether the platform is macOS, which reads Cmd for Ctrl. */
  mac: boolean;
};

export type GameMenuProps = GameMenuActions & {
  /** The game whose table the "Table" submenu sets up. */
  store: GameStore;
  /** The units distances are shown in, which the "Units" submenu sets. */
  units: UnitsStore;
  /** Whether the deployment is shown, which the "Table" submenu shows and sets. */
  showDeployment: ShowDeploymentStore;
  /** Returns the camera to the initial overview, after a table setup that changes the size. */
  onResetView: () => void;
  /** The current terrain card, which the "Table" submenu's "Terrain card…" shows and sets. */
  terrainCard: TerrainCardStore;
  /** Where the "Terrain card" dialog's dice are drawn from. */
  random: RandomSource;
  /** The stores the "Set up battle" wizard turns terrain mode on in. */
  terrainModes: TerrainModeStores;
  /** Whether the "Set up battle" wizard is open. */
  battleWizard: BattleWizardStore;
  /** The "Armies" panel, which "Armies…" opens in a Triumph! game. */
  armies: ArmiesStore;
};

function Submenu({ label, children }: { label: string; children: ReactNode }) {
  return (
    <DropdownMenuSub>
      <DropdownMenuSubTrigger>{label}</DropdownMenuSubTrigger>
      <DropdownMenuSubContent>{children}</DropdownMenuSubContent>
    </DropdownMenuSub>
  );
}

// req: file.menu, mat.menu, measure.units, theme.choice, setup.dialog, pack.hidden, shell.toolbar-menus, player.dialog
// req: army.panel, page.leave
/**
 * The "Game" toolbar menu: "New game", "Save game", "Load game…", "Players…" and, in Triumph!,
 * "Armies…", then the "Table", "Units" and "Theme" submenus, then "Home"; "Units" is left out
 * where the pack fixes the units.
 */
export function GameMenu(props: GameMenuProps) {
  const { onNewGame, onSaveGame, onLoadGame, onHome, mac, store, units } = props;
  const table = useTableMenu(props);
  const pack = usePack(store);
  const choosesUnits = pack.units === "choice";
  const [playersOpen, setPlayersOpen] = useState(false);
  return (
    <>
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger asChild>
          <ToolbarButton label="Game" icon={Menu} />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start">
          <DropdownMenuItem onSelect={onNewGame}>New game</DropdownMenuItem>
          <DropdownMenuItem onSelect={onSaveGame}>
            Save game
            <DropdownMenuShortcut>{shortcutHint("save", { mac })}</DropdownMenuShortcut>
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={onLoadGame}>
            Load game…
            <DropdownMenuShortcut>{shortcutHint("load", { mac })}</DropdownMenuShortcut>
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => setPlayersOpen(true)}>Players…</DropdownMenuItem>
          {pack.id === "triumph" && (
            <DropdownMenuItem onSelect={() => props.armies.show()}>Armies…</DropdownMenuItem>
          )}
          <Submenu label="Table">{table.items}</Submenu>
          {choosesUnits && (
            <Submenu label="Units">
              <UnitsRadioGroup units={units} />
            </Submenu>
          )}
          <Submenu label="Theme">
            <ThemeRadioGroup />
          </Submenu>
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={onHome}>Home</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      {table.dialog}
      <PlayersDialog open={playersOpen} onOpenChange={setPlayersOpen} store={store} />
    </>
  );
}
