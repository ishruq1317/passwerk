import { describe, expect, it } from 'vitest'
import { sheetPdf, singleCardPdf, SLOT_H, SLOT_W } from './pdf'

// 1×1 transparent PNG
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='
const mm = (pt: number) => (pt * 25.4) / 72

function mediaBoxes(pdf: string) {
  return [...pdf.matchAll(/\/MediaBox \[([\d.\s-]+)\]/g)].map((m) => m[1].trim().split(/\s+/).map(Number))
}

describe('card PDF', () => {
  it('single card page is 85.60 × 53.98 mm plus 3 mm bleed on each side', () => {
    const out = singleCardPdf(PNG, PNG).output()
    const boxes = mediaBoxes(out)
    expect(boxes).toHaveLength(2)
    for (const [, , w, h] of boxes) {
      expect(mm(w)).toBeCloseTo(85.6 + 6, 1)
      expect(mm(h)).toBeCloseTo(53.98 + 6, 1)
    }
    expect(SLOT_W).toBeCloseTo(91.6, 5)
    expect(SLOT_H).toBeCloseTo(59.98, 5)
  })

  it('A4 sheet: eight cards per front/back pair of pages', () => {
    const cards = Array.from({ length: 9 }, () => ({ front: PNG, back: PNG }))
    const boxes = mediaBoxes(sheetPdf(cards).output())
    expect(boxes).toHaveLength(4) // 9 cards → 2 sheets × (front + back)
    for (const [, , w, h] of boxes) {
      expect(mm(w)).toBeCloseTo(210, 0)
      expect(mm(h)).toBeCloseTo(297, 0)
    }
  })
})
