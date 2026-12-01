// Models from things you already have: text, an SVG path, any picture (SVG logos included) and glTF binary meshes.
import { seeded, type Pen, type Vec3 } from './brush'
import type { Model } from './dots'

// 5x7 caps and digits, one number per row, five bits wide
const FONT: Record<string, number[]> = {
  A: [14, 17, 17, 31, 17, 17, 17], B: [30, 17, 17, 30, 17, 17, 30], C: [14, 17, 16, 16, 16, 17, 14], D: [30, 17, 17, 17, 17, 17, 30],
  E: [31, 16, 16, 30, 16, 16, 31], F: [31, 16, 16, 30, 16, 16, 16], G: [14, 17, 16, 23, 17, 17, 15], H: [17, 17, 17, 31, 17, 17, 17],
  I: [14, 4, 4, 4, 4, 4, 14], J: [7, 2, 2, 2, 2, 18, 12], K: [17, 18, 20, 24, 20, 18, 17], L: [16, 16, 16, 16, 16, 16, 31],
  M: [17, 27, 21, 21, 17, 17, 17], N: [17, 17, 25, 21, 19, 17, 17], O: [14, 17, 17, 17, 17, 17, 14], P: [30, 17, 17, 30, 16, 16, 16],
  Q: [14, 17, 17, 17, 21, 18, 13], R: [30, 17, 17, 30, 20, 18, 17], S: [15, 16, 16, 14, 1, 1, 30], T: [31, 4, 4, 4, 4, 4, 4],
  U: [17, 17, 17, 17, 17, 17, 14], V: [17, 17, 17, 17, 17, 10, 4], W: [17, 17, 17, 21, 21, 21, 10], X: [17, 17, 10, 4, 10, 17, 17],
  Y: [17, 17, 10, 4, 4, 4, 4], Z: [31, 1, 2, 4, 8, 16, 31],
  '0': [14, 17, 19, 21, 25, 17, 14], '1': [4, 12, 4, 4, 4, 4, 14], '2': [14, 17, 1, 2, 4, 8, 31], '3': [30, 1, 1, 14, 1, 1, 30],
  '4': [2, 6, 10, 18, 31, 2, 2], '5': [31, 16, 30, 1, 1, 17, 14], '6': [6, 8, 16, 30, 17, 17, 14], '7': [31, 1, 2, 4, 8, 8, 8],
  '8': [14, 17, 17, 14, 17, 17, 14], '9': [14, 17, 17, 15, 1, 2, 12],
  '.': [0, 0, 0, 0, 0, 12, 12], ',': [0, 0, 0, 0, 12, 4, 8], '!': [4, 4, 4, 4, 4, 0, 4], '?': [14, 17, 1, 2, 4, 0, 4], '-': [0, 0, 0, 31, 0, 0, 0],
  '+': [0, 4, 4, 31, 4, 4, 0], '/': [1, 1, 2, 4, 8, 16, 16], ':': [0, 12, 12, 0, 12, 12, 0], '$': [4, 15, 20, 14, 5, 30, 4], '#': [10, 10, 31, 10, 31, 10, 10],
  '%': [24, 25, 2, 4, 8, 19, 3], '@': [14, 17, 23, 21, 23, 16, 15], "'": [4, 4, 8, 0, 0, 0, 0],
}

type Look = Pick<Model, 'name' | 'motion' | 'view' | 'loop' | 'budget' | 'still'>

/** text on a slab of dots: the built in 5x7 matrix font, or any CSS font through `font` (browser only) */
export function text(words: string, { font, depth = 3, ...look }: Partial<Look> & { font?: string; depth?: number } = {}): Model {
  if (!words.trim()) throw new Error('text() needs at least one character')
  const lines = words.split('\n')
  const model = { name: look.name ?? words.replace(/\s+/g, ' ').trim(), motion: 'assemble', view: 'front', ...look } as const
  if (font) {
    const canvas = document.createElement('canvas')
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!
    const px = 120
    // CSS wants style and weight ahead of the size: '800 Inter' becomes '800 120px Inter'
    const [, style = '', family = font] = font.match(/^((?:(?:italic|bold|[1-9]00)\s+)*)(.+)$/) ?? []
    const css = `${style}${px}px ${family}`
    ctx.font = css
    if (ctx.font === '10px sans-serif') throw new Error(`"${font}" is not a CSS font, pass something like '800 Inter, sans-serif'`)
    canvas.width = Math.ceil(Math.max(...lines.map((l) => ctx.measureText(l).width))) + 20
    canvas.height = Math.ceil(lines.length * px * 1.15) + 20
    ctx.font = css
    ctx.textBaseline = 'middle'
    ctx.textAlign = 'center'
    ctx.fillStyle = '#fff'
    lines.forEach((line, i) => ctx.fillText(line, canvas.width / 2, 10 + px * 1.15 * (i + 0.5)))
    const grid = raster(ctx, canvas.width, canvas.height, 3)
    return { ...model, draw: (pen) => extrude(pen, grid, depth) }
  }
  const wide = Math.max(...lines.map((l) => l.length)) * 6 - 1
  const cells: Cell[] = []
  lines.forEach((line, row) => {
    const left = (wide - (line.length * 6 - 1)) / 2
    ;[...line.toUpperCase()].forEach((char, i) => {
      if (char !== ' ' && !FONT[char]) throw new Error(`the matrix font has no "${char}", pass a CSS font to use any character`)
      FONT[char]?.forEach((bits, y) => {
        for (let x = 0; x < 5; x++)
          // each font cell is a 3x3 tile of dots
          if ((bits >> (4 - x)) & 1)
            for (let u = 0; u < 3; u++)
              for (let v = 0; v < 3; v++) cells.push([(left + i * 6 + x) * 3 + u, (row * 9 + y) * 3 + v, 1, u === 1 && v === 1])
      })
    })
  })
  return { ...model, draw: (pen) => extrude(pen, { cells, width: wide * 3, height: (lines.length * 9 - 2) * 3 }, depth) }
}

