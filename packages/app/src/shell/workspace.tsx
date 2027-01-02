import { type ReactNode, useEffect, useRef } from "react";
import { Toaster } from "#/components/ui/sonner.tsx";
import { type DiceStore, useDiceOpen } from "#/renderer/dice-store.ts";
import { TableView } from "#/renderer/table-view.tsx";
import { useTokensOpen } from "#/renderer/tokens-store.ts";
import { useArmiesOpen } from "#/renderer/triumph/armies-store.ts";
import { useAddMenu } from "./add-menu-wiring.ts";
import type { AppStores } from "./app-stores.ts";
import { clipboardKeys } from "./clipboard-wiring.ts";
import { ConnectionStatus } from "./connection-status.tsx";
import { attachDiceDismiss } from "./dice-dismiss.ts";
import { DicePanel } from "./dice-panel.tsx";
import { useEditMenu } from "./edit-menu-wiring.ts";
import { GameDialogs, useGameMenu } from "./game-menu-wiring.tsx";
import { PlayersList } from "./players-list.tsx";
import { useRollingStore } from "./rolling-status.tsx";
import type { RollingStore } from "./rolling-store.ts";
import { TokensPanel } from "./tokens-panel.tsx";
import { Toolbar } from "./toolbar.tsx";
import { ArmiesPanel } from "./triumph/armies-panel.tsx";
import { DeploymentCard } from "./triumph/deployment-card.tsx";

// req: dice.panel-dismiss
/** The 3D view's landmark: while the Dice panel is open, a press on it or Escape closes the panel. */
function ViewLandmark({ dice, children }: { dice: DiceStore; children: ReactNode }) {
  const view = useRef<HTMLElement>(null);
  useEffect(() => {
    const element = view.current;
    return element === null ? undefined : attachDiceDismiss(element, window, dice).dispose;
  }, [dice]);
  return (
    <main ref={view} aria-label="3D view" className="absolute inset-0">
      {children}
    </main>
  );
}

// req: dice.panel, token.panel, army.panel
/** The Tokens or Armies panel, then the dice panel, each when open. */
function SidePanels({ stores, rolling }: { stores: AppStores; rolling?: RollingStore }) {
  const { store, selection, tokens, armies, dice, camera } = stores;
  const tokensOpen = useTokensOpen(tokens);
  const armiesOpen = useArmiesOpen(armies);
  const diceOpen = useDiceOpen(dice);
  return (
    <div className="pointer-events-auto flex">
      {tokensOpen ? (
        <TokensPanel store={store} selection={selection} tokens={tokens} camera={camera} />
      ) : null}
      {armiesOpen ? (
        <ArmiesPanel store={store} camera={camera} selection={selection} armies={armies} />
      ) : null}
      {diceOpen ? <DicePanel store={store} dice={dice} camera={camera} rolling={rolling} /> : null}
    </div>
  );
}

// req: online.presence, online.disconnected
/**
 * Over the 3D view: the side panels at the right, and left of them, at the bottom, the message
 * about a shared table's connection above its list of players.
 */
function OverView({ stores, rolling }: { stores: AppStores; rolling?: RollingStore }) {
  return (
    <div className="pointer-events-none absolute inset-0 flex">
      <div className="relative min-w-0 flex-1">
        {stores.online ? (
          <div className="pointer-events-none absolute inset-x-2 bottom-2 flex flex-col items-start gap-2">
            <ConnectionStatus online={stores.online} />
            <PlayersList online={stores.online} />
          </div>
        ) : null}
      </div>
      <SidePanels stores={stores} rolling={rolling} />
    </div>
  );
}

// req: shell.toolbar, dice.panel, token.panel, battle.card, battle.add, online.menu
/** The toolbar; below it the 3D view, the "Deployment" card, the side panels, the players, and its messages. */
export function Workspace({ stores }: { stores: AppStores }) {
  const { store } = stores;
  const gameMenu = useGameMenu(stores);
  const edit = useEditMenu(stores);
  const rolling = useRollingStore(stores);
  return (
    <div className="flex h-dvh w-full flex-col overflow-hidden">
      <Toolbar
        stores={stores}
        game={gameMenu.game}
        add={useAddMenu(stores)}
        edit={edit}
        rolling={rolling}
      />
      <div className="relative min-h-0 flex-1">
        <ViewLandmark dice={stores.dice}>
          <TableView
            {...stores}
            onSave={gameMenu.onSave}
            onLoad={gameMenu.onLoad}
            // req: select.all-keys
            onSelectAll={edit.select.onSelectAll}
            {...clipboardKeys(stores, edit.clipboard)}
          />
        </ViewLandmark>
        <DeploymentCard store={store} addUnit={stores.addUnit} armies={stores.armies} />
        <OverView stores={stores} rolling={rolling} />
      </div>
      {stores.online ? null : <GameDialogs gameMenu={gameMenu} store={store} />}
      <Toaster />
    </div>
  );
}
