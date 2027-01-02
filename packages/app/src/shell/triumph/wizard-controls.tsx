import { type Contest, higher } from "@wargaming/core/triumph/setup.ts";
import { type Dispatch, useId } from "react";
import { Button } from "#/components/ui/button.tsx";
import { Label } from "#/components/ui/label.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "#/components/ui/select.tsx";
import type { SideNames } from "#/logic/triumph/battle-edges.ts";
import { canRoll } from "#/logic/triumph/terrain-wizard.ts";
import type { WizardAction, WizardState } from "#/logic/triumph/terrain-wizard-state.ts";
import { contestLines, TIE_TEXT } from "#/logic/triumph/terrain-wizard-text.ts";

export type StepProps = {
  state: WizardState;
  dispatch: Dispatch<WizardAction>;
  onRoll: () => void;
};

type NumberSelectProps = {
  label: string;
  value: number | null;
  options: readonly number[];
  disabled?: boolean;
  onChange: (value: number) => void;
};

export function NumberSelect({ label, value, options, disabled, onChange }: NumberSelectProps) {
  const id = useId();
  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>{label}</Label>
      <Select
        value={value === null ? "" : String(value)}
        disabled={disabled}
        onValueChange={(chosen) => onChange(Number(chosen))}
      >
        <SelectTrigger id={id}>
          <SelectValue>{value}</SelectValue>
        </SelectTrigger>
        <SelectContent>
          {options.map((option) => (
            <SelectItem key={option} value={String(option)}>
              {option}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

export function RollButton({ state, onRoll }: { state: WizardState; onRoll: () => void }) {
  return (
    <div>
      <Button type="button" variant="outline" disabled={!canRoll(state)} onClick={onRoll}>
        Roll
      </Button>
    </div>
  );
}

// req: tgen.topography, tgen.advantage
/** The step's last roll: both dice and both scores, and whether it was a tie. */
export function RollResult({ rolls, names }: { rolls: readonly Contest[]; names: SideNames }) {
  const last = rolls.at(-1);
  if (last === undefined) {
    return null;
  }
  return (
    <div className="grid gap-1 break-words text-sm">
      {contestLines(last, names).map((line) => (
        <p key={line}>{line}</p>
      ))}
      {higher(last) === null && <p className="font-medium">{TIE_TEXT}</p>}
    </div>
  );
}
