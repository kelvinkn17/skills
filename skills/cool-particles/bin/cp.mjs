#!/usr/bin/env bun
// cp: renders cool-particles models in headless Chromium, to judge them as sheets and frames and ship them as looping video.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createRequire } from 'node:module'
import { spawnSync } from 'node:child_process'

const HELP = `cp check  <models.ts> [name...]
  structure (dot count against budget, bad numbers), clipping at the canvas edge on every frame, the loop seam; exits 1 on a problem
cp sheet  <models.ts> [name...] [--cells 6] [--px 300] [--out sheet.png]
  one row per model, frames spread over its loop; --cells 1 makes a contact grid of poster frames
cp frame  <models.ts> <name> [second] [--px 1200 | --size 1200x630] [--out frame.png]
  one frame, the poster frame when no second is given
cp export <models.ts> <name> [--px 720 | --size 720x960] [--out dir] [--fps 60]
  one full loop to <name>.webm (VP9 alpha) and <name>.mp4 (HEVC alpha for Safari, macOS), plus <name>.png as the poster;
  --fill paints the ground in and writes H.264 instead
looks, on every command: --palette holo|ember|phosphor|ice|aurora|gold | 'brand #a #b' | 'mono #hex' | 'hue 210'
  --style round|square|cross|ring|glyph  --fx bloom,grain,chroma,scan,dof,trails,vignette  --view iso|orbit|front
  --motion assemble|disperse|morph|scan|breathe|orbit|repel|twinkle|hop  --ground dark|light|#hex  --fill  --dot 1.2
the kit (dots.ts) must sit next to the models file; checks ignore fx, which glow past any shape`

const PW = '1.63.0'
const CACHE = path.join(os.homedir(), '.cache', 'cool-particles')
const die = (m) => (console.error(`cp: ${m}`), process.exit(1))

const BARE = new Set(['fill', 'help'])
const FLAGS = new Set(['fill', 'help', 'palette', 'style', 'fx', 'view', 'motion', 'ground', 'dot', 'cells', 'px', 'size', 'out', 'fps'])
const argv = process.argv.slice(2)
const flags = {}
const pos = []
for (let i = 0; i < argv.length; i++) {
  if (!argv[i].startsWith('--')) pos.push(argv[i])
  else {
    const [key, ...inline] = argv[i].slice(2).split('=')
    if (inline.length) flags[key] = inline.join('=')
    else flags[key] = BARE.has(key) || argv[i + 1] === undefined || argv[i + 1].startsWith('--') ? true : argv[++i]
  }
}
const [cmd, file, ...names] = pos
const stray = Object.keys(flags).filter((f) => !FLAGS.has(f))
if (stray.length) die(`no flag --${stray.join(', --')}, run cp --help`)
// only an asked for help passes, so an empty variable never counts as a clean check
if (flags.help || !cmd || !file) (console.log(HELP), process.exit(flags.help ? 0 : 1))
const empty = Object.keys(flags).filter((f) => !BARE.has(f) && flags[f] === true)
if (empty.length) die(`--${empty.join(', --')} needs a value`)
if (!['check', 'sheet', 'frame', 'export'].includes(cmd)) die(`unknown command ${cmd}\n${HELP}`)
const mod = path.resolve(file)
const root = path.dirname(mod)
const kit = path.join(root, 'dots.ts')
if (!fs.existsSync(mod)) die(`no ${mod}`)
if (!fs.existsSync(kit)) die(`no dots.ts next to ${mod}, copy the kit there`)

