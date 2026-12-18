import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import { type CameraParams, FIELD_OF_VIEW } from "#/logic/camera.ts";
import { getScene } from "#/renderer/scene-access.ts";
import { renderApp, resetTheme } from "./theme-helpers.tsx";
import {
  canvasElement,
  frames,
  mountedCamera,
  pixelOf,
  type ScreenPoint,
  selectedStands,
} from "./view-helpers.ts";

const TOP_DOWN: CameraParams = { focus: { x: 0, y: 0 }, distance: 1000, yaw: 0, pitch: 0 };

function bridge() {
  const found = window.__wargaming;
  if (found === undefined) {
    throw new Error("the test bridge is not installed");
  }
  return found;
}

function stand() {
  const [first] = bridge().getState().stands;
  if (first === undefined) {
    throw new Error("No stand in the game");
  }
  return first;
}

function cursor(): string {
  return getComputedStyle(canvasElement()).cursor;
}

function centre(): ScreenPoint {
  const { width, height } = canvasElement().getBoundingClientRect();
  return { x: width / 2, y: height / 2 };
}

/** Table mm per view px at the centre of a top-down view at `distance`. */
function mmPerPixel(distance: number): number {
  const { height } = canvasElement().getBoundingClientRect();
  return (distance * Math.tan(((FIELD_OF_VIEW / 2) * Math.PI) / 180)) / (height / 2);
}

async function showCamera(params: CameraParams) {
  bridge().setCamera(params);
  await frames(2);
}

/** A real drag with `button` from a view pixel by (dx, dy), in a few moves. */
async function dragBy(button: "MouseLeft" | "MouseMiddle", from: ScreenPoint, dx: number, dy = 0) {
  const target = canvasElement();
  const steps = [0.25, 0.5, 0.75, 1].map((share) => ({
    target,
    coords: { x: from.x + dx * share, y: from.y + dy * share },
  }));
  await userEvent.pointer([{ target, coords: from, keys: `[${button}>]` }, ...steps]);
  await frames(2);
  await userEvent.pointer({ keys: `[/${button}]` });
  await frames(2);
}

describe("drag pan", () => {
  beforeEach(async () => {
    await resetTheme();
    await renderApp();
    await mountedCamera();
    await expect.poll(() => getScene()?.getObjectByName(`stand:${stand().id}`)).toBeTruthy();
    await showCamera(TOP_DOWN);
  });

  afterEach(async () => {
    // Leaves no button or key held for the next test.
    await userEvent.keyboard("{/Space}");
    await userEvent.pointer({ keys: "[/MouseLeft]" });
  });

  it("[camera.drag-pan#middle] middle-dragging 100 px right moves the focus west by 100 px of table", async () => {
    await dragBy("MouseMiddle", centre(), 100);

    const params = bridge().getCamera();
    expect(Math.abs(params.focus.x - -100 * mmPerPixel(1000))).toBeLessThanOrEqual(1);
    expect(Math.abs(params.focus.y)).toBeLessThanOrEqual(1);
    expect(params).toMatchObject({ yaw: 0, pitch: 0, distance: 1000 });
    expect(bridge().commandCount()).toBe(0);
  });

  it("[camera.drag-pan#space] Space and a left drag from the stand pan, and leave the stand alone", async () => {
    await userEvent.keyboard("{Space>}");
    await dragBy("MouseLeft", centre(), 0, 100);
    await userEvent.keyboard("{/Space}");

    const { focus } = bridge().getCamera();
    expect(Math.abs(focus.x)).toBeLessThanOrEqual(1);
    expect(Math.abs(focus.y - 100 * mmPerPixel(1000))).toBeLessThanOrEqual(1);
    expect(stand().position).toEqual({ x: 0, y: 0 });
    expect(selectedStands()).toEqual([]);
    expect(bridge().commandCount()).toBe(0);
  });

  it("[camera.drag-pan#bounds] panning stops at the table's east edge", async () => {
    await showCamera({ ...TOP_DOWN, focus: { x: 900, y: 0 } });

    await dragBy("MouseMiddle", centre(), -200);

    expect(bridge().getCamera().focus.x).toBeCloseTo(914.5, 3);
  });

  it("[camera.drag-pan#measure] Space and a left drag with the Ruler on pan and draw no ruler", async () => {
    await userEvent.keyboard("{KeyM}");
    expect(bridge().getMeasurement()?.tool).toBe("ruler");
    const from = { x: centre().x + 60, y: centre().y };

    await userEvent.keyboard("{Space>}");
    await dragBy("MouseLeft", from, 100);
    await userEvent.keyboard("{/Space}");

    expect(bridge().getCamera().focus.x).toBeLessThan(-50);
    expect(bridge().getMeasurement()).toMatchObject({ tool: "ruler", shown: null, ruler: null });
    expect(getScene()?.getObjectByName("measure-ruler")).toBeUndefined();
  });

  it("[camera.drag-pan#horizon] the pointer above the horizon holds the view still", async () => {
    const start = { ...TOP_DOWN, pitch: 80 };
    await showCamera(start);
    const target = canvasElement();

    await userEvent.pointer([
      { target, coords: centre(), keys: "[MouseMiddle>]" },
      { target, coords: { x: centre().x, y: 100 } },
    ]);
    await frames(3);

    expect(bridge().getCamera()).toEqual(start);
    await userEvent.pointer({ keys: "[/MouseMiddle]" });
  });
});

describe("drag pan cursor", () => {
  beforeEach(async () => {
    await resetTheme();
    await renderApp();
    await mountedCamera();
    await expect.poll(() => getScene()?.getObjectByName(`stand:${stand().id}`)).toBeTruthy();
  });

  afterEach(async () => {
    await userEvent.keyboard("{/Space}");
  });

  it("[camera.drag-pan-cursor#states] over the stand: grab, grabbing, grab, then drag.cursor's grab", async () => {
    const target = canvasElement();
    const over = pixelOf(await mountedCamera(), stand().position);
    await userEvent.pointer({ target, coords: over });
    const seen: string[] = [];

    await userEvent.keyboard("{Space>}");
    seen.push(cursor());
    await userEvent.pointer([
      { target, coords: over, keys: "[MouseMiddle>]" },
      { target, coords: { x: over.x + 5, y: over.y } },
    ]);
    seen.push(cursor());
    await userEvent.pointer({ keys: "[/MouseMiddle]" });
    seen.push(cursor());
    await userEvent.keyboard("{/Space}");
    seen.push(cursor());

    expect(seen).toEqual(["grab", "grabbing", "grab", "grab"]);
    expect(canvasElement().style.cursor).toBe("grab");
  });

  it("[camera.drag-pan-cursor#focused-button] Space over the view doesn't press the focused Ruler", async () => {
    const ruler = page.getByRole("button", { name: "Ruler", exact: true });
    await userEvent.click(ruler);
    await expect.element(ruler).toHaveAttribute("aria-pressed", "true");
    expect(document.activeElement).toBe(ruler.element());

    await userEvent.pointer({ target: canvasElement(), coords: centre() });
    await userEvent.keyboard("{Space}");
    await frames(2);

    await expect.element(ruler).toHaveAttribute("aria-pressed", "true");
    expect(bridge().getMeasurement()?.tool).toBe("ruler");
  });
});
