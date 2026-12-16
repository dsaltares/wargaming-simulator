import type { RefObject } from "react";
import { boxRect } from "#/logic/box-select.ts";
import type { ScreenPoint } from "#/logic/camera-input.ts";
import { SELECTION_COLOUR } from "./colours.ts";

/** A drawn box: its pressed corner and the pointer, in CSS px from the canvas's top-left corner. */
export type SelectionBoxCorners = { corner: ScreenPoint; pointer: ScreenPoint };

let drawn: SelectionBoxCorners | null = null;

/** The selection box on screen, or null when none is shown. The test bridge reads it. */
export function getDrawnSelectionBox(): SelectionBoxCorners | null {
  return drawn;
}

type SelectionBoxProps = { boxRef: RefObject<HTMLDivElement | null> };

// req: select.box
/** The box over the canvas (design §5): the box controller places and shows it. */
export function SelectionBox({ boxRef }: SelectionBoxProps) {
  return (
    <div
      ref={boxRef}
      data-testid="selection-box"
      hidden
      className="pointer-events-none absolute box-border"
      style={{
        border: `1px solid ${SELECTION_COLOUR}`,
        backgroundColor: `color-mix(in srgb, ${SELECTION_COLOUR} 15%, transparent)`,
      }}
    />
  );
}

// req: select.box
/** Places the box element over the rectangle between its corners, or hides it for null. */
export function drawSelectionBox(element: HTMLElement | null, box: SelectionBoxCorners | null) {
  drawn = box;
  if (element === null) {
    return;
  }
  element.hidden = box === null;
  if (box === null) {
    return;
  }
  const { minX, minY, maxX, maxY } = boxRect(box.corner, box.pointer);
  element.style.left = `${minX}px`;
  element.style.top = `${minY}px`;
  element.style.width = `${maxX - minX}px`;
  element.style.height = `${maxY - minY}px`;
}
