import { Check, ClipboardCheck, FileText, X } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router'
import { toast } from 'sonner'
import { openFile, RejectDialog, reviewCredential } from '@/components/CredentialList'
import { EmptyState, PageHeader } from '@/components/EmptyState'
import { RowsSkeleton } from '@/components/Skeletons'
import { Button } from '@/components/ui/button'
import { fileUrl, loadOrgData } from '@/lib/data'
import { formatDate, formatDateTime } from '@/lib/format'
import { supabase } from '@/lib/supabase'
import { useAsync } from '@/lib/useAsync'

type Item = { kind: 'credential' | 'photo'; id: string; workerId: string; worker: string; title: string; detail: string; file: string | null; at: string; thumb?: string | null }

/** One queue for uploaded certificates and photos. Rejections need a reason. */
export default function Reviews() {
  const { t } = useTranslation()
  const { lng } = useParams()
  const [rejecting, setRejecting] = useState<Item | null>(null)
  const q = useAsync(async () => {
    const d = await loadOrgData()
    const name = (id: string) => d.workers.find((w) => w.id === id)?.full_name ?? '—'
    const creds: Item[] = d.credentials.filter((c) => c.status === 'pending').map((c) => ({
      kind: 'credential', id: c.id, workerId: c.worker_id, worker: name(c.worker_id), at: c.created_at, file: c.file_path,
      title: d.types.find((x) => x.id === c.credential_type_id)?.name ?? '—',
      detail: `${t('credentials.issuedOn', { date: formatDate(c.issued_on) })} · ${c.expires_on ? t('credentials.expiresOn', { date: formatDate(c.expires_on) }) : t('credentials.noExpiry')}`,
    }))
    const photos: Item[] = await Promise.all(d.workers.filter((w) => w.photo_status === 'pending').map(async (w) => ({
      kind: 'photo' as const, id: w.id, workerId: w.id, worker: w.full_name, at: w.created_at, file: w.photo_path,
      title: t('review.photoTitle'), detail: t('review.photoDetail'), thumb: await fileUrl('photos', w.photo_path),
    })))
    return [...creds, ...photos].sort((a, b) => a.at.localeCompare(b.at))
  }, [])

  const decide = async (item: Item, status: 'approved' | 'rejected', reason?: string) => {
    try {
      if (item.kind === 'credential') await reviewCredential(item.id, status, reason)
      else {
        const { error } = await supabase.from('worker_profiles').update({ photo_status: status, photo_reason: reason ?? null }).eq('id', item.id)
        if (error) throw error
      }
      toast.success(t(status === 'approved' ? 'review.approved' : 'review.rejected'))
      q.reload()
    } catch { toast.error(t('errors.generic')) }
  }

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader title={t('review.title')} description={t('review.subtitle')} />
      {q.loading && !q.data ? <RowsSkeleton /> : !q.data?.length ? (
        <EmptyState icon={ClipboardCheck} title={t('review.emptyTitle')} text={t('review.emptyText')} />
      ) : (
        <ul className="space-y-3">
          {q.data.map((item) => (
            <li key={item.kind + item.id} className="flex flex-wrap items-center gap-4 rounded-md border bg-card p-4" data-testid="review-item">
              {item.kind === 'photo' && (
                <div className="aspect-[21.5/27.5] w-16 overflow-hidden rounded bg-muted">{item.thumb && <img src={item.thumb} alt={t('verify.photoAlt', { name: item.worker })} className="size-full object-cover" />}</div>
              )}
              <div className="min-w-56 flex-1">
                <p className="font-medium">{item.title}</p>
                <p className="text-sm"><Link className="hover:underline" to={`/${lng}/app/workers/${item.workerId}`}>{item.worker}</Link></p>
                <p className="text-sm text-muted-foreground">{item.detail} · {t('review.submitted', { date: formatDateTime(item.at) })}</p>
              </div>
              {item.kind === 'credential' && (item.file
                ? <Button variant="ghost" className="h-11" onClick={() => openFile('certificates', item.file)}><FileText className="size-4" aria-hidden />{t('credentials.view')}</Button>
                : <span className="text-sm text-muted-foreground">{t('review.noFile')}</span>)}
              <Button className="h-11" onClick={() => decide(item, 'approved')}><Check className="size-4" aria-hidden />{t('review.approve')}</Button>
              <Button variant="outline" className="h-11" onClick={() => setRejecting(item)}><X className="size-4" aria-hidden />{t('review.reject')}</Button>
            </li>
          ))}
        </ul>
      )}
      <RejectDialog open={rejecting !== null} onClose={() => setRejecting(null)} title={t('review.rejectTitle', { name: rejecting ? `${rejecting.title} — ${rejecting.worker}` : '' })}
        onReject={(reason) => decide(rejecting!, 'rejected', reason)} />
    </div>
  )
}
