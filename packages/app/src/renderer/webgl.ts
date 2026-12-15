// req: table.webgl-missing
/** Whether the browser can create a WebGL 2 context. The probe context is released at once. */
export function supportsWebgl2(): boolean {
  const context = document.createElement("canvas").getContext("webgl2");
  if (context === null) {
    return false;
  }
  context.getExtension("WEBGL_lose_context")?.loseContext();
  return true;
}

export const WEBGL_MISSING_MESSAGE =
  "This app needs WebGL 2, which your browser or device doesn't provide.";
