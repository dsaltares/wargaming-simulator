import type { Seat } from "@wargaming/core/model/seat.ts";
import { XIcon } from "lucide-react";
import { useEffect, useId, useRef } from "react";
import { flushSync } from "react-dom";
import { Button } from "#/components/ui/button.tsx";
import {
  type ArmyPart,
  type ArmyRow,
  type ArmySection,
  armyParts,
  chosenIn,
  rowKey,
  victoryText,
} from "#/logic/triumph/army-panel.ts";
import { useGame } from "#/renderer/game-store-hooks.ts";
import { type ArmiesStore, useChosen, useScrollTo } from "#/renderer/triumph/armies-store.ts";
import type { AddUnitStores, WarningAddStores } from "#/shell/add-unit.ts";
import { ChoiceButtons } from "./armies-choice.tsx";

type ArmiesPanelProps = WarningAddStores & { armies: ArmiesStore };

type RowChooserProps = { row: ArmyRow; armies: ArmiesStore; detailsId: string };

// req: army.choose
/**
 * The number chosen in a reserve's row and its "−", "+" and "All", named after the row. A button
 * that disables itself hands the focus to "−" or "+", so that the keyboard stays on the row.
 */
function RowChooser({ row, armies, detailsId }: RowChooserProps) {
  const count = chosenIn(useChosen(armies), row);
  const fewer = useRef<HTMLButtonElement>(null);
  const more = useRef<HTMLButtonElement>(null);
  const choose = (next: number) => {
    // The button to focus is disabled until the new number renders.
    flushSync(() => armies.choose(rowKey(row), next));
    if (next === 0) {
      more.current?.focus();
    } else if (next === row.count) {
      fewer.current?.focus();
    }
  };
  const buttons = [
    { text: "−", label: `One fewer ${row.name}`, next: count - 1, ref: fewer, off: count === 0 },
    {
      text: "+",
      label: `One more ${row.name}`,
      next: count + 1,
      ref: more,
      off: count === row.count,
    },
    { text: "All", label: `All ${row.name}`, next: row.count, ref: null, off: count === row.count },
  ];
  return (
    <div className="flex items-center gap-1">
      <output
        aria-label={`${row.name} chosen`}
        aria-describedby={detailsId}
        className="flex-1 text-xs"
      >
        {count} chosen
      </output>
      {buttons.map(({ text, label, next, ref, off }) => (
        <Button
          key={text}
          ref={ref}
          variant="outline"
          size="sm"
          aria-label={label}
          aria-describedby={detailsId}
          disabled={off}
          onClick={() => choose(next)}
        >
          {text}
        </Button>
      ))}
    </div>
  );
}

// req: army.aside-button, army.lost-section
/** "Back to reserve" under a set aside, garrison or lost row: its first stand goes back to the reserve. */
function BackToReserve({
  row,
  store,
  detailsId,
}: Omit<RowProps, "armies"> & { detailsId: string }) {
  return (
    <Button
      variant="outline"
      size="sm"
      className="justify-self-start"
      aria-label={`Back to reserve: ${row.name}`}
      aria-describedby={detailsId}
      onClick={() =>
        store.dispatch({
          type: "army.set-place",
          args: { standIds: row.standIds.slice(0, 1), place: "reserve" },
        })
      }
    >
      Back to reserve
    </Button>
  );
}

// req: army.lost-section
/** "Remove" under a lost camp's row: one `army.discard` with the camp. */
function RemoveLostCamp({
  row,
  store,
  detailsId,
}: Omit<RowProps, "armies"> & { detailsId: string }) {
  return (
    <Button
      variant="outline"
      size="sm"
      className="justify-self-start"
      aria-label={`Remove: ${row.name}`}
      aria-describedby={detailsId}
      onClick={() =>
        store.dispatch({ type: "army.discard", args: { standIds: row.standIds.slice(0, 1) } })
      }
    >
      Remove
    </Button>
  );
}

type RowProps = { row: ArmyRow; armies: ArmiesStore; store: AddUnitStores["store"] };

// req: army.choose, army.aside-button, army.lost-section
function RowButtons({ row, armies, store, detailsId }: RowProps & { detailsId: string }) {
  switch (row.button) {
    case "choose":
      return <RowChooser row={row} armies={armies} detailsId={detailsId} />;
    case "back-to-reserve":
      return <BackToReserve row={row} store={store} detailsId={detailsId} />;
    case "remove":
      return <RemoveLostCamp row={row} store={store} detailsId={detailsId} />;
  }
}

