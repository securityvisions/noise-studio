import { useState, useRef, useEffect, useMemo } from 'react'
import {
  ArrowRight,
  ArrowLeft,
  Heart,
  Play,
  Pause,
  Radio,
  LocateFixed,
  Trash2,
  Search,
  X,
  Plus,
  Minus,
  ChevronDown,
} from 'lucide-react'
import { type Playable, usePlayer } from './Player'
import { card, genre, json, norm, track, type Track, type Genre, type Page, type Locale } from './data'

export type CatalogProps = {
  path: string
  query: string
  locale: Locale
  genres: Genre[]
  byId: Map<number, Genre>
  items: Playable[]
  favorites: string[]
  recent: string[]
  player: ReturnType<typeof usePlayer>
  like: (k: string) => void
  go: (url: string, replace?: boolean) => void
  clear: () => void
  back: () => void
  follow: boolean
}
type Artwork = { url: string; link: string; credit: string }
const pictures = new Map<string, Artwork>()
function Cover({ item }: { item: Playable }) {
  const ref = useRef<HTMLSpanElement>(null)
  const [img, set] = useState(pictures.get(item.key))
  const [failed, fail] = useState(false)
  useEffect(() => {
    if (!item.key.includes('.') || img) return
    const c = new AbortController()
    const io = new IntersectionObserver((entries) => {
      if (!entries[0].isIntersecting) return
      io.disconnect()
      json<Artwork>('artwork?kind=artist&key=' + item.key, c.signal)
        .then((a) => {
          if (!a?.url?.startsWith('https://') || !a.link?.startsWith('https://')) return
          if (pictures.size >= 250) pictures.clear()
          pictures.set(item.key, a)
          set(a)
        })
        .catch(() => {})
    })
    io.observe(ref.current!)
    return () => {
      io.disconnect()
      c.abort()
    }
  }, [item.key, img])
  return (
    <span className="cover" ref={ref}>
      {img && !failed ? (
        <a href={img.link} title={img.credit} target="_blank" rel="noreferrer">
          <img alt={img.credit} src={img.url} onError={() => fail(true)} />
        </a>
      ) : item.key.includes('.') ? (
        <span>
          {item.title
            .split(' ')
            .slice(0, 2)
            .map((s) => s[0])
            .join('')}
        </span>
      ) : (
        <img alt="" src={card(item.art)} />
      )}
    </span>
  )
}
function useDetails(path: string, query: string, keys: string[]) {
  const [page, put] = useState<Page>()
  const [state, set] = useState('idle')
  const [nonce, reload] = useState(0)
  const endpoint =
    path === '/search'
      ? query
        ? 'search?q=' + encodeURIComponent(query)
        : ''
      : path.startsWith('/genres/') || path.startsWith('/artists/')
        ? path.slice(1)
        : ''
  const ids = keys.filter((k) => k.includes('.')).join(',')
  useEffect(() => {
    put(undefined)
    if (!endpoint && !ids) {
      set('idle')
      return
    }
    const c = new AbortController()
    set('loading')
    const timer = setTimeout(
      async () => {
        try {
          if (endpoint) {
            put(await json<Page>('catalog/' + endpoint, c.signal))
          } else {
            const tracks: Track[] = [],
              all = ids.split(',')
            for (let i = 0; i < all.length; i += 80) {
              const r = await json<{ items: { track: Track }[] }>('tracks/resolve', c.signal, {
                keys: all.slice(i, i + 80),
              })
              tracks.push(...r.items.map((t) => t.track).filter(Boolean))
            }
            put({ tracks, related: [] })
          }
          if (!c.signal.aborted) set('ready')
        } catch {
          if (!c.signal.aborted) set('error')
        }
      },
      path === '/search' ? 260 : 0,
    )
    return () => {
      clearTimeout(timer)
      c.abort()
    }
  }, [endpoint, ids, nonce, path])
  return { page, state, retry: () => reload((n) => n + 1) }
}

