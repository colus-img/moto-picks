# MotoPicks

[![CI](https://github.com/colus-img/moto-picks/actions/workflows/ci.yml/badge.svg)](https://github.com/colus-img/moto-picks/actions/workflows/ci.yml)

**This is an unofficial MotoGP prediction game site. It is not affiliated with MotoGP in any way.**

日本語: [README.ja.md](README.ja.md)

## About this service

This is the source code for a web site built around a simple idea: predicting which riders will finish 1st–3rd at MotoGP races helps you learn more about MotoGP and enjoy cheering for them.

Participants predict the top three for each Grand Prix Sprint and race before the deadline. Points are based on the championship points the predicted riders actually earn in the race, and if a predicted finishing position matches exactly, you earn double that rider's points as a bonus. Earned points have no real-world value and this is not gambling — at most, it is something to brag about on social media.

- The Sprint deadline is before practice starts; the race deadline is just before the start. The server clock is authoritative.
- Accounts are anonymous and created per browser on the first prediction. An account can be moved to another browser with a one-time code. No personal information is collected.
- Usernames are public, but user IDs are private and shown only on your own record page.
- During a race, provisional points are shown from live timing. A cron job detects the finish every minute and finalizes the results.
- Season resets and social media posting are not implemented.

## Scoring

Sprint: `12 / 9 / 7 / 6 / 5 / 4 / 3 / 2 / 1` for positions 1–9.
Race: `25 / 20 / 16 / 13 / 11 / 10 / 9 / 8 / 7 / 6 / 5 / 4 / 3 / 2 / 1` for positions 1–15.

If a predicted rider finishes in exactly the predicted position, you earn double that rider's points.

## Tech stack

- Hono + slm-neo (server-side HTML) + htmx on Cloudflare Workers
- Cloudflare D1 with Drizzle ORM, KV for cache and rate limits
- `hono-sessions` with an encrypted cookie for anonymous sessions
- Stylus compiled to a single stylesheet at build time
- Vitest for unit/integration tests, Playwright for the browser flow in CI

## Local development

```bash
npm ci
npm run verify        # typecheck + tests + build
npm run dev           # Vite dev server
```

Node.js 24 is expected.

To prepare the local database:

```bash
npm run db:migrate:local
```

## Project layout

| Path | Purpose |
|------|---------|
| `src/` | Hono app, routes, auth, sync, scoring and cron handlers |
| `views/` | slm-neo templates (`pages/`, `fragments/`, `layout.slm`) |
| `db/` | Drizzle schema and D1 client |
| `migrations/` | D1 SQL migrations |
| `tests/e2e/` | Playwright browser flow |
| `scripts/` | Vite plugin for slm-neo |
| `.github/workflows/ci.yml` | verify and e2e jobs |

## Deployment

`wrangler.toml` contains placeholder D1/KV IDs (`local`). Before deploying, replace them with real IDs and configure these secrets:

- `AUTH_SECRET` — at least 32 characters
- `ADMIN_USER_IDS` — comma-separated user IDs; if unset, all admin routes are denied
- `TURNSTILE_SECRET_KEY` — optional; verification is enabled only when set
- `TURNSTILE_HOSTNAME` / `TURNSTILE_ACTION` — optional; when set, the Siteverify response must match

Static assets are served from `dist/` via the Workers `[assets]` configuration. A deployment runbook is kept private.

## License

[MIT](LICENSE)
