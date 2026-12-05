import { BadgeCheck, Bell, CalendarClock, ClipboardCheck, OctagonAlert, X } from 'lucide-react'
import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router'
import { toast } from 'sonner'
import { EmptyState, PageHeader } from '@/components/EmptyState'
import { RowsSkeleton } from '@/components/Skeletons'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/lib/auth'
import { formatDate, formatDateTime } from '@/lib/format'
import { errorKey, supabase } from '@/lib/supabase'
import { must, useAsync } from '@/lib/useAsync'

type Note = { id: number; kind: string; payload: Record<string, string | number>; read_at: string | null; created_at: string }

const ICONS = { credential_expiring: CalendarClock, credential_expired: OctagonAlert, reviews_pending: ClipboardCheck, card_issued: BadgeCheck } as Record<string, typeof Bell>

/** In-app reminders: expiring and expired certificates, reviews waiting, a new card. */
export default function Notifications() {
  const { t } = useTranslation()
  const { lng } = useParams()
  const { role } = useAuth()
  const q = useAsync(async () => must(supabase.from('notifications').select('id, kind, payload, read_at, created_at').order('created_at', { ascending: false }).limit(200)) as Promise<Note[]>, [])

  // Opening the page counts as reading what is on it.
  const unread = q.data?.filter((n) => !n.read_at).map((n) => n.id) ?? []
  useEffect(() => {
    if (unread.length) void supabase.from('notifications').update({ read_at: new Date().toISOString() }).in('id', unread)
  }, [unread.join(',')]) // eslint-disable-line react-hooks/exhaustive-deps

  const link = (n: Note) => {
    const staff = role === 'admin' || role === 'manager'
    if (n.kind === 'reviews_pending') return { to: 'reviews', label: 'notifications.openReviews' }
    if (n.kind === 'card_issued') return { to: 'card', label: 'notifications.openCard' }
    return staff ? { to: 'workers?filter=expiring', label: 'notifications.openWorkers' } : { to: 'profile', label: 'notifications.openProfile' }
  }
  const text = (n: Note) => {
    const p = { ...n.payload, date: n.payload.expires_on ? formatDate(String(n.payload.expires_on)) : '' }
    const mine = role === 'worker' ? 'Own' : ''
    if (n.kind === 'credential_expiring') return t(`notifications.expiring${mine}`, { ...p, count: Number(n.payload.days ?? 0) })
    if (n.kind === 'credential_expired') return t(`notifications.expired${mine}`, p)
    if (n.kind === 'reviews_pending') return t('notifications.reviews', { count: Number(n.payload.count ?? 0) })
    if (n.kind === 'card_issued') return t('notifications.cardIssued')
    return n.kind
  }
  const dismiss = async (id: number) => {
    const { error } = await supabase.from('notifications').delete().eq('id', id)
    if (error) toast.error(t(errorKey(error)))
    q.reload()
  }

  return (
    <div className="max-w-3xl">
      <PageHeader title={t('notifications.title')} description={t('notifications.subtitle')} />
      {q.loading && !q.data ? <RowsSkeleton /> : !q.data?.length ? (
        <EmptyState icon={Bell} title={t('notifications.emptyTitle')} text={t('notifications.emptyText')} />
      ) : (
        <ul className="divide-y rounded-md border bg-card">
          {q.data.map((n) => {
            const Icon = ICONS[n.kind] ?? Bell
            const l = link(n)
            return (
              <li key={n.id} className="flex items-start gap-3 p-4">
                <Icon className={`mt-0.5 size-5 shrink-0 ${n.kind === 'credential_expired' ? 'text-blocked-fg' : n.kind === 'credential_expiring' ? 'text-expiring-fg' : 'text-muted-foreground'}`} aria-hidden />
                <div className="min-w-0 flex-1">
                  <p className={n.read_at ? '' : 'font-medium'}>
                    {!n.read_at && <span className="sr-only">{t('notifications.new')}: </span>}
                    {text(n)}
                  </p>
                  <p className="mt-1 flex flex-wrap gap-x-3 text-sm text-muted-foreground">
                    <time dateTime={n.created_at}>{formatDateTime(n.created_at)}</time>
                    <Link to={`/${lng}/app/${l.to}`} className="text-link underline">{t(l.label)}</Link>
                  </p>
                </div>
                <Button variant="ghost" size="icon" className="size-11" aria-label={t('notifications.dismiss')} onClick={() => void dismiss(n.id)}><X className="size-4" aria-hidden /></Button>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
