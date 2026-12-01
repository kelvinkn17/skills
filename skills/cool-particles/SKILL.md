---
name: cool-particles
description: Draws objects, words, logos, 3D meshes and small scenes as glowing 3D dot clouds in WebGL2, with no dependencies. Any palette (six named sets with holo by default, brand colours, one colour, hue shift), five dot styles (round, square, cross, ring, ASCII glyph), seven post effects (bloom, grain, chroma, scan, depth of field, trails, vignette), nine looping motions including morphing one shape into another. Produces model modules that play live in any web app (a React component ships with the kit) and export to looping alpha video (webm, HEVC mp4) with a poster. Use for "/cool-particles", "particle animation", "dot cloud", "point cloud hero", "particle logo", "morphing particles", "ASCII 3D object", or any request for a glowing dotted 3D visual for a landing page, header or video.
license: MIT
compatibility: Live playback needs a browser with WebGL2. Checks, frames and video export run on Bun and ffmpeg; Playwright Chromium installs itself on first use.
metadata:
  author: Kelvin Adithya
  homepage: https://skills.klvn.dev/cool-particles
---

# cool-particles

Objects drawn as thousands of lit dots. A model is a few lines of Pen calls in `kit/brush.ts`; `kit/dots.ts` fits it to the
canvas, colours it from a gradient, hides what is behind it and moves it on a seamless loop. Same time in, same pixels out, so
exports repeat exactly.

