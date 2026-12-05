import { ArrowRight, CircleCheck, ClipboardList, QrCode, ScanLine, UserPlus } from 'lucide-react'
import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router'
import { FlipCard, SAMPLE_CARD } from '@/components/card/IdCard'
import { Button } from '@/components/ui/button'
import { PublicShell } from './PublicShell'

type Plan = { name: string; price: number; unit: string; features: string[]; highlight?: boolean }
const STEP_ICONS = [ClipboardList, UserPlus, ScanLine]
const SCREENS = ['dashboard', 'scanner', 'worker', 'cards', 'reviews', 'access-log'] as const

const list = <T,>(v: unknown) => (Array.isArray(v) ? (v as T[]) : [])

export default function Landing() {
  const { t } = useTranslation()
  const { lng = 'en' } = useParams()
  useEffect(() => { document.title = `Passwerk · ${t('landing.titleTag')}` }, [t])
  const money = new Intl.NumberFormat(lng, { style: 'currency', currency: 'EUR', minimumFractionDigits: 2 })
  const plans = list<Plan>(t('landing.pricing.plans', { returnObjects: true }))

  return (
    <PublicShell>
      {/* Hero */}
      <section className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-12 md:grid-cols-2 md:py-20">
        <div>
          <p className="mb-3 text-sm font-medium text-link">{t('landing.eyebrow')}</p>
          <h1 className="text-4xl font-bold tracking-tight text-balance md:text-5xl">{t('landing.title')}</h1>
          <p className="mt-4 max-w-prose text-lg text-muted-foreground">{t('landing.subtitle')}</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Button asChild size="lg" className="h-12 px-5"><Link to={`/${lng}/signup`}>{t('landing.ctaStart')}<ArrowRight className="size-4" aria-hidden /></Link></Button>
            <Button asChild size="lg" variant="outline" className="h-12 px-5"><Link to={`/${lng}/login#demo`}>{t('landing.ctaDemo')}</Link></Button>
          </div>
          <p className="mt-3 text-sm text-muted-foreground">{t('landing.ctaNote')}</p>
        </div>
        <div className="relative mx-auto flex w-full max-w-lg items-end justify-center gap-4">
          <figure className="w-[70%]">
            <FlipCard data={SAMPLE_CARD} tilt />
            <figcaption className="sr-only">{t('landing.sampleCaption')}</figcaption>
          </figure>
          <Phone />
        </div>
      </section>

      {/* Problem */}
      <section className="border-y bg-muted/40" aria-labelledby="problem-h">
        <div className="mx-auto max-w-6xl px-4 py-14">
          <h2 id="problem-h" className="text-2xl font-bold tracking-tight md:text-3xl">{t('landing.problem.title')}</h2>
          <ul className="mt-6 grid gap-6 md:grid-cols-3">
            {list<{ h: string; p: string }>(t('landing.problem.items', { returnObjects: true })).map((it) => (
              <li key={it.h}><h3 className="font-semibold">{it.h}</h3><p className="mt-1 text-muted-foreground">{it.p}</p></li>
            ))}
          </ul>
        </div>
      </section>

      {/* How it works */}
      <section id="how" className="mx-auto max-w-6xl px-4 py-14" aria-labelledby="how-h">
        <h2 id="how-h" className="text-2xl font-bold tracking-tight md:text-3xl">{t('landing.how.title')}</h2>
        <ol className="mt-6 grid gap-6 md:grid-cols-3">
          {list<{ h: string; p: string }>(t('landing.how.steps', { returnObjects: true })).map((s, i) => {
            const Icon = STEP_ICONS[i] ?? QrCode
            return (
              <li key={s.h} className="rounded-md border bg-card p-5">
                <div className="flex items-center gap-3">
                  <span className="grid size-10 place-items-center rounded-full bg-primary text-primary-foreground"><Icon className="size-5" aria-hidden /></span>
                  <span className="font-mono text-sm text-muted-foreground">{t('landing.how.step', { n: i + 1 })}</span>
                </div>
                <h3 className="mt-4 font-semibold">{s.h}</h3>
                <p className="mt-1 text-muted-foreground">{s.p}</p>
              </li>
            )
          })}
        </ol>
      </section>

      {/* Features from real screenshots */}
      <section className="border-y bg-muted/40" aria-labelledby="features-h">
        <div className="mx-auto max-w-6xl px-4 py-14">
          <h2 id="features-h" className="text-2xl font-bold tracking-tight md:text-3xl">{t('landing.features.title')}</h2>
          <p className="mt-2 text-muted-foreground">{t('landing.features.subtitle')}</p>
          <ul className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {SCREENS.map((s) => (
              <li key={s} className="overflow-hidden rounded-md border bg-card">
                <img src={`/screens/${s}.jpg`} alt={t(`landing.features.${s}.alt`)} width={1280} height={800} loading="lazy" decoding="async" className="aspect-[16/10] w-full border-b object-cover object-top" />
                <div className="p-4">
                  <h3 className="font-semibold">{t(`landing.features.${s}.h`)}</h3>
                  <p className="mt-1 text-sm text-muted-foreground">{t(`landing.features.${s}.p`)}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Example pricing */}
      <section id="pricing" className="mx-auto max-w-6xl scroll-mt-16 px-4 py-14" aria-labelledby="pricing-h">
        <h2 id="pricing-h" className="text-2xl font-bold tracking-tight md:text-3xl">{t('landing.pricing.title')}</h2>
        <p className="mt-2 inline-block rounded border border-expiring/50 bg-expiring/10 px-2 py-1 text-sm font-medium">{t('landing.pricing.example')}</p>
        <ul className="mt-6 grid gap-6 md:grid-cols-3">
          {plans.map((p) => (
            <li key={p.name} className={`flex flex-col rounded-md border bg-card p-6 ${p.highlight ? 'border-primary ring-1 ring-primary' : ''}`}>
              <h3 className="font-semibold">{p.name}</h3>
              <p className="mt-3"><span className="text-3xl font-bold">{money.format(p.price)}</span> <span className="text-sm text-muted-foreground">{p.unit}</span></p>
              <ul className="mt-4 grid gap-2 text-sm">
                {p.features.map((f) => <li key={f} className="flex gap-2"><CircleCheck className="mt-0.5 size-4 shrink-0 text-clear-fg" aria-hidden />{f}</li>)}
              </ul>
            </li>
          ))}
        </ul>
        <p className="mt-4 text-sm text-muted-foreground">{t('landing.pricing.note')}</p>
      </section>

      {/* FAQ */}
      <section id="faq" className="border-t bg-muted/40 scroll-mt-16" aria-labelledby="faq-h">
        <div className="mx-auto max-w-3xl px-4 py-14">
          <h2 id="faq-h" className="text-2xl font-bold tracking-tight md:text-3xl">{t('landing.faq.title')}</h2>
          <div className="mt-6 divide-y rounded-md border bg-card">
            {list<{ q: string; a: string }>(t('landing.faq.items', { returnObjects: true })).map((f) => (
              <details key={f.q} className="group p-4">
                <summary className="flex min-h-8 cursor-pointer list-none items-center justify-between gap-4 font-medium">
                  {f.q}<span className="text-muted-foreground transition-transform group-open:rotate-45" aria-hidden>+</span>
                </summary>
                <p className="mt-2 text-muted-foreground">{f.a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* Final call to action */}
      <section className="mx-auto max-w-6xl px-4 py-16 text-center" aria-labelledby="cta-h">
        <h2 id="cta-h" className="text-2xl font-bold tracking-tight md:text-3xl">{t('landing.final.title')}</h2>
        <p className="mx-auto mt-2 max-w-prose text-muted-foreground">{t('landing.final.text')}</p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Button asChild size="lg" className="h-12 px-5"><Link to={`/${lng}/signup`}>{t('landing.ctaStart')}</Link></Button>
          <Button asChild size="lg" variant="outline" className="h-12 px-5"><Link to={`/${lng}/login#demo`}>{t('landing.ctaDemo')}</Link></Button>
        </div>
      </section>
    </PublicShell>
  )
}

/** Illustration of the checker's phone after a green scan. */
function Phone() {
  const { t } = useTranslation()
  return (
    <figure className="w-[34%] max-w-40 shrink-0 -translate-y-6">
      <div aria-hidden className="overflow-hidden rounded-[1.6rem] border-[6px] border-ink bg-ink shadow-lg">
        <div className="flex aspect-[9/19] flex-col bg-background">
          <div className="mx-auto mt-1.5 h-1.5 w-10 rounded-full bg-ink/80" />
          <div className="m-2 flex flex-col items-center gap-1 rounded-md bg-go p-3 text-center text-white">
            <CircleCheck className="size-8" />
            <span className="text-sm leading-tight font-bold">{t('landing.phone.cleared')}</span>
          </div>
          <div className="mx-2 flex items-center gap-2">
            <img src={SAMPLE_CARD.photoUrl!} alt="" className="size-8 rounded object-cover" />
            <div className="min-w-0 text-[0.6rem] leading-tight">
              <p className="truncate font-semibold">{SAMPLE_CARD.fullName}</p>
              <p className="truncate text-muted-foreground">{SAMPLE_CARD.trade}</p>
            </div>
          </div>
          <div className="mx-2 mt-2 grid gap-1 text-[0.55rem] text-muted-foreground">
            <span className="h-1.5 w-4/5 rounded bg-muted" /><span className="h-1.5 w-3/5 rounded bg-muted" />
          </div>
          <div className="mx-2 mt-auto mb-3 rounded bg-primary py-1.5 text-center text-[0.6rem] font-medium text-primary-foreground">{t('landing.phone.logEntry')}</div>
        </div>
      </div>
      <figcaption className="sr-only">{t('landing.phone.caption')}</figcaption>
    </figure>
  )
}
