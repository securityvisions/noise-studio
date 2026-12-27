import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { ExternalLink, LoaderCircle, Pause, Play, Star, Volume2, VolumeX } from 'lucide-react'
import './Player.css'

export type Playable = {
  key: string
  title: string
  subtitle: string
  src?: string
  external?: string
  art: number
  route: string
}

type Options = {
  onPlayed: (item: Playable) => void
  onChange: (item: Playable) => void
  shuffle: boolean
  seconds: number
}

function preview(source?: string) {
  if (!source) return
  try {
    const url = new URL(source, location.href)
    if (url.username || url.password) return
    if (url.origin === location.origin && /^https?:$/.test(url.protocol)) return url.href
    if (
      url.href.startsWith('https://p.scdn.co/mp3-preview/') ||
      url.href.startsWith('https://audio-ssl.itunes.apple.com/itunes-assets/')
    )
      return url.href
  } catch {
    /* Invalid catalog entry. */
  }
}

function release(audio: HTMLAudioElement | null) {
  if (!audio) return
  audio.onplaying = audio.onpause = audio.onerror = audio.onended = null
  audio.onwaiting = audio.ontimeupdate = null
  audio.pause()
  audio.removeAttribute('src')
  audio.load()
}

// Browsers can deliver events from a superseded request after another item
// starts. Detach the old element and ignore stale play() failures.
export function usePlayer(options: Options) {
  const latest = useRef(options)
  useEffect(() => {
    latest.current = options
  }, [options])
  const audio = useRef<HTMLAudioElement | null>(null)
  const local = useRef<string | null>(null)
  const order = useRef<Playable[]>([])
  const cursor = useRef(0)
  const back = useRef<number[]>([])
  const scan = useRef(false)
  const failures = useRef(0)
  const retry = useRef<number | undefined>(undefined)
  const settings = useRef({ volume: 1, muted: false })
  const [current, setCurrent] = useState<Playable | null>(null)
  const [playing, setPlaying] = useState(false)
  const [loading, setLoading] = useState(false)
  const [scanning, setScanning] = useState(false)
  const [error, setError] = useState(false)
  const [gain, setGain] = useState(settings.current)

  function dropLocal() {
    if (local.current) URL.revokeObjectURL(local.current)
    local.current = null
  }
  useEffect(
    () => () => {
      window.clearTimeout(retry.current)
      release(audio.current)
      audio.current = null
      dropLocal()
    },
    [],
  )

  function stopScan() {
    window.clearTimeout(retry.current)
    scan.current = false
    setScanning(false)
  }
  function pause() {
    stopScan()
    audio.current?.pause()
    setPlaying(false)
    setLoading(false)
  }
  function fail(el: HTMLAudioElement, skip = false) {
    if (el !== audio.current || !el.onerror) return
    release(el)
    setError(true)
    setLoading(false)
    setPlaying(false)
    if (skip && scan.current && ++failures.current < Math.min(order.current.length, 3)) {
      retry.current = window.setTimeout(() => move(1), 950)
    } else stopScan()
  }
  function play(el: HTMLAudioElement) {
    setLoading(true)
    el.play().catch((reason: unknown) => {
      if (reason instanceof DOMException && reason.name === 'AbortError') return
      fail(el, reason instanceof DOMException && reason.name === 'NotSupportedError')
    })
  }
  function select(item: Playable) {
    window.clearTimeout(retry.current)
    release(audio.current)
    const el = new Audio()
    el.preload = 'none'
    audio.current = el
    const isFile = !!local.current && item.src === local.current
    const source = isFile ? item.src : preview(item.src)
    setCurrent(item)
    setPlaying(false)
    setError(false)
    if (!isFile) latest.current.onChange(item)
    let heard = false
    el.onplaying = () => {
      failures.current = 0
      setLoading(false)
      setPlaying(true)
      if (!heard && !isFile) latest.current.onPlayed(item)
      heard = true
    }
    el.onwaiting = () => {
      if (!el.paused) setLoading(true)
    }
    el.onpause = () => {
      setPlaying(false)
      setLoading(false)
    }
    el.onerror = () => fail(el, true)
    el.onended = () => {
      if (scan.current) move(1)
      else setPlaying(false)
    }
    el.ontimeupdate = () => {
      if (scan.current && !el.paused && el.currentTime >= Math.max(1, latest.current.seconds)) move(1)
    }
    if (!source) {
      fail(el, true)
      return
    }
    el.volume = settings.current.volume
    el.muted = settings.current.muted
    el.src = source
    play(el)
  }
  function begin(item: Playable, queue: Playable[], scanning: boolean) {
    const index = queue.findIndex((candidate) => candidate.key === item.key)
    order.current = index < 0 ? [item, ...queue] : queue
    cursor.current = Math.max(0, index)
    back.current = []
    failures.current = 0
    scan.current = scanning
    setScanning(scanning)
    select(item)
  }
  function start(item: Playable, queue: Playable[] = [], scanning = false) {
    dropLocal()
    begin(item, queue, scanning)
  }
  function move(direction: number) {
    const queue = order.current
    const size = queue.length
    if (!size) return
    const from = cursor.current
    let index = (from + size + direction) % size
    if (latest.current.shuffle && size > 1) {
      if (direction < 0) index = back.current.pop() ?? index
      else {
        back.current.push(from)
        if (back.current.length > 200) back.current.shift()
        index = (from + 1 + Math.floor(Math.random() * (size - 1))) % size
      }
    }
    cursor.current = index
    select(queue[index]!)
  }
  function toggle() {
    if (playing || loading || scanning) {
      pause()
      return
    }
    const el = audio.current
    if (!el || !current) return
    if (error) select(current)
    else play(el)
  }
  function loadFile(file: File) {
    dropLocal()
    local.current = URL.createObjectURL(file)
    begin(
      {
        key: 'file:' + file.name,
        title: file.name.replace(/\.[^.]+$/, '') || file.name,
        subtitle: 'Noise',
        art: 0,
        route: '',
        src: local.current,
      },
      [],
      false,
    )
  }
  function volume(value: number, muted = false) {
    const el = audio.current
    if (el) {
      el.volume = value
      el.muted = muted
      // Some mobile browsers leave volume control to the OS.
      value = el.volume
    }
    settings.current = { volume: value, muted }
    setGain(settings.current)
  }
  return {
    current,
    playing,
    loading,
    error,
    scanning,
    audio,
    start,
    pause,
    toggle,
    stopScan,
    loadFile,
    next: () => move(1),
    previous: () => move(-1),
    queueSize: order.current.length,
    gain,
    volume,
  }
}

