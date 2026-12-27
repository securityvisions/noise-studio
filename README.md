# Noise Studio

A Persian and English music discovery app. Explore genres on a branching map, preview tracks, and save favorites. Built with React, TypeScript, and Node.js.

![Noise Studio genre map](docs/map.png)

## Run

Use Node.js 24.

```sh
npm ci
npm run dev
```

Open [onboarding](http://localhost:4173/) or [the map](http://localhost:4173/map). The catalog and previews require internet access.

## Deploy

```sh
docker compose up --build -d
```

The app listens on `127.0.0.1:4173`. For a custom backend, copy `.env.example` to `.env` and set `NOISE_ORIGIN` to the catalog server. Invitations are disabled by default.

## Build and test

```sh
npm run build
npm test
npm start
```

[API and configuration](INTEGRATION.md) · [Third-party notices](licenses/)
