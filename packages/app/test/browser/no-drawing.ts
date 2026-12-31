// Software WebGL rasterises in one GPU process that every test page shares, and drawing took most
// of the suite's time. Scenes still mount, compile shaders and run frames; only pixels are skipped.
const gl = WebGL2RenderingContext.prototype;

const skip = () => undefined;
gl.clear = skip;
gl.drawArrays = skip;
gl.drawArraysInstanced = skip;
gl.drawElements = skip;
gl.drawElementsInstanced = skip;

gl.readPixels = () => {
  throw new Error("Nothing is drawn here: name a test that reads pixels *.pixels.test.ts(x)");
};
