import { defineConfig, devices } from '@playwright/test'

// Runs against E2E_BASE_URL (e.g. the live site), or builds' preview server on :4319.
const baseURL = process.env.E2E_BASE_URL ?? 'http://localhost:4319'

export default defineConfig({
  testDir: 'e2e',
  testIgnore: 'screenshots/**',
  timeout: 60_000,
  expect: { timeout: 15_000 },
  fullyParallel: true,
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 2 : undefined,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: { baseURL, trace: 'retain-on-failure', locale: 'en-GB', timezoneId: 'Europe/Berlin' },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: process.env.E2E_BASE_URL ? undefined : { command: 'npm run preview -- --port 4319 --strictPort', url: baseURL, reuseExistingServer: !process.env.CI },
})
