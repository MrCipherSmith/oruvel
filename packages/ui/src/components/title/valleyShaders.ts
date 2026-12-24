// The shaders of the living valley of the title. One light for everything: a low
// sun, a cool sky from above, and haze that takes the sun's colour towards the sun.

const HEAD = "#version 300 es\nprecision highp float;\n";

/** Sky and haze: used by the sky itself and by everything that fades into it. */
const AIR = `
uniform vec3 uSun;
uniform vec3 uZenith;
uniform vec3 uUpper;
uniform vec3 uBlush;
uniform vec3 uGlow;
uniform vec3 uSunColour;
uniform float uTime;
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float layered(vec2 p) { return noise(p) * 0.5 + noise(p * 2.03 + 7.0) * 0.27 + noise(p * 4.1 + 3.0) * 0.15 + noise(p * 8.2 + 1.0) * 0.08; }
vec3 air(vec3 dir) {
  float h = max(dir.y, 0.0);
  float towards = max(dot(normalize(vec3(dir.x, 0.0, dir.z)), normalize(vec3(uSun.x, 0.0, uSun.z))), 0.0);
  vec3 low = mix(uBlush, uGlow, pow(towards, 9.0));
  vec3 colour = mix(low, uUpper, smoothstep(0.0, 0.17, h));
  colour = mix(colour, uZenith, smoothstep(0.10, 0.42, h));
  float near = max(dot(dir, uSun), 0.0);
  colour += uSunColour * (0.32 * pow(near, 40.0) + 0.12 * pow(near, 9.0));
  return colour;
}
vec3 finish(vec3 c) {
  c = c * (1.0 + c * 0.12) / (1.0 + c * 0.42);
  c = max(mix(vec3(dot(c, vec3(0.2126, 0.7152, 0.0722))), c, 1.1), 0.0);
  c = mix(c * 12.92, 1.055 * pow(max(c, 0.0), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
  c = mix(c, c * c * (3.0 - 2.0 * c), 0.34);
  return c + (hash(gl_FragCoord.xy * 0.71) - 0.5) * 0.016;
}
`;

const SHADE = `
uniform highp sampler2DShadow uShadow;
uniform mat4 uShadowMatrix;
uniform vec3 uEye;
uniform vec3 uAmbient;
uniform vec3 uBounce;
uniform vec3 uLamp;
float shadowAt(vec3 world) {
  vec4 p = uShadowMatrix * vec4(world, 1.0);
  vec3 q = p.xyz * 0.5 + 0.5;
  if (q.x < 0.0 || q.y < 0.0 || q.x > 1.0 || q.y > 1.0) return 1.0;
  float sum = 0.0;
  float texel = 1.0 / float(textureSize(uShadow, 0).x);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) sum += texture(uShadow, vec3(q.xy + vec2(x, y) * texel, q.z - 2.4 * texel));
  return sum / 9.0;
}
vec3 haze(vec3 colour, vec3 world) {
  vec3 ray = world - uEye;
  float far = length(ray);
  vec3 dir = ray / far;
  float thick = (1.0 - exp(-pow(max(far - 14.0, 0.0) * 0.0125, 1.25))) * (0.72 + 0.28 * exp(-max(world.y, 0.0) * 0.3));
  float ground = (1.0 - exp(-max(far - 18.0, 0.0) * 0.035)) * exp(-max(world.y, 0.0) * 0.85) * (0.35 + 0.65 * layered(world.xz * 0.09 + vec2(uTime * 0.02, 0.0)));
  float amount = clamp(thick + ground * 0.42, 0.0, 0.96);
  return mix(colour, air(vec3(dir.x, 0.035, dir.z)), amount);
}
`;

export const SKY_VERTEX = `${HEAD}
uniform vec3 uRight; uniform vec3 uUp; uniform vec3 uForward; uniform vec2 uSpan;
out vec3 vDir;
void main() {
  vec2 p = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0);
  vDir = uForward + uRight * p.x * uSpan.x + uUp * p.y * uSpan.y;
  gl_Position = vec4(p, 0.9999, 1.0);
}`;

