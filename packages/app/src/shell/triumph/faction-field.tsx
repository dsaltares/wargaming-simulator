import { armyList, type Faction } from "@wargaming/core/triumph/army-lists.ts";
import { CheckIcon, ChevronsUpDownIcon } from "lucide-react";
import { useState } from "react";
import { Button } from "#/components/ui/button.tsx";
import {
  Command,
  CommandEmpty,
  CommandInput,
  CommandItem,
  CommandList,
} from "#/components/ui/command.tsx";
import { Popover, PopoverContent, PopoverTrigger } from "#/components/ui/popover.tsx";
import { cn } from "#/lib/utils.ts";
import { listLabel, listSummary, searchLists, searchWords } from "#/logic/triumph/factions.ts";

const NO_FACTION = "No faction";
const NO_FACTION_VALUE = "none";

type FactionFieldProps = {
  value: Faction | undefined;
  onChange: (faction: Faction | undefined) => void;
};

function factionLabel(faction: Faction | undefined): string {
  const list = faction === undefined ? undefined : armyList(faction);
  return list === undefined ? NO_FACTION : listLabel(list);
}

// req: faction.field
/** Faction: a button reading the player's list, opening a searchable list of every army list. */
export function FactionField({ value, onChange }: FactionFieldProps) {
  const [open, setOpen] = useState(false);
  const label = factionLabel(value);
  const choose = (faction: Faction | undefined) => {
    onChange(faction);
    setOpen(false);
  };
  // `modal` keeps the wheel scrolling the list while it sits above the modal dialog.
  return (
    <Popover open={open} onOpenChange={setOpen} modal>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          role="combobox"
          aria-label="Faction"
          aria-expanded={open}
          title={label}
          className="w-52 shrink-0 justify-between font-normal"
        >
          <span className="truncate">{label}</span>
          <ChevronsUpDownIcon className="opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-96 p-0">
        <FactionList value={value} choose={choose} />
      </PopoverContent>
    </Popover>
  );
}

// req: faction.field, faction.search
/** The search box, then "No faction" while nothing is typed, then the lists that match. */
function FactionList({
  value,
  choose,
}: {
  value: Faction | undefined;
  choose: (faction: Faction | undefined) => void;
}) {
  const [search, setSearch] = useState("");
  const typed = searchWords(search).length > 0;
  return (
    <Command
      shouldFilter={false}
      defaultValue={value ?? NO_FACTION_VALUE}
      label="Search army lists"
    >
      <CommandInput value={search} onValueChange={setSearch} />
      <CommandList>
        <CommandEmpty>No army list matches.</CommandEmpty>
        {typed ? null : (
          <FactionItem
            value={NO_FACTION_VALUE}
            label={NO_FACTION}
            chosen={value === undefined}
            onSelect={() => choose(undefined)}
          />
        )}
        {searchLists(search).map((list) => (
          <FactionItem
            key={list.id}
            value={list.id}
            label={listLabel(list)}
            chosen={list.id === value}
            onSelect={() => choose(list.id)}
          />
        ))}
      </CommandList>
    </Command>
  );
}

type FactionItemProps = { value: string; label: string; chosen: boolean; onSelect: () => void };

function FactionItem({ value, label, chosen, onSelect }: FactionItemProps) {
  return (
    <CommandItem value={value} onSelect={onSelect}>
      <CheckIcon className={cn(chosen ? "opacity-100" : "opacity-0")} />
      {label}
    </CommandItem>
  );
}

// req: faction.summary
/** The chosen list's invasion, maneuver and home lines; nothing without a faction. */
export function FactionSummary({ value }: { value: Faction | undefined }) {
  const list = value === undefined ? undefined : armyList(value);
  if (list === undefined) {
    return null;
  }
  return (
    <div className="grid text-muted-foreground text-sm">
      {listSummary(list).map((line) => (
        <p key={line}>{line}</p>
      ))}
    </div>
  );
}
