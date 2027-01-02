import {
  DICE,
  type DieKind,
  type RerollWhich,
  type Roll,
  rerollIndices,
} from "@wargaming/core/model/dice.ts";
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
import { faceCounts, logLine } from "#/logic/dice-summary.ts";
import type { AppliedStore } from "#/renderer/applied-store.ts";
import type { CameraStore } from "#/renderer/camera-store.ts";
import { type DiceStore, useDiceControls } from "#/renderer/dice-store.ts";
import { useIsRolling, useRolls } from "#/renderer/game-store-hooks.ts";
import { usePack } from "#/renderer/pack-hooks.ts";
import { RollingStatus } from "./rolling-status.tsx";
import type { RollingStore } from "./rolling-store.ts";

type DicePanelProps = {
  store: AppliedStore;
  dice: DiceStore;
  camera: CameraStore;
  /** Set at a shared table, where a roll can be slow to arrive. */
  rolling?: RollingStore;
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

// req: dice.result
function LatestRoll({ rolls }: { rolls: readonly Roll[] }) {
  const latest = rolls.at(-1);
  if (latest === undefined) {
    return (
      <section aria-label="Latest roll">
        <p>No rolls yet</p>
      </section>
    );
  }
  return (
    <section aria-label="Latest roll" className="grid gap-2">
      <p>{logLine(latest, rolls.length)}</p>
      {faceCounts(latest).map(({ kind, counts }) => (
        <div key={kind} className="flex gap-3 text-sm tabular-nums">
          <span className="font-medium">{DICE[kind].name}</span>
          <ul aria-label={`${DICE[kind].name} faces`} className="flex flex-wrap gap-x-3">
            {counts.map(({ label, count }) => (
              <li key={label}>{`${label} ${count}`}</li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}

const REROLLS: readonly { which: RerollWhich; label: string }[] = [
  { which: "failed", label: "Reroll failed" },
  { which: "successes", label: "Reroll successes" },
];

// req: dice.rerolls, online.roll-wait
function RerollButtons({
  store,
  latest,
  rollingNow,
}: Pick<DicePanelProps, "store"> & { latest?: Roll; rollingNow: boolean }) {
  return (
    <div className="grid gap-2">
      {REROLLS.map(({ which, label }) => (
        <Button
          key={which}
          variant="outline"
          disabled={rollingNow || latest === undefined || rerollIndices(latest, which).length === 0}
          onClick={() => store.roll({ which })}
        >
          {label}
        </Button>
      ))}
      <Button
        variant="outline"
        disabled={rollingNow || latest === undefined}
        onClick={() =>
          latest && store.roll({ dice: latest.dice.map((die) => die.kind), target: latest.target })
        }
      >
        Roll again
      </Button>
    </div>
  );
}

// req: dice.log
function RollLog({ rolls }: { rolls: readonly Roll[] }) {
  return (
    <ol aria-label="Roll log" className="grid gap-1 text-sm">
      {rolls
        .map((roll, i) => ({ n: i + 1, line: logLine(roll, i + 1) }))
        .reverse()
        .map(({ n, line }) => (
          <li key={n}>{line}</li>
        ))}
    </ol>
  );
}

// req: dice.panel, dice.controls, dice.look, pack.dice, online.roll-wait
/** The right-hand panel: the roll controls, the latest roll with its rerolls, and the roll log. */
export function DicePanel({ store, dice, camera, rolling }: DicePanelProps) {
  const controls = useDiceControls(dice);
  const rolls = useRolls(store);
  const rollingNow = useIsRolling(store);
  const { dice: packKinds } = usePack(store);
  const roll = () => store.roll({ dice: controlsDice(controls), target: controls.target });
  return (
    <aside
      aria-label="Dice"
      className="flex w-80 shrink-0 flex-col gap-4 overflow-y-auto border-l bg-background p-4 shadow-lg"
    >
      <div className="grid gap-2">
        {CONTROL_KINDS.filter((kind) => packKinds.includes(kind)).map((kind) => (
          <DieCount key={kind} kind={kind} controls={controls} dice={dice} />
        ))}
      </div>
      <TargetChoice controls={controls} dice={dice} />
      <Button disabled={rollingNow || !canRoll(controls)} onClick={roll}>
        Roll
      </Button>
      {rolling ? <RollingStatus rolling={rolling} /> : null}
      <Button variant="outline" onClick={camera.requestLookAtTray}>
        Look at dice
      </Button>
      <LatestRoll rolls={rolls} />
      <RerollButtons store={store} latest={rolls.at(-1)} rollingNow={rollingNow} />
      <RollLog rolls={rolls} />
    </aside>
  );
}
