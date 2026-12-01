// WebGL2 runtime: models in, glowing dot clouds out. No dependencies.
import { FLOATS, createBrush, type Pen } from './brush'
import { MOTIONS, match, morphAt, motionAt, resample, smooth, type MotionName, type State } from './motions'

export type View = 'iso' | 'orbit' | 'front'
export type Style = 'round' | 'square' | 'cross' | 'ring' | 'glyph'
export type Fx = 'bloom' | 'grain' | 'chroma' | 'scan' | 'dof' | 'trails' | 'vignette'
export const VIEW_NAMES: View[] = ['iso', 'orbit', 'front']
export const STYLES: Style[] = ['round', 'square', 'cross', 'ring', 'glyph']
export const FX: Fx[] = ['bloom', 'grain', 'chroma', 'scan', 'dof', 'trails', 'vignette']

export type Model = {
  name: string
  /** dots that stay put, drawn once */
  draw?: (pen: Pen) => void
  /** dots that move, redrawn every frame from the loop phase 0..1 */
  live?: (pen: Pen, phase: number) => void
  motion?: MotionName
  view?: View
  /** seconds per loop */
  loop?: number
  /** most dots this model may use */
  budget?: number
  /** loop phase of the poster frame */
  still?: number
  /** shapes this one pours through, see morph() */
  chain?: Model[]
  /** the look it ships with, any player or export option wins over these */
  palette?: string
  style?: Style
  fx?: Fx[]
}

/** one model made of several, pouring from each into the next and back to the first, `hop` seconds apart */
export function morph(chain: Model[], { hop = 3, name = chain.map((m) => m.name).join(' to ') } = {}): Model {
  if (!chain.length) throw new Error('morph() needs at least one model')
  return { name, chain, motion: 'morph', still: 0.2 / chain.length, loop: hop * chain.length, budget: Math.max(...chain.map((m) => m.budget ?? 20000)), view: chain[0].view }
}

export type Options = {
  motion?: MotionName
  /** 'holo' 'ember' 'phosphor' 'ice' 'aurora' 'gold', 'brand #a #b', 'mono #hex' or 'hue 210' */
  palette?: string
  style?: Style
  fx?: Fx[]
  view?: View
  /** what sits behind the canvas, 'dark', 'light' or a hex; light grounds switch to ink like dots */
  ground?: string
  /** paint the ground into the canvas, otherwise it stays transparent */
  fill?: boolean
  /** dot size multiplier */
  dot?: number
  /** share of the canvas the model fills, overrides the motion's own */
  fit?: number
}

// ---- palettes ----

type Mode = 'tone' | 'height' | 'depth'
type Swatch = { mode: Mode; dark: string[]; light: string[] }

export const PALETTES: Record<string, Swatch> = {
  holo: { mode: 'height', dark: ['#4b5dff', '#2fd4ff', '#7dffc4', '#ffe76a', '#ff6ed4', '#a784ff'], light: ['#2b35c9', '#0077c2', '#00896a', '#b87400', '#c81e86', '#6a35d6'] },
  ember: { mode: 'height', dark: ['#a3122a', '#ec2f23', '#ff6a14', '#ffad1f', '#ffe9a3'], light: ['#4d0714', '#8f1220', '#c92f12', '#e2630a', '#b87b00'] },
  phosphor: { mode: 'tone', dark: ['#0a5a30', '#14a355', '#2dfb82', '#caffdd'], light: ['#6fae8a', '#1a8a50', '#0b6135', '#053a20'] },
  ice: { mode: 'height', dark: ['#2740d8', '#2f86ff', '#5fd6ff', '#e8fbff'], light: ['#101f66', '#1a46b8', '#0b6fc2', '#0891a8'] },
  aurora: { mode: 'height', dark: ['#8a2bf0', '#3f6dff', '#12d8b0', '#8dff6b', '#f4ff8a'], light: ['#55159f', '#2142c4', '#00806c', '#2f8a12', '#7a7a00'] },
  gold: { mode: 'tone', dark: ['#80571a', '#bd8a2c', '#ecc56a', '#fff1c4'], light: ['#c8a35a', '#a97c22', '#7d5710', '#4f3506'] },
}

type Rgb = [number, number, number]
export function rgb(hex: string): Rgb {
  const v = hex.replace('#', '')
  const full = v.length === 3 ? [...v].map((c) => c + c).join('') : v
  if (!/^[0-9a-f]{6}$/i.test(full)) throw new Error(`"${hex}" is not a hex colour`)
  return [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16) / 255) as Rgb
}
const toHex = (c: Rgb) => '#' + c.map((v) => Math.round(Math.min(1, Math.max(0, v)) * 255).toString(16).padStart(2, '0')).join('')
const blend = (a: string, b: string, t: number) => {
  const [x, y] = [rgb(a), rgb(b)]
  return toHex([0, 1, 2].map((i) => x[i] + (y[i] - x[i]) * t) as Rgb)
}
// hue rotation in YIQ keeps each stop's lightness
function rotate(hex: string, degrees: number) {
  const [r, g, b] = rgb(hex)
  const y = 0.299 * r + 0.587 * g + 0.114 * b
  const i = 0.596 * r - 0.274 * g - 0.322 * b
  const q = 0.211 * r - 0.523 * g + 0.312 * b
  const a = (degrees * Math.PI) / 180
  const [i2, q2] = [i * Math.cos(a) - q * Math.sin(a), i * Math.sin(a) + q * Math.cos(a)]
  return toHex([y + 0.956 * i2 + 0.621 * q2, y - 0.272 * i2 - 0.647 * q2, y - 1.106 * i2 + 1.703 * q2])
}

export function groundOf(ground = 'dark') {
  const hex = ground === 'dark' ? '#06070b' : ground === 'light' ? '#f6f5f2' : ground
  const [r, g, b] = rgb(hex)
  return { hex, rgb: [r, g, b] as Rgb, light: 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.5 }
}

/** turns a palette spec into gradient stops for a dark or light ground */
export function paletteOf(spec = 'holo', light = false): { mode: Mode; stops: string[] } {
  const [head, ...rest] = spec.trim().split(/[\s,]+/)
  const named = Object.hasOwn(PALETTES, head) ? PALETTES[head] : undefined
  if (named && !rest.length) return { mode: named.mode, stops: light ? named.light : named.dark }
  if (head === 'brand' && rest[0]) {
    const a = rest[0]
    const b = rest[1] ?? blend(a, '#ffffff', 0.55)
    return { mode: 'height', stops: light ? [blend(a, '#000000', 0.35), a, blend(b, '#000000', 0.25)] : [a, blend(a, b, 0.5), b, blend(b, '#ffffff', 0.5)] }
  }
  if (head === 'mono' && rest[0]) {
    const c = rest[0]
    return { mode: 'tone', stops: light ? [blend(c, '#ffffff', 0.45), c, blend(c, '#000000', 0.55)] : [blend(c, '#000000', 0.45), c, blend(c, '#ffffff', 0.75)] }
  }
  if (head === 'hue' && rest[0] && Number.isFinite(Number(rest[0]))) {
    const base = light ? ['#101f66', '#1a46b8', '#0b6fc2', '#6a35d6'] : ['#3450e8', '#2f9bff', '#8fe8ff', '#b79bff']
    return { mode: 'height', stops: base.map((c) => rotate(c, Number(rest[0]) - 220)) }
  }
  throw new Error(`no palette "${spec}", try ${Object.keys(PALETTES).join(' ')}, brand #a #b, mono #hex or hue <deg>`)
}

/** throws on a misspelt option, before it can blank a canvas */
function check({ palette, ground, style, view, motion, fx, dot, fit }: Options) {
  paletteOf(palette, groundOf(ground).light)
  const unknown = fx?.find((f) => !FX.includes(f))
  if (unknown) throw new Error(`no effect "${unknown}", try ${FX.join(' ')}`)
  for (const [name, value] of [['dot', dot], ['fit', fit]] as const)
    if (value !== undefined && !(Number.isFinite(value) && value > 0)) throw new Error(`${name} must be a number above 0`)
  if (style && !STYLES.includes(style)) throw new Error(`no style "${style}", try ${STYLES.join(' ')}`)
  if (view && !VIEW_NAMES.includes(view)) throw new Error(`no view "${view}", try ${VIEW_NAMES.join(' ')}`)
  if (motion && !Object.hasOwn(MOTIONS, motion)) throw new Error(`no motion "${motion}", try ${Object.keys(MOTIONS).join(' ')}`)
}

// ---- cameras ----

