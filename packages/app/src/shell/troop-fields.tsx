import type { Look } from "@wargaming/core/model/look.ts";
import { Fragment, useId } from "react";
import { Button } from "#/components/ui/button.tsx";
import { Checkbox } from "#/components/ui/checkbox.tsx";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "#/components/ui/dropdown-menu.tsx";
import { Label } from "#/components/ui/label.tsx";
import {
  ARMY_COLOURS,
  type AtlasTile,
  TRIUMPH_ATLAS_PATH,
  TRIUMPH_ATLAS_SIZE,
  TRIUMPH_FLATS,
  type TriumphFlat,
  triumphFlat,
  triumphLookId,
} from "#/logic/triumph-flats.ts";
import type { UnitFormFields } from "#/logic/unit-form.ts";
import { BASE_PRESETS } from "./base-presets.ts";

// Prototype: pick a Triumph! troop type for a new unit's stands, and the army colour.

export type TroopChoice = { flatId: string | null; colour: string; general: boolean };

export const NO_TROOP: TroopChoice = {
  flatId: null,
  colour: ARMY_COLOURS[0]?.colour ?? "#e5323a",
  general: false,
};

const SIZE_GROUPS = [...new Set(TRIUMPH_FLATS.map(sizeLabel))];

function sizeLabel({ width, depth }: TriumphFlat): string {
  return `${width} × ${depth} mm`;
}

/** The Base fields that match the flat's base: its preset, or a custom rectangle. */
export function baseFieldsFor(flat: TriumphFlat): Partial<UnitFormFields> {
  const preset = BASE_PRESETS.find(
    ({ base }) => base.shape === "rect" && base.width === flat.width && base.depth === flat.depth,
  );
  return preset === undefined
    ? { base: "custom", shape: "rect", width: String(flat.width), depth: String(flat.depth) }
    : { base: preset.base };
}

/** The looks a chosen troop type gives the unit's stands. */
export function troopLooks(choice: TroopChoice): { troop: Look; general?: Look } | undefined {
  const flat = choice.flatId === null ? undefined : triumphFlat(choice.flatId);
  if (flat === undefined) {
    return undefined;
  }
  const troop = { id: triumphLookId(flat, false), colour: choice.colour };
  return choice.general && flat.general !== undefined
    ? { troop, general: { id: triumphLookId(flat, true), colour: choice.colour } }
    : { troop };
}

function FlatPreview({ tile, colour }: { tile: AtlasTile; colour: string }) {
  const scale = 160 / tile.w;
  return (
    <div
      aria-hidden
      className="shrink-0 rounded-sm border"
      style={{
        width: tile.w * scale,
        height: tile.h * scale,
        backgroundColor: colour,
        backgroundImage: `url(${import.meta.env.BASE_URL}${TRIUMPH_ATLAS_PATH})`,
        backgroundSize: `${TRIUMPH_ATLAS_SIZE.width * scale}px ${TRIUMPH_ATLAS_SIZE.height * scale}px`,
        backgroundPosition: `${-tile.x * scale}px ${-tile.y * scale}px`,
      }}
    />
  );
}

export function TroopFields({
  value,
  onChange,
}: {
  value: TroopChoice;
  onChange: (choice: TroopChoice, flat: TriumphFlat | undefined) => void;
}) {
  const id = useId();
  const flat = value.flatId === null ? undefined : triumphFlat(value.flatId);
  const tile = value.general ? (flat?.general ?? flat?.tile) : flat?.tile;
  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>Troop type (Triumph!)</Label>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button id={id} type="button" variant="outline" className="justify-start">
            {flat === undefined ? "None" : flat.name}
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="max-h-80 overflow-y-auto">
          <DropdownMenuItem onSelect={() => onChange({ ...value, flatId: null }, undefined)}>
            None
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          {SIZE_GROUPS.map((group) => (
            <Fragment key={group}>
              <DropdownMenuLabel>{group}</DropdownMenuLabel>
              <DropdownMenuGroup>
                {TRIUMPH_FLATS.filter((candidate) => sizeLabel(candidate) === group).map(
                  (candidate) => (
                    <DropdownMenuItem
                      key={candidate.id}
                      onSelect={() => onChange({ ...value, flatId: candidate.id }, candidate)}
                    >
                      {candidate.name}
                    </DropdownMenuItem>
                  ),
                )}
              </DropdownMenuGroup>
            </Fragment>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
      {flat === undefined || tile === undefined ? null : (
        <div className="flex items-start gap-4">
          <FlatPreview tile={tile} colour={value.colour} />
          <div className="grid gap-2">
            <fieldset className="flex flex-wrap gap-1" aria-label="Army colour">
              {ARMY_COLOURS.map(({ name, colour }) => (
                <button
                  key={colour}
                  type="button"
                  aria-pressed={value.colour === colour}
                  aria-label={name}
                  title={name}
                  className="size-5 rounded-full border-2 aria-pressed:border-foreground"
                  style={{ backgroundColor: colour }}
                  onClick={() => onChange({ ...value, colour }, flat)}
                />
              ))}
            </fieldset>
            {flat.general === undefined ? null : (
              <Label className="font-normal">
                <Checkbox
                  checked={value.general}
                  onCheckedChange={(checked) =>
                    onChange({ ...value, general: checked === true }, flat)
                  }
                />
                First stand is the general
              </Label>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
