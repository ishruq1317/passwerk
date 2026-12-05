import { Download, FileDown, History, IdCard, Maximize2, X } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate, useParams } from 'react-router'
import { toast } from 'sonner'
import { computeCompliance } from '../../../supabase/functions/_shared/compliance'
import { FlipCard, qrPath } from '@/components/card/IdCard'
import { EmptyState, PageHeader } from '@/components/EmptyState'
import { PageSkeleton } from '@/components/Skeletons'
import { ReasonList, StatusChip } from '@/components/Status'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/lib/auth'
import { cardData, fileUrl, type Card, type Credential, type Worker } from '@/lib/data'
import { formatDate, todayIso } from '@/lib/format'
import { useWakeLock } from '@/lib/scanner'
import { supabase } from '@/lib/supabase'
import { must, useAsync } from '@/lib/useAsync'
import { verifyUrl } from '@/lib/verify'

/** The worker's own card, token, photo and live status (across every site of the company). */
function useMyCard() {
  const { workerId, org } = useAuth()
  return useAsync(async () => {
    const worker = await must(supabase.from('worker_profiles').select('*, trades(name)').eq('id', workerId!).single()) as Worker & { trades: { name: string } | null }
    const card = (await must(supabase.from('cards').select('*').eq('worker_id', worker.id).neq('status', 'revoked').maybeSingle())) as Card | null
    const [tokenRow, creds, reqs, photoUrl] = await Promise.all([
      card ? must(supabase.from('card_tokens').select('token').eq('card_id', card.id).maybeSingle()) : null,
      must(supabase.from('credentials').select('*').eq('worker_id', worker.id)) as Promise<Credential[]>,
      worker.trade_id ? must(supabase.from('requirements').select('credential_type_id, credential_types(name)').eq('trade_id', worker.trade_id)) : [],
      fileUrl('photos', worker.photo_status === 'approved' ? worker.photo_path : null, 3600),
    ])
    const required = [...new Map((reqs as { credential_type_id: string; credential_types: { name: string } }[]).map((r) => [r.credential_type_id, { id: r.credential_type_id, name: r.credential_types.name }])).values()]
    const compliance = computeCompliance({ today: todayIso(), card, required, credentials: creds })
    const token = (tokenRow as { token: string } | null)?.token ?? null
    return { worker, card, token, compliance, data: cardData(worker, org!, { card, token, trade: worker.trades?.name, photoUrl }) }
  }, [workerId, org])
}

export default function MyCard() {
  const { t } = useTranslation()
  const { lng } = useParams()
  const q = useMyCard()
  const [busy, setBusy] = useState<string | null>(null)
  if (q.loading && !q.data) return <PageSkeleton />
  if (!q.data) return <p role="alert">{t('errors.generic')}</p>
  const { card, compliance, data, worker } = q.data

  const run = async (kind: 'png' | 'pdf') => {
    setBusy(kind)
    try {
      const m = await import('@/components/card/export')
      await (kind === 'png' ? m.downloadPng(data) : m.downloadPdf(data))
    } catch { toast.error(t('errors.generic')) } finally { setBusy(null) }
  }

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title={t('myCard.title')} description={t('myCard.subtitle')} />
      {!card ? (
        <EmptyState icon={IdCard} title={t('myCard.noneTitle')} text={t('myCard.noneText')}
          action={<Button asChild className="h-11"><Link to={`/${lng}/app/profile`}>{t('myCard.completeProfile')}</Link></Button>} />
      ) : (
        <div className="grid gap-6 md:grid-cols-[1fr_16rem]">
          <FlipCard data={data} className="w-full max-w-lg" />
          <div className="space-y-4">
            <div className="rounded-md border bg-card p-4">
              <p className="text-sm text-muted-foreground">{t('myCard.liveStatus')}</p>
              <StatusChip status={compliance.status} className="mt-1 text-sm" />
              <ReasonList reasons={compliance.reasons} className="mt-2 text-sm" />
              {card.status === 'active' && compliance.status === 'clear' && <p className="mt-2 text-sm text-muted-foreground">{t('myCard.allGood')}</p>}
            </div>
            <Button asChild className="h-12 w-full text-base"><Link to={`/${lng}/app/card/present`}><Maximize2 className="size-4" aria-hidden />{t('myCard.present')}</Link></Button>
            <div className="grid grid-cols-2 gap-2">
              <Button variant="outline" className="h-11" disabled={busy !== null} onClick={() => run('png')}><Download className="size-4" aria-hidden />PNG</Button>
              <Button variant="outline" className="h-11" disabled={busy !== null} onClick={() => run('pdf')}><FileDown className="size-4" aria-hidden />PDF</Button>
            </div>
            <Button asChild variant="ghost" className="h-11 w-full"><Link to={`/${lng}/app/history`}><History className="size-4" aria-hidden />{t('myCard.whoScanned')}</Link></Button>
            {worker.photo_status !== 'approved' && <p className="text-sm text-muted-foreground">{t(`myCard.photo.${worker.photo_status ?? 'none'}`)}</p>}
          </div>
        </div>
      )}
    </div>
  )
}

/** Full-screen "show to checker" mode: a large QR, the screen stays awake, no footer. */
export function Present() {
  const { t } = useTranslation()
  const { lng } = useParams()
  const navigate = useNavigate()
  const q = useMyCard()
  useWakeLock()
  const close = () => navigate(`/${lng}/app/card`)
  if (q.loading && !q.data) return <PageSkeleton />
  const token = q.data?.token
  const qr = token ? qrPath(verifyUrl(token)) : null
  return (
    <main id="main" className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-4 overflow-auto bg-white p-6 text-ink">
      <Button variant="outline" size="icon" className="absolute top-3 right-3 size-14 border-ink/30 bg-white text-ink" onClick={close} aria-label={t('common.close')}><X className="size-6" aria-hidden /></Button>
      {qr ? (
        <svg viewBox={`0 0 ${qr.modules} ${qr.modules}`} className="aspect-square w-full max-w-[min(80vw,60vh)]" role="img" aria-label={t('myCard.qrLabel')}>
          <rect width={qr.modules} height={qr.modules} fill="#fff" />
          <path d={qr.d} fill="#000" shapeRendering="crispEdges" />
        </svg>
      ) : <p>{t('myCard.noneTitle')}</p>}
      {q.data && (
        <div className="text-center">
          <p className="text-2xl font-bold">{q.data.worker.full_name}</p>
          <p className="font-mono text-lg">{q.data.card?.id_number}</p>
          <div className="mt-2 flex justify-center"><StatusChip status={q.data.compliance.status} className="text-base" /></div>
          <p className="mt-1 text-sm text-[#5b6472]">{t('verify.validUntil')}: {formatDate(q.data.card?.valid_until)}</p>
        </div>
      )}
    </main>
  )
}