export function Catalog(p: CatalogProps) {
  const { path, query, go, locale, items, genres, byId, player, favorites } = p
  const fa = locale === 'fa',
    tr = (a: string, b: string) => (fa ? a : b)
  const [max, more] = useState(48)
  const [az, sort] = useState(false)
  const keys = path === '/favorites' ? favorites : path === '/history' ? p.recent : []
  const { page, state, retry } = useDetails(path, query.trim(), keys)
  const artist = path.startsWith('/artists/'),
    detail = path.startsWith('/genres/'),
    search = path === '/search'
  const base = detail ? byId.get(+path.slice(8)) : undefined
  const parent = base ? genre(base, locale) : undefined
  const tracks = useMemo(() => page?.tracks.map((t) => track(t, byId)) || [], [page, byId])
  const rows = useMemo(() => {
    if (detail) return tracks
    if (artist) return tracks.filter((_, i) => page?.tracks[i].variant === 'song')
    if (search) {
      const k = norm(query)
      const local = k
        ? items.filter((g, i) => norm(g.title + ' ' + g.subtitle + ' ' + genres[i].name).includes(k))
        : []
      const rank = (g: Playable) =>
        [g.title, g.subtitle]
          .map(norm)
          .reduce((n, s) => Math.min(n, s === k ? 0 : s.startsWith(k) ? 1 : 2), 2)
      const sorted = local.sort((a, b) => rank(a) - rank(b))
      return [...sorted.filter((i) => rank(i) === 0), ...tracks, ...sorted.filter((i) => rank(i) !== 0)]
    }
    if (path === '/favorites' || path === '/history') {
      const lookup = new Map([...items, ...tracks].map((i) => [i.key, i]))
      return keys.map((k) => lookup.get(k)).filter((t): t is Playable => !!t)
    }
    const data = path === '/iran' ? items.filter((_, i) => /persian|iranian/i.test(genres[i].name)) : items
    return az ? [...data].sort((a, b) => a.title.localeCompare(b.title, locale)) : data
  }, [items, tracks, artist, detail, search, query, az, path, locale, genres, keys, page])
  const related = artist
    ? tracks.filter((_, i) => page?.tracks[i].variant === 'artist')
    : page?.related
        .map((id) => byId.get(id))
        .filter((g): g is Genre => !!g)
        .map((g) => genre(g, locale)) || []
  const title =
    parent?.title ||
    (artist
      ? rows[0]?.title
      : path === '/favorites'
        ? tr('محبوب‌ها', 'Favorites')
        : path === '/history'
          ? tr('تاریخچه', 'History')
          : search
            ? tr('جست‌وجو', 'Search')
            : path === '/iran'
              ? tr('موسیقی ایران', 'Iranian music')
              : tr('فهرست ژانرها', 'Genres'))
  const Back = fa ? ArrowRight : ArrowLeft
  const container = useRef<HTMLElement>(null)
  useEffect(() => {
    more(48)
    container.current?.scrollTo(0, 0)
  }, [query, path, az])
  const active = player.current?.key
  useEffect(() => {
    if (!active || !p.follow || !player.scanning) return
    const n = rows.findIndex((t) => t.key === active)
    if (n < 0) return
    more((v) => Math.max(v, n + 1))
    const timer = setTimeout(
      () => container.current?.querySelector('.row.playing')?.scrollIntoView({ block: 'nearest' }),
      40,
    )
    return () => clearTimeout(timer)
  }, [active, player.scanning, p.follow])
  function row(item: Playable, queue: Playable[]) {
    const song = artist && queue === rows
    const id = Number(item.key.split('.')[0])
    const route = song ? '/genres/' + id : item.route
    const parentGenre = byId.get(id)
    const on = active === item.key && (player.playing || player.loading)
    const loved = favorites.includes(item.key)
    return (
      <article className={'row' + (on ? ' playing' : '')} key={item.key}>
        {path === '/iran' ? (
          <button
            className="preview-art"
            aria-label={item.title}
            onClick={() => go('/map?from=iran&focus=' + item.key)}
          >
            <Cover item={item} />
          </button>
        ) : (
          <Cover item={item} />
        )}
        <a
          href={route}
          onClick={(e) => {
            if (e.ctrlKey || e.metaKey) return
            e.preventDefault()
            go(route)
          }}
          className="row-info"
        >
          <b dir="auto">{song ? item.subtitle : item.title}</b>
          <small dir="auto">{song && parentGenre ? genre(parentGenre, locale).title : item.subtitle}</small>
        </a>
        <button
          className="circle save"
          aria-label={tr('محبوب‌ها', 'Favorite') + ' ' + item.title}
          aria-pressed={loved}
          onClick={() => p.like(item.key)}
        >
          <Heart fill={loved ? 'currentColor' : 'none'} />
        </button>
        <button
          className="circle start"
          aria-label={(on ? tr('توقف', 'Pause') : tr('پخش', 'Play')) + ' ' + item.title}
          onClick={() => (on ? player.pause() : player.start(item, queue))}
        >
          {on ? <Pause /> : <Play />}
        </button>
      </article>
    )
  }
  const number = (n: number) => n.toLocaleString(fa ? 'fa-IR' : 'en-US')
  const scan = () => (player.scanning ? player.pause() : player.start(rows[0], rows, true))
  return (
    <main className={path === '/iran' ? 'catalog iran' : 'catalog'} ref={container}>
      <section className="library">
        <div className="lib-head">
          {(detail || artist || search) && (
            <button className="circle" onClick={p.back} aria-label={tr('بازگشت', 'Back')}>
              <Back />
            </button>
          )}
          {parent && <img src={card(parent.art)} width="72" alt="" />}
          <div>
            <h1 dir="auto">{title}</h1>
            <small>
              {parent && (
                <>
                  <bdi>{parent.subtitle}</bdi> ·{' '}
                </>
              )}
              {rows.length > 0 &&
                number(rows.length) +
                  ' ' +
                  (detail ? tr('هنرمند', 'artists') : artist ? tr('قطعه', 'tracks') : tr('مورد', 'results'))}
            </small>
          </div>
          {path === '/history' && !!keys.length && (
            <button className="circle" onClick={p.clear} aria-label={tr('پاک کردن', 'Clear')}>
              <Trash2 />
            </button>
          )}
          {['/list', '/iran'].includes(path) && (
            <button className="sort" onClick={() => sort(!az)}>
              {az ? tr('الفبایی', 'A to Z') : tr('محبوب‌ترین', 'Popular')} <ChevronDown size={16} />
            </button>
          )}
          {rows.length > 0 && (
            <button className="primary" onClick={scan}>
              <Radio size={19} />
              {player.scanning ? tr('توقف', 'Stop') : tr('پیمایش خودکار', 'Scan')}
            </button>
          )}
        </div>
        {search && (
          <div className="searchbox">
            <Search />
            <input
              autoFocus
              type="search"
              maxLength={100}
              value={query}
              dir="auto"
              aria-label={title}
              placeholder={tr('ژانر، هنرمند یا قطعه', 'Genre, artist or track')}
              onChange={(e) => go('/search?q=' + encodeURIComponent(e.target.value), true)}
            />
            {query && (
              <button onClick={() => go('/search', true)} aria-label={tr('پاک کردن', 'Clear')}>
                <X />
              </button>
            )}
          </div>
        )}
        {artist && page?.related.length ? (
          <div className="tags">
            {page.related.map((id) => {
              const g = byId.get(id)
              return (
                g && (
                  <button key={id} onClick={() => go('/genres/' + id)}>
                    {genre(g, locale).title}
                  </button>
                )
              )
            })}
          </div>
        ) : null}
        {state === 'loading' && <div className="line" role="status" aria-label="Loading" />}
        {state === 'error' && (
          <button className="notice" onClick={retry}>
            {tr('ارتباط برقرار نشد. تلاش دوباره', 'Could not connect. Retry')}
          </button>
        )}
        {state !== 'error' && state !== 'loading' && !rows.length && (!search || query.trim()) && (
          <p className="empty">
            {search
              ? tr('چیزی پیدا نشد.', 'No results.')
              : path === '/favorites'
                ? tr(
                    'با قلب کنار هر ژانر یا قطعه، اون رو اینجا نگه دار.',
                    'Use the heart to save favorites here.',
                  )
                : path === '/history'
                  ? tr('هنوز چیزی پخش نکردی.', 'No recent plays.')
                  : tr('موردی پیدا نشد.', 'No items found.')}
          </p>
        )}
        {search && !query && (
          <div className="tags">
            {['House', 'پاپ فارسی', 'Ambient', 'Jazz', 'Techno'].map((q) => (
              <button key={q} onClick={() => go('/search?q=' + encodeURIComponent(q), true)}>
                {q}
              </button>
            ))}
          </div>
        )}
        <div className="grid">{rows.slice(0, max).map((i) => row(i, rows))}</div>
        {max < rows.length && (
          <button className="primary more" onClick={() => more(max + 72)}>
            {tr('نمایش بیشتر', 'Show more')}
          </button>
        )}
        {related.length > 0 && (
          <>
            <h2>
              {artist ? tr('هنرمندهای مشابه', 'Similar artists') : tr('ژانرهای مرتبط', 'Related genres')}
            </h2>
            <div className="grid">{related.map((i) => row(i, related))}</div>
          </>
        )}
      </section>
    </main>
  )
}

