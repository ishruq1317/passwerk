import { expect, test } from '@playwright/test'
import { enterDemo, PASSWORD, rejectCookies, signUpCompany, uniqueEmail } from './helpers'

test('sign up, sign out and sign in again', async ({ page }) => {
  const email = uniqueEmail('signup')
  await signUpCompany(page, 'E2E Bau GmbH', email)
  await expect(page.getByRole('heading', { name: 'Setup' })).toBeVisible()

  await page.getByRole('button', { name: 'Sign out' }).click()
  await expect(page).toHaveURL(/\/en\/login/) // sign-out is async; going on earlier can beat it
  await page.goto('/en/app/dashboard')
  await expect(page).toHaveURL(/\/en\/login\?next=/)

  await page.locator('#email').fill(email)
  await page.locator('#password').fill(PASSWORD)
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page).toHaveURL(/\/en\/app\/dashboard/)
})

test('wrong password shows an error and stays on the page', async ({ page }) => {
  await page.goto('/en/login')
  await rejectCookies(page)
  await page.locator('#email').fill('nobody@example.com')
  await page.locator('#password').fill('not the right one')
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page.getByRole('alert')).toBeVisible()
  await expect(page).toHaveURL(/\/en\/login/)
})

test('demo entry opens a fictional company', async ({ page }) => {
  await enterDemo(page, 'admin')
  await expect(page.getByText('You are in a demo company')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible()
})

test('onboarding a worker through a join code, then issuing their card', async ({ browser }) => {
  const admin = await browser.newPage()
  await signUpCompany(admin, 'Join Code Test AG', uniqueEmail('admin'))
  await admin.getByRole('tab', { name: 'Join code' }).click()
  const link = await admin.locator('code', { hasText: '/join/' }).innerText()

  const worker = await browser.newPage()
  await worker.goto(new URL(link).pathname)
  await rejectCookies(worker)
  await expect(worker.getByRole('heading', { name: 'Join Join Code Test AG' })).toBeVisible()
  await worker.locator('#fullName').fill('Wiktor Testowy')
  await worker.locator('#email').fill(uniqueEmail('worker'))
  await worker.locator('#password').fill(PASSWORD)
  await worker.locator('#terms').click()
  await worker.getByRole('button', { name: 'Join', exact: true }).click()
  await expect(worker).toHaveURL(/\/en\/app\/(card|profile)/, { timeout: 30_000 })

  await admin.goto('/en/app/workers')
  await admin.getByRole('link', { name: 'Wiktor Testowy' }).click()
  await admin.getByTestId('issue-card').click()
  await expect(admin.getByText('Card issued')).toBeVisible()
  await expect(admin.getByText(/PW-[0-9A-Z]{4}-[0-9A-Z]{4}/).first()).toBeVisible()
})
