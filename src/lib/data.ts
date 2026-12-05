import { computeCompliance, type ComplianceStatus, type Reason } from '../../supabase/functions/_shared/compliance'
import type { CardData, WorkerType } from '@/components/card/IdCard'
import type { Organisation } from './auth'
import { todayIso } from './format'
import { supabase } from './supabase'
import { must } from './useAsync'
import { verifyUrl } from './verify'

export interface Worker {
  id: string; organisation_id: string; user_id: string | null; full_name: string; email: string | null
  trade_id: string | null; employer: string | null; worker_type: WorkerType; photo_path: string | null
  photo_status: 'pending' | 'approved' | 'rejected' | null; photo_reason: string | null; locale: string; created_at: string
}
export interface Site { id: string; name: string; address: string | null }
export interface Trade { id: string; name: string }
export interface CredentialType { id: string; name: string; category: string | null; validity_months: number | null; evidence_required: boolean }
export interface Requirement { site_id: string; trade_id: string; credential_type_id: string }
export interface Credential {
  id: string; worker_id: string; credential_type_id: string; issued_on: string; expires_on: string | null
  file_path: string | null; status: 'pending' | 'approved' | 'rejected'; reason: string | null; reviewed_at: string | null; created_at: string
}
export interface Card { id: string; worker_id: string; id_number: string; status: 'active' | 'suspended' | 'revoked'; issued_at: string; valid_until: string }
export interface AccessEvent {
  id: number; site_id: string | null; worker_id: string | null; card_id: string | null; checker_id: string | null; checker_name: string | null
  direction: 'in' | 'out'; result: ComplianceStatus; reasons: Reason[]; created_at: string
}

export interface OrgData {
  sites: Site[]; trades: Trade[]; types: CredentialType[]; requirements: Requirement[]
  workers: Worker[]; credentials: Credential[]; cards: Card[]
}

/** Everything a manager screen needs, in parallel. RLS limits it to the caller's company. */
export async function loadOrgData(): Promise<OrgData> {
  const [sites, trades, types, requirements, workers, credentials, cards] = await Promise.all([
    must(supabase.from('sites').select('id, name, address').order('name')),
    must(supabase.from('trades').select('id, name').order('name')),
    must(supabase.from('credential_types').select('id, name, category, validity_months, evidence_required').order('name')),
    must(supabase.from('requirements').select('site_id, trade_id, credential_type_id')),
    must(supabase.from('worker_profiles').select('*').order('full_name')),
    must(supabase.from('credentials').select('*')),
    must(supabase.from('cards').select('id, worker_id, id_number, status, issued_at, valid_until').neq('status', 'revoked')),
  ])
  return { sites, trades, types, requirements, workers, credentials, cards } as OrgData
}

/** Compliance for one worker: for one site, or across every site (siteId omitted). */
export function complianceFor(worker: Worker, d: Pick<OrgData, 'requirements' | 'types' | 'credentials' | 'cards'>, siteId?: string) {
  const typeIds = new Set(
    d.requirements.filter((r) => r.trade_id === worker.trade_id && (!siteId || r.site_id === siteId)).map((r) => r.credential_type_id),
  )
  const card = d.cards.find((c) => c.worker_id === worker.id && c.status !== 'revoked') ?? null
  return computeCompliance({
    today: todayIso(),
    card,
    required: d.types.filter((t) => typeIds.has(t.id)).map((t) => ({ id: t.id, name: t.name })),
    credentials: d.credentials.filter((c) => c.worker_id === worker.id),
  })
}

const urlCache = new Map<string, { url: string; at: number }>()
/** Demo files ship with the app; real files come from private buckets through short-lived signed URLs. */
export async function fileUrl(bucket: 'photos' | 'certificates', path: string | null | undefined, seconds = 300) {
  if (!path) return null
  if (path.startsWith('demo/')) return `/${path}`
  const key = bucket + path
  const hit = urlCache.get(key)
  if (hit && Date.now() - hit.at < (seconds - 30) * 1000) return hit.url
  const { data } = await supabase.storage.from(bucket).createSignedUrl(path, seconds)
  if (data?.signedUrl) urlCache.set(key, { url: data.signedUrl, at: Date.now() })
  return data?.signedUrl ?? null
}

export const logoUrl = (path: string | null) => (path ? supabase.storage.from('logos').getPublicUrl(path).data.publicUrl : null)

export function cardData(worker: Worker, org: Organisation, opts: { card?: Card | null; token?: string | null; trade?: string | null; photoUrl?: string | null }): CardData {
  return {
    fullName: worker.full_name,
    trade: opts.trade ?? null,
    employer: worker.employer,
    workerType: worker.worker_type,
    idNumber: opts.card?.id_number ?? null,
    validUntil: opts.card?.valid_until ?? null,
    photoUrl: opts.photoUrl ?? null,
    org: { name: org.name, accent: org.accent, logoUrl: logoUrl(org.logo_path), lostCardContact: org.lost_card_contact },
    verifyUrl: opts.token ? verifyUrl(opts.token) : null,
  }
}

