// The compliance engine: one pure function, shared by the browser and the verify Edge Function.
// Dates are ISO strings (YYYY-MM-DD). A credential is valid up to and including its expiry date.

export type ComplianceStatus = 'clear' | 'expiring' | 'blocked' | 'suspended'

export type Reason =
  | { code: 'card_suspended' }
  | { code: 'card_revoked' }
  | { code: 'card_expired'; date: string }
  | { code: 'no_card' }
  | { code: 'missing'; credential: string }
  | { code: 'pending'; credential: string }
  | { code: 'rejected'; credential: string }
  | { code: 'expired'; credential: string; date: string }
  | { code: 'expiring'; credential: string; date: string; days: number }

export interface ComplianceInput {
  today: string
  card: { status: 'active' | 'suspended' | 'revoked'; valid_until: string } | null
  /** Credential types this worker needs (for one site, or all sites for the public view). */
  required: { id: string; name: string }[]
  credentials: {
    credential_type_id: string
    status: 'pending' | 'approved' | 'rejected'
    expires_on: string | null
  }[]
}

export const EXPIRING_DAYS = 30

const dayMs = 86_400_000
export const daysBetween = (from: string, to: string) =>
  Math.round((Date.parse(to + 'T00:00:00Z') - Date.parse(from + 'T00:00:00Z')) / dayMs)

export function computeCompliance({ today, card, required, credentials }: ComplianceInput): {
  status: ComplianceStatus
  reasons: Reason[]
} {
  const reasons: Reason[] = []
  let blocked = false
  let expiring = false

  if (!card) {
    reasons.push({ code: 'no_card' })
    blocked = true
  } else if (card.status === 'revoked') {
    reasons.push({ code: 'card_revoked' })
    blocked = true
  } else if (card.valid_until < today) {
    reasons.push({ code: 'card_expired', date: card.valid_until })
    blocked = true
  }

  for (const type of required) {
    const mine = credentials.filter((c) => c.credential_type_id === type.id)
    const approved = mine.filter((c) => c.status === 'approved')
    const valid = approved
      .filter((c) => c.expires_on === null || c.expires_on >= today)
      .sort((a, b) => (a.expires_on ?? '9999') < (b.expires_on ?? '9999') ? 1 : -1)[0]

    if (valid) {
      if (valid.expires_on !== null) {
        const days = daysBetween(today, valid.expires_on)
        if (days <= EXPIRING_DAYS) {
          reasons.push({ code: 'expiring', credential: type.name, date: valid.expires_on, days })
          expiring = true
        }
      }
      continue
    }
    blocked = true
    const lastExpired = approved.map((c) => c.expires_on!).sort().at(-1)
    if (mine.some((c) => c.status === 'pending')) reasons.push({ code: 'pending', credential: type.name })
    else if (lastExpired) reasons.push({ code: 'expired', credential: type.name, date: lastExpired })
    else if (mine.some((c) => c.status === 'rejected')) reasons.push({ code: 'rejected', credential: type.name })
    else reasons.push({ code: 'missing', credential: type.name })
  }

  if (card?.status === 'suspended') {
    reasons.unshift({ code: 'card_suspended' })
    return { status: 'suspended', reasons }
  }
  return { status: blocked ? 'blocked' : expiring ? 'expiring' : 'clear', reasons }
}

/** The public page only ever says cleared or not; expiring still counts as cleared. */
export const isCleared = (status: ComplianceStatus) => status === 'clear' || status === 'expiring'
