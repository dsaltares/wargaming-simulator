import { PerspectiveCamera, Plane, Raycaster, Vector2, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import {
  type CameraParams,
  FIELD_OF_VIEW,
  frameRect,
  grabPan,
  initialCamera,
  lookAtTray,
  orbit,
  poseFromParams,
  stepCamera,
  zoomAt,
} from "#/logic/camera.ts";
import {
  type CameraEvent,
  type CameraInput,
  initialCameraInput,
  panDirection,
  reduceCameraInput,
  type ScreenPoint,
  type TablePoint,
} from "#/logic/camera-input.ts";
import { trayRect } from "#/logic/dice-tray.ts";
import { applyPose } from "#/renderer/three-mapping.ts";

const TABLE = { width: 1829, depth: 1219 };
const VIEW = { width: 1280, height: 720 };
const STEP = 1 / 60;
const TABLE_RECT = { centre: { x: 0, y: 0 }, ...TABLE };
const frameTable = (view: { width: number; height: number }) =>
  frameRect(TABLE_RECT, view, FIELD_OF_VIEW).distance;

function camera(focus: { x: number; y: number }, distance: number, yaw = 0): CameraParams {
  return { focus, distance, yaw, pitch: 20 };
}

function inputAfter(...events: CameraEvent[]): CameraInput {
  return events.reduce(reduceCameraInput, initialCameraInput(VIEW));
}

/** Steps the camera at 60 fps for `seconds`, consuming one-shot input each frame. */
function hold(params: CameraParams, input: CameraInput, seconds: number): CameraParams {
  let current = params;
  let currentInput = input;
  for (let i = 0; i < Math.round(seconds / STEP); i++) {
    current = stepCamera(current, currentInput, STEP, TABLE);
    currentInput = reduceCameraInput(currentInput, { type: "frame" });
  }
  return current;
}

function keyDown(code: string, key: string): CameraEvent {
  return { type: "keydown", code, key };
}

/** How far the focus is from (x, y), in mm along the worse axis. */
function focusError(params: CameraParams, x: number, y: number): number {
  return Math.max(Math.abs(params.focus.x - x), Math.abs(params.focus.y - y));
}

describe("camera pose", () => {
  it("[camera.model#pose] places the eye from focus, distance, yaw and pitch", () => {
    const pose = poseFromParams(camera({ x: 100, y: 50 }, 1000));

    expect(pose.eye.x).toBeCloseTo(100, 1);
    expect(Math.abs(pose.eye.y - -292.0)).toBeLessThanOrEqual(0.1);
    expect(Math.abs(pose.eye.z - 939.7)).toBeLessThanOrEqual(0.1);
    expect(pose.target).toEqual({ x: 100, y: 50, z: 0 });
  });

  it("[camera.model#top-down] points the screen's up along the yaw when looking straight down", () => {
    const pose = poseFromParams({ focus: { x: 0, y: 0 }, distance: 1000, yaw: 90, pitch: 0 });

    expect(pose.up.x).toBeCloseTo(1, 6);
    expect(pose.up.y).toBeCloseTo(0, 6);
    expect(pose.up.z).toBeCloseTo(0, 6);
  });
});

describe("key panning", () => {
  it("[camera.key-pan#forward] W moves the focus forward at distance mm/s", () => {
    const params = hold(camera({ x: 0, y: 0 }, 1000), inputAfter(keyDown("KeyW", "w")), 0.5);

    expect(focusError(params, 0, 500)).toBeLessThanOrEqual(25);
  });

  it("[camera.key-pan#yaw] Up moves toward the yaw", () => {
    const start = camera({ x: 0, y: 0 }, 1000, 90);
    const params = hold(start, inputAfter(keyDown("ArrowUp", "ArrowUp")), 0.5);

    expect(focusError(params, 500, 0)).toBeLessThanOrEqual(25);
  });

  it("[camera.key-pan#left] Left arrow moves the focus left", () => {
    const params = hold(
      camera({ x: 0, y: 0 }, 400),
      inputAfter(keyDown("ArrowLeft", "ArrowLeft")),
      0.5,
    );

    expect(focusError(params, -200, 0)).toBeLessThanOrEqual(10);
  });

  it("[camera.key-pan#diagonal] W and D together move diagonally at the same speed", () => {
    const input = inputAfter(keyDown("KeyW", "w"), keyDown("KeyD", "d"));
    const params = hold(camera({ x: 0, y: 0 }, 1000), input, 0.5);

    expect(focusError(params, 353.6, 353.6)).toBeLessThanOrEqual(17.7);
  });

  it("releasing a key stops it panning, and S with Down move back once", () => {
    const input = inputAfter(
      keyDown("KeyS", "s"),
      keyDown("KeyS", "s"),
      keyDown("ArrowDown", "ArrowDown"),
      keyDown("KeyA", "a"),
      { type: "keyup", code: "KeyA", key: "a" },
      { type: "keyup", code: "Space", key: " " },
    );

    expect(input.held).toEqual(["KeyS", "ArrowDown"]);
    expect(panDirection(input)).toEqual({ right: 0, forward: -1 });
  });

  it("opposite keys cancel out, and losing focus releases every key", () => {
    const input = inputAfter(keyDown("KeyA", "a"), keyDown("ArrowRight", "ArrowRight"));
    const start = camera({ x: 0, y: 0 }, 1000);

    expect(hold(start, input, 0.5)).toEqual(start);
    expect(reduceCameraInput(input, { type: "blur" }).held).toEqual([]);
  });
});

describe("edge panning", () => {
  const midHeight = VIEW.height / 2;
  const dragging: CameraEvent = { type: "edge-drag", active: true };

  it("[camera.edge-pan#right] a pointer resting in the right edge zone, no drag on, does not pan", () => {
    const start = camera({ x: 0, y: 0 }, 1000);
    const input = inputAfter({ type: "pointermove", x: 1270, y: midHeight, hit: null });

    expect(hold(start, input, 0.5).focus).toEqual({ x: 0, y: 0 });
  });

  it("[camera.edge-pan#while-dragging] during a drag the right edge zone pans right", () => {
    const input = inputAfter(dragging, { type: "pointermove", x: 1270, y: midHeight, hit: null });
    const params = hold(camera({ x: 0, y: 0 }, 1000), input, 0.5);

    expect(focusError(params, 500, 0)).toBeLessThanOrEqual(25);
  });

  it("[camera.edge-pan#while-dragging] the focus stops once the drag ends", () => {
    const moving = inputAfter(dragging, { type: "pointermove", x: 1270, y: midHeight, hit: null });
    const panned = hold(camera({ x: 0, y: 0 }, 1000), moving, 0.25);
    expect(panned.focus.x).toBeGreaterThan(0);

    const ended = reduceCameraInput(moving, { type: "edge-drag", active: false });
    expect(hold(panned, ended, 0.25).focus).toEqual(panned.focus);
  });

  it("[camera.edge-pan#outside-zone] pointer just outside the zone does not pan", () => {
    const start = camera({ x: 0, y: 0 }, 1000);
    const input = inputAfter(dragging, { type: "pointermove", x: 1260, y: midHeight, hit: null });

    expect(hold(start, input, 0.5).focus).toEqual({ x: 0, y: 0 });
  });

  it("[camera.edge-pan#left-view] focus stops when the pointer leaves the view", () => {
    const moving = inputAfter(dragging, { type: "pointermove", x: 1270, y: midHeight, hit: null });
    const panned = hold(camera({ x: 0, y: 0 }, 1000), moving, 0.25);
    expect(panned.focus.x).toBeGreaterThan(0);

    const left = reduceCameraInput(moving, { type: "pointerleave" });
    expect(hold(panned, left, 0.25).focus).toEqual(panned.focus);
  });

  it("[camera.edge-pan#left-view] a captured pointer outside the view does not pan", () => {
    const start = camera({ x: 0, y: 0 }, 1000);
    const outside = inputAfter(
      dragging,
      { type: "pointermove", x: 1270, y: midHeight, hit: null },
      { type: "pointermove", x: 1300, y: midHeight, hit: null },
    );

    expect(outside.pointer).toBeNull();
    expect(hold(start, outside, 0.5).focus).toEqual(start.focus);
  });

  it("an orbit keeps counting moves outside the view", () => {
    const input = inputAfter(
      { type: "pointerdown", button: 2, ctrlKey: false, x: 1270, y: midHeight, hit: null },
      { type: "pointermove", x: 1300, y: midHeight, hit: null },
    );

    expect(input.orbit).toEqual({ dx: 30, dy: 0 });
    expect(input.pointer).toBeNull();
  });

  it("top-left corner pans forward and left at the key-pan speed", () => {
    const input = inputAfter(dragging, { type: "pointermove", x: 5, y: 5, hit: null });

    expect(panDirection(input).right).toBeCloseTo(-Math.SQRT1_2);
    expect(panDirection(input).forward).toBeCloseTo(Math.SQRT1_2);
  });

  it("bottom edge pans back, measured against the resized view", () => {
    const input = inputAfter(
      dragging,
      { type: "resize", width: 800, height: 600 },
      { type: "pointermove", x: 400, y: 590, hit: null },
    );

    expect(input.viewport).toEqual({ width: 800, height: 600 });
    expect(panDirection(input)).toEqual({ right: 0, forward: -1 });
  });
});

describe("pan bounds", () => {
  it("[camera.pan-bounds#east] panning past the east edge stops at the edge", () => {
    const params = hold(camera({ x: 900, y: 0 }, 1000), inputAfter(keyDown("KeyD", "d")), 1);

    expect(params.focus.x).toBeCloseTo(914.5, 6);
    expect(params.focus.y).toBeCloseTo(0, 6);
  });

  it("[camera.pan-bounds#tray] panning west stops at the dice tray's far edge", () => {
    const params = hold(camera({ x: -1100, y: 0 }, 1000), inputAfter(keyDown("KeyA", "a")), 1);

    expect(params.focus.x).toBeCloseTo(-1144.5, 6);
    expect(params.focus.y).toBeCloseTo(0, 6);
  });
});

describe("key layout", () => {
  it("[camera.key-layout#azerty] the key in the physical W position pans forward", () => {
    const params = hold(camera({ x: 0, y: 0 }, 1000), inputAfter(keyDown("KeyW", "z")), 0.5);

    expect(focusError(params, 0, 500)).toBeLessThanOrEqual(25);
  });

  it("[camera.key-layout#character-ignored] the key that types w elsewhere does not pan", () => {
    const start = camera({ x: 0, y: 0 }, 1000);
    const params = hold(start, inputAfter(keyDown("KeyZ", "w")), 0.5);

    expect(params.focus).toEqual({ x: 0, y: 0 });
  });
});

describe("reset", () => {
  it("[camera.reset#home] Home returns to the initial overview", () => {
    const away: CameraParams = { focus: { x: 300, y: -200 }, distance: 450, yaw: 130, pitch: 60 };
    const initial = initialCamera(TABLE, VIEW);
    const params = stepCamera(away, inputAfter(keyDown("Home", "Home")), STEP, TABLE);

    expect(params.focus.x).toBeCloseTo(initial.focus.x, 3);
    expect(params.focus.y).toBeCloseTo(initial.focus.y, 3);
    expect(params.distance).toBeCloseTo(initial.distance, 3);
    expect(params.yaw).toBeCloseTo(initial.yaw, 3);
    expect(params.pitch).toBeCloseTo(initial.pitch, 3);
  });

  it("the Reset view button asks for the same reset as Home", () => {
    const input = inputAfter({ type: "reset" });

    expect(input.reset).toBe(true);
  });

  it("a reset is applied once: the next frame clears it", () => {
    const input = inputAfter(keyDown("Home", "Home"));

    expect(input.reset).toBe(true);
    expect(reduceCameraInput(input, { type: "frame" }).reset).toBe(false);
  });

  it("the initial overview faces north at pitch 20 with the table just framed", () => {
    const initial = initialCamera(TABLE, VIEW);

    expect(initial).toMatchObject({ focus: { x: 0, y: 0 }, yaw: 0, pitch: 20 });
    expect(initial.distance).toBe(frameTable(VIEW));
  });

  it("frames the table from further away in a tall, narrow view", () => {
    const wide = frameTable(VIEW);
    const narrow = frameTable({ width: 100, height: 1000 });

    expect(narrow).toBeGreaterThan(2 * Math.max(TABLE.width, TABLE.depth));
    expect(narrow).toBeGreaterThan(wide);
  });

  it("frames a collapsed 0 × 0 view at a finite distance instead of hanging", () => {
    const collapsed = frameTable({ width: 0, height: 0 });

    expect(Number.isFinite(collapsed)).toBe(true);
    expect(collapsed).toBe(frameTable({ width: 1, height: 1 }));
  });

  it("gives up doubling when nothing can fit, such as a NaN view size", () => {
    const distance = frameTable({ width: Number.NaN, height: 720 });

    expect(distance).toBeGreaterThan(0);
  });
});

/** The 3D view of a 1280 × 800 window. */
const DICE_VIEW = { width: 1280, height: 752 };

/** The pixel (from the view's top-left corner) showing a table point. */
function pixelIn(params: CameraParams, view: { width: number; height: number }, point: TablePoint) {
  const view3d = new PerspectiveCamera(FIELD_OF_VIEW, view.width / view.height, 1, 20000);
  applyPose(view3d, poseFromParams(params));
  view3d.updateMatrixWorld();
  const ndc = new Vector3(point.x, 0, -point.y).project(view3d);
  return { x: ((ndc.x + 1) / 2) * view.width, y: ((1 - ndc.y) / 2) * view.height };
}

describe("framing beside the panels", () => {
  const tray = trayRect(TABLE);
  const trayCorners = [-1, 1].flatMap((sx) =>
    [-1, 1].map((sy) => ({
      x: tray.centre.x + (sx * tray.width) / 2,
      y: tray.centre.y + (sy * tray.depth) / 2,
    })),
  );

  /** The tray's projected bounds and centre for a camera in the 1280 × 752 view. */
  function projectedTray(params: CameraParams) {
    const corners = trayCorners.map((corner) => pixelIn(params, DICE_VIEW, corner));
    const xs = corners.map((corner) => corner.x);
    const ys = corners.map((corner) => corner.y);
    return {
      centre: pixelIn(params, DICE_VIEW, tray.centre),
      left: Math.min(...xs),
      right: Math.max(...xs),
      top: Math.min(...ys),
      bottom: Math.max(...ys),
    };
  }

  it("with no inset, centres the rect in the whole view", () => {
    const params = frameRect(tray, DICE_VIEW, FIELD_OF_VIEW);
    const seen = projectedTray(params);

    expect(params.focus).toEqual(tray.centre);
    expect(seen.centre.x).toBeCloseTo(640, 6);
    expect(seen.centre.y).toBeCloseTo(376, 6);
    expect(frameRect(tray, DICE_VIEW, FIELD_OF_VIEW, { right: 0 })).toEqual(params);
    expect(lookAtTray(TABLE, DICE_VIEW)).toEqual(params);
  });

  it("with one panel's inset, frames the tray just inside the uncovered 960 px", () => {
    const params = lookAtTray(TABLE, DICE_VIEW, { right: 320 });
    const seen = projectedTray(params);

    expect(params).toMatchObject({ yaw: 0, pitch: 20 });
    expect(params.focus.x).toBeGreaterThan(tray.centre.x);
    expect(Math.abs(seen.centre.x - 480)).toBeLessThanOrEqual(2);
    expect(Math.abs(seen.centre.y - 376)).toBeLessThanOrEqual(2);
    expect(seen.left).toBeGreaterThanOrEqual(-1e-6);
    expect(seen.right).toBeLessThanOrEqual(960 + 1e-6);
    expect(seen.top).toBeGreaterThanOrEqual(-1e-6);
    expect(seen.bottom).toBeLessThanOrEqual(752 + 1e-6);
    const across = (seen.right - seen.left) / 960;
    const down = (seen.bottom - seen.top) / 752;
    expect(Math.max(across, down)).toBeGreaterThanOrEqual(0.85);
  });

  it("with two panels' inset, centres the tray in the uncovered 640 px", () => {
    const seen = projectedTray(lookAtTray(TABLE, DICE_VIEW, { right: 640 }));

    expect(Math.abs(seen.centre.x - 320)).toBeLessThanOrEqual(2);
    expect(Math.abs(seen.centre.y - 376)).toBeLessThanOrEqual(2);
    expect(seen.left).toBeGreaterThanOrEqual(-1e-6);
    expect(seen.right).toBeLessThanOrEqual(640 + 1e-6);
  });

  it("an inset frames a wide rect from further away, as less of the view is left", () => {
    const wide = { centre: { x: 0, y: 0 }, ...TABLE };
    const whole = frameRect(wide, DICE_VIEW, FIELD_OF_VIEW).distance;
    const beside = frameRect(wide, DICE_VIEW, FIELD_OF_VIEW, { right: 640 }).distance;

    expect(beside).toBeGreaterThan(whole);
  });
});

/** The camera after one frame of `events`. */
function oneFrame(params: CameraParams, ...events: CameraEvent[]): CameraParams {
  return stepCamera(params, inputAfter(...events), STEP, TABLE);
}

function rightDrag(dx: number, dy: number): CameraEvent[] {
  return [
    { type: "pointerdown", button: 2, ctrlKey: false, x: 600, y: 300, hit: null },
    { type: "pointermove", x: 600 + dx, y: 300 + dy, hit: null },
    { type: "pointerup", button: 2 },
  ];
}

describe("orbit", () => {
  it("[camera.orbit#yaw] dragging 100 px right turns the yaw 30°", () => {
    const start = camera({ x: 120, y: -40 }, 1000);
    const params = oneFrame(start, ...rightDrag(100, 0));

    expect(params.yaw).toBeCloseTo(30, 6);
    expect(params.pitch).toBeCloseTo(20, 6);
    expect(params.focus).toEqual(start.focus);
    expect(params.distance).toBe(start.distance);
  });

  it("[camera.orbit#wrap] dragging left past north wraps the yaw", () => {
    const params = oneFrame(camera({ x: 0, y: 0 }, 1000, 10), ...rightDrag(-100, 0));

    expect(params.yaw).toBeCloseTo(340, 6);
  });

  it("[camera.orbit#pitch] dragging 50 px up tilts toward the horizon", () => {
    const params = oneFrame(camera({ x: 0, y: 0 }, 1000), ...rightDrag(0, -50));

    expect(params.pitch).toBeCloseTo(35, 6);
  });

  it("[camera.orbit#pitch-clamp] pitch stays within 0° and 80°", () => {
    const up = oneFrame(camera({ x: 0, y: 0 }, 1000), ...rightDrag(0, -300));
    expect(up.pitch).toBe(80);

    const down = oneFrame(up, ...rightDrag(0, 600));
    expect(down.pitch).toBe(0);
  });

  it("wraps the yaw past 360° and keeps it in [0, 360)", () => {
    const start = camera({ x: 0, y: 0 }, 1000, 350);

    expect(orbit(start, 100, 0).yaw).toBeCloseTo(20, 6);
    expect(orbit(start, -2400, 0).yaw).toBeCloseTo(350, 6);
  });

  it("Ctrl + left-drag orbits, a plain left-drag does not", () => {
    const ctrl = inputAfter(
      { type: "pointerdown", button: 0, ctrlKey: true, x: 0, y: 0, hit: null },
      { type: "pointermove", x: 100, y: 0, hit: null },
    );
    const plain = inputAfter(
      { type: "pointerdown", button: 0, ctrlKey: false, x: 0, y: 0, hit: null },
      { type: "pointermove", x: 100, y: 0, hit: null },
    );

    expect(ctrl.orbit).toEqual({ dx: 100, dy: 0 });
    expect(plain.orbit).toEqual({ dx: 0, dy: 0 });
    expect(plain.orbiting).toBeNull();
  });

  it("moves add up over a frame, and a frame starts the count again", () => {
    const input = inputAfter(
      { type: "pointerdown", button: 2, ctrlKey: false, x: 10, y: 10, hit: null },
      { type: "pointermove", x: 30, y: 5, hit: null },
      { type: "pointermove", x: 60, y: 0, hit: null },
    );
    expect(input.orbit).toEqual({ dx: 50, dy: -10 });

    const next = reduceCameraInput(reduceCameraInput(input, { type: "frame" }), {
      type: "pointermove",
      x: 70,
      y: 0,
      hit: null,
    });
    expect(next.orbit).toEqual({ dx: 10, dy: 0 });
  });

  it("only releasing the orbit button, or losing focus, ends the orbit", () => {
    const dragging = inputAfter({
      type: "pointerdown",
      button: 2,
      ctrlKey: false,
      x: 0,
      y: 0,
      hit: null,
    });
    const otherDown = reduceCameraInput(dragging, {
      type: "pointerdown",
      button: 0,
      ctrlKey: true,
      x: 5,
      y: 5,
      hit: null,
    });

    expect(otherDown.orbiting).toEqual({ button: 2, x: 0, y: 0 });
    expect(reduceCameraInput(dragging, { type: "pointerup", button: 0 }).orbiting).not.toBeNull();
    expect(reduceCameraInput(dragging, { type: "pointerup", button: 2 }).orbiting).toBeNull();
    expect(reduceCameraInput(dragging, { type: "blur" }).orbiting).toBeNull();
  });
});

function wheel(deltaY: number, deltaMode = 0, hit: { x: number; y: number } | null = null) {
  return { type: "wheel", deltaY, deltaMode, hit } as const;
}

describe("zoom", () => {
  it("[camera.zoom#in] scrolling up at the centre zooms in about the focus", () => {
    const start = camera({ x: 0, y: 0 }, 1000);
    const params = oneFrame(start, wheel(-100));
    const aimed = oneFrame(start, wheel(-100, 0, { x: 0, y: 0 }));

    for (const zoomed of [params, aimed]) {
      expect(Math.abs(zoomed.distance - 869.6)).toBeLessThanOrEqual(0.1);
      expect(focusError(zoomed, 0, 0)).toBeLessThanOrEqual(1);
    }
  });

  it("[camera.zoom#out] scrolling down zooms out", () => {
    const params = oneFrame(camera({ x: 0, y: 0 }, 1000), wheel(100));

    expect(Math.abs(params.distance - 1150)).toBeLessThanOrEqual(0.1);
  });

  it("[camera.zoom#limits] distance stays within 100 mm and 1.5 × the long side", () => {
    const near = oneFrame(camera({ x: 0, y: 0 }, 110), wheel(-100));
    expect(near.distance).toBe(100);

    const far = oneFrame(camera({ x: 0, y: 0 }, 2700), wheel(100));
    expect(far.distance).toBeCloseTo(2743.5, 6);
  });

  it("[camera.zoom#toward-cursor] the table point under the pointer stays there", () => {
    const start = initialCamera(TABLE, VIEW);
    const pointer = pixelAt(start, { x: 400, y: 200 });
    const zoomed = oneFrame(start, wheel(-100, 0, tableHitAt(start, pointer)));

    expect(zoomed.distance).toBeLessThan(start.distance);
    const after = tableHitAt(zoomed, pointer);
    expect(after?.x).toBeCloseTo(400, 3);
    expect(after?.y).toBeCloseTo(200, 3);
    expect(zoomed.focus.x).toBeGreaterThan(0);
    expect(zoomed.focus.x / zoomed.focus.y).toBeCloseTo(2, 3);
  });

  it("[camera.zoom#off-table] above the horizon the zoom is about the focus", () => {
    const start = { ...camera({ x: 0, y: 0 }, 1000), pitch: 80 };
    const hit = tableHitAt(start, { x: 640, y: 40 });
    expect(hit).toBeNull();
    const zoomed = oneFrame(start, wheel(-100, 0, hit));

    expect(zoomed.distance).toBeCloseTo(1000 / 1.15, 3);
    expect(focusError(zoomed, 0, 0)).toBeLessThan(1e-6);
  });

  it("zooming about a table point scales the focus toward it, within the table", () => {
    const start = camera({ x: 0, y: 0 }, 1000);
    const toward = zoomAt(start, 0.5, { x: 400, y: 200 }, TABLE);

    expect(toward.distance).toBe(500);
    expect(toward.focus).toEqual({ x: 200, y: 100 });

    const out = oneFrame(camera({ x: 900, y: 0 }, 1000), wheel(500, 0, { x: 0, y: 0 }));
    expect(out.focus.x).toBe(914.5);
  });

  it("a clamped zoom moves the focus only as far as the distance changed", () => {
    const params = zoomAt(camera({ x: 0, y: 0 }, 110), 0.5, { x: 400, y: 0 }, TABLE);

    expect(params.distance).toBe(100);
    expect(params.focus.x).toBeCloseTo(400 - 400 * (100 / 110), 6);
  });
});

describe("wheel units", () => {
  it("[camera.wheel-units#lines] a line counts 40 px", () => {
    const params = oneFrame(camera({ x: 0, y: 0 }, 1000), wheel(-3, 1));

    expect(Math.abs(params.distance - 845.6)).toBeLessThanOrEqual(0.1);
  });

  it("[camera.wheel-units#smooth] ten small events zoom as far as one big one", () => {
    const events = Array.from({ length: 10 }, () => wheel(-10));
    const params = oneFrame(camera({ x: 0, y: 0 }, 1000), ...events);

    expect(Math.abs(params.distance - 869.6)).toBeLessThanOrEqual(0.1);
  });

  it("[camera.wheel-units#momentum] a swipe with momentum zooms by its summed delta", () => {
    const params = oneFrame(
      camera({ x: 0, y: 0 }, 1000),
      wheel(-40),
      wheel(-30),
      wheel(-20),
      wheel(-10),
    );

    expect(Math.abs(params.distance - 869.6)).toBeLessThanOrEqual(0.1);
  });

  it("spread over frames, small events still zoom as far as one big one", () => {
    let params = camera({ x: 0, y: 0 }, 1000);
    for (let i = 0; i < 10; i++) {
      params = oneFrame(params, wheel(-10));
    }

    expect(Math.abs(params.distance - 869.6)).toBeLessThanOrEqual(0.1);
  });

  it("a page counts the view's height, and a frame clears the pending wheel", () => {
    const input = inputAfter(wheel(1, 2, { x: 5, y: 6 }));

    expect(input.wheel).toEqual({ pixels: VIEW.height, hit: { x: 5, y: 6 } });
    expect(reduceCameraInput(input, { type: "frame" }).wheel).toEqual({ pixels: 0, hit: null });
  });
});

/** The camera of the 1280 × 720 view. */
function viewOf(params: CameraParams): PerspectiveCamera {
  const view = new PerspectiveCamera(FIELD_OF_VIEW, VIEW.width / VIEW.height, 1, 20000);
  applyPose(view, poseFromParams(params));
  view.updateMatrixWorld();
  return view;
}

/** The pixel of the 1280 × 720 view over a table point. */
function pixelAt(params: CameraParams, point: TablePoint): ScreenPoint {
  const ndc = new Vector3(point.x, 0, -point.y).project(viewOf(params));
  return { x: ((ndc.x + 1) / 2) * VIEW.width, y: ((1 - ndc.y) / 2) * VIEW.height };
}

/** The table point under a pixel of the 1280 × 720 view, or null above the horizon. */
function tableHitAt(params: CameraParams, pixel: ScreenPoint): TablePoint | null {
  const view = viewOf(params);
  const raycaster = new Raycaster();
  const ndc = new Vector2((pixel.x / VIEW.width) * 2 - 1, 1 - (pixel.y / VIEW.height) * 2);
  raycaster.setFromCamera(ndc, view);
  const hit = raycaster.ray.intersectPlane(new Plane(new Vector3(0, 1, 0), 0), new Vector3());
  return hit === null ? null : { x: hit.x, y: -hit.z };
}

const TOP_DOWN: CameraParams = { focus: { x: 0, y: 0 }, distance: 1000, yaw: 0, pitch: 0 };
const CENTRE = { x: 640, y: 360 };
const SPACE_DOWN: CameraEvent = { type: "keydown", code: "Space", key: " " };
const SPACE_UP: CameraEvent = { type: "keyup", code: "Space", key: " " };

/**
 * Presses `button` at `from` and moves to `to` in `steps` moves, a frame after each; the edge
 * supplies each event's table hit against the camera as it is then.
 */
function grabDrag(
  params: CameraParams,
  input: CameraInput,
  drag: { button: number; from: ScreenPoint; to: ScreenPoint; steps?: number },
): { params: CameraParams; input: CameraInput } {
  const { button, from, to, steps = 10 } = drag;
  let current = params;
  let state = reduceCameraInput(input, {
    type: "pointerdown",
    button,
    ctrlKey: false,
    ...from,
    hit: tableHitAt(current, from),
  });
  for (let i = 1; i <= steps; i++) {
    const at = {
      x: from.x + ((to.x - from.x) * i) / steps,
      y: from.y + ((to.y - from.y) * i) / steps,
    };
    state = reduceCameraInput(state, { type: "pointermove", ...at, hit: tableHitAt(current, at) });
    current = stepCamera(current, state, STEP, TABLE);
    state = reduceCameraInput(state, { type: "frame" });
  }
  return { params: current, input: reduceCameraInput(state, { type: "pointerup", button }) };
}

describe("drag pan", () => {
  it("[camera.drag-pan#middle] middle-dragging 100 px right moves the focus 115.1 mm west", () => {
    const { params } = grabDrag(TOP_DOWN, initialCameraInput(VIEW), {
      button: 1,
      from: CENTRE,
      to: { x: 740, y: 360 },
    });

    expect(focusError(params, -115.1, 0)).toBeLessThanOrEqual(1);
    expect(params.yaw).toBe(TOP_DOWN.yaw);
    expect(params.pitch).toBe(TOP_DOWN.pitch);
    expect(params.distance).toBe(TOP_DOWN.distance);
  });

  it("[camera.drag-pan#space] Space and a left drag 100 px down move the focus 115.1 mm north", () => {
    const spaced = inputAfter(SPACE_DOWN);
    const { params, input } = grabDrag(TOP_DOWN, spaced, {
      button: 0,
      from: CENTRE,
      to: { x: 640, y: 460 },
    });

    expect(focusError(params, 0, 115.1)).toBeLessThanOrEqual(1);
    expect(input.panning).toBeNull();
    expect(reduceCameraInput(input, SPACE_UP).spaceHeld).toBe(false);
  });

  it("[camera.drag-pan#bounds] panning stops at the table's east edge", () => {
    const { params } = grabDrag({ ...TOP_DOWN, focus: { x: 900, y: 0 } }, inputAfter(), {
      button: 1,
      from: CENTRE,
      to: { x: 440, y: 360 },
    });

    expect(params.focus.x).toBeCloseTo(914.5, 6);
    expect(params.focus.y).toBeCloseTo(0, 6);
  });

  it("[camera.drag-pan#horizon] the pointer above the horizon holds the view still", () => {
    const start = { ...TOP_DOWN, pitch: 80 };
    const { params } = grabDrag(start, inputAfter(), {
      button: 1,
      from: CENTRE,
      to: { x: 640, y: 100 },
      steps: 1,
    });

    expect(tableHitAt(start, { x: 640, y: 100 })).toBeNull();
    expect(params).toEqual(start);
  });

  it("dragging back to the press point returns the focus, so the grab never drifts", () => {
    const there = grabDrag(TOP_DOWN, inputAfter(), {
      button: 1,
      from: CENTRE,
      to: { x: 900, y: 100 },
    });
    const pitched = { ...TOP_DOWN, pitch: 40, yaw: 30 };
    const away = grabDrag(pitched, inputAfter(), {
      button: 1,
      from: CENTRE,
      to: { x: 500, y: 500 },
    });
    const back = grabDrag(away.params, away.input, {
      button: 1,
      from: { x: 500, y: 500 },
      to: CENTRE,
    });

    expect(focusError(there.params, 0, 0)).toBeGreaterThan(100);
    expect(focusError(back.params, 0, 0)).toBeLessThanOrEqual(0.01);
  });

  it("grabPan moves the focus by the anchor minus the hit", () => {
    const params = grabPan(TOP_DOWN, { x: 10, y: 20 }, { x: 40, y: -10 });

    expect(params).toEqual({ ...TOP_DOWN, focus: { x: -30, y: 30 } });
  });
});

describe("drag pan input", () => {
  const press = (button: number, hit: TablePoint | null = { x: 1, y: 2 }): CameraEvent => ({
    type: "pointerdown",
    button,
    ctrlKey: false,
    x: 640,
    y: 360,
    hit,
  });

  it("Space down and up set and clear spaceHeld; blur and a hidden page clear it", () => {
    const held = inputAfter(SPACE_DOWN);

    expect(held.spaceHeld).toBe(true);
    expect(reduceCameraInput(held, SPACE_UP).spaceHeld).toBe(false);
    expect(reduceCameraInput(held, { type: "blur" }).spaceHeld).toBe(false);
  });

  it("the middle button, or the left with Space, anchors on the table point pressed", () => {
    expect(inputAfter(press(1)).panning).toEqual({ button: 1, anchor: { x: 1, y: 2 }, hit: null });
    expect(inputAfter(SPACE_DOWN, press(0)).panning).toEqual({
      button: 0,
      anchor: { x: 1, y: 2 },
      hit: null,
    });
    expect(inputAfter(press(0)).panning).toBeNull();
    expect(inputAfter(press(2)).panning).toBeNull();
  });

  it("a press above the horizon grabs nothing", () => {
    expect(inputAfter(press(1, null)).panning).toBeNull();
  });

  it("a move records the hit, a frame consumes it, and only the pan's button ends it", () => {
    const moved = inputAfter(press(1), {
      type: "pointermove",
      x: 700,
      y: 360,
      hit: { x: 5, y: 2 },
    });

    expect(moved.panning?.hit).toEqual({ x: 5, y: 2 });
    expect(reduceCameraInput(moved, { type: "frame" }).panning?.hit).toBeNull();
    expect(reduceCameraInput(moved, { type: "pointerup", button: 0 }).panning).not.toBeNull();
    expect(reduceCameraInput(moved, { type: "pointerup", button: 1 }).panning).toBeNull();
    expect(reduceCameraInput(moved, { type: "blur" }).panning).toBeNull();
  });

  it("while panning, a right press doesn't orbit, and while orbiting a middle press doesn't pan", () => {
    expect(inputAfter(press(1), press(2)).orbiting).toBeNull();
    expect(inputAfter(press(2), press(1)).panning).toBeNull();
  });
});
