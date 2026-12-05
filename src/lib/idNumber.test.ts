import { describe, expect, it } from 'vitest'
import { checkIdNumber, withCheckSymbol } from './idNumber'

describe('checkIdNumber', () => {
  const good = withCheckSymbol('7K4M2Q9')

  it('accepts a valid number in any common spelling', () => {
    expect(checkIdNumber(good)).toEqual({ ok: true, value: good })
    expect(checkIdNumber(good.toLowerCase().replace(/-/g, ' '))).toEqual({ ok: true, value: good })
    expect(checkIdNumber(good.slice(3))).toEqual({ ok: true, value: good })
  })

  it('maps O to 0 and I/L to 1', () => {
    const id = withCheckSymbol('10A0B1C')
    expect(checkIdNumber(id.replace('PW-1', 'PW-L').replace('0A', 'OA'))).toEqual({ ok: true, value: id })
  })

  it('catches every single-symbol typo', () => {
    const alphabet = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'
    const raw = good.replace(/^PW-|-/g, '')
    for (let pos = 0; pos < 8; pos++) {
      for (const ch of alphabet) {
        if (ch === raw[pos]) continue
        const typo = raw.slice(0, pos) + ch + raw.slice(pos + 1)
        expect(checkIdNumber(typo).ok, typo).toBe(false)
      }
    }
  })

  it('catches swapped neighbours', () => {
    const raw = good.replace(/^PW-|-/g, '')
    for (let pos = 0; pos < 7; pos++) {
      if (raw[pos] === raw[pos + 1]) continue
      const swapped = raw.slice(0, pos) + raw[pos + 1] + raw[pos] + raw.slice(pos + 2)
      expect(checkIdNumber(swapped).ok, swapped).toBe(false)
    }
  })

  it('reports format errors separately', () => {
    expect(checkIdNumber('PW-12')).toEqual({ ok: false, error: 'format' })
    expect(checkIdNumber('PW-UUUU-UUUU')).toEqual({ ok: false, error: 'format' })
  })
})
