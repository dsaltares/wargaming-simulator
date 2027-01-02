import type { GameId } from "@wargaming/core/model/game-id.ts";
import { newGameFor } from "@wargaming/core/new-game.ts";
import { nanoid } from "nanoid";
import { useState } from "react";
import { toast } from "sonner";
import { isMac } from "#/logic/platform.ts";
import type { ShowDeploymentStore } from "#/renderer/show-deployment-store.ts";
import type { AppStore } from "./app-store.ts";
import type { AppStores } from "./app-stores.ts";
import { DiscardDialog } from "./discard-dialog.tsx";
import {
  type GameActionStores,
  loadGame,
  newGame,
  requestReplace,
  saveGame,
} from "./game-actions.ts";
import type { GameMenuActions } from "./game-menu.tsx";
import { NewGameDialog } from "./new-game-dialog.tsx";

type GameMenuWiring = {
  game: GameMenuActions;
  newGameOpen: boolean;
  setNewGameOpen: (open: boolean) => void;
  onCreate: (game: GameId, setUpBattle: boolean) => void;
  onSave: () => void;
  onLoad: () => void;
  /** The replacing action waiting on "Discard unsaved changes?"; null with the dialog closed. */
  pending: (() => void) | null;
  onDiscard: () => void;
  onCancel: () => void;
};

// req: pack.new-dialog, pack.new-game, file.new-game, deploy.show
/** Starts a new game of `game`, showing its deployment when it has one. */
function createGame(stores: GameActionStores, showDeployment: ShowDeploymentStore, game: GameId) {
  const initial = newGameFor(game, nanoid);
  newGame(stores, initial);
  if (initial.deployment !== undefined) {
    showDeployment.setShown(true);
  }
}

// req: file.menu, file.save, file.load, file.new-game, file.unsaved, pack.new-dialog, pack.new-dialog-setup
// req: online.menu, result.menu
/**
 * What the "Game" menu, Ctrl+S and Ctrl+O do, and the discard and "New game" dialogs they may open;
 * "Create" opens the "Set up battle" wizard on the new game when asked to.
 */
export function useGameMenu(stores: AppStores): GameMenuWiring {
  const { files, platform, showDeployment, battleWizard } = stores;
  const [pending, setPending] = useState<(() => void) | null>(null);
  const [newGameOpen, setNewGameOpen] = useState(false);
  const askDiscard = (action: () => void) => setPending(() => action);
  const onSave = () => saveGame(stores.store, files);
  // After "Discard" the picker opens from the dialog's click handler: a user activation.
  // req: online.menu
  // At a shared table Ctrl+O does nothing, yet still keeps the browser's own open dialog away.
  const onLoad = stores.online
    ? () => undefined
    : () => requestReplace(stores.store, () => void loadGame(stores, files, toast), askDiscard);
  return {
    game: {
      onNewGame: () => requestReplace(stores.store, () => setNewGameOpen(true), askDiscard),
      onSaveGame: onSave,
      onLoadGame: onLoad,
      // req: page.leave
      onHome: stores.onHome,
      onGamePage: stores.online?.onGamePage,
      // req: result.menu
      onFinish: stores.online?.onFinish,
      onConcede: stores.online?.onConcede,
      mac: isMac(platform),
    },
    newGameOpen,
    setNewGameOpen,
    onCreate: (game, setUpBattle) => {
      createGame(stores, showDeployment, game);
      battleWizard.setOpen(setUpBattle);
    },
    onSave,
    onLoad,
    pending,
    onDiscard: () => {
      setPending(null);
      pending?.();
    },
    onCancel: () => setPending(null),
  };
}

// req: file.unsaved, pack.new-dialog
/** The "Discard unsaved changes?" and "New game" dialogs the "Game" menu opens. */
export function GameDialogs({ gameMenu, store }: { gameMenu: GameMenuWiring; store: AppStore }) {
  return (
    <>
      <DiscardDialog
        open={gameMenu.pending !== null}
        onDiscard={gameMenu.onDiscard}
        onCancel={gameMenu.onCancel}
      />
      <NewGameDialog
        open={gameMenu.newGameOpen}
        onOpenChange={gameMenu.setNewGameOpen}
        getState={store.getState}
        onCreate={gameMenu.onCreate}
      />
    </>
  );
}
