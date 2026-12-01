// 24 worked models and 2 scenes, the style reference for new ones.
// Rules they keep: about 2 units tall, a clear silhouette, bright edges over dim faces, one accent hue, motion that loops.
import { TAU, add, seeded, type Pen, type Vec2, type Vec3 } from './brush'
import { morph, type Model } from './dots'

const wave = (p: number, turns = 1, offset = 0) => Math.sin(p * turns * TAU + offset)

const arc = (cx: number, cy: number, r: number, from: number, to: number, steps = 24): Vec2[] =>
  Array.from({ length: steps + 1 }, (_, i) => {
    const a = from + ((to - from) * i) / steps
    return [cx + Math.cos(a) * r, cy + Math.sin(a) * r]
  })

/** a rounded rectangle outline, counter clockwise */
const rounded = (w: number, h: number, r: number): Vec2[] => [
  ...arc(w / 2 - r, h / 2 - r, r, 0, Math.PI / 2, 8),
  ...arc(-w / 2 + r, h / 2 - r, r, Math.PI / 2, Math.PI, 8),
  ...arc(-w / 2 + r, -h / 2 + r, r, Math.PI, Math.PI * 1.5, 8),
  ...arc(w / 2 - r, -h / 2 + r, r, Math.PI * 1.5, TAU, 8),
]

const heartLine: Vec2[] = Array.from({ length: 64 }, (_, i) => {
  const t = -(i / 64) * TAU
  return [(16 * Math.sin(t) ** 3) / 16, (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t) + 2.5) / 16]
})

const glints = (pen: Pen, p: number, spots: [Vec3, number][]) => {
  spots.forEach(([at, r], i) => {
    const k = Math.max(0, wave(p, 2, i * 2.3)) ** 3
    if (k > 0.05) pen.sparkle(at, r * k, { hue: 0.9, tone: 0.6 + k * 0.4 })
  })
}

export const gem: Model = {
  name: 'gem',
  motion: 'twinkle',
  view: 'orbit',
  draw(pen) {
    const sides = 8
    const at = (i: number, r: number, y: number, turn = 0): Vec3 => {
      const a = ((i + turn) / sides) * TAU
      return [Math.cos(a) * r, y, Math.sin(a) * r]
    }
    const tip: Vec3 = [0, -1, 0]
    for (let i = 0; i < sides; i++) {
      const ink = { tone: 0.62 + (i % 2) * 0.22 }
      pen.facet(at(i + 1, 1, 0.12), at(i, 1, 0.12), tip, ink)
      pen.facet(at(i, 1, 0.12), at(i + 1, 1, 0.12), at(i, 0.64, 0.58, 0.5), ink)
      pen.facet(at(i + 1, 1, 0.12), at(i + 1, 0.64, 0.58, 0.5), at(i, 0.64, 0.58, 0.5), { tone: ink.tone + 0.12 })
      pen.facet(at(i + 1, 0.64, 0.58, 0.5), at(i, 0.64, 0.58, 0.5), [0, 0.6, 0], { tone: 0.95 })
    }
  },
  live: (pen, p) => glints(pen, p, [[[0.95, 0.75, 0.2], 0.26], [[-0.85, 0.35, 0.7], 0.18], [[-0.5, -0.7, 0.5], 0.13]]),
}

export const megaphone: Model = {
  name: 'megaphone',
  motion: 'breathe',
  view: 'front',
  draw(pen) {
    pen.at({ turn: [0, -0.5, 1.82], move: [-0.15, 0.12, 0] }, () => {
      pen.lathe([0, 0, 0], [[-0.8, 0.62, true], [-0.62, 0.52], [-0.1, 0.31], [0.4, 0.2, true], [0.74, 0.2, true], [0.8, 0.1, true]], { tone: 0.85, solid: false })
      pen.lathe([0, 0, 0], [[-0.86, 0.68, true], [-0.8, 0.62, true]], { tone: 1, hue: 0.85, solid: false })
    })
    pen.at({ move: [0.26, -0.14, 0], turn: [0, 0, -0.18] }, () => {
      pen.block([0, -0.52, 0], [0.2, 0.56, 0.2], { hue: 0.2 })
      pen.torus([-0.14, -0.14, 0], [0.16, 0, 0], [0, 0.16, 0], 0.028, { hue: 0.2 }, -2, 1.6)
    })
  },
  live(pen, p) {
    for (let i = 0; i < 3; i++) {
      const t = (p * 4 + i / 3) % 1
      pen.at({ turn: [0, -0.5, 0.25], move: [-0.15, 0.12, 0] }, () =>
        pen.ring([-0.9 - t * 0.55, 0, 0], [0, 0.36 + t * 0.5, 0], [-(0.36 + t * 0.5), 0, 0], { tone: (1 - t) * 0.95, hue: 0.75, size: 0.016 }, -0.75, 0.75),
      )
    }
  },
}

export const microphone: Model = {
  name: 'microphone',
  motion: 'scan',
  view: 'orbit',
  draw(pen) {
    pen.ellipsoid([0, 0.55, 0], [0.44, 0.48, 0.44], { tone: 0.78, gap: 0.045, size: 0.015 })
    for (const y of [0.3, 0.55, 0.8]) pen.flat([0, y, 0], 0.44 * Math.sqrt(1 - ((y - 0.55) / 0.48) ** 2) + 0.005, { tone: 0.55, hue: 0.7 })
    pen.lathe([0, 0, 0], [[-0.85, 0.15, true], [0.04, 0.24, true], [0.14, 0.34, true], [0.2, 0.3, true]], { tone: 0.9, hue: 0.3 })
    pen.lathe([0, 0, 0], [[-1, 0.09, true], [-0.85, 0.15, true]], { hue: 0.05 })
    pen.torus([0, 0.2, 0], [0.34, 0, 0], [0, 0, 0.34], 0.03, { hue: 0.95, tone: 1 })
    pen.block([0, 0.18, -0.02], [0.1, 0.16, 0.1], { hue: 0.9, tone: 1 })
  },
}

