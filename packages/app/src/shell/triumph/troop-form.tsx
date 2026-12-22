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
import { previewTroop, type TroopFormFields, troopArtAlt } from "#/logic/triumph/troop-form.ts";
import { TROOPS, type TroopGroup, troopArtUrl } from "#/logic/triumph/troops.ts";
import { STAND_COLOUR } from "#/renderer/colours.ts";
import { TextField } from "#/shell/unit-form-fields.tsx";

type TroopFieldsProps = {
  fields: TroopFormFields;
  /** The Stands error, if any. */
  error: string | undefined;
  onChange: (changes: Partial<TroopFormFields>) => void;
  /** The pack's troop types, in order. */
  troops: readonly TroopTypeId[];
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
/** Troop type: the pack's types under their groups' names. */
function TroopTypePicker({ fields, onChange, troops }: TroopFieldsProps) {
  const id = useId();
  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>Troop type</Label>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button id={id} type="button" variant="outline" className="justify-start">
            {TROOPS[fields.type].name}
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="max-h-80 overflow-y-auto">
          {groupRuns(troops).map(({ group, types }) => (
            <DropdownMenuGroup key={group}>
              <DropdownMenuLabel>{group}</DropdownMenuLabel>
              {types.map((type) => (
                <DropdownMenuItem key={type} onSelect={() => onChange({ type })}>
                  {TROOPS[type].name}
                </DropdownMenuItem>
              ))}
            </DropdownMenuGroup>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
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

// req: troop.preview
function TroopPreview({ fields }: TroopFieldsProps) {
  const troop = previewTroop(fields);
  return (
    <img
      src={troopArtUrl(troop)}
      alt={troopArtAlt(troop)}
      className="mx-auto h-24 w-auto rounded-sm"
      style={{ backgroundColor: STAND_COLOUR }}
    />
  );
}

// req: pack.add-unit, troop.preview
/** The Triumph! "Add unit" fields: Troop type, Stands, "First stand is the general" and the preview. */
export function TroopFields(props: TroopFieldsProps) {
  const { fields, error, onChange } = props;
  const standsProps = {
    fields: { stands: fields.stands },
    errors: error === undefined ? {} : { stands: error },
    onChange: (changes: { stands?: string }) =>
      changes.stands === undefined || onChange({ stands: changes.stands }),
  };
  return (
    <>
      <TroopTypePicker {...props} />
      <TextField field="stands" label="Stands" props={standsProps} />
      <GeneralField {...props} />
      <TroopPreview {...props} />
    </>
  );
}
