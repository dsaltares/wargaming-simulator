import { Color, type Scene, SRGBColorSpace } from "three";

const BACKGROUND_VARIABLE = "--background";

/**
 * A CSS colour in any syntax the browser knows (the theme uses `oklch()`), as sRGB bytes: a 2D
 * canvas parses it and converts it for us.
 */
function cssColourToRgb(colour: string): [r: number, g: number, b: number] {
  const context = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  if (context === null) {
    return [0, 0, 0];
  }
  context.fillStyle = colour;
  context.fillRect(0, 0, 1, 1);
  const [r = 0, g = 0, b = 0] = context.getImageData(0, 0, 1, 1).data;
  return [r, g, b];
}

// req: theme.scene
/** The active theme's background colour, read from the CSS variable on <html>. */
export function themeBackground(): Color {
  const value = getComputedStyle(document.documentElement)
    .getPropertyValue(BACKGROUND_VARIABLE)
    .trim();
  const [r, g, b] = cssColourToRgb(value);
  return new Color().setRGB(r / 255, g / 255, b / 255, SRGBColorSpace);
}

// req: theme.scene
/**
 * Paints the scene background in the theme's background colour now and whenever the theme
 * changes (the `dark` class on <html>), without touching the camera. Returns the detach function.
 */
export function attachSceneBackground(scene: Scene, invalidate: () => void): () => void {
  const apply = () => {
    scene.background = themeBackground();
    invalidate();
  };
  apply();
  const observer = new MutationObserver(apply);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
  return () => observer.disconnect();
}