// Use the actual coordinates with a small vertical collision adjustment.
// Render only the visible region of the very tall dataset.
export function Atlas(p: CatalogProps) {
  const { genres, items, player, go, locale } = p
  const fa = locale === 'fa',
    pane = useRef<HTMLDivElement>(null)
  const [z, zoom] = useState(1),
    [view, set] = useState({ x: 0, y: 0, w: 0, h: 0 })
  const drag = useRef<number[]>([])
  const points = useMemo(() => {
    const rows = Array.from({ length: 32 }, () => -100)
    return genres
      .map((g, i) => ({ x: g.left * 2.4, y: g.top * 2.6, i }))
      .sort((a, b) => a.y - b.y)
      .map((pt) => {
        const c = Math.floor(pt.x / 130)
        pt.y = Math.max(pt.y, Math.max(...rows.slice(Math.max(0, c - 1), c + 2)) + 50)
        rows[c] = pt.y
        return pt
      })
  }, [genres])
  function read() {
    const e = pane.current!
    set({ x: e.scrollLeft, y: e.scrollTop, w: e.clientWidth, h: e.clientHeight })
  }
  function center() {
    const p =
      points.find((pt) => items[pt.i].key === player.current?.key?.split('.')[0]) ||
      points.find((pt) => pt.i === 0)
    const e = pane.current!
    if (p) e.scrollTo((p.x + 110) * z - e.clientWidth / 2, (p.y + 70) * z - e.clientHeight / 2)
    read()
  }
  useEffect(() => {
    center()
    window.addEventListener('resize', read)
    return () => window.removeEventListener('resize', read)
  }, [z, points])
  useEffect(() => {
    if (p.follow && player.scanning) center()
  }, [player.current, p.follow, player.scanning])
  const visible = points.filter(
    (t) =>
      t.y * z > view.y - 200 &&
      t.y * z < view.y + view.h + 120 &&
      t.x * z > view.x - 290 &&
      t.x * z < view.x + view.w + 60,
  )
  return (
    <main className="atlas">
      <div className="atlas-bar">
        <button onClick={() => go('/map')}>{fa ? 'نقشهٔ سه‌بعدی' : '3D map'}</button>
        <button aria-label="−" onClick={() => zoom(Math.max(0.6, z - 0.2))}>
          <Minus />
        </button>
        <button onClick={center} aria-label={fa ? 'تمرکز' : 'Center'}>
          <LocateFixed />
        </button>
        <button aria-label="+" onClick={() => zoom(Math.min(1.7, z + 0.2))}>
          <Plus />
        </button>
        <button
          onClick={() =>
            player.scanning
              ? player.pause()
              : player.start(items[visible[Math.floor(visible.length / 2)]?.i || 0], items, true)
          }
        >
          <Radio />
          {player.scanning ? (fa ? 'توقف' : 'Stop') : fa ? 'پیمایش' : 'Scan'}
        </button>
      </div>
      <div
        ref={pane}
        className="chart"
        dir="ltr"
        onScroll={read}
        onPointerDown={(e) => {
          if (e.pointerType !== 'mouse' || (e.target as Element).closest('button')) return
          const el = e.currentTarget
          el.setPointerCapture(e.pointerId)
          drag.current = [e.clientX, e.clientY, el.scrollLeft, el.scrollTop]
        }}
        onPointerMove={(e) => {
          if (!e.currentTarget.hasPointerCapture(e.pointerId) || !drag.current.length) return
          const [x, y, l, t] = drag.current
          e.currentTarget.scrollTo(l + x - e.clientX, t + y - e.clientY)
        }}
        onLostPointerCapture={() => (drag.current = [])}
      >
        <div style={{ width: 3900 * z, height: ((points.at(-1)?.y || 0) + 400) * z, position: 'relative' }}>
          {visible.map(({ x, y, i }) => (
            <div
              key={i}
              className="point"
              style={{
                left: (x + 25) * z,
                top: (y + 40) * z,
                transform: 'scale(' + z + ')',
                color: '#' + genres[i].color,
              }}
            >
              <button onClick={() => player.start(items[i], items)} aria-label={'Play ' + items[i].title}>
                <Play size={14} />
              </button>
              <button dir="auto" onClick={() => go(items[i].route)}>
                {items[i].title}
              </button>
            </div>
          ))}
        </div>
      </div>
    </main>
  )
}
