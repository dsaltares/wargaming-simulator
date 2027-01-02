import type { RandomSource } from "@wargaming/core/dice-draw.ts";
import { Menu } from "lucide-react";
import { Fragment, type ReactNode, useState } from "react";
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
import { type GameMenuItem, gameMenuItems, separatesBefore } from "#/logic/game-menu-items.ts";
import { shortcutHint } from "#/logic/shortcut-hints.ts";
import type { TerrainModeStores } from "#/logic/terrain-mode.ts";
import type { AppliedStore } from "#/renderer/applied-store.ts";
import { usePack } from "#/renderer/pack-hooks.ts";
import type { ShowDeploymentStore } from "#/renderer/show-deployment-store.ts";
import type { ArmiesStore } from "#/renderer/triumph/armies-store.ts";
import type { BattleWizardStore } from "#/renderer/triumph/battle-wizard-store.ts";
import type { TerrainCardStore } from "#/renderer/triumph/terrain-card-store.ts";
import type { UnitsStore } from "#/renderer/units-store.ts";
import { PlayersDialog } from "./players-dialog.tsx";
import type { RollingStore } from "./rolling-store.ts";
import { useTableMenu } from "./table-menu.tsx";
import { ThemeRadioGroup } from "./theme-menu.tsx";
import { ToolbarButton } from "./toolbar-button.tsx";
import { UnitsRadioGroup } from "./units-menu.tsx";

export type GameMenuActions = {
  onNewGame: () => void;
  onSaveGame: () => void;
  onLoadGame: () => void;
  onHome: () => void;
  /** What "Game page" does; set only at a shared table, whose menu has no "New game" or "Load game…". */
  onGamePage?: () => void;
  /** What "Finish game…" does; set only at a shared table whose game can be finished. */
  onFinish?: () => void;
  /** What "Concede…" does; set only at a shared table whose game can be conceded. */
  onConcede?: () => void;
  /** Whether the platform is macOS, which reads Cmd for Ctrl. */
  mac: boolean;
};

export type GameMenuProps = GameMenuActions & {
  /** The game whose table the "Table" submenu sets up. */
  store: AppliedStore;
  /** The units distances are shown in, which the "Units" submenu sets. */
  units: UnitsStore;
  /** Whether the deployment is shown, which the "Table" submenu shows and sets. */
  showDeployment: ShowDeploymentStore;
  /** Returns the camera to the initial overview, after a table setup that changes the size. */
  onResetView: () => void;
  /** The current terrain card, which the "Table" submenu's "Terrain card…" shows and sets. */
  terrainCard: TerrainCardStore;
  /** Where the "Set up battle" wizard's layouts are drawn from. */
  random: RandomSource;
  /** Set at a shared table, where the dialogs' rolls can be slow to arrive. */
  rolling?: RollingStore;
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

type ItemsProps = GameMenuProps & { table: ReactNode; openPlayers: () => void };

function shortcutItem(label: string, onSelect: () => void, hint: string) {
  return (
    <DropdownMenuItem onSelect={onSelect}>
      {label}
      <DropdownMenuShortcut>{hint}</DropdownMenuShortcut>
    </DropdownMenuItem>
  );
}

function plainItem(label: string, onSelect: () => void) {
  return <DropdownMenuItem onSelect={onSelect}>{label}</DropdownMenuItem>;
}

// req: file.menu, online.menu
function itemOf(item: GameMenuItem, props: ItemsProps): ReactNode {
  const { mac } = props;
  switch (item) {
    case "Save game":
      return shortcutItem(item, props.onSaveGame, shortcutHint("save", { mac }));
    case "Load game…":
      return shortcutItem(item, props.onLoadGame, shortcutHint("load", { mac }));
    case "Table":
      return <Submenu label={item}>{props.table}</Submenu>;
    case "Units":
      return (
        <Submenu label={item}>
          <UnitsRadioGroup units={props.units} />
        </Submenu>
      );
    case "Theme":
      return (
        <Submenu label={item}>
          <ThemeRadioGroup />
        </Submenu>
      );
    default:
      return plainItem(item, selectOf(item, props));
  }
}

// req: result.menu
function selectOf(item: GameMenuItem, props: ItemsProps): () => void {
  switch (item) {
    case "New game":
      return props.onNewGame;
    case "Players…":
      return props.openPlayers;
    case "Armies…":
      return () => props.armies.show();
    case "Finish game…":
      return props.onFinish ?? (() => undefined);
    case "Concede…":
      return props.onConcede ?? (() => undefined);
    case "Game page":
      return props.onGamePage ?? (() => undefined);
    default:
      return props.onHome;
  }
}

// req: file.menu, mat.menu, measure.units, theme.choice, setup.dialog, pack.hidden, shell.toolbar-menus, player.dialog
// req: army.panel, page.leave, online.menu, result.menu
/**
 * The "Game" toolbar menu, with the items `gameMenuItems` lists: the "Table", "Units" and "Theme"
 * submenus, and at a shared table "Finish game…" and "Concede…" while the game can be finished.
 */
export function GameMenu(props: GameMenuProps) {
  const table = useTableMenu(props);
  const pack = usePack(props.store);
  const [playersOpen, setPlayersOpen] = useState(false);
  const items = gameMenuItems(pack, {
    online: props.onGamePage !== undefined,
    finish: props.onFinish !== undefined,
    concede: props.onConcede !== undefined,
  });
  const itemsProps = { ...props, table: table.items, openPlayers: () => setPlayersOpen(true) };
  return (
    <>
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger asChild>
          <ToolbarButton label="Game" icon={Menu} />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start">
          {items.map((item) => (
            <Fragment key={item}>
              {separatesBefore(items, item) && <DropdownMenuSeparator />}
              {itemOf(item, itemsProps)}
            </Fragment>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
      {table.dialog}
      <PlayersDialog open={playersOpen} onOpenChange={setPlayersOpen} store={props.store} />
    </>
  );
}
