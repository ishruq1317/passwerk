import { defineConfig, devices } from '@playwright/test'
import base from './playwright.config'

// npm run screenshots: real app, demo data → docs/screenshots/*.png and public/screens/*.jpg
export default defineConfig({
  ...base,
  testDir: 'e2e/screenshots',
  testIgnore: undefined,
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: 'list',
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 } }],
})
