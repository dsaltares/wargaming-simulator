import { itemAt } from "@wargaming/core/lists.ts";
import { useId } from "react";
import { Label } from "#/components/ui/label.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "#/components/ui/select.tsx";
import { TOPOGRAPHY_NAMES, type Topography } from "#/logic/triumph/terrain-rules.ts";
import { battlefieldOptions, invaded } from "#/logic/triumph/terrain-wizard-state.ts";
import type { StepProps } from "./wizard-controls.tsx";

// req: tgen.topography
export function Battlefield({ state, dispatch }: Omit<StepProps, "onRoll">) {
  const id = useId();
  const side = invaded(state);
  const options = battlefieldOptions(state);
  const battlefield = state.topography.battlefield;
  if (side === null) {
    return null;
  }
  return (
    <div className="grid gap-2 break-words text-sm">
      <p>{`The battle is in ${state.names[side]}'s homeland.`}</p>
      {options.length === 1 ? (
        <p>{`The battlefield is ${TOPOGRAPHY_NAMES[itemAt(options, 0)]}.`}</p>
      ) : (
        <div className="grid gap-2">
          <Label htmlFor={id}>Battlefield</Label>
          <Select
            value={battlefield ?? ""}
            onValueChange={(chosen) =>
              dispatch({ type: "battlefield", topography: chosen as Topography })
            }
          >
            <SelectTrigger id={id}>
              <SelectValue placeholder="Choose the battlefield">
                {battlefield === null ? null : TOPOGRAPHY_NAMES[battlefield]}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              {options.map((topography) => (
                <SelectItem key={topography} value={topography}>
                  {TOPOGRAPHY_NAMES[topography]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}
    </div>
  );
}
