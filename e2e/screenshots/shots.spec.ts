import { mkdirSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { enterDemo, fakeCamera } from '../helpers'

mkdirSync('docs/screenshots', { recursive: true })
mkdirSync('public/screens', { recursive: true })

async function save(page: Page, name: string, opts: { landing?: boolean } = {}) {
  await page.waitForLoadState('networkidle')
  await page.evaluate(() => document.fonts.ready)
  await page.screenshot({ path: `docs/screenshots/${name}.png` })
  if (opts.landing !== false) await page.screenshot({ path: `public/screens/${name}.jpg`, type: 'jpeg', quality: 78 })
}

test('admin screens', async ({ page }) => {
  await enterDemo(page, 'admin')
  await save(page, 'dashboard')
  await page.goto('/en/app/workers')
  await save(page, 'workers', { landing: false })
  await page.getByRole('link', { name: 'Jonas Weber' }).click()
  await expect(page.getByRole('heading', { name: 'Jonas Weber' })).toBeVisible()
  await save(page, 'worker')
  await page.goto('/en/app/reviews')
  await save(page, 'reviews')
  await page.goto('/en/app/cards')
  await page.getByRole('checkbox', { name: 'Select all' }).click()
  await save(page, 'cards')
  await page.goto('/en/app/access-log')
  await save(page, 'access-log')
  await page.goto('/en/app/setup?tab=requirements')
  await save(page, 'setup', { landing: false })
})

test('scanner result', async ({ page }) => {
  await enterDemo(page, 'admin')
  await page.goto('/en/app/workers')
  await page.getByRole('link', { name: 'Anna Kowalska' }).click()
  const url = await page.locator('[data-qr]').first().getAttribute('data-qr')
  await fakeCamera(page, url!)
  await page.goto('/en/app/scan')
  await expect(page.getByTestId('scan-result')).toBeVisible({ timeout: 30_000 })
  await save(page, 'scanner')
})

test('phone views', async ({ browser }) => {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 })
  await enterDemo(page, 'worker')
  await save(page, 'mobile-card', { landing: false })
  await page.goto('/v/s7ozav1SNFDk-voyLwixAA')
  await expect(page.getByTestId('verify-status')).toBeVisible()
  await save(page, 'mobile-verify', { landing: false })
})

test('landing', async ({ page }) => {
  await page.goto('/en')
  await page.getByRole('button', { name: 'Reject all' }).first().click()
  await save(page, 'landing', { landing: false })
})

test('card hero, light and dark', async ({ page }) => {
  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme })
    await page.goto('/en')
    await page.getByRole('button', { name: 'Reject all' }).first().click({ timeout: 5000 }).catch(() => {})
    await page.addStyleTag({ content: 'figure p { visibility: hidden }' })
    await page.evaluate(() => document.fonts.ready)
    const card = page.locator('figure [role="button"]').first()
    const shot = async (name: string) => {
      const b = (await card.boundingBox())!
      await page.screenshot({ path: `docs/${name}-${scheme}.png`, clip: { x: b.x - 16, y: b.y - 16, width: b.width + 32, height: b.height + 32 } })
    }
    await shot('card-front')
    await card.click()
    await page.waitForTimeout(800)
    await shot('card-back')
  }
})
