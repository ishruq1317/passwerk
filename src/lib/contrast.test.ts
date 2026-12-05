import { describe, expect, it } from 'vitest'
import { contrast, INK, safeAccent, textOn } from './contrast'

describe('contrast', () => {
  it('matches known WCAG values', () => {
    expect(contrast('#000000', '#FFFFFF')).toBeCloseTo(21, 1)
    expect(contrast('#2F5BFF', '#FFFFFF')).toBeGreaterThan(4.5)
    expect(contrast('#5B6472', '#F6F7F9')).toBeGreaterThan(4.5)
  })

  it('keeps a readable accent and replaces a pale one', () => {
    expect(safeAccent('#2F5BFF')).toBe('#2F5BFF')
    expect(safeAccent('#FFE066')).toBe(INK)
    expect(safeAccent('not-a-colour')).toBe(INK)
    expect(safeAccent(null)).toBe(INK)
  })

  it('picks white on dark and ink on light backgrounds', () => {
    expect(textOn('#1E3A8A')).toBe('#FFFFFF')
    expect(textOn('#D98E04')).toBe(INK)
  })

  it('every documented text pair passes AA', () => {
    const pairs: [string, string][] = [
      ['#0E1116', '#F6F7F9'], ['#5B6472', '#F6F7F9'], ['#5B6472', '#EDEFF3'], ['#FFFFFF', '#2F5BFF'],
      ['#2448D8', '#F6F7F9'], ['#157F45', '#FFFFFF'], ['#9A6100', '#FFFFFF'], ['#B93636', '#FFFFFF'],
      ['#FFFFFF', '#157F45'], ['#0E1116', '#D98E04'], ['#FFFFFF', '#B93636'],
      ['#E8EAEE', '#0E1116'], ['#9AA3B0', '#0E1116'], ['#9AA3B0', '#161A21'], ['#8AA3FF', '#0E1116'],
      ['#4CC985', '#161A21'], ['#F0B23A', '#161A21'], ['#F58A8A', '#161A21'], ['#F07A7A', '#0E1116'],
    ]
    for (const [fg, bg] of pairs) expect(contrast(fg, bg), `${fg} on ${bg}`).toBeGreaterThanOrEqual(4.5)
  })
})
