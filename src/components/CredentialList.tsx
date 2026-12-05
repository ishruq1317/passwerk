import { Check, FileText, ShieldCheck, Trash2, X } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { EmptyState } from '@/components/EmptyState'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { fileUrl, type Credential, type CredentialType } from '@/lib/data'
import { formatDate, todayIso } from '@/lib/format'
import { supabase } from '@/lib/supabase'

export function openFile(bucket: 'photos' | 'certificates', path: string | null) {
  void fileUrl(bucket, path, 60).then((u) => u && window.open(u, '_blank', 'noopener'))
}

/** Reject needs a reason; the worker sees it. */
export function RejectDialog({ open, onClose, onReject, title }: { open: boolean; onClose: () => void; onReject: (reason: string) => Promise<void>; title: string }) {
  const { t } = useTranslation()
  const [reason, setReason] = useState('')
  const [error, setError] = useState('')
  const submit = async () => {
    if (reason.trim().length < 3) { setError(t('v.reasonRequired')); return }
    await onReject(reason.trim()); setReason(''); onClose()
  }
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader><DialogTitle>{title}</DialogTitle><DialogDescription>{t('review.rejectHelp')}</DialogDescription></DialogHeader>
        <div className="grid gap-1.5">
          <Label htmlFor="reason">{t('review.reason')}</Label>
          <Textarea id="reason" value={reason} onChange={(e) => setReason(e.target.value)} onBlur={() => setError(reason.trim().length < 3 ? t('v.reasonRequired') : '')}
            maxLength={300} aria-invalid={error ? true : undefined} aria-describedby={error ? 'reason-error' : undefined} />
          {error && <p id="reason-error" role="alert" className="text-sm text-destructive">{error}</p>}
        </div>
        <DialogFooter>
          <Button variant="outline" className="h-11" onClick={onClose}>{t('common.cancel')}</Button>
          <Button variant="destructive" className="h-11" onClick={submit}>{t('review.reject')}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export async function reviewCredential(id: string, status: 'approved' | 'rejected', reason?: string) {
  const { error } = await supabase.from('credentials').update({ status, reason: reason ?? null }).eq('id', id)
  if (error) throw error
}

/** A worker's certificates. Managers can approve or reject; workers can withdraw pending ones. */
export function CredentialList({ credentials, types, canReview, canWithdraw, onChange }: {
  credentials: Credential[]; types: CredentialType[]; canReview?: boolean; canWithdraw?: boolean; onChange: () => void
}) {
  const { t } = useTranslation()
  const [rejecting, setRejecting] = useState<Credential | null>(null)
  const name = (id: string) => types.find((x) => x.id === id)?.name ?? '—'
  const today = todayIso()
  if (!credentials.length) return <EmptyState icon={ShieldCheck} title={t('credentials.emptyTitle')} text={t(canReview ? 'credentials.emptyStaff' : 'credentials.emptyWorker')} />
  const act = async (fn: () => Promise<void>, ok: string) => {
    try { await fn(); toast.success(t(ok)); onChange() } catch { toast.error(t('errors.generic')) }
  }
  return (
    <>
      <ul className="divide-y rounded-md border bg-card">
        {[...credentials].sort((a, b) => b.created_at.localeCompare(a.created_at)).map((c) => {
          const expired = c.expires_on !== null && c.expires_on < today
          return (
            <li key={c.id} className="flex flex-wrap items-center gap-3 p-3">
              <div className="min-w-48 flex-1">
                <p className="font-medium">{name(c.credential_type_id)}</p>
                <p className="text-sm text-muted-foreground">
                  {t('credentials.issuedOn', { date: formatDate(c.issued_on) })} · {c.expires_on ? t(expired ? 'credentials.expiredOn' : 'credentials.expiresOn', { date: formatDate(c.expires_on) }) : t('credentials.noExpiry')}
                </p>
                {c.status === 'rejected' && c.reason && <p className="text-sm text-destructive">{t('credentials.rejectedBecause', { reason: c.reason })}</p>}
              </div>
              <Badge variant={c.status === 'approved' ? 'secondary' : c.status === 'rejected' ? 'destructive' : 'outline'}>{t(`review.status.${c.status}`)}</Badge>
              {c.file_path && <Button variant="ghost" className="h-11" onClick={() => openFile('certificates', c.file_path)}><FileText className="size-4" aria-hidden />{t('credentials.view')}</Button>}
              {canReview && c.status === 'pending' && (
                <>
                  <Button className="h-11" onClick={() => act(() => reviewCredential(c.id, 'approved'), 'review.approved')}><Check className="size-4" aria-hidden />{t('review.approve')}</Button>
                  <Button variant="outline" className="h-11" onClick={() => setRejecting(c)}><X className="size-4" aria-hidden />{t('review.reject')}</Button>
                </>
              )}
              {canWithdraw && c.status === 'pending' && (
                <Button variant="ghost" className="h-11" onClick={() => act(async () => { const { error } = await supabase.from('credentials').delete().eq('id', c.id); if (error) throw error }, 'credentials.withdrawn')}>
                  <Trash2 className="size-4" aria-hidden />{t('credentials.withdraw', { name: name(c.credential_type_id) })}
                </Button>
              )}
            </li>
          )
        })}
      </ul>
      <RejectDialog open={rejecting !== null} onClose={() => setRejecting(null)} title={t('review.rejectTitle', { name: rejecting ? name(rejecting.credential_type_id) : '' })}
        onReject={(reason) => act(() => reviewCredential(rejecting!.id, 'rejected', reason), 'review.rejected')} />
    </>
  )
}
