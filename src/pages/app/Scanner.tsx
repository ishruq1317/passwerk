import { Ban, CircleCheck, CircleHelp, CirclePause, Clock, Flashlight, FlashlightOff, Keyboard, LogIn, LogOut, ScanLine } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router'
import { toast } from 'sonner'
import { EmptyState } from '@/components/EmptyState'
import { ReasonList } from '@/components/Status'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useAuth } from '@/lib/auth'
import { prefs } from '@/lib/consent'
import { formatDate, formatTime } from '@/lib/format'
import { checkIdNumber } from '@/lib/idNumber'
import { useQrScanner } from '@/lib/scanner'
import { errorKey, supabase } from '@/lib/supabase'
import { useAsync, must } from '@/lib/useAsync'
import { cn } from '@/lib/utils'
import { resolvePhoto, tokenFromQr, verify, type VerifyResult } from '@/lib/verify'

const SITE_KEY = 'passwerk.site'
type Shown = 'clear' | 'expiring' | 'blocked' | 'suspended' | 'cleared' | 'not_cleared' | 'invalid'
const LOOK: Record<Shown, { bg: string; icon: typeof Ban }> = {
  clear: { bg: 'bg-go text-white', icon: CircleCheck },
  cleared: { bg: 'bg-go text-white', icon: CircleCheck },
  expiring: { bg: 'bg-expiring text-ink', icon: Clock },
  blocked: { bg: 'bg-stop text-white', icon: Ban },
  not_cleared: { bg: 'bg-stop text-white', icon: Ban },
  suspended: { bg: 'bg-stop text-white', icon: CirclePause },
  invalid: { bg: 'bg-[#3a4250] text-white', icon: CircleHelp },
}

