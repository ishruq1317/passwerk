import { expect, test } from '@playwright/test'

const OPTIONAL_KEYS = ['passwerk.theme', 'passwerk.site']

test('after Reject all, a reload makes no third-party request and writes no optional storage', async ({ page, baseURL }) => {
  await page.goto('/en')
  await page.getByRole('button', { name: 'Reject all' }).first().click()

  const origins = new Set<string>()
  page.on('request', (r) => { if (!r.url().startsWith('data:') && !r.url().startsWith('blob:')) origins.add(new URL(r.url()).origin) })
  await page.reload()
  await page.waitForLoadState('networkidle')
  // Choosing a theme is a preference; with preferences rejected it must not be stored.
  await page.getByRole('button', { name: 'Theme' }).click()
  await page.getByRole('menuitemradio', { name: 'Dark' }).click()

  const supabase = process.env.VITE_SUPABASE_URL ? new URL(process.env.VITE_SUPABASE_URL).origin : null
  const thirdParty = [...origins].filter((o) => o !== new URL(baseURL!).origin && o !== supabase)
  expect(thirdParty).toEqual([])
  const keys = await page.evaluate(() => Object.keys(localStorage))
  expect(keys.filter((k) => OPTIONAL_KEYS.includes(k))).toEqual([])
  await expect(page.getByRole('button', { name: 'Reject all' })).toBeHidden()
})

test('the banner language menu changes the banner and the page', async ({ page }) => {
  await page.goto('/en')
  const banner = page.locator('#cc-main')
  await expect(banner.getByText('Your privacy')).toBeVisible()
  await banner.locator('#cc-lang').selectOption('de')
  await expect(page).toHaveURL(/\/de$/)
  await expect(page.locator('html')).toHaveAttribute('lang', 'de')
  await expect(banner.getByText('Your privacy')).toBeHidden()
})

test('Cookie settings reopens the choices and a change applies without reload', async ({ page }) => {
  await page.goto('/en')
  await page.getByRole('button', { name: 'Reject all' }).first().click()
  await page.getByRole('contentinfo').getByRole('button', { name: 'Cookie settings' }).click()
  const prefs = page.locator('#cc-main .pm')
  await expect(prefs).toBeVisible()
  await prefs.locator('input.section__toggle[value="preferences"]').check({ force: true })
  await prefs.getByRole('button', { name: 'Save my choices' }).click()

  await page.getByRole('button', { name: 'Theme' }).click()
  await page.getByRole('menuitemradio', { name: 'Dark' }).click()
  await expect(page.locator('html')).toHaveClass(/dark/)
  expect(await page.evaluate(() => localStorage.getItem('passwerk.theme'))).toBe('dark')
})
