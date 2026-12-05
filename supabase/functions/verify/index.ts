// Public verification behind the QR code, plus gate checks and access logging for signed-in staff.
// Reads live data on every call (never cached). The public answer carries only the public fields.
import { createClient } from 'npm:@supabase/supabase-js@2'
import { computeCompliance, isCleared } from '../_shared/compliance.ts'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' },
  })

const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') ?? '{}').default
const admin = createClient(Deno.env.get('SUPABASE_URL')!, serviceKey, { auth: { persistSession: false } })
const NOT_VALID = { status: 'invalid' } // unknown and revoked tokens look exactly the same

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405)
  let body: Record<string, unknown>
  try { body = await req.json() } catch { return json({ error: 'bad_request' }, 400) }
  const { token, id_number, site_id, log } = body

  // Who is asking? Anonymous visitors are fine; staff of the card's company see more.
  let caller: { id: string; org: string; role: string; name: string | null } | null = null
  const jwt = req.headers.get('Authorization')?.replace(/^Bearer\s+/i, '')
  if (jwt && jwt.split('.').length === 3) {
    const { data } = await admin.auth.getUser(jwt)
    if (data.user) {
      const { data: m } = await admin.from('memberships').select('organisation_id, role, display_name').eq('user_id', data.user.id).maybeSingle()
      if (m) caller = { id: data.user.id, org: m.organisation_id, role: m.role, name: m.display_name ?? data.user.email ?? null }
    }
  }
  const staff = caller !== null && ['admin', 'manager', 'checker'].includes(caller.role)

  let cardId: string | null = null
  if (typeof token === 'string' && /^[A-Za-z0-9_-]{22,64}$/.test(token)) {
    const { data } = await admin.from('card_tokens').select('card_id').eq('token', token).maybeSingle()
    cardId = data?.card_id ?? null
  } else if (typeof id_number === 'string' && staff && /^PW-[0-9A-Z]{4}-[0-9A-Z]{4}$/.test(id_number)) {
    // Manual lookup by ID number: signed-in staff, own company only.
    const { data } = await admin.from('cards').select('id').eq('id_number', id_number).eq('organisation_id', caller!.org).neq('status', 'revoked').maybeSingle()
    cardId = data?.id ?? null
  }
  if (!cardId) return json(NOT_VALID)

  const { data: card } = await admin.from('cards').select('id, organisation_id, worker_id, id_number, status, valid_until').eq('id', cardId).single()
  if (!card || card.status === 'revoked') return json(NOT_VALID)

  const [{ data: worker }, { data: org }] = await Promise.all([
    admin.from('worker_profiles').select('id, full_name, employer, worker_type, photo_path, photo_status, trade_id, trades(name)').eq('id', card.worker_id).single(),
    admin.from('organisations').select('name, accent, logo_path').eq('id', card.organisation_id).single(),
  ])
  if (!worker || !org) return json(NOT_VALID)

  const sameOrg = staff && caller!.org === card.organisation_id
  let siteId: string | null = null
  if (sameOrg && typeof site_id === 'string') {
    const { data: site } = await admin.from('sites').select('id').eq('id', site_id).eq('organisation_id', card.organisation_id).maybeSingle()
    siteId = site?.id ?? null
  }

  // Requirements for this site (gate check) or for every site (public view).
  let reqQuery = admin.from('requirements').select('credential_type_id, credential_types(name)')
    .eq('organisation_id', card.organisation_id).eq('trade_id', worker.trade_id ?? '00000000-0000-0000-0000-000000000000')
  if (siteId) reqQuery = reqQuery.eq('site_id', siteId)
  const [{ data: reqs }, { data: creds }] = await Promise.all([
    reqQuery,
    admin.from('credentials').select('credential_type_id, status, expires_on').eq('worker_id', worker.id),
  ])
  const required = [...new Map((reqs ?? []).map((r) => [r.credential_type_id, {
    id: r.credential_type_id as string,
    name: (r.credential_types as unknown as { name: string }).name,
  }])).values()]
  const result = computeCompliance({ today: new Date().toISOString().slice(0, 10), card, required, credentials: creds ?? [] })

  // Only an approved photo is shown, through a 60-second signed link (the bucket is private).
  let photo_url: string | null = null
  if (worker.photo_path && worker.photo_status === 'approved') {
    if (worker.photo_path.startsWith('demo/')) photo_url = worker.photo_path // bundled demo illustration
    else photo_url = (await admin.storage.from('photos').createSignedUrl(worker.photo_path, 60)).data?.signedUrl ?? null
  }
  const logo_url = org.logo_path ? admin.storage.from('logos').getPublicUrl(org.logo_path).data.publicUrl : null

  const pub = {
    status: isCleared(result.status) ? 'cleared' : 'not_cleared',
    full_name: worker.full_name,
    trade: (worker.trades as unknown as { name: string } | null)?.name ?? null,
    employer: worker.employer,
    valid_until: card.valid_until,
    photo_url,
    organisation: { name: org.name, accent: org.accent, logo_url },
  }
  if (!sameOrg) return json(pub)

  let logged: { id: number; created_at: string } | null = null
  if ((log === 'in' || log === 'out') && siteId) {
    const { data, error } = await admin.from('access_events').insert({
      organisation_id: card.organisation_id, site_id: siteId, worker_id: worker.id, card_id: card.id,
      checker_id: caller!.id, checker_name: caller!.name, direction: log, result: result.status, reasons: result.reasons,
    }).select('id, created_at').single()
    if (error) return json({ error: 'log_failed' }, 500)
    logged = data
  }
  return json({
    ...pub,
    detail: {
      status: result.status, reasons: result.reasons, card_id: card.id, worker_id: worker.id,
      id_number: card.id_number, card_status: card.status, worker_type: worker.worker_type, site_id: siteId,
    },
    logged,
  })
})
