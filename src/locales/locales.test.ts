import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const ROOT = join(__dirname, '..')
const load = (lng: string, ns: string) => JSON.parse(readFileSync(join(__dirname, lng, `${ns}.json`), 'utf8')) as Record<string, unknown>

/** Leaf paths, with arrays kept whole (returnObjects lists) and plural suffixes folded into the base key. */
function leaves(obj: unknown, prefix = '', out = new Map<string, string>()) {
  if (Array.isArray(obj) || typeof obj !== 'object' || obj === null) {
    out.set(prefix.replace(/_(zero|one|two|few|many|other)$/, ''), JSON.stringify(obj))
    return out
  }
  for (const [k, v] of Object.entries(obj)) leaves(v, prefix ? `${prefix}.${k}` : k, out)
  return out
}
const vars = (s: string) => [...new Set([...s.matchAll(/\{\{\s*(\w+)\s*\}\}/g)].map((m) => m[1]))].sort()

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f)
    return statSync(p).isDirectory() ? sourceFiles(p) : /\.tsx?$/.test(f) && !f.includes('.test.') ? [p] : []
  })
}

const NS = /^(auth|card|cards|common|consent|cookiePolicy|credentials|dashboard|demo|errors|footer|join|landing|legal|log|myCard|nav|notifications|palette|profile|review|scan|settings|setup|theme|upload|v|verify|welcome|workers|status|reasons|roles|workerType)\./
// Keys built at runtime from a value; every value they can take.
const DYNAMIC = {
  'auth.strength': ['0', '1', '2', '3', '4'],
  'card.status': ['active', 'suspended', 'revoked'],
  'consent.categories': ['necessary.title', 'necessary.description', 'preferences.title', 'preferences.description', 'analytics.title', 'analytics.description'],
  'consent.items': ['session', 'consent', 'language', 'theme', 'site', 'analytics'].flatMap((i) => [`${i}.purpose`, `${i}.lifetime`]),
  'consent.kind': ['cookie', 'localStorage'],
  'demo.as': ['admin', 'checker', 'worker'],
  'landing.features': ['dashboard', 'scanner', 'worker', 'cards', 'reviews', 'access-log'].flatMap((s) => [`${s}.alt`, `${s}.h`, `${s}.p`]),
  'log.dir': ['in', 'out'],
  'myCard.photo': ['pending', 'approved', 'rejected', 'none'],
  'notifications': ['expired', 'expiredOwn', 'expiring', 'expiringOwn'],
  'palette': ['pages', 'workers', 'sites', 'cards'],
  'reasons': ['card_suspended', 'card_revoked', 'card_expired', 'no_card', 'missing', 'pending', 'rejected', 'expired', 'expiring'],
  'review.status': ['pending', 'approved', 'rejected'],
  'roles': ['admin', 'manager', 'checker', 'worker'],
  'scan.camera': ['denied', 'unavailable'],
  'scan.idError': ['format', 'checksum'],
  'scan.result': ['clear', 'expiring', 'blocked', 'suspended', 'cleared', 'not_cleared', 'invalid'],
  'setup.deleteText': ['sites', 'trades', 'credential_types'],
  'setup.step': ['sites', 'types', 'requirements', 'people'],
  'setup.tabs': ['company', 'sites', 'types', 'requirements', 'people', 'join'],
  'status': ['clear', 'expiring', 'blocked', 'suspended'],
  'theme': ['light', 'dark', 'system'],
  'verify.status': ['cleared', 'not_cleared', 'invalid'],
  'workerType': ['employee', 'contractor', 'visitor'],
  'workers.filters': ['all', 'clear', 'expiring', 'blocked', 'suspended', 'nocard'],
  'errors': ['already_member', 'invalid_code', 'invalid_invite', 'last_admin', 'card_revoked', 'invalid_date', 'forbidden', 'demo_only', 'rate_limit', 'network', 'generic'],
}

const en = leaves(load('en', 'common'))
const languages = readdirSync(__dirname).filter((d) => statSync(join(__dirname, d)).isDirectory())

describe('locales', () => {
  it('has every key the code uses in English', () => {
    const used = new Set<string>()
    for (const f of sourceFiles(join(ROOT))) {
      for (const m of readFileSync(f, 'utf8').matchAll(/'([a-zA-Z][\w]*(?:\.[\w-]+)+)'/g)) if (NS.test(m[1])) used.add(m[1])
    }
    for (const [base, values] of Object.entries(DYNAMIC)) for (const v of values) used.add(`${base}.${v}`)
    const missing = [...used].filter((k) => !en.has(k) && ![...en.keys()].some((e) => e.startsWith(`${k}.`)))
    expect(missing).toEqual([])
  })

  for (const lng of languages.filter((l) => l !== 'en')) {
    for (const ns of ['common', 'legal']) {
      it(`${lng}/${ns} has the same keys and placeholders as English`, () => {
        const base = leaves(load('en', ns))
        const other = leaves(load(lng, ns))
        expect([...other.keys()].sort()).toEqual([...base.keys()].sort())
        const wrong = [...base].filter(([k, v]) => vars(v).join() !== vars(other.get(k) ?? '').join()).map(([k]) => k)
        expect(wrong).toEqual([])
      })
    }
  }
})
