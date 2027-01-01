import { type ReactNode, useEffect, useRef } from "react";
import { Toaster } from "#/components/ui/sonner.tsx";
import { type DiceStore, useDiceOpen } from "#/renderer/dice-store.ts";
import { TableView } from "#/renderer/table-view.tsx";
import { useTokensOpen } from "#/renderer/tokens-store.ts";
import { useArmiesOpen } from "#/renderer/triumph/armies-store.ts";
import { useAddMenu } from "./add-menu-wiring.ts";
import type { AppStores } from "./app-stores.ts";
import { clipboardKeys } from "./clipboard-wiring.ts";
import { attachDiceDismiss } from "./dice-dismiss.ts";
import { DicePanel } from "./dice-panel.tsx";
import { useEditMenu } from "./edit-menu-wiring.ts";
import { GameDialogs, useGameMenu } from "./game-menu-wiring.tsx";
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
/** Over the 3D view's right side: the Tokens or Armies panel, then the dice panel, each when open. */
function SidePanels({ stores }: { stores: AppStores }) {
  const { store, selection, tokens, armies, dice, camera, random } = stores;
  const tokensOpen = useTokensOpen(tokens);
  const armiesOpen = useArmiesOpen(armies);
  const diceOpen = useDiceOpen(dice);
  return (
    <div className="absolute inset-y-0 right-0 flex">
      {tokensOpen ? (
        <TokensPanel store={store} selection={selection} tokens={tokens} camera={camera} />
      ) : null}
      {armiesOpen ? (
        <ArmiesPanel store={store} camera={camera} selection={selection} armies={armies} />
      ) : null}
      {diceOpen ? <DicePanel store={store} dice={dice} camera={camera} random={random} /> : null}
    </div>
  );
}

// req: shell.toolbar, dice.panel, token.panel, battle.card, battle.add, online.menu
/** The toolbar; below it the 3D view, the "Deployment" card, the side panels, and its messages. */
export function Workspace({ stores }: { stores: AppStores }) {
  const { store } = stores;
  const gameMenu = useGameMenu(stores);
  const edit = useEditMenu(stores);
  return (
    <div className="flex h-dvh w-full flex-col overflow-hidden">
      <Toolbar stores={stores} game={gameMenu.game} add={useAddMenu(stores)} edit={edit} />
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
        <SidePanels stores={stores} />
      </div>
      {stores.online ? null : <GameDialogs gameMenu={gameMenu} store={store} />}
      <Toaster />
    </div>
  );
}
