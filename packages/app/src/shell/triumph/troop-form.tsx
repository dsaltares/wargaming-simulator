import type { Player } from "@wargaming/core/model/players.ts";
import type { CampKindId } from "@wargaming/core/triumph/camp.ts";
import type { TroopTypeId } from "@wargaming/core/triumph/troop.ts";
import { useId } from "react";
import { Button } from "#/components/ui/button.tsx";
import { Checkbox } from "#/components/ui/checkbox.tsx";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "#/components/ui/dropdown-menu.tsx";
import { Label } from "#/components/ui/label.tsx";
import { seatColour } from "#/logic/player-field.ts";
import { CAMPS } from "#/logic/triumph/camps.ts";
import {
  choiceName,
  previewArt,
  type TroopFormErrors,
  type TroopFormFields,
} from "#/logic/triumph/troop-form.ts";
import { TROOPS, type TroopGroup } from "#/logic/triumph/troops.ts";
import { PlayerField } from "#/shell/player-field.tsx";
import { TextField } from "#/shell/unit-form-fields.tsx";

type TroopFieldsProps = {
  fields: TroopFormFields;
  errors: TroopFormErrors;
  onChange: (changes: Partial<TroopFormFields>) => void;
  /** The game's players, in order. */
  players: readonly Player[];
  /** The pack's troop types, in order. */
  troops: readonly TroopTypeId[];
  /** The pack's camps, in order. */
  camps: readonly CampKindId[];
};

/** The types in runs of one group each. */
function groupRuns(troops: readonly TroopTypeId[]): { group: TroopGroup; types: TroopTypeId[] }[] {
  const runs: { group: TroopGroup; types: TroopTypeId[] }[] = [];
  for (const type of troops) {
    const { group } = TROOPS[type];
    const last = runs.at(-1);
    if (last?.group === group) {
      last.types.push(type);
    } else {
      runs.push({ group, types: [type] });
    }
  }
  return runs;
}

// req: pack.add-unit
/** Troop type: the pack's types under their groups' names, then its camps under "Camps". */
function TroopTypePicker({ fields, onChange, troops, camps }: TroopFieldsProps) {
  const id = useId();
  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>Troop type</Label>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button id={id} type="button" variant="outline" className="justify-start">
            {choiceName(fields.choice)}
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="max-h-80 overflow-y-auto">
          {groupRuns(troops).map(({ group, types }) => (
            <DropdownMenuGroup key={group}>
              <DropdownMenuLabel>{group}</DropdownMenuLabel>
              {types.map((type) => (
                <DropdownMenuItem
                  key={type}
                  onSelect={() => onChange({ choice: { kind: "troop", type } })}
                >
                  {TROOPS[type].name}
                </DropdownMenuItem>
              ))}
            </DropdownMenuGroup>
          ))}
          <CampGroup camps={camps} onChange={onChange} />
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

// req: pack.add-unit
function CampGroup({ camps, onChange }: Pick<TroopFieldsProps, "camps" | "onChange">) {
  return camps.length === 0 ? null : (
    <DropdownMenuGroup>
      <DropdownMenuLabel>Camps</DropdownMenuLabel>
      {camps.map((camp) => (
        <DropdownMenuItem key={camp} onSelect={() => onChange({ choice: { kind: "camp", camp } })}>
          {CAMPS[camp].name}
        </DropdownMenuItem>
      ))}
    </DropdownMenuGroup>
  );
}

// req: pack.add-unit
function GeneralField({ fields, onChange }: TroopFieldsProps) {
  const id = useId();
  return (
    <Label htmlFor={id} className="font-normal">
      <Checkbox
        id={id}
        checked={fields.general}
        onCheckedChange={(checked) => onChange({ general: checked === true })}
      />
      First stand is the general
    </Label>
  );
}

// req: troop.preview, camp.preview
/** The art on the chosen player's colour. */
function TroopPreview({ fields, players }: TroopFieldsProps) {
  const { src, alt } = previewArt(fields);
  return (
    <img
      src={src}
      alt={alt}
      className="mx-auto h-24 w-auto rounded-sm"
      style={{ backgroundColor: seatColour(players, fields.player) }}
    />
  );
}

/** The text fields' props for the fields the form shares with `TextField`. */
function textProps({ fields, errors, onChange }: TroopFieldsProps) {
  return {
    fields: { stands: fields.stands, width: fields.width, depth: fields.depth },
    errors,
    onChange: (changes: Partial<Record<"stands" | "width" | "depth", string>>) => onChange(changes),
  };
}

// req: pack.add-unit, camp.fields, troop.preview, camp.preview, player.add-field
/**
 * The Triumph! "Add unit" fields: Player; Troop type; Stands and "First stand is the general" for a troop,
 * or Width and Depth for a camp; and the preview.
 */
export function TroopFields(props: TroopFieldsProps) {
  const text = textProps(props);
  return (
    <>
      <PlayerField
        players={props.players}
        seat={props.fields.player}
        onChange={(player) => props.onChange({ player })}
      />
      <TroopTypePicker {...props} />
      {props.fields.choice.kind === "troop" ? (
        <>
          <TextField field="stands" label="Stands" props={text} />
          <GeneralField {...props} />
        </>
      ) : (
        <>
          <TextField field="width" label="Width" suffix="MU" props={text} />
          <TextField field="depth" label="Depth" suffix="MU" props={text} />
        </>
      )}
      <TroopPreview {...props} />
    </>
  );
}