// An installed playwright only: the project's, else our cache. A bare import would let Bun auto install a newer one with no browser.
function findPlaywright() {
  for (let dir = process.cwd(); ; dir = path.dirname(dir)) {
    if (fs.existsSync(path.join(dir, 'node_modules/playwright/package.json'))) return path.join(dir, 'node_modules/playwright')
    if (dir === path.dirname(dir)) break
  }
  const cached = path.join(CACHE, 'node_modules/playwright')
  if (fs.existsSync(path.join(cached, 'package.json'))) return cached
  fs.mkdirSync(CACHE, { recursive: true })
  if (!fs.existsSync(path.join(CACHE, 'package.json'))) fs.writeFileSync(path.join(CACHE, 'package.json'), '{"private":true}')
  console.log(`cp: installing playwright@${PW} into ${CACHE}`)
  if (spawnSync('npm', ['i', `playwright@${PW}`, '--no-audit', '--no-fund'], { cwd: CACHE, stdio: 'inherit' }).status) die('npm install failed')
  return cached
}

async function browser() {
  const dir = findPlaywright()
  const pw = createRequire(path.join(dir, 'package.json'))(dir)
  // the real GPU where there is one, SwiftShader still renders the same picture elsewhere
  const args = ['--ignore-gpu-blocklist', '--enable-unsafe-swiftshader', ...(process.platform === 'darwin' ? ['--use-angle=metal'] : [])]
  try {
    return await pw.chromium.launch({ args })
  } catch (e) {
    if (!/Executable doesn't exist|playwright install/i.test(e.message)) throw e
    // Bun, not node: node's happy eyeballs aborts this download on networks with broken IPv6
    if (spawnSync(process.execPath, [path.join(dir, 'cli.js'), 'install', 'chromium'], { stdio: 'inherit' }).status) die('chromium install failed')
    return pw.chromium.launch({ args })
  }
}

// One bundle exposing every exported model to the page
async function bundle() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-'))
  const entry = path.join(tmp, 'entry.ts')
  fs.writeFileSync(
    entry,
    `import * as mod from ${JSON.stringify(mod)}
import { build, createRenderer } from ${JSON.stringify(kit)}

const found = (await Promise.all(Object.values(mod).flatMap((v) => (Array.isArray(v) ? v : [v])))).filter((v) => v && typeof v === 'object' && typeof v.name === 'string' && (v.draw || v.live || v.chain))
const models = [...new Set(found)]
const canvas = document.createElement('canvas')
const scratch = document.createElement('canvas')
let renderer, current, look = {}
function use(name, width, height, options = look) {
  const key = name + JSON.stringify(options)
  if (current !== key || canvas.width !== width || canvas.height !== height) {
    renderer?.dispose()
    canvas.width = width
    canvas.height = height
    renderer = createRenderer(canvas, models.find((m) => m.name === name), options)
    current = key
  }
  return renderer
}
function pixels(width, height) {
  scratch.width = width
  scratch.height = height
  const ctx = scratch.getContext('2d', { willReadFrequently: true })
  ctx.drawImage(canvas, 0, 0)
  return ctx.getImageData(0, 0, width, height).data
}
const plain = () => ({ ...look, fx: [], fill: false })
Object.assign(window, {
  models: models.map((m) => ({ name: m.name, budget: m.budget ?? 40000 })),
  setLook(next) { look = next },
  info(name) {
    const r = use(name, 64, 64)
    return { loop: r.scene.loop, still: r.scene.still, count: r.scene.count, motion: r.scene.motion }
  },
  lint(name) {
    const model = models.find((m) => m.name === name)
    const out = []
    if (model.loop !== undefined && !(model.loop > 0)) out.push('loop must be a positive number of seconds')
    for (const [i, part] of (model.chain ?? [model]).entries()) {
      for (const phase of [0, 0.37, 0.71]) {
        const { data } = build(part, phase)
        const at = model.chain ? 'shape ' + part.name + ': ' : ''
        const count = data.length / 8
        if (count < 200) out.push(at + 'only ' + count + ' dots, it will not read as a shape')
        if (data.some((v) => !Number.isFinite(v))) out.push(at + 'a point has a NaN or infinite value, check divisions and square roots')
        for (let k = 5; k < data.length; k += 8) if (data[k] > 1 || (data[k] < 0 && data[k] !== -1)) { out.push(at + 'hue must sit between 0 and 1, got ' + data[k].toFixed(2)); break }
      }
    }
    return [...new Set(out)]
  },
  // frames where light reaches the canvas edge, so something is cut off
  clipped(name, frames, fps) {
    const px = 220
    const r = use(name, px, px, plain())
    const hits = []
    for (let f = 0; f < frames; f++) {
      r.draw(f / fps)
      const d = pixels(px, px)
      let hit = 0
      for (let i = 0; i < px; i++) hit += (d[i * 4 + 3] > 60) + (d[((px - 1) * px + i) * 4 + 3] > 60) + (d[i * px * 4 + 3] > 60) + (d[(i * px + px - 1) * 4 + 3] > 60)
      if (hit > 2) hits.push(f)
    }
    return hits
  },
  // summed change between two moments, premultiplied so faint dots count by their light
  delta(name, a, b) {
    const px = 300
    const r = use(name, px, px, plain())
    r.draw(a)
    const x = pixels(px, px).slice()
    r.draw(b)
    const y = pixels(px, px)
    let n = 0
    for (let i = 0; i < x.length; i += 4) n += Math.abs(x[i + 3] - y[i + 3])
    return n / 255
  },
  shot(name, time, width, height) {
    const r = use(name, width, height)
    r.draw(time, Math.max(1, Math.min(width, height) / 540))
    return canvas.toDataURL('image/png')
  },
  async sheet(list, cells, px, ground) {
    const grid = cells === 1
    const columns = grid ? Math.min(6, list.length) : cells
    const rows = grid ? Math.ceil(list.length / columns) : list.length
    const out = document.createElement('canvas')
    out.width = columns * px
    out.height = rows * px
    const ctx = out.getContext('2d')
    ctx.fillStyle = ground
    ctx.fillRect(0, 0, out.width, out.height)
    for (const [row, name] of list.entries()) {
      for (let c = 0; c < cells; c++) {
        const r = use(name, px, px)
        r.draw(cells === 1 ? r.scene.still : (c / cells) * r.scene.loop, Math.max(1, px / 540))
        const x = grid ? (row % columns) * px : c * px
        const y = grid ? Math.floor(row / columns) * px : row * px
        ctx.drawImage(canvas, x, y)
        if (c === 0) {
          ctx.fillStyle = '#888'
          ctx.font = Math.max(11, px / 22) + 'px ui-monospace, monospace'
          ctx.fillText(name, x + 8, y + Math.max(16, px / 16))
        }
      }
    }
    return out.toDataURL('image/png')
  },
})`,
  )
  const out = await Bun.build({ entrypoints: [entry], target: 'browser', format: 'esm', minify: false })
  fs.rmSync(tmp, { recursive: true, force: true })
  if (!out.success) die(out.logs.map(String).join('\n'))
  return out.outputs[0].text()
}

