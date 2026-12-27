import { createServer } from 'node:http'
import { createReadStream } from 'node:fs'
import { stat } from 'node:fs/promises'
import { extname, resolve, sep } from 'node:path'
import { gzipSync } from 'node:zlib'
import { fileURLToPath } from 'node:url'
import { readPage, endpoint } from './catalog.mjs'
const dev = process.argv.includes('--dev')
const vite = dev
  ? await (
      await import('vite')
    ).createServer({ server: { middlewareMode: true, hmr: false }, appType: 'spa' })
  : null
const root = fileURLToPath(new URL('./dist', import.meta.url))
const assets = fileURLToPath(new URL('./public', import.meta.url))
const origin = new URL(process.env.NOISE_ORIGIN || 'https://noise.dwworldwide.space').origin
const invites = process.env.ENABLE_INVITES === 'true'
const cache = new Map(),
  limit = new Map()
function send(res, status, obj) {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' })
  res.end(JSON.stringify(obj))
}
const types = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
  '.mp4': 'video/mp4',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain',
}
async function files(req, res, path) {
  const spa = /^\/(?:map|list|iran|history|favorites|search|genres\/\d+|artists\/\d+\.\d+)?\/?$/.test(path)
  const base = spa || path.startsWith('/assets/') ? root : assets
  const f = resolve(base, spa ? 'index.html' : '.' + path)
  if (!f.startsWith(base + sep) || !types[extname(f)]) return send(res, 404, { error: 'not_found' })
  const s = await stat(f).catch(() => null)
  if (!s?.isFile()) return send(res, 404, { error: 'not_found' })
  const tag = 'W/"' + s.size + '-' + Math.round(s.mtimeMs) + '"'
  res.setHeader('ETag', tag)
  res.setHeader(
    'Cache-Control',
    spa
      ? 'no-cache'
      : path.startsWith('/assets/')
        ? 'public,max-age=31536000,immutable'
        : 'public,max-age=86400',
  )
  if (req.headers['if-none-match'] === tag) {
    res.writeHead(304)
    return res.end()
  }
  res.setHeader('Content-Type', types[extname(f)])
  res.setHeader('Accept-Ranges', 'bytes')
  let start = 0,
    end = s.size - 1
  const range = req.headers.range
  if (range) {
    const m = /^bytes=(\d*)-(\d*)$/.exec(range)
    if (m?.[1]) {
      start = Number(m[1])
      if (m[2]) end = Math.min(end, Number(m[2]))
    } else if (m?.[2]) start = Math.max(0, s.size - Number(m[2]))
    else start = s.size
    if (start > end) {
      res.writeHead(416, { 'Content-Range': 'bytes */' + s.size })
      return res.end()
    }
    res.setHeader('Content-Range', 'bytes ' + start + '-' + end + '/' + s.size)
  }
  res.writeHead(range ? 206 : 200, { 'Content-Length': end - start + 1 })
  if (req.method === 'HEAD') return res.end()
  const stream = createReadStream(f, { start, end })
  res.on('close', () => stream.destroy())
  stream.on('error', () => res.destroy()).pipe(res)
}
async function api(req, res, url) {
  if (req.headers['x-noise-adapter']) return send(res, 508, { error: 'origin_loop' })
  const path = url.pathname
  const route = endpoint(path, url.searchParams, req.method)
  if (!route) return send(res, 404, { error: 'not_found' })
  if (!invites && path.startsWith('/api/invitations'))
    return send(res, path.endsWith('status') ? 200 : 403, { enabled: false, error: 'invitations_disabled' })
  let body
  if (req.method === 'POST') {
    if (
      !req.headers['content-type']?.startsWith('application/json') ||
      req.headers['sec-fetch-site'] === 'cross-site'
    )
      return send(res, 403, { error: 'forbidden' })
    let raw = ''
    req.setEncoding('utf8')
    for await (const chunk of req) {
      raw += chunk
      if (raw.length > 8192) return send(res, 413, { error: 'size' })
    }
    let obj
    try {
      obj = JSON.parse(raw)
    } catch {
      return send(res, 400, { error: 'invalid_json' })
    }
    if (path === '/api/invitations') {
      if (!obj || typeof obj.email !== 'string' || typeof obj.phone !== 'string')
        return send(res, 400, { error: 'invalid_input' })
      const ip = req.socket.remoteAddress,
        now = Date.now()
      for (const [k, v] of limit) if (now > v.reset) limit.delete(k)
      const bucket = limit.get(ip) || { reset: now + 60000, count: 0 }
      limit.set(ip, bucket)
      if (++bucket.count > 10) return send(res, 429, { error: 'rate_limited' })
      const { email, phone, firstName, lastName } = obj
      body = JSON.stringify({ email, phone, firstName, lastName })
    } else {
      if (
        !Array.isArray(obj?.keys) ||
        obj.keys.length > 100 ||
        !obj.keys.every((k) => /^\d{1,5}(\.\d{1,6})?$/.test(k))
      )
        return send(res, 400, { error: 'keys' })
      body = JSON.stringify({ keys: obj.keys })
    }
  }
  const ttl =
    path === '/api/genres'
      ? 900
      : route.page && route.page !== 'search'
        ? 300
        : path === '/api/artwork'
          ? 3600
          : 0
  let entry = cache.get(route.path)
  if (!entry || Date.now() > entry.expires) {
    const upstream =
      process.env.NATIVE_CATALOG === 'true' && route.page ? '/api/catalog' + route.path : route.path
    const headers = { 'x-noise-adapter': 'studio', ...(body ? { 'content-type': 'application/json' } : {}) }
    const r = await fetch(origin + upstream, {
      method: req.method,
      body,
      headers,
      redirect: 'error',
      signal: AbortSignal.timeout(12000),
    })
    if (!r.ok) {
      const error = await r.json().catch(() => ({ error: 'unavailable' }))
      return send(res, r.status, error)
    }
    if (r.status === 204) {
      res.writeHead(204)
      return res.end()
    }
    const result =
      route.page && process.env.NATIVE_CATALOG !== 'true'
        ? readPage(await r.text(), route.page)
        : await r.json()
    const bytes = Buffer.from(JSON.stringify(result))
    entry = { bytes, expires: Date.now() + ttl * 1000, gzip: bytes.length > 2048 ? gzipSync(bytes) : null }
    if (ttl) {
      if (cache.size > 350) cache.delete(cache.keys().next().value)
      cache.set(route.path, entry)
    }
  }
  const compressed = entry.gzip && /\bgzip\b/.test(req.headers['accept-encoding'] || '')
  res.writeHead(200, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': ttl ? 'public,max-age=' + Math.min(120, ttl) : 'no-store',
    Vary: 'Accept-Encoding',
    ...(compressed ? { 'Content-Encoding': 'gzip' } : {}),
  })
  res.end(compressed ? entry.gzip : entry.bytes)
}
const server = createServer(async (req, res) => {
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin')
  if (!dev)
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; frame-ancestors 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; media-src 'self' blob: https://p.scdn.co https://audio-ssl.itunes.apple.com; object-src 'none'; base-uri 'none'",
    )
  try {
    const url = new URL(req.url, 'http://localhost')
    if (url.pathname === '/healthz') return send(res, 200, { ok: true })
    if (url.pathname.startsWith('/api/')) return await api(req, res, url)
    if (!['GET', 'HEAD'].includes(req.method)) return send(res, 405, { error: 'method' })
    if (vite) return vite.middlewares(req, res)
    await files(req, res, url.pathname)
  } catch (e) {
    console.error('Request failed:', e.cause?.code || e.name)
    if (!res.headersSent) send(res, 502, { error: 'unavailable' })
    else res.destroy()
  }
})
server.listen(Number(process.env.PORT || 4173), process.env.HOST || '127.0.0.1', () =>
  console.log('Noise Studio on port ' + server.address().port),
)
