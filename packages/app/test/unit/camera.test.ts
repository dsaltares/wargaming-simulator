import { describe, expect, it } from "vitest";
import {
  type CameraParams,
  FIELD_OF_VIEW,
  frameTable,
  initialCamera,
  poseFromParams,
  stepCamera,
} from "../../src/logic/camera.ts";
import {
  type CameraEvent,
  type CameraInput,
  initialCameraInput,
  panDirection,
  reduceCameraInput,
} from "../../src/logic/camera-input.ts";

const TABLE = { width: 1829, depth: 1219 };
const VIEW = { width: 1280, height: 720 };
const STEP = 1 / 60;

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

  it("[camera.edge-pan#right] pointer in the right edge zone pans right", () => {
    const input = inputAfter({ type: "pointermove", x: 1270, y: midHeight });
    const params = hold(camera({ x: 0, y: 0 }, 1000), input, 0.5);

    expect(focusError(params, 500, 0)).toBeLessThanOrEqual(25);
  });

  it("[camera.edge-pan#outside-zone] pointer just outside the zone does not pan", () => {
    const start = camera({ x: 0, y: 0 }, 1000);
    const input = inputAfter({ type: "pointermove", x: 1260, y: midHeight });

    expect(hold(start, input, 0.5).focus).toEqual({ x: 0, y: 0 });
  });

  it("[camera.edge-pan#left-view] focus stops when the pointer leaves the view", () => {
    const moving = inputAfter({ type: "pointermove", x: 1270, y: midHeight });
    const panned = hold(camera({ x: 0, y: 0 }, 1000), moving, 0.25);
    expect(panned.focus.x).toBeGreaterThan(0);

    const left = reduceCameraInput(moving, { type: "pointerleave" });
    expect(hold(panned, left, 0.25).focus).toEqual(panned.focus);
  });

  it("top-left corner pans forward and left at the key-pan speed", () => {
    const input = inputAfter({ type: "pointermove", x: 5, y: 5 });

    expect(panDirection(input).right).toBeCloseTo(-Math.SQRT1_2);
    expect(panDirection(input).forward).toBeCloseTo(Math.SQRT1_2);
  });

  it("bottom edge pans back, measured against the resized view", () => {
    const input = inputAfter(
      { type: "resize", width: 800, height: 600 },
      { type: "pointermove", x: 400, y: 590 },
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

  it("a reset is applied once: the next frame clears it", () => {
    const input = inputAfter(keyDown("Home", "Home"));

    expect(input.reset).toBe(true);
    expect(reduceCameraInput(input, { type: "frame" }).reset).toBe(false);
  });

  it("the initial overview faces north at pitch 20 with the table just framed", () => {
    const initial = initialCamera(TABLE, VIEW);

    expect(initial).toMatchObject({ focus: { x: 0, y: 0 }, yaw: 0, pitch: 20 });
    expect(initial.distance).toBe(frameTable(TABLE, VIEW, FIELD_OF_VIEW));
  });

  it("frames the table from further away in a tall, narrow view", () => {
    const wide = frameTable(TABLE, VIEW, FIELD_OF_VIEW);
    const narrow = frameTable(TABLE, { width: 100, height: 1000 }, FIELD_OF_VIEW);

    expect(narrow).toBeGreaterThan(2 * Math.max(TABLE.width, TABLE.depth));
    expect(narrow).toBeGreaterThan(wide);
  });

  it("frames a collapsed 0 × 0 view at a finite distance instead of hanging", () => {
    const collapsed = frameTable(TABLE, { width: 0, height: 0 }, FIELD_OF_VIEW);

    expect(Number.isFinite(collapsed)).toBe(true);
    expect(collapsed).toBe(frameTable(TABLE, { width: 1, height: 1 }, FIELD_OF_VIEW));
  });

  it("gives up doubling when nothing can fit, such as a NaN view size", () => {
    const distance = frameTable(TABLE, { width: Number.NaN, height: 720 }, FIELD_OF_VIEW);

    expect(distance).toBeGreaterThan(0);
  });
});
