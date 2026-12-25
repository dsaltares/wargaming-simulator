# Proposal

## Why

The 3D view looks flat. Two lights of equal strength wash everything out, nothing casts a shadow, and
49 of the 52 terrain model files are marked as metal, so their shaded sides are drawn black. The view
should look good by default, with no settings to find.

## What Changes

- **Sun and shadows.** One sun lights the table. Terrain, stands, loose tokens, dice, the tray and the
  table itself cast soft shadows. Overlays, such as outlines and rulers, don't.
- **A sky per mat.** Each of the seven mats gets its own drawn sky, from clear blue over Grass to smoky
  red over Volcanic, with a hazy ground around the table in the mat's colour. The sky also lights the
  shaded sides of things, so a desert game looks warm and a snowy one cold.
- **Bounced light.** Sunlight reflected by the ground and the terrain lights what is near it. It is
  worked out in the background after the terrain changes, and never holds up play.
- **Natural model colours.** No terrain model looks like metal any more, and the nature kit's mint trees
  and salmon rocks become green, brown and grey. The gallery's thumbnails are redrawn to match.
- **BREAKING: the 3D view ignores the theme.** Light and dark change the toolbar, menus, panels, dialogs
  and labels only. The background, dice, rulers and warning outlines look the same in both. This replaces
  `theme.scene`.

## Out of scope

- A lighting or quality setting, and a choice of sky, weather or time of day.
- Moving clouds, or anything else that animates while nothing happens.
- Reflections, bloom, screen-space ambient occlusion and other post-processing.
- Photographic skies, new models or new mat textures.
- Light bounced by stands, tokens and dice: they are too small for it to show.

## Capabilities

### New Capabilities

- `scene-lighting`: the sun, shadows, skies, bounced light and terrain model colours of the 3D view.

### Modified Capabilities

- `app-shell`: the 3D view ignores the theme instead of following it.
- `unit-tools`: the coherency warning outline has one colour.

## Impact

- `packages/app`: a new `renderer/lighting/` folder, sky data next to the mats, shadow flags on the
  meshes, the model loader, the theme's colours in the renderer, and the terrain thumbnails.
- No new dependency and no new asset apart from the thumbnails. `packages/core`, saved games and the
  server don't change.
