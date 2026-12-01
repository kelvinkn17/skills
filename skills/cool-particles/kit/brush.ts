// Pen API: everything a model draws with. Points are 8 floats: x y z size tone hue group seed.
// y is up, +z faces the viewer, units are free since the runtime fits every model to the canvas.

export type Vec3 = [x: number, y: number, z: number]
export type Vec2 = [x: number, y: number]

export type Ink = {
  /** brightness 0..1 */
  tone?: number
  /** dot radius in model units */
  size?: number
  /** spacing between dots */
  gap?: number
  /** position on the palette gradient 0..1, left out the palette decides by tone, height or depth */
  hue?: number
  /** false draws edges only */
  fill?: boolean
  /** false lets hidden dots show through */
  solid?: boolean
}

export type Panel = { origin: Vec3; across: Vec3; up?: Vec3; columns: number; rows: number; pitch: number }

export const FLOATS = 8
export const TAU = Math.PI * 2
const GOLDEN = Math.PI * (3 - Math.sqrt(5))
const SIZE = 0.0118

export function seeded(seed: number) {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
export const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
export const scale = (a: Vec3, k: number): Vec3 => [a[0] * k, a[1] * k, a[2] * k]
export const mix = (a: Vec3, b: Vec3, t: number): Vec3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
export const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
export const length = (a: Vec3) => Math.hypot(a[0], a[1], a[2])
export const unit = (a: Vec3): Vec3 => scale(a, 1 / (length(a) || 1))

/** key light from the upper front left */
export const LIGHT: Vec3 = unit([-0.45, 0.75, 0.5])

/** tone of a surface facing `normal`: soft key light plus a rim on faces turning away */
export function shade([x, y, z]: Vec3, light: Vec3 = LIGHT) {
  const facing = Math.abs(x + y + z) * 0.57735027
  const rim = (1 - Math.min(1, facing)) ** 2
  const key = Math.max(0, x * light[0] + y * light[1] + z * light[2])
  return 0.26 + key * 0.62 + rim * 0.34
}

// affine transform as three basis columns and an offset
type Frame = { x: Vec3; y: Vec3; z: Vec3; o: Vec3; k: number }
const IDENTITY: Frame = { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1], o: [0, 0, 0], k: 1 }

const turn = (f: Frame, [x, y, z]: Vec3): Vec3 => [
  f.x[0] * x + f.y[0] * y + f.z[0] * z,
  f.x[1] * x + f.y[1] * y + f.z[1] * z,
  f.x[2] * x + f.y[2] * y + f.z[2] * z,
]

function rotation([rx, ry, rz]: Vec3, v: Vec3): Vec3 {
  let [x, y, z] = v
  ;[y, z] = [y * Math.cos(rx) - z * Math.sin(rx), y * Math.sin(rx) + z * Math.cos(rx)]
  ;[x, z] = [x * Math.cos(ry) + z * Math.sin(ry), -x * Math.sin(ry) + z * Math.cos(ry)]
  ;[x, y] = [x * Math.cos(rz) - y * Math.sin(rz), x * Math.sin(rz) + y * Math.cos(rz)]
  return [x, y, z]
}

export type Place = { move?: Vec3; turn?: Vec3; scale?: number }

