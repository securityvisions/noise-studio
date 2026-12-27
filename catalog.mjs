// The public site sends per-genre/artist rows as Next.js Flight JSON in its
// initial page. Read data records only. Never return markup or execute scripts.
export function readPage(html, section) {
  const parts = []
  for (const m of html.matchAll(/<script[^>]*>self\.__next_f\.push\((\[1,.*?\])\);?<\/script>/gs)) {
    try {
      const [, part] = JSON.parse(m[1])
      if (typeof part === 'string') parts.push(part)
    } catch {}
  }
  const data = parts.join('')
  const rows = new Map()
  for (const m of data.matchAll(
    /"track":(\{(?:[^{}"\\]|\\.|"(?:[^"\\]|\\.)*")*\}),"variant":"(song|artist)"/g,
  )) {
    try {
      const t = JSON.parse(m[1])
      if (
        /^\d{1,5}\.\d{1,6}$/.test(t.key) &&
        typeof t.artist === 'string' &&
        typeof t.title === 'string' &&
        !rows.has(t.key)
      ) {
        const { key, genreId, artist, title, sourceId, preview } = t
        rows.set(key, { key, genreId, artist, title, sourceId, preview, variant: m[2] })
      }
    } catch {}
  }
  const related = [...new Set([...html.matchAll(/href="\/genres\/(\d+)"/g)].map((m) => Number(m[1])))]
  if (!parts.length || (!rows.size && section !== 'search' && !related.length))
    throw Error('Missing catalog data')
  return { tracks: [...rows.values()], related }
}

export function endpoint(path, q, method) {
  if (method === 'GET') {
    if (['/api/genres', '/api/invitations/status'].includes(path)) return { path }
    if (
      path === '/api/artwork' &&
      ['artist', 'track', 'song'].includes(q.get('kind')) &&
      /^\d{1,5}\.\d{1,6}$/.test(q.get('key'))
    )
      return { path: path + '?kind=' + q.get('kind') + '&key=' + q.get('key') }
    if (/^\/api\/catalog\/(genres\/\d{1,5}|artists\/\d{1,5}\.\d{1,6})$/.test(path))
      return { path: path.slice(12), page: path.split('/')[3] }
    const term = q.get('q')?.trim()
    if (path === '/api/catalog/search' && term && term.length <= 100)
      return { path: '/search?q=' + encodeURIComponent(term), page: 'search' }
  }
  if (method === 'POST' && ['/api/invitations', '/api/tracks/resolve'].includes(path)) return { path }
}
