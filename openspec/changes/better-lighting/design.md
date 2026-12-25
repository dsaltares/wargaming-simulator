# Design

## Context

Builds on `docs/architecture.md` ("The table and its mat", "Terrain on screen", frames on demand, the one
`FrameLoop` of `FrameEdge`s). See proposal.md for why.

A spike on 2026-12-25 drove the running app from outside, with a 6 × 4 ft battle (11 terrain pieces, 119
stands, 8 dice), on an Apple GPU at 2880 × 1800 and on SwiftShader at 1440 × 900, which is what CI has:

| Set-up | Apple GPU, per frame | SwiftShader, per frame |
|---|---|---|
| Today | 3–6 ms | 40 ms |
| Sky light only | not measured | 60 ms |
| Sky light, sun, 4096² shadow map redrawn every frame | 5–8 ms | not measured in the same run |
| The same, shadow map kept between frames | not measured | 78 ms |
| Plus screen-space ambient occlusion (`GTAOPass`) | 21–29 ms | not measured |

SwiftShader times vary by about a factor of two between runs; the 40, 60 and 78 ms are from one run.

- 44 nature-kit and 5 space-kit GLBs leave out `metallicFactor`, whose glTF default is 1. Metal has no
  diffuse light, hence the black shaded sides. Made matte, their base colours come out mint and salmon.
- A probe grid of 33 × 4 × 20 took 1.6 s on the Apple GPU for two passes with stands hidden, about 0.3 ms per
  probe and pass, and 33 s on SwiftShader. With stands drawn it was several times slower.

## Goals / Non-Goals

**Goals:**
- Every look decision is data in one place, so tuning a sky never touches rendering code.
- A still scene still costs nothing.

**Non-Goals:**
- Physical accuracy. The numbers below are starting values, tuned by eye within the specs' limits.

## Decisions

### 1. Skies are data plus one pure function (`sky.mats`, `sky.ground`, `light.true-colours`)

- `logic/sky-colours.ts` (the lint rule on stray colours only allows them in `*colours.ts`): `SKIES: Record<Mat, Sky>` with zenith, horizon and haze colours, cloud cover, sun colour and
  strength, and sky-light strength and tint. The ground colour is read from `MATS`, never repeated.
- `logic/sky.ts`: `skyColour(sky, direction)` gives the background without clouds. The shader in `renderer/lighting/sky-dome.ts`
  is the same formula plus noise clouds, which fade out towards the horizon. Unit tests prove `#down` and
  `#seam` on the function; one browser test compares a few rendered directions with it.
- Starting values:

| Mat | Zenith | Horizon | Haze | Clouds | Sun | Sun strength |
|---|---|---|---|---|---|---|
| `grass` | `#4f8fd0` | `#cfe0ea` | `#b9c6b0` | 0.55 | `#fff0d8` | 3.4 |
| `grass-dirt` | `#6a9fd0` | `#dde3dc` | `#c9c7a6` | 0.4 | `#fff0d8` | 3.4 |
| `forest-floor` | `#7d9196` | `#c9d2c8` | `#a9ada0` | 0.85 | `#fff6e6` | 2.8 |
| `wasteland` | `#8f9aa0` | `#ddd2b4` | `#bfb08c` | 0.5 | `#fff0d4` | 3.2 |
| `desert` | `#3f86cc` | `#f0dcb8` | `#e6d0a8` | 0.15 | `#ffeed0` | 3.6 |
| `snow` | `#8fa6bb` | `#e4e9ee` | `#dde3e8` | 0.8 | `#f8f6ff` | 2.6 |
| `volcanic` | `#33262a` | `#b5583a` | `#6e3d2e` | 0.7 | `#ffecd6` | 3.4 |

- The light a sky gives is separate from how it looks: its colours are mixed towards their own grey until
  they meet `light.true-colours`. In the spike an untreated Volcanic sky turned every colour orange.
- *Alternatives:* CC0 photographic HDRIs (rejected by the human: 1–2 MB each, and photographed ground clashes with
  low-poly pieces in a view that mostly looks down); Three's `Sky` addon (rejected: only clear daylight skies,
  and nothing below the horizon).

### 2. The sky is rendered once per mat (`light.sky`)

- On a mat change the dome is drawn into a 1024² half-float cube map for `scene.background`, and its tinted version
  through `PMREMGenerator` for `scene.environment`. Both are cached per mat, and disposed with the view.
- `renderer/lighting/scene-lighting.tsx` holds the sun, the sky and the ground, and replaces the two lights
  and `SceneBackground` in `game-scene.tsx`, and the two lights in `thumbnail-view.tsx`, which keeps its neutral
  background.
- Tone mapping becomes `NeutralToneMapping`, exposure about 1.1: ACES, React Three Fiber's default, turned player
  reds pink. AgX was rejected: it greys saturated colours.
- The ground under the table is a `ShadowMaterial` plane at −70 mm, with no raycast and no depth writes.

### 3. One fitted shadow map, redrawn only when a caster changes (`light.shadow-*`)

- One `DirectionalLight` with a 4096² `PCFShadowMap` (`PCFSoftShadowMap` was removed from Three), radius 4, and a
  normal bias near 0.6 mm: a base is only 3 mm tall, so larger biases lose its shadow. `logic/shadow-area.ts`
  fits the light's box to the table, the tray and 300 mm of height. That is about 0.6 mm per texel on a 6 × 4 ft
  table and 1.4 mm on the largest.
- `shadowMap.autoUpdate` is off. A `ShadowUpdate` frame edge, last in the `FrameLoop`, sets `needsUpdate` when
  a caster changed, was added or was removed, such as a stand taken off the table. It compares the casters' world matrices, geometry and visibility with those of the last
  shadow draw. That finds previews, which move Three objects without any store, with no call to remember at
  each place that moves something. It keeps its scratch objects at module level (`no-frame-allocation`).
