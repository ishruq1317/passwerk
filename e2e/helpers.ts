import { expect, type Page } from '@playwright/test'
import QRCode from 'qrcode'

/** Dismisses the cookie banner with "Reject all", as most tests do not care about it. */
export async function rejectCookies(page: Page) {
  // The banner appears once its translation has loaded, so give it a moment.
  await page.getByRole('button', { name: 'Reject all' }).first().click({ timeout: 5000 }).catch(() => {})
}

export async function enterDemo(page: Page, role: 'admin' | 'checker' | 'worker') {
  await page.goto('/en/login')
  await rejectCookies(page)
  await page.getByTestId(`demo-${role}`).click()
  await expect(page).toHaveURL(new RegExp(`/en/app/${role === 'admin' ? 'dashboard' : role === 'checker' ? 'scan' : 'card'}`), { timeout: 30_000 })
}

export const uniqueEmail = (tag: string) => `e2e-${tag}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}@example.com`
export const PASSWORD = 'correct horse battery 42'

export async function signUpCompany(page: Page, company: string, email: string) {
  await page.goto('/en/signup')
  await rejectCookies(page)
  await page.locator('#company').fill(company)
  await page.locator('#email').fill(email)
  await page.locator('#password').fill(PASSWORD)
  await page.locator('#terms').click()
  await page.getByRole('button', { name: 'Create company' }).click()
  await expect(page).toHaveURL(/\/en\/app\/setup/, { timeout: 30_000 })
}

/**
 * Replaces the camera with a canvas that shows a QR code for `text`, so the real scanner
 * (BarcodeDetector or the zxing ponyfill) reads it like a printed card.
 */
export async function fakeCamera(page: Page, text: string) {
  const dataUrl = await QRCode.toDataURL(text, { margin: 4, width: 480, errorCorrectionLevel: 'M' })
  await page.addInitScript((src) => {
    const img = new Image()
    img.src = src
    const fake = async () => {
      const canvas = Object.assign(document.createElement('canvas'), { width: 640, height: 480 })
      const ctx = canvas.getContext('2d')!
      await img.decode()
      const draw = () => { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, 640, 480); ctx.drawImage(img, 120, 20, 440, 440); requestAnimationFrame(draw) }
      draw()
      return canvas.captureStream(15)
    }
    Object.defineProperty(navigator, 'mediaDevices', { value: { getUserMedia: fake, enumerateDevices: async () => [] }, configurable: true })
  }, dataUrl)
}