/** Built for one hand at a gate: result in about a second, the whole screen in the status colour. */
export default function Scanner() {
  const { t } = useTranslation()
  const { lng } = useParams()
  const { org } = useAuth()
  const sites = useAsync(() => must(supabase.from('sites').select('id, name').order('name')), [])
  const [siteId, setSiteId] = useState<string>(() => prefs.get(SITE_KEY) ?? '')
  const [result, setResult] = useState<{ res: VerifyResult; query: { token?: string; id_number?: string } } | null>(null)
  const [manual, setManual] = useState(false)
  const [busy, setBusy] = useState(false)
  const video = useRef<HTMLVideoElement>(null)

  useEffect(() => {
    const list = sites.data ?? []
    if (list.length && !list.some((s) => s.id === siteId)) setSiteId(list[0].id)
  }, [sites.data, siteId])

  const check = async (query: { token?: string; id_number?: string }) => {
    setBusy(true)
    try {
      const res = await verify({ ...query, site_id: siteId || undefined })
      setResult({ res, query })
      navigator.vibrate?.(res.status === 'cleared' ? 60 : [80, 60, 80])
    } catch (e) { toast.error(t(errorKey(e as Error))) } finally { setBusy(false) }
  }

  const onCode = (text: string) => {
    const token = tokenFromQr(text)
    if (!token) { setResult({ res: { status: 'invalid' }, query: {} }); return }
    void check({ token })
  }
  const camera = useQrScanner(video, !result && !manual && Boolean(siteId), onCode)
  useEffect(() => { if (camera.state === 'denied' || camera.state === 'unavailable') setManual(true) }, [camera.state])

  const log = async (direction: 'in' | 'out') => {
    if (!result) return
    setBusy(true)
    try {
      const res = await verify({ ...result.query, site_id: siteId, log: direction })
      if (res.logged) toast.success(t(direction === 'in' ? 'scan.loggedIn' : 'scan.loggedOut', { time: formatTime(res.logged.created_at) }))
      setResult(null)
    } catch (e) { toast.error(t(errorKey(e as Error))) } finally { setBusy(false) }
  }

  if (sites.data && sites.data.length === 0) {
    return (
      <div className="p-6">
        <EmptyState icon={ScanLine} title={t('scan.noSitesTitle')} text={t('scan.noSitesText')}
          action={<Button asChild className="h-11"><Link to={`/${lng}/app/setup`}>{t('scan.addSite')}</Link></Button>} />
      </div>
    )
  }

  if (result) {
    const r = result.res
    const shown: Shown = r.detail?.status ?? r.status
    const { bg, icon: Icon } = LOOK[shown]
    return (
      <section className={cn('flex min-h-[calc(100dvh-3.5rem)] flex-col p-5', bg)} aria-live="assertive" data-testid="scan-result" data-status={shown}>
        <div className="flex items-center gap-4">
          <Icon className="size-20 shrink-0" aria-hidden strokeWidth={2.2} />
          <h1 className="text-4xl leading-none font-bold">{t(`scan.result.${shown}`)}</h1>
        </div>
        {r.status !== 'invalid' && (
          <div className="mt-6 flex gap-4 rounded-md bg-white p-3 text-ink">
            <div className="h-32 w-24 shrink-0 overflow-hidden rounded bg-[#edeff3]">
              {r.photo_url && <img src={resolvePhoto(r.photo_url)!} alt={t('verify.photoAlt', { name: r.full_name })} className="size-full object-cover" />}
            </div>
            <div className="min-w-0 space-y-1">
              <p className="text-2xl leading-tight font-bold break-words">{r.full_name}</p>
              <p className="text-lg">{r.trade ?? '—'}</p>
              <p className="text-sm text-[#5b6472]">{r.employer}</p>
              {r.detail && <p className="font-mono text-sm">{r.detail.id_number}</p>}
              <p className="text-sm">{t('verify.validUntil')}: <span className="font-mono">{formatDate(r.valid_until)}</span></p>
            </div>
          </div>
        )}
        {r.detail && r.detail.reasons.length > 0 && <ReasonList reasons={r.detail.reasons} className="mt-4 text-lg" />}
        {r.status === 'invalid' && <p className="mt-4 text-lg">{t('scan.invalidText')}</p>}
        {r.status !== 'invalid' && !r.detail && <p className="mt-4">{t('scan.otherCompany')}</p>}
        <div className="mt-auto grid gap-3 pt-6">
          {r.detail && (
            <div className="grid grid-cols-2 gap-3">
              <Button className="h-14 bg-white text-lg text-ink hover:bg-white/90" disabled={busy} onClick={() => log('in')} data-testid="log-in">
                <LogIn className="size-5" aria-hidden />{t('scan.logEntry')}
              </Button>
              <Button className="h-14 bg-white text-lg text-ink hover:bg-white/90" disabled={busy} onClick={() => log('out')}>
                <LogOut className="size-5" aria-hidden />{t('scan.logExit')}
              </Button>
            </div>
          )}
          <Button variant="outline" className="h-14 border-current bg-transparent text-lg text-current hover:bg-white/10" onClick={() => setResult(null)}>
            <ScanLine className="size-5" aria-hidden />{t('scan.next')}
          </Button>
        </div>
      </section>
    )
  }

  return (
    <div className="flex min-h-[calc(100dvh-3.5rem)] flex-col">
      <div className="flex items-end gap-2 border-b p-3">
        <div className="grid flex-1 gap-1">
          <Label htmlFor="site">{t('scan.site')}</Label>
          <Select value={siteId} onValueChange={(v) => { setSiteId(v); prefs.set(SITE_KEY, v) }}>
            <SelectTrigger id="site" className="h-14 w-full text-base"><SelectValue placeholder={t('scan.pickSite')} /></SelectTrigger>
            <SelectContent>{(sites.data ?? []).map((s) => <SelectItem key={s.id} value={s.id} className="min-h-12">{s.name}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        {camera.torch.supported && !manual && (
          <Button variant="outline" className="size-14" onClick={camera.toggleTorch} aria-pressed={camera.torch.on} aria-label={t('scan.torch')}>
            {camera.torch.on ? <FlashlightOff className="size-6" aria-hidden /> : <Flashlight className="size-6" aria-hidden />}
          </Button>
        )}
      </div>

      {manual ? (
        <ManualLookup busy={busy} onLookup={(id) => check({ id_number: id })} reason={camera.state} onCamera={() => setManual(false)} />
      ) : (
        <div className="relative flex flex-1 flex-col bg-black">
          <video ref={video} muted playsInline className="absolute inset-0 size-full object-cover" aria-label={t('scan.cameraLabel')} />
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <div className="aspect-square w-2/3 max-w-72 rounded-lg border-4 border-white/90 shadow-[0_0_0_100vmax_rgba(0,0,0,0.45)]" />
          </div>
          <p className="relative mt-auto bg-black/60 p-3 text-center text-lg text-white" aria-live="polite">
            {busy ? t('scan.checking') : camera.state === 'running' ? t('scan.aim') : t('scan.starting')}
          </p>
          <Button variant="secondary" className="relative m-3 h-14 text-base" onClick={() => setManual(true)}>
            <Keyboard className="size-5" aria-hidden />{t('scan.manual')}
          </Button>
        </div>
      )}
      {org?.is_sandbox && <DemoHint />}
    </div>
  )
}

function ManualLookup({ busy, onLookup, reason, onCamera }: { busy: boolean; onLookup: (id: string) => void; reason: string; onCamera: () => void }) {
  const { t } = useTranslation()
  const [value, setValue] = useState('')
  const [error, setError] = useState('')
  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    const r = checkIdNumber(value)
    if (!r.ok) { setError(t(`scan.idError.${r.error}`)); return }
    setError(''); setValue(r.value); onLookup(r.value)
  }
  return (
    <form onSubmit={submit} noValidate className="grid gap-3 p-4">
      {(reason === 'denied' || reason === 'unavailable') && <p role="status" className="rounded-md border p-3 text-sm">{t(`scan.camera.${reason}`)}</p>}
      <Label htmlFor="idnum" className="text-base">{t('scan.idLabel')}</Label>
      <Input id="idnum" value={value} onChange={(e) => setValue(e.target.value)} placeholder="PW-XXXX-XXXX" autoComplete="off" autoCapitalize="characters"
        spellCheck={false} className="h-14 font-mono text-xl tracking-wider" aria-invalid={error ? true : undefined} aria-describedby={error ? 'idnum-error' : 'idnum-hint'} />
      {error ? <p id="idnum-error" role="alert" className="text-sm text-destructive">{error}</p> : <p id="idnum-hint" className="text-sm text-muted-foreground">{t('scan.idHint')}</p>}
      <Button type="submit" className="h-14 text-base" disabled={busy}>{t('scan.lookup')}</Button>
      {reason !== 'denied' && reason !== 'unavailable' && <Button type="button" variant="outline" className="h-14 text-base" onClick={onCamera}><ScanLine className="size-5" aria-hidden />{t('scan.useCamera')}</Button>}
    </form>
  )
}

/** Demo only: a few ID numbers to try with the manual lookup. */
function DemoHint() {
  const { t } = useTranslation()
  const ids = useAsync(async () => {
    const { data } = await supabase.rpc('demo_id_numbers')
    return ((data ?? []) as string[]).map((id_number) => ({ id_number }))
  }, [])
  if (!ids.data?.length) return <p className="p-3 text-sm text-muted-foreground">{t('scan.demoHintChecker')}</p>
  return <p className="p-3 text-sm text-muted-foreground">{t('scan.demoHint')} <span className="font-mono">{ids.data.map((c) => c.id_number).join(' · ')}</span></p>
}