- Meshes set `castShadow` and `receiveShadow` where they are declared. The default is neither, so overlays need
  no change. Loaded models get theirs in `clippedClone` and `ScatterItems`.
- Clipped materials set `clipShadows`, or cut-off parts would still cast (`light.shadow-clip`).
- *Alternatives:* cascaded shadow maps (rejected: they follow the camera, so they would be redrawn on every camera
  frame); variance shadow maps (rejected: light leaks where thin bases meet the table); marking the shadows
  dirty by hand at each change (rejected: one forgotten place leaves a stale shadow).

### 4. Bounced light is Three's probe grid (`light.bounce`, `light.bounce-update`)

- `LightProbeGridWebGL` (`three/addons`, 0.187) works with the plain `WebGLRenderer`: it renders small cube maps from
  a grid of points and stores them as spherical harmonics in a 3D texture that the standard materials read.
- One pass, `pass: 0`, holds the sky and everything lit directly, which is one bounce. A second pass doubles
  the work for a difference that couldn't be seen.
- `logic/probe-grid.ts` sizes it: cells of 75 mm or more, 4 layers, at most 3000 probes, so the largest table has
  larger cells. The box holds the table, the tray and the tallest piece with a cell to spare. Surfaces outside
  it get no soft light at all: in the spike a steeple above the box turned black.
- `logic/bounce-schedule.ts` is a pure state machine (idle → waiting 300 ms → working → done) driven by `update(dt)`,
  the change signals and "is the player busy". `renderer/lighting/bounce-edge.ts` is its `FrameEdge`: it bakes a
  range of probes per frame with `start` and `count`, and calls `invalidate()` only while work is left. It starts
  at 16 probes per frame and halves that, down to 1, when frames take longer than 50 ms.
- It works into a second grid and swaps the two when finished, since a half-filled grid is black where it is
  empty. With a grid in use `scene.environment` is `null`: the grid already holds the sky, and Three adds the
  two. A mat change drops the grid and restores the environment at once.
- While probes render, stands, tokens, dice and overlays are hidden, and restored before the frame is drawn. The
  sky's light version is the background then, not the one the player sees.
- The bake redraws the shadow map without stands, so the edge asks for a normal redraw afterwards.
- `App` takes an optional `bouncedLight` prop, which only `main.tsx` sets, as with `autosave`: a bake takes tens of
  seconds on CI's software renderer. The tests of `light.bounce*` turn it on with a tiny grid.
- *Alternatives:* `GTAOPass` (rejected: three times the frame cost, and it isn't bounced light); screen-space global
  illumination (rejected: needs the WebGPU renderer); a baked light map (rejected: needs a second set of UVs for
  every model); sky light only (offered, and the human chose bounced light too).

### 5. Models are made matte and recoloured when loaded (`light.natural-models`)

- `model-loader.ts` sets metalness 0 on every loaded material, and gives materials from the nature kit the colour of
  their name from `NATURE_COLOURS` in `colours.ts`. A name that isn't listed keeps its own colour.
- Starting values: `leafsGreen` `#5f8038`, `leafsDark` `#3f6236`, `grass` `#6d8a3f`, `woodBark` `#6e4c33`,
  `woodBarkDark` `#54392a`, `wood` `#8a6440`, `stone` `#97928a`, `stoneDark` `#77726b`, `dirt` `#7d6248`.
- Thumbnails are regenerated with `yarn workspace @wargaming/app thumbnails`.
- *Alternative:* editing the GLB files (rejected: they stay byte for byte as their licence file describes them).

### 6. The renderer forgets the theme (`theme.canvas`)

- `MEASURE_COLOUR`, `WARNING_COLOUR` and `DIE_COLOURS` become single values, today's light ones: `#0891b2`, `#dc2626`, and
  ivory dice with dark ink, which also stand out best on the tray's red felt.
- `scene-background.ts` and `theme-class.ts` go, and nothing in `renderer/` reads the theme. HTML labels over the view
  keep following it through CSS.

### Tests

`light.casters`, `light.shadow-*` and `sky.mats` are browser tests on named objects (`sun`, `sky-ground`) and flags, and on
counts of shadow draws. `light.shadow-clip` checks the clipping planes and `clipShadows`. Sizes, colours and the schedule are
unit tests in `logic/`. The exception to "never pixels" is `light.bounce#colour` and the dome comparison in §1, which read
values back from small render targets, not from the screen.

## Risks / Trade-offs

- [CI's browser tests get slower, about twice the time per drawn frame] → The shadow map is kept between frames, and
  bounced light is off there. If suites still time out, tests may pass a smaller shadow map through `App`.
- [`LightProbeGridWebGL` is a young addon] → It is used in one file, and Three's version is already pinned with `~`. The
  last ticket adds it, so everything else works without it.
- [Probes inside a building are dark and can darken the ground beside it] → It reads as contact shading. Cells of
  75 mm looked right in the spike.
- [The light changes slightly when the bounced light arrives, and the first swap compiles shaders] → The two are matched
  in strength, and materials are compiled ahead with `compileAsync`.

## How to run it

```sh
corepack enable && yarn install && yarn dev     # http://localhost:5173
```

Add a hill, a wood, a village and a barn from "Add" › "Add terrain", and tilt the camera down with the right mouse
button. Drag a stand and watch its shadow, then try each mat in "Game" › "Table". Switch "Game" › "Theme": the
view doesn't change. A few seconds after the last terrain change, shaded walls take on the ground's colour.
