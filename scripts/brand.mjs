// Generates the brand files and demo illustrations. Run with: npm run brand
// Output: public/brand/*, public/favicon.svg, public/*.png icons, public/og.png, docs/social-preview.png,
// public/demo/portraits/p1..p10.svg, public/demo/certificate.svg.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import opentype from 'opentype.js'
import { chromium } from '@playwright/test'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const out = (p, data) => { mkdirSync(dirname(join(root, p)), { recursive: true }); writeFileSync(join(root, p), data) }
const INK = '#0E1116', COBALT = '#2F5BFF', PAPER = '#F6F7F9', STEEL = '#5B6472'

// --- Mark and logo (letters as paths, so the logo renders without the font) ---
const mark = (stroke) => `<rect x="2.5" y="6.5" width="27" height="19" rx="3.5" fill="none" stroke="${stroke}" stroke-width="2.6"/>
<rect x="19" y="15" width="3" height="3" rx="0.8" fill="${stroke}"/><rect x="23.5" y="15" width="3" height="3" rx="0.8" fill="${stroke}"/>
<rect x="19" y="19.5" width="3" height="3" rx="0.8" fill="${stroke}"/><rect x="23.5" y="19.5" width="3" height="3" rx="0.8" fill="${COBALT}"/>`

const fontFile = join(root, 'node_modules/@fontsource/space-grotesk/files/space-grotesk-latin-700-normal.woff')
const buf = readFileSync(fontFile)
const font = opentype.parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength))
function logo(colour) {
  const size = 40, markH = 48, gap = 10
  const textW = font.getAdvanceWidth('Passwerk', size, { kerning: true })
  const path = font.getPath('Passwerk', markH + gap, 38, size, { kerning: true }).toPathData(2)
  const w = Math.ceil(markH + gap + textW + 2)
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} 52" width="${w}" height="52" role="img" aria-label="Passwerk">
<g transform="translate(0 2) scale(1.5)">${mark(colour)}</g>
<path fill="${colour}" d="${path}"/>
</svg>
`
}
out('public/brand/logo.svg', logo(INK))
out('public/brand/logo-white.svg', logo('#FFFFFF'))
out('public/brand/mark.svg', `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">${mark(INK)}</svg>\n`)
out('public/favicon.svg', `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">
<style>.s{stroke:${INK};fill:${INK}}@media (prefers-color-scheme:dark){.s{stroke:#fff;fill:#fff}}</style>
<rect class="s" x="2.5" y="6.5" width="27" height="19" rx="3.5" fill="none" style="fill:none" stroke-width="2.6"/>
<rect class="s" x="19" y="15" width="3" height="3" rx="0.8"/><rect class="s" x="23.5" y="15" width="3" height="3" rx="0.8"/>
<rect class="s" x="19" y="19.5" width="3" height="3" rx="0.8"/><rect x="23.5" y="19.5" width="3" height="3" rx="0.8" fill="${COBALT}"/>
</svg>
`)

