import type { DieKind, Roll } from "@wargaming/core/model/dice.ts";

export const MAX_DICE = 50;

/** The kinds in the order the controls show them and a roll holds them. */
export const CONTROL_KINDS: readonly DieKind[] = ["d6", "d3", "artillery", "scatter"];

export type Target = Roll["target"];

export type DiceControls = {
  counts: Readonly<Record<DieKind, number>>;
  target: Target;
};

export type ControlsAction =
  | { type: "more"; kind: DieKind }
  | { type: "fewer"; kind: DieKind }
  | { type: "target"; target: Target }
  | { type: "reset" };

// req: dice.controls
export const INITIAL_CONTROLS: DiceControls = {
  counts: { d6: 1, d3: 0, artillery: 0, scatter: 0 },
  target: null,
};

export function totalDice({ counts }: DiceControls): number {
  return CONTROL_KINDS.reduce((sum, kind) => sum + counts[kind], 0);
}

// req: dice.controls
export function canAddDie(state: DiceControls): boolean {
  return totalDice(state) < MAX_DICE;
}

// req: dice.controls
export function canRoll(state: DiceControls): boolean {
  return totalDice(state) > 0;
}

function withCount(state: DiceControls, kind: DieKind, count: number): DiceControls {
  return { ...state, counts: { ...state.counts, [kind]: count } };
}

// req: dice.controls, pack.dice
export function reduceControls(state: DiceControls, action: ControlsAction): DiceControls {
  switch (action.type) {
    case "more":
      return canAddDie(state)
        ? withCount(state, action.kind, state.counts[action.kind] + 1)
        : state;
    case "fewer":
      return state.counts[action.kind] > 0
        ? withCount(state, action.kind, state.counts[action.kind] - 1)
        : state;
    case "target":
      return { ...state, target: action.target };
    case "reset":
      return INITIAL_CONTROLS;
  }
}

// req: dice.controls
/** The chosen dice, D6s first, then D3s, Artillery and Scatter dice. */
export function controlsDice({ counts }: DiceControls): DieKind[] {
  return CONTROL_KINDS.flatMap((kind) => Array.from({ length: counts[kind] }, () => kind));
}
