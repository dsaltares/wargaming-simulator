import type { PlanePoint } from "@wargaming/core/model/geometry.ts";
import { terrainFootprint } from "@wargaming/core/model/terrain-footprint.ts";
import { categoryOf } from "@wargaming/core/model/terrain-kinds.ts";
import { Button } from "#/components/ui/button.tsx";
import { footprintOutline } from "#/logic/terrain-highlight.ts";
import type { LaidOutPiece } from "#/logic/triumph/terrain-layout.ts";
import {
  advantage,
  type CardStep,
  SIDE_NAMES,
  type WizardState,
} from "#/logic/triumph/terrain-wizard.ts";
import { TERRAIN_CATEGORY_COLOURS } from "#/renderer/colours.ts";
import { TerrainCardSvg } from "./terrain-card-svg.tsx";

export const REPLACES_TEXT = "This replaces the terrain on the table.";
export const LAYOUT_FAILED_TEXT = "Couldn't lay out this card. Try again.";

type CardStepProps = {
  state: WizardState;
  /** Whether the game has terrain, which placing replaces. */
  replaces: boolean;
  onDraw: () => void;
  onTurn: () => void;
  onLayOutAgain: () => void;
};

// req: tgen.card, tgen.place
export function TerrainCardStep({ state, replaces, onDraw, onTurn, onLayOutAgain }: CardStepProps) {
  const card = state.card;
  return (
    <section aria-label="Card" className="grid content-start gap-4">
      {card === null ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm">Draw the card that shows where the pieces go.</p>
          <Button type="button" variant="outline" onClick={onDraw}>
            Draw a card
          </Button>
        </div>
      ) : (
        <DrawnCard
          state={state}
          card={card}
          numbered={state.pieces?.pieces.length ?? 0}
          onTurn={onTurn}
          onLayOutAgain={onLayOutAgain}
        />
      )}
      {replaces && <p className="font-medium text-sm">{REPLACES_TEXT}</p>}
    </section>
  );
}

type DrawnCardProps = Pick<CardStepProps, "state" | "onTurn" | "onLayOutAgain"> & {
  card: CardStep;
  numbered: number;
};

// req: tgen.card, tgen.layout
function DrawnCard({ state, card, numbered, onTurn, onLayOutAgain }: DrawnCardProps) {
  const chooser = advantage(state)?.side;
  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        {chooser !== undefined && (
          <p className="text-sm">{`${SIDE_NAMES[chooser]} may turn the card, to choose their base edge.`}</p>
        )}
        <div className="flex gap-2 sm:ml-auto">
          <Button type="button" variant="outline" onClick={onTurn}>
            Turn the card
          </Button>
          <Button type="button" variant="outline" onClick={onLayOutAgain}>
            Lay out again
          </Button>
        </div>
      </div>
      <div className="mx-auto w-full max-w-xl">
        <TerrainCardSvg current={card.current}>
          {card.layout?.map((piece, index) => {
            const number = index < numbered ? index + 1 : null;
            return <PieceOutline key={number ?? piece.kind} piece={piece} number={number} />;
          })}
        </TerrainCardSvg>
      </div>
      {card.layout === null && <p className="font-medium text-sm">{LAYOUT_FAILED_TEXT}</p>}
    </>
  );
}

function outline(piece: LaidOutPiece): PlanePoint[] {
  return footprintOutline(terrainFootprint({ ...piece, id: "laid-out" }));
}

/** Where the piece is drawn: its footprint's outline, in table mm. */
export function outlinePoints(piece: LaidOutPiece): string {
  return outline(piece)
    .map(({ x, y }) => `${round(x)},${round(y)}`)
    .join(" ");
}

const round = (value: number) => Math.round(value * 10) / 10;

function centre(points: readonly PlanePoint[]): PlanePoint {
  const sum = points.reduce((total, { x, y }) => ({ x: total.x + x, y: total.y + y }), {
    x: 0,
    y: 0,
  });
  return { x: sum.x / points.length, y: sum.y / points.length };
}

// req: tgen.card
/** The piece's real footprint in its category's colour, with its number unless it is water. */
function PieceOutline({ piece, number }: { piece: LaidOutPiece; number: number | null }) {
  const colour = TERRAIN_CATEGORY_COLOURS[categoryOf(piece.kind)];
  const at = centre(outline(piece));
  return (
    <g data-piece={number ?? piece.kind} data-kind={piece.kind}>
      <polygon
        points={outlinePoints(piece)}
        fill={colour}
        fillOpacity={0.6}
        stroke={colour}
        strokeWidth={4}
      />
      {number !== null && (
        <text
          x={at.x}
          y={-at.y}
          transform="scale(1 -1)"
          textAnchor="middle"
          dominantBaseline="central"
          fontSize={48}
          className="fill-white font-semibold"
        >
          {number}
        </text>
      )}
    </g>
  );
}
