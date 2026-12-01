import './site.css'
import funArt from './more-fun.webp'
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { track } from '@vercel/analytics'
import { Dots } from '../kit/DotsView'
import { FX, PALETTES, STYLES, VIEW_NAMES, groundOf, morph, paletteOf, type Fx, type Model, type Style, type View } from '../kit/dots'
import { MOTIONS, MOTION_NAMES, type MotionName } from '../kit/motions'
import { gem, globe, heart, models, rocket, scenes } from '../kit/models'

const REPO = 'https://github.com/kelvinkn17/skills'
const MAKER = { name: 'Kelvin Adithya', url: 'https://x.com/KelvinAdithya', follow: 'https://x.com/intent/follow?screen_name=KelvinAdithya' }
const HUB = 'https://skills.klvn.dev'
const SITE = `${HUB}/cool-particles`
const INSTALL = 'npx skills add kelvinkn17/skills@cool-particles'
const LISTING = 'https://www.skills.sh/kelvinkn17/skills/cool-particles'
const UNZIP = 'unzip cool-particles.zip -d ~/.claude/skills'

const ALL = [...models, ...scenes]

// the questions people ask an assistant before installing, answered in text a crawler can quote
const FAQ: Array<[string, string]> = [
  ['What is cool-particles?', 'A free, open source agent skill for Claude Code and Codex. You name an object, logo or scene, and your agent draws it as a glowing 3D dot cloud in WebGL2, with motion on a seamless loop.'],
  ['How much does it cost?', 'The skill is free under the MIT license. You only pay for the coding agent you already use.'],
  ['What do I get back?', 'A model file that plays live on a web page with no dependencies, or a looping video with a transparent background (webm, plus HEVC mp4 on macOS) and a poster image.'],
  ['Can I use it in React, Next.js or Vite?', 'Yes. A React component ships with the kit: <Dots model={rocket} palette="ice" /> inside a box with a height. In Next.js, render it from a client component. Without React, call play() on a canvas.'],
  ['Can it turn my logo or a 3D file into particles?', 'Yes. It builds clouds from text, SVG paths, image or SVG logos and .glb meshes, and can morph one shape into the next.'],
  ['How is it different from tsParticles or Spline?', 'tsParticles is a library you configure, mostly for particle backgrounds. Spline is a visual 3D editor. With cool-particles your agent draws the exact object you describe and hands you code you own.'],
  ['What do I need?', 'Node 22 or newer to install. Live playback needs a browser with WebGL2. Checks and video export run on Bun and ffmpeg.'],
  ['What can it not do?', 'It does not draw people, faces or hands, because dot figures read badly. Ask for the thing that stands for them, like a desk setup or a chat bubble.'],
]
const HERO = morph([gem, rocket, globe, heart], { hop: 3.2, name: 'a gem, a rocket, a globe and a heart' })
const EXAMPLE = 'a rocket launching'
const IDEAS = ['gem', 'rocket', 'globe', 'headphones', 'trophy', 'coins', 'desk']
const NOUN: Record<string, string> = { coins: 'a coin stack', chart: 'a chart board', headphones: 'headphones', coffee: 'a cup of coffee', controller: 'a game controller', chat: 'a chat bubble', bulb: 'a light bulb', card: 'a payment card', planet: 'a planet with a ring', desk: 'a desk setup at night', city: 'a small city block' }
const nounOf = (name: string) => NOUN[name] ?? `a ${name}`

function CopyButton({ text, what }: { text: string; what: 'install' | 'maker' }) {
  const [state, setState] = useState<'idle' | 'done' | 'failed'>('idle')
  const timer = useRef(0)
  useEffect(() => () => clearTimeout(timer.current), [])
  const settle = (next: 'done' | 'failed') => {
    setState(next)
    clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setState('idle'), 1800)
  }
  const copy = () => {
    if (!navigator.clipboard) return settle('failed')
    navigator.clipboard.writeText(text).then(
      () => {
        track('Copy command', { what })
        settle('done')
      },
      () => settle('failed'),
    )
  }
  return (
    <button type="button" className="cp-btn cp-solid cp-copy" onClick={copy} aria-live="polite">
      {state === 'done' ? 'Copied' : state === 'failed' ? 'Select it' : 'Copy'}
    </button>
  )
}