type Cell = [column: number, row: number, tone: number, core?: boolean]
type Grid = { cells: Cell[]; width: number; height: number }

function raster(ctx: CanvasRenderingContext2D, width: number, height: number, step: number): Grid {
  const data = ctx.getImageData(0, 0, width, height).data
  const cells: Cell[] = []
  const on = (x: number, y: number) => x >= 0 && y >= 0 && x < width && y < height && data[(y * width + x) * 4 + 3] > 127
  for (let y = step >> 1; y < height; y += step)
    for (let x = step >> 1; x < width; x += step)
      if (on(x, y)) cells.push([x / step, y / step, 1, on(x - step, y) && on(x + step, y) && on(x, y - step) && on(x, y + step)])
  return { cells, width: width / step, height: height / step }
}

// a flat grid pushed into a slab: bright face, dim layers behind, edges a touch brighter
function extrude(pen: Pen, { cells, width, height }: Grid, depth: number) {
  const unit = 2.4 / Math.max(width, height)
  for (const [c, r, tone, core] of cells) {
    const x = (c - width / 2) * unit
    const y = (height / 2 - r) * unit
    pen.dot([x, y, 0], { tone: tone * (core ? 0.72 : 1), size: unit * 0.36 })
    if (!core) for (let d = 1; d < depth; d++) pen.dot([x, y, -d * unit * 1.3], { tone: tone * (0.5 - d * 0.08), size: unit * 0.26 })
  }
}

/** an SVG path `d` string filled with dots and outlined, in its own viewBox units */
export function svgPath(d: string, { viewBox = [0, 0, 24, 24] as [number, number, number, number], depth = 3, density = 90, ...look }: Partial<Look> & { viewBox?: [number, number, number, number]; depth?: number; density?: number } = {}): Model {
  const [x, y, w, h] = viewBox
  const scale = density / Math.max(w, h)
  const canvas = document.createElement('canvas')
  canvas.width = Math.ceil(w * scale) * 3
  canvas.height = Math.ceil(h * scale) * 3
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  ctx.scale(scale * 3, scale * 3)
  ctx.translate(-x, -y)
  ctx.fill(new Path2D(d))
  const grid = raster(ctx, canvas.width, canvas.height, 3)
  if (!grid.cells.length) throw new Error('the path filled nothing, check that viewBox matches its coordinates')
  return { name: 'path', motion: 'assemble', view: 'front', ...look, draw: (pen) => extrude(pen, grid, depth) }
}

/** any decodable image as dots, background skipped; `relief` lifts bright pixels, `tint` maps brightness to the palette */
export async function image(url: string, { density = 130, relief = 0.25, tint = false, cut = 0.08, ...look }: Partial<Look> & { density?: number; relief?: number; tint?: boolean; cut?: number } = {}): Promise<Model> {
  const picture = new Image()
  picture.crossOrigin = 'anonymous'
  picture.src = url
  await picture.decode().catch(() => {
    throw new Error(`could not load ${url}`)
  })
  const natural = [picture.naturalWidth || 512, picture.naturalHeight || 512]
  const k = density / Math.max(...natural)
  const width = Math.max(1, Math.round(natural[0] * k))
  const height = Math.max(1, Math.round(natural[1] * k))
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  ctx.drawImage(picture, 0, 0, width, height)
  const data = ctx.getImageData(0, 0, width, height).data
  const opaque = data.every((v, i) => i % 4 !== 3 || v > 250)
  const lumAt = (i: number) => (0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]) / 255
  // on an opaque picture the corner colour is the background
  const ground = lumAt(0)
  const cells: [number, number, number][] = []
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4
      if (data[i + 3] < 100) continue
      const lum = lumAt(i)
      if (opaque && Math.abs(lum - ground) < cut) continue
      cells.push([x, y, opaque && ground > 0.5 ? 1 - lum : lum])
    }
  if (!cells.length) throw new Error(`${url} has nothing that stands out from its background, lower cut`)
  const unit = 2.4 / Math.max(width, height)
  return {
    name: url.split('/').pop()!.replace(/\.\w+$/, ''),
    motion: 'assemble',
    view: 'front',
    ...look,
    draw(pen) {
      for (const [x, y, lum] of cells)
        pen.dot([(x - width / 2) * unit, (height / 2 - y) * unit, lum * relief], { tone: 0.35 + lum * 0.65, size: unit * 0.4, hue: tint ? lum : -1 })
    },
  }
}

