import {
  Fragment,
  useId,
  type CSSProperties,
  useEffect,
  useMemo,
  useRef,
  useState,
  useLayoutEffect,
} from 'react'
import {
  X,
  ChevronRight,
  Heart,
  Pause,
  Play,
  Scan,
  Plus,
  Minus,
  Radio,
  Search,
  Focus,
  Network,
  ChevronLeft,
  Undo2,
  ArrowUpRight,
} from 'lucide-react'
import { card, norm, type Genre } from './data'
import type { Playable } from './Player'
import { branchCount, families, groupMap, inside, locate, type Group } from './layout'
import { layoutTree, home, fitPath, type View } from './viewport'
import { useCamera } from './useCamera'
import MapLight from './MapLight'
import { sourceFrame } from './light'
import './Explorer.css'

type Props = {
  branch: string | null
  solo: boolean
  navigate: (branch: string | null, solo: boolean, focus?: string) => void
  items: Playable[]
  genres: Genre[]
  selected: Playable | null
  locale: 'fa' | 'en'
  playing: boolean
  scanning: boolean
  liked: boolean
  onSelect: (i: Playable | null) => void
  onDetails: (i: Playable) => void
  onPlay: () => void
  onLike: () => void
  onScan: () => void
}

const wide = [
  [50, 47],
  [10, 29],
  [30, 16],
  [24, 48],
  [12, 76],
  [34, 81],
  [66, 80],
  [88, 73],
  [76, 45],
  [90, 18],
  [64, 16],
]
const tall = [
  [50, 50],
  [15, 11],
  [50, 11],
  [17, 48],
  [24, 82],
  [50, 73],
  [31, 29],
  [76, 82],
  [83, 48],
  [85, 11],
  [65, 30],
]
const colors = [
  '#5ebaff',
  '#ffae6d',
  '#ff94d8',
  '#57e1eb',
  '#61f0ce',
  '#a4dcff',
  '#c68fff',
  '#ff7757',
  '#d7ff9c',
  '#ffdd8f',
  '#75daff',
]
const format = (n: number, fa: boolean) => n.toLocaleString(fa ? 'fa' : 'en')
// Slide a feathered reflection along each curve in the same coordinates as its endpoints.
function LightPath({
  path,
  x,
  y,
  a,
  b,
  tone,
  index,
  still,
  bridge,
}: {
  path: string
  x: number
  y: number
  a: number
  b: number
  tone: string
  index: number
  still?: boolean
  bridge?: boolean
}) {
  const id = 'flow-' + useId().replace(/[^a-z0-9_-]/gi, '')
  const translate = (fraction: number) => [(a - x) * fraction, (b - y) * fraction].join(' ')
  const stroke = 'url(#' + id + ')'
  return (
    <g className="route" fill="none">
      <path d={path} stroke={tone} opacity={bridge ? 0.42 : 0.54} vectorEffect="non-scaling-stroke" />
      {!still && (
        <>
          <defs>
            <linearGradient id={id} gradientUnits="userSpaceOnUse" x1={x} y1={y} x2={a} y2={b}>
              <stop stopColor={tone} stopOpacity="0" />
              <stop offset=".25" stopColor={tone} stopOpacity=".12" />
              <stop offset=".46" stopColor={tone} stopOpacity=".72" />
              <stop offset=".57" stopColor="#f1fbff" />
              <stop offset=".62" stopColor={tone} stopOpacity=".82" />
              <stop offset=".76" stopColor={tone} stopOpacity="0" />
              <animateTransform
                attributeName="gradientTransform"
                type="translate"
                from={translate(-0.78)}
                to={translate(1)}
                begin={-index * 1.71 + 's'}
                dur={4.3 + (index % 5) * 0.43 + 's'}
                repeatCount="indefinite"
              />
            </linearGradient>
          </defs>
          <path className="sheen halo" d={path} stroke={stroke} vectorEffect="non-scaling-stroke" />
          <path className="sheen" d={path} stroke={stroke} vectorEffect="non-scaling-stroke" />
        </>
      )}
    </g>
  )
}