// req: army.panel-rows, army.choose, army.aside-button, army.garrison-button, army.lost-section
function Row({ row, armies, store }: RowProps) {
  const detailsId = useId();
  return (
    <li className="grid gap-0.5">
      <div className="flex items-center gap-2">
        <span className="flex-1">{row.name}</span>
        <span className="tabular-nums">{row.count}</span>
      </div>
      {row.camp === undefined ? null : <p className="text-xs">{row.camp}</p>}
      <p id={detailsId} className="text-muted-foreground text-xs">
        {row.details}
      </p>
      {row.support === undefined ? null : <p className="text-xs">{row.support}</p>}
      <RowButtons row={row} armies={armies} store={store} detailsId={detailsId} />
    </li>
  );
}

type SectionProps = {
  section: ArmySection;
  seat: Seat;
  stores: WarningAddStores;
  armies: ArmiesStore;
};

// req: army.panel-rows, army.choose
function Section({ section, seat, stores, armies }: SectionProps) {
  const id = useId();
  const choosing = section.place === "reserve";
  return (
    <section aria-labelledby={id} className="grid gap-2">
      <h4 id={id} className="font-medium">
        {section.heading}
      </h4>
      <ul className="grid gap-2">
        {section.rows.map((row) => (
          <Row key={rowKey(row)} row={row} armies={armies} store={stores.store} />
        ))}
      </ul>
      {choosing ? (
        <ChoiceButtons rows={section.rows} seat={seat} stores={stores} armies={armies} />
      ) : null}
    </section>
  );
}

// req: army.card
/** Scrolls the panel alone, not the page around it, so the part starts at its top. */
function scrollPanelTo(part: HTMLElement): void {
  const panel = part.closest("aside");
  if (panel !== null) {
    panel.scrollTop += part.getBoundingClientRect().top - panel.getBoundingClientRect().top;
  }
}

// req: army.panel-army, army.card
/** A player's part; it scrolls into view when the store asks for its seat. */
function Part({
  part,
  stores,
  armies,
}: {
  part: ArmyPart;
  stores: WarningAddStores;
  armies: ArmiesStore;
}) {
  const id = useId();
  const ref = useRef<HTMLElement>(null);
  const scrollTo = useScrollTo(armies);
  useEffect(() => {
    if (scrollTo === part.seat && ref.current !== null) {
      scrollPanelTo(ref.current);
      armies.scrolled();
    }
  }, [scrollTo, part.seat, armies]);
  return (
    <section ref={ref} aria-labelledby={id} className="grid gap-3">
      <h3 id={id} className="font-semibold">
        {part.name}
      </h3>
      {part.kind === "none" ? (
        <p>{part.text}</p>
      ) : (
        <ArmyLines part={part} stores={stores} armies={armies} />
      )}
    </section>
  );
}

type ArmyLinesProps = {
  part: Extract<ArmyPart, { kind: "army" }>;
  stores: WarningAddStores;
  armies: ArmiesStore;
};

function ArmyLines({ part, stores, armies }: ArmyLinesProps) {
  return (
    <>
      {part.listName === undefined ? null : <p>{part.listName}</p>}
      {part.cards === undefined ? null : <p>{part.cards}</p>}
      <p>{part.onTable}</p>
      {part.sections.map((section) => (
        <Section
          key={section.place}
          section={section}
          seat={part.seat}
          stores={stores}
          armies={armies}
        />
      ))}
    </>
  );
}

// req: army.victory
/** A live region announces only changes inside it, so it is there, out of the layout, while empty. */
function Victory({ text }: { text: string | undefined }) {
  return (
    <output aria-label="Victory condition" className="font-medium empty:sr-only">
      {text}
    </output>
  );
}

const partKey = (seat: Seat) => `seat-${seat}`;

// req: army.panel, army.panel-army, army.panel-rows, army.choose, army.victory
/** The 320 px panel showing each player's army, where the Tokens panel goes. */
export function ArmiesPanel({ armies, ...stores }: ArmiesPanelProps) {
  const game = useGame(stores.store);
  const parts = armyParts(game);
  const victory = victoryText(game);
  return (
    <aside
      aria-label="Armies"
      className="flex w-80 shrink-0 flex-col gap-4 overflow-y-auto wrap-anywhere border-l bg-background p-4 shadow-lg"
    >
      <div className="flex items-start gap-2">
        <h2 className="flex-1 font-medium">Armies</h2>
        <Button variant="ghost" size="icon" aria-label="Close Armies" onClick={armies.toggle}>
          <XIcon />
        </Button>
      </div>
      <Victory text={victory} />
      {parts.map((part) => (
        <Part key={partKey(part.seat)} part={part} stores={stores} armies={armies} />
      ))}
    </aside>
  );
}
