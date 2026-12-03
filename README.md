# Spotify Twin · Wrapped 2026

A community site for finding people whose 2026 Wrapped resembles yours, including people who fit the clues on your anonymous Audio Twin card. Built with Next.js, React, TypeScript, and SQLite. This is an independent project, unaffiliated with Spotify.

## Run locally

Install **Node.js 24 or newer**, then run:

```sh
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000). No Spotify API credentials, paid AI service, or database account is required. The server creates its database and upload directory on first use.

To choose a different data directory, copy `.env.example` to `.env.local` and set `DATA_DIR`. Keep that directory private and writable by the server process.

```sh
npm run typecheck
npm test
npm run build
npm start
```

Browser tests use Playwright:

```sh
npx playwright install chromium
npm run test:e2e
```

## User flow

1. Create an account with an email address and password.
2. Add your display name and any profile details you want to use for matching.
3. Upload your Wrapped screenshots, review recognized text, and enter or correct your top artists, songs, genres, and Audio Twin clues.
4. Opt in to discovery to compare with other participating members.
5. Review match explanations, edit your profile, or return when more members have joined.

An empty community produces an honest empty state. There are no seeded people, fabricated match scores, or claims that a suggested person has been verified as Spotify's official anonymous twin.

Screenshot recognition runs in the browser. Recognized text needs human review; decorative text, low-resolution screenshots, and unusual names can be misread. Manual entry remains available. OCR worker, WebAssembly core and English language assets are bundled in `public/ocr`, so recognition makes no external requests. Regenerate them with `node scripts/setup-ocr.mjs` after changing the Tesseract dependency.

## How matching works

Taste similarity compares normalized artist, song, and genre sets using Jaccard similarity: shared values divided by the combined unique values. Artists contribute 60%, songs 25%, and genres 15%. Categories either person leaves empty are removed from the denominator, so the remaining weights are rescaled.

Audio Twin clues compare the listener's profile against the other listener's clues in both directions. Available clues include city, country, age, star sign, listening time, Spotify join year, and song. When both music and comparable clues are available, the combined score uses 70% clue fit and 30% taste similarity. With only one available signal, that signal is used alone; missing data is excluded rather than treated as a contradiction. Results show how many clues were compared.

Scores describe similarity within this site's submitted information. They are not probabilities, identity verification, or access to Spotify's private matching data. Only real members who opt in to discovery are eligible to appear.

## Accounts and data

- Passwords are salted and hashed with scrypt. Session tokens are random, stored as hashes, and sent through HttpOnly, SameSite cookies. Production cookies require HTTPS.
- `DATA_DIR/twins.sqlite` contains account and profile data. `DATA_DIR/uploads/` contains image files.
- Uploaded images are decoded and rewritten as WebP. Access to each image is restricted to its owner.
- Members can export their account data and delete their account with password confirmation.
- The current account system does not send email, verify email addresses, or provide a forgotten-password reset flow. Keep your password available; email-based recovery requires a delivery provider and an additional recovery flow.
- Source control and the Docker build exclude local data, secrets, copied project files, and uploaded images.

## Deploy with persistent storage

Run **one Node.js instance with a persistent disk**. An ordinary container or server with HTTPS is suitable. The SQLite database and uploads must survive restarts and deployments; an ephemeral filesystem or multiple independently replicated disks will not preserve a consistent community.

The supplied Dockerfile builds Next.js in standalone mode:

```sh
docker build -t spotify-twin .
docker volume create spotify-twin-data
docker run --name spotify-twin --restart unless-stopped -p 3000:3000 -v spotify-twin-data:/app/data spotify-twin
```

Put an HTTPS reverse proxy in front of port 3000. Set `APP_ORIGIN` to the exact public origin, such as `https://twins.example.com`, without a trailing slash, and preserve the browser's `Origin` header. Configure the trusted proxy to replace `X-Forwarded-For` with the actual client IP and enable `TRUST_PROXY=true` for per-IP request limiting. Without it, authentication uses a conservative shared limit. Production login sessions use secure cookies and therefore require HTTPS, including when testing the production container.

For a host without Docker:

1. Install Node.js 24+, run `npm ci`, and run `npm run build`.
2. Set `NODE_ENV=production`, `DATA_DIR` to a persistent writable directory, `APP_ORIGIN` to your public HTTPS origin, and optionally `PORT` in the process environment.
3. Run `npm start` under the host's process manager, with HTTPS in front of it.
4. Back up the database and uploads together. Stop writes during a filesystem backup, or use a SQLite-aware backup process that accounts for its WAL files. Restore into a stopped instance.

No hosting account or public deployment is configured by the repository itself. For multiple server instances, replace the SQLite/local-upload storage layer with shared database and object storage first.

## API

All account-specific endpoints require the session cookie. Mutations enforce same-origin access. Upload, authentication, and registration paths apply request limits.

| Method       | Endpoint              | Purpose                                        |
| ------------ | --------------------- | ---------------------------------------------- |
| POST         | `/api/auth/register`  | Create an account                              |
| POST         | `/api/auth/login`     | Start a session                                |
| POST         | `/api/auth/logout`    | End the current session                        |
| GET          | `/api/auth/me`        | Read the signed-in account                     |
| GET / PUT    | `/api/profile`        | Read or update your profile                    |
| GET / POST   | `/api/uploads`        | List your screenshots or upload one            |
| GET / DELETE | `/api/uploads/:id`    | View or remove an owned screenshot             |
| GET          | `/api/matches`        | Find opted-in community matches                |
| GET          | `/api/account/export` | Export your account data                       |
| DELETE       | `/api/account`        | Delete your account with password confirmation |

## Repository and design

Source repository: [a-coder4/spotify-twin](https://github.com/a-coder4/spotify-twin).

The design uses the copied project's locally hosted typography and a new visual direction inspired by [Spotify's 2026 Wrapped experience](https://newsroom.spotify.com/2026-12-02/2026-wrapped-user-experience/). Font licenses are included beside the files in `src/app/fonts/`.
