import { useEffect, useState } from 'react'
import type { Playable } from './Player'
export type Locale = 'fa' | 'en'
export type Sample = { preview?: string; sourceId?: string; label?: string }
export type Genre = {
  id: number
  name: string
  nameFa: string
  top: number
  left: number
  weight: number
  color: string
  sample?: Sample
}
export type Track = Sample & {
  key: string
  genreId: number
  artist: string
  title: string
  variant?: string
}
export type Page = { tracks: Track[]; related: number[] }
export const heroes = [223, 4, 0, 566, 2214, 994, 1047, 2, 93, 378, 294]
const words = [
  'Electronic',
  'Hip Hop',
  'Pop',
  'Drum & Bass',
  'Techno',
  'Ambient',
  'Synthwave',
  'Rock',
  'House',
  'Jazz',
  'Trance',
]
const fa = [
  'الکترونیک',
  'هیپ‌هاپ',
  'پاپ',
  'درام اند بیس',
  'تکنو',
  'امبینت',
  'سینث‌ویو',
  'راک',
  'هاوس',
  'جز',
  'ترنس',
]
export const seeds: Genre[] = heroes.map((id, i) => ({
  id,
  name: words[i],
  nameFa: fa[i],
  top: 0,
  left: 0,
  weight: 130,
  color: 'b0dbff',
}))
export const iranIds = [
  832, 1649, 1948, 2811, 2927, 3101, 3107, 3314, 3672, 3952, 3983, 4161, 4840, 5754, 6060, 6161,
]
const anchors = new Map([
  [165, 3],
  [150, 6],
  [676, 24],
  [336, 10],
])
function art(g: Genre) {
  const iran = iranIds.indexOf(g.id)
  if (iran >= 0) return iran + 11
  const i = heroes.indexOf(g.id)
  if (i !== -1) return i
  return anchors.get(g.id) ?? 1 + ((Math.imul(g.id, 2654435761) >>> 16) % 26)
}
function media(s?: Sample) {
  const p = s?.preview,
    k = s?.sourceId
  const src = p?.startsWith('a:')
    ? 'https://audio-ssl.itunes.apple.com/itunes-assets/' + p.slice(2)
    : p && /^[0-9a-f]{40}$/i.test(p)
      ? 'https://p.scdn.co/mp3-preview/' + p
      : undefined
  const external = k?.startsWith('am:')
    ? 'https://music.apple.com/us/song/' + encodeURIComponent(k.slice(3))
    : k
      ? 'https://open.spotify.com/track/' + encodeURIComponent(k)
      : undefined
  return { src, external }
}
export function genre(g: Genre, locale: Locale): Playable {
  const n = heroes.indexOf(g.id)
  const f = n >= 0 ? fa[n] : g.nameFa || g.name,
    e = n >= 0 ? words[n] : g.name.replace(/\b[a-z]/g, (s) => s.toUpperCase())
  return {
    key: String(g.id),
    art: art(g),
    route: '/genres/' + g.id,
    title: locale === 'fa' ? f : e,
    subtitle: locale === 'fa' ? e : f,
    ...media(g.sample),
  }
}
export function track(t: Track, gs: Map<number, Genre>): Playable {
  const g = gs.get(t.genreId)
  return {
    key: t.key,
    title: t.artist,
    subtitle: t.title,
    route: '/artists/' + t.key,
    art: g ? art(g) : 0,
    ...media(t),
  }
}
export function read<T>(k: string, initial: T): T {
  try {
    const v = localStorage.getItem('noise:v1:' + k)
    return v === null ? initial : (JSON.parse(v) ?? initial)
  } catch {
    return initial
  }
}
export function useSaved<T>(key: string, initial: T) {
  const [v, set] = useState<T>(() => read(key, initial))
  useEffect(() => {
    try {
      localStorage.setItem('noise:v1:' + key, JSON.stringify(v))
    } catch {}
  }, [key, v])
  return [v, set] as const
}
export async function json<T>(path: string, signal?: AbortSignal, body?: object): Promise<T> {
  const r = await fetch('/api/' + path, {
    signal,
    ...(body
      ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }
      : {}),
  })
  if (!r.ok) throw Error('catalog ' + r.status)
  return r.json()
}
export const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFKC')
    .replace(/ي/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/[\s\u200c\u064B-\u065F:&-]/g, '')
export const card = (i: number) => '/thumb/' + i + '.png'
