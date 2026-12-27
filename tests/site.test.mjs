import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { spawn } from 'node:child_process'
import { readPage, endpoint } from '../catalog.mjs'

const track = { key: '4.1', genreId: 4, artist: 'نمونه', title: 'Song "A" {demo}', sourceId: 'test' }
const payload = JSON.stringify({ track, variant: 'artist' })
const page =
  [payload.slice(0, 23), payload.slice(23)]
    .map((part) => '<script>self.__next_f.push(' + JSON.stringify([1, part]) + ')</script>')
    .join('') + '<a href="/genres/7">link</a>'

test('read the relevant JSON fields even if split across script boundaries', () => {
  assert.deepEqual(readPage(page, 'genres'), {
    tracks: [{ ...track, preview: undefined, variant: 'artist' }],
    related: [7],
  })
  assert.throws(() => readPage('<html></html>', 'genres'))
})
test('forward only the supported catalog and service routes', () => {
  const q = new URLSearchParams({ q: 'هاوس & jazz' })
  assert.equal(
    endpoint('/api/catalog/search', q, 'GET').path,
    '/search?q=' + encodeURIComponent(q.get('q')),
  )
  assert.equal(endpoint('/api/catalog/artists/2.7', q, 'GET').path, '/artists/2.7')
  for (const path of ['/api/catalog/genres/x', '/api/artwork', '/api/unknown', '/api/invitations'])
    assert.equal(endpoint(path, q, 'GET'), undefined)
})
async function app(t, enabled = false) {
  let submissions = 0
  const upstream = createServer(async (req, res) => {
    res.setHeader('content-type', 'application/json')
    if (req.url === '/genres/4') return res.end(page)
    if (req.url === '/api/invitations' && req.method === 'POST') {
      let data = ''
      for await (const chunk of req) data += chunk
      submissions++
      res.end(JSON.stringify({ ok: true, keys: Object.keys(JSON.parse(data)) }))
      return
    }
    res.end(JSON.stringify({ enabled: true }))
  })
  upstream.listen(0, '127.0.0.1')
  await once(upstream, 'listening')
  const child = spawn(process.execPath, ['server.mjs'], {
    env: {
      ...process.env,
      HOST: '127.0.0.1',
      PORT: '0',
      NOISE_ORIGIN: 'http://127.0.0.1:' + upstream.address().port,
      NATIVE_CATALOG: 'false',
      ENABLE_INVITES: String(enabled),
    },
  })
  t.after(() => {
    child.kill()
    upstream.close()
    upstream.closeAllConnections()
  })
  const [line] = await once(child.stdout, 'data', { signal: AbortSignal.timeout(6000) })
  const url = 'http://127.0.0.1:' + String(line).trim().split(' ').pop()
  return { get: (path, opts) => fetch(url + path, opts), submissions: () => submissions }
}
const form = {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ phone: '000000000', email: 'preview@example.invalid', extra: true }),
}
test('static routes, SPA reload, media seeking, upstream and disabled invites', async (t) => {
  const { get, submissions } = await app(t)
  for (const path of [
    '/',
    '/map',
    '/favorites',
    '/history',
    '/list',
    '/iran',
    '/genres/4',
    '/artists/4.1',
    '/search?q=test',
  ]) {
    const r = await get(path)
    assert.equal(r.status, 200)
    assert.match(await r.text(), /id="root"/)
  }
  const range = await get('/noise/loop.mp4', { headers: { range: 'bytes=0-31' } })
  assert.equal(range.status, 206)
  assert.equal((await range.arrayBuffer()).byteLength, 32)
  assert.equal((await get('/sculpt/13.mp4', { headers: { range: 'bytes=999999999-' } })).status, 416)
  assert.equal((await get('/api/invitations', form)).status, 403)
  assert.equal(submissions(), 0)
  assert.equal((await get('/api/unknown')).status, 404)
  assert.equal((await get('/api/catalog/genres/4').then((r) => r.json())).tracks[0].key, '4.1')
})
test('submit only the expected fields to an explicitly enabled test backend', async (t) => {
  const { get, submissions } = await app(t, true)
  assert.equal(
    (
      await get('/api/invitations', {
        ...form,
        headers: { ...form.headers, 'sec-fetch-site': 'cross-site' },
      })
    ).status,
    403,
  )
  assert.deepEqual((await get('/api/invitations', form).then((r) => r.json())).keys, ['email', 'phone'])
  assert.equal(submissions(), 1)
})
