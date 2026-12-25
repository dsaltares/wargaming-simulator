import type { Command } from "@wargaming/core/commands/command.ts";
import type { AddUnitStores } from "#/shell/add-unit.ts";

type AddsUnits = Extract<Command, { type: "table.paste" | "army.place" }>;

// req: battle.place-troops, army.place-button
/** Applies the command and makes the units it adds the only selection; returns whether it applied. */
export function dispatchUnits(
  { store, selection }: Pick<AddUnitStores, "store" | "selection">,
  command: AddsUnits,
): boolean {
  const { ok } = store.dispatch(command);
  if (ok) {
    const ids = command.args.units.map(({ unit }) => unit.id);
    selection.dispatch({ type: "pasted", selection: { kind: "units", ids } });
  }
  return ok;
}
