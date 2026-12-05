import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router'
import { CardFront, SAMPLE_CARD } from '@/components/card/IdCard'
import { Footer } from '@/components/Footer'
import { LanguageMenu } from '@/components/LanguageMenu'
import { Logo } from '@/components/Logo'
import { supabaseConfigured } from '@/lib/supabase'

/** Split screen: brand panel on Ink with a sample card at an angle, the form on the other side. */
export function AuthLayout({ title, subtitle, children }: { title: string; subtitle?: string; children: ReactNode }) {
  const { t } = useTranslation()
  const { lng } = useParams()
  return (
    <div className="flex min-h-dvh flex-col">
      <div className="grid flex-1 lg:grid-cols-2">
        <aside className="relative flex flex-col justify-between gap-6 overflow-hidden bg-ink px-6 py-5 text-white lg:p-10">
          <Link to={`/${lng}`} className="w-fit rounded focus-visible:outline-2 focus-visible:outline-white">
            <Logo className="[&_svg]:text-white" />
          </Link>
          <div className="hidden lg:block">
            <div className="mx-auto w-full max-w-md -rotate-6 drop-shadow-2xl">
              <CardFront data={SAMPLE_CARD} className="w-full" title={t('auth.sampleCard')} />
            </div>
          </div>
          <p className="max-w-md text-lg font-medium text-white/90 lg:text-2xl">{t('auth.promise')}</p>
        </aside>
        <main id="main" className="flex flex-col px-4 py-6 sm:px-8">
          <div className="flex justify-end"><LanguageMenu /></div>
          <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-8">
            <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
            {subtitle && <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>}
            {!supabaseConfigured && <p role="alert" className="mt-4 rounded-md border border-expiring/50 bg-expiring/10 p-3 text-sm">{t('auth.notConfigured')}</p>}
            <div className="mt-6">{children}</div>
          </div>
        </main>
      </div>
      <Footer />
    </div>
  )
}