const CAMERAS: Record<View, { yaw: number; pitch: number; persp: number; sway: number }> = {
  iso: { yaw: -Math.PI / 4, pitch: Math.atan(Math.SQRT1_2), persp: 0, sway: 0 },
  orbit: { yaw: -0.5, pitch: 0.34, persp: 0.2, sway: 0 },
  front: { yaw: 0, pitch: 0.12, persp: 0.24, sway: 0.28 },
}

// ---- geometry ----

type Fit = { center: Rgb; k: number }
export type Built = { data: Float32Array; occluders: Float32Array }

/** runs a model's drawing at one phase, `moving` picks the live part, `fixed` the still part */
export function build(model: Model, phase = 0, part: 'fixed' | 'moving' | 'both' = 'both'): Built {
  const brush = createBrush(part === 'moving' ? 101 : 7)
  if (part !== 'moving') model.draw?.(brush.pen)
  if (part !== 'fixed') model.live?.(brush.pen, phase)
  return { data: new Float32Array(brush.data), occluders: new Float32Array(brush.occluders) }
}

// centres a model and scales it so its widest projected extent is exactly 1
function fitOf(clouds: Float32Array[], view: View, turns: boolean): Fit {
  const low = [Infinity, Infinity, Infinity]
  const high = [-Infinity, -Infinity, -Infinity]
  for (const data of clouds)
    for (let i = 0; i < data.length; i += FLOATS)
      for (let a = 0; a < 3; a++) {
        low[a] = Math.min(low[a], data[i + a])
        high[a] = Math.max(high[a], data[i + a])
      }
  const center = [0, 1, 2].map((a) => (low[a] + high[a]) / 2) as Rgb
  if (!Number.isFinite(center[0])) return { center: [0, 0, 0], k: 1 }
  const camera = CAMERAS[view]
  const yaws =
    turns || view === 'orbit' ? Array.from({ length: 16 }, (_, i) => camera.yaw + (i / 16) * Math.PI * 2) : [-1, 0, 1].map((s) => camera.yaw + s * camera.sway)
  let k = 1 / Math.max(1e-3, ...[0, 1, 2].map((a) => (high[a] - low[a]) / 2))
  const [cp, sp, persp] = [Math.cos(camera.pitch), Math.sin(camera.pitch), camera.persp]
  const angles = yaws.map((yaw) => [Math.cos(yaw), Math.sin(yaw)])
  // later passes measure with perspective at the final size and centre what the pitch shifted
  for (let pass = 0; pass < 3; pass++) {
    let [left, right, bottom, top] = [Infinity, -Infinity, Infinity, -Infinity]
    const [cx, cy, cz] = center
    for (const data of clouds)
      for (let i = 0; i < data.length; i += FLOATS) {
        const x = (data[i] - cx) * k
        const y = (data[i + 1] - cy) * k
        const z = (data[i + 2] - cz) * k
        for (const [c, s] of angles) {
          const a = x * c + z * s
          const b = -x * s + z * c
          const near = y * sp + b * cp
          const size = 1 / (1 - near * persp)
          const px = a * size
          const py = (y * cp - b * sp) * size
          if (px < left) left = px
          if (px > right) right = px
          if (py < bottom) bottom = py
          if (py > top) top = py
        }
      }
    center[1] += (top + bottom) / 2 / cp / k
    k /= Math.max(right, -left, (top - bottom) / 2, 1e-3)
  }
  return { center, k }
}

/** moves a freshly built cloud into the fit, in place */
function normalise(built: Built, { center, k }: Fit): Built {
  const { data, occluders } = built
  for (let i = 0; i < data.length; i += FLOATS) {
    for (let a = 0; a < 3; a++) data[i + a] = (data[i + a] - center[a]) * k
    data[i + 3] *= k
  }
  for (let i = 0; i < occluders.length; i++) occluders[i] = (occluders[i] - center[i % 3]) * k
  return built
}

// ---- shaders ----

const HEAD = `#version 300 es
precision highp float;
`

// shared by dots and occluders so both land on the same pixels
const CAMERA = `
uniform vec2 uCenter, uViewport;
uniform float uScale, uYaw, uPitch, uPersp, uBreathe, uBob, uLean;
vec3 sway(vec3 p) {
  float h = p.y + 1.0;
  p.x += h * uLean;
  p.y += uBob;
  return p * (1.0 + uBreathe * 0.045);
}
vec3 view(vec3 p) {
  float a = p.x * cos(uYaw) + p.z * sin(uYaw);
  float b = -p.x * sin(uYaw) + p.z * cos(uYaw);
  return vec3(a, p.y * cos(uPitch) - b * sin(uPitch), p.y * sin(uPitch) + b * cos(uPitch));
}
vec2 screen(vec3 v) {
  float s = 1.0 / (1.0 - v.z * uPersp);
  return uCenter + vec2(v.x, -v.y) * s * uScale;
}
vec4 clip(vec2 px, float near) {
  return vec4(px.x / uViewport.x * 2.0 - 1.0, 1.0 - px.y / uViewport.y * 2.0, -near / 4.0, 1.0);
}
`

const DOT_VERTEX = `${HEAD}
layout(location = 0) in vec3 aPosition;
layout(location = 1) in vec4 aInk;
layout(location = 2) in float aSeed;
layout(location = 3) in vec3 aNext;
layout(location = 4) in vec4 aNextInk;
${CAMERA}
uniform float uPhase, uMix, uGather, uBurst, uScan, uTwinkle, uDot, uDensity, uMin, uDof;
uniform vec3 uRepel;
uniform int uMode;
out float vAlpha, vTone, vHue, vSoft, vSize;
const float TAU = 6.28318531;
float hash(float v) { return fract(sin(v * 127.1 + 311.7) * 43758.5453); }
vec3 heading(float s) {
  float y = hash(s + 1.7) * 2.0 - 1.0;
  float a = hash(s + 3.3) * TAU;
  return vec3(cos(a) * sqrt(1.0 - y * y), y, sin(a) * sqrt(1.0 - y * y));
}
float coordinate(float hue, float tone, float y, float near) {
  float c = uMode == 0 ? tone : uMode == 1 ? y * 0.5 + 0.5 : near;
  return clamp(hue < 0.0 ? c : mix(hue, c, 0.18), 0.0, 1.0);
}
void main() {
  float seed = aSeed;
  float delay = clamp(aPosition.y * 0.5 + 0.5, 0.0, 1.0) * 0.4 + hash(seed + 9.0) * 0.28;
  float m = smoothstep(0.0, 1.0, clamp(uMix * 1.68 - delay, 0.0, 1.0));
  float flight = sin(m * 3.14159265);
  vec3 p = mix(aPosition, aNext, m);
  if (flight > 0.0) {
    // dots swirl and swell off the straight path mid flight
    float spin = flight * (0.35 + hash(seed + 5.0) * 0.9);
    p.xz = mat2(cos(spin), -sin(spin), sin(spin), cos(spin)) * p.xz;
    p += normalize(p + heading(seed) * 0.6) * flight * 0.24 * hash(seed + 2.0);
    p *= min(1.0, 1.12 / max(length(p), 0.001));
  }
  float size = mix(aInk.x, aNextInk.x, m);
  float tone = mix(aInk.y, aNextInk.y, m);
  float alpha = 1.0 - flight * 0.42;

  float stageDelay = min(1.0, clamp(p.y * 0.5 + 0.5, 0.0, 1.0) * 0.5 + seed * 0.28 + aInk.w * 0.11);
  float g = smoothstep(0.0, 1.0, clamp(uGather * 1.9 - stageDelay * 0.9, 0.0, 1.0));
  if (g < 1.0) {
    vec3 loose = heading(seed + 11.0) * (0.4 + hash(seed) * 0.75);
    loose.y += sin(uPhase * TAU * 2.0 + seed * 40.0) * 0.05;
    float swirl = (1.0 - g) * (1.0 - g) * 1.6;
    vec3 q = mix(loose, p, g);
    q.xz = mat2(cos(swirl), -sin(swirl), sin(swirl), cos(swirl)) * q.xz;
    p = q;
    alpha *= mix(0.3, 1.0, g);
  }
  if (uBurst > 0.0) {
    float b = clamp(uBurst * 1.35 - hash(seed + 4.0) * 0.35, 0.0, 1.0);
    vec3 out_ = normalize(p + heading(seed) * 0.7);
    float spin = b * (hash(seed + 6.0) - 0.3) * 1.4;
    p.xz = mat2(cos(spin), -sin(spin), sin(spin), cos(spin)) * p.xz;
    p += out_ * b * (0.12 + 0.55 * hash(seed + 8.0));
    p *= mix(1.0, min(1.0, 1.4 / max(length(p), 0.001)), b);
    alpha *= 1.0 - b * 0.45;
  }

  vec3 v = view(sway(p));
  float near = clamp(v.z * 0.55 + 0.5, 0.0, 1.0);
  vec2 px = screen(v);
  if (uRepel.z > 0.0) {
    vec2 d = px - uRepel.xy;
    float r = uScale * 0.34;
    float f = exp(-dot(d, d) / (r * r)) * uRepel.z;
    px += normalize(d + 0.001) * f * uScale * 0.26 * (0.45 + hash(seed + 12.0));
    tone = min(1.0, tone + f * 0.35);
  }

  float twinkle = 0.94 + 0.06 * sin(uPhase * TAU * (2.0 + floor(hash(seed + 13.0) * 4.0)) + seed * 63.0);
  if (uTwinkle > 0.0) {
    float spark = pow(max(0.0, sin(uPhase * TAU * (3.0 + floor(hash(seed + 14.0) * 5.0)) + seed * 91.0)), 14.0);
    twinkle = mix(twinkle, 0.8 + spark * 0.9, uTwinkle);
    size *= 1.0 + spark * 0.55 * uTwinkle;
    tone = min(1.0, tone + spark * 0.5);
  }
  if (uScan > -9.0) {
    float off = (p.y - uScan) / 0.085;
    float band = exp(-off * off);
    alpha *= 0.55 + band * 1.1;
    tone = min(1.0, tone + band * 0.6);
    size *= 1.0 + band * 0.7;
  }

  float hueA = coordinate(aInk.z, aInk.y, aPosition.y, near);
  float hueB = coordinate(aNextInk.z, aNextInk.y, aNext.y, near);
  vHue = mix(hueA, hueB, m);

  float diameter = size * uScale * uDot * (1.0 / (1.0 - v.z * uPersp)) * mix(0.82, 1.12, near);
  float blur = abs(near - 0.68) * uDof * 1.9;
  diameter *= 1.0 + blur * 3.2;
  alpha *= 1.0 / (1.0 + blur * blur * 7.0);
  vSoft = clamp(blur * 2.4, 0.0, 1.0);
  vSize = max(diameter, uMin);
  gl_PointSize = vSize;
  vTone = tone;
  vAlpha = alpha * twinkle * mix(0.34, 1.0, near) * clamp(diameter / uMin, 0.45, 1.0);
  gl_Position = hash(seed * 7.31 + 0.5) > uDensity ? vec4(2.0, 2.0, 2.0, 1.0) : clip(px, v.z);
}
`