// ---- glTF binary ----

type Gltf = {
  scene?: number
  scenes?: { nodes: number[] }[]
  nodes?: { mesh?: number; children?: number[]; matrix?: number[]; translation?: Vec3; rotation?: number[]; scale?: Vec3 }[]
  meshes?: { primitives: { attributes: { POSITION?: number }; indices?: number; mode?: number; extensions?: object }[] }[]
  accessors: { bufferView?: number; byteOffset?: number; componentType: number; count: number; type: string; sparse?: object }[]
  bufferViews: { buffer?: number; byteOffset?: number; byteStride?: number; extensions?: object }[]
}

// column major 4x4
function matrixOf(node: NonNullable<Gltf['nodes']>[number]): number[] {
  if (node.matrix) return node.matrix
  const [x, y, z, w] = node.rotation ?? [0, 0, 0, 1]
  const [sx, sy, sz] = node.scale ?? [1, 1, 1]
  const [tx, ty, tz] = node.translation ?? [0, 0, 0]
  return [
    (1 - 2 * (y * y + z * z)) * sx, 2 * (x * y + z * w) * sx, 2 * (x * z - y * w) * sx, 0,
    2 * (x * y - z * w) * sy, (1 - 2 * (x * x + z * z)) * sy, 2 * (y * z + x * w) * sy, 0,
    2 * (x * z + y * w) * sz, 2 * (y * z - x * w) * sz, (1 - 2 * (x * x + y * y)) * sz, 0,
    tx, ty, tz, 1,
  ]
}
const times = (a: number[], b: number[]) => Array.from({ length: 16 }, (_, i) => [0, 1, 2, 3].reduce((s, k) => s + a[k * 4 + (i % 4)] * b[Math.floor(i / 4) * 4 + k], 0))

/** triangles of a .glb file as nine floats each, positions only. Compressed meshes (Draco, meshopt) are refused. */
export function glbTriangles(file: ArrayBuffer): Float32Array {
  const view = new DataView(file)
  if (file.byteLength < 20 || view.getUint32(0, true) !== 0x46546c67) throw new Error('not a binary glTF (.glb) file')
  const jsonLength = view.getUint32(12, true)
  const gltf: Gltf = JSON.parse(new TextDecoder().decode(new Uint8Array(file, 20, jsonLength)))
  const bin = 20 + jsonLength + 8
  if (!gltf.accessors || !gltf.bufferViews) throw new Error('the file holds no mesh data')
  const read = (index: number): number[] => {
    const a = gltf.accessors[index]
    if (a.bufferView === undefined || a.sparse) throw new Error('sparse or compressed accessors are not supported, export a plain .glb')
    const b = gltf.bufferViews[a.bufferView]
    if (b.extensions && 'EXT_meshopt_compression' in b.extensions) throw new Error('meshopt compressed meshes are not supported, export a plain .glb')
    if (b.buffer) throw new Error('the mesh data sits outside the file, export a self contained .glb')
    const parts = a.type === 'VEC3' ? 3 : 1
    const bytes = a.componentType === 5126 || a.componentType === 5125 ? 4 : a.componentType === 5123 ? 2 : a.componentType === 5121 ? 1 : 0
    if (!bytes || (parts === 3 && a.componentType !== 5126)) throw new Error('quantised positions are not supported, export float positions')
    const start = bin + (b.byteOffset ?? 0) + (a.byteOffset ?? 0)
    const stride = b.byteStride ?? bytes * parts
    // a hostile or truncated file must fail here, not spin over a made up count
    if (!(stride >= bytes * parts && start + (a.count - 1) * stride + bytes * parts <= file.byteLength)) throw new Error('the file is cut short or its mesh data is malformed')
    const out: number[] = []
    for (let i = 0; i < a.count; i++)
      for (let k = 0; k < parts; k++) {
        const at = start + i * stride + k * bytes
        out.push(a.componentType === 5126 ? view.getFloat32(at, true) : a.componentType === 5125 ? view.getUint32(at, true) : bytes === 2 ? view.getUint16(at, true) : view.getUint8(at))
      }
    return out
  }
  const triangles: number[] = []
  // a node has one parent, so a repeat means a loop or a file built to explode
  const seen = new Set<number>()
  const visit = (index: number, parent: number[]) => {
    const node = gltf.nodes?.[index]
    if (!node || seen.has(index)) throw new Error('the file has a broken node tree')
    seen.add(index)
    const m = times(parent, matrixOf(node))
    if (node.mesh !== undefined)
      for (const primitive of gltf.meshes![node.mesh].primitives) {
        if ((primitive.mode ?? 4) !== 4 || primitive.attributes.POSITION === undefined) continue
        if (primitive.extensions && 'KHR_draco_mesh_compression' in primitive.extensions) throw new Error('Draco compressed meshes are not supported, export a plain .glb')
        const p = read(primitive.attributes.POSITION)
        const order = primitive.indices === undefined ? p.map((_, i) => i).slice(0, p.length / 3) : read(primitive.indices)
        for (const i of order) {
          if (i * 3 + 2 >= p.length) throw new Error('a mesh index points past its positions')
          const [x, y, z] = [p[i * 3], p[i * 3 + 1], p[i * 3 + 2]]
          for (let r = 0; r < 3; r++) triangles.push(m[r] * x + m[4 + r] * y + m[8 + r] * z + m[12 + r])
        }
      }
    for (const child of node.children ?? []) visit(child, m)
  }
  const roots = gltf.scenes?.[gltf.scene ?? 0]?.nodes ?? (gltf.nodes ?? []).map((_, i) => i)
  const identity = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]
  for (const root of roots) visit(root, identity)
  if (!triangles.length) throw new Error('the file holds no triangle meshes')
  return new Float32Array(triangles)
}

