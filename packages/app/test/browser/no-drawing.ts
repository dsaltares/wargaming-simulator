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

// Smoothing the edges of a canvas nothing is drawn on took most of the GPU process's time.
const getContext = HTMLCanvasElement.prototype.getContext;
HTMLCanvasElement.prototype.getContext = new Proxy(getContext, {
  apply: (target, canvas, [type, options]) =>
    Reflect.apply(target, canvas, [
      type,
      type === "webgl2" ? { ...options, antialias: false } : options,
    ]),
});