const DOT_FRAGMENT = `${HEAD}
uniform sampler2D uLut, uGlyphs;
uniform int uStyle;
uniform float uInk;
in float vAlpha, vTone, vHue, vSoft, vSize;
out vec4 color;
void main() {
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  float aa = 2.0 / vSize;
  float r = length(p);
  float cover;
  if (uStyle == 1) cover = 1.0 - smoothstep(0.78 - aa, 0.78 + aa, max(abs(p.x), abs(p.y)));
  else if (uStyle == 2) cover = (1.0 - smoothstep(0.2 - aa * 0.5, 0.2 + aa * 0.5, min(abs(p.x), abs(p.y)))) * (1.0 - smoothstep(0.92 - aa, 0.92, max(abs(p.x), abs(p.y))));
  else if (uStyle == 3) cover = 1.0 - smoothstep(0.17, 0.17 + aa, abs(r - 0.7));
  else if (uStyle == 4) cover = texture(uGlyphs, vec2((floor(clamp(vTone, 0.0, 0.999) * 16.0) + gl_PointCoord.x) / 16.0, gl_PointCoord.y)).a;
  else cover = 1.0 - smoothstep(0.5, 1.0, r);
  cover = mix(cover, 0.8 * (1.0 - smoothstep(0.0, 1.0, r)), vSoft);
  vec3 base = texture(uLut, vec2(vHue * 0.996 + 0.002, 0.5)).rgb;
  // light grounds hold colour in coverage, dark grounds in brightness
  float alpha = clamp(cover * vAlpha * mix(mix(0.42, 1.0, vTone), mix(0.62, 1.0, vTone), uInk), 0.0, 1.0);
  vec3 lit = mix(base * (0.55 + vTone * 0.7) + pow(vTone, 5.0) * 0.12, base, uInk);
  color = vec4(lit * alpha, alpha);
}
`

const SOLID_VERTEX = `${HEAD}
layout(location = 0) in vec3 aPosition;
${CAMERA}
void main() {
  vec3 v = view(sway(aPosition));
  gl_Position = clip(screen(v), v.z - 0.025);
}
`
const SOLID_FRAGMENT = `${HEAD}
uniform float uSolid;
out vec4 color;
void main() {
  // a dithered fade, so hidden dots leave a few at a time
  if (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) >= uSolid) discard;
  color = vec4(0.0);
}
`

const SCREEN = `${HEAD}
layout(location = 0) in float aCorner;
out vec2 vUv;
void main() {
  // Firefox warns unless attribute 0 is read, so it joins at zero weight
  vec2 p = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0) + aCorner * 0.0;
  vUv = p * 0.5 + 0.5;
  gl_Position = vec4(p, 0.0, 1.0);
}
`
const FADE = `${HEAD}
uniform sampler2D uSource;
uniform float uKeep;
in vec2 vUv;
out vec4 color;
void main() { color = max(texture(uSource, vUv) * uKeep - 0.004, 0.0); }
`
const DOWN = `${HEAD}
uniform sampler2D uSource;
uniform vec2 uTexel;
in vec2 vUv;
out vec4 color;
void main() {
  vec4 sum = texture(uSource, vUv) * 4.0;
  for (int x = -1; x <= 1; x += 2) for (int y = -1; y <= 1; y += 2) sum += texture(uSource, vUv + vec2(x, y) * uTexel);
  color = sum / 8.0;
}
`
const UP = `${HEAD}
uniform sampler2D uSource;
uniform vec2 uTexel;
in vec2 vUv;
out vec4 color;
void main() {
  vec4 sum = vec4(0.0);
  for (int x = -1; x <= 1; x += 2) {
    sum += texture(uSource, vUv + vec2(float(x) * 2.0, 0.0) * uTexel) + texture(uSource, vUv + vec2(0.0, float(x) * 2.0) * uTexel);
    for (int y = -1; y <= 1; y += 2) sum += texture(uSource, vUv + vec2(x, y) * uTexel) * 2.0;
  }
  color = sum / 12.0 * 0.82;
}
`

const PRESENT = `${HEAD}
uniform sampler2D uScene, uBloom;
uniform vec3 uGround;
uniform float uInk, uFill, uGlow, uGrain, uChroma, uScan, uVignette, uSeed, uRatio, uPhase;
uniform vec2 uOrigin;
in vec2 vUv;
out vec4 color;
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
vec4 take(vec2 uv) {
  vec4 c = texture(uScene, uv);
  if (uGlow > 0.0) {
    vec4 b = texture(uBloom, uv) * uGlow;
    c = uInk > 0.5 ? c + b * 0.55 * (1.0 - clamp(c.a, 0.0, 1.0)) : c + b;
  }
  return c;
}
void main() {
  vec2 pixel = floor(gl_FragCoord.xy) - uOrigin;
  vec2 uv = vUv;
  vec2 d = uv - 0.5;
  if (uScan > 0.0) uv += d * dot(d, d) * 0.07;
  vec4 c = take(uv);
  if (uChroma > 0.0) {
    vec2 off = d * (0.014 + dot(d, d) * 0.07) * uChroma;
    vec4 a = take(uv + off), b = take(uv - off);
    c = vec4(a.r, c.g, b.b, max(c.a, max(a.a, b.a)));
  }
  if (uScan > 0.0) {
    float lines = 0.5 + 0.62 * smoothstep(0.2, 0.5, abs(fract((pixel.y + 0.5) / (4.0 * uRatio)) - 0.5));
    float wave = (fract(uv.y + uPhase * 2.0) - 0.5) * 9.0;
    float roll = 1.0 + 0.4 * exp(-wave * wave);
    c *= lines * roll * step(abs(uv.x - 0.5), 0.5) * step(abs(uv.y - 0.5), 0.5);
  }
  float peak = max(c.r, max(c.g, c.b));
  if (uInk < 0.5) {
    // dense overlaps keep their hue and only the hottest cores lean white
    if (peak > 1.0) c.rgb = mix(c.rgb / peak, vec3(1.0), clamp((peak - 1.0) * 0.09, 0.0, 0.4));
    c.a = clamp(peak, 0.0, 1.0);
  } else {
    float a = clamp(c.a, 0.0, 1.0);
    c = vec4(c.rgb / max(c.a, 1.0), a);
  }
  float noise = hash(pixel + 0.5 + uSeed * 17.31) - 0.5;
  if (uGrain > 0.0) c.rgb *= 1.0 + noise * 0.34;
  if (uVignette > 0.0) c *= 1.0 - smoothstep(0.28, 0.74, length(d)) * 0.8;
  c.rgb = clamp(c.rgb, 0.0, 1.0);
  if (uFill > 0.5) {
    vec3 ground = uGround;
    if (uVignette > 0.0) ground *= 1.0 - smoothstep(0.3, 0.75, length(d)) * (uInk > 0.5 ? 0.1 : 0.45);
    vec3 out_ = uInk > 0.5 ? c.rgb + ground * (1.0 - c.a) : ground + c.rgb * (1.0 - ground);
    out_ += noise * (uGrain > 0.0 ? 0.045 : 0.006);
    color = vec4(out_, 1.0);
  } else color = vec4(min(c.rgb, vec3(c.a)), c.a);
}
`

