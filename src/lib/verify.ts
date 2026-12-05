import type { ComplianceStatus, Reason } from '../../supabase/functions/_shared/compliance'
import { supabase } from './supabase'

export interface VerifyResult {
  status: 'cleared' | 'not_cleared' | 'invalid'
  full_name?: string
  trade?: string | null
  employer?: string | null
  valid_until?: string
  photo_url?: string | null
  organisation?: { name: string; accent: string; logo_url: string | null }
  detail?: {
    status: ComplianceStatus
    reasons: Reason[]
    card_id: string
    worker_id: string
    id_number: string
    card_status: string
    worker_type: 'employee' | 'contractor' | 'visitor'
    site_id: string | null
  }
  logged?: { id: number; created_at: string } | null
}

export async function verify(body: { token?: string; id_number?: string; site_id?: string; log?: 'in' | 'out' }) {
  const { data, error } = await supabase.functions.invoke<VerifyResult>('verify', { body })
  if (error) throw error
  return data!
}

/** Demo portraits ship with the app; everything else is a signed URL. */
export const resolvePhoto = (url: string | null | undefined) =>
  !url ? null : url.startsWith('demo/') ? `/${url}` : url

/** The token from a scanned QR, or null if it is not one of our verification links. */
export function tokenFromQr(text: string): string | null {
  try {
    const u = new URL(text)
    const m = u.pathname.match(/\/v\/([A-Za-z0-9_-]{22,64})$/)
    return m ? m[1] : null
  } catch { return null }
}

export const verifyUrl = (token: string) => `${location.origin}/v/${token}`