export const controller: Model = {
  name: 'controller',
  motion: 'hop',
  view: 'front',
  draw(pen) {
    pen.at({ turn: [-0.28, -0.3, 0] }, () => {
      const body: Vec2[] = [
        [-0.5, 0.5], [-0.82, 0.56], [-1.08, 0.38], [-1.24, -0.02], [-1.3, -0.5], [-1.16, -0.72], [-0.92, -0.66], [-0.62, -0.3], [-0.36, -0.2],
        [0.36, -0.2], [0.62, -0.3], [0.92, -0.66], [1.16, -0.72], [1.3, -0.5], [1.24, -0.02], [1.08, 0.38], [0.82, 0.56], [0.5, 0.5],
      ]
      pen.prism([0, 0, 0], body.reverse(), 0.34, { tone: 0.6, hue: 0.3, gap: 0.045 })
      // d pad, face buttons, two sticks and a light bar
      pen.prism([-0.72, 0.18, 0.2], [[-0.07, 0.22], [-0.07, 0.07], [-0.22, 0.07], [-0.22, -0.07], [-0.07, -0.07], [-0.07, -0.22], [0.07, -0.22], [0.07, -0.07], [0.22, -0.07], [0.22, 0.07], [0.07, 0.07], [0.07, 0.22]], 0.05, { tone: 1, hue: 0.85, gap: 0.03 })
      for (const [x, y, hue] of [[0.72, 0.34, 0.95], [0.88, 0.18, 0.75], [0.72, 0.02, 0.55], [0.56, 0.18, 0.05]]) pen.ellipsoid([x, y, 0.2], [0.07, 0.07, 0.05], { tone: 1, hue, gap: 0.022 })
      for (const x of [-0.3, 0.3]) {
        pen.ring([x, -0.02, 0.19], [0.18, 0, 0], [0, 0.18, 0], { tone: 0.7, hue: 0.6 })
        pen.ellipsoid([x, -0.02, 0.24], [0.11, 0.11, 0.08], { tone: 0.95, hue: 0.7, gap: 0.025 })
      }
      pen.line([-0.24, 0.4, 0.19], [0.24, 0.4, 0.19], { tone: 1, hue: 0.95, size: 0.018, gap: 0.018 })
    })
  },
}

export const coffee: Model = {
  name: 'coffee',
  motion: 'assemble',
  view: 'front',
  draw(pen) {
    pen.stage(0, () => {
      pen.lathe([0, -0.98, 0], [[0, 0.62, true], [0.06, 0.98, true], [0.1, 1.02, true]], { tone: 0.65, hue: 0.15, solid: false })
    })
    pen.stage(1, () => {
      pen.lathe([0, -0.86, 0], [[0, 0.42, true], [0.12, 0.55], [0.9, 0.66, true]], { tone: 0.85, hue: 0.55 })
      pen.torus([0.74, -0.34, 0], [0.28, 0, 0], [0, 0.28, 0], 0.065, { tone: 0.85, hue: 0.7 }, -1.85, 1.85)
    })
    pen.stage(2, () => {
      pen.flat([0, 0.0, 0], 0.58, { tone: 0.9, hue: 0.9 })
      for (const r of [0.4, 0.22]) pen.flat([0, 0.0, 0], r, { tone: 0.6, hue: 0.9 })
    })
  },
  live(pen, p) {
    // three ribbons of steam climbing and thinning out
    for (let s = 0; s < 3; s++)
      for (let i = 0; i < 70; i++) {
        const t = (i / 70 + p * 3 + s * 0.31) % 1
        const sway = Math.sin(t * 7 - p * 4 * TAU + s * 2) * 0.13 * (0.3 + t)
        pen.dot([(s - 1) * 0.26 + sway, 0.14 + t * 0.95, Math.cos(t * 5 + s) * 0.08], { tone: Math.sin(t * Math.PI) * 0.9, hue: 0.2 + t * 0.7, size: 0.008 + Math.sin(t * Math.PI) * 0.016 })
      }
  },
}

export const rocket: Model = {
  name: 'rocket',
  motion: 'assemble',
  view: 'orbit',
  draw(pen) {
    pen.lathe([0, 0, 0], [[-0.55, 0.26, true], [-0.35, 0.38], [0.15, 0.42, true], [0.55, 0.34, true], [0.85, 0.2], [1.12, 0.01]], { tone: 0.85 })
    pen.lathe([0, 0, 0], [[-0.7, 0.2, true], [-0.55, 0.26, true]], { hue: 0.1 })
    for (let i = 0; i < 3; i++)
      pen.at({ turn: [0, (i / 3) * TAU + 0.5, 0] }, () => {
        pen.prism([0, 0, 0], [[0.34, -0.08], [0.72, -0.62], [0.74, -0.95], [0.28, -0.62]], 0.07, { hue: 0.8, tone: 0.9 })
      })
    for (const a of [-0.1, 1.5]) {
      pen.at({ turn: [0, a, 0] }, () => {
        pen.torus([0, 0.28, 0.415], [0.15, 0, 0], [0, 0.15, 0], 0.026, { hue: 0.95, tone: 1 })
        pen.ring([0, 0.28, 0.43], [0.07, 0, 0], [0, 0.07, 0], { hue: 0.95, tone: 0.7 })
      })
    }
  },
  live(pen, p) {
    const random = seeded(5)
    for (let i = 0; i < 520; i++) {
      const t = (random() + p * 9) % 1
      const a = random() * TAU
      const r = (0.17 * (1 - t) + 0.05 + t * t * 0.16) * Math.sqrt(random())
      pen.dot([Math.cos(a) * r, -0.72 - t * 0.72, Math.sin(a) * r], { tone: (1 - t) ** 0.7, hue: 0.92 - t * 0.5, size: 0.02 * (1 - t) + 0.006 })
    }
  },
}

