import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { z } from 'zod'
import { CredentialForm } from '@/components/CredentialForm'
import { CredentialList } from '@/components/CredentialList'
import { PageHeader } from '@/components/EmptyState'
import { PhotoUpload } from '@/components/PhotoUpload'
import { PageSkeleton } from '@/components/Skeletons'
import { ReasonList, StatusChip } from '@/components/Status'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useAuth } from '@/lib/auth'
import { complianceFor, fileUrl, type Card, type Credential, type CredentialType, type Requirement, type Trade, type Worker } from '@/lib/data'
import { Field, TextField, useZodForm } from '@/lib/form'
import { supabase } from '@/lib/supabase'
import { must, useAsync } from '@/lib/useAsync'

const schema = z.object({
  full_name: z.string().trim().min(2, 'v.nameMin').max(120, 'v.tooLong'),
  employer: z.string().trim().max(120, 'v.tooLong'),
  trade_id: z.string(),
})

/** The worker's own profile, photo and certificates. */
export default function MyProfile() {
  const { t } = useTranslation()
  const { workerId, org } = useAuth()
  const q = useAsync(async () => {
    const [worker, trades, types, requirements, credentials, cards] = await Promise.all([
      must(supabase.from('worker_profiles').select('*').eq('id', workerId!).single()),
      must(supabase.from('trades').select('id, name').order('name')),
      must(supabase.from('credential_types').select('*').order('name')),
      must(supabase.from('requirements').select('site_id, trade_id, credential_type_id')),
      must(supabase.from('credentials').select('*').eq('worker_id', workerId!)),
      must(supabase.from('cards').select('*').eq('worker_id', workerId!).neq('status', 'revoked')),
    ])
    const photo = await fileUrl('photos', (worker as unknown as Worker).photo_path)
    return { worker: worker as unknown as Worker, trades: trades as Trade[], types: types as CredentialType[], requirements: requirements as Requirement[], credentials: credentials as Credential[], cards: cards as Card[], photo }
  }, [workerId])
  if (q.loading && !q.data) return <PageSkeleton />
  if (!q.data) return <p role="alert">{t('errors.generic')}</p>
  const d = q.data
  const compliance = complianceFor(d.worker, d)
  const neededIds = new Set(d.requirements.filter((r) => r.trade_id === d.worker.trade_id).map((r) => r.credential_type_id))

  return (
    <div className="mx-auto max-w-3xl space-y-8">
      <PageHeader title={t('profile.title')} description={t('profile.subtitle')} />
      <section aria-labelledby="p-photo" className="flex flex-wrap items-start gap-4 rounded-md border bg-card p-4">
        <div className="aspect-[21.5/27.5] w-28 overflow-hidden rounded bg-muted">
          {d.photo && <img src={d.photo} alt={t('profile.photoAlt')} className="size-full object-cover" />}
        </div>
        <div className="flex-1 space-y-2">
          <h2 id="p-photo" className="font-bold">{t('profile.photo')}</h2>
          <p className="text-sm text-muted-foreground">{t('profile.photoHelp')}</p>
          {d.worker.photo_status && <p className="text-sm">{t(`myCard.photo.${d.worker.photo_status}`)}{d.worker.photo_reason ? ` — ${d.worker.photo_reason}` : ''}</p>}
          <PhotoUpload orgId={org!.id} workerId={d.worker.id} label={d.worker.photo_path ? t('profile.replacePhoto') : t('profile.uploadPhoto')}
            onUploaded={async (path) => {
              const old = d.worker.photo_path
              const { error } = await supabase.from('worker_profiles').update({ photo_path: path }).eq('id', d.worker.id)
              if (error) throw error
              if (old && !old.startsWith('demo/')) await supabase.storage.from('photos').remove([old])
              q.reload()
            }} />
        </div>
      </section>

      <ProfileForm worker={d.worker} trades={d.trades} onSaved={q.reload} />

      <section aria-labelledby="p-creds" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="p-creds" className="text-lg font-bold">{t('profile.certificates')}</h2>
          <CredentialForm orgId={org!.id} workerId={d.worker.id} types={d.types} onSaved={q.reload} />
        </div>
        <div className="rounded-md border bg-card p-4 text-sm">
          <div className="flex items-center gap-2"><span>{t('profile.status')}</span><StatusChip status={compliance.status} /></div>
          {neededIds.size > 0 && <p className="mt-2 text-muted-foreground">{t('profile.needed')}: {d.types.filter((x) => neededIds.has(x.id)).map((x) => x.name).join(', ')}</p>}
          <ReasonList reasons={compliance.reasons} className="mt-2" />
        </div>
        <CredentialList credentials={d.credentials} types={d.types} canWithdraw onChange={q.reload} />
      </section>
    </div>
  )
}

function ProfileForm({ worker, trades, onSaved }: { worker: Worker; trades: Trade[]; onSaved: () => void }) {
  const { t } = useTranslation()
  const form = useZodForm(schema, { full_name: worker.full_name, employer: worker.employer ?? '', trade_id: worker.trade_id ?? '' })
  const save = form.submit(async (v) => {
    const { error } = await supabase.from('worker_profiles').update({ full_name: v.full_name, employer: v.employer || null, trade_id: v.trade_id || null }).eq('id', worker.id)
    if (error) { toast.error(t('errors.generic')); return }
    toast.success(t('common.saved')); onSaved()
  })
  return (
    <form onSubmit={save} noValidate aria-labelledby="p-details" className="grid gap-4 rounded-md border bg-card p-4">
      <h2 id="p-details" className="font-bold">{t('profile.details')}</h2>
      <TextField form={form} name="full_name" label={t('join.fullName')} autoComplete="name" />
      <TextField form={form} name="employer" label={t('profile.employer')} hint={t('profile.employerHint')} autoComplete="organization" />
      <Field id="trade_id" label={t('profile.trade')} hint={t('profile.tradeHint')}>
        <Select value={String(form.values.trade_id) || 'none'} onValueChange={(v) => form.set('trade_id', v === 'none' ? '' : v)}>
          <SelectTrigger id="trade_id" className="h-11 w-full"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="none" className="min-h-11">{t('profile.noTrade')}</SelectItem>
            {trades.map((x) => <SelectItem key={x.id} value={x.id} className="min-h-11">{x.name}</SelectItem>)}
          </SelectContent>
        </Select>
      </Field>
      <div><Button type="submit" className="h-11" disabled={form.busy}>{t('common.save')}</Button></div>
    </form>
  )
}