// ---- engine: one GL context and its programs ----

/** darkest to brightest */
const GLYPHS = '·:-;=+i*oxc%#&8@'

type Program = { handle: WebGLProgram; at: (name: string) => WebGLUniformLocation | null }
export type Engine = NonNullable<ReturnType<typeof createEngine>>

export function createEngine(canvas: HTMLCanvasElement | OffscreenCanvas, attributes: WebGLContextAttributes = {}) {
  const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, ...attributes }) as WebGL2RenderingContext | null
  if (!gl) return null
  let programs!: Record<'dots' | 'solid' | 'fade' | 'down' | 'up' | 'present', Program>
  let glyphs: WebGLTexture
  let float = false
  let empty: WebGLVertexArrayObject
  let corners: WebGLBuffer
  let broken = false

  const compile = (vertex: string, fragment: string): Program => {
    const handle = gl.createProgram()
    const shaders = ([[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const).map(([type, source]) => {
      const shader = gl.createShader(type)!
      gl.shaderSource(shader, source)
      gl.compileShader(shader)
      gl.attachShader(handle, shader)
      return shader
    })
    gl.linkProgram(handle)
    if (!gl.getProgramParameter(handle, gl.LINK_STATUS) && !gl.isContextLost()) {
      console.error('cool-particles: shader failed', gl.getProgramInfoLog(handle), ...shaders.map((s) => gl.getShaderInfoLog(s)))
      broken = true
    }
    for (const s of shaders) gl.deleteShader(s)
    const cache = new Map<string, WebGLUniformLocation | null>()
    return {
      handle,
      at: (name) => {
        if (!cache.has(name)) cache.set(name, gl.getUniformLocation(handle, name))
        return cache.get(name)!
      },
    }
  }

  const init = () => {
    broken = false
    float = Boolean(gl.getExtension('EXT_color_buffer_float'))
    programs = {
      dots: compile(DOT_VERTEX, DOT_FRAGMENT),
      solid: compile(SOLID_VERTEX, SOLID_FRAGMENT),
      fade: compile(SCREEN, FADE),
      down: compile(SCREEN, DOWN),
      up: compile(SCREEN, UP),
      present: compile(SCREEN, PRESENT),
    }
    // the screen passes read no attributes, but Firefox emulates one slowly unless attribute 0 has an array
    empty = gl.createVertexArray()
    corners = gl.createBuffer()
    gl.bindVertexArray(empty)
    gl.bindBuffer(gl.ARRAY_BUFFER, corners)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(3), gl.STATIC_DRAW)
    gl.enableVertexAttribArray(0)
    gl.vertexAttribPointer(0, 1, gl.FLOAT, false, 0, 0)
    gl.bindVertexArray(null)
    const atlas = document.createElement('canvas')
    const cell = 64
    atlas.width = cell * 16
    atlas.height = cell
    const ink = atlas.getContext('2d')!
    ink.fillStyle = '#fff'
    ink.font = `600 ${cell * 0.92}px ui-monospace, Menlo, Consolas, monospace`
    ink.textAlign = 'center'
    ink.textBaseline = 'middle'
    ;[...GLYPHS].forEach((g, i) => ink.fillText(g, cell * (i + 0.5), cell * 0.54))
    glyphs = gl.createTexture()
    gl.bindTexture(gl.TEXTURE_2D, glyphs)
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, atlas)
    gl.generateMipmap(gl.TEXTURE_2D)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  }
  if (!gl.isContextLost()) init()
  if (broken) return null

  const engine = {
    gl,
    canvas,
    /** bumps on every context restore, scenes rebuild when it moves */
    generation: 0,
    get programs() {
      return programs
    },
    get glyphs() {
      return glyphs
    },
    get float() {
      return float
    },
    get empty() {
      return empty
    },
    restore() {
      init()
      engine.generation++
    },
    dispose() {
      if (!programs) return
      for (const p of Object.values(programs)) gl.deleteProgram(p.handle)
      gl.deleteTexture(glyphs)
      gl.deleteVertexArray(empty)
      gl.deleteBuffer(corners)
    },
  }
  return engine
}

// ---- scene: one model's buffers on an engine ----

type Target = { texture: WebGLTexture; framebuffer: WebGLFramebuffer; depth: WebGLRenderbuffer | null; width: number; height: number }
type Layer = { vao: WebGLVertexArrayObject; buffers: WebGLBuffer[]; count: number }

export type Frame = {
  width: number
  height: number
  ratio: number
  pointer?: [x: number, y: number, force: number]
  /** where on the canvas the finished frame lands, in pixels from its bottom left */
  at?: [x: number, y: number]
  /** sixtieths of a second since the last frame, so trails fade alike at any frame rate */
  step?: number
}

