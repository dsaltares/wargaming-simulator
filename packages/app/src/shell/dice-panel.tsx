import type { GameStore } from "@wargaming/core/game-store.ts";
import { DICE, type DieKind } from "@wargaming/core/model/dice.ts";
import { MinusIcon, PlusIcon } from "lucide-react";
import { useId } from "react";
import { Button } from "#/components/ui/button.tsx";
import { Label } from "#/components/ui/label.tsx";
import { RadioGroup, RadioGroupItem } from "#/components/ui/radio-group.tsx";
import {
  CONTROL_KINDS,
  canAddDie,
  canRoll,
  controlsDice,
  type DiceControls,
  type Target,
} from "#/logic/dice-controls.ts";
import { drawRoll, type RandomSource } from "#/logic/dice-draw.ts";
import type { CameraStore } from "#/renderer/camera-store.ts";
import { type DiceStore, useDiceControls } from "#/renderer/dice-store.ts";

type DicePanelProps = {
  store: GameStore;
  dice: DiceStore;
  camera: CameraStore;
  /** Where results are drawn from: unsigned 32-bit integers. */
  random: RandomSource;
};

const NO_TARGET = "none";

const TARGETS: readonly { value: string; label: string; target: Target }[] = [
  { value: NO_TARGET, label: "None", target: null },
  ...[2, 3, 4, 5, 6].map((target) => ({ value: String(target), label: `${target}+`, target })),
];

// req: dice.controls
function DieCount({
  kind,
  controls,
  dice,
}: {
  kind: DieKind;
  controls: DiceControls;
  dice: DiceStore;
}) {
  const id = useId();
  const { name } = DICE[kind];
  const count = controls.counts[kind];
  return (
    <div className="flex items-center gap-2">
      <Label id={id} className="flex-1">
        {name}
      </Label>
      <Button
        variant="outline"
        size="icon"
        aria-label={`Fewer ${name}`}
        disabled={count === 0}
        onClick={() => dice.dispatch({ type: "fewer", kind })}
      >
        <MinusIcon />
      </Button>
      <output aria-labelledby={id} className="w-8 text-center tabular-nums">
        {count}
      </output>
      <Button
        variant="outline"
        size="icon"
        aria-label={`More ${name}`}
        disabled={!canAddDie(controls)}
        onClick={() => dice.dispatch({ type: "more", kind })}
      >
        <PlusIcon />
      </Button>
    </div>
  );
}

// req: dice.controls
function TargetChoice({ controls, dice }: { controls: DiceControls; dice: DiceStore }) {
  const id = useId();
  const chosen = TARGETS.find(({ target }) => target === controls.target)?.value ?? NO_TARGET;
  return (
    <div className="grid gap-2">
      <Label id={id}>Target</Label>
      <RadioGroup
        aria-labelledby={id}
        className="flex flex-wrap gap-3"
        value={chosen}
        onValueChange={(value) => {
          const found = TARGETS.find((choice) => choice.value === value);
          if (found !== undefined) {
            dice.dispatch({ type: "target", target: found.target });
          }
        }}
      >
        {TARGETS.map((choice) => (
          <Label key={choice.value} htmlFor={`${id}-${choice.value}`} className="font-normal">
            <RadioGroupItem id={`${id}-${choice.value}`} value={choice.value} />
            {choice.label}
          </Label>
        ))}
      </RadioGroup>
    </div>
  );
}

// req: dice.panel, dice.controls, dice.look
/** The right-hand panel: the roll controls, with room below for the latest roll and the log. */
export function DicePanel({ store, dice, camera, random }: DicePanelProps) {
  const controls = useDiceControls(dice);
  const roll = () =>
    store.dispatch({
      type: "dice.roll",
      args: drawRoll(controlsDice(controls), controls.target, random),
    });
  return (
    <aside
      aria-label="Dice"
      className="flex w-80 shrink-0 flex-col gap-4 overflow-y-auto border-l bg-background p-4"
    >
      <div className="grid gap-2">
        {CONTROL_KINDS.map((kind) => (
          <DieCount key={kind} kind={kind} controls={controls} dice={dice} />
        ))}
      </div>
      <TargetChoice controls={controls} dice={dice} />
      <Button disabled={!canRoll(controls)} onClick={roll}>
        Roll
      </Button>
      <Button variant="outline" onClick={camera.requestLookAtTray}>
        Look at dice
      </Button>
    </aside>
  );
}
