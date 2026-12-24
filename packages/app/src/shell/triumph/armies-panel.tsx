import type { GameStore } from "@wargaming/core/game-store.ts";
import type { Seat } from "@wargaming/core/model/seat.ts";
import { XIcon } from "lucide-react";
import { useEffect, useId, useRef } from "react";
import { Button } from "#/components/ui/button.tsx";
import { type ArmyPart, type ArmySection, armyParts } from "#/logic/triumph/army-panel.ts";
import { useGame } from "#/renderer/game-store-hooks.ts";
import { type ArmiesStore, useScrollTo } from "#/renderer/triumph/armies-store.ts";

type ArmiesPanelProps = { store: GameStore; armies: ArmiesStore };

// req: army.panel-rows
function Section({ section }: { section: ArmySection }) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="grid gap-2">
      <h4 id={id} className="font-medium">
        {section.heading}
      </h4>
      <ul className="grid gap-2">
        {section.rows.map((row) => (
          <li key={row.standIds[0]} className="grid gap-0.5">
            <div className="flex items-center gap-2">
              <span className="flex-1">{row.name}</span>
              <span className="tabular-nums">{row.count}</span>
            </div>
            <p className="text-muted-foreground text-xs">{row.details}</p>
          </li>
        ))}
      </ul>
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
function Part({ part, armies }: { part: ArmyPart; armies: ArmiesStore }) {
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
      {part.kind === "none" ? <p>{part.text}</p> : <ArmyLines part={part} />}
    </section>
  );
}

function ArmyLines({ part }: { part: Extract<ArmyPart, { kind: "army" }> }) {
  return (
    <>
      {part.listName === undefined ? null : <p>{part.listName}</p>}
      {part.cards === undefined ? null : <p>{part.cards}</p>}
      <p>{part.onTable}</p>
      {part.sections.map((section) => (
        <Section key={section.place} section={section} />
      ))}
    </>
  );
}

const partKey = (seat: Seat) => `seat-${seat}`;

// req: army.panel, army.panel-army, army.panel-rows
/** The 320 px panel showing each player's army, where the Tokens panel goes. */
export function ArmiesPanel({ store, armies }: ArmiesPanelProps) {
  const parts = armyParts(useGame(store));
  return (
    <aside
      aria-label="Armies"
      className="flex w-80 shrink-0 flex-col gap-4 overflow-y-auto border-l bg-background p-4 shadow-lg"
    >
      <div className="flex items-start gap-2">
        <h2 className="flex-1 font-medium">Armies</h2>
        <Button variant="ghost" size="icon" aria-label="Close Armies" onClick={armies.toggle}>
          <XIcon />
        </Button>
      </div>
      {parts.map((part) => (
        <Part key={partKey(part.seat)} part={part} armies={armies} />
      ))}
    </aside>
  );
}
