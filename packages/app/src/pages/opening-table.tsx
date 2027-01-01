import { OPENING_TABLE } from "#/logic/table-access.ts";

// req: online.open
/** What a shared table's page reads, and tells a screen reader, until the table arrives. */
export function OpeningTable() {
  return (
    <main className="flex h-dvh w-full items-center justify-center bg-background p-6 text-foreground">
      <title>Wargaming Simulator</title>
      <p role="status">{OPENING_TABLE}</p>
    </main>
  );
}