/** `count` points spread evenly over triangles by area, lit by their face */
export function surfaceModel(triangles: Float32Array, { count = 14000, ...look }: Partial<Look> & { count?: number } = {}): Model {
  const total = triangles.length / 9
  const areas = new Float64Array(total)
  const normals: Vec3[] = []
  let sum = 0
  for (let t = 0; t < total; t++) {
    const at = t * 9
    const u = [0, 1, 2].map((k) => triangles[at + 3 + k] - triangles[at + k])
    const v = [0, 1, 2].map((k) => triangles[at + 6 + k] - triangles[at + k])
    const n: Vec3 = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]
    sum += Math.hypot(...n) / 2
    areas[t] = sum
    normals.push(n)
  }
  const low = [Infinity, Infinity, Infinity]
  const high = [-Infinity, -Infinity, -Infinity]
  for (let i = 0; i < triangles.length; i++) {
    low[i % 3] = Math.min(low[i % 3], triangles[i])
    high[i % 3] = Math.max(high[i % 3], triangles[i])
  }
  const k = 2 / Math.max(...[0, 1, 2].map((a) => high[a] - low[a]), 1e-9)
  const place = (v: number, axis: number) => (v - (low[axis] + high[axis]) / 2) * k
  return {
    name: 'mesh',
    motion: 'orbit',
    view: 'orbit',
    budget: count,
    ...look,
    draw(pen) {
      const random = seeded(31)
      let t = 0
      for (let i = 0; i < count; i++) {
        // stratified walk down the cumulative area
        const goal = ((i + random()) / count) * sum
        while (t < total - 1 && areas[t] < goal) t++
        const r = Math.sqrt(random())
        const s = random()
        const w = [1 - r, r * (1 - s), r * s]
        const p = [0, 1, 2].map((a) => place(w[0] * triangles[t * 9 + a] + w[1] * triangles[t * 9 + 3 + a] + w[2] * triangles[t * 9 + 6 + a], a)) as Vec3
        pen.lit(p, normals[t], { tone: 0.95, size: 0.011 })
      }
      // the mesh itself hides its far side, hidden surfaces are cheap on the GPU
      const corner = (v: number, c: number) => [0, 1, 2].map((a) => place(triangles[v * 9 + c * 3 + a], a) * 0.985) as Vec3
      if (total <= 120000) for (let v = 0; v < total; v++) pen.occlude(corner(v, 0), corner(v, 1), corner(v, 2))
    },
  }
}

/** a model sampled from a .glb file by url */
export async function glb(url: string, options: Parameters<typeof surfaceModel>[1] = {}): Promise<Model> {
  const response = await fetch(url)
  if (!response.ok) throw new Error(`could not load ${url}: ${response.status}`)
  return surfaceModel(glbTriangles(await response.arrayBuffer()), { name: url.split('/').pop()!.replace(/\.\w+$/, ''), ...options })
}
