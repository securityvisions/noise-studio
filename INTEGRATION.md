# Integration

Serve the app from the domain root. The Node server handles page routes, media range requests, and the catalog gateway. Keep `dist/` and `public/` alongside `server.mjs` and `catalog.mjs`.

## Configuration

Docker Compose reads `.env`. For Node, export the variables or run `node --env-file=.env server.mjs` after building.

| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `4173` | Host port |
| `NOISE_ORIGIN` | `https://noise.dwworldwide.space` | Upstream origin without a path. Use a separate backend address to prevent proxy loops. |
| `NATIVE_CATALOG` | `false` | Use JSON endpoints instead of reading public Next.js page data. |
| `ENABLE_INVITES` | `false` | Allow submissions to an approved invitation service. |

Check `/healthz` for process health and `/api/genres` for upstream connectivity. Preserve range headers at the reverse proxy.

## Upstream API

- `GET /api/genres` returns an array of genres with stable numeric IDs, names, coordinates, weights, colors, and optional samples. See [data.ts](src/data.ts). The client groups genres by name and proximity. Counts show immediate children.
- `GET /api/artwork?kind=artist&key=93.0` returns artwork metadata.
- `POST /api/tracks/resolve` accepts a JSON array of identifiers under `keys` and returns `items` for favorites and history.
- `GET /api/invitations/status` must return `{"enabled":true}` before the form opens. `POST /api/invitations` accepts email, phone, firstName and lastName. Validate input and rate-limit submissions upstream.

With `NATIVE_CATALOG=true`, implement `GET /api/catalog/genres/{id}`, `GET /api/catalog/artists/{key}`, and `GET /api/catalog/search?q={term}`. Each returns this shape:

```json
{
  "tracks": [
    {"key":"93.0","genreId":93,"artist":"Artist","title":"Track","variant":"song","preview":null,"sourceId":null}
  ],
  "related":[93,478]
}
```

The default adapter reads `/genres/{id}`, `/artists/{key}`, and `/search?q={term}`. Changes to those pages may require updating [catalog.mjs](catalog.mjs).

## Fonts and media

The web app includes Vazirmatn and Geist. To use licensed Peyda files, place `Peyda-Regular.woff2` and `Peyda-Bold.woff2` in `public/noise/fonts/` before building. Git ignores both files.

Visual assets live in `public/`. Music previews stream from their providers. Confirm permissions for branding, artwork, catalog access, and playback before deploying under another domain.
