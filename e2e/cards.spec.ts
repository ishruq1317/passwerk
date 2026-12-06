import { expect, test, type Page } from '@playwright/test'
import { readBarcodes } from 'zxing-wasm/reader'
import { enterDemo, fakeCamera } from './helpers'

async function openWorker(page: Page, name: string) {
  await page.goto('/en/app/workers')
  await page.getByRole('link', { name }).click()
  await expect(page.getByRole('heading', { name })).toBeVisible()
}

const qrUrl = (page: Page) => page.locator('[data-qr]').first().getAttribute('data-qr')

test('approving a certificate from the review queue', async ({ page }) => {
  await enterDemo(page, 'admin')
  await page.goto('/en/app/reviews')
  const items = page.getByTestId('review-item')
  await expect(items.first()).toBeVisible() // count() does not wait for the list to load
  const before = await items.count()
  await items.first().getByRole('button', { name: 'Approve' }).click()
  await expect(page.getByText('Approved').first()).toBeVisible()
  await expect(items).toHaveCount(before - 1)
})

test('the printed QR code decodes to the card\'s verification link', async ({ page }) => {
  await enterDemo(page, 'admin')
  await openWorker(page, 'Anna Kowalska')
  const url = await qrUrl(page)
  expect(url).toMatch(/\/v\/[A-Za-z0-9_-]{22}$/)
  await page.getByRole('button', { name: 'Show the back of the card' }).click()
  const png = await page.locator('[data-qr]').first().locator('xpath=ancestor::*[name()="svg"][1]').screenshot({ scale: 'device' })
  const [code] = await readBarcodes(new Blob([png]), { formats: ['QRCode'] })
  expect(code?.text).toBe(url)
})

test('a scan logs an entry', async ({ page }) => {
  await enterDemo(page, 'admin')
  await openWorker(page, 'Marco Bianchi')
  const url = (await qrUrl(page))!
  await fakeCamera(page, url)
  await page.goto('/en/app/scan')
  const result = page.getByTestId('scan-result')
  await expect(result).toBeVisible({ timeout: 30_000 })
  await expect(result).toHaveAttribute('data-status', 'clear')
  await expect(result.getByText('Marco Bianchi')).toBeVisible()
  await page.getByTestId('log-in').click()
  await expect(page.getByText(/Entry logged at/)).toBeVisible()
  await page.goto('/en/app/access-log')
  await expect(page.getByRole('row', { name: /Marco Bianchi/ }).first()).toBeVisible()
})

test('suspending a card turns the public check red', async ({ page, context }) => {
  await enterDemo(page, 'admin')
  await openWorker(page, 'Élodie Laurent')
  const url = (await qrUrl(page))!
  await page.getByRole('button', { name: 'Suspend' }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Suspend' }).click()
  await expect(page.getByText('Card suspended')).toBeVisible()

  const anon = await context.browser()!.newPage()
  await anon.goto(new URL(url).pathname)
  await expect(anon.getByTestId('verify-status')).toHaveAttribute('data-status', 'not_cleared')
})