export const globe: Model = {
  name: 'globe',
  motion: 'orbit',
  view: 'orbit',
  draw(pen) {
    // land as soft blobs on the sphere, [longitude, latitude, spread]
    const land: [number, number, number][] = [
      [-1.75, 0.8, 0.42], [-1.55, 0.5, 0.3], [-1.05, -0.2, 0.34], [-1.0, -0.62, 0.22], [0.25, 0.1, 0.46], [0.45, -0.35, 0.3], [0.15, 0.86, 0.3],
      [0.95, 0.75, 0.5], [1.6, 0.7, 0.45], [1.3, 0.35, 0.26], [2.3, -0.45, 0.3], [-0.7, 1.25, 0.28], [2.0, 0.05, 0.16],
    ]
    const count = 7000
    for (let i = 0; i < count; i++) {
      const y = 1 - (2 * (i + 0.5)) / count
      const flat = Math.sqrt(1 - y * y)
      const a = i * 2.39996323
      const d: Vec3 = [Math.cos(a) * flat, y, Math.sin(a) * flat]
      const warp = Math.sin(d[0] * 9 + d[1] * 7) * 0.07 + Math.sin(d[2] * 13 - d[1] * 11) * 0.05
      const on = land.some(([lon, lat, r]) => {
        const c: Vec3 = [Math.cos(lat) * Math.cos(lon), Math.sin(lat), Math.cos(lat) * Math.sin(lon)]
        return Math.acos(Math.min(1, d[0] * c[0] + d[1] * c[1] + d[2] * c[2])) + warp < r
      })
      if (on) pen.lit(d, d, { tone: 1, size: 0.015 })
      else if (i % 3 === 0) pen.lit(d, d, { tone: 0.38, hue: 0.12, size: 0.008 })
    }
    // an inner shell hides the far side
    pen.ellipsoid([0, 0, 0], [0.985, 0.985, 0.985], { tone: 0, size: 0, gap: 0.5 })
    pen.ring([0, 0, 0], [1.24, 0.4, 0], [0, 0.05, 1.24], { tone: 0.6, hue: 0.95 })
  },
  live(pen, p) {
    const a = -p * 2 * TAU
    pen.ellipsoid([Math.cos(a) * 1.24, Math.cos(a) * 0.4 + Math.sin(a) * 0.05, Math.sin(a) * 1.24], [0.065, 0.065, 0.065], { tone: 1, hue: 0.95, gap: 0.022 })
  },
}

export const coins: Model = {
  name: 'coins',
  motion: 'assemble',
  view: 'iso',
  draw(pen) {
    const stack = (x: number, z: number, count: number, hue: number) => {
      for (let i = 0; i < count; i++)
        pen.stage(i % 5, () => {
          const dx = Math.sin(i * 2.1 + x) * 0.035
          const y = i * 0.17
          pen.lathe([x + dx, y, z], [[0, 0.42, true], [0.125, 0.42, true]], { hue, tone: 0.75, gap: 0.032 })
          if (i === count - 1) {
            for (const r of [0.14, 0.28, 0.34]) pen.flat([x + dx, y + 0.128, z], r, { tone: r === 0.34 ? 0.5 : 0.85, hue: 0.95 })
            pen.line([x + dx, y + 0.128, z - 0.09], [x + dx, y + 0.128, z + 0.09], { tone: 1, hue: 0.95, gap: 0.02 })
          }
        })
    }
    stack(-0.62, 0.15, 5, 0.25)
    stack(0.18, -0.55, 9, 0.55)
    stack(0.55, 0.5, 3, 0.8)
  },
  live(pen, p) {
    const y = 1.05 + wave(p, 2) * 0.12
    pen.at({ move: [-0.62, y, 0.15], turn: [Math.PI / 2, p * 2 * TAU, 0] }, () => {
      pen.lathe([0, 0, 0], [[-0.05, 0.36, true], [0.05, 0.36, true]], { hue: 0.9, tone: 0.95 })
      for (const side of [-0.053, 0.053]) for (const r of [0.1, 0.24]) pen.flat([0, side, 0], r, { hue: 0.95, tone: 1 })
    })
  },
}

export const phone: Model = {
  name: 'phone',
  motion: 'scan',
  view: 'front',
  draw(pen) {
    pen.at({ turn: [0, -0.28, 0.05] }, () => {
      pen.prism([0, 0, 0], rounded(1.06, 2.1, 0.19), 0.13, { tone: 0.75, fill: false, hue: 0.15 })
      pen.loop(rounded(0.94, 1.98, 0.14).map(([x, y]): Vec3 => [x, y, 0.07]), { tone: 0.45 })
      pen.prism([0, 0.86, 0.075], rounded(0.3, 0.085, 0.04), 0.01, { tone: 1, gap: 0.022, solid: false, hue: 0.9 })
      // balance card, bars and three rows
      pen.prism([0, 0.4, 0.09], rounded(0.8, 0.52, 0.08), 0.01, { tone: 0.55, gap: 0.04, hue: 0.45, solid: false })
      ;[0.12, 0.2, 0.16, 0.3, 0.25, 0.38].forEach((h, i) => pen.quad([-0.3 + i * 0.11, 0.22, 0.11], [0.05, 0, 0], [0, h, 0], { tone: 1, hue: 0.95, gap: 0.022 }))
      for (let i = 0; i < 3; i++) {
        const y = -0.08 - i * 0.28
        pen.ellipsoid([-0.31, y, 0.09], [0.08, 0.08, 0.02], { tone: 0.95, hue: 0.8, gap: 0.022 })
        pen.quad([-0.16, y + 0.01, 0.08], [0.46, 0, 0], [0, 0.045, 0], { tone: 0.85, gap: 0.023 })
        pen.quad([-0.16, y - 0.07, 0.08], [0.28, 0, 0], [0, 0.03, 0], { tone: 0.45, gap: 0.023 })
      }
      pen.line([-0.2, -0.9, 0.085], [0.2, -0.9, 0.085], { tone: 1, gap: 0.018 })
      pen.occlude([-0.5, -1.0, 0.04], [0.5, -1.0, 0.04], [0.5, 1.0, 0.04])
      pen.occlude([-0.5, -1.0, 0.04], [0.5, 1.0, 0.04], [-0.5, 1.0, 0.04])
    })
  },
}

