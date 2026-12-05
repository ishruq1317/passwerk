import { ArrowLeft, Ban, Check, Download, FileDown, IdCard, PauseCircle, PlayCircle, RefreshCw, Trash2, X } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate, useParams } from 'react-router'
import { toast } from 'sonner'
import { FlipCard } from '@/components/card/IdCard'
import { Confirm } from '@/components/Confirm'
import { CredentialForm } from '@/components/CredentialForm'
import { CredentialList, RejectDialog } from '@/components/CredentialList'
import { PageHeader } from '@/components/EmptyState'
import { PageSkeleton } from '@/components/Skeletons'
import { ReasonList, StatusChip } from '@/components/Status'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useAuth } from '@/lib/auth'
import { cardData, complianceFor, fileUrl, loadOrgData, type AccessEvent, type Worker } from '@/lib/data'
import { addMonths, formatDate, formatDateTime, todayIso } from '@/lib/format'
import { errorKey, supabase } from '@/lib/supabase'
import { must, useAsync } from '@/lib/useAsync'

export default function WorkerDetail() {
  const { t } = useTranslation()
  const { lng, id = '' } = useParams()
  const { org, role } = useAuth()
  const navigate = useNavigate()
  const admin = role === 'admin'
  const [rejectPhoto, setRejectPhoto] = useState(false)
  const [validUntil, setValidUntil] = useState(addMonths(todayIso(), 12))
  const [exporting, setExporting] = useState(false)

  const q = useAsync(async () => {
    const d = await loadOrgData()
    const worker = d.workers.find((w) => w.id === id)
    if (!worker) return null
    const card = d.cards.find((c) => c.worker_id === id) ?? null
    const [tokenRow, events, photo] = await Promise.all([
      card && admin ? must(supabase.from('card_tokens').select('token').eq('card_id', card.id).maybeSingle()) : null,
      must(supabase.from('access_events').select('*').eq('worker_id', id).order('created_at', { ascending: false }).limit(20)),
      fileUrl('photos', worker.photo_path, 3600),
    ])
    return { d, worker, card, token: (tokenRow as { token: string } | null)?.token ?? null, events: events as AccessEvent[], photo }
  }, [id, admin])

  if (q.loading && !q.data) return <PageSkeleton />
  if (!q.data) return <p role="alert" className="p-4">{t('workers.notFound')}</p>
  const { d, worker, card, token, events, photo } = q.data
  const trade = d.trades.find((x) => x.id === worker.trade_id)?.name ?? null
  const overall = complianceFor(worker, d)
  const data = cardData(worker, org!, { card, token, trade, photoUrl: worker.photo_status === 'approved' ? photo : null })

  const rpc = async (fn: string, args: Record<string, unknown>, ok: string) => {
    const { error } = await supabase.rpc(fn, args)
    if (error) { toast.error(t(errorKey(error))); return }
    toast.success(t(ok)); q.reload()
  }
  const update = async (patch: Partial<Worker>, ok = 'common.saved') => {
    const { error } = await supabase.from('worker_profiles').update(patch).eq('id', worker.id)
    if (error) { toast.error(t('errors.generic')); return }
    toast.success(t(ok)); q.reload()
  }
  const exportCard = async (kind: 'png' | 'pdf') => {
    setExporting(true)
    try {
      const m = await import('@/components/card/export')
      await (kind === 'png' ? m.downloadPng(data) : m.downloadPdf(data))
    } catch { toast.error(t('errors.generic')) } finally { setExporting(false) }
  }

  return (
    <div className="space-y-6">
      <Button asChild variant="ghost" className="-ml-2 h-10"><Link to={`/${lng}/app/workers`}><ArrowLeft className="size-4" aria-hidden />{t('workers.title')}</Link></Button>
      <PageHeader title={worker.full_name} description={[trade, worker.employer, t(`workerType.${worker.worker_type}`)].filter(Boolean).join(' · ')}
        actions={<StatusChip status={overall.status} className="text-sm" />} />

      <div className="grid gap-6 xl:grid-cols-[minmax(0,28rem)_1fr]">
        <section aria-labelledby="w-card" className="space-y-3">
          <h2 id="w-card" className="text-lg font-bold">{t('card.title')}</h2>
          <FlipCard data={data} />
          {!admin && card && <p className="text-xs text-muted-foreground">{t('card.qrAdminsOnly')}</p>}
          {card ? (
            <div className="space-y-2 rounded-md border bg-card p-3 text-sm">
              <p>{t('card.statusLine', { status: t(`card.status.${card.status}`), date: formatDate(card.issued_at) })}</p>
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" className="h-11" disabled={exporting} onClick={() => exportCard('png')}><Download className="size-4" aria-hidden />PNG</Button>
                <Button variant="outline" className="h-11" disabled={exporting} onClick={() => exportCard('pdf')}><FileDown className="size-4" aria-hidden />{t('card.pdfPrint')}</Button>
              </div>
              {admin && (
                <div className="flex flex-wrap gap-2 border-t pt-2">
                  {card.status === 'active' ? (
                    <Confirm trigger={<Button variant="outline" className="h-11"><PauseCircle className="size-4" aria-hidden />{t('card.suspend')}</Button>}
                      title={t('card.suspendTitle', { id: card.id_number })} description={t('card.suspendText', { name: worker.full_name })} action={t('card.suspend')}
                      onConfirm={() => rpc('set_card_status', { p_card_id: card.id, p_status: 'suspended' }, 'card.suspended')} />
                  ) : (
                    <Button variant="outline" className="h-11" onClick={() => rpc('set_card_status', { p_card_id: card.id, p_status: 'active' }, 'card.reactivated')}>
                      <PlayCircle className="size-4" aria-hidden />{t('card.reactivate')}
                    </Button>
                  )}
                  <Confirm trigger={<Button variant="outline" className="h-11"><RefreshCw className="size-4" aria-hidden />{t('card.reissue')}</Button>}
                    title={t('card.reissueTitle', { id: card.id_number })} description={t('card.reissueText')} action={t('card.reissue')} destructive={false}
                    onConfirm={() => rpc('reissue_card', { p_card_id: card.id }, 'card.reissued')} />
                  <Confirm trigger={<Button variant="outline" className="h-11 text-destructive"><Ban className="size-4" aria-hidden />{t('card.revoke')}</Button>}
                    title={t('card.revokeTitle', { id: card.id_number })} description={t('card.revokeText', { name: worker.full_name })} action={t('card.revoke')}
                    onConfirm={() => rpc('set_card_status', { p_card_id: card.id, p_status: 'revoked' }, 'card.revoked')} />
                </div>
              )}
            </div>
          ) : admin ? (
            <div className="grid gap-2 rounded-md border bg-card p-3">
              <Label htmlFor="valid">{t('card.validUntilInput')}</Label>
              <Input id="valid" type="date" className="h-11" value={validUntil} min={addMonths(todayIso(), 0)} onChange={(e) => setValidUntil(e.target.value)} />
              {worker.photo_status !== 'approved' && <p className="text-sm text-muted-foreground">{t('card.noPhotoWarning')}</p>}
              <Button className="h-11" onClick={() => rpc('issue_card', { p_worker_id: worker.id, p_valid_until: validUntil }, 'card.issued')} data-testid="issue-card">
                <IdCard className="size-4" aria-hidden />{t('card.issue')}
              </Button>
            </div>
          ) : <p className="text-sm text-muted-foreground">{t('card.noneStaff')}</p>}
        </section>

        <div className="space-y-6">
          <section aria-labelledby="w-sites" className="rounded-md border bg-card">
            <h2 id="w-sites" className="border-b p-3 font-bold">{t('workers.perSite')}</h2>
            {d.sites.length ? (
              <ul className="divide-y">{d.sites.map((s) => {
                const c = complianceFor(worker, d, s.id)
                return (
                  <li key={s.id} className="p-3">
                    <div className="flex items-center justify-between gap-2"><span className="font-medium">{s.name}</span><StatusChip status={c.status} /></div>
                    <ReasonList reasons={c.reasons} className="mt-1 text-sm text-muted-foreground" />
                  </li>
                )
              })}</ul>
            ) : <p className="p-3 text-sm text-muted-foreground">{t('workers.noSites')}</p>}
          </section>

          <section aria-labelledby="w-photo" className="flex flex-wrap items-start gap-4 rounded-md border bg-card p-3">
            <div className="aspect-[21.5/27.5] w-24 overflow-hidden rounded bg-muted">{photo && <img src={photo} alt={t('verify.photoAlt', { name: worker.full_name })} className="size-full object-cover" />}</div>
            <div className="flex-1 space-y-2">
              <h2 id="w-photo" className="font-bold">{t('profile.photo')}</h2>
              <p className="text-sm">{t(`myCard.photo.${worker.photo_status ?? 'none'}`)}</p>
              {worker.photo_status === 'pending' && (
                <div className="flex gap-2">
                  <Button className="h-11" onClick={() => update({ photo_status: 'approved', photo_reason: null }, 'review.approved')}><Check className="size-4" aria-hidden />{t('review.approve')}</Button>
                  <Button variant="outline" className="h-11" onClick={() => setRejectPhoto(true)}><X className="size-4" aria-hidden />{t('review.reject')}</Button>
                </div>
              )}
            </div>
          </section>

          {admin && (
            <section aria-labelledby="w-edit" className="grid gap-3 rounded-md border bg-card p-3 sm:grid-cols-2">
              <h2 id="w-edit" className="font-bold sm:col-span-2">{t('workers.assignment')}</h2>
              <div className="grid gap-1.5">
                <Label htmlFor="w-trade">{t('profile.trade')}</Label>
                <Select value={worker.trade_id ?? 'none'} onValueChange={(v) => update({ trade_id: v === 'none' ? null : v })}>
                  <SelectTrigger id="w-trade" className="h-11 w-full"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none" className="min-h-11">{t('profile.noTrade')}</SelectItem>
                    {d.trades.map((x) => <SelectItem key={x.id} value={x.id} className="min-h-11">{x.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="w-type">{t('workers.type')}</Label>
                <Select value={worker.worker_type} onValueChange={(v) => update({ worker_type: v as Worker['worker_type'] })}>
                  <SelectTrigger id="w-type" className="h-11 w-full"><SelectValue /></SelectTrigger>
                  <SelectContent>{(['employee', 'contractor', 'visitor'] as const).map((x) => <SelectItem key={x} value={x} className="min-h-11">{t(`workerType.${x}`)}</SelectItem>)}</SelectContent>
                </Select>
              </div>
            </section>
          )}

          <section aria-labelledby="w-creds" className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 id="w-creds" className="text-lg font-bold">{t('profile.certificates')}</h2>
              <CredentialForm orgId={org!.id} workerId={worker.id} types={d.types} onSaved={q.reload} />
            </div>
            <CredentialList credentials={d.credentials.filter((c) => c.worker_id === worker.id)} types={d.types} canReview onChange={q.reload} />
          </section>

          <section aria-labelledby="w-log" className="rounded-md border bg-card">
            <h2 id="w-log" className="border-b p-3 font-bold">{t('workers.recentAccess')}</h2>
            {events.length ? (
              <ul className="divide-y text-sm">{events.map((e) => (
                <li key={e.id} className="flex flex-wrap items-center justify-between gap-2 p-3">
                  <span>{t(`log.dir.${e.direction}`)} · {d.sites.find((s) => s.id === e.site_id)?.name ?? '—'}</span>
                  <span className="flex items-center gap-2"><StatusChip status={e.result} /><span className="text-muted-foreground">{formatDateTime(e.created_at)}</span></span>
                </li>
              ))}</ul>
            ) : <p className="p-3 text-sm text-muted-foreground">{t('log.emptyText')}</p>}
          </section>

          {admin && (
            <Confirm trigger={<Button variant="ghost" className="h-11 text-destructive"><Trash2 className="size-4" aria-hidden />{t('workers.delete')}</Button>}
              title={t('workers.deleteTitle', { name: worker.full_name })} description={t('workers.deleteText')} action={t('workers.delete')}
              onConfirm={async () => {
                const { error } = await supabase.from('worker_profiles').delete().eq('id', worker.id)
                if (error) { toast.error(t('errors.generic')); return }
                toast.success(t('workers.deleted')); navigate(`/${lng}/app/workers`)
              }} />
          )}
        </div>
      </div>
      <RejectDialog open={rejectPhoto} onClose={() => setRejectPhoto(false)} title={t('review.rejectPhotoTitle', { name: worker.full_name })}
        onReject={(reason) => update({ photo_status: 'rejected', photo_reason: reason }, 'review.rejected')} />
    </div>
  )
}
