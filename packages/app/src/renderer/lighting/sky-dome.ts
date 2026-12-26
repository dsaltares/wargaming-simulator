import { BackSide, Mesh, ShaderMaterial, SphereGeometry } from "three";
import { hexToLinear } from "#/logic/linear-colour.ts";
import type { SkyWithGround } from "#/logic/sky.ts";
import { SKY_CLOUDS, SKY_GRADIENT } from "#/logic/sky-colours.ts";

/** How the sky looks behind the table, or the light it gives (`light.true-colours`). */
export type SkyVersion = "look" | "light";

/** Any radius inside the near and far planes of the cameras that draw it. */
export const SKY_DOME_RADIUS = 5;

const VERTEX_SHADER = /* glsl */ `
varying vec3 vDirection;
void main() {
  vDirection = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

// The gradient is `skyColour` of logic/sky.ts; the clouds are added on top of it.
const FRAGMENT_SHADER = /* glsl */ `
uniform vec3 zenith;
uniform vec3 horizon;
uniform vec3 haze;
uniform vec3 ground;
uniform float skyCurve;
uniform float hazeBand;
uniform float groundCurve;
uniform vec3 cloudColour;
uniform float cover;
uniform float brightness;
uniform float overcastShade;
uniform float cloudScale;
uniform float softness;
uniform float fadeBand;
uniform float lightTint;
uniform float lightStrength;
varying vec3 vDirection;

float hash(vec3 p) {
  p = fract(p * 0.3183099 + 0.1);
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}

float noise(vec3 x) {
  vec3 i = floor(x);
  vec3 f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x),
        mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x),
        mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y),
    f.z);
}

float fbm(vec3 p) {
  float sum = 0.0;
  float amplitude = 0.5;
  for (int octave = 0; octave < 4; octave++) {
    sum += amplitude * noise(p);
    p *= 2.03;
    amplitude *= 0.5;
  }
  return sum / 0.9375;
}

vec3 gradient(float up) {
  if (up >= 0.0) {
    return mix(horizon, zenith, pow(up, skyCurve));
  }
  float down = -up;
  if (down < hazeBand) {
    return mix(horizon, haze, down / hazeBand);
  }
  return mix(haze, ground, pow((down - hazeBand) / (1.0 - hazeBand), groundCurve));
}

float cloudAmount(vec3 direction) {
  if (direction.y <= 0.0) {
    return 0.0;
  }
  vec2 layer = direction.xz / (direction.y + 0.15);
  float threshold = 1.0 - cover;
  float cloud = smoothstep(threshold, threshold + softness, fbm(vec3(layer * cloudScale, 0.5)));
  return cloud * smoothstep(0.0, fadeBand, direction.y);
}

void main() {
  vec3 direction = normalize(vDirection);
  vec3 cloud = mix(horizon, cloudColour, brightness) * (1.0 - overcastShade * cover);
  vec3 colour = mix(gradient(direction.y), cloud, cloudAmount(direction));
  vec3 grey = vec3(dot(colour, vec3(0.2126, 0.7152, 0.0722)));
  gl_FragColor = vec4(mix(grey, colour, lightTint) * lightStrength, 1.0);
}
`;

function lightOf(sky: SkyWithGround, version: SkyVersion) {
  return version === "look"
    ? { lightTint: 1, lightStrength: 1 }
    : { lightTint: sky.lightTint, lightStrength: sky.lightStrength };
}

function uniformsOf(sky: SkyWithGround, version: SkyVersion) {
  const values = {
    zenith: hexToLinear(sky.zenith),
    horizon: hexToLinear(sky.horizon),
    haze: hexToLinear(sky.haze),
    ground: hexToLinear(sky.ground),
    ...SKY_GRADIENT,
    cloudColour: hexToLinear(SKY_CLOUDS.colour),
    cover: sky.clouds,
    brightness: SKY_CLOUDS.brightness,
    overcastShade: SKY_CLOUDS.overcastShade,
    cloudScale: SKY_CLOUDS.scale,
    softness: SKY_CLOUDS.softness,
    fadeBand: SKY_CLOUDS.fadeBand,
    ...lightOf(sky, version),
  };
  return Object.fromEntries(Object.entries(values).map(([name, value]) => [name, { value }]));
}

// req: sky.mats, sky.ground, light.sky
/** A sphere around the origin painted with the sky, to be drawn from its centre into a cube map. */
export function createSkyDome(sky: SkyWithGround, version: SkyVersion): Mesh {
  const material = new ShaderMaterial({
    uniforms: uniformsOf(sky, version),
    vertexShader: VERTEX_SHADER,
    fragmentShader: FRAGMENT_SHADER,
    side: BackSide,
    depthWrite: false,
  });
  return new Mesh(new SphereGeometry(SKY_DOME_RADIUS, 64, 32), material);
}

export function disposeSkyDome(dome: Mesh): void {
  dome.geometry.dispose();
  (dome.material as ShaderMaterial).dispose();
}
