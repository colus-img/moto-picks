import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
  testDir: './tests/e2e',
  timeout: 60_000,
  fullyParallel: false,
  workers: 1,
  use: {
    baseURL: 'http://127.0.0.1:8787',
    trace: 'on-first-retry',
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
  ],
  webServer: {
    command: 'npm run build && npm run db:migrate:local && npx wrangler d1 execute motogp-pick-local --local --file=tests/e2e/seed.sql && printf \'AUTH_SECRET=%s\\n\' "${AUTH_SECRET:-e2e-auth-secret-at-least-32-characters-long}" > .dev.vars && npx wrangler dev --local --port 8787',
    url: 'http://127.0.0.1:8787/races/race1/predict',
    reuseExistingServer: false,
    timeout: 180_000,
    env: {
      AUTH_SECRET: process.env.AUTH_SECRET ?? 'e2e-auth-secret-at-least-32-characters-long',
    },
  },
})
