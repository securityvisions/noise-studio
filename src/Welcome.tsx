import { useEffect, useRef, useState } from 'react'
import styles from './Welcome.module.css'

type Locale = 'fa' | 'en'

type WelcomeProps = {
  locale: Locale
  onLanguageChange: (locale: Locale) => void
  onExplore: () => void
  onRequestInvite: () => void
}

const messages = {
  fa: {
    title: 'نقشهٔ موسیقی',
    first: 'از یه ژانر شروع کن،',
    second: 'صداهای تازه پیدا کن.',
    enter: 'ورود به نقشه',
    invite: 'دریافت دعوت‌نامه',
    pause: 'توقف انیمیشن',
    play: 'پخش انیمیشن',
    language: 'Switch to English',
  },
  en: {
    title: 'A map of music',
    first: 'Start with a genre,',
    second: 'discover new sounds.',
    enter: 'Enter the map',
    invite: 'Get an invite',
    pause: 'Pause animation',
    play: 'Play animation',
    language: 'تغییر زبان به فارسی',
  },
}

export default function Welcome({ locale, onLanguageChange, onExplore, onRequestInvite }: WelcomeProps) {
  const video = useRef<HTMLVideoElement>(null)
  const query = '(min-width: 800px) and (min-aspect-ratio: 1/1) and (min-height: 550px)'
  const [wide, setWide] = useState(() => matchMedia(query).matches)
  useEffect(() => {
    const screen = matchMedia(query)
    const change = () => {
      setWide(screen.matches)
      setFailed(false)
    }
    screen.addEventListener('change', change)
    return () => screen.removeEventListener('change', change)
  }, [])
  const loop = wide ? '/noise/disc-hd.mp4' : '/noise/loop.mp4'
  const poster = wide ? '/sculpt/0.png' : '/noise/poster.png'
  const [motion, setMotion] = useState(false)
  const [playing, setPlaying] = useState(false)
  const [failed, setFailed] = useState(false)
  const rtl = locale === 'fa'
  const copy = messages[locale]
  const next = rtl ? 'en' : 'fa'

  useEffect(() => {
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)')
    const update = () => setMotion(!preference.matches)
    update()
    preference.addEventListener('change', update)
    return () => preference.removeEventListener('change', update)
  }, [])

  useEffect(() => {
    const player = video.current
    if (!player || failed || !motion) return
    let active = true
    const sync = () => {
      if (document.hidden) {
        player.pause()
        return
      }
      // A still first paint also avoids fetching the film with reduced motion.
      if (!player.hasAttribute('src')) player.src = loop
      player.play().catch((error) => {
        if (active && error.name !== 'AbortError') setMotion(false)
      })
    }
    sync()
    document.addEventListener('visibilitychange', sync)
    return () => {
      active = false
      document.removeEventListener('visibilitychange', sync)
      player.pause()
    }
  }, [motion, failed, loop])

  return (
    <main
      className={styles.welcome}
      data-design={wide ? 'a' : undefined}
      dir={rtl ? 'rtl' : 'ltr'}
      lang={locale}
      data-playing={playing && !failed}
    >
      <div className={styles.art} aria-hidden="true">
        {wide && (
          <div className={styles.orbits}>
            {[1, 2, 3].map((i) => (
              <i key={i} />
            ))}
          </div>
        )}
        {failed ? (
          <img src={poster} alt="" />
        ) : (
          <video
            ref={video}
            style={wide ? { filter: 'url(#ink)', mixBlendMode: 'normal' } : undefined}
            key={loop}
            poster={poster}
            preload="none"
            muted
            loop
            playsInline
            disablePictureInPicture
            onError={() => setFailed(true)}
            onPlaying={() => setPlaying(true)}
            onWaiting={() => setPlaying(false)}
            onPause={() => setPlaying(false)}
          />
        )}
      </div>
      <div className={styles.head} dir="ltr">
        <div className={styles.brand} lang="en">
          <img src="/noise/dw.png" alt="DW Worldwide" width="80" height="80" />
          <span>Noise</span>
        </div>
        {!failed && (
          <button
            type="button"
            className={styles.pause}
            aria-label={motion ? copy.pause : copy.play}
            title={motion ? copy.pause : copy.play}
            onClick={() => setMotion((value) => !value)}
          >
            <svg aria-hidden="true" viewBox="0 0 24 24" width="16" height="16" fill="currentColor">
              <path d={motion ? 'M5 4h5v16H5zm9 0h5v16h-5z' : 'M6 3l15 9-15 9z'} />
            </svg>
          </button>
        )}
        <button
          type="button"
          className={styles.language}
          onClick={() => onLanguageChange(next)}
          lang={next}
          aria-label={copy.language}
          title={copy.language}
        >
          {rtl ? 'EN' : 'فا'}
        </button>
      </div>
      <div className={styles.content}>
        <h1>{copy.title}</h1>
        <p>
          {copy.first} <br />
          {copy.second}
        </p>
        <button type="button" className={styles.enter} onClick={onExplore}>
          <span>{copy.enter}</span>
          <svg
            aria-hidden="true"
            width="24"
            height="24"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.25"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M2 12h20m-8-8 8 8-8 8" />
          </svg>
        </button>
        <button type="button" className={styles.invite} onClick={onRequestInvite}>
          {copy.invite}
        </button>
      </div>
    </main>
  )
}