// a typo here would otherwise surface as an empty render, or after minutes of frames
for (const key of ['cells', 'dot', 'fps']) if (flags[key] !== undefined && !(typeof flags[key] === 'string' && Number(flags[key]) > 0)) die(`--${key} takes a number above 0`)
if (cmd === 'sheet' && flags.px !== undefined && !(Number(flags.px) > 0)) die('sheet --px takes one number, like 300')
if (cmd === 'frame' && names[1] !== undefined && !Number.isFinite(Number(names[1]))) die(`"${names[1]}" is not a time in seconds`)
if (cmd === 'export' && spawnSync('ffmpeg', ['-version'], { stdio: 'ignore' }).status !== 0) die('export needs ffmpeg on the PATH')

const code = await bundle()
const b = await browser()
const page = await b.newPage()
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
// a local origin, so models can load images and meshes that sit next to them
await page.route('http://cp.local/**', (route) => {
  const url = new URL(route.request().url())
  if (url.pathname === '/__cp.html') return route.fulfill({ contentType: 'text/html', body: '<!doctype html><script type="module" src="/__cp.js"></script>' })
  if (url.pathname === '/__cp.js') return route.fulfill({ contentType: 'text/javascript', body: code })
  const local = path.join(root, decodeURIComponent(url.pathname))
  if (!local.startsWith(root + path.sep) || !fs.existsSync(local)) return route.fulfill({ status: 404, body: '' })
  return route.fulfill({ path: local })
})
await page.goto('http://cp.local/__cp.html')
await page.waitForFunction(() => window.models, null, { timeout: 30000 }).catch(() => die(`the models did not load\n${errors.join('\n')}`))
const all = await page.evaluate(() => window.models)