export function createScene(engine: Engine, model: Model, initial: Options = {}) {
  const { gl } = engine
  // unset options fall through to the look the model ships with
  const dressed = (next: Options): Options => ({
    ...next,
    palette: next.palette ?? model.palette,
    style: next.style ?? model.style,
    fx: next.fx ?? model.fx,
  })
  check(dressed(initial))
  let options = dressed(initial)
  // parsed once per change, not once per frame
  const read = () => {
    const ground = groundOf(options.ground)
    return { ground, palette: paletteOf(options.palette, ground.light), fx: new Set(options.fx ?? []) }
  }
  let look = read()
  let generation = -1
  let dots: (Layer | undefined)[] = []
  let walls: Layer[] = []
  let live: { dots: Layer; walls: Layer } | null = null
  // a chain's resampled shapes, each pour is matched when first needed
  let clouds: Float32Array[] = []
  let largest = 0
  let lut!: WebGLTexture
  let lutKey = ''
  let scenes: Target[] = []
  let levels: Target[] = []
  let fit: Fit = { center: [0, 0, 0], k: 1 }

  const motion = (): MotionName => {
    if (model.chain) return options.motion ?? 'morph'
    const name = options.motion ?? model.motion ?? 'assemble'
    return name === 'morph' ? 'assemble' : name
  }
  const viewName = () => options.view ?? model.view ?? 'iso'
  const loop = model.loop && model.loop > 0 ? model.loop : 6

  const upload = (a: Float32Array, b: Float32Array = a, usage: number = gl.STATIC_DRAW): Layer => {
    const vao = gl.createVertexArray()
    gl.bindVertexArray(vao)
    const buffers = (b === a ? [a] : [a, b]).map((data) => {
      const buffer = gl.createBuffer()
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
      gl.bufferData(gl.ARRAY_BUFFER, data, usage)
      return buffer
    })
    const attribute = (location: number, buffer: WebGLBuffer, size: number, start: number) => {
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
      gl.enableVertexAttribArray(location)
      gl.vertexAttribPointer(location, size, gl.FLOAT, false, FLOATS * 4, start * 4)
    }
    attribute(0, buffers[0], 3, 0)
    attribute(1, buffers[0], 4, 3)
    attribute(2, buffers[0], 1, 7)
    attribute(3, buffers[buffers.length - 1], 3, 0)
    attribute(4, buffers[buffers.length - 1], 4, 3)
    return { vao, buffers, count: a.length / FLOATS }
  }
  const solid = (data: Float32Array, usage: number = gl.STATIC_DRAW): Layer => {
    const vao = gl.createVertexArray()
    gl.bindVertexArray(vao)
    const buffer = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
    gl.bufferData(gl.ARRAY_BUFFER, data, usage)
    gl.enableVertexAttribArray(0)
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0)
    return { vao, buffers: [buffer], count: data.length / 3 }
  }

  const release = (layers: Layer[]) => {
    for (const layer of layers) {
      gl.deleteVertexArray(layer.vao)
      for (const b of layer.buffers) gl.deleteBuffer(b)
    }
  }
  const dropTargets = (targets: Target[]) => {
    for (const t of targets) {
      gl.deleteFramebuffer(t.framebuffer)
      gl.deleteTexture(t.texture)
      if (t.depth) gl.deleteRenderbuffer(t.depth)
    }
  }
  const dropGeometry = () => {
    release([...dots.filter((d): d is Layer => Boolean(d)), ...walls, ...(live ? [live.dots, live.walls] : [])])
    dots = []
    walls = []
    live = null
    clouds = []
  }

  const geometry = () => {
    dropGeometry()
    const view = viewName()
    const turns = motion() === 'orbit'
    if (model.chain) {
      const shapes = model.chain.map((m) => {
        const raw = build(m)
        if (!raw.data.length) throw new Error(`"${m.name}" draws no dots`)
        return normalise(raw, fitOf([raw.data], view, turns))
      })
      largest = Math.min(model.budget ?? 20000, Math.max(...shapes.map((s) => s.data.length / FLOATS)))
      clouds = shapes.map((s) => resample(s.data, largest))
      walls = shapes.map((s) => solid(s.occluders))
      return
    }
    const fixed = build(model, 0, 'fixed')
    const samples = model.live ? Array.from({ length: 8 }, (_, i) => build(model, i / 8, 'moving').data) : []
    fit = fitOf([fixed.data, ...samples], view, turns)
    const still = normalise(fixed, fit)
    largest = still.data.length / FLOATS
    dots = [upload(still.data)]
    walls = [solid(still.occluders)]
    if (model.live) {
      const first = normalise(build(model, 0, 'moving'), fit)
      live = { dots: upload(first.data, first.data, gl.DYNAMIC_DRAW), walls: solid(first.occluders, gl.DYNAMIC_DRAW) }
    }
  }

  /** the buffers of one shape, with each dot's partner in the next */
  const shape = (i: number) => (dots[i] ??= upload(clouds[i], match(clouds[i], clouds[(i + 1) % clouds.length])))

  const colour = () => {
    const { stops: hexes } = look.palette
    const key = hexes.join()
    if (key === lutKey) return
    lutKey = key
    const texels = new Uint8Array(256 * 4)
    const stops = hexes.map(rgb)
    for (let i = 0; i < 256; i++) {
      const at = (i / 255) * (stops.length - 1)
      const from = Math.min(stops.length - 2, Math.floor(at))
      for (let c = 0; c < 3; c++) texels[i * 4 + c] = Math.round((stops[from][c] + (stops[from + 1][c] - stops[from][c]) * (at - from)) * 255)
      texels[i * 4 + 3] = 255
    }
    gl.bindTexture(gl.TEXTURE_2D, lut)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 256, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, texels)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  }

  const rest = () => {
    dropTargets([...scenes, ...levels])
    scenes = []
    levels = []
  }

  const setup = () => {
    generation = engine.generation
    // a restored context has already dropped every old object
    dots = []
    walls = []
    live = null
    scenes = []
    levels = []
    lut = gl.createTexture()
    lutKey = ''
    geometry()
  }

  const target = (width: number, height: number, depth: boolean): Target => {
    const texture = gl.createTexture()
    gl.bindTexture(gl.TEXTURE_2D, texture)
    gl.texStorage2D(gl.TEXTURE_2D, 1, engine.float ? gl.RGBA16F : gl.RGBA8, width, height)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    const framebuffer = gl.createFramebuffer()
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0)
    let buffer: WebGLRenderbuffer | null = null
    if (depth) {
      buffer = gl.createRenderbuffer()
      gl.bindRenderbuffer(gl.RENDERBUFFER, buffer)
      gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, width, height)
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, buffer)
    }
    gl.clearColor(0, 0, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT)
    return { texture, framebuffer, depth: buffer, width, height }
  }

  const resize = (width: number, height: number, trails: boolean, bloom: boolean) => {
    if (scenes[0] && (scenes[0].width !== width || scenes[0].height !== height)) {
      rest()
    }
    while (scenes.length < (trails ? 2 : 1)) scenes.push(target(width, height, true))
    if (bloom && !levels.length) {
      let [w, h] = [width, height]
      const deepest = Math.max(3, Math.min(6, Math.round(Math.log2(Math.min(width, height))) - 4))
      for (let i = 0; i < deepest; i++) {
        w = Math.max(1, Math.ceil(w / 2))
        h = Math.max(1, Math.ceil(h / 2))
        levels.push(target(w, h, false))
      }
    }
  }

  const bind = (program: Program) => {
    gl.useProgram(program.handle)
    return program.at
  }
  const sample = (unit: number, texture: WebGLTexture) => {
    gl.activeTexture(gl.TEXTURE0 + unit)
    gl.bindTexture(gl.TEXTURE_2D, texture)
    gl.activeTexture(gl.TEXTURE0)
  }

  // one pass of dots into scenes[0], over the faded previous frame when trails are on
  const paint = (phase: number, frame: Frame, trails: boolean) => {
    const { width, height, ratio } = frame
    const name = motion()
    const state: State = motionAt(name, phase)
    const camera = CAMERAS[viewName()]
    colour()
    const { ground, palette, fx } = look
    const style = STYLES.indexOf(options.style ?? 'round')
    const step = model.chain ? morphAt(phase, model.chain.length) : null
    const mix = step && name === 'morph' ? step.mix : 0
    const index = step ? step.from : 0
    // a chain asked to do something else holds each shape and swaps at the pour
    const shown = step && name !== 'morph' && step.mix > 0.5 ? step.to : index
    const drawn = model.chain ? shape(shown) : dots[0]!

    if (trails) scenes.reverse()
    gl.bindFramebuffer(gl.FRAMEBUFFER, scenes[0].framebuffer)
    gl.viewport(0, 0, width, height)
    gl.disable(gl.SCISSOR_TEST)
    gl.depthMask(true)
    gl.clearColor(0, 0, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
    const half = (Math.min(width, height) / 2) * (options.fit ?? MOTIONS[name].fit)
    const yaw = camera.yaw + state.yaw + (viewName() === 'orbit' && name !== 'orbit' ? phase * Math.PI * 2 : camera.sway * Math.sin(phase * Math.PI * 2))
    const place = (at: Program['at']) => {
      gl.uniform2f(at('uCenter'), width / 2, height / 2)
      gl.uniform2f(at('uViewport'), width, height)
      gl.uniform1f(at('uScale'), half)
      gl.uniform1f(at('uYaw'), yaw)
      gl.uniform1f(at('uPitch'), camera.pitch)
      gl.uniform1f(at('uPersp'), camera.persp)
      gl.uniform1f(at('uBreathe'), state.breathe)
      gl.uniform1f(at('uBob'), state.bob)
      gl.uniform1f(at('uLean'), state.lean)
    }

    if (live) {
      const next = normalise(build(model, phase, 'moving'), fit)
      gl.bindBuffer(gl.ARRAY_BUFFER, live.dots.buffers[0])
      gl.bufferData(gl.ARRAY_BUFFER, next.data, gl.DYNAMIC_DRAW)
      gl.bindBuffer(gl.ARRAY_BUFFER, live.walls.buffers[0])
      gl.bufferData(gl.ARRAY_BUFFER, next.occluders, gl.DYNAMIC_DRAW)
      live.dots.count = next.data.length / FLOATS
      live.walls.count = next.occluders.length / 3
    }

    // hidden surfaces only hide once the shape has formed
    const formed = smooth((state.gather - 0.82) / 0.18) * (1 - smooth(state.burst * 3))
    gl.enable(gl.DEPTH_TEST)
    gl.depthFunc(gl.LEQUAL)
    gl.disable(gl.BLEND)
    gl.colorMask(false, false, false, false)
    const solidAt = bind(engine.programs.solid)
    place(solidAt)
    const hide = (layer: Layer, strength: number) => {
      if (strength <= 0 || !layer.count) return
      gl.uniform1f(solidAt('uSolid'), strength)
      gl.bindVertexArray(layer.vao)
      gl.drawArrays(gl.TRIANGLES, 0, layer.count)
    }
    if (step && name === 'morph') {
      hide(walls[index], formed * (1 - smooth(mix / 0.14)))
      hide(walls[step.to], formed * smooth((mix - 0.86) / 0.14))
    } else hide(walls[shown], formed)
    if (live) hide(live.walls, formed)
    gl.colorMask(true, true, true, true)

    gl.depthMask(false)
    gl.enable(gl.BLEND)
    if (ground.light) gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
    else gl.blendFunc(gl.ONE, gl.ONE)
    const at = bind(engine.programs.dots)
    place(at)
    const size = [2.15, 1.75, 2.9, 2.7, 5.4][style] * (options.dot ?? 1) * (ground.light ? 1.08 : 1)
    gl.uniform1f(at('uPhase'), phase)
    gl.uniform1f(at('uMix'), mix)
    gl.uniform1f(at('uGather'), state.gather)
    gl.uniform1f(at('uBurst'), state.burst)
    gl.uniform1f(at('uScan'), state.scan ?? -10)
    gl.uniform1f(at('uTwinkle'), state.twinkle)
    gl.uniform1f(at('uDot'), size)
    gl.uniform1f(at('uDensity'), [1, 1, 0.6, 0.6, 0.3][style])
    gl.uniform1f(at('uMin'), [1.5, 1.5, 3.5, 3.5, 7.5][style] * Math.max(1, ratio * 0.75))
    gl.uniform1f(at('uDof'), fx.has('dof') ? 1 : 0)
    const pointer = frame.pointer && frame.pointer[2] > 0.01 ? frame.pointer : null
    const ghost = name === 'repel' ? state.repel : [0, 0, 0]
    gl.uniform3f(
      at('uRepel'),
      pointer ? pointer[0] : width / 2 + ghost[0] * half,
      pointer ? pointer[1] : height / 2 + ghost[1] * half,
      pointer ? pointer[2] : ghost[2],
    )
    gl.uniform1i(at('uMode'), ['tone', 'height', 'depth'].indexOf(palette.mode))
    gl.uniform1i(at('uStyle'), style)
    gl.uniform1f(at('uInk'), ground.light ? 1 : 0)
    sample(0, lut)
    sample(1, engine.glyphs)
    gl.uniform1i(at('uLut'), 0)
    gl.uniform1i(at('uGlyphs'), 1)
    gl.bindVertexArray(drawn.vao)
    gl.drawArrays(gl.POINTS, 0, drawn.count)
    if (live) {
      gl.bindVertexArray(live.dots.vao)
      gl.drawArrays(gl.POINTS, 0, live.dots.count)
    }
    if (!trails) return
    // the brighter of now and the fading past, so a still dot never piles up on itself
    gl.disable(gl.DEPTH_TEST)
    gl.blendEquation(gl.MAX)
    const past = bind(engine.programs.fade)
    sample(0, scenes[1].texture)
    gl.uniform1i(past('uSource'), 0)
    gl.uniform1f(past('uKeep'), 0.84 ** (frame.step ?? 1))
    gl.bindVertexArray(engine.empty)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    gl.blendEquation(gl.FUNC_ADD)
  }

  const present = (phase: number, frame: Frame) => {
    const { width, height, ratio } = frame
    const { ground, fx } = look
    const bloom = fx.has('bloom') && levels.length > 0
    gl.disable(gl.DEPTH_TEST)
    gl.bindVertexArray(engine.empty)
    if (bloom) {
      const pass = (at: Program['at'], source: Target, to: Target) => {
        gl.bindFramebuffer(gl.FRAMEBUFFER, to.framebuffer)
        gl.viewport(0, 0, to.width, to.height)
        sample(0, source.texture)
        gl.uniform2f(at('uTexel'), 1 / source.width, 1 / source.height)
        gl.drawArrays(gl.TRIANGLES, 0, 3)
      }
      gl.disable(gl.BLEND)
      const down = bind(engine.programs.down)
      gl.uniform1i(down('uSource'), 0)
      levels.forEach((level, i) => pass(down, i ? levels[i - 1] : scenes[0], level))
      gl.enable(gl.BLEND)
      gl.blendFunc(gl.ONE, gl.ONE)
      const up = bind(engine.programs.up)
      gl.uniform1i(up('uSource'), 0)
      for (let i = levels.length - 2; i >= 0; i--) pass(up, levels[i + 1], levels[i])
    }
    gl.disable(gl.BLEND)
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    const [left, bottom] = frame.at ?? [0, 0]
    gl.viewport(left, bottom, width, height)
    const at = bind(engine.programs.present)
    gl.uniform2f(at('uOrigin'), left, bottom)
    sample(0, scenes[0].texture)
    sample(1, bloom ? levels[0].texture : scenes[0].texture)
    gl.uniform1i(at('uScene'), 0)
    gl.uniform1i(at('uBloom'), 1)
    gl.uniform3fv(at('uGround'), ground.rgb)
    gl.uniform1f(at('uInk'), ground.light ? 1 : 0)
    gl.uniform1f(at('uFill'), options.fill ? 1 : 0)
    gl.uniform1f(at('uGlow'), bloom ? 1.25 / levels.length : 0)
    gl.uniform1f(at('uGrain'), fx.has('grain') ? 1 : 0)
    gl.uniform1f(at('uChroma'), fx.has('chroma') ? 1 : 0)
    gl.uniform1f(at('uScan'), fx.has('scan') ? 1 : 0)
    gl.uniform1f(at('uVignette'), fx.has('vignette') ? 1 : 0)
    // grain steps at 24 a second and wraps with the loop
    gl.uniform1f(at('uSeed'), Math.floor(phase * Math.round(loop * 24)))
    gl.uniform1f(at('uRatio'), ratio)
    gl.uniform1f(at('uPhase'), phase)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }

  try {
    setup()
  } catch (error) {
    dropGeometry()
    gl.deleteTexture(lut)
    throw error
  }

  return {
    loop,
    get motion() {
      return motion()
    },
    /** the poster time in seconds */
    get still() {
      return (model.still ?? MOTIONS[motion()].still) * loop
    },
    set(next: Options) {
      const wanted = dressed(next)
      check(wanted)
      const [view, turns, trails, bloom] = [viewName(), motion() === 'orbit', look.fx.has('trails'), look.fx.has('bloom')]
      options = wanted
      look = read()
      if (generation !== engine.generation) return
      // only the camera changes the fit, colours and effects keep the buffers
      if (view !== viewName() || turns !== (motion() === 'orbit')) geometry()
      if (trails !== look.fx.has('trails') || bloom !== look.fx.has('bloom')) rest()
    },
    /** draws the frame at `time` seconds; `settle` replays the trail leading up to it so single frames repeat exactly */
    draw(time: number, frame: Frame, settle = false) {
      if (gl.isContextLost()) return
      if (generation !== engine.generation) setup()
      const trails = look.fx.has('trails')
      resize(frame.width, frame.height, trails, look.fx.has('bloom'))
      const phaseAt = (s: number) => (((s / loop) % 1) + 1) % 1
      if (trails && settle) {
        for (const t of scenes) {
          gl.bindFramebuffer(gl.FRAMEBUFFER, t.framebuffer)
          gl.disable(gl.SCISSOR_TEST)
          gl.clearColor(0, 0, 0, 0)
          gl.clear(gl.COLOR_BUFFER_BIT)
        }
        for (let k = 18; k > 0; k--) paint(phaseAt(time - k / 60), { ...frame, step: 1 }, true)
      }
      const pour = model.chain && motion() === 'morph' ? morphAt(phaseAt(time), model.chain.length) : null
      // read before painting, so a frame that had to match its own pour does not match a second
      const ready = pour && dots[pour.from]
      paint(phaseAt(time), frame, trails)
      present(phaseAt(time), frame)
      // the coming pour is matched while this one holds
      if (ready && pour.mix === 0 && !dots[pour.to]) shape(pour.to)
    },
    /** frees the frame buffers while off screen, the next draw makes them again */
    rest() {
      if (generation === engine.generation && !gl.isContextLost()) rest()
    },
    /** dots on screen, for budgets */
    get count() {
      return largest + (live?.dots.count ?? 0)
    },
    dispose() {
      if (generation !== engine.generation || gl.isContextLost()) return
      dropGeometry()
      rest()
      gl.deleteTexture(lut)
    },
  }
}