type Controls = ReturnType<typeof usePlayer>
type Props = {
  player: Controls
  liked: boolean
  onLike: () => void
  onInfo: () => void
  locale: 'fa' | 'en'
  fallback: Playable
  queue?: Playable[]
}

function timestamp(seconds: number) {
  return Math.floor(seconds / 60) + ':' + String(Math.floor(seconds % 60)).padStart(2, '0')
}

// Keep media time updates local so the map and catalog don't re-render per tick.
function Timeline({ player, fa }: { player: Controls; fa: boolean }) {
  const [[time, duration], setTime] = useState([0, 0] as [number, number])
  useEffect(() => {
    const audio = player.audio.current
    function update() {
      const length = audio && Number.isFinite(audio.duration) ? audio.duration : 0
      setTime([Math.min(audio?.currentTime || 0, length), length])
    }
    update()
    const events = ['timeupdate', 'loadedmetadata', 'durationchange', 'seeking', 'emptied']
    events.forEach((event) => audio?.addEventListener(event, update))
    return () => events.forEach((event) => audio?.removeEventListener(event, update))
  }, [player.audio, player.current, player.loading, player.error, player.playing])
  function seek(value: number) {
    const audio = player.audio.current
    if (!audio || !duration) return
    audio.currentTime = Math.max(0, Math.min(value, duration))
    setTime([audio.currentTime, duration])
  }
  return (
    <div className="np-time">
      <span>{timestamp(time)}</span>
      <div className="np-track">
        <i style={{ width: duration ? (time / duration) * 100 + '%' : '0%' }} />
        <input
          type="range"
          aria-label={fa ? 'زمان پخش' : 'Seek'}
          disabled={!duration}
          aria-valuetext={timestamp(time) + (fa ? ' از ' : ' of ') + timestamp(duration)}
          min={0}
          max={duration || 1}
          step="any"
          value={time}
          onKeyDown={(event) => {
            if (!['ArrowRight', 'ArrowLeft', 'ArrowDown', 'ArrowUp'].includes(event.key)) return
            event.preventDefault()
            seek(time + (['ArrowRight', 'ArrowUp'].includes(event.key) ? 1 : -1) * (event.shiftKey ? 5 : 1))
          }}
          onChange={(event) => seek(event.currentTarget.valueAsNumber)}
        />
      </div>
      <span>{duration ? '−' + timestamp(Math.ceil(duration - time)) : '–:––'}</span>
    </div>
  )
}

function Skip({ reverse }: { reverse?: boolean }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      width="30"
      height="30"
      fill="currentColor"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinejoin="round"
    >
      <path
        transform={reverse ? 'translate(24 0) scale(-1 1)' : undefined}
        d="M1.5 5.5L11.75 12L1.5 18.5Z M12.25 5.5L22.5 12L12.25 18.5Z"
      />
    </svg>
  )
}

const colors = [
  '#7dbdff',
  '#b4a2ff',
  '#b4a2ff',
  '#5bfab5',
  '#438eff',
  '#81e6f9',
  '#c878ff',
  '#b4a2ff',
  '#9c83ff',
  '#b4a2ff',
  '#52e4ff',
]

