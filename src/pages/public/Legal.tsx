import { TriangleAlert } from 'lucide-react'
import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { PublicShell } from './PublicShell'

type Section = { h: string; p: string[] }

export function TemplateNote() {
  const { t } = useTranslation('legal')
  return (
    <p role="note" className="flex gap-2 rounded-md border border-expiring/50 bg-expiring/10 p-3 text-sm">
      <TriangleAlert className="mt-0.5 size-4 shrink-0 text-expiring-fg" aria-hidden />
      {t('templateNote')}
    </p>
  )
}

/** Privacy Policy, Terms and Imprint, from locales/<lang>/legal.json. Templates awaiting legal review. */
export default function Legal({ page }: { page: 'privacy' | 'terms' | 'imprint' }) {
  const { t } = useTranslation('legal')
  const sections = t(`${page}.sections`, { returnObjects: true }) as Section[]
  useEffect(() => { document.title = `${t(`${page}.title`)} · Passwerk` }, [page, t])
  return (
    <PublicShell>
      <article className="mx-auto max-w-3xl px-4 py-10">
        <h1 className="text-3xl font-bold tracking-tight">{t(`${page}.title`)}</h1>
        <p className="mt-2 text-sm text-muted-foreground">{t('updated')}</p>
        <div className="mt-6"><TemplateNote /></div>
        {Array.isArray(sections) && sections.map((s) => (
          <section key={s.h} className="mt-8">
            <h2 className="text-lg font-bold">{s.h}</h2>
            {s.p.map((para, i) => <p key={i} className="mt-2 leading-relaxed text-pretty">{para}</p>)}
          </section>
        ))}
      </article>
    </PublicShell>
  )
}
