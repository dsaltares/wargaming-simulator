import { useInfiniteQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { Button } from "#/components/ui/button.tsx";
import { TRY_AGAIN } from "#/logic/lobby-refresh.ts";
import { type PastRow, pastListOf, rowToFocusAfterMore, SHOW_MORE } from "#/logic/past-games.ts";
import { LobbyQueryStatus } from "./lobby-query.tsx";
import { PageLayout } from "./page-layout.tsx";
import { useTrpc } from "./trpc-client.ts";

// req: past.list
/** Asked once each time the page opens, and never again by itself; an offline browser fails like the rest. */
const PAST_QUERY_OPTIONS = {
  retry: false,
  networkMode: "always",
  refetchOnMount: "always",
  refetchOnWindowFocus: false,
  refetchOnReconnect: false,
} as const;

function usePastGames() {
  return useInfiniteQuery(
    useTrpc().lobby.past.infiniteQueryOptions(
      {},
      { ...PAST_QUERY_OPTIONS, initialCursor: null, getNextPageParam: (last) => last.nextCursor },
    ),
  );
}

type PastQuery = ReturnType<typeof usePastGames>;

// req: past.list
function PastRowLink({ row }: { row: PastRow }) {
  return (
    <li>
      <Link
        to={row.path}
        className="grid gap-1 rounded-md border p-3 wrap-anywhere hover:bg-accent"
      >
        <span className="font-medium">{row.name}</span>
        <span className="text-muted-foreground text-sm">
          {row.pack} · {row.date}
        </span>
        <span className="text-sm">{row.result}</span>
        <span className="text-sm">{row.players}</span>
      </Link>
    </li>
  );
}

/** Focuses the link of row `index` of `list` once it is drawn. */
function useFocusRow(list: React.RefObject<HTMLUListElement | null>) {
  const [index, setIndex] = useState<number | null>(null);
  useEffect(() => {
    const link = index === null ? null : list.current?.children[index]?.querySelector("a");
    if (link) {
      link.focus();
      setIndex(null);
    }
  }, [index, list]);
  return setIndex;
}

// req: past.list
/** One page at a time: a click while one loads does nothing, and a failed one keeps the rows. */
function useShowMore(query: PastQuery, rowCount: number, focusRow: (index: number) => void) {
  return async () => {
    if (query.isFetchingNextPage) {
      return;
    }
    const loaded = await query.fetchNextPage({ cancelRefetch: false });
    const index = rowToFocusAfterMore({
      rowsBefore: rowCount,
      hasMore: loaded.hasNextPage,
      failed: loaded.isError,
    });
    if (index !== null) {
      focusRow(index);
    }
  };
}

function ShowMoreButton({ query, onClick }: { query: PastQuery; onClick: () => void }) {
  if (!query.hasNextPage) {
    return null;
  }
  return (
    <Button
      variant="outline"
      className="justify-self-center"
      aria-disabled={query.isFetchingNextPage}
      onClick={onClick}
    >
      {SHOW_MORE}
    </Button>
  );
}

/** Only for the first page: a later one is tried again with Show more. */
function TryAgainButton({ query }: { query: PastQuery }) {
  if (query.status !== "error" || query.data !== undefined) {
    return null;
  }
  const tryAgain = () => {
    if (!query.isFetching) {
      void query.refetch();
    }
  };
  return (
    <Button variant="outline" aria-disabled={query.isFetching} onClick={tryAgain}>
      {TRY_AGAIN}
    </Button>
  );
}

// req: past.list
export function PastGamesPage() {
  const query = usePastGames();
  const list = pastListOf(query.data?.pages);
  const listRef = useRef<HTMLUListElement>(null);
  const focusRow = useFocusRow(listRef);
  const showMore = useShowMore(query, list.rows.length, focusRow);
  return (
    <PageLayout>
      <h1 className="text-2xl font-semibold">Past games</h1>
      <LobbyQueryStatus error={query.error} retries={false} />
      <TryAgainButton query={query} />
      <div className="grid w-full max-w-xl gap-3 text-left">
        {list.empty !== null && <p className="text-muted-foreground">{list.empty}</p>}
        {list.rows.length > 0 && (
          <ul ref={listRef} aria-label="Past games" className="grid gap-2">
            {list.rows.map((row) => (
              <PastRowLink key={row.id} row={row} />
            ))}
          </ul>
        )}
        <ShowMoreButton query={query} onClick={() => void showMore()} />
      </div>
    </PageLayout>
  );
}