export const SKY_FRAGMENT = `${HEAD}${AIR}
in vec3 vDir; out vec4 outColour;
void main() {
  vec3 dir = normalize(vDir);
  vec3 colour = air(dir);
  // Long streaks of cloud, lit from below on the side of the sun.
  vec2 at = vec2(dir.x / -dir.z * 1.6, dir.y * 15.0);
  float veil = layered(at * vec2(1.7, 1.0) + vec2(uTime * 0.004, 3.0));
  float thin = layered(at * vec2(4.0, 2.6) + vec2(uTime * 0.006, 9.0));
  float cloud = smoothstep(0.50, 0.78, veil * 0.72 + thin * 0.28) * smoothstep(0.03, 0.12, dir.y) * smoothstep(0.50, 0.20, dir.y);
  float near = max(dot(dir, uSun), 0.0);
  vec3 cloudColour = mix(uBlush * 0.92, uGlow * 1.25, pow(near, 7.0));
  colour = mix(colour, cloudColour, cloud * 0.62);
  float disc = smoothstep(0.99964, 0.99978, near);
  colour += uSunColour * (0.55 * pow(near, 700.0));
  colour = mix(colour, uSunColour * 5.0, disc);
  outColour = vec4(finish(colour), 1.0);
}`;

export const MODEL_VERTEX = `${HEAD}
layout(location = 0) in vec3 aPosition;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec3 aColour;
layout(location = 3) in vec4 aPlace;   // x, y, z, size
layout(location = 4) in vec4 aTurn;    // cos, sin, light in the doorways, sway
uniform mat4 uView;
uniform float uTime;
uniform float uMirror;
out vec3 vWorld; out vec3 vNormal; out vec3 vColour; out float vLight; out float vHeight;
void main() {
  vec3 p = aPosition * aPlace.w;
  float bend = aTurn.w * p.y * p.y;
  p = vec3(p.x * aTurn.x + p.z * aTurn.y, p.y, -p.x * aTurn.y + p.z * aTurn.x);
  p.x += bend * (sin(uTime * 0.9 + aPlace.x * 0.7 + aPlace.z * 0.4) + 0.4 * sin(uTime * 2.1 + aPlace.x * 1.9));
  vNormal = vec3(aNormal.x * aTurn.x + aNormal.z * aTurn.y, aNormal.y, -aNormal.x * aTurn.y + aNormal.z * aTurn.x);
  vWorld = p + aPlace.xyz;
  vColour = aColour; vLight = aTurn.z; vHeight = p.y;
  gl_Position = uView * vec4(vWorld.x, vWorld.y * uMirror, vWorld.z, 1.0);
}`;

export const MODEL_FRAGMENT = `${HEAD}${AIR}${SHADE}
uniform vec3 uOpening; uniform vec3 uEmber; uniform float uMirror;
in vec3 vWorld; in vec3 vNormal; in vec3 vColour; in float vLight; in float vHeight;
out vec4 outColour;
void main() {
  if (uMirror < 0.0 && vWorld.y < 0.0) discard;
  vec3 n = normalize(vNormal);
  float sun = max(dot(n, uLamp), 0.0) * shadowAt(vWorld + n * 0.05);
  vec3 toEye = normalize(uEye - vWorld);
  float rim = pow(1.0 - max(dot(n, toEye), 0.0), 3.0) * max(dot(-toEye, uSun), 0.0);
  vec3 light = mix(uBounce, uAmbient, n.y * 0.5 + 0.5) * (0.55 + 0.45 * smoothstep(0.0, 0.5, vHeight)) + uSunColour * (sun * 2.5 + rim * 0.55 * shadowAt(vWorld + uLamp * 0.3));
  vec3 colour = vColour * light;
  float opening = 1.0 - smoothstep(0.004, 0.012, distance(vColour, uOpening));
  colour += uEmber * opening * max(vLight, 0.0) * (0.92 + 0.08 * sin(uTime * 5.0 + vWorld.x * 9.0));
  // The boat's cloth lets the sun through.
  colour += uSunColour * vColour * max(-vLight, 0.0) * step(0.55, vColour.g) * 0.8;
  outColour = vec4(finish(haze(colour, vWorld)), 1.0);
}`;

