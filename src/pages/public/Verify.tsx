import { Ban, CircleCheck, CircleHelp, RefreshCw } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useParams } from 'react-router'
import { LanguageMenu } from '@/components/LanguageMenu'
import { LogoMark } from '@/components/Logo'
import { ReasonList, StatusChip } from '@/components/Status'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { consent } from '@/lib/consent'
import { formatDate, formatDateTime } from '@/lib/format'
import { resolvePhoto, verify, type VerifyResult } from '@/lib/verify'
import { cn } from '@/lib/utils'

/** /v/<token>: no sign-in, live status on every load, noindex. */
export default function Verify() {
  const { t, i18n } = useTranslation()
  const { token = '' } = useParams()
  const [res, setRes] = useState<VerifyResult | null>(null)
  const [checkedAt, setCheckedAt] = useState('')
  const [failed, setFailed] = useState(false)

  const load = () => {
    setRes(null); setFailed(false)
    verify({ token }).then((r) => { setRes(r); setCheckedAt(new Date().toISOString()) }, () => setFailed(true))
  }
  useEffect(load, [token]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const meta = document.createElement('meta')
    meta.name = 'robots'; meta.content = 'noindex, nofollow'
    document.head.appendChild(meta)
    document.title = `${t('verify.title')} · Passwerk`
    return () => meta.remove()
  }, [t])

  const state = res?.status
  const tone = state === 'cleared' ? 'bg-go text-white' : state === 'not_cleared' ? 'bg-stop text-white' : 'bg-muted text-foreground'
  const Icon = state === 'cleared' ? CircleCheck : state === 'not_cleared' ? Ban : CircleHelp

  return (
    <div className="flex min-h-dvh flex-col bg-background">
      <header className="flex items-center justify-between px-4 py-2">
        <span className="inline-flex items-center gap-2 text-sm font-bold"><LogoMark className="size-5" />Passwerk</span>
        <LanguageMenu compact />
      </header>
      <main id="main" className="mx-auto w-full max-w-md flex-1 px-4 pb-8">
        {failed ? (
          <div className="rounded-md border p-6 text-center">
            <p>{t('verify.offline')}</p>
            <Button className="mt-4 h-11" onClick={load}><RefreshCw className="size-4" aria-hidden />{t('verify.retry')}</Button>
          </div>
        ) : !res ? (
          <div className="space-y-3" aria-busy="true"><Skeleton className="h-28" /><Skeleton className="h-40" /></div>
        ) : (
          <>
            <section className={cn('flex items-center gap-4 rounded-md p-5', tone)} aria-live="polite" data-testid="verify-status" data-status={state}>
              <Icon className="size-12 shrink-0" aria-hidden />
              <div>
                <h1 className="text-2xl leading-tight font-bold">{t(`verify.status.${state}`)}</h1>
                {checkedAt && <p className="text-sm opacity-90">{t('verify.checkedAt', { time: formatDateTime(checkedAt) })}</p>}
              </div>
            </section>
            {state === 'invalid' ? (
              <p className="mt-4 text-sm text-muted-foreground">{t('verify.invalidText')}</p>
            ) : (
              <section className="mt-4 flex gap-4 rounded-md border bg-card p-4">
                <div className="h-36 w-28 shrink-0 overflow-hidden rounded bg-muted">
                  {res.photo_url && <img src={resolvePhoto(res.photo_url)!} alt={t('verify.photoAlt', { name: res.full_name })} className="size-full object-cover" />}
                </div>
                <dl className="min-w-0 space-y-2 text-sm">
                  <div><dt className="sr-only">{t('verify.name')}</dt><dd className="text-lg leading-tight font-bold break-words">{res.full_name}</dd></div>
                  <div><dt className="text-xs text-muted-foreground">{t('verify.trade')}</dt><dd>{res.trade ?? '—'}</dd></div>
                  <div><dt className="text-xs text-muted-foreground">{t('verify.employer')}</dt><dd className="break-words">{res.employer ?? '—'}</dd></div>
                  <div><dt className="text-xs text-muted-foreground">{t('verify.validUntil')}</dt><dd className="font-mono">{formatDate(res.valid_until)}</dd></div>
                </dl>
              </section>
            )}
            {res.detail && (
              <section className="mt-4 rounded-md border p-4">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-medium">{t('verify.staffDetail')}</h2>
                  <StatusChip status={res.detail.status} />
                </div>
                <ReasonList reasons={res.detail.reasons} className="mt-2 text-sm" />
              </section>
            )}
            {res.organisation && state !== 'invalid' && (
              <p className="mt-4 text-sm text-muted-foreground">{t('verify.issuedBy', { org: res.organisation.name })}</p>
            )}
            <p className="mt-6 text-xs text-muted-foreground">{t('verify.privacy')}</p>
          </>
        )}
      </main>
      <footer className="flex flex-wrap justify-center gap-x-3 px-4 py-3 text-[13px] text-muted-foreground">
        <a className="py-2 underline" href={`/${i18n.language}/privacy`}>{t('legal.privacy')}</a>
        <a className="py-2 underline" href={`/${i18n.language}/imprint`}>{t('legal.imprint')}</a>
        <button type="button" className="py-2 underline" onClick={() => consent.showPreferences()}>{t('footer.cookieSettings')}</button>
      </footer>
    </div>
  )
}