/** a frame exact renderer for exports and timelines: size the canvas, then draw any second of the loop */
export function createRenderer(canvas: HTMLCanvasElement, model: Model, options: Options = {}) {
  const engine = createEngine(canvas, { preserveDrawingBuffer: true })
  if (!engine) throw new Error('cool-particles needs WebGL2')
  const scene = createScene(engine, model, options)
  const lost = (e: Event) => e.preventDefault()
  const restored = () => engine.restore()
  canvas.addEventListener('webglcontextlost', lost)
  canvas.addEventListener('webglcontextrestored', restored)
  return {
    scene,
    set: scene.set,
    draw(time: number, ratio = 1) {
      if (engine.gl.isContextLost()) throw new Error('cool-particles: the WebGL context is lost')
      scene.draw(time, { width: canvas.width, height: canvas.height, ratio }, true)
    },
    dispose() {
      canvas.removeEventListener('webglcontextlost', lost)
      canvas.removeEventListener('webglcontextrestored', restored)
      scene.dispose()
      engine.dispose()
    },
  }
}

// ---- live playback ----

export type PlayOptions = Options & {
  /** many small players on one page: they share a single GL context and blit into their own canvas */
  shared?: boolean
  /** the cursor pushes dots around, on by default for the repel motion */
  pointer?: boolean
  speed?: number
  /** image shown where WebGL2 is missing or would crawl */
  poster?: string
  /** called once if the player falls back to the poster */
  onFallback?: () => void
}