export const LAND_VERTEX = `${HEAD}
layout(location = 0) in vec3 aPosition;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec2 aKind;     // distance from the water's edge, rock
uniform mat4 uView; uniform float uMirror;
out vec3 vWorld; out vec3 vNormal; out vec2 vKind;
void main() {
  vWorld = aPosition; vNormal = aNormal; vKind = aKind;
  gl_Position = uView * vec4(aPosition.x, aPosition.y * uMirror, aPosition.z, 1.0);
}`;

export const LAND_FRAGMENT = `${HEAD}${AIR}${SHADE}
uniform vec3 uSilt; uniform vec3 uGrass; uniform vec3 uGrassDark; uniform vec3 uDune; uniform vec3 uRock; uniform float uMirror;
in vec3 vWorld; in vec3 vNormal; in vec2 vKind; out vec4 outColour;
void main() {
  if (uMirror < 0.0 && vWorld.y < 0.0) discard;
  vec3 n = normalize(vNormal);
  float patches = layered(vWorld.xz * 0.55);
  float fine = noise(vWorld.xz * 6.0);
  vec3 grass = mix(uGrassDark, uGrass, smoothstep(0.3, 0.7, patches + (fine - 0.5) * 0.25));
  vec3 colour = mix(uSilt * 0.55, uSilt, smoothstep(0.0, 0.7, vKind.x));
  colour = mix(colour, grass, smoothstep(0.7, 1.5, vKind.x + (patches - 0.5) * 1.6));
  colour = mix(colour, uDune * (0.86 + 0.22 * patches), smoothstep(6.5, 9.5, vKind.x + (patches - 0.5) * 3.0));
  colour = mix(colour, uRock * (0.8 + 0.35 * noise(vec2(vWorld.x * 0.4, vWorld.y * 5.0))), vKind.y);
  float sun = max(dot(n, uLamp), 0.0) * shadowAt(vWorld + n * 0.06);
  vec3 light = mix(uBounce, uAmbient, n.y * 0.5 + 0.5) + uSunColour * sun * 2.5;
  // Wet silt at the edge gives back a little of the low sky.
  vec3 toEye = normalize(uEye - vWorld);
  float wet = (1.0 - smoothstep(0.1, 1.0, vKind.x)) * pow(1.0 - max(toEye.y, 0.0), 4.0);
  colour = colour * light + air(reflect(-toEye, vec3(0, 1, 0))) * wet * 0.35;
  outColour = vec4(finish(haze(colour, vWorld)), 1.0);
}`;

export const WATER_VERTEX = `${HEAD}
layout(location = 0) in vec3 aPosition;
uniform mat4 uView;
out vec3 vWorld; out vec4 vClip;
void main() { vWorld = aPosition; vClip = uView * vec4(aPosition, 1.0); gl_Position = vClip; }`;