const look = {}
for (const key of ['palette', 'style', 'view', 'motion', 'ground']) if (typeof flags[key] === 'string') look[key] = flags[key]
if (typeof flags.fx === 'string') look.fx = flags.fx.split(/[ ,]+/).filter((f) => f && f !== 'none')
if (flags.fill) look.fill = true
if (flags.dot) look.dot = Number(flags.dot)
const allowed = {
  style: ['round', 'square', 'cross', 'ring', 'glyph'],
  view: ['iso', 'orbit', 'front'],
  motion: ['assemble', 'disperse', 'morph', 'scan', 'breathe', 'orbit', 'repel', 'twinkle', 'hop'],
  fx: ['bloom', 'grain', 'chroma', 'scan', 'dof', 'trails', 'vignette'],
}
for (const [key, list] of Object.entries(allowed))
  for (const v of [look[key]].flat().filter(Boolean)) if (!list.includes(v)) die(`no ${key} "${v}", pick from ${list.join(' ')}`)
await page.evaluate((l) => window.setLook(l), look)

const unknown = names.filter((n, i) => !(cmd === 'frame' && i === 1) && !all.some((m) => m.name === n))
if (unknown.length) die(`no model "${unknown.join(', ')}" in ${all.map((m) => m.name).join(', ')}`)
const pick = names.length ? all.filter((m) => names.includes(m.name)) : all
const png = (url) => Buffer.from(url.split(',')[1], 'base64')
const sizeOf = (fallback) => {
  const [w, h] = String(flags.size ?? flags.px ?? fallback).split('x').map(Number)
  // video encoders want even sides
  const even = (v) => Math.round(v / 2) * 2
  if (!(w > 0)) die('--px and --size take whole numbers, like 720 or 720x960')
  return [even(w), even(h || w)]
}
const guard = () => errors.length && die(errors.slice(0, 3).join('\n'))