/** stops the player when called; `set` swaps the look in place, without a rebuild or a restart */
export type Playback = (() => void) & { set: (options: PlayOptions) => void }

type Player = {
  shared: boolean
  visible: boolean
  /** when it last drew, 0 before the first frame */
  at: number
  /** when its next frame is wanted */
  due: number
  wants: () => boolean
  tick: (now: number) => void
}

/** time between two frames: a big player tops out near 60 a second on fast screens, a shared one near 30 */
const GAP = 1000 / 60
const SHARED_GAP = 1000 / 30
/** a screen frame this close to due counts as on time */
const EARLY = 2
/** most shared players redrawn per screen frame, and the milliseconds they may take, a longer wall takes turns */
const TURNS = 8
const BUDGET = 7
/** most pixels one player renders, past this the dots look the same and the GPU only runs hotter */
const PIXELS = 1_600_000
/** what a device that cannot keep up gives away, in order: sharpness first, the costly effects next */
const STEPS: { scale: number; drop: Fx[] }[] = [
  { scale: 1, drop: [] },
  { scale: 0.82, drop: [] },
  { scale: 0.82, drop: ['dof', 'chroma', 'trails'] },
  { scale: 0.66, drop: ['dof', 'chroma', 'trails'] },
  { scale: 0.66, drop: FX },
]

const players = new Set<Player>()
let running = 0
function schedule() {
  if (running || !players.size) return
  running = requestAnimationFrame((now) => {
    running = 0
    const awake = [...players].filter((p) => p.visible && p.wants())
    const run = (p: Player, gap: number) => {
      p.due = Math.max(p.due + gap, now)
      p.tick(now)
    }
    for (const p of awake) if (!p.shared && now >= p.due - EARLY) run(p, GAP)
    // longest waiting first
    const queue = awake.filter((p) => p.shared && now >= p.due - EARLY).sort((a, b) => a.due - b.due)
    const start = performance.now()
    batching = true
    for (let i = 0; i < Math.min(TURNS, queue.length); i++) {
      if (i && performance.now() - start > BUDGET) break
      run(queue[i], SHARED_GAP)
    }
    batching = false
    flush()
    if ([...players].some((p) => p.visible && p.wants())) schedule()
  })
}

type Host = { engine: Engine; refs: number; detach: () => void }
/** canvases whose context we released ourselves */
const parked = new WeakMap<HTMLCanvasElement, WEBGL_lose_context>()
let sharedHost: Host | null = null

// The shared canvas is an atlas. A screen frame's players draw side by side and copy out together, since every copy
// that follows a new draw makes the browser snapshot the whole canvas again.
const ATLAS = 2048
let shelf = { x: 0, y: 0, tall: 0 }
let batching = false
const copies: (() => void)[] = []

function flush() {
  for (const copy of copies.splice(0)) copy()
  shelf = { x: 0, y: 0, tall: 0 }
}

/** the next free spot on the atlas, copying out what is waiting before it would be drawn over or resized away */
function reserve(surface: HTMLCanvasElement, width: number, height: number): [number, number] {
  if (surface.width < width || surface.height < height) {
    flush()
    surface.width = Math.max(surface.width, width, Math.min(ATLAS, width * 4))
    surface.height = Math.max(surface.height, height, Math.min(ATLAS, height * 2))
  }
  if (shelf.x + width > surface.width) shelf = { x: 0, y: shelf.y + shelf.tall, tall: 0 }
  if (shelf.y + height > surface.height) flush()
  const spot: [number, number] = [shelf.x, shelf.y]
  shelf.x += width
  shelf.tall = Math.max(shelf.tall, height)
  return spot
}

function host(canvas: HTMLCanvasElement): Host | null {
  const engine = createEngine(canvas, { failIfMajorPerformanceCaveat: true })
  if (!engine) return null
  const asleep = parked.get(canvas)
  if (asleep) {
    parked.delete(canvas)
    // after the loss event has gone out
    setTimeout(() => asleep.restoreContext())
  }
  const lost = (e: Event) => e.preventDefault()
  const restored = () => {
    engine.restore()
    schedule()
  }
  canvas.addEventListener('webglcontextlost', lost)
  canvas.addEventListener('webglcontextrestored', restored)
  return {
    engine,
    refs: 0,
    detach: () => {
      canvas.removeEventListener('webglcontextlost', lost)
      canvas.removeEventListener('webglcontextrestored', restored)
      engine.dispose()
      // browsers cap live contexts, so a canvas that left the page hands its own back at once
      queueMicrotask(() => {
        const release = canvas.isConnected ? null : engine.gl.getExtension('WEBGL_lose_context')
        if (!release) return
        canvas.addEventListener('webglcontextlost', lost, { once: true })
        parked.set(canvas, release)
        release.loseContext()
      })
    },
  }
}

