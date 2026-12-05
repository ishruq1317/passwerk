import { Ban, ClipboardCheck, Clock, HardHat, ShieldCheck, Users } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router'
import { EmptyState, PageHeader } from '@/components/EmptyState'
import { PageSkeleton } from '@/components/Skeletons'
import { StatusChip, useReasonText } from '@/components/Status'
import { Button } from '@/components/ui/button'
import { complianceFor, loadOrgData, type AccessEvent } from '@/lib/data'
import { formatDateTime, formatNumber, todayIso } from '@/lib/format'
import { supabase } from '@/lib/supabase'
import { must, useAsync } from '@/lib/useAsync'

export function onSiteNow(events: AccessEvent[]) {
  const today = todayIso()
  const last = new Map<string, AccessEvent>()
  for (const e of [...events].sort((a, b) => a.created_at.localeCompare(b.created_at))) if (e.worker_id) last.set(e.worker_id, e)
  return [...last.values()].filter((e) => e.direction === 'in' && e.created_at.slice(0, 10) === today && (e.result === 'clear' || e.result === 'expiring'))
}

function Stat({ to, icon: Icon, label, value, hint }: { to: string; icon: typeof Users; label: string; value: ReactNode; hint?: string }) {
  return (
    <Link to={to} className="group rounded-md border bg-card p-4 hover:border-primary/60 focus-visible:outline-2">
      <div className="flex items-center gap-2 text-sm text-muted-foreground"><Icon className="size-4" aria-hidden />{label}</div>
      <p className="mt-2 text-3xl font-bold tabular-nums">{value}</p>
      {hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
    </Link>
  )
}

export default function Dashboard() {
  const { t } = useTranslation()
  const { lng } = useParams()
  const reasonText = useReasonText()
  const q = useAsync(async () => {
    const since = new Date(Date.now() - 7 * 86_400_000).toISOString()
    const [d, events] = await Promise.all([
      loadOrgData(),
      must(supabase.from('access_events').select('*').gte('created_at', since).order('created_at', { ascending: false }).limit(2000)),
    ])
    return { d, events: events as AccessEvent[] }
  }, [])
  if (q.loading && !q.data) return <PageSkeleton />
  if (!q.data) return <p role="alert">{t('errors.generic')}</p>
  const { d, events } = q.data
  const base = `/${lng}/app`
  if (!d.workers.length) {
    return (
      <>
        <PageHeader title={t('dashboard.title')} />
        <EmptyState icon={HardHat} title={t('dashboard.emptyTitle')} text={t('dashboard.emptyText')}
          action={<Button asChild className="h-11"><Link to={`${base}/setup`}>{t('dashboard.emptyAction')}</Link></Button>} />
      </>
    )
  }
  const withCard = d.workers.filter((w) => d.cards.some((c) => c.worker_id === w.id && c.status === 'active'))
  const statuses = withCard.map((w) => complianceFor(w, d).status)
  const rate = withCard.length ? statuses.filter((s) => s === 'clear' || s === 'expiring').length / withCard.length : 0
  const today = todayIso()
  const in30 = new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10)
  const expiring = d.credentials.filter((c) => c.status === 'approved' && c.expires_on && c.expires_on >= today && c.expires_on <= in30)
  const pending = d.credentials.filter((c) => c.status === 'pending').length + d.workers.filter((w) => w.photo_status === 'pending').length
  const now = onSiteNow(events)
  const refusals = events.filter((e) => e.result === 'blocked' || e.result === 'suspended').slice(0, 8)
  const name = (id: string | null) => d.workers.find((w) => w.id === id)?.full_name ?? t('common.deleted')
  const site = (id: string | null) => d.sites.find((s) => s.id === id)?.name ?? '—'

  return (
    <div className="space-y-6">
      <PageHeader title={t('dashboard.title')} description={t('dashboard.subtitle')} />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat to={`${base}/access-log`} icon={Users} label={t('dashboard.onSite')} value={formatNumber(now.length)} hint={t('dashboard.onSiteHint')} />
        <Stat to={`${base}/workers`} icon={ShieldCheck} label={t('dashboard.complianceRate')} value={formatNumber(rate, { style: 'percent' })} hint={t('dashboard.complianceHint', { count: withCard.length })} />
        <Stat to={`${base}/workers?filter=expiring`} icon={Clock} label={t('dashboard.expiring')} value={formatNumber(expiring.length)} hint={t('dashboard.expiringHint')} />
        <Stat to={`${base}/reviews`} icon={ClipboardCheck} label={t('dashboard.pending')} value={formatNumber(pending)} hint={t('dashboard.pendingHint')} />
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <section aria-labelledby="d-now" className="rounded-md border bg-card">
          <h2 id="d-now" className="border-b p-3 font-bold">{t('dashboard.onSiteList')}</h2>
          {now.length ? (
            <ul className="divide-y">{now.map((e) => (
              <li key={e.id} className="flex items-center justify-between gap-2 p-3 text-sm">
                <Link className="font-medium hover:underline" to={`${base}/workers/${e.worker_id}`}>{name(e.worker_id)}</Link>
                <span className="text-muted-foreground">{site(e.site_id)} · {formatDateTime(e.created_at)}</span>
              </li>
            ))}</ul>
          ) : <p className="p-4 text-sm text-muted-foreground">{t('dashboard.nobodyOnSite')}</p>}
        </section>
        <section aria-labelledby="d-ref" className="rounded-md border bg-card">
          <h2 id="d-ref" className="flex items-center gap-2 border-b p-3 font-bold"><Ban className="size-4 text-blocked-fg" aria-hidden />{t('dashboard.refusals')}</h2>
          {refusals.length ? (
            <ul className="divide-y">{refusals.map((e) => (
              <li key={e.id} className="space-y-1 p-3 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Link className="font-medium hover:underline" to={`${base}/workers/${e.worker_id}`}>{name(e.worker_id)}</Link>
                  <StatusChip status={e.result} />
                </div>
                <p className="text-muted-foreground">{site(e.site_id)} · {formatDateTime(e.created_at)}</p>
                {e.reasons[0] && <p>{reasonText(e.reasons[0])}</p>}
              </li>
            ))}</ul>
          ) : <p className="p-4 text-sm text-muted-foreground">{t('dashboard.noRefusals')}</p>}
        </section>
      </div>
      {expiring.length > 0 && (
        <section aria-labelledby="d-exp" className="rounded-md border bg-card">
          <h2 id="d-exp" className="border-b p-3 font-bold">{t('dashboard.expiringList')}</h2>
          <ul className="divide-y">{expiring.sort((a, b) => a.expires_on!.localeCompare(b.expires_on!)).map((c) => (
            <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 p-3 text-sm">
              <Link className="font-medium hover:underline" to={`${base}/workers/${c.worker_id}`}>{name(c.worker_id)}</Link>
              <span>{d.types.find((x) => x.id === c.credential_type_id)?.name} · {t('credentials.expiresOn', { date: c.expires_on })}</span>
            </li>
          ))}</ul>
        </section>
      )}
    </div>
  )
}
