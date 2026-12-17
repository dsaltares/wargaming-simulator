// req: terrain.render
// Overlays skip the depth test and are drawn last, so a hill never hides them. Stand outlines
// skip it too, but are drawn before the stands, so a base still covers its own outline.
export const OVERLAY_RENDER_ORDER = 10;
export const STAND_RENDER_ORDER = 4;