if (cmd === 'sheet') {
  const cells = Number(flags.cells ?? 6)
  const px = Number(flags.px ?? 300)
  const out = path.resolve(flags.out ?? 'sheet.png')
  const ground = look.ground === 'light' ? '#f6f5f2' : look.ground?.startsWith('#') ? look.ground : '#06070b'
  const url = await page.evaluate(([l, c, p, g]) => window.sheet(l, c, p, g), [pick.map((m) => m.name), cells, px, ground])
  guard()
  fs.writeFileSync(out, png(url))
  console.log(`${out}  ${pick.length} models, ${cells === 1 ? 'poster frames' : `${cells} frames each`}`)
} else if (cmd === 'frame') {
  const [name, second] = names
  if (!name) die('cp frame <models.ts> <name> [second]')
  const [w, h] = sizeOf(1200)
  const time = second === undefined ? (await page.evaluate((n) => window.info(n), name)).still : Number(second)
  const out = path.resolve(flags.out ?? `${name}.png`)
  const url = await page.evaluate(([n, t, w, h]) => window.shot(n, t, w, h), [name, time, w, h])
  guard()
  fs.writeFileSync(out, png(url))
  console.log(out)
} else if (cmd === 'export') {
  if (!names.length) die('cp export <models.ts> <name>')
  const fps = Number(flags.fps ?? 60)
  const [w, h] = sizeOf(720)
  const dir = path.resolve(flags.out ?? '.')
  fs.mkdirSync(dir, { recursive: true })
  for (const { name } of pick) {
    const { loop, still } = await page.evaluate((n) => window.info(n), name)
    const frames = Math.round(loop * fps)
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-export-'))
    const shot = (t) => page.evaluate(([n, t, w, h]) => window.shot(n, t, w, h), [name, t, w, h])
    for (let f = 0; f < frames; f++) fs.writeFileSync(path.join(tmp, `${String(f).padStart(5, '0')}.png`), png(await shot(f / fps)))
    guard()
    const base = path.join(dir, name.replace(/[^\w.-]+/g, '-'))
    const run = (args) =>
      spawnSync('ffmpeg', ['-v', 'error', '-y', '-framerate', String(fps), '-i', path.join(tmp, '%05d.png'), '-an', ...args], { stdio: 'inherit' }).status !== 0 &&
      die(`ffmpeg failed writing ${args.at(-1)}, is ffmpeg installed?`)
    const written = []
    if (look.fill) {
      run(['-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '16', '-movflags', '+faststart', `${base}.mp4`])
      written.push('mp4')
    } else {
      run(['-c:v', 'libvpx-vp9', '-pix_fmt', 'yuva420p', '-b:v', '0', '-crf', '28', '-row-mt', '1', `${base}.webm`])
      written.push('webm')
      if (process.platform === 'darwin') {
        run(['-c:v', 'hevc_videotoolbox', '-alpha_quality', '0.75', '-allow_sw', '1', '-b:v', `${Math.round((w * h * fps) / 14000)}k`, '-tag:v', 'hvc1', `${base}.mp4`])
        written.push('mp4')
      }
    }
    fs.writeFileSync(`${base}.png`, png(await shot(still)))
    fs.rmSync(tmp, { recursive: true, force: true })
    console.log(`${base}.{${[...written, 'png'].join(',')}}  ${frames} frames at ${w}x${h}`)
  }
} else {
  let bad = 0
  const fps = 60
  for (const model of pick) {
    const { loop, count, motion } = await page.evaluate((n) => window.info(n), model.name)
    const frames = Math.round(loop * fps)
    const problems = await page.evaluate((n) => window.lint(n), model.name)
    if (count > model.budget) problems.push(`${count} dots against a budget of ${model.budget}: widen gap on the big surfaces or raise budget`)
    const clipped = await page.evaluate(([n, f, fps]) => window.clipped(n, f, fps), [model.name, frames, fps])
    if (clipped.length)
      problems.push(`reaches the canvas edge on ${clipped.length} frame${clipped.length > 1 ? 's' : ''} (${clipped.slice(0, 6).join(', ')}${clipped.length > 6 ? ', ...' : ''}): something moves further than the still frames suggest, pull it in`)
    // the wrap from the last frame to the first should change no more than the steps either side of it
    const step = 1 / fps
    const [before, wrap, after] = await page.evaluate(
      ([n, L, s]) => [window.delta(n, L - 2 * s, L - s), window.delta(n, L - s, 0), window.delta(n, 0, s)],
      [model.name, loop, step],
    )
    if (wrap > 60 && wrap > 1.8 * Math.max(before, after))
      problems.push(`the loop jumps at the seam (${Math.round(wrap)} against ${Math.round(before)} and ${Math.round(after)}): every rate in live() must be whole turns of the phase`)
    guard()
    bad += problems.length > 0
    console.log(`${problems.length ? 'FAIL' : 'ok  '} ${model.name}  ${count} dots, ${motion}, ${loop}s${problems.map((p) => `\n     ${p}`).join('')}`)
  }
  console.log(bad ? `cp: ${bad} of ${pick.length} models need work` : `cp: ${pick.length} models pass`)
  process.exitCode = bad ? 1 : 0
}
await b.close()