// --- Demo portraits: generated illustrations, not photos of anyone ---
const SKIN = ['#F1C27D', '#8D5524', '#E0AC69', '#FFDBAC', '#C68642', '#A0522D', '#F3D3B0', '#6B3E26', '#D9A066', '#B97A56']
const HAIR = ['#2C1B10', '#1C1C1C', '#B55239', '#5A3825', '#D9B26F', '#1C1C1C', '#7A7A7A', '#2C1B10', '#5A3825', '#3B2A20']
const BG = ['#DCE6FF', '#E3F1E8', '#F7EBD9', '#EDE3F7', '#DDEFF0', '#F4E1E1', '#E6E9EE', '#E8F0DA', '#F2E8D5', '#DFE7F3']
const SHIRT = ['#F2B705', '#2F5BFF', '#E8590C', '#37474F', '#F2B705', '#2E7D32', '#E8590C', '#455A64', '#F2B705', '#1E3A8A']
const STYLE = ['short', 'long', 'bun', 'curly', 'bald', 'short', 'scarf', 'curly', 'long', 'short']
function portrait(i) {
  const s = SKIN[i], h = HAIR[i], st = STYLE[i]
  const hair = {
    short: `<path d="M64 118c-2-38 22-60 44-60s46 20 44 60c-6-18-20-30-44-30s-38 12-44 30z" fill="${h}"/>`,
    long: `<path d="M58 170c-10-60 6-112 50-112s60 52 50 112l-14-6c4-30 2-56-6-70-8 10-24 16-44 16-8 14-10 32-8 60z" fill="${h}"/>`,
    bun: `<circle cx="108" cy="52" r="16" fill="${h}"/><path d="M64 116c-2-36 20-56 44-56s46 20 44 56c-8-16-22-26-44-26s-36 10-44 26z" fill="${h}"/>`,
    curly: `<g fill="${h}">${[70, 84, 98, 112, 126, 140].map((x, k) => `<circle cx="${x + (k % 2) * 2}" cy="${80 - (k % 3) * 6}" r="16"/>`).join('')}<circle cx="64" cy="100" r="12"/><circle cx="152" cy="100" r="12"/></g>`,
    bald: `<path d="M70 128c0 32 16 52 38 52s38-20 38-52c-6 14-18 22-38 22s-32-8-38-22z" fill="${h}"/>`,
    scarf: `<path d="M56 190c-8-80 10-136 52-136s60 56 52 136l-12-2c4-40 0-70-10-84-6 4-18 6-30 6s-24-2-30-6c-10 14-14 44-10 84z" fill="#3D5A80"/>`,
  }[st]
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 215 275" width="430" height="550">
<title>Generated illustration for demo data</title>
<rect width="215" height="275" fill="${BG[i]}"/>
<path d="M20 275c4-50 40-74 88-74s84 24 88 74z" fill="${SHIRT[i]}"/>
${SHIRT[i] === '#F2B705' || SHIRT[i] === '#E8590C' ? '<path d="M60 275l10-62M156 275l-10-62" stroke="#E6E9EE" stroke-width="8"/>' : ''}
<path d="M94 176h28v34c-8 6-20 6-28 0z" fill="${s}"/>
<ellipse cx="108" cy="122" rx="40" ry="50" fill="${s}"/>
<ellipse cx="68" cy="126" rx="7" ry="10" fill="${s}"/><ellipse cx="148" cy="126" rx="7" ry="10" fill="${s}"/>
${hair}
<circle cx="93" cy="122" r="3.6" fill="${INK}"/><circle cx="123" cy="122" r="3.6" fill="${INK}"/>
<path d="M96 148c7 6 17 6 24 0" stroke="${INK}" stroke-width="3" fill="none" stroke-linecap="round" opacity=".7"/>
</svg>
`
}
for (let i = 0; i < 10; i++) out(`public/demo/portraits/p${i + 1}.svg`, portrait(i))

out('public/demo/certificate.svg', `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 595 842" width="595" height="842" font-family="Space Grotesk, Arial, sans-serif">
<rect width="595" height="842" fill="#fff"/><rect x="24" y="24" width="547" height="794" fill="none" stroke="${STEEL}" stroke-width="2"/>
<rect x="24" y="24" width="547" height="44" fill="#D98E04"/>
<text x="297" y="53" text-anchor="middle" font-size="18" font-weight="700" fill="${INK}">DEMO – NOT A REAL CERTIFICATE</text>
<text x="297" y="190" text-anchor="middle" font-size="34" font-weight="700" fill="${INK}">Certificate of training</text>
<text x="297" y="250" text-anchor="middle" font-size="18" fill="${STEEL}">This is to certify that</text>
<text x="297" y="300" text-anchor="middle" font-size="28" font-weight="700" fill="${INK}">Demo Worker</text>
<text x="297" y="350" text-anchor="middle" font-size="18" fill="${STEEL}">has completed the course</text>
<text x="297" y="400" text-anchor="middle" font-size="24" font-weight="700" fill="${COBALT}">Site safety (demo)</text>
<text x="120" y="560" font-size="15" fill="${STEEL}">Issued by: Example Training Centre (fictional)</text>
<text x="120" y="590" font-size="15" fill="${STEEL}">Sample file used by the Passwerk demo</text>
<circle cx="450" cy="680" r="56" fill="none" stroke="${COBALT}" stroke-width="4"/><text x="450" y="687" text-anchor="middle" font-size="18" font-weight="700" fill="${COBALT}">DEMO</text>
</svg>
`)

// --- PNG icons and share images, rendered with Chromium and the self-hosted fonts ---
const fontUrl = (f) => `data:font/woff2;base64,${readFileSync(join(root, 'node_modules/@fontsource', f)).toString('base64')}`
const fontCss = `@font-face{font-family:G;font-weight:700;src:url(${fontUrl('space-grotesk/files/space-grotesk-latin-700-normal.woff2')})}
@font-face{font-family:G;font-weight:400;src:url(${fontUrl('space-grotesk/files/space-grotesk-latin-400-normal.woff2')})}
@font-face{font-family:M;font-weight:400;src:url(${fontUrl('space-mono/files/space-mono-latin-400-normal.woff2')})}`
const portraitData = `data:image/svg+xml;base64,${Buffer.from(portrait(4)).toString('base64')}`
const logoWhite = `data:image/svg+xml;base64,${Buffer.from(logo('#FFFFFF')).toString('base64')}`

const share = (w, h) => `<!doctype html><html><head><style>${fontCss}
*{margin:0;box-sizing:border-box}body{width:${w}px;height:${h}px;background:${INK};color:#fff;font-family:G;display:flex;align-items:center;padding:0 ${w * 0.07}px;gap:${w * 0.05}px;overflow:hidden}
.l{flex:1}.l img{height:52px}.h{font-size:${w * 0.044}px;line-height:1.12;font-weight:700;margin-top:36px;letter-spacing:-.01em}.s{margin-top:20px;font-size:${w * 0.019}px;color:#C9CED6;font-weight:400;line-height:1.4}
.card{width:${w * 0.36}px;aspect-ratio:85.6/53.98;background:#fff;border-radius:18px;color:${INK};transform:rotate(-5deg);display:grid;grid-template-columns:30% 1fr;gap:16px;padding:22px;position:relative;box-shadow:0 20px 50px rgba(0,0,0,.35)}
.card img{width:100%;aspect-ratio:21.5/27.5;border-radius:6px;object-fit:cover}.n{font-size:24px;font-weight:700}.t{font-size:16px;color:${STEEL};margin-top:4px}
.id{font-family:M;font-size:16px;margin-top:14px}.org{font-size:13px;font-weight:700;color:${COBALT};margin-bottom:10px}
.band{position:absolute;left:0;right:0;bottom:0;height:14px;background:#1E3A8A;border-radius:0 0 18px 18px}
.ok{position:absolute;right:-28px;top:-30px;background:#157F45;color:#fff;border-radius:12px;padding:10px 16px;font-size:20px;font-weight:700;transform:rotate(5deg)}</style></head>
<body><div class="l"><img src="${logoWhite}" alt=""><div class="h">Know who is cleared before they step on site</div>
<div class="s">Photo ID cards with a QR code, certificates in one place, and a green or red answer at the gate.</div></div>
<div class="card"><img src="${portraitData}" alt=""><div><div class="org">PASSWERK SHOWCASE (DEMO)</div><div class="n">Alex Example</div><div class="t">Site engineer</div><div class="id">PW-7K4M-2Q9Z</div></div>
<div class="band"></div><div class="ok">✓ Cleared</div></div></body></html>`

const iconPage = (size, pad, bg) => `<!doctype html><html><head><style>*{margin:0}body{width:${size}px;height:${size}px;background:${bg};display:grid;place-items:center}</style></head>
<body><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="${size - pad * 2}" height="${size - pad * 2}">${mark(bg === INK ? '#FFFFFF' : INK)}</svg></body></html>`

const browser = await chromium.launch()
const shot = async (html, w, h, file) => {
  const page = await browser.newPage({ viewport: { width: w, height: h } })
  await page.setContent(html, { waitUntil: 'load' })
  await page.evaluate(() => document.fonts.ready)
  out(file, await page.screenshot({ type: 'png' }))
  await page.close()
}
await shot(share(1200, 630), 1200, 630, 'public/og.png')
await shot(share(1280, 640), 1280, 640, 'docs/social-preview.png')
await shot(iconPage(180, 22, PAPER), 180, 180, 'public/apple-touch-icon.png')
await shot(iconPage(192, 24, PAPER), 192, 192, 'public/icon-192.png')
await shot(iconPage(512, 96, PAPER), 512, 512, 'public/icon-512.png')
await shot(iconPage(512, 140, INK), 512, 512, 'public/icon-maskable-512.png')
await browser.close()

out('public/manifest.webmanifest', JSON.stringify({
  name: 'Passwerk', short_name: 'Passwerk', start_url: '/', display: 'standalone', background_color: PAPER, theme_color: INK,
  icons: [
    { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
    { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
    { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
  ],
}, null, 2) + '\n')
console.log('brand assets written')
