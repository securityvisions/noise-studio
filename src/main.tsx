import { useEffect, useState, useMemo } from 'react'
import { createRoot } from 'react-dom/client'
import { Search, SlidersHorizontal } from 'lucide-react'
import './style.css'
import Welcome from './Welcome'
import MapView from './Explorer'
import Player, { type Playable, usePlayer } from './Player'
import { defaults, Modal, Invite, Preferences } from './Dialog'
import { Atlas, Catalog } from './Catalog'
import { useSaved, json, genre, seeds, type Genre, type Locale } from './data'

const links = [
  ['/map', 'نقشه', 'Map'],
  ['/list', 'فهرست', 'Genres'],
  ['/iran', 'ایران', 'Iran'],
  ['/favorites', 'محبوب‌ها', 'Favorites'],
  ['/history', 'تاریخچه', 'History'],
]
const currentUrl = () => location.pathname + location.search
function App() {
  const [url, setUrl] = useState(currentUrl)
  const [locale, language] = useSaved<Locale>('studio-locale', 'fa')
  const [settings, update] = useSaved('studio-settings', defaults)
  const [favorites, setFavorites] = useSaved<string[]>('favorites', [])
  const [recent, setRecent] = useSaved<string[]>('history', [])
  const [panel, show] = useState('')
  const [selection, select] = useState<string | null>(null)
  const [genres, put] = useState<Genre[]>([])
  const [failed, fail] = useState(false)
  const [retry, again] = useState(0)
  const fa = locale === 'fa'
  const path = url.split('?')[0].replace(/\/$/, '') || '/'
  const params = new URLSearchParams(url.split('?')[1])
  useEffect(() => {
    if (path === '/map') select(new URLSearchParams(url.split('?')[1]).get('focus'))
  }, [url, path])
  const map = path === '/map',
    atlas = map && params.has('all'),
    welcome = path === '/'
  const byId = useMemo(() => new Map(genres.map((g) => [g.id, g])), [genres])
  const items = useMemo(() => genres.map((g) => genre(g, locale)), [genres, locale])
  const nodes = useMemo(() => seeds.map((s) => genre(byId.get(s.id) ?? s, locale)), [byId, locale])
  const queue = useMemo(
    () => [...nodes, ...items.filter((i) => !nodes.some((n) => n.key === i.key))],
    [nodes, items],
  )
  const selected = nodes.find((i) => i.key === selection) ?? items.find((i) => i.key === selection) ?? null
  const player = usePlayer({
    shuffle: settings.shuffle,
    seconds: settings.seconds,
    onPlayed: (item) => setRecent((r) => [item.key, ...r.filter((k) => k !== item.key)].slice(0, 500)),
    onChange: (item) => {
      if (map && !atlas && settings.follow && !item.key.includes('.')) select(item.key)
    },
  })
  function like(k: string) {
    setFavorites((f) => (f.includes(k) ? f.filter((i) => i !== k) : [k, ...f].slice(0, 2000)))
  }
  const contextGenre = byId.get(+(path.match(/^\/(?:artists|genres)\/(\d+)/)?.[1] ?? -1))
  const fallback = selected || (contextGenre ? genre(contextGenre, locale) : nodes[0])
  const now = player.current || fallback
  function go(next: string, replace = false) {
    if (next === '/') player.pause()
    if (!replace && next !== url) history.pushState({ noise: true }, '', next)
    else if (replace) history.replaceState(history.state, '', next)
    if (!replace) select(null)
    show('')
    setUrl(currentUrl())
  }
  const back = () => (history.state?.noise ? history.back() : go('/map', true))
  useEffect(() => {
    function pop() {
      setUrl(currentUrl())
      select(null)
      show('')
    }
    addEventListener('popstate', pop)
    return () => removeEventListener('popstate', pop)
  }, [])
  useEffect(() => {
    if (welcome) player.pause()
    document.documentElement.lang = locale
    document.documentElement.dir = fa ? 'rtl' : 'ltr'
    document.documentElement.dataset.theme = settings.light && !welcome ? 'light' : 'dark'
    document.title =
      (links.find((a) => a[0] === path)?.[fa ? 1 : 2] || (fa ? 'نقشهٔ موسیقی' : 'A map of music')) + ' · Noise'
  }, [locale, settings.light, path])
  useEffect(() => {
    const c = new AbortController()
    fail(false)
    json<Genre[]>('genres', c.signal)
      .then((g) => {
        if (!Array.isArray(g) || !g.length) throw Error()
        put(g)
      })
      .catch(() => {
        if (!c.signal.aborted) fail(true)
      })
    return () => c.abort()
  }, [retry])
  const props = {
    path,
    query: params.get('q')?.slice(0, 100) ?? '',
    locale,
    genres,
    byId,
    items,
    favorites,
    recent,
    player,
    like,
    go,
    back,
    follow: settings.follow,
    clear: () => show('clear'),
  }
  function start(i: Playable, scan = false) {
    if (!i.src && genres.length === 0) {
      again((n) => n + 1)
      return
    }
    player.start(i, queue, scan)
  }
  return (
    <>
      <svg width="0" height="0" style={{ position: 'fixed' }} aria-hidden>
        <defs>
          <filter id="ink" colorInterpolationFilters="sRGB">
            <feColorMatrix type="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  6 6 6 1 -1.13" />
          </filter>
        </defs>
      </svg>
      {welcome ? (
        <Welcome
          locale={locale}
          onExplore={() => go('/map')}
          onRequestInvite={() => show('invite')}
          onLanguageChange={language}
        />
      ) : (
        <>
          <header className="site" dir="ltr">
            <a
              href="/"
              onClick={(e) => {
                e.preventDefault()
                go('/')
              }}
              aria-label="Noise · DW Worldwide"
              className="brand"
            >
              <img alt="" src="/noise/dw.png" />
              <img alt="Noise" src="/Noise.svg" />
            </a>
            <nav dir={fa ? 'rtl' : 'ltr'}>
              {links.map(([route, f, e]) => (
                <a
                  key={route}
                  href={route}
                  aria-current={path === route ? 'page' : undefined}
                  onClick={(ev) => {
                    if (ev.ctrlKey || ev.metaKey) return
                    ev.preventDefault()
                    go(route)
                  }}
                >
                  {fa ? f : e}
                </a>
              ))}
            </nav>
            <div className="actions">
              <button
                className="circle"
                aria-label={fa ? 'تنظیمات' : 'Settings'}
                onClick={() => show('settings')}
              >
                <SlidersHorizontal />
              </button>
              <button
                className="primary"
                aria-label={fa ? 'جست‌وجو' : 'Search'}
                onClick={() => go('/search')}
              >
                <span>{fa ? 'جست‌وجو' : 'Search'}</span>
                <Search />
              </button>
            </div>
          </header>
          {failed && (
            <button className="retry" onClick={() => again((n) => n + 1)}>
              {fa ? 'دریافت ژانرها ناموفق بود · تلاش دوباره' : 'Could not load genres · Retry'}
            </button>
          )}
          {map && !atlas ? (
            <MapView
              branch={params.get('branch')}
              solo={params.has('solo')}
              navigate={(branch, solo, focus) => {
                const query = new URLSearchParams()
                if (branch) query.set('branch', branch)
                if (solo && branch) query.set('solo', '1')
                if (focus) query.set('focus', focus)
                go('/map' + (query.size ? '?' + query : ''))
              }}

              items={items}
              genres={genres}

              locale={locale}
              selected={selected}
              onSelect={(i) => {
                if (!i && params.get('from') === 'iran') {
                  go('/iran', true)
                  return
                }
                if (!i && params.has('focus')) {
                  params.delete('focus')
                  go('/map' + (params.size ? '?' + params : ''), true)
                }
                select(i?.key ?? null)
                player.stopScan()
              }}
              onDetails={(i) => go(i.route)}
              playing={
                !!selected && selected.key === player.current?.key && (player.playing || player.loading)
              }
              liked={!!selected && favorites.includes(selected.key)}
              onLike={() => selected && like(selected.key)}
              onPlay={() =>
                selected && (player.current?.key === selected.key ? player.toggle() : start(selected))
              }
              scanning={player.scanning}
              onScan={() => (player.scanning ? player.pause() : start(selected || nodes[0], true))}
            />
          ) : !genres.length ? (
            <main className="wait">{!failed && <div className="line" />}</main>
          ) : atlas ? (
            <Atlas {...props} />
          ) : (
            <Catalog {...props} />
          )}
          {((!!genres.length && path !== '/iran') || player.current) && (
            <Player
              player={player}
              locale={locale}
              liked={favorites.includes(now.key)}
              onLike={() => like(now.key)}
              onInfo={() => {
                if (now.route) go(now.route)
              }}
              fallback={fallback}
              queue={queue}
            />
          )}
        </>
      )}
      {panel === 'invite' && <Invite close={() => show('')} fa={fa} />}
      {panel === 'settings' && (
        <Preferences
          locale={locale}
          close={() => show('')}
          change={language}
          update={update}
          settings={settings}
          invite={() => show('invite')}
          load={player.loadFile}
        />
      )}
      {panel === 'clear' && (
        <Modal title={fa ? 'تاریخچه پاک بشه؟' : 'Clear history?'} close={() => show('')}>
          <button
            className="primary"
            onClick={() => {
              setRecent([])
              show('')
            }}
          >
            {fa ? 'پاک کردن' : 'Clear'}
          </button>
        </Modal>
      )}
    </>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
