import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { X, Check, Music2, Globe2, MailPlus, CircleHelp, SunMoon, SlidersHorizontal } from 'lucide-react'
import { json, type Locale } from './data'
export function Modal({
  children,
  title,
  close,
}: {
  children: ReactNode
  title: string
  close: () => void
}) {
  const el = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = el.current!
    d.showModal()
    return () => d.close()
  }, [])
  return (
    <dialog
      ref={el}
      aria-labelledby="modal-name"
      onCancel={close}
      onClick={(e) => {
        if (e.target === el.current) close()
      }}
    >
      <div className="sheet">
        <div className="sheet-head">
          <h2 id="modal-name">{title}</h2>
          <button className="circle" onClick={close} aria-label="بستن / Close">
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}
export function Invite({ close, fa }: { close: () => void; fa: boolean }) {
  const [status, set] = useState('checking')
  const [error, setError] = useState('')
  useEffect(() => {
    const c = new AbortController()
    json<{ enabled: boolean }>('invitations/status', c.signal)
      .then((r) => set(r.enabled ? 'ready' : 'disabled'))
      .catch(() => set('disabled'))
    return () => c.abort()
  }, [])
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (status !== 'ready') return
    const data = new FormData(e.currentTarget)
    const phone = String(data.get('phone'))
      .replace(/[۰-۹٠-٩]/g, (x) => String(x.charCodeAt(0) & 15))
      .replace(/[\s()-]/g, '')
    if (!/^\+?\d{7,15}$/.test(phone)) {
      setError(fa ? 'شمارهٔ تماس باید بین ۷ تا ۱۵ رقم باشه.' : 'Enter 7 to 15 digits.')
      return
    }
    data.set('phone', phone)
    set('sending')
    setError('')
    try {
      const r = await fetch('/api/invitations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(Object.fromEntries(data)),
      })
      const result = await r.json().catch(() => ({}))
      if (r.ok && result.ok !== false) {
        set('done')
        return
      }
      if (r.status === 429 || result.error === 'rate_limited')
        setError(fa ? 'کمی صبر کن و دوباره امتحان کن.' : 'Please try again later.')
      else if (result.error === 'duplicate')
        setError(fa ? 'ایمیل یا شماره قبلاً ثبت شده.' : 'This email or phone is already registered.')
      else throw Error()
    } catch {
      setError(
        fa
          ? 'ثبت نشد. اطلاعات و اتصال رو بررسی کن.'
          : 'Unable to submit. Check your details and connection.',
      )
    }
    set('ready')
  }
  return (
    <Modal title={fa ? 'دریافت دعوت‌نامه' : 'Get an invite'} close={close}>
      {status === 'checking' ? (
        <p>…</p>
      ) : status === 'disabled' ? (
        <>
          <p>
            {fa
              ? 'برای ثبت درخواست، بخش دعوت‌نامه در سایت اصلی DW Worldwide رو باز کن.'
              : 'Request your invitation on the original DW Worldwide website.'}
          </p>
          <a className="primary" href="https://noise.dwworldwide.space/" target="_blank" rel="noreferrer">
            DW Worldwide ↗
          </a>
        </>
      ) : status === 'done' ? (
        <p role="status">
          <Check /> {fa ? 'درخواستت ثبت شد.' : 'Request received.'}
        </p>
      ) : (
        <form className="invite" onSubmit={submit}>
          <p>
            {fa
              ? 'برای دسترسی زودهنگام به DW Worldwide، ایمیل و شمارهٔ تماست رو وارد کن.'
              : 'Enter your email and phone for early access to DW Worldwide.'}
          </p>
          <label>
            {fa ? 'ایمیل' : 'Email'}
            <input dir="ltr" name="email" autoComplete="email" type="email" required maxLength={254} />
          </label>
          <label>
            {fa ? 'شمارهٔ تماس' : 'Phone'}
            <input dir="ltr" type="tel" name="phone" autoComplete="tel" required maxLength={24} />
          </label>
          <div className="pair">
            <label>
              {fa ? 'نام (اختیاری)' : 'First name (optional)'}
              <input name="firstName" autoComplete="given-name" maxLength={80} />
            </label>
            <label>
              {fa ? 'نام خانوادگی (اختیاری)' : 'Last name (optional)'}
              <input name="lastName" autoComplete="family-name" maxLength={80} />
            </label>
          </div>
          {error && <p role="alert">{error}</p>}
          <button className="primary" disabled={status === 'sending'}>
            {status === 'sending' ? '…' : fa ? 'ارسال درخواست' : 'Send request'}
          </button>
        </form>
      )}
    </Modal>
  )
}
export const defaults = { seconds: 10, shuffle: false, follow: true, light: false }
export function Preferences({
  close,
  locale,
  change,
  settings,
  update,
  invite,
  load,
}: {
  close: () => void
  locale: Locale
  change: (l: Locale) => void
  settings: typeof defaults
  update: (s: typeof defaults) => void
  invite: () => void
  load: (file: File) => void
}) {
  const fa = locale === 'fa'
  const file = useRef<HTMLInputElement>(null)
  return (
    <Modal title={fa ? 'تنظیمات' : 'Settings'} close={close}>
      <div className="prefs">
        <label>
          <SlidersHorizontal />
          {fa ? 'زمان هر نمونه در پیمایش' : 'Scan duration'}
          <span dir="ltr">{settings.seconds}s</span>
        </label>
        <input
          type="range"
          min="1"
          max="30"
          aria-label={fa ? 'ثانیه' : 'Seconds'}
          value={settings.seconds}
          onChange={(e) => update({ ...settings, seconds: +e.target.value })}
        />
        {(['shuffle', 'follow', 'light'] as const).map((k, i) => (
          <label key={k}>
            {i === 2 && <SunMoon />}
            {
              (fa
                ? ['پخش تصادفی', 'دنبال کردن پخش', 'حالت روشن']
                : ['Shuffle', 'Follow playback', 'Light mode'])[i]
            }
            <input
              type="checkbox"
              checked={settings[k]}
              onChange={() => update({ ...settings, [k]: !settings[k] })}
            />
          </label>
        ))}
        <button onClick={() => change(fa ? 'en' : 'fa')}>
          <Globe2 />
          {fa ? 'English' : 'فارسی'}
        </button>
        <button onClick={() => file.current?.click()}>
          <Music2 />
          {fa ? 'پخش از دستگاه' : 'Play a local file'}
        </button>
        <input
          hidden
          ref={file}
          type="file"
          accept="audio/*"
          onChange={(e) => {
            if (e.target.files?.[0]) {
              load(e.target.files[0])
              close()
            }
          }}
        />
        <button onClick={invite}>
          <MailPlus />
          {fa ? 'دریافت دعوت‌نامه' : 'Get an invite'}
        </button>
        <details>
          <summary>
            <CircleHelp />
            {fa ? 'راهنما و منابع' : 'Guide & credits'}
          </summary>
          <p>
            {fa
              ? 'روی هر فرم بزن تا سبک رو ببینی. از شمارندهٔ ژانرها نقشهٔ کامل باز می‌شه. بالای نقشه بیشتر الکترونیک و پایینش آکوستیکه. ستاره و قلب روی همین دستگاه ذخیره می‌شن. برای نمونه‌های ناموجود، از لینک منبع در پلیر استفاده کن.'
              : 'Select a shape to explore, or open the complete map via its count. Electronic sounds are near the top and acoustic genres lower down. Likes stay on this device. Use the player source link if a preview is unavailable.'}
          </p>
          <p>
            Glenn McDonald ·{' '}
            <a href="https://quint-t.github.io/Every-Noise-at-Once/" target="_blank" rel="noreferrer">
              Quint-T ↗
            </a>{' '}
            ·{' '}
            <a href="https://github.com/ACosmicCake/every-noise-explorer" target="_blank" rel="noreferrer">
              Every Noise Explorer ↗
            </a>{' '}
            ·{' '}
            <a
              href="https://open.spotify.com/playlist/69fEt9DN5r4JQATi52sRtq"
              target="_blank"
              rel="noreferrer"
            >
              Spotify ↗
            </a>
          </p>
        </details>
      </div>
    </Modal>
  )
}
