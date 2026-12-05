// WCAG 2 contrast. The card checks the company's accent colour and falls back to Ink when it fails.

const channel = (v: number) => {
  const c = v / 255
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
}

export function luminance(hex: string): number {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex)
  if (!m) return 0
  const n = parseInt(m[1], 16)
  return 0.2126 * channel(n >> 16) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255)
}

export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

export const INK = '#0E1116'

/** Accent for text on a white card: the company's choice if it reaches 4.5:1, else Ink. */
export const safeAccent = (accent: string | null | undefined, on = '#FFFFFF') =>
  accent && /^#[0-9a-f]{6}$/i.test(accent) && contrast(accent, on) >= 4.5 ? accent : INK

/** Text colour (white or Ink) that reads best on a coloured background. */
export const textOn = (bg: string) => (contrast('#FFFFFF', bg) >= contrast(INK, bg) ? '#FFFFFF' : INK)