export const laptop: Model = {
  name: 'laptop',
  motion: 'assemble',
  view: 'iso',
  draw(pen) {
    pen.at({ turn: [0, Math.PI / 4 - 0.5, 0] }, () => {
      pen.stage(0, () => {
        pen.block([0, 0, 0.35], [2.1, 0.09, 1.35], { tone: 0.85 })
        for (let row = 0; row < 4; row++)
          for (let col = 0; col < 12; col++)
            pen.quad([-0.9 + col * 0.152, 0.094, -0.15 + row * 0.17], [0.09, 0, 0], [0, 0, 0.09], { tone: 0.55, gap: 0.035, hue: 0.2 })
        pen.loop([[-0.34, 0.095, 0.58], [0.34, 0.095, 0.58], [0.34, 0.095, 0.95], [-0.34, 0.095, 0.95]], { tone: 0.8 })
      })
      pen.stage(1, () =>
        pen.at({ move: [0, 0.1, -0.34], turn: [-0.2, 0, 0] }, () => {
          pen.block([0, 0, -0.035], [2.1, 1.36, 0.06], { tone: 0.8, fill: false })
          // lines of code on the screen
          const lines: [number, number, number][] = [[0, 0.5, 0.95], [1, 0.7, 0.2], [1, 0.45, 0.55], [2, 0.8, 0.8], [2, 0.35, 0.2], [1, 0.6, 0.55], [0, 0.3, 0.95], [0, 0.62, 0.2]]
          lines.forEach(([indent, width, hue], i) => pen.quad([-0.86 + indent * 0.2, 1.14 - i * 0.135, 0.03], [width * 1.5, 0, 0], [0, 0.036, 0], { tone: 0.95, hue, gap: 0.027 }))
        }),
      )
    })
  },
}

export const chart: Model = {
  name: 'chart',
  motion: 'assemble',
  view: 'iso',
  draw(pen) {
    pen.block([0, -0.09, 0], [2.3, 0.08, 0.9], { tone: 0.55, hue: 0.05 })
    const heights = [0.5, 0.82, 0.66, 1.18, 1.62]
    heights.forEach((h, i) => pen.stage(i, () => pen.block([-0.86 + i * 0.43, 0, 0], [0.27, h, 0.36], { tone: 0.85, hue: i / 4 })))
    pen.stage(4, () => {
      const trend = heights.map((h, i): Vec3 => [-0.86 + i * 0.43, h + 0.3 + i * 0.04, 0])
      pen.path(trend, { tone: 1, hue: 0.95, size: 0.017, gap: 0.022 })
      for (const q of trend) pen.ellipsoid(q, [0.055, 0.055, 0.055], { tone: 1, hue: 0.95, gap: 0.02 })
    })
  },
}

export const padlock: Model = {
  name: 'padlock',
  motion: 'repel',
  view: 'front',
  draw(pen) {
    pen.at({ turn: [0, -0.35, 0] }, () => {
      pen.prism([0, -0.35, 0], rounded(1.44, 1.14, 0.2), 0.46, { tone: 0.78, hue: 0.4 })
      pen.torus([0, 0.34, 0], [0.45, 0, 0], [0, 0.55, 0], 0.11, { tone: 0.95, hue: 0.85 }, 0, Math.PI)
      for (const x of [-0.45, 0.45]) pen.tube([x, 0.18, 0], [x, 0.36, 0], 0.11, 0.11, { tone: 0.95, hue: 0.85 })
      pen.ring([0, -0.26, 0.245], [0.14, 0, 0], [0, 0.14, 0], { tone: 1, hue: 0.95, size: 0.016, gap: 0.02 })
      pen.prism([0, -0.44, 0.245], [[-0.05, 0.1], [-0.1, -0.2], [0.1, -0.2], [0.05, 0.1]], 0.01, { tone: 1, hue: 0.95, gap: 0.022, solid: false })
    })
  },
}

export const key: Model = {
  name: 'key',
  motion: 'twinkle',
  view: 'front',
  draw(pen) {
    pen.at({ turn: [0.15, -0.35, 0.72] }, () => {
      pen.torus([-0.75, 0, 0], [0.45, 0, 0], [0, 0.45, 0], 0.13, { tone: 0.9, hue: 0.8 })
      pen.torus([-0.75, 0, 0], [0.18, 0, 0], [0, 0.18, 0], 0.035, { tone: 0.8, hue: 0.95 })
      pen.tube([-0.3, 0, 0], [1.15, 0, 0], 0.11, 0.11, { tone: 0.85, hue: 0.45 })
      for (const x of [-0.2, -0.08]) pen.torus([x, 0, 0], [0, 0.15, 0], [0, 0, 0.15], 0.025, { hue: 0.95 })
      pen.prism([0, 0, 0], [[0.58, -0.06], [0.58, -0.52], [0.74, -0.52], [0.74, -0.34], [0.86, -0.34], [0.86, -0.46], [1.06, -0.46], [1.06, -0.06]], 0.09, { tone: 0.85, hue: 0.2 })
    })
  },
  live: (pen, p) => glints(pen, p, [[[-0.95, -0.15, 0.4], 0.22], [[0.85, 0.7, 0.3], 0.16]]),
}

export const trophy: Model = {
  name: 'trophy',
  motion: 'twinkle',
  view: 'orbit',
  draw(pen) {
    pen.lathe([0, 0, 0], [[-0.1, 0.1, true], [0.04, 0.34], [0.34, 0.52], [0.72, 0.58], [0.98, 0.66, true]], { tone: 0.88, hue: 0.7 })
    pen.flat([0, 0.985, 0], 0.6, { tone: 0.7, hue: 0.9 })
    pen.lathe([0, 0, 0], [[-0.56, 0.17, true], [-0.42, 0.08], [-0.1, 0.1, true]], { hue: 0.45 })
    pen.block([0, -0.98, 0], [0.82, 0.28, 0.82], { tone: 0.85, hue: 0.05 })
    pen.block([0, -0.7, 0], [0.54, 0.14, 0.54], { tone: 0.85, hue: 0.15 })
    for (const side of [-1, 1]) pen.torus([side * 0.55, 0.56, 0], [side * 0.3, 0, 0], [0, 0.3, 0], 0.05, { tone: 0.85, hue: 0.85 }, -Math.PI * 0.62, Math.PI * 0.55)
  },
  live: (pen, p) => glints(pen, p, [[[0.72, 1.15, 0.3], 0.27], [[-0.75, 0.9, 0.4], 0.18], [[0.35, 0.35, 0.62], 0.14]]),
}

