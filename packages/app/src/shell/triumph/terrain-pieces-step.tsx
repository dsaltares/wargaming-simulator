import { type Dispatch, useId } from "react";
import { Button } from "#/components/ui/button.tsx";
import { Checkbox } from "#/components/ui/checkbox.tsx";
import { Label } from "#/components/ui/label.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "#/components/ui/select.tsx";
import type { RandomSource } from "#/logic/dice-draw.ts";
import {
  TRIUMPH_TERRAIN,
  type TriumphAreaShape,
  type TriumphTerrainKind,
} from "#/logic/triumph/terrain.ts";
import {
  allowedKinds,
  type Checkbox as CheckboxState,
  coastBox,
  hasShape,
  type PieceChoice,
  pickPieces,
  pieceKinds,
  piecesProblem,
  streamBox,
  TOPOGRAPHY_NAMES,
} from "#/logic/triumph/terrain-rules.ts";
import {
  largeOptions,
  type PiecesStep as PiecesStepState,
  piecesStep,
  type WizardAction,
  type WizardState,
} from "#/logic/triumph/terrain-wizard.ts";

const SHAPE_NAMES: Record<TriumphAreaShape, string> = { ordinary: "Ordinary", edge: "Edge" };
const SHAPES: readonly TriumphAreaShape[] = ["ordinary", "edge"];

type PiecesStepProps = {
  state: WizardState;
  dispatch: Dispatch<WizardAction>;
  random: RandomSource;
};

// req: tgen.water, tgen.pieces, tgen.pick
export function PiecesStep({ state, dispatch, random }: PiecesStepProps) {
  const step = piecesStep(state);
  if (step === null) {
    return <section aria-label="Pieces" />;
  }
  const { topography, score, choices } = step;
  const problem = piecesProblem(topography, choices);
  const pick = () => dispatch({ type: "pick", choices: pickPieces(topography, score, random) });
  return (
    <section aria-label="Pieces" className="grid content-start gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm">{`Choose the ${TOPOGRAPHY_NAMES[topography]} battlefield's pieces.`}</p>
        <Button type="button" variant="outline" onClick={pick}>
          Pick for me
        </Button>
      </div>
      <div className="flex flex-wrap items-end gap-6">
        <WaterBox
          label="Stream"
          box={streamBox(topography, score, choices)}
          onChange={(checked) => dispatch({ type: "stream", checked })}
        />
        <WaterBox
          label="Coast"
          box={coastBox(topography, score, choices)}
          onChange={(checked) => dispatch({ type: "coast", checked })}
        />
        <LargeSelect step={step} dispatch={dispatch} />
      </div>
      <PieceList step={step} dispatch={dispatch} />
      {problem !== null && <p className="font-medium text-sm">{problem}</p>}
    </section>
  );
}

type WaterBoxProps = { label: string; box: CheckboxState; onChange: (checked: boolean) => void };

// req: tgen.water
function WaterBox({ label, box, onChange }: WaterBoxProps) {
  const id = useId();
  return (
    <div className="flex items-center gap-2">
      <Checkbox
        id={id}
        checked={box.checked}
        disabled={!box.enabled}
        onCheckedChange={(checked) => onChange(checked === true)}
      />
      <Label htmlFor={id}>{label}</Label>
    </div>
  );
}

type StepFieldProps = { step: PiecesStepState; dispatch: Dispatch<WizardAction> };

// req: tgen.pieces
function LargeSelect({ step, dispatch }: StepFieldProps) {
  const id = useId();
  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>Large pieces</Label>
      <Select
        value={String(step.choices.large)}
        onValueChange={(chosen) => dispatch({ type: "large", large: Number(chosen) })}
      >
        <SelectTrigger id={id} className="w-24">
          <SelectValue>{step.choices.large}</SelectValue>
        </SelectTrigger>
        <SelectContent>
          {largeOptions(step).map((option) => (
            <SelectItem key={option} value={String(option)}>
              {option}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

// req: tgen.pieces
function PieceList({ step, dispatch }: StepFieldProps) {
  const numbered = step.choices.pieces.map((piece, index) => ({ piece, index, number: index + 1 }));
  return (
    <ol className="grid gap-2">
      {numbered.map(({ piece, index, number }) => (
        <PieceRow key={number} step={step} piece={piece} index={index} dispatch={dispatch} />
      ))}
    </ol>
  );
}

type PieceRowProps = StepFieldProps & { piece: PieceChoice; index: number };

// req: tgen.pieces
function PieceRow({ step, piece, index, dispatch }: PieceRowProps) {
  const number = index + 1;
  const size = index < step.choices.large ? "Large" : "Small";
  return (
    <li className="grid grid-cols-[5rem_1fr_9rem] items-center gap-3">
      <span className="grid text-sm">
        <span className="font-medium">{`Piece ${number}`}</span>
        <span className="text-muted-foreground">{size}</span>
      </span>
      <KindSelect
        label={`Piece ${number} type`}
        value={piece.kind}
        kinds={pieceKinds(step.topography)}
        allowed={allowedKinds(step.topography, step.choices, index)}
        onChange={(kind) => dispatch({ type: "kind", index, kind })}
      />
      {hasShape(index) && (
        <ShapeSelect
          label={`Piece ${number} shape`}
          value={piece.shape}
          onChange={(shape) => dispatch({ type: "shape", index, shape })}
        />
      )}
    </li>
  );
}

type KindSelectProps = {
  label: string;
  value: TriumphTerrainKind | null;
  kinds: readonly TriumphTerrainKind[];
  allowed: readonly TriumphTerrainKind[];
  onChange: (kind: TriumphTerrainKind) => void;
};

// req: tgen.pieces, tgen.types
function KindSelect({ label, value, kinds, allowed, onChange }: KindSelectProps) {
  return (
    <Select value={value ?? ""} onValueChange={(chosen) => onChange(chosen as TriumphTerrainKind)}>
      <SelectTrigger aria-label={label}>
        <SelectValue placeholder="Choose a type">
          {value === null ? null : TRIUMPH_TERRAIN[value].name}
        </SelectValue>
      </SelectTrigger>
      <SelectContent>
        {kinds.map((kind) => (
          <SelectItem key={kind} value={kind} disabled={!allowed.includes(kind)}>
            {TRIUMPH_TERRAIN[kind].name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

type ShapeSelectProps = {
  label: string;
  value: TriumphAreaShape;
  onChange: (shape: TriumphAreaShape) => void;
};

// req: tgen.pieces
function ShapeSelect({ label, value, onChange }: ShapeSelectProps) {
  return (
    <Select value={value} onValueChange={(chosen) => onChange(chosen as TriumphAreaShape)}>
      <SelectTrigger aria-label={label}>
        <SelectValue>{SHAPE_NAMES[value]}</SelectValue>
      </SelectTrigger>
      <SelectContent>
        {SHAPES.map((shape) => (
          <SelectItem key={shape} value={shape}>
            {SHAPE_NAMES[shape]}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
