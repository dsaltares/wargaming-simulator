import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Navigate, useLocation, useNavigate, useParams } from "react-router";
import { resultItemsOf } from "#/logic/game-menu-items.ts";
import { advancedLightingOf } from "#/logic/lighting-query.ts";
import {
  type Denial,
  gamePathOf,
  type OpenTable,
  retriesOpening,
  tableAccessOf,
} from "#/logic/table-access.ts";
import { retryDelay } from "#/logic/table-connection.ts";
import { BOUNCED_LIGHT } from "#/renderer/lighting/bounce-edge.ts";
import { SHADOW_MAP_SIZE } from "#/renderer/lighting/scene-lighting.tsx";
import { App } from "#/shell/app.tsx";
import { type OnlineTable, useResult } from "#/shell/online-table.ts";
import { openSharedStore, type SharedStore } from "#/shell/shared-store.ts";
import { useAuthClient, useUsername } from "./auth-context.tsx";
import { ConcedeDialog } from "./concede-dialog.tsx";
import { FinishGameDialog } from "./finish-game-dialog.tsx";
import { openLiveTable } from "./live-connection.ts";
import { useOpenTable } from "./open-table-context.tsx";
import { OpeningTable } from "./opening-table.tsx";
import { useTrpc } from "./trpc-client.ts";
import { type OpenResultDialog, useResultDialog } from "./use-result-dialog.ts";

// req: online.access
/** Without a session the page signs in and comes back; without a seat it shows the game's page. */
function useDenied(gameId: string): (denial: Denial) => void {
  const navigate = useNavigate();
  const { refetch } = useAuthClient().useSession();
  return (denial) => {
    if (denial === "signed-out") {
      void refetch();
    } else {
      void navigate(gamePathOf(gameId), { replace: true });
    }
  };
}

// req: online.open
// req: online.access
/** The game's shared store once its table arrives; leaving the page ends its connection. */
function useSharedStore(gameId: string, open: OpenTable, denied: (denial: Denial) => void) {
  const [store, setStore] = useState<SharedStore | null>(null);
  const onDenied = useRef(denied);
  onDenied.current = denied;
  useEffect(() => {
    const opening = new AbortController();
    let opened: SharedStore | undefined;
    const end = () => {
      opening.abort();
      opened?.dispose();
    };
    const connection = open(gameId, (denial) => {
      end();
      onDenied.current(denial);
    });
    openSharedStore({ connection, signal: opening.signal }).then(
      (shared) => {
        opened = shared;
        setStore(shared);
      },
      () => undefined,
    );
    return () => {
      end();
      setStore(null);
    };
  }, [gameId, open]);
  return store;
}

// req: result.menu
/** "Finish game…" and "Concede…", each there only while the players the server last sent and the result allow it. */
function useResultItems(
  store: SharedStore,
  start: OpenResultDialog,
): Pick<OnlineTable, "onFinish" | "onConcede"> {
  const presence = useSyncExternalStore(store.subscribe, store.getPresence);
  const result = useResult(store);
  const players = presence.players.map(({ username }) => username);
  const { finish, concede } = resultItemsOf(players, result);
  return {
    onFinish: finish ? () => start("finish", players) : undefined,
    onConcede: concede ? () => start("concede", players) : undefined,
  };
}

// req: online.open
// req: online.share
// req: online.menu
// req: online.solo-apart
// req: online.presence
// req: result.menu
/**
 * The same table as `/play`, over the shared store: no autosave, and the choices kept in the browser stay as they are.
 * The result dialogs sit beside it; the table hears of the result through its own connection.
 */
function SharedApp({ gameId, store }: { gameId: string; store: SharedStore }) {
  const { search } = useLocation();
  const navigate = useNavigate();
  const me = useUsername();
  const dialogs = useResultDialog();
  const resultItems = useResultItems(store, dialogs.start);
  const advancedLighting = advancedLightingOf(search);
  return (
    <>
      <App
        store={store}
        online={{
          onMessage: store.onMessage,
          subscribe: store.subscribe,
          getPresence: store.getPresence,
          getConnection: store.getConnection,
          getResult: store.getResult,
          onResult: store.onResult,
          me,
          onGamePage: () => void navigate(gamePathOf(gameId)),
          ...resultItems,
        }}
        clipboard={window.localStorage}
        enableAdvancedLighting={advancedLighting}
        shadowMapSize={advancedLighting ? SHADOW_MAP_SIZE : undefined}
        bouncedLight={advancedLighting ? BOUNCED_LIGHT : undefined}
        onHome={() => void navigate("/")}
      />
      <FinishGameDialog id={gameId} {...dialogs.propsOf("finish")} />
      <ConcedeDialog id={gameId} {...dialogs.propsOf("concede")} />
    </>
  );
}

// req: online.open
function SharedTable({ gameId, open }: { gameId: string; open: OpenTable }) {
  const store = useSharedStore(gameId, open, useDenied(gameId));
  return store === null ? <OpeningTable /> : <SharedApp gameId={gameId} store={store} />;
}

// req: online.open
// req: online.access
/** `lobby.game` is asked first, and again until it answers, so that visitors go to the game's page. */
export default function SharedTablePage() {
  const gameId = useParams().id ?? "";
  const open = useOpenTable() ?? openLiveTable;
  const { refetch } = useAuthClient().useSession();
  const { data, error } = useQuery(
    useTrpc().lobby.game.queryOptions(
      { id: gameId },
      {
        retry: (_failures, failure) => retriesOpening(failure),
        retryDelay,
        networkMode: "always",
        refetchOnWindowFocus: false,
      },
    ),
  );
  const signedOut = !retriesOpening(error);
  useEffect(() => {
    if (signedOut) {
      void refetch();
    }
  }, [signedOut, refetch]);
  switch (tableAccessOf(data)) {
    case "opening":
      return <OpeningTable />;
    case "game-page":
      return <Navigate to={gamePathOf(gameId)} replace />;
    case "table":
      return <SharedTable gameId={gameId} open={open} />;
  }
}