export const heart: Model = {
  name: 'heart',
  motion: 'breathe',
  view: 'front',
  draw(pen) {
    // stacked outlines pinched toward the faces give a pillowed heart
    for (let i = -9; i <= 9; i++) {
      const t = i / 9
      const k = Math.sqrt(1 - t * t * 0.88)
      pen.loop(heartLine.map(([x, y]): Vec3 => [x * k, y * k + 0.04 * (1 - k), t * 0.34]), { tone: i === 0 ? 1 : 0.5 + (t + 1) * 0.2, gap: 0.036, size: i === 0 ? 0.017 : 0.0118 })
    }
    for (const k of [0.34, 0.2]) pen.loop(heartLine.map(([x, y]): Vec3 => [x * k, y * k + 0.04, 0.36]), { tone: 0.75, hue: 0.9, gap: 0.03 })
    pen.prism([0, 0, 0], heartLine.map(([x, y]): Vec2 => [x * 0.62, y * 0.62]), 0.34, { fill: false, tone: 0, size: 0, gap: 1 })
  },
  live(pen, p) {
    const t = (p * 4) % 1
    pen.loop(heartLine.map(([x, y]): Vec3 => [x * (1.06 + t * 0.3), y * (1.06 + t * 0.3), 0]), { tone: (1 - t) * 0.7, hue: 0.85, gap: 0.07, size: 0.01 })
  },
}

export const chat: Model = {
  name: 'chat',
  motion: 'repel',
  view: 'front',
  draw(pen) {
    pen.at({ turn: [0, -0.22, 0] }, () => {
      const bubble: Vec2[] = [
        ...arc(0.72, 0.38, 0.34, 0, Math.PI / 2, 10),
        ...arc(-0.72, 0.38, 0.34, Math.PI / 2, Math.PI, 10),
        ...arc(-0.72, -0.18, 0.34, Math.PI, Math.PI * 1.5, 10),
        [-0.62, -0.52], [-0.74, -0.96], [-0.18, -0.52],
        ...arc(0.72, -0.18, 0.34, Math.PI * 1.5, TAU, 10),
      ]
      pen.prism([0, 0.1, 0], bubble, 0.3, { tone: 0.62, hue: 0.3, gap: 0.045 })
    })
  },
  live(pen, p) {
    pen.at({ turn: [0, -0.22, 0] }, () => {
      for (let i = 0; i < 3; i++) {
        const up = Math.max(0, wave(p, 5, -i * 0.9))
        pen.ellipsoid([-0.5 + i * 0.5, 0.18 + up * 0.16, 0.26], [0.13, 0.13, 0.08], { tone: 0.7 + up * 0.3, hue: 0.95, gap: 0.026 })
      }
    })
  },
}

export const bell: Model = {
  name: 'bell',
  motion: 'repel',
  view: 'front',
  live(pen, p) {
    const swing = wave(p, 4) * 0.2
    pen.at({ move: [0, 0.95, 0], turn: [0.18, -0.3, swing] }, () => {
      pen.torus([0, 0.02, 0], [0.13, 0, 0], [0, 0.13, 0], 0.04, { hue: 0.9 })
      pen.lathe([0, -0.95, 0], [[-0.5, 0.86, true], [-0.34, 0.68, true], [0.05, 0.55], [0.4, 0.46], [0.66, 0.3], [0.8, 0.1, true]], { tone: 0.88, hue: 0.65 })
      pen.ellipsoid([Math.sin(wave(p, 4, -0.9) * 0.4) * 0.5, -1.55, 0], [0.19, 0.19, 0.19], { tone: 1, hue: 0.95 })
    })
    const ping = Math.abs(wave(p, 4))
    for (const side of [-1, 1])
      for (const [r, tone] of [[1.15, 0.8], [1.34, 0.5]])
        pen.ring([0, 0.15, 0], [side * r, 0, 0], [0, r, 0], { tone: tone * ping, hue: 0.2 }, -0.32, 0.32)
  },
}

export const camera: Model = {
  name: 'camera',
  motion: 'scan',
  view: 'iso',
  draw(pen) {
    pen.at({ turn: [0, 0.35, 0] }, () => {
      pen.block([0, -0.6, 0], [2.0, 1.15, 0.66], { tone: 0.78, hue: 0.25 })
      pen.frustum([-0.12, 0.55, 0], [0.84, 0.5], [0.56, 0.4], 0.27, { tone: 0.85, hue: 0.45 })
      pen.lathe([0.66, 0.55, 0], [[0, 0.15, true], [0.12, 0.15, true]], { hue: 0.95, tone: 1 })
      pen.block([-0.72, 0.55, 0], [0.26, 0.09, 0.22], { hue: 0.7 })
      pen.quad([0.62, 0.22, 0.336], [0.24, 0, 0], [0, 0.17, 0], { hue: 0.95, tone: 1, gap: 0.033 })
      pen.at({ move: [-0.08, -0.06, 0.33], turn: [Math.PI / 2, 0, 0] }, () => {
        pen.lathe([0, 0, 0], [[0, 0.52, true], [0.16, 0.5, true], [0.3, 0.4, true]], { tone: 0.9, hue: 0.65 })
        for (const [r, y, tone] of [[0.3, 0.32, 1], [0.2, 0.34, 0.6], [0.1, 0.36, 0.9]]) pen.flat([0, y, 0], r, { tone, hue: 0.9, gap: 0.022 })
        pen.ring([0, 0.37, 0], [0.24, 0, 0], [0, 0, 0.24], { tone: 1, hue: 1, size: 0.018, gap: 0.02 }, 3.6, 4.5)
      })
    })
  },
}

export const cloud: Model = {
  name: 'cloud',
  motion: 'breathe',
  view: 'front',
  draw(pen) {
    const puffs: [number, number, number, number][] = [[-0.72, 0.02, 0, 0.45], [-0.18, 0.3, 0, 0.62], [0.52, 0.18, 0.05, 0.5], [0.92, -0.08, 0, 0.34], [0.12, -0.08, 0.22, 0.48], [-0.4, -0.12, -0.2, 0.4]]
    const inside = (q: Vec3, skip: number) => puffs.some(([x, y, z, r], i) => i !== skip && Math.hypot(q[0] - x, q[1] - y, q[2] - z) < r * 0.97)
    puffs.forEach(([x, y, z, r], j) => {
      // only the outer skin of the union
      const count = Math.round(r * r * 5200)
      for (let i = 0; i < count; i++) {
        const lift = 1 - (2 * (i + 0.5)) / count
        const flat = Math.sqrt(1 - lift * lift)
        const a = i * 2.39996323
        const d: Vec3 = [Math.cos(a) * flat, lift, Math.sin(a) * flat]
        const q: Vec3 = add([x, y, z], [d[0] * r, d[1] * r, d[2] * r])
        if (q[1] > -0.36 && !inside(q, j)) pen.lit(q, d, { tone: 0.9 })
      }
    })
  },
  live(pen, p) {
    const random = seeded(9)
    for (let i = 0; i < 26; i++) {
      const x = -0.95 + (i / 25) * 1.9 + (random() - 0.5) * 0.1
      const z = (random() - 0.5) * 0.5
      const t = (random() + p * 5) % 1
      const y = -0.46 - t * 0.74
      pen.line([x - t * 0.14, y, z], [x - t * 0.14 - 0.025, y - 0.13, z], { tone: Math.sin(t * Math.PI), hue: 0.15, gap: 0.028 })
    }
  },
}

