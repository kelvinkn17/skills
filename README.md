# Animation skills for Claude Code and Codex

[![skills.sh](https://www.skills.sh/b/kelvinkn17/skills)](https://www.skills.sh/kelvinkn17/skills)

Two free, MIT licensed agent skills. Your agent draws the graphic, animates it and hands you code or transparent video.
Each lives in `skills/<name>/` with its `SKILL.md` and everything it runs.

| You want | Skill |
| --- | --- |
| A glowing 3D particle hero, a particle logo, a morphing point cloud | [cool-particles](skills/cool-particles). [Try the generator](https://skills.klvn.dev/cool-particles) |
| Animated icons for onboarding, empty states and feature cards, without After Effects | [fun-isometric](skills/fun-isometric). [Try the generator](https://skills.klvn.dev/fun-isometric) |

fun-isometric is heavily inspired by the stickers in [Slush](https://slush.app).

## Install

```sh
npx skills add kelvinkn17/skills@cool-particles
npx skills add kelvinkn17/skills@fun-isometric
```

It needs Node 22 or newer. The CLI asks which agents to add it to (Claude Code, Codex, Cursor and more) and whether it goes in
every project. Start a new session, then ask for `/cool-particles` or `/fun-isometric`. In Codex it's `$cool-particles` or `$fun-isometric`.

The site publishes an [agent-skills index](https://skills.klvn.dev/.well-known/agent-skills/index.json), so this offers both:

```sh
npx skills add https://skills.klvn.dev
```

Or download [cool-particles.zip](https://skills.klvn.dev/cool-particles/cool-particles.zip) or
[fun-isometric.zip](https://skills.klvn.dev/fun-isometric/fun-isometric.zip) and unzip it into your skills folder:

```sh
unzip cool-particles.zip -d ~/.claude/skills
```

As Claude Code plugins they show up as `/cool-particles:cool-particles` and `/fun-isometric:fun-isometric`:

```
/plugin marketplace add kelvinkn17/skills
/plugin install cool-particles@kelvinkn17-skills
/plugin install fun-isometric@kelvinkn17-skills
```

## cool-particles

```
/cool-particles a rocket launching
/cool-particles a gem morphing into a globe, palette ember, style glyph, fx bloom trails
```

It draws the object with a small set of pen calls, then lights it, hides what's behind it and moves it on a seamless loop. There
are six palettes (or your brand colours), five dot styles, seven effects and nine motions, including one shape morphing into
another. It also builds clouds from text, SVG paths, logos and `.glb` meshes. It doesn't draw people.

What you get back is a model file that plays live in a web page with no dependencies (a React component ships with the kit) or
exports to looping alpha video. Live playback needs WebGL2. Checks and video export need [Bun](https://bun.sh) and ffmpeg;
Playwright's Chromium installs itself on first use.

## fun-isometric

```
/fun-isometric a pen scribbling on a square pad
/fun-isometric a mailbox, motion jolt, colours brand #2b6cff, facing top left
```

It draws the object as flat slabs with a thick outline, rigs each part where it would hinge, and moves it on keyframe presets
(hop, toss, wiggle, clasp, drift and more) interpolated the way lottie-web plays After Effects keys. Colours are roles, so a brand
colour, one colour or a hue shift repaints a sticker and keeps what each part means.

What you get back is an icon module that plays live on canvas (a React component ships with the kit) or exports to looping alpha
video. Rendering and checks need [Bun](https://bun.sh) and, for video, ffmpeg; Playwright's Chromium installs itself on first use.

fun-isometric is heavily inspired by the stickers in [Slush](https://slush.app).

## License

MIT