/** plays a model on a canvas and returns a function that stops it */
export function play(canvas: HTMLCanvasElement, model: Model, options: PlayOptions = {}): Playback {
  check({ ...options, palette: options.palette ?? model.palette, style: options.style ?? model.style })
  const playback = (stop: () => void, set: Playback['set'] = () => {}): Playback => Object.assign(stop, { set })
  // the caller's own background, held while a poster covers it
  let covered: string | null = null
  let told = false
  const poster = (url = options.poster) => {
    if (url) {
      covered ??= canvas.style.background
      canvas.style.background = `url("${url}") center / contain no-repeat`
    }
    if (!told) options.onFallback?.()
    told = true
  }
  const uncover = () => {
    if (covered !== null) canvas.style.background = covered
    covered = null
  }
  const fallback = () => {
    poster()
    return playback(uncover)
  }
  if (matchMedia('(forced-colors: active)').matches) {
    canvas.style.visibility = 'hidden'
    return playback(() => {
      canvas.style.visibility = ''
    })
  }
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')

  let own: Host | null
  let blit: CanvasRenderingContext2D | null = null
  if (options.shared) {
    blit = canvas.getContext('2d')
    if (!blit) return fallback()
    if (sharedHost?.engine.gl.isContextLost()) sharedHost = null
    sharedHost ??= host(document.createElement('canvas'))
    own = sharedHost
  } else own = host(canvas)
  if (!own) return fallback()
  own.refs++
  const surface = own.engine.canvas as HTMLCanvasElement
  let settings: PlayOptions = options
  // built on the first frame it is seen, so a long page never builds every model at once
  let scene: ReturnType<typeof createScene> | null = null
  let failed = false

  const size = { width: 0, height: 0, ratio: 1, dpr: 1 }
  const pointer = { x: 0, y: 0, tx: 0, ty: 0, force: 0, goal: 0 }
  let clock = 0
  // the window being judged, the trial under way and how far down the steps this device has gone
  const pace = { frames: 0, time: 0, step: 0, trial: 0, cap: 0, calm: 0, patience: 3, climbed: false }

  const motion = () => scene?.motion ?? settings.motion ?? (model.chain ? 'morph' : model.motion)
  const effective = (): PlayOptions => {
    const { drop } = STEPS[pace.step]
    const fx = settings.fx ?? model.fx
    return drop.length && fx ? { ...settings, fx: fx.filter((f) => !drop.includes(f)) } : settings
  }

  const render = (dt: number) => {
    if (!scene || !size.width || !size.height) return
    const { width, height, ratio } = size
    if (!blit && (surface.width !== width || surface.height !== height)) {
      surface.width = width
      surface.height = height
    }
    const ease = 1 - Math.exp(-dt / 90)
    pointer.x += (pointer.tx - pointer.x) * ease
    pointer.y += (pointer.ty - pointer.y) * ease
    pointer.force += (pointer.goal - pointer.force) * ease
    const still = reduced.matches
    const step = dt ? dt / (1000 / 60) : 1
    const spot = blit ? reserve(surface, width, height) : undefined
    scene.draw(still ? scene.still : clock, { width, height, ratio, step, at: spot, pointer: [pointer.x, pointer.y, pointer.force] }, still)
    if (!blit || !spot) return
    const into = blit
    copies.push(() => {
      if (own.engine.gl.isContextLost()) return
      into.clearRect(0, 0, width, height)
      into.drawImage(surface, spot[0], surface.height - spot[1] - height, width, height, 0, 0, width, height)
    })
    if (!batching) flush()
  }

  const measure = () => {
    const rect = canvas.getBoundingClientRect()
    // layout size, so a transformed parent never changes the backing store
    const w = canvas.clientWidth || rect.width
    const h = canvas.clientHeight || rect.height
    const dpr = devicePixelRatio || 1
    const ratio = Math.min(dpr, blit ? 1.5 : 2, Math.sqrt(PIXELS / Math.max(1, w * h)), 8192 / Math.max(1, w, h)) * STEPS[pace.step].scale
    const [width, height] = [Math.round(w * ratio), Math.round(h * ratio)]
    // a held pointer stays under the cursor when the backing store changes size
    if (size.width && size.height) {
      const [kx, ky] = [width / size.width, height / size.height]
      Object.assign(pointer, { x: pointer.x * kx, tx: pointer.tx * kx, y: pointer.y * ky, ty: pointer.ty * ky })
    }
    Object.assign(size, { width, height, ratio, dpr })
    if (blit && (canvas.width !== width || canvas.height !== height)) {
      canvas.width = width
      canvas.height = height
    }
  }

  const stepTo = (step: number) => {
    pace.step = step
    if (step) canvas.dataset.quality = String(STEPS.length - 1 - step)
    else delete canvas.dataset.quality
    scene?.set(effective())
    measure()
  }

  // A device that cannot hold the frame rate gives up sharpness, then effects, never the model. A step has to buy
  // speed to stay, so a screen capped at 30 or 40 keeps full quality, and calm stretches win the steps back.
  const judge = (gap: number) => {
    if (blit || gap > 1000) return
    pace.frames++
    pace.time += gap
    if (pace.frames < 90 && (pace.frames < 8 || pace.time < 3000)) return
    const mean = pace.time / pace.frames
    pace.frames = pace.time = 0
    if (pace.trial) {
      const helped = mean < pace.trial * 0.87
      pace.trial = 0
      // a crawl keeps stepping, the next step may be the one that pays
      if (!helped && mean < 40) {
        pace.cap = mean
        return stepTo(pace.step - 1)
      }
    }
    if (mean < Math.max(20, pace.cap * 1.08)) {
      if (mean < 20) pace.cap = 0
      if (!pace.step || mean >= 20 || ++pace.calm < pace.patience) return
      pace.calm = 0
      pace.climbed = true
      return stepTo(pace.step - 1)
    }
    pace.calm = 0
    // the last step costs the look, so only a real crawl takes it
    if (mean < 24 || pace.step === STEPS.length - 1 || (pace.step === STEPS.length - 2 && mean < 40)) return
    if (pace.climbed) pace.patience *= 2
    pace.climbed = false
    pace.trial = mean
    stepTo(pace.step + 1)
  }

  const fail = (error: unknown) => {
    failed = true
    console.error('cool-particles:', error)
    poster(settings.poster)
  }

  const player: Player = {
    shared: Boolean(blit),
    visible: false,
    at: 0,
    due: 0,
    wants: () => !failed && !own.engine.gl.isContextLost() && (!scene || !reduced.matches),
    tick(now) {
      try {
        if (!scene) {
          scene = createScene(own.engine, model, effective())
          render(0)
          // the build is not a slow frame
          player.at = 0
          return
        }
        const gap = player.at ? now - player.at : 0
        player.at = now
        clock += (Math.min(gap, 120) / 1000) * (Number.isFinite(settings.speed) ? settings.speed! : 1)
        if (devicePixelRatio !== size.dpr) measure()
        render(Math.min(gap, 120))
        if (gap) judge(gap)
      } catch (error) {
        // one bad model never stalls the other players
        fail(error)
      }
    },
  }

  /** draws now when nothing else will, then keeps the loop going */
  const refresh = () => {
    if (failed) return
    try {
      if (player.visible) render(0)
    } catch (error) {
      fail(error)
    }
    schedule()
  }

  const sizes = new ResizeObserver(() => {
    measure()
    refresh()
  })
  const seen = new IntersectionObserver(
    (entries) => {
      player.visible = entries[entries.length - 1].isIntersecting
      player.at = 0
      pace.frames = pace.time = pace.trial = pace.calm = 0
      if (player.visible) refresh()
      else scene?.rest()
    },
    { rootMargin: '80px' },
  )
  // a canvas with no CSS size would grow with its own backing store, so that one keeps its first size
  let pinned: [width: string, height: string] | null = null
  const { clientWidth: wide, clientHeight: tall } = canvas
  if (wide && tall) {
    const { width, height } = canvas
    // doubling both keeps the aspect, so a canvas sized by CSS on one side holds still
    Object.assign(canvas, { width: width * 2, height: height * 2 })
    if (canvas.clientWidth !== wide) {
      pinned = [canvas.style.width, canvas.style.height]
      Object.assign(canvas.style, { width: `${wide}px`, height: `${tall}px` })
    }
    Object.assign(canvas, { width, height })
  }

  players.add(player)
  measure()
  sizes.observe(canvas)
  seen.observe(canvas)

  const move = (e: PointerEvent) => {
    if (!(settings.pointer ?? motion() === 'repel')) return
    const rect = canvas.getBoundingClientRect()
    pointer.tx = ((e.clientX - rect.left) / rect.width) * size.width
    pointer.ty = ((e.clientY - rect.top) / rect.height) * size.height
    if (pointer.force < 0.02) [pointer.x, pointer.y] = [pointer.tx, pointer.ty]
    pointer.goal = 1
  }
  const leave = () => {
    pointer.goal = 0
  }
  canvas.addEventListener('pointermove', move, { passive: true })
  canvas.addEventListener('pointerleave', leave)
  canvas.addEventListener('pointercancel', leave)
  // browsers cap live contexts and never give some back, those players fall to the poster
  let waiting = 0
  const lost = () => {
    clearTimeout(waiting)
    waiting = window.setTimeout(() => {
      if (!own.engine.gl.isContextLost()) return
      blit?.clearRect(0, 0, canvas.width, canvas.height)
      poster(settings.poster)
      // the next shared player starts on a fresh context
      if (own === sharedHost) sharedHost = null
    }, 2000)
  }
  const restored = () => {
    clearTimeout(waiting)
    uncover()
    requestAnimationFrame(refresh)
  }
  surface.addEventListener('webglcontextlost', lost)
  surface.addEventListener('webglcontextrestored', restored)
  reduced.addEventListener('change', refresh)

  let stopped = false
  return playback(
    () => {
      if (stopped) return
      stopped = true
      players.delete(player)
      sizes.disconnect()
      seen.disconnect()
      reduced.removeEventListener('change', refresh)
      clearTimeout(waiting)
      surface.removeEventListener('webglcontextlost', lost)
      surface.removeEventListener('webglcontextrestored', restored)
      canvas.removeEventListener('pointermove', move)
      canvas.removeEventListener('pointerleave', leave)
      canvas.removeEventListener('pointercancel', leave)
      scene?.dispose()
      uncover()
      if (pinned) [canvas.style.width, canvas.style.height] = pinned
      if (--own.refs === 0) {
        own.detach()
        if (own === sharedHost) sharedHost = null
      }
    },
    (next) => {
      if (stopped) return
      const wanted = { ...next, shared: options.shared }
      check({ ...wanted, palette: wanted.palette ?? model.palette, style: wanted.style ?? model.style })
      const before = motion()
      settings = wanted
      scene?.set(effective())
      // a new motion plays from its first frame
      if (motion() !== before) clock = 0
      if (!(settings.pointer ?? motion() === 'repel')) leave()
      refresh()
    },
  )
}