export const bulb: Model = {
  name: 'bulb',
  motion: 'disperse',
  view: 'orbit',
  draw(pen) {
    pen.lathe([0, 0, 0], [[-0.42, 0.28, true], [-0.22, 0.34], [0.02, 0.52], [0.26, 0.65], [0.52, 0.67], [0.78, 0.54], [0.96, 0.3], [1.02, 0.02]], { tone: 0.6, solid: false, gap: 0.058, hue: 0.6 })
    for (let i = 0; i < 4; i++) pen.lathe([0, -0.54 - i * 0.12, 0], [[0, 0.24, true], [0.07, 0.29, true]], { tone: 0.85, hue: 0.15 })
    pen.lathe([0, -1.02, 0], [[0, 0.08, true], [0.12, 0.2, true]], { hue: 0.05 })
    for (const side of [-1, 1]) pen.line([side * 0.12, -0.42, 0], [side * 0.2, 0.28, 0], { tone: 0.75, hue: 0.8 })
    const coil = Array.from({ length: 120 }, (_, i): Vec3 => {
      const t = i / 119
      return [-0.2 + t * 0.4 + Math.sin(t * TAU * 6) * 0.035, 0.32 + Math.cos(t * TAU * 6) * 0.07, Math.sin(t * TAU * 6) * 0.05]
    })
    pen.path(coil, { tone: 1, hue: 0.95, size: 0.018, gap: 0.018 })
  },
  live(pen, p) {
    const glow = 0.55 + wave(p, 3) * 0.45
    for (let i = 0; i < 9; i++) {
      const a = -0.5 + (i / 8) * (Math.PI + 1)
      const from = 0.86 + glow * 0.04
      pen.line([Math.cos(a) * from, 0.38 + Math.sin(a) * from, 0], [Math.cos(a) * (from + 0.13 + glow * 0.18), 0.38 + Math.sin(a) * (from + 0.13 + glow * 0.18), 0], { tone: 0.5 + glow * 0.5, hue: 0.9 })
    }
  },
}

export const wallet: Model = {
  name: 'wallet',
  motion: 'assemble',
  view: 'front',
  draw(pen) {
    pen.at({ turn: [0.08, -0.38, 0] }, () => {
      pen.stage(0, () => pen.prism([0, -0.18, 0], rounded(2.0, 1.28, 0.22), 0.4, { tone: 0.7, hue: 0.25 }))
      pen.stage(1, () => {
        pen.prism([0.62, -0.18, 0.26], rounded(0.86, 0.5, 0.2), 0.1, { tone: 0.9, hue: 0.7, gap: 0.034 })
        pen.ellipsoid([0.42, -0.18, 0.33], [0.1, 0.1, 0.05], { tone: 1, hue: 0.95, gap: 0.022 })
        pen.loop(rounded(1.82, 1.1, 0.16).map(([x, y]): Vec3 => [x, y - 0.18, 0.215]), { tone: 0.55, gap: 0.05 })
      })
    })
  },
  live(pen, p) {
    pen.at({ turn: [0.08, -0.38, 0] }, () => {
      const lift = Math.max(0, wave(p, 2)) * 0.1
      pen.at({ move: [-0.2, 0.54 + lift, -0.08], turn: [0, 0, 0.12] }, () => pen.prism([0, 0, 0], rounded(1.35, 0.5, 0.08), 0.035, { tone: 0.8, hue: 0.9 }))
      pen.at({ move: [0.1, 0.46 + lift * 0.5, 0.06], turn: [0, 0, -0.06] }, () => pen.prism([0, 0, 0], rounded(1.35, 0.46, 0.08), 0.035, { tone: 0.75, hue: 0.55 }))
    })
  },
}

export const card: Model = {
  name: 'card',
  motion: 'repel',
  view: 'front',
  live(pen, p) {
    pen.at({ turn: [wave(p, 1, 1.6) * 0.16, wave(p) * 0.42, 0.16] }, () => {
      pen.prism([0, 0, 0], rounded(2.2, 1.4, 0.15), 0.07, { tone: 0.42, gap: 0.045 })
      pen.prism([-0.66, 0.1, 0.06], rounded(0.38, 0.3, 0.07), 0.01, { tone: 1, hue: 0.9, gap: 0.028, solid: false })
      for (const y of [0.04, 0.16]) pen.line([-0.85, y, 0.08], [-0.47, y, 0.08], { tone: 0.35, gap: 0.02 })
      for (const r of [0.13, 0.22, 0.31]) pen.ring([-0.34, 0.1, 0.06], [r, 0, 0], [0, r, 0], { tone: 0.85, hue: 0.8, gap: 0.022 }, -0.7, 0.7)
      for (let group = 0; group < 4; group++)
        for (let i = 0; i < 4; i++) pen.ellipsoid([-0.86 + group * 0.46 + i * 0.09, -0.24, 0.06], [0.027, 0.027, 0.012], { tone: 1, hue: 0.95, gap: 0.016, solid: false })
      pen.quad([-0.89, -0.52, 0.05], [0.62, 0, 0], [0, 0.07, 0], { tone: 0.75, gap: 0.027 })
      for (const x of [0.56, 0.76]) pen.ring([x, 0.42, 0.06], [0.15, 0, 0], [0, 0.15, 0], { tone: 1, hue: x > 0.6 ? 0.95 : 0.7, size: 0.016, gap: 0.02 })
    })
  },
}

