import { Ban, CircleCheck, CirclePause, Clock } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import type { ComplianceStatus, Reason } from '../../supabase/functions/_shared/compliance'
import { formatDate } from '@/lib/format'
import { cn } from '@/lib/utils'

export const STATUS_ICON = { clear: CircleCheck, expiring: Clock, blocked: Ban, suspended: CirclePause } as const

const chip = {
  clear: 'border-clear/40 bg-clear/10 text-clear-fg',
  expiring: 'border-expiring/50 bg-expiring/10 text-expiring-fg',
  blocked: 'border-blocked/40 bg-blocked/10 text-blocked-fg',
  suspended: 'border-blocked/40 bg-blocked/10 text-blocked-fg',
}

/** Status is never colour alone: always an icon and a word. */
export function StatusChip({ status, className }: { status: ComplianceStatus; className?: string }) {
  const { t } = useTranslation()
  const Icon = STATUS_ICON[status]
  return (
    <span className={cn('inline-flex items-center gap-1 rounded-sm border px-1.5 py-0.5 text-xs font-medium whitespace-nowrap', chip[status], className)}>
      <Icon className="size-3.5" aria-hidden />
      {t(`status.${status}`)}
    </span>
  )
}

export function useReasonText() {
  const { t } = useTranslation()
  return (r: Reason) => t(`reasons.${r.code}`, { ...r, date: 'date' in r ? formatDate(r.date, { day: 'numeric', month: 'long', year: 'numeric' }) : '' })
}

export function ReasonList({ reasons, className }: { reasons: Reason[]; className?: string }) {
  const text = useReasonText()
  if (!reasons.length) return null
  return (
    <ul className={cn('list-disc space-y-0.5 pl-5', className)}>
      {reasons.map((r, i) => <li key={i}>{text(r)}</li>)}
    </ul>
  )
}
