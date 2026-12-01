// Motion presets. Each is a pure function of the loop phase p (0..1), so every loop is seamless and every export repeats.
import { FLOATS, TAU, seeded } from './brush'

export type MotionName = 'assemble' | 'disperse' | 'morph' | 'scan' | 'breathe' | 'orbit' | 'repel' | 'twinkle' | 'hop'

export type State = {
  /** 1 formed, 0 scattered */
  gather: number
  /** 0 formed, 1 blown apart */
  burst: number
  /** height of the scan band in model space, null when off */
  scan: number | null
  breathe: number
  twinkle: number
  /** extra yaw in radians */
  yaw: number
  bob: number
  lean: number
  /** pointer in model radii from the centre, x right and y down, and its strength */
  repel: [x: number, y: number, force: number]
}

const REST: State = { gather: 1, burst: 0, scan: null, breathe: 0, twinkle: 0, yaw: 0, bob: 0, lean: 0, repel: [0, 0, 0] }

export const clamp01 = (v: number) => Math.min(1, Math.max(0, v))
export const smooth = (v: number) => {
  const t = clamp01(v)
  return t * t * (3 - 2 * t)
}
const inOut = (v: number) => {
  const t = clamp01(v)
  return t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2
}
const span = (p: number, from: number, to: number) => (p - from) / (to - from)

type Preset = {
  /** what it does, shown by the generator */
  note: string
  /** share of the canvas the settled model fills, smaller leaves room for travel */
  fit: number
  /** loop phase of the poster frame */
  still: number
  at: (p: number) => Partial<State>
}

export const MOTIONS: Record<MotionName, Preset> = {
  /** dots fly in from a loose cloud, hold the shape, then let go */
  assemble: {
    note: 'flies in from a loose cloud and holds',
    fit: 0.78,
    still: 0.6,
    at: (p) => ({ gather: p < 0.84 ? clamp01(span(p, 0, 0.34)) : 1 - inOut(span(p, 0.84, 1)) }),
  },
  /** holds the shape, blows it apart along each dot's own heading, pulls it back */
  disperse: {
    note: 'holds, blows apart, pulls back',
    fit: 0.66,
    still: 0.2,
    at: (p) => ({ burst: p < 0.5 ? 0 : p < 0.74 ? inOut(span(p, 0.5, 0.74)) : 1 - inOut(span(p, 0.74, 1)) }),
  },
  /** one shape pours into the next, for chains built with morph(); a single model assembles instead */
  morph: { note: 'pours one shape into the next', fit: 0.78, still: 0.1, at: () => ({}) },
  /** a bright band reads the model from foot to head, twice a loop */
  scan: { note: 'a bright band reads it bottom to top', fit: 0.88, still: 0.22, at: (p) => ({ scan: -1.5 + 3 * ((p * 2) % 1) }) },
  /** the whole cloud swells and settles */
  breathe: { note: 'swells and settles', fit: 0.84, still: 0, at: (p) => ({ breathe: Math.sin(p * 2 * TAU) }) },
  /** one full turn a loop */
  orbit: { note: 'one full turn a loop', fit: 0.86, still: 0, at: (p) => ({ yaw: p * TAU }) },
  /** dots part around the cursor; without one, a ghost cursor circles */
  repel: {
    note: 'parts around the cursor',
    fit: 0.8,
    still: 0,
    // the ghost fades in after the loop point, so the poster frame holds the whole shape
    at: (p) => ({ repel: [Math.cos(p * TAU) * 0.62, Math.sin(p * 2 * TAU) * 0.42, smooth(Math.sin(p * Math.PI) * 1.6 - 0.25)] }),
  },
  /** dots catch the light one by one */
  twinkle: { note: 'dots catch the light one by one', fit: 0.88, still: 0, at: () => ({ twinkle: 1 }) },
  /** bounces on the spot with a side to side lean */
  hop: {
    note: 'bounces on the spot with a lean',
    fit: 0.8,
    still: 0,
    at: (p) => ({ bob: Math.abs(Math.sin(p * 5 * TAU)) * 0.075, lean: Math.sin(p * 5 * TAU) * 0.04 }),
  },
}

export const MOTION_NAMES = Object.keys(MOTIONS) as MotionName[]

export const motionAt = (name: MotionName, p: number): State => ({ ...REST, ...MOTIONS[name].at(p) })

/** where a chain of `count` shapes stands at phase p: a hold on `from`, then a pour into `to` */
export function morphAt(p: number, count: number, hold = 0.46) {
  const at = (((p % 1) + 1) % 1) * count
  const from = Math.floor(at) % count
  return { from, to: (from + 1) % count, mix: clamp01(span(at - Math.floor(at), hold, 1)) }
}

/** thins or repeats a point list to exactly `count` points, repeats get a small jitter */
export function resample(data: Float32Array, count: number) {
  const have = data.length / FLOATS
  const random = seeded(23)
  const out = new Float32Array(count * FLOATS)
  for (let i = 0; i < count; i++) {
    const pick = Math.floor((i * have) / count)
    out.set(data.subarray(pick * FLOATS, (pick + 1) * FLOATS), i * FLOATS)
    // upsampling revisits a source point, spread the copy so it reads as a second dot
    if (i > 0 && Math.floor(((i - 1) * have) / count) === pick)
      for (let a = 0; a < 3; a++) out[i * FLOATS + a] += (random() - 0.5) * 0.012
    out[i * FLOATS + 7] = random()
  }
  return out
}

/** reorders `to` so point i has a short flight from point i of `from`: ranked by height and angle, then improved by swaps */
export function match(from: Float32Array, to: Float32Array) {
  const count = from.length / FLOATS
  const rank = (data: Float32Array) => {
    const key = new Float64Array(count)
    for (let i = 0; i < count; i++) {
      const x = data[i * FLOATS]
      const y = data[i * FLOATS + 1]
      const z = data[i * FLOATS + 2]
      // horizontal bands, swept by angle, keep neighbours together
      key[i] = Math.floor((y + 2) * 9) * 10 + Math.atan2(z, x)
    }
    return Array.from({ length: count }, (_, i) => i).sort((a, b) => key[a] - key[b])
  }
  const a = rank(from)
  const b = rank(to)
  const pair = new Int32Array(count)
  for (let r = 0; r < count; r++) pair[a[r]] = b[r]

  const far = (i: number, j: number) => {
    const x = i * FLOATS
    const y = j * FLOATS
    const dx = from[x] - to[y]
    const dy = from[x + 1] - to[y + 1]
    const dz = from[x + 2] - to[y + 2]
    return dx * dx + dy * dy + dz * dz
  }
  // each pair's flight is remembered, so a try costs two distances instead of four
  const cost = new Float64Array(count)
  for (let i = 0; i < count; i++) cost[i] = far(i, pair[i])
  const random = seeded(41)
  for (let n = count * 24; n > 0; n--) {
    const i = Math.floor(random() * count)
    const j = Math.floor(random() * count)
    const a = far(i, pair[j])
    const b = far(j, pair[i])
    if (a + b < cost[i] + cost[j]) {
      const held = pair[i]
      pair[i] = pair[j]
      pair[j] = held
      cost[i] = a
      cost[j] = b
    }
  }
  const out = new Float32Array(from.length)
  for (let i = 0; i < count; i++) out.set(to.subarray(pair[i] * FLOATS, (pair[i] + 1) * FLOATS), i * FLOATS)
  return out
}