export const WATER_FRAGMENT = `${HEAD}${AIR}${SHADE}
uniform sampler2D uReflection; uniform vec3 uDeep;
in vec3 vWorld; in vec4 vClip; out vec4 outColour;
float swell(vec2 p) {
  return noise(p * vec2(0.7, 2.2) + vec2(uTime * 0.10, uTime * 0.22)) * 0.6 + noise(p * vec2(2.3, 6.0) - vec2(uTime * 0.2, uTime * 0.31)) * 0.3 + noise(p * vec2(6.0, 14.0) + uTime * 0.5) * 0.1;
}
void main() {
  float far = length(vWorld - uEye);
  vec2 e = vec2(0.06, 0.0);
  float here = swell(vWorld.xz);
  vec2 slope = vec2(swell(vWorld.xz + e.xy) - here, swell(vWorld.xz + e.yx) - here) / e.x;
  float calm = 1.0 / (1.0 + far * 0.055);
  slope *= 0.055 * calm;
  vec3 n = normalize(vec3(-slope.x, 1.0, -slope.y));
  vec3 toEye = normalize(uEye - vWorld);
  vec2 at = vClip.xy / vClip.w * 0.5 + 0.5 + vec2(slope.x * 0.5, slope.y * 0.9) * 0.5;
  vec3 mirrored = texture(uReflection, clamp(at, 0.002, 0.998)).rgb;
  mirrored = mix(mirrored / 12.92, pow((mirrored + 0.055) / 1.055, vec3(2.4)), step(0.04045, mirrored));
  mirrored = mirrored / max(1.0 - mirrored * 0.36, 0.4);
  float bare = 0.10 + 0.90 * pow(1.0 - max(dot(n, toEye), 0.0), 3.2);
  vec3 body = uDeep * (uAmbient + uSunColour * 0.35 * shadowAt(vWorld));
  vec3 colour = mix(body, mirrored, clamp(bare * 1.15, 0.0, 0.94));
  vec3 halfway = normalize(uSun + toEye);
  vec3 ripple = normalize(vec3(-slope.x * 5.0, 1.0, -slope.y * 5.0));
  float spark = pow(max(dot(ripple, halfway), 0.0), 420.0) * smoothstep(0.35, 0.8, noise(vWorld.xz * vec2(3.0, 11.0) + uTime * 0.6));
  float path = pow(max(dot(normalize(vec3(-slope.x * 3.0, 1.0, -slope.y * 3.0)), halfway), 0.0), 90.0);
  colour += uSunColour * (spark * 4.0 + path * 0.55);
  outColour = vec4(finish(haze(colour, vWorld)), 1.0);
}`;

/** Soft round things that face the viewer: smoke over the roofs, mist on the water, birds. */
export const SOFT_VERTEX = `${HEAD}
layout(location = 0) in vec4 aPlace;   // x, y, z, size
layout(location = 1) in vec4 aLook;    // strength, stretch, age, 1 for a bird
uniform mat4 uView; uniform vec3 uRight; uniform vec3 uUp; uniform float uTime;
out vec2 vAt; out vec4 vLook; out vec3 vWorld;
void main() {
  vec2 corner = vec2((gl_VertexID & 1) == 0 ? -1.0 : 1.0, (gl_VertexID & 2) == 0 ? -1.0 : 1.0);
  vAt = corner; vLook = aLook;
  vWorld = aPlace.xyz + uRight * corner.x * aPlace.w * aLook.y + uUp * corner.y * aPlace.w;
  gl_Position = uView * vec4(vWorld, 1.0);
}`;

export const SOFT_FRAGMENT = `${HEAD}${AIR}
uniform vec3 uEye; uniform vec3 uOpening;
in vec2 vAt; in vec4 vLook; in vec3 vWorld; out vec4 outColour;
void main() {
  if (vLook.w > 0.5) {
    float beat = 0.32 * sin(uTime * 5.0 + vLook.z * 40.0) + 0.12;
    float x = abs(vAt.x);
    float line = beat * sin(min(x * 2.2, 1.57)) - x * x * 0.35 + 0.05;
    float wing = smoothstep(0.17 * (1.08 - x) + 0.05, 0.0, abs(vAt.y - line)) * step(x, 0.97);
    outColour = vec4(finish(mix(uOpening, air(normalize(vWorld - uEye)), 0.25)), wing);
    return;
  }
  float r = length(vAt);
  float soft = pow(max(1.0 - r, 0.0), 1.6);
  float wisp = 0.45 + 0.9 * layered(vAt * 1.6 + vec2(vLook.z * 13.0 - uTime * 0.03, vLook.z * 7.0));
  vec3 dir = normalize(vWorld - uEye);
  vec3 veil = air(vec3(dir.x, 0.05, dir.z)) * (vLook.y > 1.5 ? 1.02 : 1.25);
  outColour = vec4(finish(veil), clamp(soft * wisp * vLook.x, 0.0, 1.0));
}`;

export const SHADOW_FRAGMENT = `${HEAD}
void main() {}`;
