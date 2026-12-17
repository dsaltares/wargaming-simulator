import type { GameStore } from "@wargaming/core/game-store.ts";
import type { Unit } from "@wargaming/core/model/unit.ts";
import { MinusIcon, PlusIcon } from "lucide-react";
import { useId } from "react";
import { Button } from "#/components/ui/button.tsx";
import { TOKEN_CATALOG } from "#/logic/token-catalog.ts";
import { type TokenRow, tokenRows } from "#/logic/token-panel.ts";
import { useGameUnits } from "#/renderer/game-store-hooks.ts";
import type { SelectionStore } from "#/renderer/selection-store.ts";
import { usePanelUnit } from "#/renderer/selection-store-hooks.ts";

type TokensPanelProps = {
  store: GameStore;
  selection: SelectionStore;
};

const NO_UNIT_TEXT = "Select one unit to edit its tokens.";

// req: token.panel-rows, token.panel-clear
function TokenRowControls({
  row,
  unit,
  store,
}: {
  row: TokenRow;
  unit: Unit | null;
  store: GameStore;
}) {
  const id = useId();
  const { name, colour, glyph } = TOKEN_CATALOG[row.kind];
  const setToken = (count: number) =>
    unit &&
    store.dispatch({ type: "unit.set-token", args: { unitId: unit.id, kind: row.kind, count } });
  return (
    <div className="grid gap-1">
      <div className="flex items-center gap-2">
        <svg viewBox="0 0 24 24" className="size-5 shrink-0" fill={colour} aria-hidden="true">
          <path d={glyph} />
        </svg>
        <span id={id} className="flex-1">
          {name}
        </span>
        <Button
          variant="outline"
          size="icon"
          aria-label={`Remove ${name}`}
          disabled={!row.canRemove}
          onClick={() => setToken(row.removeCount)}
        >
          <MinusIcon />
        </Button>
        <output aria-labelledby={id} className="w-8 text-center tabular-nums">
          {row.count}
        </output>
        <Button
          variant="outline"
          size="icon"
          aria-label={`Add ${name}`}
          disabled={!row.canAdd}
          onClick={() => setToken(row.addCount)}
        >
          <PlusIcon />
        </Button>
      </div>
      <Button
        variant="ghost"
        size="sm"
        className="justify-start"
        disabled={!row.canClear}
        onClick={() => store.dispatch({ type: "tokens.clear", args: { kind: row.kind } })}
      >
        {`Clear ${name} from all units`}
      </Button>
    </div>
  );
}

// req: token.panel, token.panel-unit, token.panel-rows, token.panel-clear
/** The right-hand panel editing the panel unit's tokens, left of the dice panel when both are open. */
export function TokensPanel({ store, selection }: TokensPanelProps) {
  const unit = usePanelUnit(selection, store);
  const rows = tokenRows(unit, useGameUnits(store));
  return (
    <aside
      aria-label="Tokens"
      className="flex w-80 shrink-0 flex-col gap-4 overflow-y-auto border-l bg-background p-4"
    >
      {unit === null ? <p>{NO_UNIT_TEXT}</p> : <h2 className="font-medium">{unit.name}</h2>}
      <div className="grid gap-3">
        {rows.map((row) => (
          <TokenRowControls key={row.kind} row={row} unit={unit} store={store} />
        ))}
      </div>
    </aside>
  );
}
