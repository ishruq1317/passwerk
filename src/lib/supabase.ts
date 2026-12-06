import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

export const supabaseConfigured = Boolean(url && key)

// A placeholder keeps the public pages working in a build without a backend configured.
export const supabase = createClient(url || 'http://127.0.0.1:55321', key || 'missing-key', {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'pkce' },
})

export const googleEnabled = import.meta.env.VITE_GOOGLE_AUTH === 'true'
export const smtpEnabled = import.meta.env.VITE_SMTP_ENABLED === 'true'

/** Turns a Postgres exception name (raise exception 'x') or auth error into an i18n key. */
export function errorKey(error: { message?: string; code?: string } | null | undefined): string {
  const m = error?.message ?? ''
  const known = ['already_member', 'invalid_code', 'invalid_invite', 'last_admin', 'card_revoked', 'invalid_date', 'forbidden', 'demo_only']
  const hit = known.find((k) => m.includes(k))
  if (hit) return `errors.${hit}`
  if (/rate limit/i.test(m)) return 'errors.rate_limit'
  if (/fetch|network/i.test(m)) return 'errors.network'
  return 'errors.generic'
}