export const planet: Model = {
  name: 'planet',
  motion: 'orbit',
  view: 'orbit',
  draw(pen) {
    pen.at({ turn: [0.38, 0, -0.32] }, () => {
      for (let band = 0; band < 12; band++) {
        const from = -1 + band / 6
        pen.ellipsoid([0, 0, 0], [0.72, 0.72, 0.72], { tone: band % 2 ? 0.9 : 0.5, hue: 0.15 + (band / 11) * 0.7, solid: false, gap: 0.036 }, from, from + 1 / 6)
      }
      pen.ellipsoid([0, 0, 0], [0.71, 0.71, 0.71], { tone: 0, size: 0, gap: 0.5 })
      const random = seeded(3)
      for (let i = 0; i < 2600; i++) {
        const a = random() * TAU
        const t = random()
        const r = t < 0.62 ? 0.98 + t * 0.4 : 1.3 + (t - 0.62) * 0.62
        pen.dot([Math.cos(a) * r, (random() - 0.5) * 0.015, Math.sin(a) * r], { tone: t < 0.62 ? 0.85 : 0.55, hue: 0.95 - t * 0.6, size: 0.006 + random() * 0.01 })
      }
    })
  },
}

export const headphones: Model = {
  name: 'headphones',
  motion: 'breathe',
  view: 'orbit',
  draw(pen) {
    pen.torus([0, 0, 0], [0.86, 0, 0], [0, 0.94, 0], 0.085, { tone: 0.88, hue: 0.65 }, 0, Math.PI)
    pen.torus([0, 0.07, 0], [0.72, 0, 0], [0, 0.78, 0], 0.045, { tone: 0.6, hue: 0.3 }, 0.55, Math.PI - 0.55)
    for (const side of [-1, 1]) {
      pen.tube([side * 0.86, 0.02, 0], [side * 0.86, -0.28, 0], 0.075, 0.075, { hue: 0.45 })
      pen.at({ move: [side * 0.82, -0.5, 0], turn: [0, 0, (side * Math.PI) / 2] }, () => {
        pen.lathe([0, 0, 0], [[-0.2, 0.3, true], [-0.12, 0.43, true], [0.08, 0.43, true]], { tone: 0.85, hue: 0.2 })
        pen.torus([0, 0.16, 0], [0.31, 0, 0], [0, 0, 0.31], 0.11, { tone: 0.7, hue: 0.85 })
        for (const r of [0.2, 0.1]) pen.flat([0, -0.21, 0], r, { tone: 1, hue: 0.95, gap: 0.022 })
      })
    }
  },
  live(pen, p) {
    for (let i = 0; i < 17; i++) {
      const h = 0.06 + Math.abs(wave(p, 3 + (i % 4), i * 1.7)) * 0.46 * (1 - Math.abs(i - 8) / 12)
      pen.line([-0.4 + i * 0.05, -0.5 - h / 2, 0], [-0.4 + i * 0.05, -0.5 + h / 2, 0], { tone: 0.95, hue: 0.3 + (i / 16) * 0.65, gap: 0.028 })
    }
  },
}

// ---- scenes ----

export const desk: Model = {
  name: 'desk',
  motion: 'assemble',
  view: 'iso',
  loop: 8,
  budget: 60000,
  draw(pen) {
    pen.stage(0, () => {
      for (let i = 0; i <= 10; i++) {
        pen.line([-1.4 + i * 0.28, 0, -0.75], [-1.4 + i * 0.28, 0, 0.75], { tone: 0.22, hue: 0.05, gap: 0.06, size: 0.009 })
        pen.line([-1.4, 0, -0.75 + i * 0.15], [1.4, 0, -0.75 + i * 0.15], { tone: 0.22, hue: 0.05, gap: 0.06, size: 0.009 })
      }
    })
    pen.stage(1, () => {
      pen.block([0, 0.74, -0.05], [2.5, 0.07, 1.15], { tone: 0.85, hue: 0.25 })
      for (const x of [-1.15, 1.15]) for (const z of [-0.52, 0.42]) pen.block([x, 0, z], [0.07, 0.74, 0.07], { tone: 0.65, hue: 0.15 })
    })
    pen.stage(2, () => {
      // monitor with code on it, keyboard and mouse
      pen.block([-0.1, 0.81, -0.35], [0.42, 0.03, 0.26], { hue: 0.5 })
      pen.block([-0.1, 0.84, -0.38], [0.09, 0.2, 0.05], { hue: 0.5 })
      pen.block([-0.1, 1.02, -0.38], [1.24, 0.74, 0.05], { tone: 0.95, hue: 0.7, fill: false })
      const lines: [number, number, number][] = [[0, 0.52, 0.95], [1, 0.74, 0.3], [2, 0.44, 0.6], [2, 0.8, 0.85], [1, 0.36, 0.3], [0, 0.6, 0.95]]
      lines.forEach(([indent, w, hue], i) => pen.line([-0.62 + indent * 0.12, 1.64 - i * 0.1, -0.34], [-0.62 + indent * 0.12 + w, 1.64 - i * 0.1, -0.34], { tone: 1, hue, gap: 0.024 }))
      pen.block([-0.14, 0.81, 0.2], [0.86, 0.04, 0.3], { tone: 0.8, hue: 0.45, fill: false })
      for (let row = 0; row < 3; row++) for (let col = 0; col < 12; col++) pen.dot([-0.51 + col * 0.067, 0.86, 0.11 + row * 0.085], { tone: 0.9, hue: 0.45, size: 0.017 })
      pen.ellipsoid([0.5, 0.82, 0.24], [0.08, 0.05, 0.12], { tone: 0.9, hue: 0.5 }, 0, 1)
    })
    pen.stage(3, () => {
      // mug, plant, lamp and a stack of books
      pen.lathe([0.86, 0.81, 0.18], [[0, 0.09, true], [0.19, 0.11, true]], { hue: 0.9 })
      pen.torus([0.99, 0.91, 0.18], [0.06, 0, 0], [0, 0.06, 0], 0.018, { hue: 0.9 }, -1.7, 1.7)
      pen.lathe([-0.98, 0.81, 0.12], [[0, 0.11, true], [0.2, 0.15, true]], { hue: 0.4 })
      pen.cluster([-0.98, 1.27, 0.12], [0.25, 0.3, 0.25], 640, { tone: 0.9, hue: 0.62 })
      pen.lathe([-1.0, 0.81, -0.38], [[0, 0.16, true], [0.04, 0.14, true]], { hue: 0.2 })
      pen.tube([-1.0, 0.84, -0.38], [-1.14, 1.45, -0.4], 0.018, 0.018, { hue: 0.2 })
      pen.tube([-1.14, 1.45, -0.4], [-0.94, 1.78, -0.32], 0.018, 0.018, { hue: 0.2 })
      pen.at({ move: [-0.86, 1.72, -0.28], turn: [0.1, 0, 0.55] }, () => pen.lathe([0, 0, 0], [[-0.1, 0.19, true], [0.04, 0.12], [0.12, 0.05, true]], { hue: 0.95, tone: 1 }))
      ;[0.55, 0.15, 0.75].forEach((hue, i) => pen.block([0.94 + (i % 2) * 0.03, 0.81 + i * 0.07, -0.3], [0.4 - i * 0.04, 0.06, 0.26], { hue }))
    })
  },
  live(pen, p) {
    pen.stage(4, () => {
      for (let i = 0; i < 34; i++) {
        const t = (i / 34 + p * 4) % 1
        pen.dot([0.86 + Math.sin(t * 6 - p * 5 * TAU) * 0.05, 1.04 + t * 0.42, 0.18], { tone: Math.sin(t * Math.PI), hue: 0.15, size: 0.012 })
      }
      // a blinking cursor, and light falling from the lamp
      if (Math.floor(p * 16) % 2 === 0) pen.quad([0.02, 1.1, -0.33], [0.035, 0, 0], [0, 0.07, 0], { tone: 1, hue: 0.95, gap: 0.016 })
      const random = seeded(17)
      for (let i = 0; i < 260; i++) {
        const t = (random() + p * 2) % 1
        const a = random() * TAU
        const r = Math.sqrt(random()) * (0.08 + t * 0.34)
        pen.dot([-0.8 + Math.cos(a) * r + t * 0.1, 1.58 - t * 0.74, -0.2 + Math.sin(a) * r], { tone: 0.55 * Math.sin(t * Math.PI), hue: 0.95, size: 0.007 })
      }
    })
  },
}

