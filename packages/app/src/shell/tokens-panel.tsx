import type { GameStore } from "@wargaming/core/game-store.ts";
import { LOOSE_KINDS, type LooseToken } from "@wargaming/core/model/loose-tokens.ts";
import type { Unit } from "@wargaming/core/model/unit.ts";
import { MinusIcon, PlusIcon, XIcon } from "lucide-react";
import { useEffect, useId } from "react";
import { Button } from "#/components/ui/button.tsx";
import { LOOSE_CATALOG, looseTokenName } from "#/logic/loose-catalog.ts";
import { numberRow } from "#/logic/loose-panel.ts";
import { TOKEN_CATALOG } from "#/logic/token-catalog.ts";
import {
  showsWounds,
  type TokenRow,
  tokenRows,
  type WoundRow,
  woundRows,
} from "#/logic/token-panel.ts";
import type { CameraStore } from "#/renderer/camera-store.ts";
import { useGameUnits, useUnitStands } from "#/renderer/game-store-hooks.ts";
import { usePack } from "#/renderer/pack-hooks.ts";
import type { SelectionStore } from "#/renderer/selection-store.ts";
import { usePanelUnit, useSelectedLooseToken } from "#/renderer/selection-store-hooks.ts";
import type { TokensStore } from "#/renderer/tokens-store.ts";
import { addLooseAtFocus } from "./add-loose.ts";

type TokensPanelProps = {
  store: GameStore;
  selection: SelectionStore;
  tokens: TokensStore;
  camera: Pick<CameraStore, "getParams">;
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
        <KindGlyph colour={colour} glyph={glyph} />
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

// req: token.panel-wounds, token.panel-focus
/** A stand's wounds; the pointer over the row outlines the stand on the table. */
function WoundRowControls({
  row,
  store,
  tokens,
}: {
  row: WoundRow;
  store: GameStore;
  tokens: TokensStore;
}) {
  const id = useId();
  // A row unmounting under the pointer gets no pointerleave: let go of its stand then too.
  useEffect(
    () => () => {
      if (tokens.getState().focus === row.standId) {
        tokens.setFocus(null);
      }
    },
    [tokens, row.standId],
  );
  const setWounds = (wounds: number) =>
    store.dispatch({ type: "stand.set-wounds", args: { standId: row.standId, wounds } });
  return (
    <fieldset
      aria-labelledby={id}
      className="m-0 flex min-w-0 items-center gap-2 border-0 p-0"
      onPointerEnter={() => tokens.setFocus(row.standId)}
      onPointerLeave={() => tokens.setFocus(null)}
    >
      <span id={id} className="flex-1">
        {row.label}
      </span>
      <Button
        variant="outline"
        size="icon"
        aria-label={`Remove wound from ${row.label}`}
        disabled={!row.canRemove}
        onClick={() => setWounds(row.removeWounds)}
      >
        <MinusIcon />
      </Button>
      <output aria-labelledby={id} className="w-8 text-center tabular-nums">
        {row.wounds}
      </output>
      <Button
        variant="outline"
        size="icon"
        aria-label={`Add wound to ${row.label}`}
        disabled={!row.canAdd}
        onClick={() => setWounds(row.addWounds)}
      >
        <PlusIcon />
      </Button>
    </fieldset>
  );
}

function KindGlyph({ colour, glyph }: { colour: string; glyph: string }) {
  return (
    <svg viewBox="0 0 24 24" className="size-5 shrink-0" fill={colour} aria-hidden="true">
      <path d={glyph} />
    </svg>
  );
}

// req: loose.panel-number
/** The one selected token's name and a Number row lowering or raising its number. */
function LooseNumberRow({ token, store }: { token: LooseToken; store: GameStore }) {
  const id = useId();
  const row = numberRow(token);
  const setNumber = (number: number) =>
    store.dispatch({ type: "loose.set-number", args: { tokenId: token.id, number } });
  return (
    <div className="grid gap-2">
      <h4 className="font-medium">{looseTokenName(token)}</h4>
      <div className="flex items-center gap-2">
        <span id={id} className="flex-1">
          Number
        </span>
        <Button
          variant="outline"
          size="icon"
          aria-label="Lower number"
          disabled={!row.canLower}
          onClick={() => setNumber(row.lowerNumber)}
        >
          <MinusIcon />
        </Button>
        <output aria-labelledby={id} className="w-10 text-center tabular-nums">
          {row.number ?? "None"}
        </output>
        <Button
          variant="outline"
          size="icon"
          aria-label="Raise number"
          disabled={!row.canRaise}
          onClick={() => setNumber(row.raiseNumber)}
        >
          <PlusIcon />
        </Button>
      </div>
    </div>
  );
}

// req: loose.panel-add, loose.panel-number
/** A row per loose kind adding one at the camera's focus, then the selected token's number. */
function OnTheTable({ store, selection, camera }: TokensPanelProps) {
  const id = useId();
  const token = useSelectedLooseToken(selection, store);
  return (
    <section aria-labelledby={id} className="grid gap-3">
      <h3 id={id} className="font-medium">
        On the table
      </h3>
      {LOOSE_KINDS.map((kind) => {
        const { name, colour, glyph } = LOOSE_CATALOG[kind];
        return (
          <div key={kind} className="flex items-center gap-2">
            <KindGlyph colour={colour} glyph={glyph} />
            <span className="flex-1">{name}</span>
            <Button
              variant="outline"
              size="icon"
              aria-label={`Add ${name}`}
              onClick={() => addLooseAtFocus({ store, camera, selection }, kind)}
            >
              <PlusIcon />
            </Button>
          </div>
        );
      })}
      {token === null ? null : <LooseNumberRow token={token} store={store} />}
    </section>
  );
}

// req: token.panel, token.panel-close, token.panel-unit, token.panel-rows, token.panel-clear, token.panel-wounds, pack.tokens
/** The right-hand panel editing the panel unit's tokens, left of the dice panel when both are open. */
export function TokensPanel(props: TokensPanelProps) {
  const { store, selection, tokens } = props;
  const unit = usePanelUnit(selection, store);
  const pack = usePack(store);
  const rows = tokenRows(unit, useGameUnits(store), pack.tokens);
  const wounds = woundRows(useUnitStands(store, unit ?? undefined));
  return (
    <aside
      aria-label="Tokens"
      className="flex w-80 shrink-0 flex-col gap-4 overflow-y-auto border-l bg-background p-4 shadow-lg"
    >
      <div className="flex items-start gap-2">
        <div className="flex-1">
          {unit === null ? <p>{NO_UNIT_TEXT}</p> : <h2 className="font-medium">{unit.name}</h2>}
        </div>
        <Button variant="ghost" size="icon" aria-label="Close Tokens" onClick={tokens.toggle}>
          <XIcon />
        </Button>
      </div>
      <div className="grid gap-3">
        {rows.map((row) => (
          <TokenRowControls key={row.kind} row={row} unit={unit} store={store} />
        ))}
      </div>
      {showsWounds(wounds, { packWounds: pack.wounds }) ? (
        <section className="grid gap-3">
          <h3 className="font-medium">Wounds</h3>
          {wounds.map((row) => (
            <WoundRowControls key={row.standId} row={row} store={store} tokens={tokens} />
          ))}
        </section>
      ) : null}
      <OnTheTable {...props} />
    </aside>
  );
}