function Command({ text, what }: { text: string; what: 'install' | 'maker' }) {
  return (
    <div className="cp-command">
      <code>{text}</code>
      <CopyButton text={text} what={what} />
    </div>
  )
}

function Chips<T extends string>({ label, options, value, set, render }: { label: string; options: readonly T[]; value: T; set: (v: T) => void; render?: (v: T) => ReactNode }) {
  return (
    <fieldset className="cp-field">
      <legend>{label}</legend>
      <div className="cp-chips">
        {options.map((o) => (
          <button key={o} type="button" className="cp-chip" aria-pressed={value === o} onClick={() => set(o)}>
            {render ? render(o) : o}
          </button>
        ))}
      </div>
    </fieldset>
  )
}

const swatch = (spec: string) => ({ background: `linear-gradient(90deg, ${paletteOf(spec, false).stops.join(', ')})` })

type PaletteChoice = keyof typeof PALETTES | 'brand' | 'mono' | 'hue'

export type Pick = { name: string; at: number }

function Maker({ pick, fallback }: { pick: Pick; fallback: () => void }) {
  const [object, setObject] = useState('')
  const [sample, setSample] = useState('rocket')
  const [motion, setMotion] = useState<MotionName | 'auto'>('auto')
  const [choice, setChoice] = useState<PaletteChoice>('holo')
  const [brand, setBrand] = useState<[string, string]>(['#ff4d8d', '#35d6ff'])
  const [mono, setMono] = useState('#ff8a1f')
  const [hue, setHue] = useState(140)
  const [style, setStyle] = useState<Style>('round')
  const [fx, setFx] = useState<Fx[]>(['bloom'])
  const [view, setView] = useState<View | 'auto'>('auto')

  // a tile picked in the wall lands here
  useEffect(() => {
    if (!pick.at) return
    setSample(pick.name)
    setObject(nounOf(pick.name))
  }, [pick])

  const model = ALL.find((m) => m.name === sample) ?? rocket
  const spec = choice === 'brand' ? `brand ${brand[0]} ${brand[1]}` : choice === 'mono' ? `mono ${mono}` : choice === 'hue' ? `hue ${hue}` : String(choice)
  const parts = [
    object.trim() || EXAMPLE,
    motion !== 'auto' && `motion ${motion}`,
    spec !== 'holo' && `palette ${spec}`,
    style !== 'round' && `style ${style}`,
    fx.length > 0 && `fx ${FX.filter((f) => fx.includes(f)).join(' ')}`,
    view !== 'auto' && `view ${view}`,
  ]
  const command = `/cool-particles ${parts.filter(Boolean).join(', ')}`
  const type = (value: string) => {
    setObject(value)
    const named = ALL.find((m) => value.toLowerCase().split(/\W+/).includes(m.name))
    if (named) setSample(named.name)
  }

  return (
    <div className="cp-maker">
      <div className="cp-fields">
        <div className="cp-field">
          <label htmlFor="cp-object">Object</label>
          <input id="cp-object" value={object} placeholder={EXAMPLE} onChange={(e) => type(e.target.value)} maxLength={160} autoComplete="off" />
          <div className="cp-chips">
            {IDEAS.map((name) => (
              <button
                key={name}
                type="button"
                className="cp-chip"
                aria-pressed={sample === name}
                onClick={() => {
                  setSample(name)
                  setObject(nounOf(name))
                }}
              >
                {name}
              </button>
            ))}
          </div>
        </div>
        <Chips label="Motion" options={['auto', ...MOTION_NAMES.filter((m) => m !== 'morph'), 'morph'] as const} value={motion} set={setMotion} />
        <p className="cp-note" aria-live="polite">
          {motion === 'auto' ? 'The skill picks the motion from what the object does.' : motion === 'morph' ? 'Pours between shapes. Name two or more objects.' : `${MOTIONS[motion].note[0].toUpperCase()}${MOTIONS[motion].note.slice(1)}.`}
        </p>
        <Chips
          label="Palette"
          options={[...Object.keys(PALETTES), 'brand', 'mono', 'hue'] as PaletteChoice[]}
          value={choice}
          set={setChoice}
          render={(o) => (
            <>
              <i style={swatch(o === 'brand' ? `brand ${brand[0]} ${brand[1]}` : o === 'mono' ? `mono ${mono}` : o === 'hue' ? `hue ${hue}` : String(o))} aria-hidden />
              {o}
            </>
          )}
        />
        {choice === 'brand' && (
          <div className="cp-tune">
            {([0, 1] as const).map((i) => (
              <label key={i}>
                <input type="color" value={brand[i]} onChange={(e) => setBrand(i === 0 ? [e.target.value, brand[1]] : [brand[0], e.target.value])} />
                {i === 0 ? 'Primary' : 'Secondary'} <span>{brand[i]}</span>
              </label>
            ))}
          </div>
        )}
        {choice === 'mono' && (
          <div className="cp-tune">
            <label>
              <input type="color" value={mono} onChange={(e) => setMono(e.target.value)} />
              Colour <span>{mono}</span>
            </label>
          </div>
        )}
        {choice === 'hue' && (
          <div className="cp-tune">
            <label className="cp-range">
              Hue <span>{hue}</span>
              <input type="range" min={0} max={359} value={hue} onChange={(e) => setHue(Number(e.target.value))} />
            </label>
          </div>
        )}
        <Chips label="Dot style" options={STYLES} value={style} set={setStyle} />
        <fieldset className="cp-field">
          <legend>Effects</legend>
          <div className="cp-chips">
            {FX.map((f) => (
              <button key={f} type="button" className="cp-chip" aria-pressed={fx.includes(f)} onClick={() => setFx(fx.includes(f) ? fx.filter((x) => x !== f) : [...fx, f])}>
                {f}
              </button>
            ))}
          </div>
        </fieldset>
        <Chips label="View" options={['auto', ...VIEW_NAMES] as const} value={view} set={setView} />
      </div>
      <div className="cp-out">
        <div className="cp-stage" style={{ background: groundOf('dark').hex }}>
          <Dots
            model={model}
            motion={motion === 'auto' ? undefined : motion}
            palette={spec}
            dotStyle={style}
            fx={fx}
            view={view === 'auto' ? undefined : view}
            ground="dark"
            fill
            onFallback={fallback}
            label={`Preview: ${model.name}`}
          />
        </div>
        <Command text={command} what="maker" />
        <p className="cp-note">The preview uses the built in {model.name}. Your agent draws whatever you name.</p>
      </div>
    </div>
  )
}