const TOWERS: [x: number, z: number, w: number, d: number, h: number, hue: number][] = [
  [-1.15, -1.1, 0.56, 0.56, 1.5, 0.35], [-0.35, -1.15, 0.5, 0.46, 2.15, 0.8], [0.42, -1.05, 0.56, 0.6, 1.15, 0.55], [1.2, -1.12, 0.44, 0.44, 1.75, 0.15],
  [-1.15, -0.28, 0.54, 0.5, 0.85, 0.65], [-0.32, -0.3, 0.46, 0.5, 1.25, 0.15], [-1.12, 1.1, 0.5, 0.5, 0.5, 0.9], [1.15, 1.12, 0.56, 0.52, 0.7, 0.4],
]

export const city: Model = {
  name: 'city',
  motion: 'scan',
  view: 'iso',
  loop: 8,
  budget: 60000,
  draw(pen) {
    pen.loop([[-1.65, 0, -1.6], [1.65, 0, -1.6], [1.65, 0, 1.6], [-1.65, 0, 1.6]], { tone: 0.5, hue: 0.05 })
    // two crossing roads, kerbs and centre dashes
    for (const z of [0.2, 0.68]) pen.line([-1.65, 0, z], [1.65, 0, z], { tone: 0.55, hue: 0.2 })
    for (const x of [0.34, 0.82]) pen.line([x, 0, -0.66], [x, 0, 1.6], { tone: 0.55, hue: 0.2 })
    for (let i = 0; i < 11; i++) pen.line([-1.58 + i * 0.3, 0, 0.44], [-1.44 + i * 0.3, 0, 0.44], { tone: 0.8, hue: 0.9, gap: 0.03 })
    TOWERS.forEach(([x, z, w, d, h, hue], n) => {
      pen.stage(n % 4, () => {
        pen.block([x, 0, z], [w, h, d], { tone: 0.75, hue, fill: false })
        const random = seeded(n + 1)
        for (let y = 0.14; y < h - 0.1; y += 0.17)
          for (let i = 0; i < 3; i++) {
            const along = (i - 1) * 0.28
            if (random() > 0.35) pen.quad([x + along * w - 0.045, y, z + d / 2 + 0.012], [0.09, 0, 0], [0, 0.075, 0], { tone: 0.4 + random() * 0.6, hue, gap: 0.03 })
            if (random() > 0.35) pen.quad([x + w / 2 + 0.012, y, z + along * d - 0.045], [0, 0, 0.09], [0, 0.075, 0], { tone: 0.4 + random() * 0.6, hue, gap: 0.03 })
          }
        if (h > 1.4) pen.line([x, h, z], [x, h + 0.3, z], { tone: 0.8, hue: 0.95 })
      })
    })
    // a park on the near corner
    for (const [x, z] of [[-0.55, 1.15], [-0.2, 0.95], [-0.05, 1.35]]) {
      pen.tube([x, 0, z], [x, 0.18, z], 0.025, 0.025, { hue: 0.2 })
      pen.cluster([x, 0.32, z], [0.17, 0.19, 0.17], 240, { tone: 0.95, hue: 0.62 })
    }
  },
  live(pen, p) {
    const car = (x: number, z: number, hue: number, along: boolean) => {
      pen.block([x, 0.03, z], along ? [0.24, 0.09, 0.13] : [0.13, 0.09, 0.24], { tone: 1, hue })
      pen.block([x, 0.12, z], along ? [0.12, 0.07, 0.12] : [0.12, 0.07, 0.12], { tone: 0.8, hue })
    }
    // cars fade through the ends of the road by leaving the plate and returning on the far side
    car(-1.5 + ((p * 2) % 1) * 3.0, 0.31, 0.95, true)
    car(1.5 - ((p * 2 + 0.45) % 1) * 3.0, 0.57, 0.75, true)
    car(0.7, -0.5 + ((p * 3 + 0.2) % 1) * 1.95, 0.5, false)
    TOWERS.forEach(([x, z, , , h], n) => {
      if (h > 1.4) pen.ellipsoid([x, h + 0.32, z], [0.035, 0.035, 0.035], { tone: Math.max(0.15, Math.sin(p * 8 * TAU + n)), hue: 0.95, gap: 0.016 })
    })
  },
}

export const models: Model[] = [
  gem, megaphone, microphone, controller, coffee, rocket, globe, coins, phone, laptop, chart, padlock,
  key, trophy, heart, chat, bell, camera, cloud, bulb, wallet, card, planet, headphones,
]
export const scenes: Model[] = [desk, city]
export const tour = morph([gem, rocket, globe], { name: 'tour' })
