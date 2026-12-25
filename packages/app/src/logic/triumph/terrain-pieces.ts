import {
  allowedKinds,
  coastBox,
  largeMost,
  type PieceChoice,
  type PiecesChoices,
  piecesProblem,
  startingChoices,
  streamBox,
  withWater,
} from "#/logic/triumph/terrain-rules.ts";
import {
  type PiecesStep,
  piecesStep,
  terrainScore,
  type WizardAction,
  type WizardState,
} from "./terrain-wizard-state.ts";

export function startingPieces(state: WizardState): PiecesChoices | null {
  const topography = state.topography.battlefield;
  const score = terrainScore(state);
  return topography === null || score === null ? null : startingChoices(topography, score);
}

// req: tgen.pieces, tgen.types
export function piecesComplete(state: WizardState): boolean {
  const step = piecesStep(state);
  return step !== null && piecesProblem(step.topography, step.choices) === null;
}

// req: tgen.pieces
/** "Large pieces" offers 0 to half of all the pieces. */
export function largeOptions({ topography, score }: PiecesStep): number[] {
  return Array.from({ length: largeMost(topography, score) + 1 }, (_, i) => i);
}

// req: tgen.water
function changeWater(
  step: PiecesStep,
  water: "stream" | "coast",
  { checked }: { checked: boolean },
): PiecesChoices {
  const { topography, score, choices } = step;
  const box = water === "stream" ? streamBox : coastBox;
  if (!box(topography, score, choices).enabled) {
    return choices;
  }
  return withWater(topography, score, choices, checked ? water : null);
}

type KindAction = Extract<WizardAction, { type: "kind" }>;

// req: tgen.pieces, tgen.types
function changeKind(step: PiecesStep, action: KindAction): PiecesChoices {
  const { choices } = step;
  const allowed = allowedKinds(step.topography, choices, action.index);
  if (choices.pieces[action.index] === undefined || !allowed.includes(action.kind)) {
    return choices;
  }
  const changed: PieceChoice = { kind: action.kind };
  const pieces = choices.pieces.map((each, i) => (i === action.index ? changed : each));
  return { ...choices, pieces };
}

export type PiecesAction = Extract<
  WizardAction,
  { type: "stream" | "coast" | "kind" | "large" | "pick" }
>;

export function changePieces(step: PiecesStep, action: PiecesAction): PiecesChoices {
  switch (action.type) {
    case "stream":
    case "coast":
      return changeWater(step, action.type, { checked: action.checked });
    case "kind":
      return changeKind(step, action);
    case "large":
      return largeOptions(step).includes(action.large)
        ? { ...step.choices, large: action.large }
        : step.choices;
    case "pick":
      return action.choices;
  }
}