const X_PATH = 'M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z'

const Tile = ({ model, open, fallback }: { model: Model; open: () => void; fallback: () => void }) => (
  <li className={scenes.includes(model) ? 'cp-tile cp-scene' : 'cp-tile'}>
    <button type="button" onClick={open} aria-label={`Use the ${model.name} in the maker`}>
      <span className="cp-art">
        <Dots model={model} shared onFallback={fallback} />
      </span>
      <span className="cp-name">{model.name}</span>
      <span className="cp-moves">{model.motion}</span>
    </button>
  </li>
)

// children land above the footer, so a host can add its own sections
export default function Page({ className, children }: { className?: string; children?: ReactNode }) {
  const [pick, setPick] = useState<Pick>({ name: 'rocket', at: 0 })
  const [flat, setFlat] = useState(false)
  const fallback = useMemo(() => () => setFlat(true), [])
  const open = (name: string) => {
    setPick({ name, at: Date.now() })
    document.getElementById('make')?.scrollIntoView()
  }
  return (
    <main className={className ? `show-cool ${className}` : 'show-cool'} style={{ '--cp-ground': groundOf('dark').hex } as CSSProperties}>
      <header className="cp-nav">
        <p className="cp-brand">
          <a className="cp-back" href={HUB} aria-label="All skills" title="All skills" onClick={() => track('Open hub', { from: 'back' })}>
            <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden>
              <path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </a>
          <a className="cp-word" href="#top">
            cool-particles
          </a>
          <a className="cp-by" href={MAKER.url} target="_blank" rel="noopener">
            by {MAKER.name}
          </a>
        </p>
        <nav aria-label="Site">
          <a className="cp-link" href="#make">
            Make
          </a>
          <a className="cp-link" href="#examples">
            Examples
          </a>
          <a className="cp-link" href="/" onClick={() => track('Open hub')}>
            More skills
          </a>
          <a className="cp-btn cp-solid cp-follow" href={MAKER.follow} target="_blank" rel="noopener" aria-label={`Follow ${MAKER.name} on X`} onClick={() => track('Follow on X')}>
            <svg viewBox="0 0 24 24" width="13" height="13" aria-hidden>
              <path fill="currentColor" d={X_PATH} />
            </svg>
            Follow
          </a>
        </nav>
      </header>

      <section className="cp-hero" id="top">
        <div className="cp-intro">
          <h1>/cool-particles</h1>
          <p className="cp-lede">Name an object and it comes back as a glowing 3D dot cloud that moves, morphs and exports to video.</p>
          <p className="cp-label">Add it with one command, on Node 22 or newer.</p>
          <Command text={INSTALL} what="install" />
          <p className="cp-note">
            <a href={LISTING} target="_blank" rel="noopener" onClick={() => track('Open skills.sh')}>
              View on skills.sh
            </a>
          </p>
          <p className="cp-label">Or download the skill and unzip it into your skills folder.</p>
          <div className="cp-command">
            <code>{UNZIP}</code>
            <a className="cp-btn" href={`${SITE}/cool-particles.zip`} download onClick={() => track('Download zip')}>
              Download
            </a>
          </div>
          <p className="cp-note">Start a new session, then ask for /cool-particles, or $cool-particles in Codex. Rendering needs Bun, and video needs ffmpeg.</p>
        </div>
        <div className="cp-big">
          <Dots model={HERO} fx={['bloom', 'grain']} ground="#06070b" fill pointer onFallback={fallback} />
        </div>
      </section>

      {flat && (
        <p className="cp-warn" role="status">
          This browser could not start fast WebGL2, so the previews are blank. The command and the skill still work.
        </p>
      )}

      <section className="cp-sec" id="make">
        <header>
          <h2>Make your own</h2>
          <p>Pick the object, motion, colours, dots and effects, then paste the command into your agent.</p>
        </header>
        <Maker pick={pick} fallback={fallback} />
      </section>

      <section className="cp-sec" id="examples">
        <header>
          <h2>Examples</h2>
          <p>{models.length} objects and {scenes.length} scenes ship with the skill, all live. Pick one to try it in the maker.</p>
        </header>
        <ul className="cp-wall">
          {ALL.map((model) => (
            <Tile key={model.name} model={model} open={() => open(model.name)} fallback={fallback} />
          ))}
        </ul>
      </section>

      <section className="cp-sec" id="questions">
        <header>
          <h2>Questions</h2>
        </header>
        <dl className="cp-faq">
          {FAQ.map(([q, a]) => (
            <div key={q}>
              <dt>{q}</dt>
              <dd>{a}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="cp-sec" id="more">
        <header>
          <h2>More skills</h2>
        </header>
        <ul className="cp-more">
          <li>
            <a className="cp-other" href={`${HUB}/fun-isometric`} onClick={() => track('Open skill', { skill: 'fun-isometric' })}>
              <img src={funArt} width="640" height="640" alt="" loading="lazy" />
              <strong>/fun-isometric</strong>
              <span>Isometric stickers with a thick outline, looping on real animation keys.</span>
            </a>
          </li>
          <li className="cp-soon">
            <strong>More skills are coming</strong>
            <span>Follow me on X to catch the next one.</span>
            <p>
              <a className="cp-btn cp-solid" href={MAKER.follow} target="_blank" rel="noopener" onClick={() => track('Follow on X')}>
                <svg viewBox="0 0 24 24" width="13" height="13" aria-hidden>
                  <path fill="currentColor" d={X_PATH} />
                </svg>
                Follow on X
              </a>
              <a className="cp-btn" href={HUB} onClick={() => track('Open hub', { from: 'more' })}>
                All skills
              </a>
            </p>
          </li>
        </ul>
      </section>

      {children}

      <footer className="cp-foot">
        <p>
          MIT licensed. Made by <a href="https://www.klvn.dev">Kelvin Adithya</a>.
        </p>
        <p>
          <a href="/" onClick={() => track('Open hub')}>
            More skills
          </a>
          {' · '}
          <a href={REPO} target="_blank" rel="noopener" onClick={() => track('Open GitHub', { from: 'footer' })}>
            Source on GitHub
          </a>
        </p>
      </footer>
    </main>
  )
}
