import { renderToStaticMarkup } from 'react-dom/server'
import groteskExt400 from '@fontsource/space-grotesk/files/space-grotesk-latin-ext-400-normal.woff2?url'
import groteskExt500 from '@fontsource/space-grotesk/files/space-grotesk-latin-ext-500-normal.woff2?url'
import groteskExt700 from '@fontsource/space-grotesk/files/space-grotesk-latin-ext-700-normal.woff2?url'
import grotesk400 from '@fontsource/space-grotesk/files/space-grotesk-latin-400-normal.woff2?url'
import grotesk500 from '@fontsource/space-grotesk/files/space-grotesk-latin-500-normal.woff2?url'
import grotesk700 from '@fontsource/space-grotesk/files/space-grotesk-latin-700-normal.woff2?url'
import monoExt400 from '@fontsource/space-mono/files/space-mono-latin-ext-400-normal.woff2?url'
import monoExt700 from '@fontsource/space-mono/files/space-mono-latin-ext-700-normal.woff2?url'
import mono400 from '@fontsource/space-mono/files/space-mono-latin-400-normal.woff2?url'
import mono700 from '@fontsource/space-mono/files/space-mono-latin-700-normal.woff2?url'
import { I18nextProvider } from 'react-i18next'
import i18n from '@/lib/i18n'
import { BLEED, CARD_H, CARD_W, CardBack, CardFront, type CardData } from './IdCard'
import { sheetPdf, singleCardPdf } from './pdf'

const LATIN = 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD'
const LATIN_EXT = 'U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF'
const FONTS: [string, number, string, string][] = [
  ['Space Grotesk', 400, grotesk400, LATIN], ['Space Grotesk', 400, groteskExt400, LATIN_EXT],
  ['Space Grotesk', 500, grotesk500, LATIN], ['Space Grotesk', 500, groteskExt500, LATIN_EXT],
  ['Space Grotesk', 700, grotesk700, LATIN], ['Space Grotesk', 700, groteskExt700, LATIN_EXT],
  ['Space Mono', 400, mono400, LATIN], ['Space Mono', 400, monoExt400, LATIN_EXT],
  ['Space Mono', 700, mono700, LATIN], ['Space Mono', 700, monoExt700, LATIN_EXT],
]

const toDataUrl = (blob: Blob) => new Promise<string>((resolve, reject) => {
  const r = new FileReader()
  r.onload = () => resolve(r.result as string)
  r.onerror = reject
  r.readAsDataURL(blob)
})
const fetchDataUrl = async (url: string) => toDataUrl(await (await fetch(url)).blob())

let fontCss: Promise<string> | null = null
/** An SVG drawn as an image cannot use page fonts, so the fonts are inlined once. */
const embeddedFonts = () => (fontCss ??= Promise.all(FONTS.map(async ([family, weight, url, range]) =>
  `@font-face{font-family:'${family}';font-weight:${weight};font-style:normal;src:url(${await fetchDataUrl(url)}) format('woff2');unicode-range:${range}}`,
)).then((r) => r.join('')))

/** Images inside the SVG must be data URLs as well. */
async function inlineImages(data: CardData): Promise<CardData> {
  const safe = async (u: string | null) => (u ? fetchDataUrl(u).catch(() => null) : null)
  const [photoUrl, logoUrl] = await Promise.all([safe(data.photoUrl), safe(data.org.logoUrl)])
  return { ...data, photoUrl, org: { ...data.org, logoUrl } }
}

/** Renders one side to a PNG data URL at `pxPerMm` (23.6 ≈ 600 dpi). */
async function rasterise(side: 'front' | 'back', data: CardData, bleed: boolean, pxPerMm = 23.6) {
  const css = await embeddedFonts()
  const Side = side === 'front' ? CardFront : CardBack
  const svg = renderToStaticMarkup(<I18nextProvider i18n={i18n}><Side data={data} bleed={bleed} fontCss={css} /></I18nextProvider>)
  const wMm = CARD_W + (bleed ? 2 * BLEED : 0), hMm = CARD_H + (bleed ? 2 * BLEED : 0)
  const w = Math.round(wMm * pxPerMm), h = Math.round(hMm * pxPerMm)
  const url = URL.createObjectURL(new Blob([svg.replace('<svg ', `<svg width="${w}" height="${h}" `)], { type: 'image/svg+xml' }))
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    await document.fonts.ready
    const canvas = document.createElement('canvas')
    canvas.width = w; canvas.height = h
    canvas.getContext('2d')!.drawImage(img, 0, 0, w, h)
    return canvas.toDataURL('image/png')
  } finally { URL.revokeObjectURL(url) }
}

const download = (href: string, name: string) => {
  const a = document.createElement('a')
  a.href = href; a.download = name
  document.body.appendChild(a); a.click(); a.remove()
}

const fileBase = (d: CardData) => `passwerk-${(d.idNumber ?? 'card').toLowerCase()}`

export async function downloadPng(data: CardData) {
  const d = await inlineImages(data)
  const [front, back] = await Promise.all([rasterise('front', d, false, 12), rasterise('back', d, false, 12)])
  download(front, `${fileBase(data)}-front.png`)
  download(back, `${fileBase(data)}-back.png`)
}

export async function downloadPdf(data: CardData) {
  const d = await inlineImages(data)
  const [front, back] = await Promise.all([rasterise('front', d, true), rasterise('back', d, true)])
  singleCardPdf(front, back).save(`${fileBase(data)}.pdf`)
}

export async function downloadSheet(cards: CardData[]) {
  const sides = []
  for (const c of cards) {
    const d = await inlineImages(c)
    sides.push({ front: await rasterise('front', d, true, 14), back: await rasterise('back', d, true, 14) })
  }
  sheetPdf(sides).save(`passwerk-cards-${new Date().toISOString().slice(0, 10)}.pdf`)
}
