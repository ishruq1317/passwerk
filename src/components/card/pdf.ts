import { jsPDF } from 'jspdf'

// Print layouts in millimetres. Images passed in are rendered with 3 mm bleed on every side.
export const TRIM_W = 85.6
export const TRIM_H = 53.98
export const BLEED_MM = 3
export const SLOT_W = TRIM_W + 2 * BLEED_MM // 91.6
export const SLOT_H = TRIM_H + 2 * BLEED_MM // 59.98

function cropMark(doc: jsPDF, x1: number, y1: number, x2: number, y2: number) {
  // White under black so the mark shows on any background.
  doc.setDrawColor(255, 255, 255); doc.setLineWidth(0.45); doc.line(x1, y1, x2, y2)
  doc.setDrawColor(0, 0, 0); doc.setLineWidth(0.15); doc.line(x1, y1, x2, y2)
}

/** One card at true size: page = card + bleed. Page 1 front, page 2 back. Crop marks sit in the bleed. */
export function singleCardPdf(front: string, back: string): jsPDF {
  const doc = new jsPDF({ unit: 'mm', format: [SLOT_W, SLOT_H], orientation: 'landscape', compress: true })
  const sides = [front, back]
  sides.forEach((img, i) => {
    if (i > 0) doc.addPage([SLOT_W, SLOT_H], 'landscape')
    doc.addImage(img, 'PNG', 0, 0, SLOT_W, SLOT_H, undefined, 'FAST')
    const b = BLEED_MM, L = 2.4
    for (const [x, y] of [[b, b], [b + TRIM_W, b], [b, b + TRIM_H], [b + TRIM_W, b + TRIM_H]] as const) {
      const outX = x === b ? 0 : SLOT_W, outY = y === b ? 0 : SLOT_H
      cropMark(doc, outX, y, outX + (x === b ? L : -L), y)
      cropMark(doc, x, outY, x, outY + (y === b ? L : -L))
    }
  })
  doc.setProperties({ title: 'Passwerk ID card', creator: 'Passwerk' })
  return doc
}

const A4_W = 210, A4_H = 297, COLS = 2, ROWS = 4
const MX = (A4_W - COLS * SLOT_W) / 2
const MY = (A4_H - ROWS * SLOT_H) / 2

/** A4 sheets of eight cards (2 × 4). Fronts on odd pages, backs mirrored on even pages for long-edge duplex. */
export function sheetPdf(cards: { front: string; back: string }[]): jsPDF {
  const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait', compress: true })
  for (let start = 0; start < cards.length; start += COLS * ROWS) {
    const chunk = cards.slice(start, start + COLS * ROWS)
    for (const side of ['front', 'back'] as const) {
      if (start > 0 || side === 'back') doc.addPage('a4', 'portrait')
      chunk.forEach((c, i) => {
        const row = Math.floor(i / COLS)
        const col = side === 'front' ? i % COLS : COLS - 1 - (i % COLS)
        doc.addImage(c[side], 'PNG', MX + col * SLOT_W, MY + row * SLOT_H, SLOT_W, SLOT_H, undefined, 'FAST')
      })
      // Crop marks in the outer margin, lined up with every trim edge.
      const L = 6
      for (let col = 0; col < COLS; col++) for (const x of [MX + col * SLOT_W + BLEED_MM, MX + col * SLOT_W + BLEED_MM + TRIM_W]) {
        cropMark(doc, x, MY - 2 - L, x, MY - 2)
        cropMark(doc, x, MY + ROWS * SLOT_H + 2, x, MY + ROWS * SLOT_H + 2 + L)
      }
      for (let row = 0; row < ROWS; row++) for (const y of [MY + row * SLOT_H + BLEED_MM, MY + row * SLOT_H + BLEED_MM + TRIM_H]) {
        cropMark(doc, MX - 2 - L, y, MX - 2, y)
        cropMark(doc, MX + COLS * SLOT_W + 2, y, MX + COLS * SLOT_W + 2 + L, y)
      }
    }
  }
  doc.setProperties({ title: 'Passwerk ID cards (A4)', creator: 'Passwerk' })
  return doc
}