function Art({ id, large = false, hd = false }: { id: number; large?: boolean; hd?: boolean }) {
  const [error, set] = useState(false)
  const still = '/sculpt/' + id + '.png'
  if (!large || error || matchMedia('(prefers-reduced-motion: reduce)').matches)
    return <img draggable={false} alt="" src={large || hd ? still : card(id)} />
  return (
    <video
      key={id}
      muted
      loop
      autoPlay
      playsInline
      poster={still}
      style={{ filter: 'url(#ink)' }}
      disablePictureInPicture
      onError={() => set(true)}
      src={id === 0 ? '/noise/disc-hd.mp4' : '/sculpt/' + id + '.mp4'}
    />
  )
}

function positions(n: number, vertical: boolean) {
  const all = vertical ? tall : wide
  if (!vertical && n <= 3) return [wide[0], [81, 32], [19, 60]].slice(0, n)
  if (n >= 10) return all
  // Small groups grow out on both sides, including the two-node case.
  const order = vertical ? [0, 2, 5, 3, 8, 1, 9, 4, 7, 6, 10] : [0, 8, 3, 2, 6, 5, 10, 1, 7, 9, 4]
  return order.slice(0, n).map((i) => all[i])
}
const pct = (value: number) => value * 100 + '%'
export default function Explorer(p: Props) {
  const { genres: gs, items, selected: s, onSelect, solo } = p
  const fa = p.locale === 'fa'
  const world = useRef<HTMLDivElement>(null)
  const [size, resize] = useState([1000, 500])
  const [w, h] = size
  const compact = w < 650 || w / h < 1.24
  const [q, filter] = useState('')
  const [search, toggle] = useState(false)
  const roots = useMemo(() => groupMap(gs), [gs])
  const stack = useMemo(() => {
    if (!p.branch) return []
    const index = items.findIndex((i) => i.key === p.branch)
    return index < 0 ? [] : locate(index, roots, gs)
  }, [p.branch, items, roots, gs])
  const depth = stack.length

  const [opened, keep] = useState<Group[]>([])
  const branches = useMemo(() => {
    const next = stack.filter((group) => !opened.some((o) => o.anchor === group.anchor))
    return next.length ? [...opened, ...next] : opened
  }, [opened, stack])
  useLayoutEffect(() => {
    if (branches !== opened) keep(branches)
  }, [branches, opened])
  const levels = useMemo(() => [roots, ...branches.map((g) => inside(g, gs))], [roots, branches, gs])
  const childCounts = useMemo(
    () => levels.map((groups) => groups.map((g) => branchCount(g, gs))),
    [levels, gs],
  )
  const links = useMemo(
    () =>
      branches.map((g, k) => {
        const parent = levels.findIndex(
          (groups, i) => i <= k && groups.some((c) => c.anchor === g.anchor && c.indexes.length > 1),
        )
        return { parent, slot: levels[parent].findIndex((c) => c.anchor === g.anchor) }
      }),
    [levels, branches],
  )
  const active = depth ? 1 + branches.findIndex((b) => b.anchor === stack[depth - 1].anchor) : 0
  const slots = useMemo(() => levels.map((groups) => positions(groups.length, compact)), [levels, compact])
  const { frames, bounds } = useMemo(
    () => layoutTree(links, slots, active, solo),
    [links, slots, active, solo],
  )
  const fit = fitPath(bounds)
  const openIsland = (k: number) => p.navigate(k ? items[branches[k - 1].anchor].key : null, false)

  const trail = stack.at(-1)
  const name = (g: Group) => (g.family == null ? items[g.anchor].title : families[g.family][fa ? 2 : 3])
  const camera = useCamera(world, bounds, !!s, search)
  const { view, boost, zoom, fly } = camera
  const memory = useRef(new Map<string, View>())
  const address =
    (compact ? 'portrait:' : 'wide:') + (trail ? items[trail.anchor].key + (solo ? '-solo' : '') : 'root')
  const at = useRef(address)
  useLayoutEffect(() => {
    if (address === at.current) return
    const views = memory.current
    if (views.size >= 40) views.delete(views.keys().next().value!)
    views.set(at.current, camera.target.current)
    at.current = address
    const initial = !depth && branches.length ? fit : home
    fly(!depth ? initial : (views.get(address) ?? initial))
  }, [address])
  useLayoutEffect(() => {
    const ob = new ResizeObserver(([e]) => resize([e.contentRect.width, e.contentRect.height]))
    ob.observe(world.current!)
    return () => ob.disconnect()
  }, [])
  useEffect(() => {
    camera.magnify(1)
  }, [s?.key])
  const visit = (level: number) => {
    const group = stack[level - 1]
    if (level === depth) {
      fly()
      return
    }
    p.navigate(group ? items[group.anchor].key : null, solo && !!group)
  }
  const focus = (i: number) => {
    toggle(false)
    filter('')
    const branch = locate(i, roots, gs).at(-1)
    p.navigate(branch ? items[branch.anchor].key : null, solo, items[i].key)
  }
  const back = () => {
    if (search) toggle(false)
    else if (s) onSelect(null)
    else if (depth) visit(depth - 1)
    else fly()
  }
  function enter(g: Group, level: number) {
    if (search) {
      toggle(false)
      return
    }
    if (level !== active && (g.indexes.length === 1 || g.anchor === stack.at(-1)?.anchor)) {
      openIsland(level)
      return
    }
    if (g.indexes.length > 1 && branches.some((b) => b.anchor === g.anchor) && level === active) {
      keep(branches.filter((b) => !g.indexes.includes(b.anchor)))
      fly()
      return
    }
    if (g.indexes.length === 1) onSelect(items[g.anchor])
    else p.navigate(items[g.anchor].key, solo)
  }
  useEffect(() => {
    const keys = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        back()
        return
      }
      if (search || e.ctrlKey || e.metaKey || (e.target as Element).matches('input,textarea,select')) return
      if (e.key === '+' || e.key === '=') zoom(1.35)
      if (e.key === '-') zoom(1 / 1.35)
      if (e.key === '/') {
        e.preventDefault()
        toggle(true)
      }
      if (e.key === 'Home') {
        e.preventDefault()
        fly()
      }
    }
    addEventListener('keydown', keys)
    return () => removeEventListener('keydown', keys)
  })
  const hits = useMemo(() => {
    if (!search) return []
    const needle = norm(q)
    return items
      .map((i, index) => ({ index, n: [norm(i.title), norm(i.subtitle)] }))
      .filter((t) => t.n.some((v) => v.includes(needle)))
      .sort((a, b) => Number(b.n.includes(needle)) - Number(a.n.includes(needle)))
  }, [q, items, search])
  const point = (level: number, i: number) => {
    const f = frames[level],
      a = slots[level][i]
    return { x: f.x + (f.w * a[0]) / 100, y: f.y + (f.h * a[1]) / 100 }
  }
  const toggleTitle = fa ? (solo ? 'نمای درختی' : 'فقط این شاخه') : solo ? 'Show tree' : 'Isolate branch'
  const Arrow = fa ? ChevronLeft : ChevronRight

  const fitted =
    Math.abs(view.z - fit.z) < 0.001 && Math.abs(view.x - fit.x) + Math.abs(view.y - fit.y) < 0.001
  const reset = () => {
    if (s) camera.magnify(1)
    else fly(fitted ? home : fit)
  }
  const z = view.z
  const count = gs.length
  return (
    <main
      className={
        'explorer family' + (depth ? ' branched' : '') + (solo ? ' solo' : '') + (compact ? ' vertical' : '')
      }
      dir={fa ? 'rtl' : 'ltr'}
    >
      <MapLight
        camera={view}
        source={sourceFrame(frames[active], slots[active], levels[active].length)}
        art={s?.art ?? items[levels[active][0]?.anchor]?.art ?? 0}
        inspecting={!!s}
      />
      <div className="mapbar">
        <button
          aria-label={fa ? 'جست‌وجو در نقشه' : 'Search map'}
          aria-expanded={search}
          onClick={() => toggle(!search)}
        >
          <Search size={16} />
          <span>
            {format(count, fa)} {fa ? 'ژانر' : 'genres'}
          </span>
        </button>
      </div>
      {!depth && branches.length > 0 && !s && (
        <div className="mode">
          <button
            onClick={() => {
              keep([])
              fly()
            }}
          >
            <X size={15} />
            {fa ? 'بستن شاخه‌ها' : 'Collapse all'}
          </button>
        </div>
      )}
      {!!depth && !s && (
        <>
          <nav className="breadcrumbs" aria-label={fa ? 'مسیر روی نقشه' : 'Map path'}>
            <button onClick={() => visit(0)}>{fa ? 'همه' : 'All'}</button>
            {stack.map((g, k) => (
              <Fragment key={items[g.anchor].key}>
                <Arrow size={13} />
                <button
                  title={name(g)}
                  aria-current={k === depth - 1 ? 'location' : undefined}
                  onClick={() => visit(k + 1)}
                >
                  {name(g)}
                </button>
              </Fragment>
            ))}
          </nav>
          <div className="mode">
            <button
              onClick={back}
              className="up"
              title={fa ? 'یک سطح بالاتر' : 'Parent'}
              aria-label={fa ? 'یک سطح بالاتر' : 'Parent'}
            >
              <Undo2 size={16} />
            </button>
            <button
              title={toggleTitle}
              aria-label={toggleTitle}
              aria-pressed={solo}
              onClick={() => p.navigate(p.branch, !solo)}
            >
              {solo ? <Network size={16} /> : <Focus size={16} />}
              <span>{compact && fa ? (solo ? 'درخت' : 'تمرکز') : toggleTitle}</span>
            </button>
          </div>
        </>
      )}
      <div
        ref={world}
        className="space"
        dir="ltr"
        {...camera.events}
        onClick={(e) => {
          if ((e.target as Element).closest('button')) return
          if (search || s) back()
        }}
      >
        <div
          className={z < 0.76 ? 'map-plane distant' : 'map-plane'}
          inert={!!s || search}
          data-zoomed={z > 1.01 || Math.abs(view.y) > 0.015 || Math.abs(view.x) > 0.015}
          style={{
            left: pct(0.5 + view.x - z / 2),
            top: pct(0.5 + view.y - z / 2),
            width: pct(z),
            height: pct(z),
          }}
        >
          {!solo && branches.length > 0 && (
            <svg
              className="bridges"
              width="100%"
              height="100%"
              viewBox="0 0 1000 500"
              preserveAspectRatio="none"
              aria-hidden
            >
              {branches.map((g, k) => {
                const u = point(links[k].parent, links[k].slot),
                  v = point(k + 1, 0)
                const x = u.x * 1000,
                  y = u.y * 500,
                  a = v.x * 1000,
                  b = v.y * 500
                const path =
                  Math.abs(v.y - u.y) > Math.abs(v.x - u.x)
                    ? 'M' +
                      x +
                      ' ' +
                      y +
                      ' C' +
                      x +
                      ' ' +
                      (y * 0.45 + b * 0.55) +
                      ' ' +
                      a +
                      ' ' +
                      (y * 0.75 + b * 0.25) +
                      ' ' +
                      a +
                      ' ' +
                      b
                    : 'M' +
                      x +
                      ' ' +
                      y +
                      ' C' +
                      (x * 0.5 + a * 0.5) +
                      ' ' +
                      y +
                      ' ' +
                      (x * 0.7 + a * 0.3) +
                      ' ' +
                      b +
                      ' ' +
                      a +
                      ' ' +
                      b
                return (
                  <LightPath
                    key={g.anchor}
                    path={path}
                    x={x}
                    y={y}
                    a={a}
                    b={b}
                    tone="#97d4ff"
                    index={k + 2}
                    bridge
                  />
                )
              })}
            </svg>
          )}
          {levels.map((groups, k) => {
            const mini = k !== active
            if (mini && solo) return null
            const f = frames[k]
            const islandSize = Math.min(w * f.w, h * f.h) * z
            const d = compact ? Math.min(w * 0.175, h * 0.126) : Math.min(w * 0.1, h * 0.205)
            const scale = mini ? (compact ? 0.27 : 0.28) : Math.min(f.w, f.h) ** 0.62
            const start = k && !solo ? point(links[k - 1].parent, links[k - 1].slot) : { x: 0.5, y: 0.5 }
            const origin = {
              '--from-x': pct((start.x - f.x) / f.w - 0.5),
              '--from-y': pct((start.y - f.y) / f.h - 0.5),
            }
            const style = {
              ...origin,
              left: pct(f.x),
              top: pct(f.y),
              width: pct(f.w),
              height: pct(f.h),
              '--island-width': w * f.w * z + 'px',
            } as CSSProperties
            return (
              <section
                key={k ? items[branches[k - 1].anchor].key : 'root'}
                style={style}
                className={
                  'constellation' +
                  (mini ? ' mini' : ' active') +
                  (k ? ' sprout' : '') +
                  (mini && islandSize < 112 ? ' tiny' : '') +
                  (mini && z > 2.2 ? ' enlarged' : '')
                }
                aria-label={k ? name(branches[k - 1]) : fa ? 'همهٔ ژانرها' : 'All genres'}
              >
                <svg width="100%" height="100%" viewBox="0 0 1000 500" preserveAspectRatio="none" aria-hidden>
                  {groups.slice(1).map((g, i) => {
                    const [a, b] = slots[k][i + 1],
                      x = a * 10,
                      y = b * 5,
                      cy = slots[k][0][1] * 5
                    const path =
                      'M500 ' +
                      cy +
                      ' C ' +
                      (x * 0.55 + 225) +
                      ' ' +
                      (cy + (i % 2 ? -36 : 36)) +
                      ' ' +
                      (x * 0.6 + 200) +
                      ' ' +
                      y +
                      ' ' +
                      x +
                      ' ' +
                      y
                    return (
                      <LightPath
                        key={g.anchor}
                        path={path}
                        x={500}
                        y={cy}
                        a={x}
                        b={y}
                        tone={colors[g.family ?? i]}
                        index={i}
                        still={mini}
                      />
                    )
                  })}
                </svg>
                {groups.map((g, i) => {
                  const [x, y] = slots[k][i],
                    item = items[g.anchor],
                    art = g.family == null ? item.art : families[g.family][1]
                  const children = childCounts[k][i]
                  const unit = fa ? 'زیرشاخه' : children === 1 ? 'branch' : 'branches'
                  const picked = children > 0 && links.some((l) => l.parent === k && l.slot === i)
                  const size = d * scale * (i === 0 ? (compact ? 1.68 : 2.12) : 1) * z
                  const diameter = mini
                    ? Math.max(7, Math.min(size, islandSize * (i ? 0.14 : 0.24)))
                    : Math.max(25, size)
                  const hint = picked
                    ? fa
                      ? mini
                        ? 'بازگشت به '
                        : 'بستن شاخهٔ '
                      : mini
                        ? 'Return to '
                        : 'Collapse '
                    : children > 0
                      ? fa
                        ? 'باز کردن شاخهٔ '
                        : 'Expand '
                      : fa
                        ? 'نمای نزدیک '
                        : 'View '
                  return (
                    <button
                      key={item.key}
                      onClick={() => enter(g, k)}
                      title={hint + name(g)}
                      aria-label={
                        hint + name(g) + (children ? ' · ' + format(children, fa) + ' ' + unit : '')
                      }
                      data-children={children || undefined}
                      aria-expanded={children ? picked : undefined}
                      className={
                        'gem ' + (!i ? (art === 0 ? 'core disc' : 'core') : '') + (picked ? ' picked' : '')
                      }
                      style={
                        {
                          left: x + '%',
                          top: y + '%',
                          width: diameter,
                          height: diameter,
                          '--edge-width':
                            Math.max(78, (2 * Math.min(x, 100 - x) * f.w * w * z) / 100 - 20) + 'px',
                        } as CSSProperties
                      }
                    >
                      <Art id={art} large={!i && !mini && !s} hd={diameter * devicePixelRatio > 255} />
                      <div className="caption">
                        <span dir="auto">{name(g)}</span>
                        {children > 0 && (
                          <small dir={fa ? 'rtl' : 'ltr'}>
                            {picked ? <Minus size={12} /> : <Plus size={12} />}
                            {format(children, fa)} <em>{unit}</em>
                          </small>
                        )}
                      </div>
                    </button>
                  )
                })}
                {mini && (
                  <button className="island-back" onClick={() => openIsland(k)}>
                    <Undo2 size={12} />
                    {k ? name(branches[k - 1]) : fa ? 'همهٔ ژانرها' : 'All genres'}
                  </button>
                )}
              </section>
            )
          })}
        </div>
        {s && (
          <div className="inspect">
            <article key={s.key} onClick={(e) => e.stopPropagation()} dir={fa ? 'rtl' : 'ltr'}>
              <button className="dismiss" aria-label={fa ? 'بستن' : 'Close'} onClick={back}>
                <X />
              </button>
              <div className="model" style={{ transform: 'scale(' + boost + ')' }}>
                <Art id={s.art} large />
              </div>
              <div className="inspect-panel">
                <button onClick={p.onPlay} aria-label={fa ? 'پخش یا توقف' : 'Play or pause'}>
                  {p.playing ? <Pause fill="currentColor" /> : <Play fill="currentColor" />}
                </button>
                <button onClick={() => p.onDetails(s)}>
                  <strong dir="auto">
                    {s.title} <ArrowUpRight size={16} />
                  </strong>
                  <span dir="auto">{s.subtitle}</span>
                </button>
                <button aria-label={fa ? 'محبوب‌ها' : 'Favorite'} aria-pressed={p.liked} onClick={p.onLike}>
                  <Heart fill={p.liked ? 'currentColor' : 'none'} />
                </button>
              </div>
            </article>
          </div>
        )}
      </div>
      <div className="maptools" dir="ltr">
        <div>
          <button onClick={() => zoom(1 / 1.35)} aria-label={fa ? 'کوچک‌نمایی' : 'Zoom out'}>
            <Minus />
          </button>
          <button
            onClick={reset}
            title={fa ? (fitted && depth > 1 ? 'نمای شاخه' : 'نمای کامل مسیر') : 'Fit path'}
            aria-label={fa ? 'نمای کامل' : 'Reset'}
          >
            <Scan />
          </button>
          <button onClick={() => zoom(1.35)} aria-label={fa ? 'بزرگ‌نمایی' : 'Zoom in'}>
            <Plus />
          </button>
        </div>
        <button className="scan" aria-pressed={p.scanning} onClick={p.onScan}>
          <Radio /> {fa ? 'پیمایش خودکار' : 'Auto scan'}
        </button>
      </div>
      {search && (
        <div className="finder">
          <label>
            <Search />
            <input
              autoFocus
              value={q}
              onChange={(e) => filter(e.target.value)}
              placeholder={fa ? 'ژانر را روی نقشه پیدا کن' : 'Find on map'}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && hits.length) focus(hits[0].index)
              }}
            />
            <button onClick={() => toggle(false)} aria-label={fa ? 'بستن' : 'Close'}>
              <X />
            </button>
          </label>
          <section>
            {hits.slice(0, 60).map(({ index }) => (
              <button key={items[index].key} onClick={() => focus(index)}>
                <img alt="" src={card(items[index].art)} />
                <b dir="auto">{items[index].title}</b>
                <small dir="auto">{items[index].subtitle}</small>
              </button>
            ))}
            {!hits.length && <p>{fa ? 'ژانری پیدا نشد' : 'No matches'}</p>}
          </section>
        </div>
      )}
    </main>
  )
}