export default function Player({ player, locale, liked, onLike, onInfo, fallback, queue = [] }: Props) {
  const fa = locale === 'fa'
  const item = player.current ?? fallback
  const file = item.key.startsWith('file:')
  const [showVolume, setShowVolume] = useState(false)
  const sound = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const { volume, muted } = player.gain
  const quiet = muted || !volume
  const Speaker = quiet ? VolumeX : Volume2
  const source = /^https:\/\//i.test(item.external || '') ? item.external : undefined
  const active = player.loading || player.playing
  useEffect(() => {
    if (!showVolume) return
    panel.current?.querySelector('input')?.focus({ preventScroll: true })
    function outside(event: Event) {
      const el = event.target as Node
      if (!panel.current?.contains(el) && !sound.current?.contains(el)) setShowVolume(false)
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('focusin', outside)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('focusin', outside)
    }
  }, [showVolume])
  function step(next: boolean) {
    if (player.current) return next ? player.next() : player.previous()
    const index = queue.findIndex((row) => row.key === item.key)
    const adjacent = queue[(index + queue.length + (next ? 1 : -1)) % queue.length]
    player.start(adjacent ?? item, queue)
  }
  const canStep = (player.current ? player.queueSize : queue.length) > 1
  return (
    <section
      className={'noise-player' + (player.playing ? ' np-playing' : '')}
      style={{ '--np-light': colors[item.art] ?? colors[0] } as CSSProperties}
      aria-label={fa ? 'پخش‌کننده' : 'Player'}
      dir="ltr"
      onKeyDown={(e) => {
        if (e.key === 'Escape' && showVolume) {
          e.stopPropagation()
          setShowVolume(false)
          sound.current?.focus()
        }
      }}
    >
      <div className={'np-head' + (player.error ? ' np-failed' : '')}>
        <button type="button" className="np-title" title={item.title} disabled={file} onClick={onInfo}>
          <span className="np-record">
            <img alt="" src="/map-media/record.png" />
          </span>
          <span className="np-caption" aria-live="polite">
            <b dir="auto">{item.title}</b>
            <small dir="auto">
              {player.error ? (fa ? 'پخش ممکن نیست' : 'Playback unavailable') : item.subtitle}
            </small>
          </span>
        </button>
        {source ? (
          <a
            href={source}
            rel="noopener noreferrer"
            target="_blank"
            className="np-source"
            aria-label={fa ? 'باز کردن منبع' : 'Open source'}
            title={fa ? 'باز کردن منبع' : 'Open source'}
          >
            <ExternalLink size={20} />
          </a>
        ) : null}
        <div className="np-levels" aria-hidden="true">
          {[0.42, 0.86, 0.56, 1, 0.72, 0.91, 0.39].map((height, i) => (
            <i key={i} style={{ height: height * 100 + '%', animationDelay: -0.19 * i + 's' }} />
          ))}
        </div>
      </div>
      {showVolume ? (
        <div className="np-gain" ref={panel}>
          <button
            type="button"
            aria-label={quiet ? (fa ? 'وصل صدا' : 'Unmute') : fa ? 'قطع صدا' : 'Mute'}
            onClick={() => player.volume(volume || 1, !quiet)}
          >
            <Speaker size={21} />
          </button>
          <input
            type="range"
            min="0"
            max="100"
            value={muted ? 0 : Math.round(volume * 100)}
            aria-label={fa ? 'بلندی صدا' : 'Volume'}
            onChange={(event) => player.volume(event.currentTarget.valueAsNumber / 100)}
          />
          <output>{muted ? 0 : Math.round(volume * 100)}%</output>
        </div>
      ) : (
        <Timeline player={player} fa={fa} />
      )}
      <div className="np-actions">
        <button
          type="button"
          aria-pressed={liked}
          disabled={file}
          onClick={onLike}
          aria-label={
            liked ? (fa ? 'حذف از محبوب‌ها' : 'Remove favorite') : fa ? 'افزودن به محبوب‌ها' : 'Favorite'
          }
        >
          <Star size={26} strokeWidth={1.7} fill={liked ? 'currentColor' : 'none'} />
        </button>
        <button
          type="button"
          disabled={!canStep}
          onClick={() => step(false)}
          aria-label={fa ? 'قبلی' : 'Previous'}
        >
          <Skip reverse />
        </button>
        <button
          type="button"
          aria-label={active ? (fa ? 'توقف' : 'Pause') : fa ? 'پخش' : 'Play'}
          onClick={() => (player.current ? player.toggle() : player.start(item, queue))}
        >
          {player.loading ? (
            <LoaderCircle className="np-spin" size={28} />
          ) : player.playing ? (
            <Pause size={32} fill="currentColor" />
          ) : (
            <Play size={31} fill="currentColor" />
          )}
        </button>
        <button
          type="button"
          disabled={!canStep}
          onClick={() => step(true)}
          aria-label={fa ? 'بعدی' : 'Next'}
        >
          <Skip />
        </button>
        <button
          type="button"
          ref={sound}
          aria-label={fa ? 'تنظیم صدا' : 'Adjust volume'}
          aria-expanded={showVolume}
          onClick={() => setShowVolume((open) => !open)}
        >
          <Speaker size={26} strokeWidth={1.8} />
        </button>
      </div>
      {source && player.error && (
        <a className="np-retry" href={source} target="_blank" rel="noopener noreferrer">
          {fa ? 'شنیدن در منبع' : 'Listen at source'} <ExternalLink size={16} />
        </a>
      )}
    </section>
  )
}