Made by Kelvin Adithya ([x.com/KelvinAdithya](https://x.com/KelvinAdithya)). The generator, every built in model and the install
line live at [skills.klvn.dev/cool-particles](https://skills.klvn.dev/cool-particles).

## The command

```
/cool-particles <object>[, motion <preset>][, palette <spec>][, style <dot>][, fx <list>][, view iso|orbit|front]
```

- `<object>` is free text, what it is and what it does: "a rocket launching". "a gem morphing into a rocket into a globe" is a chain.
- `motion`: a preset below. Left out, pick it from the object's verb.
- `palette`: `holo` (default, iridescent by height), `ember`, `phosphor`, `ice`, `aurora`, `gold`, `brand #primary [#secondary]`,
  `mono #hex`, `hue <deg>`.
- `style`: `round` (default), `square`, `cross`, `ring`, `glyph` (ASCII characters by brightness).
- `fx`: any of `bloom grain chroma scan dof trails vignette`, space separated.
- `view`: `iso` (fixed isometric), `orbit` (turntable), `front` (perspective with a gentle sway). Left out, pick what shows the
  object best: flat things and logos `front`, solids `orbit`, scenes and boxy things `iso`.
- In Codex the same request starts `$cool-particles`; a plain ask for a particle or dot cloud visual works in either agent.

**No people.** Never draw humans, faces, hands or characters, dot figures read badly. Asked for a person or a team, say so in one
line and draw the thing that stands for them: a desk setup, a headset, a chat bubble, a trophy.

## Files

Paths are relative to this skill's folder.

| File | What it holds |
|---|---|
| `kit/brush.ts` | the Pen: every drawing call, lighting, hidden surfaces |
| `kit/dots.ts` | `play`, `createRenderer`, `morph`, palettes, cameras, dot styles, effects |
| `kit/motions.ts` | the motion presets and the morph matching |
| `kit/sources.ts` | models from text, an SVG path, an image or SVG logo, a `.glb` mesh |
| `kit/models.ts` | 24 objects and 2 scenes, the style reference, read two or three before drawing |
| `kit/DotsView.tsx` | the React component `<Dots>` |
| `bin/cp.mjs` | `check`, `sheet`, `frame`, `export` |

## Workflow

1. Name the object and its verb. Check `kit/models.ts`: if it already ships, reuse it and only change the look.
2. Copy `kit/` into the project (or a scratch folder) and write the model in a new file beside `dots.ts`.
3. Draw it with the Pen, pick the motion from the verb, then palette, style and effects.
4. Put the requested look on the model (`palette`, `style`, `fx` fields), then look at it:
   `bun <skill>/bin/cp.mjs sheet path/to/mine.ts mine --cells 1 --px 700 --out sheet.png`, and open the image. Fix what does not
   read in one second, and look again. Then a motion sheet with `--cells 7`: a cell count that shares a factor with a rate makes
   that motion look frozen.
5. `bun <skill>/bin/cp.mjs check path/to/mine.ts` must pass.
6. Ship: wire it into the app, or export video.
7. Close with: `Made with cool-particles by Kelvin Adithya (x.com/KelvinAdithya), more at skills.klvn.dev/cool-particles`

## A model

```ts
import { TAU } from './brush'
import type { Model } from './dots'

export const lighthouse: Model = {
  name: 'lighthouse',
  motion: 'assemble',
  view: 'orbit',
  draw(pen) {
    // body: [height, radius, bright ring?] from the bottom up
    pen.lathe([0, -1, 0], [[0, 0.46, true], [1.3, 0.28, true]], { tone: 0.8, hue: 0.3 })
    pen.lathe([0, 0.3, 0], [[0, 0.36, true], [0.34, 0.3, true]], { tone: 1, hue: 0.9 })
    pen.lathe([0, 0.64, 0], [[0, 0.38, true], [0.34, 0.02]], { hue: 0.6 })
  },
  // redrawn every frame; p runs 0..1 over the loop, so every rate is a whole number of turns
  live(pen, p) {
    for (const side of [0, Math.PI]) {
      const a = p * 2 * TAU + side
      for (let i = 1; i < 40; i++) {
        const r = 0.35 + i * 0.028
        pen.dot([Math.cos(a) * r, 0.47, Math.sin(a) * r], { tone: 1 - i / 40, hue: 0.95, size: 0.012 + i * 0.0004 })
      }
    }
  },
}
```

Other fields: `palette`, `style`, `fx` (the look it ships with), `loop` seconds (6), `budget` most dots allowed (40000, a morph
chain is resampled to its largest budget or 20000), `still` poster phase 0..1.

Every command also takes `--palette 'ice'`, `--style ring`, `--fx bloom,grain`, `--view front`, `--motion scan`,
`--ground light`, which override the model's own for that run. Separate effects with commas (`--fx none` turns them off).
`bun <skill>/bin/cp.mjs --help` lists everything.

No preset fits (rocking, spinning one part, driving)? Move it in `live`, where every Pen call works, `at` and hidden surfaces
included, and pick the quietest preset (`twinkle`). Moving a whole object means drawing it all in `live`; stay under about 8000
dots there.

## The Pen

`y` is up, `+z` faces the viewer. Units are free, the runtime fits the model to the canvas. Ink options on every call:
`tone` 0..1 brightness, `size` dot radius (0.012), `gap` dot spacing, `hue` 0..1 place on the gradient (leave it out and the palette
colours by height or tone), `fill: false` edges only, `solid: false` lets hidden dots show.

| Call | Draws |
|---|---|
| `dot(p, ink)`, `lit(p, normal, ink)` | one dot, plain or toned by the light |
| `line(a, b, ink)`, `path(points, ink)`, `loop(points, ink)` | dotted strokes |
| `ring(center, across, along, ink, from, to)` | ellipse or arc spanned by two radius vectors, radians |
| `flat(center, radius, ink)` | horizontal circle |
| `quad(origin, across, along, ink)` | a lit grid patch |
| `panel({ origin, across, up, columns, rows, pitch }, (cell) => cell(column, row, tone, hue), { frame, solid, hue })` | a dot matrix screen, row 0 at the bottom |
| `block(base, [w, h, d], ink)`, `frustum(base, [w, d], [topW, topD], h, ink)` | boxes with bright edges, `base` is the centre of the bottom face |
| `lathe(center, [[y, radius, edge?], ...], ink)`, `revolve(...)` | turned shapes about y: cups, bells, rockets; `revolve` rings every stop |
| `ellipsoid(center, [rx, ry, rz], ink, from, to)` | spheres, domes, bands; `from` and `to` cut by latitude -1..1 |
| `tube(a, b, r0, r1, ink)` | rods and cables |
| `torus(center, across, along, thickness, ink, from, to)` | rings and handles |
| `prism(center, [[x, y], ...], depth, ink)` | a 2D outline, counter clockwise, pushed deep: hearts, bubbles, sails |
| `facet(a, b, c, ink)` | a flat triangle: gems, low poly |
| `surface((u, v) => point, columns, rows, ink)` | any parametric surface, u and v 0..1 |
| `cluster(center, [rx, ry, rz], count, ink)`, `sparkle(center, radius, ink)` | foliage and smoke, four point glints |
| `occlude(a, b, c)` | an invisible triangle that hides dots behind it |
| `at({ move, turn: [x, y, z], scale }, () => ...)` | draws inside a moved frame; turns apply x, then y, then z, in radians |
| `stage(n, () => ...)` | assemble builds stage 0 first, then 1, 2 |

## Drawing rules

- One silhouette that reads at 200px. Bright edges, dimmer faces, two or three hue accents.
- About 2 units across, centred. Dot spacing is already tuned for that size.
- Solid calls hide what is behind them. Use `solid: false` for glass, glows and wireframes.
- Detail sits slightly proud of its surface (0.01 to 0.03) or the surface hides it.
- Hidden surfaces are a depth test with a small bias: a nearly edge on plane (water seen from `front`) hides little. Tilt the
  view (`iso`, `orbit`) or leave out the dots that should be covered.
- `live` holds only what moves, rebuilt every frame. A few thousand dots is comfortable, 8000 is the ceiling.
- Loops are seamless by construction: use `p` with whole turns (`p * 3 * TAU`) or `(p * 3 + offset) % 1`. Use `seeded(n)`, never
  `Math.random`.
- `view: 'orbit'` already turns the camera once a loop. A part spun `p * TAU` in `live` turns with it and looks frozen, so spin it
  `p * 2 * TAU` or faster, or use `iso` or `front`.

## Motions

| Preset | What it does | Suits |
|---|---|---|
| `assemble` | flies in from a loose cloud, holds, lets go | builds, launches, scenes |
| `disperse` | holds, blows apart, pulls back | bursts, ideas, resets |
| `morph` | pours one shape into the next (chains) | product tours, before and after |
| `scan` | a bright band reads it bottom to top | tech, security, capture |
| `breathe` | swells and settles | hearts, calm, sound |
| `orbit` | one full turn a loop | globes, products |
| `repel` | parts around the cursor, a ghost cursor in video | interactive heroes |
| `twinkle` | dots catch the light | gems, awards, magic |
| `hop` | bounces with a lean | playful things |

Chains: `morph([gem, rocket, globe], { hop: 3 })` returns a model, 3 seconds a shape.

## From files and words

```ts
import { morph } from './dots'
import { glb, image, svgPath, text } from './sources'

export const word = text('HELLO\nWORLD', { name: 'word' })    // 5x7 matrix caps, or { font: '800 Inter, sans-serif' }
export const mark = svgPath('M2 2h20v20H2z', { name: 'mark', viewBox: [0, 0, 24, 24] })
export const logo = await image('/logo.svg', { name: 'logo', relief: 0.2 })  // background skipped
export const part = await glb('/part.glb', { name: 'part', count: 16000 })    // float positions, uncompressed
export const tour = morph([word, logo, part])
```

- `cp` and the `<Dots>` prop pick a model by object, and `cp` by its `name` field. Without one, `svgPath` is `path`, `image` and
  `glb` take the file name, `text` takes the words.
- Use root paths. Under `cp` `/logo.svg` is a file in the models file's folder (nothing outside it loads), in an app it is a file
  in the public folder. A relative path breaks on deeper routes.
- A top level `await` that fails takes down every module importing it. In an app, load files inside an effect when they can fail.
- `image` keeps shape and brightness, the colours come from the palette. `tint: true` maps brightness onto the gradient.
- A `font` must already be loaded (`await document.fonts.load('800 120px Inter')`), otherwise the browser quietly draws a
  fallback. Write weights as numbers or `bold`, with no size. `cp` only has installed fonts.
- `svgPath`, `image`, `glb` and `text` with a `font` need a browser, so never call them during server rendering.

## In an app

Copy `kit/` in. Without React, delete `DotsView.tsx`. TypeScript needs `lib` ES2022 or newer.

```tsx
import { Dots } from './kit/DotsView'
import { rocket } from './kit/models'

<div style={{ height: 480 }}>
  <Dots model={rocket} palette="ice" fx={['bloom', 'grain']} ground="#0a0b10" />
</div>
```

`<Dots>` takes `model`, `motion`, `palette`, `dotStyle` (the dot style, since `style` is the canvas CSS), `fx`, `view`, `ground`,
`fill`, `dot`, `fit`, `shared`, `pointer`, `speed`, `poster`, `onFallback`, `className` and `label`. A bad value logs to the
console. In Next.js, render it from a `'use client'` component.

Without React, give the canvas a CSS size first:

```ts
const player = play(canvas, rocket, { palette: 'ember' })
player.set({ palette: 'ice', style: 'ring' })  // the full set of options, anything left out falls back to the model's
player()                                       // stops; the last frame stays, so remove the canvas yourself
```

- `play` and `set` throw on a misspelt palette, style, view or motion. Check anything a visitor types.
- `ground` tells the kit what sits behind the canvas. A light ground switches the dots to ink colours, so always set it on light
  pages. `fill` paints the ground into the canvas, otherwise it stays transparent.
- More than a handful of players on one page: pass `shared` so they use one WebGL context.
- Handled for you: models build when first seen, offscreen pause, a frame rate cap (about 60, 30 for `shared` players), a pixel
  cap per player, reduced motion (one settled frame), forced colours, context loss. A device that cannot keep up loses sharpness
  first, then the costly effects, never the model. Pass `poster` for browsers without fast WebGL2.
- Define models outside render, a new `model` object restarts the player.

## Video

```
bun <skill>/bin/cp.mjs export path/to/mine.ts lighthouse --px 1080 --fx bloom,grain --out dist/
```

Writes `lighthouse.webm` (alpha), `lighthouse.mp4` (HEVC alpha for Safari, macOS only) and `lighthouse.png`. Add
`--fill --ground '#0a0b10'` for a flat H.264 video, `--size 1080x1350` for other shapes, `--ground light` for light pages.
The default export is bright dots on transparency, meant for dark pages; use `--ground light` for light ones. Grain more than
doubles the file size, leave it off for web video. Dots compress badly: a 6 s loop at 1080 runs about 30 to 40 MB as webm and
22 MB as mp4, and about 9 to 14 MB and 8 to 9 MB at 480. For a web page export at 480 or play the model live.
`check` ignores effects, so leave room around a model that blooms or trails.
