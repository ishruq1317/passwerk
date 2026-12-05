// ID numbers look like PW-7K4M-2Q9X: seven Crockford base32 symbols and Crockford's mod-37
// check symbol. The database generates them (public.new_id_number); this file only checks input.

const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'

export type IdCheck = { ok: true; value: string } | { ok: false; error: 'format' | 'checksum' }

export function checkIdNumber(input: string): IdCheck {
  // Crockford decoding is forgiving: case-insensitive, O→0, I/L→1, separators ignored.
  let s = input.toUpperCase().replace(/[\s\-_.]/g, '')
  if (s.startsWith('PW')) s = s.slice(2)
  s = s.replace(/O/g, '0').replace(/[IL]/g, '1')
  if (!/^[0-9A-HJKMNP-TV-Z]{8}$/.test(s)) return { ok: false, error: 'format' }
  let n = 0
  for (const ch of s.slice(0, 7)) n = n * 32 + ALPHABET.indexOf(ch)
  if (ALPHABET[n % 37] !== s[7]) return { ok: false, error: 'checksum' }
  return { ok: true, value: `PW-${s.slice(0, 4)}-${s.slice(4)}` }
}

/** Builds a valid ID from 7 data symbols (tests and fixtures). */
export function withCheckSymbol(data7: string): string {
  let n = 0
  for (const ch of data7) n = n * 32 + ALPHABET.indexOf(ch)
  const chk = ALPHABET[n % 37]
  if (!chk) throw new Error('check value needs an extra symbol; pick other data')
  return `PW-${data7.slice(0, 4)}-${data7.slice(4)}${chk}`
}