export function createBrush(seed = 7) {
  const random = seeded(seed)
  const data: number[] = []
  const occluders: number[] = []
  let frame = IDENTITY
  let group = 0

  const world = (p: Vec3) => add(turn(frame, p), frame.o)

  // the two calls below run for every dot of every live frame, so they build no throwaway arrays
  const put = ([x, y, z]: Vec3, tone: number, size: number, hue: number) => {
    const { x: i, y: j, z: k, o } = frame
    // drawn even for a skipped dot, so every later seed stays put
    const seed = random()
    // size 0 is a surface that only hides, the shader would still floor it to a visible dot
    if (size <= 0) return
    data.push(
      i[0] * x + j[0] * y + k[0] * z + o[0],
      i[1] * x + j[1] * y + k[1] * z + o[1],
      i[2] * x + j[2] * y + k[2] * z + o[2],
      size * frame.k,
      Math.min(1, Math.max(0, tone)),
      hue,
      group,
      seed,
    )
  }
  const dot = (p: Vec3, { tone = 0.7, size = SIZE, hue = -1 }: Ink = {}) => put(p, tone, size, hue)

  /** a dot on a surface, toned by how it meets the light */
  const lit = (p: Vec3, normal: Vec3, { tone = 0.75, size = SIZE, hue = -1 }: Ink = {}) => put(p, tone * shade(unit(turn(frame, normal))), size, hue)

  /** an invisible triangle that hides the dots behind it */
  const occlude = (a: Vec3, b: Vec3, c: Vec3) => {
    for (const p of [a, b, c]) occluders.push(...world(p))
  }
  const wall = (a: Vec3, b: Vec3, c: Vec3, d: Vec3) => {
    occlude(a, b, c)
    occlude(a, c, d)
  }

  /** draws inside a moved, turned and scaled frame; turn is x then y then z in radians */
  const at = ({ move = [0, 0, 0], turn: r = [0, 0, 0], scale: k = 1 }: Place, draw: () => void) => {
    const previous = frame
    const basis = (v: Vec3) => turn(previous, scale(rotation(r, v), k))
    frame = { x: basis([1, 0, 0]), y: basis([0, 1, 0]), z: basis([0, 0, 1]), o: world(move), k: previous.k * k }
    draw()
    frame = previous
  }

  /** dots tagged with a stage index assemble one stage after another */
  const stage = (index: number, draw: () => void) => {
    const previous = group
    group = index
    draw()
    group = previous
  }

  const line = (a: Vec3, b: Vec3, ink: Ink = {}) => {
    const count = Math.max(1, Math.ceil(length(sub(a, b)) / (ink.gap ?? 0.028)))
    for (let i = 0; i <= count; i++) dot(mix(a, b, i / count), ink)
  }
  const path = (points: Vec3[], ink: Ink = {}) => {
    for (let i = 1; i < points.length; i++) line(points[i - 1], points[i], ink)
  }
  const loop = (points: Vec3[], ink: Ink = {}) => path([...points, points[0]], ink)

  /** ellipse spanned by two radius vectors, from and to in radians */
  const ring = (center: Vec3, across: Vec3, along: Vec3, ink: Ink = {}, from = 0, to = TAU) => {
    const radius = (length(across) + length(along)) / 2
    const count = Math.max(6, Math.round((Math.abs(to - from) * radius) / (ink.gap ?? 0.028)))
    const closed = Math.abs(to - from) >= TAU - 1e-6
    for (let i = 0; i < count + (closed ? 0 : 1); i++) {
      const a = from + ((to - from) * i) / count
      dot(add(center, add(scale(across, Math.cos(a)), scale(along, Math.sin(a)))), ink)
    }
  }
  /** horizontal ring */
  const flat = (center: Vec3, radius: number, ink: Ink = {}) => ring(center, [radius, 0, 0], [0, 0, radius], ink)

  /** lit grid across a parallelogram */
  const quad = (origin: Vec3, across: Vec3, along: Vec3, ink: Ink = {}) => {
    const gap = ink.gap ?? 0.045
    const columns = Math.max(1, Math.round(length(across) / gap))
    const rows = Math.max(1, Math.round(length(along) / gap))
    // whichever side the viewer starts on is the lit one
    const face = unit(cross(along, across))
    const normal = face[0] + face[1] + face[2] < 0 ? scale(face, -1) : face
    for (let c = 0; c <= columns; c++)
      for (let r = 0; r <= rows; r++) lit(add(origin, add(scale(across, c / columns), scale(along, r / rows))), normal, ink)
  }

  /** a dot matrix screen: draw into columns x rows cells, row 0 at the bottom */
  const panel = (
    { origin, across, up = [0, 1, 0], columns, rows, pitch }: Panel,
    draw?: (cell: (column: number, row: number, tone: number, hue?: number) => void) => void,
    { frame: edge = 0.85, solid = true, hue = -1 }: { frame?: number; solid?: boolean; hue?: number } = {},
  ) => {
    const normal = unit(cross(across, up))
    const place = (c: number, r: number, lift = 0.02): Vec3 =>
      add(origin, add(scale(across, c * pitch), add(scale(up, r * pitch), scale(normal, lift))))
    if (edge > 0)
      for (let c = 0; c < columns; c++)
        for (let r = 0; r < rows; r++)
          if (c === 0 || r === 0 || c === columns - 1 || r === rows - 1) dot(place(c, r), { tone: edge, size: pitch * 0.34, hue })
    const cells = new Map<string, [number, number, number, number]>()
    draw?.((c, r, tone, h = hue) => cells.set(`${Math.round(c)}:${Math.round(r)}`, [Math.round(c), Math.round(r), tone, h]))
    for (const [c, r, tone, h] of cells.values()) if (tone > 0) dot(place(c, r), { tone, size: pitch * 0.46, hue: h })
    if (solid) wall(place(-0.5, -0.5, 0), place(columns - 0.5, -0.5, 0), place(columns - 0.5, rows - 0.5, 0), place(-0.5, rows - 0.5, 0))
  }

  /** a surface from a function of u and v in 0..1, sampled evenly, with a hidden shell just inside it; winding does not matter */
  const surface = (point: (u: number, v: number) => Vec3, columns: number, rows: number, ink: Ink = {}) => {
    const raw = (u: number, v: number): Vec3 => {
      const e = 0.002
      const du = sub(point(Math.min(1, u + e), v), point(Math.max(0, u - e), v))
      const dv = sub(point(u, Math.min(1, v + e)), point(u, Math.max(0, v - e)))
      return unit(cross(dv, du))
    }
    // a closed shape faces away from its own middle, a flat sheet faces the viewer and gets no inset
    const probes: [Vec3, Vec3][] = []
    for (let r = 0; r < 6; r++) for (let c = 0; c < 8; c++) probes.push([point((c + 0.5) / 8, (r + 0.5) / 6), raw((c + 0.5) / 8, (r + 0.5) / 6)])
    const middle = scale(probes.reduce<Vec3>((sum, [p]) => add(sum, p), [0, 0, 0]), 1 / probes.length)
    const dot3 = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
    const outward = probes.reduce((sum, [p, n]) => sum + dot3(n, sub(p, middle)), 0) / probes.length
    const sheet = Math.abs(outward) < 0.005
    const sign = (sheet ? probes.reduce((sum, [, n]) => sum + dot3(n, [0.4, 0.6, 0.7]), 0) : outward) < 0 ? -1 : 1
    const normalAt = (u: number, v: number) => scale(raw(u, v), sign)
    // rows that taper get fewer dots, so a point or a pole never piles up into a blob
    const spans = Array.from({ length: rows }, (_, r) => {
      let span = 0
      for (let i = 0; i < 12; i++) span += length(sub(point((i + 1) / 12, (r + 0.5) / rows), point(i / 12, (r + 0.5) / rows)))
      return span
    })
    const widest = Math.max(...spans, 1e-6)
    for (let r = 0; r < rows; r++) {
      const v = (r + 0.5) / rows
      const count = Math.max(1, Math.round((columns * spans[r]) / widest))
      for (let c = 0; c < count; c++) {
        const u = (c + 0.25 + (r % 2) * 0.5) / count
        lit(point(u, v), normalAt(u, v), ink)
      }
    }
    if (ink.solid === false) return
    const [cs, rs] = [Math.min(28, columns), Math.min(14, rows)]
    const inner = (c: number, r: number): Vec3 => {
      const u = c / cs
      const v = r / rs
      return sheet ? point(u, v) : sub(point(u, v), scale(normalAt(u, Math.min(0.98, Math.max(0.02, v))), 0.03))
    }
    for (let c = 0; c < cs; c++) for (let r = 0; r < rs; r++) wall(inner(c, r), inner(c + 1, r), inner(c + 1, r + 1), inner(c, r + 1))
  }

  /** a box that tapers from a base rectangle to a top rectangle, base centred on `center` */
  const frustum = (center: Vec3, [bw, bd]: Vec2, [tw, td]: Vec2, height: number, ink: Ink = {}) => {
    const { tone = 0.85, size = SIZE, gap = 0.036, fill = true, solid = true } = ink
    const [x, y, z] = center
    const corners = (cy: number, w: number, d: number): Vec3[] => [
      [x - w / 2, cy, z - d / 2],
      [x + w / 2, cy, z - d / 2],
      [x + w / 2, cy, z + d / 2],
      [x - w / 2, cy, z + d / 2],
    ]
    const low = corners(y, bw, bd)
    const high = corners(y + height, tw, td)
    const faces: [Vec3, Vec3, Vec3, Vec3, Vec3][] = [
      [high[0], high[1], high[2], high[3], [0, 1, 0]],
      [low[3], low[2], high[2], high[3], [0, 0, 1]],
      [low[2], low[1], high[1], high[2], [1, 0, 0]],
      [low[0], low[3], high[3], high[0], [-1, 0, 0]],
      [low[1], low[0], high[0], high[1], [0, 0, -1]],
      [low[0], low[1], low[2], low[3], [0, -1, 0]],
    ]
    const middle: Vec3 = [x, y + height / 2, z]
    for (const [a, b, c, d, normal] of faces) {
      if (solid) {
        const [ia, ib, ic, id] = [a, b, c, d].map((p) => mix(p, middle, 0.035))
        wall(ia, ib, ic, id)
      }
      if (!fill) continue
      const columns = Math.max(1, Math.round(length(sub(a, b)) / (gap * 1.25)))
      const rows = Math.max(1, Math.round(length(sub(a, d)) / (gap * 1.25)))
      for (let i = 1; i < columns; i++)
        for (let j = 1; j < rows; j++)
          lit(mix(mix(a, b, i / columns), mix(d, c, i / columns), j / rows), normal, { ...ink, tone: tone * 0.55, size: size * 0.9 })
    }
    const edge = { ...ink, tone, size, gap: gap * 0.8 }
    loop(high, edge)
    loop(low, { ...edge, tone: tone * 0.7 })
    for (let i = 0; i < 4; i++) line(low[i], high[i], edge)
  }

  /** a box with its base centred on `center` */
  const block = (center: Vec3, [w, h, d]: Vec3, ink: Ink = {}) => frustum(center, [w, d], [w, d], h, ink)

  /** a surface of revolution about y: profile is [height, radius] from bottom to top */
  const lathe = (center: Vec3, profile: [height: number, radius: number, edge?: boolean][], ink: Ink = {}) => {
    const { gap = 0.036, solid = true, size = SIZE, tone = 0.8 } = ink
    let band = 0
    for (let i = 1; i < profile.length; i++) {
      const [y0, r0] = profile[i - 1]
      const [y1, r1] = profile[i]
      const span = Math.hypot(y1 - y0, r1 - r0) || 1
      const rows = Math.max(1, Math.round(span / gap))
      const normal: Vec2 = [(y1 - y0) / span, (r0 - r1) / span]
      for (let row = 0; row < rows; row++) {
        const t = (row + 0.5) / rows
        const radius = r0 + (r1 - r0) * t
        const count = Math.max(1, Math.round((TAU * radius) / gap))
        band += 1
        for (let k = 0; k < count; k++) {
          const a = (k / count) * TAU + band * 0.61
          lit(
            add(center, [Math.cos(a) * radius, y0 + (y1 - y0) * t, Math.sin(a) * radius]),
            [Math.cos(a) * normal[0], normal[1], Math.sin(a) * normal[0]],
            ink,
          )
        }
      }
      if (!solid) continue
      const point = (y: number, r: number, k: number): Vec3 => {
        const a = (k / 22) * TAU
        const inset = Math.max(0, r - 0.035)
        return add(center, [Math.cos(a) * inset, y, Math.sin(a) * inset])
      }
      for (let k = 0; k < 22; k++) wall(point(y0, r0, k), point(y0, r0, k + 1), point(y1, r1, k + 1), point(y1, r1, k))
    }
    for (const [y, r, edge] of profile)
      if (edge) flat(add(center, [0, y, 0]), r, { ...ink, tone: Math.min(1, tone * 1.25), size: size * 1.15, gap: gap * 0.65 })
  }

  /** lathe with every profile stop ringed bright */
  const revolve = (center: Vec3, profile: [height: number, radius: number, edge?: boolean][], ink: Ink = {}) =>
    lathe(center, profile.map(([y, r, edge = true]) => [y, r, edge]), ink)

  /** ellipsoid shell on a golden spiral, `from` and `to` cut it by latitude -1..1 */
  const ellipsoid = (center: Vec3, [rx, ry, rz]: Vec3, ink: Ink = {}, from = -1, to = 1) => {
    const gap = ink.gap ?? 0.036
    const r = (rx + ry + rz) / 3
    const count = Math.max(12, Math.round((TAU * r * r * (to - from)) / (gap * gap)))
    for (let i = 0; i < count; i++) {
      const lift = from + ((to - from) * (i + 0.5)) / count
      const ring_ = Math.sqrt(1 - lift * lift)
      const a = i * GOLDEN
      const d: Vec3 = [Math.cos(a) * ring_, lift, Math.sin(a) * ring_]
      lit(add(center, [d[0] * rx, d[1] * ry, d[2] * rz]), [d[0] / rx, d[1] / ry, d[2] / rz], ink)
    }
    if (ink.solid === false) return
    const point = (j: number, k: number): Vec3 => {
      const lift = from + ((to - from) * j) / 10
      const s = Math.sqrt(Math.max(0, 1 - lift * lift))
      const a = (k / 18) * TAU
      return add(center, [Math.cos(a) * s * rx * 0.95, lift * ry * 0.95, Math.sin(a) * s * rz * 0.95])
    }
    for (let j = 0; j < 10; j++) for (let k = 0; k < 18; k++) wall(point(j, k), point(j, k + 1), point(j + 1, k + 1), point(j + 1, k))
  }

  /** a tapered round limb from a to b */
  const tube = (a: Vec3, b: Vec3, r0: number, r1: number = r0, ink: Ink = {}) => {
    const axis = sub(b, a)
    const span = length(axis) || 1
    const w = unit(axis)
    const u = unit(cross(w, Math.abs(w[1]) > 0.94 ? [1, 0, 0] : [0, 1, 0]))
    const v = cross(w, u)
    const gap = ink.gap ?? 0.032
    surface(
      (s, t) => {
        const r = r0 + (r1 - r0) * t
        return add(mix(a, b, t), add(scale(u, Math.cos(s * TAU) * r), scale(v, Math.sin(s * TAU) * r)))
      },
      Math.max(5, Math.round((TAU * Math.max(r0, r1)) / gap)),
      Math.max(2, Math.round(span / gap)),
      ink,
    )
  }

  /** a torus, or an arc of one, around the axis normal to `across` and `along` */
  const torus = (center: Vec3, across: Vec3, along: Vec3, thickness: number, ink: Ink = {}, from = 0, to = TAU) => {
    const u = unit(across)
    const v = unit(along)
    const n = unit(cross(u, v))
    const gap = ink.gap ?? 0.032
    const radius = length(across)
    surface(
      (s, t) => {
        const a = from + (to - from) * t
        const out = add(scale(u, Math.cos(a)), scale(v, Math.sin(a)))
        const spine = add(center, add(scale(across, Math.cos(a)), scale(along, Math.sin(a))))
        return add(spine, add(scale(out, Math.cos(s * TAU) * thickness), scale(n, Math.sin(s * TAU) * thickness)))
      },
      Math.max(6, Math.round((TAU * thickness) / gap)),
      Math.max(6, Math.round((Math.abs(to - from) * radius) / gap)),
      ink,
    )
  }

  /** a flat outline in x and y pushed `depth` deep, centred on `center`; points run counter clockwise */
  const prism = (center: Vec3, outline: Vec2[], depth: number, ink: Ink = {}) => {
    const { gap = 0.038, tone = 0.8, size = SIZE, solid = true, fill = true } = ink
    const front = outline.map(([x, y]): Vec3 => add(center, [x, y, depth / 2]))
    const back = outline.map(([x, y]): Vec3 => add(center, [x, y, -depth / 2]))
    const edge = { ...ink, tone: Math.min(1, tone * 1.2), size: size * 1.1, gap: gap * 0.62 }
    loop(front, edge)
    loop(back, { ...edge, tone: tone * 0.7 })
    const inside = (x: number, y: number) => {
      let hit = false
      for (let i = 0, j = outline.length - 1; i < outline.length; j = i++) {
        const [ax, ay] = outline[i]
        const [bx, by] = outline[j]
        if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) hit = !hit
      }
      return hit
    }
    const xs = outline.map((p) => p[0])
    const ys = outline.map((p) => p[1])
    if (fill)
      for (let y = Math.min(...ys) + gap / 2; y < Math.max(...ys); y += gap)
        for (let x = Math.min(...xs) + gap / 2; x < Math.max(...xs); x += gap)
          if (inside(x, y)) {
            lit(add(center, [x, y, depth / 2]), [0, 0, 1], ink)
            lit(add(center, [x, y, -depth / 2]), [0, 0, -1], ink)
          }
    outline.forEach(([x, y], i) => {
      const [nx, ny] = outline[(i + 1) % outline.length]
      const span = Math.hypot(nx - x, ny - y)
      if (!span) return
      const normal: Vec3 = [(ny - y) / span, -(nx - x) / span, 0]
      const columns = Math.max(1, Math.round(span / gap))
      const rows = Math.max(1, Math.round(depth / gap))
      for (let c = 0; c < columns; c++)
        for (let r = 1; r < rows; r++)
          lit(add(center, [x + ((nx - x) * c) / columns, y + ((ny - y) * c) / columns, depth * (r / rows - 0.5)]), normal, ink)
    })
    if (!solid) return
    // fan from the first inner triangle outward, ear clipping so concave outlines hide correctly
    const rest = outline.map((_, i) => i)
    const area = outline.reduce((s, [x, y], i) => s + x * outline[(i + 1) % outline.length][1] - outline[(i + 1) % outline.length][0] * y, 0)
    const turnOf = (a: Vec2, b: Vec2, c: Vec2) => ((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) * Math.sign(area || 1)
    for (let guard = outline.length * outline.length; rest.length > 2 && guard > 0; guard--) {
      const i = guard % rest.length
      const [a, b, c] = [rest[(i + rest.length - 1) % rest.length], rest[i], rest[(i + 1) % rest.length]]
      const [pa, pb, pc] = [outline[a], outline[b], outline[c]]
      if (turnOf(pa, pb, pc) <= 0) continue
      const blocked = rest.some((k) => k !== a && k !== b && k !== c && turnOf(pa, pb, outline[k]) > 0 && turnOf(pb, pc, outline[k]) > 0 && turnOf(pc, pa, outline[k]) > 0)
      if (blocked) continue
      for (const z of [depth * 0.44, -depth * 0.44])
        occlude(add(center, [pa[0], pa[1], z]), add(center, [pb[0], pb[1], z]), add(center, [pc[0], pc[1], z]))
      rest.splice(i, 1)
    }
  }

  /** a flat triangle filled with an even lattice, edges drawn bright */
  const facet = (a: Vec3, b: Vec3, c: Vec3, ink: Ink = {}) => {
    const { gap = 0.038, tone = 0.8, size = SIZE, solid = true } = ink
    const normal = unit(cross(sub(b, a), sub(c, a)))
    const rows = Math.max(3, Math.round(Math.max(length(sub(a, b)), length(sub(a, c)), length(sub(b, c))) / gap))
    for (let i = 1; i < rows; i++)
      for (let j = 1; i + j < rows; j++) lit(add(a, add(scale(sub(b, a), i / rows), scale(sub(c, a), j / rows))), normal, ink)
    loop([a, b, c], { ...ink, tone: Math.min(1, tone * 1.2), size: size * 1.1, gap: gap * 0.6 })
    if (solid) {
      const middle = scale(add(a, add(b, c)), 1 / 3)
      const inset = sub(middle, scale(normal, 0.025))
      occlude(mix(a, inset, 0.05), mix(b, inset, 0.05), mix(c, inset, 0.05))
    }
  }

  /** loose dots filling an ellipsoid shell, for foliage, smoke and clouds */
  const cluster = (center: Vec3, [rx, ry, rz]: Vec3, count: number, ink: Ink = {}) => {
    for (let i = 0; i < count; i++) {
      const lift = random() * 2 - 1
      const a = random() * TAU
      const s = Math.sqrt(1 - lift * lift)
      const depth = 0.65 + random() * 0.35
      const d: Vec3 = [Math.cos(a) * s, lift, Math.sin(a) * s]
      lit(add(center, [d[0] * rx * depth, d[1] * ry * depth, d[2] * rz * depth]), d, ink)
    }
  }

  /** a glint: arms on all three axes, so it reads as a four point star from any side */
  const sparkle = (center: Vec3, radius: number, ink: Ink = {}) => {
    const size = ink.size ?? SIZE
    for (const [x, y, z] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) {
      for (let i = 1; i <= 7; i++) {
        const t = i / 7
        dot(add(center, [x * radius * t, y * radius * t, z * radius * t]), { ...ink, tone: ink.tone ?? 1, size: size * (1.5 - t) })
      }
    }
    dot(center, { ...ink, tone: ink.tone ?? 1, size: size * 1.7 })
  }

  const pen = {
    dot, lit, line, path, loop, ring, flat, quad, panel, surface, frustum, block, lathe, revolve, ellipsoid,
    tube, torus, prism, facet, cluster, sparkle, occlude, at, stage,
  }
  return { pen, data, occluders, random }
}

export type Brush = ReturnType<typeof createBrush>
export type Pen = Brush['pen']
