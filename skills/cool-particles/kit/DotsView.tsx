import { useEffect, useRef, type CSSProperties } from 'react'
import { play, type Model, type Playback, type PlayOptions, type Style } from './dots'

export type DotsProps = Omit<PlayOptions, 'style'> & {
  model: Model
  /** 'round' 'square' 'cross' 'ring' or 'glyph', `style` stays the canvas's CSS */
  dotStyle?: Style
  className?: string
  style?: CSSProperties
  /** read by screen readers, the model's name when left out */
  label?: string
}

// a misspelt option logs and leaves the page standing, a throw inside an effect would unmount the app
const attempt = (run: () => void) => {
  try {
    run()
  } catch (error) {
    console.error('cool-particles:', error)
  }
}

/** a playing dot cloud that fills its box; give the box a size */
export function Dots({ model, motion, palette, dotStyle, fx, view, ground, fill, dot, fit, shared, pointer, speed, poster, onFallback, className, style, label }: DotsProps) {
  const ref = useRef<HTMLCanvasElement>(null)
  const player = useRef<Playback>(null)
  // arrays and callbacks change identity every render, so they never restart the player on their own
  // undefined keeps the model's own effects, an empty list turns them off
  const effects = fx?.join()
  const fallback = useRef(onFallback)
  const options = useRef<PlayOptions>({})
  // declared first, so the two effects below always read this render's props
  useEffect(() => {
    fallback.current = onFallback
    options.current = {
      motion, palette, style: dotStyle, view, ground, fill, dot, fit, shared, pointer, speed, poster,
      fx: effects === undefined ? undefined : (effects.split(',').filter(Boolean) as PlayOptions['fx']),
      onFallback: () => fallback.current?.(),
    }
  })
  useEffect(() => {
    attempt(() => {
      player.current = play(ref.current!, model, options.current)
    })
    return () => {
      player.current?.()
      player.current = null
    }
  }, [model, shared, poster])
  // a new look updates the running player, so nothing rebuilds or restarts; a first try that threw starts here
  useEffect(() => {
    attempt(() => {
      if (player.current) player.current.set(options.current)
      else player.current = play(ref.current!, model, options.current)
    })
  }, [motion, palette, dotStyle, effects, view, ground, fill, dot, fit, pointer, speed])
  // a canvas keeps its first context type, so switching `shared` needs a fresh element
  return <canvas key={shared ? 'shared' : 'own'} ref={ref} className={className} role="img" aria-label={label ?? model.name} style={{ display: 'block', width: '100%', height: '100%', ...style }} />
}
