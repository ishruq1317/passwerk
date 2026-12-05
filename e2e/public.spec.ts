import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { enterDemo, rejectCookies } from './helpers'

const SHOWCASE = 's7ozav1SNFDk-voyLwixAA'

test('the public check shows only the public fields', async ({ page }) => {
  const res = page.waitForResponse((r) => r.url().includes('/functions/v1/verify'))
  await page.goto(`/v/${SHOWCASE}`)
  const body = await (await res).json()
  expect(Object.keys(body).sort()).toEqual(['employer', 'full_name', 'organisation', 'photo_url', 'status', 'trade', 'valid_until'])
  expect(Object.keys(body.organisation).sort()).toEqual(['accent', 'logo_url', 'name'])
  await expect(page.getByTestId('verify-status')).toHaveAttribute('data-status', 'cleared')
  await expect(page.getByText('Alex Example')).toBeVisible()
  expect(await page.locator('meta[name="robots"]').getAttribute('content')).toContain('noindex')
})

test('an unknown token is not a valid card', async ({ page }) => {
  await page.goto('/v/AAAAAAAAAAAAAAAAAAAAAA')
  await expect(page.getByTestId('verify-status')).toHaveAttribute('data-status', 'invalid')
})

test('switching language changes the URL and the page', async ({ page }) => {
  await page.goto('/en')
  await rejectCookies(page)
  const title = await page.getByRole('heading', { level: 1 }).innerText()
  await page.getByRole('button', { name: /^Language:/ }).first().click()
  await page.getByRole('menuitemradio', { name: 'Deutsch' }).click()
  await expect(page).toHaveURL(/\/de$/)
  await expect(page.locator('html')).toHaveAttribute('lang', 'de')
  await expect(page.getByRole('heading', { level: 1 })).not.toHaveText(title)
})

for (const scheme of ['light', 'dark'] as const) for (const path of ['/en', '/en/login', '/en/signup', `/v/${SHOWCASE}`, '/en/privacy', '/en/cookies']) {
  test(`no accessibility violations on ${path} (${scheme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme })
    await page.goto(path)
    await rejectCookies(page)
    await page.waitForLoadState('networkidle')
    const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze()
    expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([])
  })
}

test('no accessibility violations in the signed-in app', async ({ page }) => {
  await enterDemo(page, 'admin')
  for (const path of ['/en/app/dashboard', '/en/app/workers', '/en/app/setup', '/en/app/access-log']) {
    await page.goto(path)
    await page.waitForLoadState('networkidle')
    const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze()
    expect(violations.map((v) => `${path} ${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([])
  }
})
